import { Task } from "../models/task.models.js";
import { Subtask } from "../models/subtask.models.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import mongoose from "mongoose";
import { Project } from "../models/project.models.js";
import { createNotification } from "../services/notification.service.js";
import { NotificationTypeEnum } from "../models/notification.model.js";
import { UserRolesEnum } from "../utils/constants.js";
import { logProjectActivity } from "../services/activitylog.service.js";

const getProjectMembership = async (projectId, userId) =>
  ProjectMember.findOne({
    project: new mongoose.Types.ObjectId(projectId),
    user: new mongoose.Types.ObjectId(userId),
  });

const checkProjectAccess = async (projectId, userId) =>
  Boolean(await getProjectMembership(projectId, userId));

const requireProjectAdmin = async (projectId, userId) => {
  const member = await getProjectMembership(projectId, userId);
  if (!member) throw new ApiError(403, "Access denied to this project");
  if (member.role !== UserRolesEnum.ADMIN) {
    throw new ApiError(403, "Only project administrators can perform this action");
  }
  return member;
};

const ensureAssigneeIsProjectMember = async (projectId, userId) => {
  if (userId && !(await checkProjectAccess(projectId, userId))) {
    throw new ApiError(400, "Assignee must be a member of this project");
  }
};

const formatDeadline = (deadline) => {
  if (!deadline) return null;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(deadline));
};

const getProjectAdminIds = async (projectId) => {
  const admins = await ProjectMember.find({
    project: new mongoose.Types.ObjectId(projectId),
    role: UserRolesEnum.ADMIN,
  }).select("user");
  return admins.map((admin) => admin.user);
};

const notifyTaskAssigned = async ({ task, project, actor, assignedTo }) => {
  if (!assignedTo) return;

  const deadlineText = formatDeadline(task.deadline);
  await createNotification({
    recipient: assignedTo,
    actor: actor._id,
    targetUser: assignedTo,
    project: task.project,
    task: task._id,
    type: NotificationTypeEnum.TASK_ASSIGNED,
    title: "Task assigned",
    message: `${actor.fullname || actor.username} assigned "${task.title}" to you in ${project?.name || "a project"}${deadlineText ? ` with deadline ${deadlineText}` : ""}.`,
  });
};

// Task Controllers
export const getTasksByProject = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const hasAccess = await checkProjectAccess(projectId, req.user._id);
  if (!hasAccess) throw new ApiError(403, "Access denied to this project");

  const tasks = await Task.aggregate([
    { $match: { project: new mongoose.Types.ObjectId(projectId) } },
    {
      $lookup: {
        from: "users",
        localField: "assignedTo",
        foreignField: "_id",
        as: "assignedTo",
        pipeline: [{ $project: { fullname: 1, fullName: 1, avatar: 1, profileEmoji: 1, email: 1, username: 1 } }]
      }
    },
    { $unwind: { path: "$assignedTo", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: "subtasks",
        localField: "_id",
        foreignField: "task",
        as: "subtasks"
      }
    }
  ]);

  res.status(200).json(new ApiResponse(200, tasks, "Tasks fetched successfully"));
});

export const createTask = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const { title, description, assignedTo, status, deadline } = req.body;
  
  await requireProjectAdmin(projectId, req.user._id);
  if (status === "DONE") {
    throw new ApiError(400, "Tasks can only be marked done by approving a submission");
  }

  let assignedToId = assignedTo ? new mongoose.Types.ObjectId(assignedTo) : null;
  await ensureAssigneeIsProjectMember(projectId, assignedToId);

  const task = await Task.create({
    title,
    description,
    status: status || "TODO",
    project: new mongoose.Types.ObjectId(projectId),
    assignedTo: assignedToId,
    createdBy: req.user._id,
    deadline: deadline ? new Date(deadline) : null,
  });
  await logProjectActivity({
    project: projectId,
    actor: req.user._id,
    action: "task.created",
    details: `Created task "${task.title}".`,
  });

  if (assignedToId) {
    const project = await Project.findById(projectId);
    await notifyTaskAssigned({ task, project, actor: req.user, assignedTo: assignedToId });
  }

  res.status(201).json(new ApiResponse(201, task, "Task created successfully"));
});

