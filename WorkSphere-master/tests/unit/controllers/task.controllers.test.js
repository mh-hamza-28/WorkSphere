import assert from "node:assert/strict";
import test from "node:test";
import { ProjectMember } from "../../../backend/src/models/projectmember.models.js";
import { Task } from "../../../backend/src/models/task.models.js";
import { Subtask } from "../../../backend/src/models/subtask.models.js";
import {
  assignTask,
  changeTaskStatus,
  createSubtask,
  reviewTask,
  submitTaskForReview,
} from "../../../backend/src/controllers/task.controllers.js";
import { ActivityLog } from "../../../backend/src/models/activitylog.model.js";
import { Notification } from "../../../backend/src/models/notification.model.js";

const responseFor = (handler, req) =>
  new Promise((resolve, reject) => {
    let statusCode;
    handler(
      req,
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(body) {
          resolve({ statusCode, body });
        },
      },
      reject,
    );
  });

test("reassigning a task clears its previous deadline reminder marker", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const userId = "507f1f77bcf86cd799439012";
  const task = {
    _id: taskId,
    project: projectId,
    assignedTo: "507f1f77bcf86cd799439014",
    deadlineReminderSentAt: new Date(),
  };
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalFindByIdAndUpdate = Task.findByIdAndUpdate;
  const originalCreateActivityLog = ActivityLog.create;
  let update;

  ProjectMember.findOne = async () => ({ _id: "member", role: "admin" });
  Task.findById = async () => task;
  Task.findByIdAndUpdate = async (_id, fields) => {
    update = fields;
    return { ...task, ...fields };
  };
  ActivityLog.create = async (payload) => payload;

  try {
    const result = await responseFor(assignTask, {
      params: { taskId },
      body: {},
      user: { _id: userId },
    });

    assert.equal(result.statusCode, 200);
    assert.equal(update.assignedTo, null);
    assert.equal(update.deadlineReminderSentAt, null);
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Task.findByIdAndUpdate = originalFindByIdAndUpdate;
    ActivityLog.create = originalCreateActivityLog;
  }
});

test("task assignment rejects a user who is not a project member", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const actorId = "507f1f77bcf86cd799439012";
  const outsideUserId = "507f1f77bcf86cd799439014";
  const task = {
    _id: taskId,
    project: projectId,
    assignedTo: null,
    deadlineReminderSentAt: null,
  };
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalFindByIdAndUpdate = Task.findByIdAndUpdate;
  let accessChecks = 0;
  let updateCalled = false;

  ProjectMember.findOne = async () => {
    accessChecks += 1;
    return accessChecks === 1 ? { _id: "member", role: "admin" } : null;
  };
  Task.findById = async () => task;
  Task.findByIdAndUpdate = async () => {
    updateCalled = true;
    return task;
  };

  try {
    await assert.rejects(
      responseFor(assignTask, {
        params: { taskId },
        body: { assignedTo: outsideUserId },
        user: { _id: actorId },
      }),
      { statusCode: 400, message: "Assignee must be a member of this project" },
    );
    assert.equal(updateCalled, false);
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Task.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
});

test("members can acknowledge only their assigned To Do tasks", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const memberId = "507f1f77bcf86cd799439012";
  const task = { _id: taskId, project: projectId, assignedTo: memberId, status: "TODO", title: "Work" };
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalFindByIdAndUpdate = Task.findByIdAndUpdate;
  const originalCreateActivityLog = ActivityLog.create;
  let update;

  ProjectMember.findOne = async () => ({ role: "member" });
  Task.findById = async () => task;
  Task.findByIdAndUpdate = async (_id, fields) => {
    update = fields;
    return { ...task, ...fields };
  };
  ActivityLog.create = async (payload) => payload;

  try {
    const result = await responseFor(changeTaskStatus, {
      params: { taskId },
      body: { status: "IN_PROGRESS" },
      user: { _id: memberId },
    });

    assert.equal(result.statusCode, 200);
    assert.deepEqual(update, { status: "IN_PROGRESS" });
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Task.findByIdAndUpdate = originalFindByIdAndUpdate;
    ActivityLog.create = originalCreateActivityLog;
  }
});

test("members cannot acknowledge tasks assigned to someone else", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalFindByIdAndUpdate = Task.findByIdAndUpdate;
  let updateCalled = false;

  ProjectMember.findOne = async () => ({ role: "member" });
  Task.findById = async () => ({
    _id: taskId,
    project: projectId,
    assignedTo: "507f1f77bcf86cd799439014",
    status: "TODO",
  });
  Task.findByIdAndUpdate = async () => {
    updateCalled = true;
  };

  try {
    await assert.rejects(
      responseFor(changeTaskStatus, {
        params: { taskId },
        body: { status: "IN_PROGRESS" },
        user: { _id: "507f1f77bcf86cd799439012" },
      }),
      { statusCode: 403, message: "Members can only update tasks assigned to them" },
    );
    assert.equal(updateCalled, false);
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Task.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
});

test("administrators cannot mark a task done without approving a submission", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalFindByIdAndUpdate = Task.findByIdAndUpdate;
  let updateCalled = false;

  ProjectMember.findOne = async () => ({ role: "admin" });
  Task.findById = async () => ({
    _id: taskId,
    project: projectId,
    status: "IN_PROGRESS",
  });
  Task.findByIdAndUpdate = async () => {
    updateCalled = true;
  };

  try {
    await assert.rejects(
      responseFor(changeTaskStatus, {
        params: { taskId },
        body: { status: "DONE" },
        user: { _id: "507f1f77bcf86cd799439014" },
      }),
      { statusCode: 409, message: "Tasks can only be marked done by approving a submission" },
    );
    assert.equal(updateCalled, false);
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Task.findByIdAndUpdate = originalFindByIdAndUpdate;
  }
});

