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
  X
} from 'lucide-react'
import { format } from 'date-fns'
import { useSubtasks } from '../../hooks/useTasks.js'
import toast from 'react-hot-toast'
import './TaskCard.css'

const TaskCard = ({ 
  task, 
  projectMembers,
  onEdit, 
  onDelete, 
  onStatusChange, 
  onAssign
}) => {
  const [showMenu, setShowMenu] = useState(false)
  const [showSubtasks, setShowSubtasks] = useState(false)
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [isAddingSubtask, setIsAddingSubtask] = useState(false)
  const [editingSubtaskId, setEditingSubtaskId] = useState(null)
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState('')
  const { createSubtask, updateSubtask, deleteSubtask, markSubtaskComplete } = useSubtasks(task._id)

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
      case 'DONE':
        return <span className="badge badge-done">Done</span>
      default:
        return <span className="badge badge-todo">To Do</span>
    }
  }

  const completedSubtasks = task.subtasks?.filter(s => s.isCompleted).length || 0
  const totalSubtasks = task.subtasks?.length || 0

  const handleAddSubtask = async (e) => {
    e.preventDefault()
    if (!newSubtaskTitle.trim()) return
    
    const created = await runSubtaskAction(
      () => createSubtask(newSubtaskTitle.trim()),
      'Subtask created successfully'
    )
    if (created) {
      setNewSubtaskTitle('')
      setIsAddingSubtask(false)
    }
  }

  const handleEditSubtask = async (e, subtaskId) => {
    e.preventDefault()
    if (!editingSubtaskTitle.trim()) return

    const updated = await runSubtaskAction(
      () => updateSubtask(subtaskId, editingSubtaskTitle.trim()),
      'Subtask updated successfully'
    )
    if (updated) {
      setEditingSubtaskId(null)
      setEditingSubtaskTitle('')
    }
  }

  return (
    <div className="task-card card">
      <div className="task-card-header">
        <div className="task-status-wrapper">
          <button 
            className="status-btn"
            onClick={() => {
              const statuses = ['TODO', 'IN_PROGRESS', 'DONE']
              const currentIndex = statuses.indexOf(task.status)
              const nextStatus = statuses[(currentIndex + 1) % statuses.length]
              onStatusChange(task._id, nextStatus)
            }}
          >
            {task.status === 'DONE' ? (
              <CheckCircle2 size={18} className="status-done" />
            ) : (
              <Circle size={18} className={`status-${task.status.toLowerCase()}`} />
            )}
          </button>
          {getStatusBadge(task.status)}
        </div>

        <div className="task-menu">
          <button className="menu-btn" onClick={() => setShowMenu(!showMenu)}>
            <MoreVertical size={16} />
          </button>
          {showMenu && (
            <div className="menu-dropdown">
              <button onClick={() => { onEdit(task); setShowMenu(false) }}>
                <Edit size={14} /> Edit
              </button>
              <button className="danger" onClick={() => { onDelete(task._id); setShowMenu(false) }}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="task-card-body">
        <h4 className="task-title">{task.title}</h4>
        {task.description && (
          <p className="task-description">{task.description}</p>
        )}
      </div>

      <div className="task-card-meta">
        <div className="task-assignee">
          <User size={14} />
          {task.assignedTo ? (
            <span>{task.assignedTo.fullname || task.assignedTo.fullName || task.assignedTo.username || task.assignedTo.email}</span>
          ) : (
            <select 
              className="assign-select"
              onChange={(e) => onAssign(task._id, e.target.value)}
              defaultValue=""
            >
              <option value="">Assign to...</option>
              {projectMembers?.map((member) => (
                <option key={member.user._id} value={member.user._id}>
                  {member.user.fullname || member.user.fullName || member.user.username || member.user.email}
                </option>
              ))}
            </select>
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

      {totalSubtasks > 0 && (
        <div className="task-subtasks-summary">
          <button 
            className="subtasks-toggle"
            onClick={() => setShowSubtasks(!showSubtasks)}
          >
            <CheckSquare size={14} />
            <span>{completedSubtasks}/{totalSubtasks} subtasks</span>
            {showSubtasks ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      )}

      {showSubtasks && (
        <div className="subtasks-list">
          {task.subtasks?.map((subtask) => (
            <div key={subtask._id} className={`subtask-item ${subtask.isCompleted ? 'completed' : ''}`}>
              <button 
                className="subtask-checkbox"
                onClick={() => runSubtaskAction(
                  () => markSubtaskComplete(subtask._id, !subtask.isCompleted),
                  'Subtask status updated'
                )}
                aria-label={subtask.isCompleted ? 'Mark subtask incomplete' : 'Mark subtask complete'}
              >
                {subtask.isCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
              </button>
              {editingSubtaskId === subtask._id ? (
                <form className="subtask-edit-form" onSubmit={(e) => handleEditSubtask(e, subtask._id)}>
                  <input
                    className="subtask-input"
                    value={editingSubtaskTitle}
                    onChange={(e) => setEditingSubtaskTitle(e.target.value)}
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
                  'Subtask deleted successfully'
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
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                autoFocus
                onBlur={() => !newSubtaskTitle && setIsAddingSubtask(false)}
              />
            </form>
          ) : (
            <button 
              className="add-subtask-btn"
              onClick={() => setIsAddingSubtask(true)}
            >
              <Plus size={14} /> Add subtask
            </button>
          )}
        </div>
      )}

      {!showSubtasks && totalSubtasks === 0 && (
        <button 
          className="add-subtask-btn minimal"
          onClick={() => setShowSubtasks(true)}
        >
          <Plus size={14} /> Add subtask
        </button>
      )}
    </div>
  )
}

export default TaskCard
