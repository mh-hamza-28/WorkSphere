import assert from "node:assert/strict";
import test from "node:test";
import {
  addMembersToProject,
  getProjectById,
  requestToJoinProject,
  updateProject,
} from "../../../backend/src/controllers/project.controllers.js";
import { respondToProjectInvite } from "../../../backend/src/controllers/notification.controllers.js";
import { ActivityLog } from "../../../backend/src/models/activitylog.model.js";
import { Notification } from "../../../backend/src/models/notification.model.js";
import { Project } from "../../../backend/src/models/project.models.js";
import { ProjectMember } from "../../../backend/src/models/projectmember.models.js";
import { User } from "../../../backend/src/models/user.model.js";
import {
  createProjectSchema,
  projectIdSchema,
  updateProjectSchema,
} from "../../../backend/src/validators/validator.js";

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

test("project timeline validation rejects impossible dates and reversed ranges", () => {
  const validProject = createProjectSchema.safeParse({
    body: {
      name: "Product launch",
      timeline: { startDate: "2026-02-01", targetDate: "2026-03-01", readiness: "IN_PROGRESS" },
    },
  });
  const impossibleDate = createProjectSchema.safeParse({
    body: { name: "Product launch", timeline: { startDate: "2026-02-30" } },
  });
  const reversedRange = createProjectSchema.safeParse({
    body: {
      name: "Product launch",
      timeline: { startDate: "2026-03-01", targetDate: "2026-02-01" },
    },
  });

  assert.equal(validProject.success, true);
  assert.equal(impossibleDate.success, false);
  assert.equal(reversedRange.success, false);
});

test("project updates accept partial fields and nullable timeline dates", () => {
  const projectIdWithUpdateBody = projectIdSchema.safeParse({
    params: { projectId: "507f1f77bcf86cd799439051" },
    body: { timeline: { startDate: "2026-04-01", targetDate: "2026-04-30" } },
  });
  const partialUpdate = updateProjectSchema.safeParse({
    body: { description: "Updated description" },
  });
  const clearedTimeline = updateProjectSchema.safeParse({
    body: { timeline: { startDate: null, targetDate: null } },
  });
  const legacyTimestamp = updateProjectSchema.safeParse({
    body: {
      timeline: {
        startDate: "2026-04-01T00:00:00.000Z",
        targetDate: "2026-04-30T00:00:00.000Z",
      },
    },
  });
  const invalidTimeline = updateProjectSchema.safeParse({
    body: {
      timeline: { startDate: "2026-04-15", targetDate: "2026-04-14" },
    },
  });

  assert.equal(projectIdWithUpdateBody.success, true);
  assert.equal(partialUpdate.success, true);
  assert.equal(clearedTimeline.success, true);
  assert.equal(legacyTimestamp.success, true);
  assert.equal(legacyTimestamp.data.body.timeline.startDate, "2026-04-01");
  assert.equal(legacyTimestamp.data.body.timeline.targetDate, "2026-04-30");
  assert.equal(invalidTimeline.success, false);
});

