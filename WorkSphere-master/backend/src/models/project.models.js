import mongoose, { Schema } from "mongoose";
import crypto from "crypto";

const projectTimelineSchema = new Schema(
  {
    startDate: {
      type: String,
      default: null,
    },
    targetDate: {
      type: String,
      default: null,
    },
    readiness: {
      type: String,
      enum: ["NOT_STARTED", "IN_PROGRESS", "READY_FOR_REVIEW", "COMPLETED"],
      default: "NOT_STARTED",
    },
  },
  { _id: false },
);

const projectSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
    },
    timeline: {
      type: projectTimelineSchema,
      default: () => ({}),
    },
    inviteCode: {
      type: String,
      unique: true,
      default: () => crypto.randomBytes(6).toString("hex"),
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true },
);

export const Project = mongoose.model("Project", projectSchema);
