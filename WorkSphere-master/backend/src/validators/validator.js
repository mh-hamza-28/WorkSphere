import { z } from "zod";
import { AvailableUserRole } from "../utils/constants.js";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");
const optionalText = z.string().trim().max(2000).optional().or(z.literal(""));
const taskStatus = z.enum(["TODO", "IN_PROGRESS", "DONE"]);
const profileEmoji = z.enum(["🧭", "📊", "🗂️", "🧩", "🌿", "💡", "⚙️", "📚"]);

const schema = (shape) =>
  z.object({
    ...(shape.body && {
      body: z.object(shape.body).strict().optional().default({}),
    }),
    ...(shape.params && {
      params: z.object(shape.params).strict().optional().default({}),
    }),
    ...(shape.query && {
      query: z.object(shape.query).strict().optional().default({}),
    }),
  });

const isValidDateOnly = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

export const registerSchema = schema({
  body: {
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username must be at most 30 characters")
      .regex(/^[a-z0-9_]+$/, "Username can only contain lowercase letters, numbers, and underscores"),
    fullname: z.string().trim().min(1, "Full name is required").max(80),
    email: z.string().trim().toLowerCase().email("Invalid email format"),
    password: z.string().min(5, "Password must be at least 5 characters").max(72),
  },
});

export const loginSchema = schema({
  body: {
    email: z.string().trim().toLowerCase().email("Invalid email"),
    password: z.string().min(1, "Password is required"),
  },
});

export const verificationLoginSchema = schema({
  body: {
    verificationSession: z.string().regex(/^[a-f0-9]{64}$/, "Invalid sign-in session"),
  },
});

export const resendEmailVerificationSchema = schema({
  body: {
    email: z.string().trim().toLowerCase().email("Invalid email").optional(),
    verificationSession: z
      .string()
      .regex(/^[a-f0-9]{64}$/, "Invalid sign-in session")
      .optional(),
  },
});

export const updateProfileSchema = schema({
  body: {
    fullname: z.string().trim().min(1, "Full name is required").max(80).optional(),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Username must be at least 3 characters")
      .max(30, "Username must be at most 30 characters")
      .regex(/^[a-z0-9_]+$/, "Username can only contain lowercase letters, numbers, and underscores")
      .optional(),
    email: z.string().trim().toLowerCase().email("Invalid email").optional(),
    profileEmoji: profileEmoji.nullable().optional(),
  },
});

export const forgotPasswordSchema = schema({
  body: {
    email: z.string().trim().toLowerCase().email("Email is invalid"),
  },
});

export const resetPasswordSchema = schema({
  params: {
    resetToken: z.string().min(1, "Reset token is required"),
  },
  body: {
    newPassword: z.string().min(5, "Password must be at least 5 characters").max(72),
  },
});

export const changePasswordSchema = schema({
  body: {
    oldPassword: z.string().min(1, "Old password is required"),
    newPassword: z.string().min(5, "Password must be at least 5 characters").max(72),
  },
});

export const verifyEmailSchema = schema({
  params: {
    verificationToken: z.string().min(1, "Verification token is required"),
  },
});

const normalizeTimelineDate = (value) => {
  if (typeof value !== "string") return value;
  const trimmedValue = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmedValue)) return trimmedValue;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmedValue) && !Number.isNaN(Date.parse(trimmedValue))) {
    return trimmedValue.slice(0, 10);
  }
  return trimmedValue;
};

const projectTimelineSchema = z.object({
  startDate: z.preprocess(normalizeTimelineDate, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, "Enter a valid date").nullable().optional()),
  targetDate: z.preprocess(normalizeTimelineDate, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateOnly, "Enter a valid date").nullable().optional()),
  readiness: z.enum(["NOT_STARTED", "IN_PROGRESS", "READY_FOR_REVIEW", "COMPLETED"]).optional(),
}).strict();

const projectUpdateSchema = (body) => schema({ body }).refine(
  ({ body }) => {
    const { startDate, targetDate } = body.timeline || {};
    return !startDate || !targetDate || startDate <= targetDate;
  },
  {
    path: ["body", "timeline", "targetDate"],
    message: "Target date must be on or after the start date",
  },
);

