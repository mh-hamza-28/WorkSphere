import dns from "dns";
import dotenv from "dotenv";
import app from "./backend/src/app.js";
import connectDB from "./backend/src/db/database.js";
import http from "http";
import { initSocket } from "./backend/src/utils/socket.js";
import { sendTaskDeadlineReminders } from "./backend/src/controllers/task.controllers.js";
import { logger } from "./backend/src/utils/logger.js";
import { existsSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const projectRoot = dirname(fileURLToPath(import.meta.url));
const envPath = [
    resolve(projectRoot, ".env"),
    resolve(projectRoot, "backend/.env"),
    resolve(projectRoot, "backend/src/.env"),
].find((path) => existsSync(path));

if (envPath) dotenv.config({ path: envPath });

const port = process.env.PORT || 3000;
const server = http.createServer(app);

dns.setServers(["8.8.8.8", "8.8.4.4"]);

initSocket(server);
let reminderInterval;

connectDB()
.then( () => {
    sendTaskDeadlineReminders().catch((error) => {
        logger.error("Failed to send deadline reminders", { stack: error.stack });
    });
    reminderInterval = setInterval(() => {
        sendTaskDeadlineReminders().catch((error) => {
            logger.error("Failed to send deadline reminders", { stack: error.stack });
        });
    }, 60 * 60 * 1000);

    server.listen(port, async () => {
        logger.info(`Server is running on port ${port}`);

    });
})
.catch((err) => {
    logger.error("Failed to connect to the database", { stack: err.stack });
    process.exit(1);
});

const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down`);
    if (reminderInterval) clearInterval(reminderInterval);
    server.close(() => {
        logger.info("HTTP server closed");
        process.exit(0);
    });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection", { reason });
    shutdown("unhandledRejection");
});
process.on("uncaughtException", (error) => {
    logger.error("Uncaught exception", { stack: error.stack });
    process.exit(1);
});

