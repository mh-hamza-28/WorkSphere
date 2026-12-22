import mongoose from "mongoose";
import { Notification, NotificationTypeEnum } from "../models/notification.model.js";
import { ProjectMember } from "../models/projectmember.models.js";
import { Project } from "../models/project.models.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { createNotification } from "../services/notification.service.js";
import { UserRolesEnum } from "../utils/constants.js";
import { logProjectActivity } from "../services/activitylog.service.js";

const notificationPopulate = [
  { path: "actor", select: "username fullname email avatar" },
  { path: "targetUser", select: "username fullname email avatar" },
  { path: "project", select: "name createdAt" },
  { path: "task", select: "title status deadline" },
];

export const getNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ recipient: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate(notificationPopulate)
    .lean();

  res
    .status(200)
    .json(new ApiResponse(200, notifications, "Notifications fetched"));
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, recipient: req.user._id },
    { read: true },
    { new: true },
  ).populate(notificationPopulate);

  if (!notification) throw new ApiError(404, "Notification not found");

  res
    .status(200)
    .json(new ApiResponse(200, notification, "Notification marked as read"));
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, read: false },
    { $set: { read: true } },
  );

  res
    .status(200)
    .json(new ApiResponse(200, {}, "Notifications marked as read"));
});

export const respondToProjectInvite = asyncHandler(async (req, res) => {
  const { notificationId } = req.params;
  const { action } = req.body;

  if (!["accept", "reject"].includes(action)) {
    throw new ApiError(400, "Action must be accept or reject");
  }

  const invite = await Notification.findOne({
    _id: notificationId,
    recipient: req.user._id,
    type: {
      $in: [
        NotificationTypeEnum.PROJECT_INVITE,
        NotificationTypeEnum.PROJECT_JOIN_REQUEST,
      ],
    },
    invitationStatus: "pending",
  }).populate("project actor targetUser");

  if (!invite) throw new ApiError(404, "Pending invitation not found");

  const project = await Project.findById(invite.project?._id);
  if (!project) throw new ApiError(404, "Project not found");
  const isJoinRequest = invite.type === NotificationTypeEnum.PROJECT_JOIN_REQUEST;

  if (isJoinRequest) {
    const isAdmin = await ProjectMember.exists({
      project: project._id,
      user: req.user._id,
      role: UserRolesEnum.ADMIN,
    });
    if (!isAdmin) throw new ApiError(403, "Only project administrators can review join requests");
  }

  invite.invitationStatus = action === "accept" ? "accepted" : "rejected";
  invite.read = true;
  invite.respondedAt = new Date();
  await invite.save();

  if (action === "accept") {
    const memberUserId = isJoinRequest ? invite.targetUser._id : req.user._id;
    await ProjectMember.findOneAndUpdate(
      {
        user: new mongoose.Types.ObjectId(memberUserId),
        project: new mongoose.Types.ObjectId(invite.project._id),
      },
      {
        user: new mongoose.Types.ObjectId(memberUserId),
        project: new mongoose.Types.ObjectId(invite.project._id),
        role: isJoinRequest ? UserRolesEnum.MEMBER : invite.role || UserRolesEnum.MEMBER,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    await createNotification({
      recipient: isJoinRequest ? invite.targetUser._id : invite.actor._id,
      actor: req.user._id,
      targetUser: isJoinRequest ? invite.targetUser._id : req.user._id,
      project: invite.project._id,
      type: isJoinRequest
        ? NotificationTypeEnum.PROJECT_JOIN_APPROVED
        : NotificationTypeEnum.PROJECT_INVITE_ACCEPTED,
      title: isJoinRequest ? "Project join request approved" : "User added to project",
      message: isJoinRequest
        ? `Your request to join ${project.name} was approved.`
        : `${req.user.fullname || req.user.username} accepted ${project.name}.`,
    });
  } else {
    await createNotification({
      recipient: isJoinRequest ? invite.targetUser._id : invite.actor._id,
      actor: req.user._id,
      targetUser: isJoinRequest ? invite.targetUser._id : req.user._id,
      project: invite.project._id,
      type: isJoinRequest
        ? NotificationTypeEnum.PROJECT_JOIN_REJECTED
        : NotificationTypeEnum.PROJECT_INVITE_REJECTED,
      title: isJoinRequest ? "Project join request declined" : "Project request rejected",
      message: isJoinRequest
        ? `Your request to join ${project.name} was declined.`
        : `${req.user.fullname || req.user.username} rejected ${project.name}.`,
    });
  }

  if (isJoinRequest) {
    await Notification.updateMany(
      {
        project: project._id,
        targetUser: invite.targetUser._id,
        type: NotificationTypeEnum.PROJECT_JOIN_REQUEST,
        invitationStatus: "pending",
      },
      {
        $set: {
          invitationStatus: action === "accept" ? "accepted" : "rejected",
          read: true,
          respondedAt: new Date(),
        },
      },
    );
    await logProjectActivity({
      project: project._id,
      actor: req.user._id,
      action: action === "accept" ? "member.join_approved" : "member.join_rejected",
      details: `${req.user.fullname || req.user.username} ${action === "accept" ? "approved" : "declined"} ${invite.targetUser.fullname || invite.targetUser.username}'s request to join.`,
    });
  } else {
    await logProjectActivity({
      project: project._id,
      actor: req.user._id,
      action: action === "accept" ? "member.invite_accepted" : "member.invite_rejected",
      details: `${req.user.fullname || req.user.username} ${action === "accept" ? "accepted" : "declined"} the project invitation.`,
    });
  }

  const updatedInvite = await Notification.findById(invite._id)
    .populate(notificationPopulate)
    .lean();

  res
    .status(200)
    .json(new ApiResponse(200, updatedInvite, `Invitation ${action}ed`));
});