export const createProjectSchema = projectUpdateSchema({
  name: z.string().trim().min(1, "Name is required").max(120),
  description: optionalText,
  timeline: projectTimelineSchema.optional(),
});

export const updateProjectSchema = projectUpdateSchema({
  name: z.string().trim().min(1, "Name is required").max(120).optional(),
  description: optionalText,
  timeline: projectTimelineSchema.optional(),
});

export const projectIdSchema = schema({
  params: {
    projectId: objectId,
  },
});

export const projectInviteCodeSchema = schema({
  params: {
    inviteCode: z.string().regex(/^(?:[a-fA-F0-9]{12}|[a-fA-F0-9]{24})$/, "Invalid project code"),
  },
});

export const addMemberToProjectSchema = schema({
  params: {
    projectId: objectId,
  },
  body: {
    email: z.string().trim().toLowerCase().email("Invalid email"),
    role: z.enum(AvailableUserRole, "Role is invalid"),
  },
});

export const projectMemberSchema = schema({
  params: {
    projectId: objectId,
    userId: objectId,
  },
});

export const updateMemberRoleSchema = schema({
  params: {
    projectId: objectId,
    userId: objectId,
  },
  body: {
    newRole: z.enum(AvailableUserRole, "Role is invalid"),
  },
});

export const projectTasksSchema = schema({
  params: {
    projectId: objectId,
  },
});

export const createTaskSchema = schema({
  params: {
    projectId: objectId,
  },
  body: {
    title: z.string().trim().min(1, "Task title is required").max(160),
    description: optionalText,
    assignedTo: objectId.optional().or(z.literal("")),
    status: taskStatus.optional(),
    deadline: z.coerce.date().optional().nullable().or(z.literal("")),
  },
});

export const taskIdSchema = schema({
  params: {
    taskId: objectId,
  },
});

export const updateTaskSchema = schema({
  params: {
    taskId: objectId,
  },
  body: {
    title: z.string().trim().min(1, "Task title is required").max(160).optional(),
    description: optionalText,
    assignedTo: objectId.optional().nullable().or(z.literal("")),
    status: taskStatus.optional(),
    deadline: z.coerce.date().optional().nullable().or(z.literal("")),
  },
});

export const assignTaskSchema = schema({
  params: {
    taskId: objectId,
  },
  body: {
    assignedTo: objectId.optional().nullable().or(z.literal("")),
    deadline: z.coerce.date().optional().nullable().or(z.literal("")),
  },
});

export const taskStatusSchema = schema({
  params: {
    taskId: objectId,
  },
  body: {
    status: taskStatus,
  },
});

export const submitTaskForReviewSchema = schema({
  params: {
    taskId: objectId,
  },
  body: {
    description: z.string().trim().min(1, "Task description is required").max(2000),
  },
});

export const reviewTaskSchema = schema({
  params: {
    taskId: objectId,
  },
  body: {
    action: z.enum(["approve", "request_changes"]),
    feedback: z.string().trim().max(2000).optional(),
  },
}).refine(
  ({ body }) => body.action !== "request_changes" || Boolean(body.feedback?.trim()),
  {
    path: ["body", "feedback"],
    message: "Describe the changes requested before sending the review.",
  },
);

export const createSubtaskSchema = schema({
  params: {
    taskId: objectId,
  },
  body: {
    title: z.string().trim().min(1, "Subtask title is required").max(160),
  },
});

export const subtaskIdSchema = schema({
  params: {
    subtaskId: objectId,
  },
});

export const updateSubtaskSchema = schema({
  params: {
    subtaskId: objectId,
  },
  body: {
    title: z.string().trim().min(1, "Subtask title is required").max(160),
  },
});

export const subtaskStatusSchema = schema({
  params: {
    subtaskId: objectId,
  },
  body: {
    isCompleted: z.coerce.boolean(),
  },
});

export const notificationIdSchema = schema({
  params: {
    notificationId: objectId,
  },
});

export const respondToInviteSchema = schema({
  params: {
    notificationId: objectId,
  },
  body: {
    action: z.enum(["accept", "reject"]),
  },
});
