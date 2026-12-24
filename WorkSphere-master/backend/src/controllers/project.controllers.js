import { User } from "../models/user.model.js";
import { Project } from "../models/project.models.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import mongoose from "mongoose";
import { AvailableUserRole, UserRolesEnum } from "../utils/constants.js";
import { Notification, NotificationTypeEnum } from "../models/notification.model.js";
import { createNotification } from "../services/notification.service.js";
import { logProjectActivity } from "../services/activitylog.service.js";
import { ActivityLog } from "../models/activitylog.model.js";
import crypto from "crypto";

const timelineReadinessLabels = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  READY_FOR_REVIEW: "Ready for review",
  COMPLETED: "Completed",
};

const getProjects = asyncHandler(async (req, res) => {
  const projects = await ProjectMember.aggregate([
    {
      $match: {
        user: new mongoose.Types.ObjectId(req.user._id),
      },
    },
    {
      $lookup: {
        from: "projects",
        localField: "project",
        foreignField: "_id",
        as: "project",
      },
    },
    {
      $unwind: "$project",
    },
    {
      $lookup: {
        from: "projectmembers",
        localField: "project._id",
        foreignField: "project",
        as: "projectMembers",
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "project.createdBy",
        foreignField: "_id",
        as: "projectOwner",
      },
    },
    {
      $addFields: {
        "project.members": {
          $size: "$projectMembers",
        },
        "project.ownerName": {
          $ifNull: [
            { $arrayElemAt: ["$projectOwner.fullname", 0] },
            { $ifNull: [{ $arrayElemAt: ["$projectOwner.username", 0] }, "Project owner"] },
          ],
        },
        "project.isOwner": { $eq: ["$project.createdBy", "$user"] },
      },
    },
    {
      $project: {
        project: {
          _id: 1,
          name: 1,
          description: 1,
          timeline: 1,
          members: 1,
          createdAt: 1,
          createdBy: 1,
          ownerName: 1,
          isOwner: 1,
        },
        role: 1,
        _id: 0,
      },
    },
  ]);

  return res
    .status(200)
    .json(new ApiResponse(200, projects, "Projects fetched successfully"));
});

const getProjectById = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  let project = await Project.findById(projectId);

  if (!project) {
    throw new ApiError(404, "Project not found");
  }
  const membership = await ProjectMember.findOne({
    project: new mongoose.Types.ObjectId(projectId),
    user: new mongoose.Types.ObjectId(req.user._id),
  });
  if (!membership) throw new ApiError(403, "Access denied to this project");
  if (
    membership.role === UserRolesEnum.ADMIN &&
    (!project.inviteCode || project.$isDefault("inviteCode"))
  ) {
    project.inviteCode = crypto.randomBytes(6).toString("hex");
    await project.save({ validateBeforeSave: false });
  }
  project = project.toObject();
  project.role = membership.role;
  if (membership.role !== UserRolesEnum.ADMIN) delete project.inviteCode;

  return res
    .status(200)
    .json(new ApiResponse(200, project, "Project fetched successfully"));
});

const createProject = asyncHandler(async (req, res) => {
  const { name, description, timeline } = req.body;

  const project = await Project.create({
    name,
    description,
    timeline,
    createdBy: new mongoose.Types.ObjectId(req.user._id),
  });

  await ProjectMember.create({
    user: new mongoose.Types.ObjectId(req.user._id),
    project: new mongoose.Types.ObjectId(project._id),
    role: UserRolesEnum.ADMIN,
  });

  await createNotification({
    recipient: req.user._id,
    actor: req.user._id,
    project: project._id,
    type: NotificationTypeEnum.PROJECT_CREATED,
    title: "New project created",
    message: `${project.name} was created by ${req.user.fullname || req.user.username}.`,
  });
  await logProjectActivity({
    project: project._id,
    actor: req.user._id,
    action: "project.created",
    details: `Created project "${project.name}".`,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, project, "Project created Successfully"));
});