export const updateTask = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const { title, description, assignedTo, status, deadline } = req.body;

  const existingTask = await Task.findById(taskId);
  if (!existingTask) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(existingTask.project, req.user._id);
  if (existingTask.status === "PENDING_APPROVAL") {
    throw new ApiError(409, "Review this task submission before editing the task");
  }
  if (status === "DONE" && existingTask.status !== "DONE") {
    throw new ApiError(409, "Tasks can only be marked done by approving a submission");
  }
  if (status !== undefined && !["TODO", "IN_PROGRESS", "DONE"].includes(status)) {
    throw new ApiError(400, "Invalid status");
  }

  const hasAssignedTo = Object.prototype.hasOwnProperty.call(req.body, "assignedTo");
  const hasDeadline = Object.prototype.hasOwnProperty.call(req.body, "deadline");
  const assignedToId = hasAssignedTo
    ? assignedTo
      ? new mongoose.Types.ObjectId(assignedTo)
      : null
    : existingTask.assignedTo;
  if (hasAssignedTo) {
    await ensureAssigneeIsProjectMember(existingTask.project, assignedToId);
  }
  const nextDeadline = hasDeadline
    ? deadline
      ? new Date(deadline)
      : null
    : existingTask.deadline;
  const assignmentChanged =
    (existingTask.assignedTo?.toString() || "") !== (assignedToId?.toString() || "");
  const deadlineChanged =
    (existingTask.deadline?.toISOString() || "") !== (nextDeadline?.toISOString() || "");

  const updateFields = {
    deadlineReminderSentAt: deadlineChanged || assignmentChanged
      ? null
      : existingTask.deadlineReminderSentAt,
    deadlineReminderStages: deadlineChanged || assignmentChanged
      ? []
      : existingTask.deadlineReminderStages,
  };
  if (title !== undefined) updateFields.title = title;
  if (description !== undefined) updateFields.description = description;
  if (hasAssignedTo) updateFields.assignedTo = assignedToId;
  if (status !== undefined) updateFields.status = status;
  if (hasDeadline) updateFields.deadline = nextDeadline;

  const task = await Task.findByIdAndUpdate(
    taskId,
    updateFields,
    { new: true },
  );
  if (!task) throw new ApiError(404, "Task not found");
  await logProjectActivity({
    project: task.project,
    actor: req.user._id,
    action: status !== undefined && status !== existingTask.status ? "task.status_changed" : "task.updated",
    details: status !== undefined && status !== existingTask.status
      ? `Changed "${task.title}" status to ${status}.`
      : `Updated task "${task.title}".`,
  });

  if (assignedToId && (assignmentChanged || deadlineChanged)) {
    const project = await Project.findById(task.project);
    await notifyTaskAssigned({ task, project, actor: req.user, assignedTo: assignedToId });
  }

  res.status(200).json(new ApiResponse(200, task, "Task updated successfully"));
});

export const deleteTask = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const existingTask = await Task.findById(taskId);
  if (!existingTask) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(existingTask.project, req.user._id);

  const task = await Task.findByIdAndDelete(taskId);
  if (!task) throw new ApiError(404, "Task not found");
  await logProjectActivity({
    project: existingTask.project,
    actor: req.user._id,
    action: "task.deleted",
    details: `Deleted task "${existingTask.title}".`,
  });
  
  // also delete related subtasks
  await Subtask.deleteMany({ task: new mongoose.Types.ObjectId(taskId) });

  res.status(200).json(new ApiResponse(200, task, "Task deleted successfully"));
});

