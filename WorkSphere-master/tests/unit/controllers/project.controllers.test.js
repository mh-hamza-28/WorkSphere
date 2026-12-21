import assert from "node:assert/strict";
import test from "node:test";
import { addMembersToProject } from "../../../backend/src/controllers/project.controllers.js";
import { Notification } from "../../../backend/src/models/notification.model.js";
import { Project } from "../../../backend/src/models/project.models.js";
import { ProjectMember } from "../../../backend/src/models/projectmember.models.js";
import { User } from "../../../backend/src/models/user.model.js";

test("project admins can invite an existing user who is currently logged out", async () => {
  const projectId = "507f1f77bcf86cd799439011";
  const adminId = "507f1f77bcf86cd799439012";
  const recipientId = "507f1f77bcf86cd799439013";
  const notificationId = "507f1f77bcf86cd799439014";
  const invitation = {
    _id: notificationId,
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
  };

  User.findOne = async () => ({ _id: recipientId, email: "member@example.test" });
  Project.findById = async () => ({ _id: projectId, name: "Test Project" });
  ProjectMember.findOne = async () => null;
  Notification.findOne = async () => null;
  Notification.create = async (payload) => ({ ...invitation, ...payload });
  Notification.findById = () => ({
    populate() {
      return this;
    },
    async lean() {
      return invitation;
    },
  });

  try {
    const response = await new Promise((resolve, reject) => {
      addMembersToProject(
        {
          params: { projectId },
          body: { email: "member@example.test", role: "member" },
          user: { _id: adminId, fullname: "Project Admin", username: "admin" },
        },
        {
          status(statusCode) {
            this.statusCode = statusCode;
            return this;
          },
          json(body) {
            resolve({ statusCode: this.statusCode, body });
          },
        },
        reject,
      );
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
  }
});