const updateProject = asyncHandler(async (req, res) => {
  const { name, description, timeline } = req.body;
  const { projectId } = req.params;

  const existingProject = await Project.findById(projectId);
  if (!existingProject) throw new ApiError(404, "Project not found");

  const previousTimeline = existingProject.timeline?.toObject?.() || existingProject.timeline || {};
  const nextTimeline = timeline
    ? {
        startDate: timeline.startDate || null,
        targetDate: timeline.targetDate || null,
        readiness: timeline.readiness || "NOT_STARTED",
      }
    : null;
  const timelineFields = [
    ["startDate", "Start date"],
    ["targetDate", "Target date"],
    ["readiness", "Readiness"],
  ];
  const timelineChanges = nextTimeline
    ? timelineFields.filter(([field]) => {
        const previousValue = previousTimeline[field] || (field === "readiness" ? "NOT_STARTED" : null);
        return previousValue !== nextTimeline[field];
      })
    : [];
  const project = await Project.findByIdAndUpdate(
    projectId,
    {
      ...(name !== undefined && { name }),
      ...(description !== undefined && { description }),
      ...(nextTimeline && { timeline: nextTimeline }),
    },
    { new: true, runValidators: true },
  );

  if (!project) {
    throw new ApiError(404, "Project not found");
  }
  await logProjectActivity({
    project: project._id,
    actor: req.user._id,
    action: "project.updated",
    details: `Updated project "${project.name}".`,
  });

  if (timelineChanges.length > 0) {
    const changedFields = timelineChanges.map(([field, label]) => {
      const beforeValue = previousTimeline[field] || (field === "readiness" ? "NOT_STARTED" : null);
      const afterValue = nextTimeline[field] || (field === "readiness" ? "NOT_STARTED" : null);
      const before = field === "readiness" ? timelineReadinessLabels[beforeValue] : beforeValue || "Not set";
      const after = field === "readiness" ? timelineReadinessLabels[afterValue] : afterValue || "Not set";
      return `${label}: ${before} → ${after}`;
    });
    const members = await ProjectMember.find({ project: project._id }).select("user");
    const actorName = req.user.fullname || req.user.username || "A project admin";
    const changeSummary = changedFields.join("; ");
    await logProjectActivity({
      project: project._id,
      actor: req.user._id,
      action: "project.timeline_updated",
      details: `${actorName} updated the project timeline. ${changeSummary}.`,
    });
    await Promise.all(
      members.map(({ user }) =>
        createNotification({
          recipient: user,
          actor: req.user._id,
          project: project._id,
          type: NotificationTypeEnum.PROJECT_TIMELINE_UPDATED,
          title: "Project timeline updated",
          message: `${actorName} updated ${project.name}'s timeline. ${changeSummary}.`,
        }),
      ),
    );
  }
  return res
    .status(200)
    .json(new ApiResponse(200, project, "Project updated successfully"));
});

const deleteProject = asyncHandler(async (req, res) => {
  const { projectId } = req.params;

  const project = await Project.findByIdAndDelete(projectId);
  if (!project) {
    throw new ApiError(404, "Project not found");
  }
  await logProjectActivity({
    project: project._id,
    actor: req.user._id,
    action: "project.deleted",
    details: `Deleted project "${project.name}".`,
  });
  return res
    .status(200)
    .json(new ApiResponse(200, project, "Project deleted successfully"));
});