export const assignTask = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const { assignedTo, deadline } = req.body; // userId

  let assignedToId = assignedTo ? new mongoose.Types.ObjectId(assignedTo) : null;
  const existingTask = await Task.findById(taskId);
  if (!existingTask) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(existingTask.project, req.user._id);

  const assignmentChanged =
    (existingTask.assignedTo?.toString() || "") !== (assignedToId?.toString() || "");
  await ensureAssigneeIsProjectMember(existingTask.project, assignedToId);
  const update = {
    assignedTo: assignedToId,
    ...(assignmentChanged ? { deadlineReminderSentAt: null, deadlineReminderStages: [] } : {}),
  };
  if (deadline !== undefined) {
    update.deadline = deadline ? new Date(deadline) : null;
    update.deadlineReminderSentAt = null;
    update.deadlineReminderStages = [];
  }

  const task = await Task.findByIdAndUpdate(taskId, update, { new: true });
  if (!task) throw new ApiError(404, "Task not found");
  if (assignmentChanged || deadline !== undefined) {
    await logProjectActivity({
      project: task.project,
      actor: req.user._id,
      action: "task.assigned",
      details: `Updated assignment or deadline for "${task.title}".`,
    });
  }

  if (assignedToId) {
    const project = await Project.findById(task.project);
    await notifyTaskAssigned({ task, project, actor: req.user, assignedTo: assignedToId });
  }

  res.status(200).json(new ApiResponse(200, task, "Task assigned successfully"));
});

export const sendTaskDeadlineReminders = async () => {
  const now = new Date();
  const inOneDay = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const reminderStages = [
    { key: "24h", milliseconds: 24 * 60 * 60 * 1000, label: "24 hours" },
    { key: "10h", milliseconds: 10 * 60 * 60 * 1000, label: "10 hours" },
    { key: "4h", milliseconds: 4 * 60 * 60 * 1000, label: "4 hours" },
    { key: "59m", milliseconds: 59 * 60 * 1000, label: "59 minutes" },
  ];

  const tasks = await Task.find({
    assignedTo: { $ne: null },
    deadline: { $gt: now, $lte: inOneDay },
    status: { $ne: "DONE" },
  }).populate("project", "name");

  for (const task of tasks) {
    const remaining = task.deadline.getTime() - now.getTime();
    const sentStages = new Set(task.deadlineReminderStages || []);
    const stage = reminderStages.find(({ key, milliseconds }) =>
      !sentStages.has(key) &&
      remaining <= milliseconds &&
      remaining > milliseconds - 5 * 60 * 1000,
    );
    if (!stage) continue;

    const recipients = new Set([task.assignedTo.toString()]);
    const adminIds = await getProjectAdminIds(task.project._id);
    adminIds.forEach((adminId) => recipients.add(adminId.toString()));

    const deadlineText = formatDeadline(task.deadline);
    for (const recipient of recipients) {
      await createNotification({
        recipient,
        actor: task.createdBy,
        targetUser: task.assignedTo,
        project: task.project._id,
        task: task._id,
        type: NotificationTypeEnum.TASK_DEADLINE_REMINDER,
        title: `${stage.label} remaining`,
        message: `"${task.title}" is due in ${stage.label} (${deadlineText}).`,
      });
    }

    task.deadlineReminderStages = [...sentStages, stage.key];
    task.deadlineReminderSentAt = now;
    await task.save({ validateBeforeSave: false });
  }
};

