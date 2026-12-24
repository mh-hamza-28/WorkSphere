import { useState } from 'react'
import {
  Calendar,
  User,
  CheckCircle2,
  Circle,
  Clock,
  MoreVertical,
  Edit,
  Edit2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Plus,
  CheckSquare,
  FolderKanban,
  X,
} from 'lucide-react'
import { format, formatDistanceStrict } from 'date-fns'
import { useSubtasks } from '../../hooks/useTasks.js'
import toast from 'react-hot-toast'
import './TaskCard.css'

const TaskCard = ({
  task,
  projectName,
  projectMembers,
  isAdmin,
  currentUserId,
  onEdit,
  onDelete,
  onStatusChange,
  onAssign,
  onSubmitForReview,
  onReview,
}) => {
  const [showMenu, setShowMenu] = useState(false)
  const [showSubtasks, setShowSubtasks] = useState(false)
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [isAddingSubtask, setIsAddingSubtask] = useState(false)
  const [editingSubtaskId, setEditingSubtaskId] = useState(null)
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('')
  const { createSubtask, updateSubtask, deleteSubtask, markSubtaskComplete } = useSubtasks(task._id)

  const assignedUserId = task.assignedTo?._id || task.assignedTo
  const canUpdateTask = isAdmin === false && assignedUserId === currentUserId

  const runSubtaskAction = async (action, successMessage) => {
    try {
      await action()
      window.dispatchEvent(new CustomEvent('tasks:changed', { detail: { project: task.project } }))
      toast.success(successMessage)
      return true
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update subtask')
      return false
    }
  }

  const getStatusBadge = (status) => {
    switch (status) {
      case 'TODO':
        return <span className="badge badge-todo">To Do</span>
      case 'IN_PROGRESS':
        return <span className="badge badge-inprogress">In Progress</span>
      case 'PENDING_APPROVAL':
        return <span className="badge badge-pending">Pending approval</span>
      case 'DONE':
        return <span className="badge badge-done">Done</span>
      default:
        return <span className="badge badge-todo">To Do</span>
    }
  }

  const getStatusIcon = () => {
    if (task.status === 'DONE') return <CheckCircle2 size={18} className="status-done" />
    if (task.status === 'IN_PROGRESS' || task.status === 'PENDING_APPROVAL') {
      return <Clock size={18} className="status-in_progress" />
    }
    return <Circle size={18} className="status-todo" />
  }

  const completedSubtasks = task.subtasks?.filter((subtask) => subtask.isCompleted).length || 0
  const totalSubtasks = task.subtasks?.length || 0
  const submittedAt = task.submittedAt ? new Date(task.submittedAt) : null
  const deadline = task.deadline ? new Date(task.deadline) : null
  const submissionDifference = submittedAt && deadline
    ? submittedAt.getTime() - deadline.getTime()
    : null
  const submissionTiming = submittedAt && !Number.isNaN(submittedAt.getTime())
    ? {
        tone: submissionDifference === null ? 'no-deadline'
          : submissionDifference < 0 ? 'before-deadline'
            : submissionDifference > 0 ? 'after-deadline'
              : 'at-deadline',
        text: submissionDifference === null
          ? `Submitted ${format(submittedAt, 'MMM d, yyyy h:mm a')}`
          : submissionDifference < 0
            ? `Submitted ${formatDistanceStrict(submittedAt, deadline)} before deadline · ${format(submittedAt, 'MMM d, yyyy h:mm a')}`
            : submissionDifference > 0
              ? `Submitted ${formatDistanceStrict(deadline, submittedAt)} after deadline · ${format(submittedAt, 'MMM d, yyyy h:mm a')}`
              : `Submitted at deadline · ${format(submittedAt, 'MMM d, yyyy h:mm a')}`,
      }
    : null
  const displayedProjectName = projectName || task.project?.name

  const handleAddSubtask = async (event) => {
    event.preventDefault()
    if (!newSubtaskTitle.trim()) return

    const created = await runSubtaskAction(
      () => createSubtask(newSubtaskTitle.trim()),
      'Subtask created successfully',
    )
    if (created) {
      setNewSubtaskTitle('')
      setIsAddingSubtask(false)
    }
  }

  const handleEditSubtask = async (event, subtaskId) => {
    event.preventDefault()
    if (!editingSubtaskTitle.trim()) return

    const updated = await runSubtaskAction(
      () => updateSubtask(subtaskId, editingSubtaskTitle.trim()),
      'Subtask updated successfully',
    )
    if (updated) {
      setEditingSubtaskId(null)
      setEditingSubtaskTitle('')
    }
  }

  return (
    <div className={`task-card card ${task.status === 'PENDING_APPROVAL' ? 'task-card-pending' : ''}`}>
      <div className="task-card-header">
        <div className="task-status-wrapper">
          <span className="status-indicator" aria-hidden="true">{getStatusIcon()}</span>
          {getStatusBadge(task.status)}
        </div>

        {isAdmin && (
          <div className="task-menu">
            <button className="menu-btn" onClick={() => setShowMenu(!showMenu)} aria-label="Task actions">
              <MoreVertical size={16} />
            </button>
            {showMenu && (
              <div className="menu-dropdown">
                {task.status !== 'PENDING_APPROVAL' && (
                  <button onClick={() => { onEdit(task); setShowMenu(false) }}>
                    <Edit size={14} /> Edit
                  </button>
                )}
                <button className="danger" onClick={() => { onDelete(task._id); setShowMenu(false) }}>
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="task-card-body">
        {displayedProjectName && (
          <div className="task-project-name">
            <FolderKanban size={13} aria-hidden="true" />
            <span>{displayedProjectName}</span>
          </div>
        )}
        <h4 className="task-title">{task.title}</h4>
        {task.description && <p className="task-description">{task.description}</p>}
        {isAdmin && task.status === 'PENDING_APPROVAL' && (
          <div className="task-pending-description">
            <strong>Submitted for review</strong>
            <p>{task.pendingDescription}</p>
          </div>
        )}
        {canUpdateTask && task.reviewFeedback && (
          <div className="task-review-feedback" role="note">
            <strong>Requested changes</strong>
            <p>{task.reviewFeedback}</p>
          </div>
        )}
      </div>

      <div className="task-card-meta">
        <div className="task-assignee">
          <User size={14} />
          {task.assignedTo ? (
            <span>
              {task.assignedTo.fullname || task.assignedTo.fullName || task.assignedTo.username || task.assignedTo.email}
            </span>
          ) : isAdmin ? (
            <select
              className="assign-select"
              onChange={(event) => onAssign(task._id, event.target.value)}
              defaultValue=""
              aria-label="Assign task"
            >
              <option value="">Assign to...</option>
              {projectMembers?.map((member) => (
                <option key={member.user._id} value={member.user._id}>
                  {member.user.fullname || member.user.fullName || member.user.username || member.user.email}
                </option>
              ))}
            </select>
          ) : (
            <span>Unassigned</span>
          )}
        </div>

        <div className="task-date">
          <Calendar size={14} />
          <span>{format(new Date(task.createdAt), 'MMM d')}</span>
        </div>
      </div>

      {task.deadline && (
        <div className="task-deadline">
          <Clock size={14} />
          <span>Deadline {format(new Date(task.deadline), 'MMM d, h:mm a')}</span>
        </div>
      )}

      {submissionTiming && (
        <div className={`task-submission-timing ${submissionTiming.tone}`}>
          <Clock size={14} aria-hidden="true" />
          <span>{submissionTiming.text}</span>
        </div>
      )}

      {isAdmin && task.status === 'PENDING_APPROVAL' && (
        <div className="task-review-actions">
          <button className="btn btn-primary btn-sm" onClick={() => onReview(task._id, 'approve')}>
            Approve & complete
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onReview(task._id, 'request_changes')}>
            Request changes
          </button>
        </div>
      )}

      {canUpdateTask && task.status === 'TODO' && (
        <button className="btn btn-secondary btn-sm task-member-action" onClick={() => onStatusChange(task._id, 'IN_PROGRESS')}>
          Acknowledge & start task
        </button>
      )}

      {canUpdateTask && task.status === 'IN_PROGRESS' && (
        <button className="btn btn-primary btn-sm task-member-action" onClick={() => onSubmitForReview(task)}>
          Submit description for review
        </button>
      )}

      {canUpdateTask && task.status === 'PENDING_APPROVAL' && (
        <p className="task-review-pending">Waiting for a project administrator to review your submission.</p>
      )}

      {isAdmin && totalSubtasks > 0 && (
        <div className="task-subtasks-summary">
          <button className="subtasks-toggle" onClick={() => setShowSubtasks(!showSubtasks)}>
            <CheckSquare size={14} />
            <span>{completedSubtasks}/{totalSubtasks} subtasks</span>
            {showSubtasks ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      )}

      {isAdmin && showSubtasks && (
        <div className="subtasks-list">
          {task.subtasks?.map((subtask) => (
            <div key={subtask._id} className={`subtask-item ${subtask.isCompleted ? 'completed' : ''}`}>
              <button
                className="subtask-checkbox"
                onClick={() => runSubtaskAction(
                  () => markSubtaskComplete(subtask._id, !subtask.isCompleted),
                  'Subtask status updated',
                )}
                aria-label={subtask.isCompleted ? 'Mark subtask incomplete' : 'Mark subtask complete'}
              >
                {subtask.isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
              </button>
              {editingSubtaskId === subtask._id ? (
                <form className="subtask-edit-form" onSubmit={(event) => handleEditSubtask(event, subtask._id)}>
                  <input
                    className="subtask-input"
                    value={editingSubtaskTitle}
                    onChange={(event) => setEditingSubtaskTitle(event.target.value)}
                    aria-label="Subtask title"
                    autoFocus
                  />
                  <button className="subtask-edit-action" type="submit" aria-label="Save subtask">
                    <CheckCircle2 size={14} />
                  </button>
                  <button
                    className="subtask-edit-action"
                    type="button"
                    onClick={() => {
                      setEditingSubtaskId(null)
                      setEditingSubtaskTitle('')
                    }}
                    aria-label="Cancel editing subtask"
                  >
                    <X size={14} />
                  </button>
                </form>
              ) : (
                <>
                  <span className="subtask-title">{subtask.title}</span>
                  <button
                    className="subtask-edit"
                    onClick={() => {
                      setEditingSubtaskId(subtask._id)
                      setEditingSubtaskTitle(subtask.title)
                    }}
                    aria-label="Edit subtask"
                  >
                    <Edit2 size={12} />
                  </button>
                </>
              )}
              <button
                className="subtask-delete"
                onClick={() => runSubtaskAction(
                  () => deleteSubtask(subtask._id),
                  'Subtask deleted successfully',
                )}
                aria-label="Delete subtask"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}

          {isAddingSubtask ? (
            <form onSubmit={handleAddSubtask} className="subtask-form">
              <input
                type="text"
                className="subtask-input"
                placeholder="Enter subtask title..."
                value={newSubtaskTitle}
                onChange={(event) => setNewSubtaskTitle(event.target.value)}
                autoFocus
                onBlur={() => !newSubtaskTitle && setIsAddingSubtask(false)}
              />
            </form>
          ) : (
            <button className="add-subtask-btn" onClick={() => setIsAddingSubtask(true)}>
              <Plus size={14} /> Add subtask
            </button>
          )}
        </div>
      )}

      {isAdmin && !showSubtasks && totalSubtasks === 0 && (
        <button className="add-subtask-btn minimal" onClick={() => setShowSubtasks(true)}>
          <Plus size={14} /> Add subtask
        </button>
      )}

      {!isAdmin && totalSubtasks > 0 && (
        <span className="task-subtask-count">{totalSubtasks} subtasks</span>
      )}
    </div>
  )
}

export default TaskCard