const addMembersToProject = asyncHandler(async (req, res) => {
  const { email, role } = req.body;
  const { projectId } = req.params;
  const user = await User.findOne({ email: email.toLowerCase() });

  if (!user) {
    throw new ApiError(404, "User does not exists");
  }

  if (user._id.toString() === req.user._id.toString()) {
    throw new ApiError(400, "You are already a project member");
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  const existingMember = await ProjectMember.findOne({
    user: new mongoose.Types.ObjectId(user._id),
    project: new mongoose.Types.ObjectId(projectId),
  });

  if (existingMember) {
    throw new ApiError(409, "User is already a project member");
  }

  const existingInvite = await Notification.findOne({
    recipient: user._id,
    targetUser: user._id,
    project: new mongoose.Types.ObjectId(projectId),
    type: NotificationTypeEnum.PROJECT_INVITE,
    invitationStatus: "pending",
  });

  if (existingInvite) {
    throw new ApiError(409, "A pending request already exists for this user");
  }

  const invite = await createNotification({
    recipient: user._id,
    actor: req.user._id,
    targetUser: user._id,
    project: projectId,
    type: NotificationTypeEnum.PROJECT_INVITE,
    title: "Project invitation",
    message: `${req.user.fullname || req.user.username} invited you to ${project.name}.`,
    role,
    invitationStatus: "pending",
  });
  await logProjectActivity({
    project: projectId,
    actor: req.user._id,
    action: "member.invited",
    details: `Invited ${user.fullname || user.username || user.email} to the project.`,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, invite, "Project request sent to user"));
});

const getProjectByInviteCode = asyncHandler(async (req, res) => {
  const { inviteCode } = req.params;
  const project = await Project.findOne(
    inviteCode.length === 24
      ? { $or: [{ inviteCode: inviteCode.toLowerCase() }, { _id: inviteCode }] }
      : { inviteCode: inviteCode.toLowerCase() },
  ).populate("createdBy", "fullname username");

  if (!project) throw new ApiError(404, "Project code not found");

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        _id: project._id,
        name: project.name,
        description: project.description,
        createdAt: project.createdAt,
        ownerName: project.createdBy?.fullname || project.createdBy?.username || "Project owner",
      },
      "Project found",
    ),
  );
});

const requestToJoinProject = asyncHandler(async (req, res) => {
  const { inviteCode } = req.params;
  const project = await Project.findOne(
    inviteCode.length === 24
      ? { $or: [{ inviteCode: inviteCode.toLowerCase() }, { _id: inviteCode }] }
      : { inviteCode: inviteCode.toLowerCase() },
  );
  if (!project) throw new ApiError(404, "Project code not found");

  const existingMember = await ProjectMember.findOne({
    user: req.user._id,
    project: project._id,
  });
  if (existingMember) throw new ApiError(409, "You are already a project member");

  const existingRequest = await Notification.findOne({
    targetUser: req.user._id,
    project: project._id,
    type: NotificationTypeEnum.PROJECT_JOIN_REQUEST,
    invitationStatus: "pending",
  });
  if (existingRequest) throw new ApiError(409, "Your request to join this project is pending");

  const admins = await ProjectMember.find({
    project: project._id,
    role: UserRolesEnum.ADMIN,
  }).select("user");
  if (admins.length === 0) throw new ApiError(409, "This project has no available administrators");

  const notifications = await Promise.all(
    admins.map(({ user }) =>
      createNotification({
        recipient: user,
        actor: req.user._id,
        targetUser: req.user._id,
        project: project._id,
        type: NotificationTypeEnum.PROJECT_JOIN_REQUEST,
        title: "Project join request",
        message: `${req.user.fullname || req.user.username} requested to join ${project.name}.`,
        role: UserRolesEnum.MEMBER,
        invitationStatus: "pending",
      }),
    ),
  );
  await logProjectActivity({
    project: project._id,
    actor: req.user._id,
    action: "member.join_requested",
    details: `${req.user.fullname || req.user.username} requested to join the project.`,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, notifications[0], "Join request sent to project administrators"));
});

const getProjectActivityLogs = asyncHandler(async (req, res) => {
  const logs = await ActivityLog.find({
    project: req.params.projectId,
  })
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("actor", "fullname username email")
    .lean();

  return res.status(200).json(new ApiResponse(200, logs, "Project activity logs fetched"));
});

