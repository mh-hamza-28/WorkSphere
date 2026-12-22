import { ActivityLog } from "../models/activitylog.model.js";

export const logProjectActivity = async ({ project, actor, action, details }) =>
  ActivityLog.create({ project, actor, action, details });
