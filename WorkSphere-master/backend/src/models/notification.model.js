import mongoose, { Schema } from "mongoose";

export const NotificationTypeEnum = {
  PROJECT_CREATED: "project_created",
  PROJECT_INVITE: "project_invite",
  PROJECT_INVITE_ACCEPTED: "project_invite_accepted",
  PROJECT_INVITE_REJECTED: "project_invite_rejected",
  PROJECT_JOIN_REQUEST: "project_join_request",
  PROJECT_JOIN_APPROVED: "project_join_approved",
  PROJECT_JOIN_REJECTED: "project_join_rejected",
  ROLE_ASSIGNED: "role_assigned",
  TASK_ASSIGNED: "task_assigned",
  TASK_DEADLINE_REMINDER: "task_deadline_reminder",
  PROJECT_TIMELINE_UPDATED: "project_timeline_updated",
  TASK_REVIEW_REQUESTED: "task_review_requested",
  TASK_APPROVED: "task_approved",
  TASK_CHANGES_REQUESTED: "task_changes_requested",
};

const notificationSchema = new Schema(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    actor: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    targetUser: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: "Project",
    },
    task: {
      type: Schema.Types.ObjectId,
      ref: "Task",
    },
    type: {
      type: String,
      enum: Object.values(NotificationTypeEnum),
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    invitationStatus: {
      type: String,
      enum: ["pending", "accepted", "rejected", null],
      default: null,
    },
    respondedAt: {
      type: Date,
    },
  },
  { timestamps: true },
);

notificationSchema.index(
  { recipient: 1, project: 1, targetUser: 1, type: 1, invitationStatus: 1 },
  { partialFilterExpression: { type: NotificationTypeEnum.PROJECT_INVITE } },
);

export const Notification = mongoose.model("Notification", notificationSchema);