const getUserActivityLogs = asyncHandler(async (req, res) => {
  const logs = await ActivityLog.find({ actor: req.user._id })
    .sort({ createdAt: -1 })
    .limit(500)
    .populate("project", "name")
    .populate("actor", "fullname username email")
    .lean();

  return res.status(200).json(new ApiResponse(200, logs, "User activity logs fetched"));
});

const getProjectMembers = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const project = await Project.findById(projectId);

  if (!project) {
    throw new ApiError(404, "Project not found");
  }

  const projectMembers = await ProjectMember.aggregate([
    {
      $match: {
        project: new mongoose.Types.ObjectId(projectId),
      },
    },

    {
      $lookup: {
        from: "users",
        localField: "user",
        foreignField: "_id",
        as: "user",
        pipeline: [
          {
            $project: {
              _id: 1,
              username: 1,
              fullname: 1,
              fullName: 1,
              email: 1,
              avatar: 1,
              profileEmoji: 1,
            },
          },
        ],
      },
    },
    {
      $addFields: {
        user: {
          $arrayElemAt: ["$user", 0],
        },
      },
    },
    {
      $project: {
        project: 1,
        user: 1,
        role: 1,
        createdAt: 1,
        updatedAt: 1,
        _id: 0,
      },
    },
  ]);

  return res
    .status(200)
    .json(new ApiResponse(200, projectMembers, "Project members fetched"));
});

const updateMemberRole = asyncHandler(async (req, res) => {
  const { projectId, userId } = req.params;
  const { newRole } = req.body;

  if (!AvailableUserRole.includes(newRole)) {
    throw new ApiError(400, "Invalid Role");
  }

  let projectMember = await ProjectMember.findOne({
    project: new mongoose.Types.ObjectId(projectId),
    user: new mongoose.Types.ObjectId(userId),
  });

  if (!projectMember) {
    throw new ApiError(400, "Project member not found");
  }

  const previousRole = projectMember.role;
  projectMember = await ProjectMember.findByIdAndUpdate(
    projectMember._id,
    {
      role: newRole,
    },
    { new: true },
  );

  if (!projectMember) {
    throw new ApiError(400, "Project member not found");
  }

  const project = await Project.findById(projectId);
  await logProjectActivity({
    project: projectId,
    actor: req.user._id,
    action: "member.role_updated",
    details: `Changed a project member's role from ${previousRole} to ${newRole} in ${project?.name || "the project"}.`,
  });

  await createNotification({
    recipient: userId,
    actor: req.user._id,
    targetUser: userId,
    project: projectId,
    type: NotificationTypeEnum.ROLE_ASSIGNED,
    title: "Role assigned",
    message: `${req.user.fullname || req.user.username} assigned you the ${newRole} role in ${project?.name || "a project"}.`,
    role: newRole,
  });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        projectMember,
        "Project member role updated successfully",
      ),
    );
});

const deleteMember = asyncHandler(async (req, res) => {
  const { projectId, userId } = req.params;

  let projectMember = await ProjectMember.findOne({
    project: new mongoose.Types.ObjectId(projectId),
    user: new mongoose.Types.ObjectId(userId),
  });

  if (!projectMember) {
    throw new ApiError(400, "Project member not found");
  }
  const removedUser = await User.findById(userId).select("fullname username email");
  const project = await Project.findById(projectId);
  await logProjectActivity({
    project: projectId,
    actor: req.user._id,
    action: "member.removed",
    details: `Removed ${removedUser?.fullname || removedUser?.username || removedUser?.email || "a member"} from the project.`,
  });

  projectMember = await ProjectMember.findByIdAndDelete(projectMember._id);

  if (!projectMember) {
    throw new ApiError(400, "Project member not found");
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        projectMember,
        "Project member deleted successfully",
      ),
    );
});

export {
  addMembersToProject,
  createProject,
  deleteMember,
  getProjects,
  getProjectById,
  getProjectMembers,
  updateProject,
  deleteProject,
  updateMemberRole,
  getProjectByInviteCode,
  requestToJoinProject,
  getProjectActivityLogs,
  getUserActivityLogs,
};