test("a member submission moves an in-progress task to pending approval", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const memberId = "507f1f77bcf86cd799439012";
  const adminId = "507f1f77bcf86cd799439014";
  const task = {
    _id: taskId,
    project: projectId,
    assignedTo: memberId,
    title: "Work",
    status: "IN_PROGRESS",
  };
  const originalMethods = {
    findOne: ProjectMember.findOne,
    find: ProjectMember.find,
    findById: Task.findById,
    findByIdAndUpdate: Task.findByIdAndUpdate,
    createActivityLog: ActivityLog.create,
    createNotification: Notification.create,
    findNotification: Notification.findById,
  };
  let update;
  let notificationPayload;

  ProjectMember.findOne = async () => ({ role: "member" });
  ProjectMember.find = () => ({ select: async () => [{ user: adminId }] });
  Task.findById = async () => task;
  Task.findByIdAndUpdate = async (_id, fields) => {
    update = fields;
    return { ...task, ...fields };
  };
  ActivityLog.create = async (payload) => payload;
  Notification.create = async (payload) => {
    notificationPayload = payload;
    return { _id: "notification-id" };
  };
  Notification.findById = () => ({
    populate() {
      return this;
    },
    async lean() {
      return { recipient: adminId };
    },
  });

  try {
    const result = await responseFor(submitTaskForReview, {
      params: { taskId },
      body: { description: "Completed work" },
      user: { _id: memberId, fullname: "Member", username: "member" },
    });

    assert.equal(result.statusCode, 200);
    assert.deepEqual(update, {
      status: "PENDING_APPROVAL",
      pendingDescription: "Completed work",
    });
    assert.equal(notificationPayload.recipient, adminId);
  } finally {
    ProjectMember.findOne = originalMethods.findOne;
    ProjectMember.find = originalMethods.find;
    Task.findById = originalMethods.findById;
    Task.findByIdAndUpdate = originalMethods.findByIdAndUpdate;
    ActivityLog.create = originalMethods.createActivityLog;
    Notification.create = originalMethods.createNotification;
    Notification.findById = originalMethods.findNotification;
  }
});

test("members cannot create subtasks", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalCreate = Subtask.create;
  let created = false;

  ProjectMember.findOne = async () => ({ role: "member" });
  Task.findById = async () => ({ _id: taskId, project: projectId });
  Subtask.create = async () => {
    created = true;
  };

  try {
    await assert.rejects(
      responseFor(createSubtask, {
        params: { taskId },
        body: { title: "Child task" },
        user: { _id: "507f1f77bcf86cd799439012" },
      }),
      { statusCode: 403, message: "Only project administrators can perform this action" },
    );
    assert.equal(created, false);
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Subtask.create = originalCreate;
  }
});

test("administrator change requests restore the task to in progress", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const task = {
    _id: taskId,
    project: projectId,
    assignedTo: null,
    title: "Work",
    status: "PENDING_APPROVAL",
    pendingDescription: "Completed work",
  };
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalFindByIdAndUpdate = Task.findByIdAndUpdate;
  const originalCreateActivityLog = ActivityLog.create;
  let update;

  ProjectMember.findOne = async () => ({ role: "admin" });
  Task.findById = async () => task;
  Task.findByIdAndUpdate = async (_id, fields) => {
    update = fields;
    return task;
  };
  ActivityLog.create = async (payload) => payload;

  try {
    const result = await responseFor(reviewTask, {
      params: { taskId },
      body: { action: "request_changes" },
      user: { _id: "507f1f77bcf86cd799439014" },
    });

    assert.equal(result.statusCode, 200);
    assert.equal(update.$set.status, "IN_PROGRESS");
    assert.deepEqual(update.$unset, { pendingDescription: 1 });
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Task.findByIdAndUpdate = originalFindByIdAndUpdate;
    ActivityLog.create = originalCreateActivityLog;
  }
});

test("administrator approval marks a pending task done and clears the submission", async () => {
  const taskId = "507f1f77bcf86cd799439013";
  const projectId = "507f1f77bcf86cd799439011";
  const task = {
    _id: taskId,
    project: projectId,
    assignedTo: null,
    title: "Work",
    status: "PENDING_APPROVAL",
    pendingDescription: "Completed work",
  };
  const originalFindOne = ProjectMember.findOne;
  const originalFindById = Task.findById;
  const originalFindByIdAndUpdate = Task.findByIdAndUpdate;
  const originalCreateActivityLog = ActivityLog.create;
  let update;

  ProjectMember.findOne = async () => ({ role: "admin" });
  Task.findById = async () => task;
  Task.findByIdAndUpdate = async (_id, fields) => {
    update = fields;
    return { ...task, ...fields.$set };
  };
  ActivityLog.create = async (payload) => payload;

  try {
    const result = await responseFor(reviewTask, {
      params: { taskId },
      body: { action: "approve" },
      user: { _id: "507f1f77bcf86cd799439014" },
    });

    assert.equal(result.statusCode, 200);
    assert.equal(update.$set.status, "DONE");
    assert.equal(update.$set.description, "Completed work");
    assert.deepEqual(update.$unset, { pendingDescription: 1 });
  } finally {
    ProjectMember.findOne = originalFindOne;
    Task.findById = originalFindById;
    Task.findByIdAndUpdate = originalFindByIdAndUpdate;
    ActivityLog.create = originalCreateActivityLog;
  }
});
