export const UserRolesEnum = {
    USER: "user",
    ADMIN: "admin",
    PROJECT_ADMIN: "project_admin",
    MEMBER: "member"
};

export const AvailableUserRole = Object.values(UserRolesEnum);

export const TaskStatusEnum = {
    TODO: "TODO",
    IN_PROGRESS: "IN_PROGRESS",
    PENDING_APPROVAL: "PENDING_APPROVAL",
    DONE: "DONE"
};

export const AvailableTaskStatus = Object.values(TaskStatusEnum);