test("timeline updates notify every project member with a summary of the changes", async () => {
  const projectId = "507f1f77bcf86cd799439051";
  const adminId = "507f1f77bcf86cd799439052";
  const memberId = "507f1f77bcf86cd799439053";
  const existingProject = {
    _id: projectId,
    name: "Product launch",
    timeline: { startDate: "2026-01-01", targetDate: "2026-02-01", readiness: "NOT_STARTED" },
  };
  const members = [{ user: adminId }, { user: memberId }];
  const originalMethods = {
    findProject: Project.findById,
    updateProject: Project.findByIdAndUpdate,
    findMembers: ProjectMember.find,
    createNotification: Notification.create,
    populateNotification: Notification.findById,
    createActivityLog: ActivityLog.create,
  };
  const createdNotifications = [];
  const activityEntries = [];

  Project.findById = async () => existingProject;
  Project.findByIdAndUpdate = async (_id, update) => ({ ...existingProject, ...update });
  ProjectMember.find = () => ({ select: async () => members });
  Notification.create = async (payload) => {
    const notification = { _id: `timeline-${createdNotifications.length}`, ...payload };
    createdNotifications.push(notification);
    return notification;
  };
  Notification.findById = (id) => ({
    populate() { return this; },
    async lean() { return createdNotifications.find((notification) => notification._id === id); },
  });
  ActivityLog.create = async (payload) => { activityEntries.push(payload); };

  try {
    const response = await responseFor(updateProject, {
      params: { projectId },
      body: {
        timeline: { startDate: "2026-02-01", targetDate: "2026-03-01", readiness: "IN_PROGRESS" },
      },
      user: { _id: adminId, fullname: "Project Admin", username: "admin" },
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(createdNotifications.map(({ recipient }) => recipient), [adminId, memberId]);
    assert.ok(createdNotifications.every(({ type }) => type === "project_timeline_updated"));
    assert.ok(createdNotifications[0].message.includes("Start date: 2026-01-01 → 2026-02-01"));
    assert.ok(activityEntries.some(({ action }) => action === "project.timeline_updated"));
  } finally {
    Project.findById = originalMethods.findProject;
    Project.findByIdAndUpdate = originalMethods.updateProject;
    ProjectMember.find = originalMethods.findMembers;
    Notification.create = originalMethods.createNotification;
    Notification.findById = originalMethods.populateNotification;
    ActivityLog.create = originalMethods.createActivityLog;
  }
});

test("project details use the membership role instead of the account role", async () => {
  const projectId = "507f1f77bcf86cd799439011";
  const originalFindById = Project.findById;
  const originalFindOne = ProjectMember.findOne;
  const project = {
    _id: projectId,
    inviteCode: "a1b2c3d4e5f6",
    $isDefault: () => false,
    toObject() {
      return { _id: projectId, inviteCode: this.inviteCode };
    },
  };
  Project.findById = async () => project;
  ProjectMember.findOne = async () => ({ role: "admin" });

  try {
    const response = await responseFor(getProjectById, {
      params: { projectId },
      user: { _id: "507f1f77bcf86cd799439012", role: "user" },
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.role, "admin");
    assert.equal(response.body.data.inviteCode, "a1b2c3d4e5f6");
  } finally {
    Project.findById = originalFindById;
    ProjectMember.findOne = originalFindOne;
  }
});

test("project admins can invite an existing user who is currently logged out", async () => {
  const projectId = "507f1f77bcf86cd799439011";
  const adminId = "507f1f77bcf86cd799439012";
  const recipientId = "507f1f77bcf86cd799439013";
  const invitation = {
    _id: "507f1f77bcf86cd799439014",
    recipient: recipientId,
    project: projectId,
    type: "project_invite",
  };
  const originalMethods = {
    findUser: User.findOne,
    findProject: Project.findById,
    findMember: ProjectMember.findOne,
    findExistingInvite: Notification.findOne,
    createNotification: Notification.create,
    populateNotification: Notification.findById,
    createActivityLog: ActivityLog.create,
  };

  User.findOne = async () => ({ _id: recipientId, email: "member@example.test" });
  Project.findById = async () => ({ _id: projectId, name: "Test Project" });
  ProjectMember.findOne = async () => null;
  Notification.findOne = async () => null;
  Notification.create = async (payload) => ({ ...invitation, ...payload });
  Notification.findById = () => ({
    populate() { return this; },
    async lean() { return invitation; },
  });
  ActivityLog.create = async (payload) => payload;

  try {
    const response = await responseFor(addMembersToProject, {
      params: { projectId },
      body: { email: "member@example.test", role: "member" },
      user: { _id: adminId, fullname: "Project Admin", username: "admin" },
    });

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.message, "Project request sent to user");
  } finally {
    User.findOne = originalMethods.findUser;
    Project.findById = originalMethods.findProject;
    ProjectMember.findOne = originalMethods.findMember;
    Notification.findOne = originalMethods.findExistingInvite;
    Notification.create = originalMethods.createNotification;
    Notification.findById = originalMethods.populateNotification;
    ActivityLog.create = originalMethods.createActivityLog;
  }
});

test("project join-code requests notify project administrators for approval", async () => {
  const projectId = "507f1f77bcf86cd799439021";
  const adminId = "507f1f77bcf86cd799439022";
  const requesterId = "507f1f77bcf86cd799439023";
  const requestId = "507f1f77bcf86cd799439024";
  const project = { _id: projectId, name: "Joinable Project" };
  const originalMethods = {
    findProject: Project.findOne,
    findMember: ProjectMember.findOne,
    findAdmins: ProjectMember.find,
    findPending: Notification.findOne,
    createNotification: Notification.create,
    populateNotification: Notification.findById,
    createActivityLog: ActivityLog.create,
  };
  let notificationPayload;
  let activityPayload;

  Project.findOne = async () => project;
  ProjectMember.findOne = async () => null;
  ProjectMember.find = () => ({ select: async () => [{ user: adminId }] });
  Notification.findOne = async () => null;
  Notification.create = async (payload) => {
    notificationPayload = payload;
    return { _id: requestId, ...payload };
  };
  Notification.findById = () => ({
    populate() { return this; },
    async lean() { return { _id: requestId, ...notificationPayload }; },
  });
  ActivityLog.create = async (payload) => { activityPayload = payload; };

  try {
    const response = await responseFor(requestToJoinProject, {
      params: { inviteCode: "a1b2c3d4e5f6" },
      user: { _id: requesterId, fullname: "New Member", username: "newmember" },
    });

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.message, "Join request sent to project administrators");
    assert.equal(notificationPayload.recipient, adminId);
    assert.equal(notificationPayload.targetUser, requesterId);
    assert.equal(notificationPayload.type, "project_join_request");
    assert.equal(notificationPayload.invitationStatus, "pending");
    assert.equal(activityPayload.action, "member.join_requested");
  } finally {
    Project.findOne = originalMethods.findProject;
    ProjectMember.findOne = originalMethods.findMember;
    ProjectMember.find = originalMethods.findAdmins;
    Notification.findOne = originalMethods.findPending;
    Notification.create = originalMethods.createNotification;
    Notification.findById = originalMethods.populateNotification;
    ActivityLog.create = originalMethods.createActivityLog;
  }
});

test("a project administrator approval adds the requester as a member", async () => {
  const projectId = "507f1f77bcf86cd799439031";
  const adminId = "507f1f77bcf86cd799439032";
  const requesterId = "507f1f77bcf86cd799439033";
  const inviteId = "507f1f77bcf86cd799439034";
  const project = { _id: projectId, name: "Joinable Project" };
  const invite = {
    _id: inviteId,
    project,
    actor: { _id: requesterId, fullname: "New Member", username: "newmember" },
    targetUser: { _id: requesterId, fullname: "New Member", username: "newmember" },
    type: "project_join_request",
    invitationStatus: "pending",
    async save() {},
  };
  const originalMethods = {
    findInvite: Notification.findOne,
    findProject: Project.findById,
    isAdmin: ProjectMember.exists,
    addMember: ProjectMember.findOneAndUpdate,
    createNotification: Notification.create,
    findNotification: Notification.findById,
    updateNotifications: Notification.updateMany,
    createActivityLog: ActivityLog.create,
  };
  let memberUpdate;
  const createdNotifications = [];
  let activityPayload;

  Notification.findOne = () => ({ populate: async () => invite });
  Project.findById = async () => project;
  ProjectMember.exists = async () => ({ _id: "admin-membership" });
  ProjectMember.findOneAndUpdate = async (filter, update) => {
    memberUpdate = { filter, update };
    return update;
  };
  Notification.create = async (payload) => {
    const notification = { _id: `notification-${createdNotifications.length}`, ...payload };
    createdNotifications.push(notification);
    return notification;
  };
  Notification.findById = (id) => ({
    populate() { return this; },
    async lean() {
      return id === inviteId
        ? invite
        : createdNotifications.find((notification) => notification._id === id);
    },
  });
  Notification.updateMany = async () => {};
  ActivityLog.create = async (payload) => { activityPayload = payload; };

  try {
    const response = await responseFor(respondToProjectInvite, {
      params: { notificationId: inviteId },
      body: { action: "accept" },
      user: { _id: adminId, fullname: "Project Admin", username: "admin" },
    });

    assert.equal(response.statusCode, 200);
    assert.equal(memberUpdate.filter.user.toString(), requesterId);
    assert.equal(memberUpdate.update.role, "member");
    assert.equal(createdNotifications[0].recipient, requesterId);
    assert.equal(createdNotifications[0].type, "project_join_approved");
    assert.equal(activityPayload.action, "member.join_approved");
  } finally {
    Notification.findOne = originalMethods.findInvite;
    Project.findById = originalMethods.findProject;
    ProjectMember.exists = originalMethods.isAdmin;
    ProjectMember.findOneAndUpdate = originalMethods.addMember;
    Notification.create = originalMethods.createNotification;
    Notification.findById = originalMethods.findNotification;
    Notification.updateMany = originalMethods.updateNotifications;
    ActivityLog.create = originalMethods.createActivityLog;
  }
});