export const changeTaskStatus = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const { status } = req.body;

  const validStatuses = ["TODO", "IN_PROGRESS", "DONE"];
  if (!validStatuses.includes(status)) throw new ApiError(400, "Invalid status");

  const existingTask = await Task.findById(taskId);
  if (!existingTask) throw new ApiError(404, "Task not found");
  const membership = await getProjectMembership(existingTask.project, req.user._id);
  if (!membership) throw new ApiError(403, "Access denied to this project");
  if (
    membership.role === UserRolesEnum.ADMIN &&
    status === "DONE" &&
    existingTask.status !== "DONE"
  ) {
    throw new ApiError(409, "Tasks can only be marked done by approving a submission");
  }

  if (membership.role !== UserRolesEnum.ADMIN) {
    const isAssignedToUser =
      existingTask.assignedTo?.toString() === req.user._id.toString();
    if (!isAssignedToUser) {
      throw new ApiError(403, "Members can only update tasks assigned to them");
    }
    if (existingTask.status !== "TODO" || status !== "IN_PROGRESS") {
      throw new ApiError(403, "Members can only acknowledge a To Do task");
    }
  }

  const task = await Task.findByIdAndUpdate(taskId, { status }, { new: true });
  if (!task) throw new ApiError(404, "Task not found");
  await logProjectActivity({
    project: task.project,
    actor: req.user._id,
    action: "task.status_changed",
    details: `Changed "${task.title}" status to ${status}.`,
  });

  res.status(200).json(new ApiResponse(200, task, "Task status updated successfully"));
});

export const submitTaskForReview = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const { description } = req.body;
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, "Task not found");

  const membership = await getProjectMembership(task.project, req.user._id);
  if (!membership) throw new ApiError(403, "Access denied to this project");
  if (membership.role === UserRolesEnum.ADMIN) {
    throw new ApiError(403, "Administrators do not submit tasks for review");
  }
  if (task.assignedTo?.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Members can only update tasks assigned to them");
  }
  if (task.status !== "IN_PROGRESS") {
    throw new ApiError(409, "Only an in-progress task can be submitted for review");
  }

  const updatedTask = await Task.findByIdAndUpdate(
    taskId,
    {
      $set: {
        status: "PENDING_APPROVAL",
        pendingDescription: description,
        submittedAt: new Date(),
      },
      $unset: { reviewFeedback: 1 },
    },
    { new: true, runValidators: true },
  );
  if (!updatedTask) throw new ApiError(404, "Task not found");

  const admins = await getProjectAdminIds(task.project);
  await Promise.all(
    admins.map((adminId) =>
      createNotification({
        recipient: adminId,
        actor: req.user._id,
        targetUser: req.user._id,
        project: task.project,
        task: task._id,
        type: NotificationTypeEnum.TASK_REVIEW_REQUESTED,
        title: "Task submitted for review",
        message: `${req.user.fullname || req.user.username} submitted "${task.title}" for approval.`,
      }),
    ),
  );
  await logProjectActivity({
    project: task.project,
    actor: req.user._id,
    action: "task.review_requested",
    details: `Submitted "${task.title}" for administrator review.`,
  });

  res.status(200).json(new ApiResponse(200, updatedTask, "Task submitted for review"));
});

export const reviewTask = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const { action, feedback } = req.body;
  if (action === "request_changes" && !feedback?.trim()) {
    throw new ApiError(400, "Describe the changes requested before sending the review.");
  }
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(task.project, req.user._id);
  if (task.status !== "PENDING_APPROVAL" || !task.pendingDescription) {
    throw new ApiError(409, "This task does not have a pending submission");
  }

  const approved = action === "approve";
  const updatedTask = await Task.findByIdAndUpdate(
    taskId,
    {
      $set: {
        ...(approved ? { description: task.pendingDescription } : {}),
        ...(!approved ? { reviewFeedback: feedback.trim() } : {}),
        status: approved ? "DONE" : "IN_PROGRESS",
      },
      $unset: {
        pendingDescription: 1,
        ...(!approved && { submittedAt: 1 }),
        ...(approved ? { reviewFeedback: 1 } : {}),
      },
    },
    { new: true, runValidators: true },
  );
  if (!updatedTask) throw new ApiError(404, "Task not found");

  if (task.assignedTo) {
    await createNotification({
      recipient: task.assignedTo,
      actor: req.user._id,
      targetUser: task.assignedTo,
      project: task.project,
      task: task._id,
      type: approved
        ? NotificationTypeEnum.TASK_APPROVED
        : NotificationTypeEnum.TASK_CHANGES_REQUESTED,
      title: approved ? "Task approved" : "Task needs changes",
      message: approved
        ? `Your task "${task.title}" was approved.`
        : `Your task "${task.title}" needs changes: ${feedback.trim()}`,
    });
  }

  await logProjectActivity({
    project: task.project,
    actor: req.user._id,
    action: approved ? "task.approved" : "task.changes_requested",
    details: `${approved ? "Approved" : "Requested changes to"} "${task.title}".`,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      updatedTask,
      approved ? "Task approved" : "Changes requested",
    ),
  );
});

