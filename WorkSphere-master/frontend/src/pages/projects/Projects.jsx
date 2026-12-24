import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Plus, Search, FolderKanban, Link2 } from 'lucide-react'
import { format } from 'date-fns'
import { useProjects } from '../../hooks/useProjects.js'
import projectService from '../../services/projectService.js'
import ProjectCard from '../../components/projects/ProjectCard.jsx'
import Modal from '../../components/common/Modal.jsx'
import Loader from '../../components/common/Loader.jsx'
import toast from 'react-hot-toast'
import './Projects.css'

const toDateInputValue = (value) => {
  if (!value) return ''
  const dateOnly = String(value).match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/)
  if (dateOnly) return dateOnly[1]
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

const Projects = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { projects, loading, createProject, updateProject, deleteProject } = useProjects()
  const [searchTerm, setSearchTerm] = useState('')
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [selectedProject, setSelectedProject] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    timeline: { startDate: '', targetDate: '', readiness: 'NOT_STARTED' },
  })
  const [submitting, setSubmitting] = useState(false)
  const [timelineChanged, setTimelineChanged] = useState(false)
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false)
  const [inviteValue, setInviteValue] = useState('')
  const [inviteProject, setInviteProject] = useState(null)

  useEffect(() => {
    if (location.state?.openJoinModal) {
      setIsJoinModalOpen(true)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, location.state, navigate])

  useEffect(() => {
    const inviteCode = new URLSearchParams(location.search).get('join')
    if (!inviteCode) return

    setInviteValue(inviteCode)
    setInviteProject(null)
    setIsJoinModalOpen(true)
    toast('Invitation link is ready. Find the project to request access.')
  }, [location.search])

  const getInviteCode = (value) => {
    const trimmedValue = value.trim()
    const inviteFromQuery = trimmedValue.match(/[?&]join=([a-f0-9]{12}|[a-f0-9]{24})(?:&|#|$)/i)
    if (inviteFromQuery) return inviteFromQuery[1]
    const match = trimmedValue.match(/(?:\/join\/)?([a-f0-9]{12}|[a-f0-9]{24})\/?$/i)
    return match?.[1]
  }

  const handleProjectLookup = async (e) => {
    e.preventDefault()
    const inviteCode = getInviteCode(inviteValue)
    if (!inviteCode) {
      toast.error('Enter a valid project code or invitation link')
      return
    }
    setSubmitting(true)
    try {
      setInviteProject(await projectService.getProjectByInviteCode(inviteCode))
    } catch (error) {
      toast.error(error.response?.data?.message || 'Project could not be found')
      setInviteProject(null)
    } finally {
      setSubmitting(false)
    }
  }

  const handleJoinProject = async () => {
    const inviteCode = getInviteCode(inviteValue)
    if (!inviteCode) return
    setSubmitting(true)
    try {
      await projectService.requestToJoinProject(inviteCode)
      toast.success('Join request sent to project administrators')
      setInviteProject(null)
      setInviteValue('')
      setIsJoinModalOpen(false)
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not request to join this project')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredProjects = projects.filter(project => {
    const projectData = project.project || project
    return projectData.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
           projectData.description?.toLowerCase().includes(searchTerm.toLowerCase())
  })

  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await createProject({
        ...formData,
        timeline: {
          ...formData.timeline,
          startDate: formData.timeline.startDate || null,
          targetDate: formData.timeline.targetDate || null,
        },
      })
      setIsCreateModalOpen(false)
      setFormData({ name: '', description: '', timeline: { startDate: '', targetDate: '', readiness: 'NOT_STARTED' } })
    } catch (error) {
      console.error('Failed to create project:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const handleEditSubmit = async (e) => {
    e.preventDefault()
    const { startDate, targetDate, readiness } = formData.timeline
    if (timelineChanged && startDate && targetDate && targetDate < startDate) {
      toast.error('Target date must be on or after the start date')
      return
    }

    setSubmitting(true)
    try {
      await updateProject(selectedProject._id, {
        name: formData.name,
        description: formData.description,
        ...(timelineChanged && {
          timeline: {
            startDate: startDate || null,
            targetDate: targetDate || null,
            readiness,
          },
        }),
      })
      setIsEditModalOpen(false)
      setSelectedProject(null)
      setTimelineChanged(false)
      setFormData({ name: '', description: '', timeline: { startDate: '', targetDate: '', readiness: 'NOT_STARTED' } })
    } catch (error) {
      console.error('Failed to update project:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    setSubmitting(true)
    try {
      await deleteProject(selectedProject._id)
      setIsDeleteModalOpen(false)
      setSelectedProject(null)
    } catch (error) {
      console.error('Failed to delete project:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const openEditModal = useCallback((project) => {
    const projectData = project.project || project
    setSelectedProject(projectData)
    setFormData({
      name: projectData.name,
      description: projectData.description || '',
      timeline: {
        startDate: toDateInputValue(projectData.timeline?.startDate),
        targetDate: toDateInputValue(projectData.timeline?.targetDate),
        readiness: projectData.timeline?.readiness || 'NOT_STARTED',
      },
    })
    setTimelineChanged(false)
    setIsEditModalOpen(true)
  }, [])

  const openDeleteModal = useCallback((project) => {
    const projectData = typeof project === 'string'
      ? (() => {
          const match = projects.find((item) => (item.project?._id || item._id) === project)
          return match?.project || match
        })()
      : project.project || project
    if (!projectData) return
    setSelectedProject(projectData)
    setIsDeleteModalOpen(true)
  }, [projects])

  useEffect(() => {
    if (location.state?.openEditProject) {
      openEditModal(location.state.openEditProject)
      navigate(location.pathname, { replace: true, state: null })
    } else if (location.state?.openDeleteProject) {
      openDeleteModal(location.state.openDeleteProject)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, location.state, loading, navigate, openEditModal, openDeleteModal])

  return (
    <div className="projects-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">Manage and organize your projects</p>
        </div>
        <div className="page-header-actions">
          <button className="btn btn-secondary" onClick={() => setIsJoinModalOpen(true)}>
            <Link2 size={18} /> Join with link
          </button>
          <button className="btn btn-primary" onClick={() => setIsCreateModalOpen(true)}>
            <Plus size={18} /> New Project
          </button>
        </div>
      </div>

      <div className="projects-toolbar">
        <div className="search-wrapper">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search projects..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="loading-state">
          <Loader />
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="empty-state card">
          <FolderKanban size={64} className="empty-state-icon" />
          <h3 className="empty-state-title">
            {searchTerm ? 'No projects found' : 'No projects yet'}
          </h3>
          <p className="empty-state-text">
            {searchTerm 
              ? 'Try adjusting your search' 
              : 'Create your first project to get started with WorkSphere'}
          </p>
          {!searchTerm && (
            <button className="btn btn-primary" onClick={() => setIsCreateModalOpen(true)}>
              <Plus size={18} /> Create Project
            </button>
          )}
        </div>
      ) : (
        <div className="projects-grid">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.project?._id || project._id}
              project={project}
              onEdit={openEditModal}
              onDelete={openDeleteModal}
              isAdmin={project.role === 'admin'}
              isOwner={project.project?.isOwner}
            />
          ))}
        </div>
      )}

      <Modal
        isOpen={isJoinModalOpen}
        onClose={() => {
          setIsJoinModalOpen(false)
          setInviteProject(null)
          setInviteValue('')
        }}
        title="Join a project"
      >
        <form onSubmit={handleProjectLookup} className="project-form">
          <div className="form-group">
            <label className="form-label">Project link or code</label>
            <input
              type="text"
              className="form-input"
              value={inviteValue}
              onChange={(e) => {
                setInviteValue(e.target.value)
                setInviteProject(null)
              }}
              placeholder="Paste an invitation link or enter its code"
              required
            />
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => {
              setIsJoinModalOpen(false)
              setInviteProject(null)
              setInviteValue('')
            }}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Find project'}
            </button>
          </div>
          {inviteProject && (
            <div className="join-project-preview">
              <h3>{inviteProject.name}</h3>
              <p>{inviteProject.description || 'No description'}</p>
              <dl>
                <div><dt>Owner</dt><dd>{inviteProject.ownerName}</dd></div>
                <div>
                  <dt>Created</dt>
                  <dd>{format(new Date(inviteProject.createdAt), 'MMM d, yyyy')}</dd>
                </div>
              </dl>
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={handleJoinProject}
                disabled={submitting}
              >
                {submitting ? <Loader size="sm" /> : 'Request to join'}
              </button>
            </div>
          )}
        </form>
      </Modal>

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Project"
      >
        <form onSubmit={handleCreateSubmit} className="project-form">
          <div className="form-group">
            <label className="form-label">Project Name *</label>
            <input
              type="text"
              className="form-input"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Enter project name"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-textarea"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Enter project description"
              rows={4}
            />
          </div>
          <div className="project-timeline-fields">
            <h3>Project timeline</h3>
            <p>Set an initial schedule and readiness status. Project admins can update these later.</p>
            <div className="project-timeline-inputs">
              <div className="form-group">
                <label className="form-label" htmlFor="project-start-date">Start date</label>
                <input
                  id="project-start-date"
                  type="date"
                  className="form-input"
                  value={formData.timeline.startDate}
                  onChange={(e) => setFormData({
                    ...formData,
                    timeline: { ...formData.timeline, startDate: e.target.value },
                  })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="project-target-date">Target date</label>
                <input
                  id="project-target-date"
                  type="date"
                  className="form-input"
                  min={formData.timeline.startDate || undefined}
                  value={formData.timeline.targetDate}
                  onChange={(e) => setFormData({
                    ...formData,
                    timeline: { ...formData.timeline, targetDate: e.target.value },
                  })}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="project-readiness">Readiness</label>
                <select
                  id="project-readiness"
                  className="form-input"
                  value={formData.timeline.readiness}
                  onChange={(e) => setFormData({
                    ...formData,
                    timeline: { ...formData.timeline, readiness: e.target.value },
                  })}
                >
                  <option value="NOT_STARTED">Not started</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="READY_FOR_REVIEW">Ready for review</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit Project"
      >
        <form onSubmit={handleEditSubmit} className="project-form">
          <div className="form-group">
            <label className="form-label">Project Name *</label>
            <input
              type="text"
              className="form-input"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Enter project name"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-textarea"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Enter project description"
              rows={4}
            />
          </div>
          <div className="project-timeline-fields">
            <h3>Project timeline</h3>
            <div className="project-timeline-inputs">
              <div className="form-group">
                <label className="form-label" htmlFor="edit-project-start-date">Start date</label>
                <input
                  id="edit-project-start-date"
                  type="date"
                  className="form-input"
                  value={formData.timeline.startDate}
                  onChange={(e) => {
                    setFormData({
                      ...formData,
                      timeline: { ...formData.timeline, startDate: e.target.value },
                    })
                    setTimelineChanged(true)
                  }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="edit-project-target-date">Target date</label>
                <input
                  id="edit-project-target-date"
                  type="date"
                  className="form-input"
                  min={formData.timeline.startDate || undefined}
                  value={formData.timeline.targetDate}
                  onChange={(e) => {
                    setFormData({
                      ...formData,
                      timeline: { ...formData.timeline, targetDate: e.target.value },
                    })
                    setTimelineChanged(true)
                  }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="edit-project-readiness">Readiness</label>
                <select
                  id="edit-project-readiness"
                  className="form-input"
                  value={formData.timeline.readiness}
                  onChange={(e) => {
                    setFormData({
                      ...formData,
                      timeline: { ...formData.timeline, readiness: e.target.value },
                    })
                    setTimelineChanged(true)
                  }}
                >
                  <option value="NOT_STARTED">Not started</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="READY_FOR_REVIEW">Ready for review</option>
                  <option value="COMPLETED">Completed</option>
                </select>
              </div>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setIsEditModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Delete Project"
        size="sm"
      >
        <div className="delete-confirm">
          <p>Are you sure you want to delete <strong>{selectedProject?.name}</strong>?</p>
          <p className="text-gray-500 text-sm mt-2">This action cannot be undone.</p>
          <div className="form-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setIsDeleteModalOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={submitting}>
              {submitting ? <Loader size="sm" /> : 'Delete Project'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default Projects
