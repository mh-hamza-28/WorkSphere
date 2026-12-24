import mongoose, { Schema } from "mongoose";
import { AvailableTaskStatus, TaskStatusEnum } from "../utils/constants.js";

const taskSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
    },
    status: {
      type: String,
      enum: ["TODO", "IN_PROGRESS", "PENDING_APPROVAL", "DONE"],
      default: "TODO",
    },
    pendingDescription: {
      type: String,
      trim: true,
    },
    reviewFeedback: {
      type: String,
      trim: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    attachments:{
     type:[{
      url: String,
      mimetype:String,
      size:Number
  }],
  default:[]
},
    project: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    deadline: {
      type: Date,
      default: null,
    },
    deadlineReminderSentAt: {
      type: Date,
      default: null,
    },
    deadlineReminderStages: {
      type: [String],
      enum: ["24h", "10h", "4h", "59m"],
      default: [],
    },
  },
  { timestamps: true },
);

export const Task = mongoose.model("Task", taskSchema);