// Subtask Controllers
export const createSubtask = asyncHandler(async (req, res) => {
  const { taskId } = req.params;
  const { title } = req.body;
  const task = await Task.findById(taskId);
  if (!task) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(task.project, req.user._id);

  const subtask = await Subtask.create({
    title,
    task: new mongoose.Types.ObjectId(taskId),
    createdBy: req.user._id
  });
  await logProjectActivity({
    project: task.project,
    actor: req.user._id,
    action: "subtask.created",
    details: `Added subtask "${subtask.title}" to "${task.title}".`,
  });

  res.status(201).json(new ApiResponse(201, subtask, "Subtask created successfully"));
});

export const updateSubtask = asyncHandler(async (req, res) => {
  const { subtaskId } = req.params;
  const { title } = req.body;

  const existingSubtask = await Subtask.findById(subtaskId).populate("task", "project title");
  if (!existingSubtask) throw new ApiError(404, "Subtask not found");
  if (!existingSubtask.task) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(existingSubtask.task.project, req.user._id);

  const subtask = await Subtask.findByIdAndUpdate(subtaskId, { title }, { new: true });
  if (!subtask) throw new ApiError(404, "Subtask not found");
  await logProjectActivity({
    project: existingSubtask.task.project,
    actor: req.user._id,
    action: "subtask.updated",
    details: `Updated a subtask in "${existingSubtask.task.title || "a task"}".`,
  });

  res.status(200).json(new ApiResponse(200, subtask, "Subtask updated successfully"));
});

export const deleteSubtask = asyncHandler(async (req, res) => {
  const { subtaskId } = req.params;
  const existingSubtask = await Subtask.findById(subtaskId).populate("task", "project title");
  if (!existingSubtask) throw new ApiError(404, "Subtask not found");
  if (!existingSubtask.task) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(existingSubtask.task.project, req.user._id);

  const subtask = await Subtask.findByIdAndDelete(subtaskId);
  if (!subtask) throw new ApiError(404, "Subtask not found");
  await logProjectActivity({
    project: existingSubtask.task.project,
    actor: req.user._id,
    action: "subtask.deleted",
    details: `Deleted a subtask from "${existingSubtask.task.title || "a task"}".`,
  });

  res.status(200).json(new ApiResponse(200, subtask, "Subtask deleted successfully"));
});

export const markSubtaskComplete = asyncHandler(async (req, res) => {
  const { subtaskId } = req.params;
  const { isCompleted } = req.body;

  const existingSubtask = await Subtask.findById(subtaskId).populate("task", "project title");
  if (!existingSubtask) throw new ApiError(404, "Subtask not found");
  if (!existingSubtask.task) throw new ApiError(404, "Task not found");
  await requireProjectAdmin(existingSubtask.task.project, req.user._id);

  const subtask = await Subtask.findByIdAndUpdate(subtaskId, { isCompleted: !!isCompleted }, { new: true });
  if (!subtask) throw new ApiError(404, "Subtask not found");
  await logProjectActivity({
    project: existingSubtask.task.project,
    actor: req.user._id,
    action: "subtask.status_changed",
    details: `${isCompleted ? "Completed" : "Reopened"} a subtask in "${existingSubtask.task.title || "a task"}".`,
  });

  res.status(200).json(new ApiResponse(200, subtask, "Subtask completion status updated successfully"));
});
