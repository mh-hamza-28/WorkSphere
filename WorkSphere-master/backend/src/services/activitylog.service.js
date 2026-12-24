import { ActivityLog } from "../models/activitylog.model.js";

export const logUserActivity = async ({ actor, action, details }) =>
  ActivityLog.create({ actor, action, details });

export const logProjectActivity = async ({ project, actor, action, details }) =>
  ActivityLog.create({ project, actor, action, details });
