import assert from "node:assert/strict";
import test from "node:test";
import {
  addMembersToProject,
  getProjectById,
  requestToJoinProject,
} from "../../../backend/src/controllers/project.controllers.js";
import { respondToProjectInvite } from "../../../backend/src/controllers/notification.controllers.js";
import { ActivityLog } from "../../../backend/src/models/activitylog.model.js";
import { Notification } from "../../../backend/src/models/notification.model.js";
import { Project } from "../../../backend/src/models/project.models.js";
import { ProjectMember } from "../../../backend/src/models/projectmember.models.js";
import { User } from "../../../backend/src/models/user.model.js";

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
