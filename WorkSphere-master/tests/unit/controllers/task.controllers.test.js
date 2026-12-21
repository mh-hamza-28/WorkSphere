import assert from "node:assert/strict";
import test from "node:test";
import { ProjectMember } from "../../../backend/src/models/projectmember.models.js";
import { Task } from "../../../backend/src/models/task.models.js";
import { assignTask } from "../../../backend/src/controllers/task.controllers.js";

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
  let update;

  ProjectMember.findOne = async () => ({ _id: "member" });
  Task.findById = async () => task;
  Task.findByIdAndUpdate = async (_id, fields) => {
    update = fields;
    return { ...task, ...fields };
  };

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
    return accessChecks === 1 ? { _id: "member" } : null;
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
