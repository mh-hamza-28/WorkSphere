# WorkSphere

WorkSphere is a full-stack project management app for organizing team projects, assigning and tracking work, and keeping project changes visible. It combines project roles, task workflows, email verification, live notifications, and project activity history in one workspace.

**Live application:** [workspheremanagement.netlify.app](https://workspheremanagement.netlify.app/)

![Node.js 20.19+](https://img.shields.io/badge/Node.js-20.19%2B-43853D)
![React 18](https://img.shields.io/badge/React-18-149ECA)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248)

## Features

### Authentication & User Management
- User registration with email verification
- Automatic sign-in on the device waiting for email verification
- Secure JWT-based authentication
- Password reset functionality
- User profile management
- Role-based access control

### Project Management
- Create and manage projects, members, and admin/member roles
- Share invitation links with registered or new users; administrators approve join requests
- Set project start and target dates plus a readiness status; admins can edit, members can view
- Review project activity history and notifications

### Task Management
- Create tasks, assign project members, set deadlines, and track status on a Kanban board
- Submit completed work for administrator review and create subtasks for smaller steps
- Receive deadline reminders at 24 hours, 10 hours, 4 hours, and 59 minutes for unfinished assigned tasks

### Workspace & communication
- Dashboard summaries for projects and task progress
- In-app notifications, with live updates through Socket.IO
- Personal activity history across projects
- Light and dark themes
- Email verification and password reset flows

## Tech Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **MongoDB** - Database
- **Mongoose** - ODM for MongoDB
- **JWT** - Authentication tokens
- **Bcrypt** - Password hashing
- **Gmail API** - Email delivery with OAuth 2.0
- **Multer** - File uploads
- **Socket.IO** - Live notification delivery
- **Zod** - Request validation

### Frontend
- **React 18** - UI library
- **React Router DOM** - Client-side routing
- **Axios** - HTTP client
- **Context API** - State management
- **CSS3** - Styling with CSS variables
- **Lucide React** - Icons
- **Date-fns** - Date formatting
- **React Hot Toast** - Notifications

## Prerequisites

Before running this application, make sure you have the following installed:

- [Node.js](https://nodejs.org/) (v20.19 or higher)
- [MongoDB](https://www.mongodb.com/try/download/community) (local or cloud instance)
- [Git](https://git-scm.com/) (for cloning)

## Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/mh-hamza-28/WorkSphere.git
cd WorkSphere/WorkSphere-master
```

### 2. Configure and install the backend

```bash
npm install
```

Create `WorkSphere-master/.env` from `.env.example` (PowerShell: `Copy-Item .env.example .env`) and configure the required values below. Keep `.env` private and out of version control.

### 3. Configure and install the frontend

```bash
cd frontend
npm install
```

Create `WorkSphere-master/frontend/.env` from its `.env.example` (PowerShell: `Copy-Item .env.example .env`). The example is set up for local development.

## Running the Application

Use two terminals:

**Terminal 1 — backend** (from `WorkSphere-master`):
```bash
npm run dev
```

**Terminal 2 — frontend** (from `WorkSphere-master/frontend`):
```bash
npm run dev
```

### Access the Application

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:3000
- **Health check:** http://localhost:3000/api/v1/healthcheck

## Deployment

The backend requires a persistent Node.js server because it uses Socket.IO.
Deploy it from `WorkSphere-master` with Node.js 20.19 or newer, using
`npm install` and `npm start`. Configure the backend environment variables from
`WorkSphere-master/.env.example` in the hosting provider; do not commit `.env`
files.

For Netlify, set the base directory to `WorkSphere-master/frontend`, build
command to `npm run build`, and publish directory to `dist`. The checked-in
Netlify redirects proxy `/api/*` to the Render API, so leave `VITE_API_URL`
unset to use that proxy. Set `VITE_SOCKET_URL` in Netlify to the Render service
origin (for example, `https://worksphere-0hlr.onrender.com`) so Socket.IO
connects to the backend rather than the static frontend:

| Variable | Value |
|----------|-------|
| `VITE_SOCKET_URL` | `https://<your-backend-host>` |

Set backend `CORS_ORIGIN` to the exact Netlify site origin (for example,
`https://workspheremanagement.netlify.app`), `FRONTEND_URL` to that site
origin, and `FORGOT_PASSWORD_URL` to its `/reset-password` route. Configure
`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REDIRECT_URI`,
`GMAIL_REFRESH_TOKEN`, and `GMAIL_USER` on Render using the Gmail API OAuth
credentials already authorized for the sender account. Never put these values
in the frontend or commit them.

## API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/register` | Register new user |
| POST | `/api/v1/auth/login` | User login |
| POST | `/api/v1/auth/complete-verification-login` | Complete a pending sign-in after email verification |
| POST | `/api/v1/auth/logout` | Logout user |
| POST | `/api/v1/auth/current-user` | Get current user |
| GET | `/api/v1/auth/verify-email/:token` | Redirect to email confirmation page without consuming the token |
| POST | `/api/v1/auth/verify-email/:token` | Verify email after explicit confirmation |
| POST | `/api/v1/auth/resend-email-verification` | Resend verification email |
| POST | `/api/v1/auth/refresh-token` | Refresh access token |
| POST | `/api/v1/auth/forgot-password` | Request password reset |
| POST | `/api/v1/auth/reset-password/:token` | Reset password |
| POST | `/api/v1/auth/change-password` | Change password |

### Projects
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/projects` | Get all projects |
| POST | `/api/v1/projects` | Create project |
| GET | `/api/v1/projects/:id` | Get project details |
| PUT | `/api/v1/projects/:id` | Admin update, including project timeline |
| DELETE | `/api/v1/projects/:id` | Delete project |
| GET | `/api/v1/projects/:id/members` | Get members |
| POST | `/api/v1/projects/:id/members` | Add member |
| GET | `/api/v1/projects/join/:inviteCode` | Preview a project using its join code |
| POST | `/api/v1/projects/join/:inviteCode` | Request to join a project |
| GET | `/api/v1/projects/:id/logs` | Read project activity (project admins only) |
| GET | `/api/v1/projects/activity` | Read the authenticated user's activity across projects |
| PUT | `/api/v1/projects/:id/members/:userId` | Update role |
| DELETE | `/api/v1/projects/:id/members/:userId` | Remove member |

### Tasks
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/tasks/project/:projectId` | Get tasks |
| POST | `/api/v1/tasks/project/:projectId` | Create task |
| PUT | `/api/v1/tasks/:id` | Update task |
| DELETE | `/api/v1/tasks/:id` | Delete task |
| PATCH | `/api/v1/tasks/:id/assign` | Assign task |
| PATCH | `/api/v1/tasks/:id/status` | Change status |
| POST | `/api/v1/tasks/:id/subtasks` | Create subtask |
| PUT | `/api/v1/tasks/subtasks/:id` | Update subtask |
| DELETE | `/api/v1/tasks/subtasks/:id` | Delete subtask |
| PATCH | `/api/v1/tasks/subtasks/:id/status` | Toggle subtask |

### Notifications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/notifications` | List notifications |
| PATCH | `/api/v1/notifications/read-all` | Mark all notifications read |
| PATCH | `/api/v1/notifications/:id/read` | Mark a notification read |
| POST | `/api/v1/notifications/:id/respond` | Accept/reject an invitation or approve/decline a join request |

## Project Structure

```
WorkSphere-master/
├── backend/src/
│   ├── controllers/     # Request handlers and business workflows
│   ├── db/              # MongoDB connection
│   ├── middlewares/     # Authentication and request validation
│   ├── models/          # Mongoose data models
│   ├── routes/          # Versioned API routes
│   ├── services/        # Notifications and activity logging
│   ├── utils/           # Shared helpers and Socket.IO
│   └── validators/      # Zod schemas
├── frontend/            # React single-page application
│   ├── src/
│   │   ├── components/  # Shared UI and layout
│   │   ├── context/     # Authentication and app context
│   │   ├── hooks/       # Data and state hooks
│   │   ├── pages/       # Route-level screens
│   │   ├── services/    # API clients
│   │   └── styles/      # Global CSS and theme variables
│   └── public/
├── index.js             # HTTP server, Socket.IO, reminder scheduler
├── package.json
└── .env.example
```

## User Roles

- **Admin:** Manage project details and timeline, members, and tasks; review submitted work.
- **Member:** View project details and timeline, and update tasks assigned to them.

## Task Status

- **TODO:** Task is pending
- **IN_PROGRESS:** Task is being worked on
- **PENDING_APPROVAL:** Assignee submitted work for administrator review
- **DONE:** Task is completed

Assigned tasks that are not done receive deadline reminders at 24 hours, 10 hours,
4 hours, and 59 minutes remaining. The backend checks for reminder milestones
once per minute.

## Development Commands

### Backend
```bash
npm run dev      # Start with nodemon (auto-restart)
npm start        # Start normally
```

### Frontend
```bash
cd frontend
npm run dev      # Start dev server
npm run build    # Build for production
npm run preview  # Preview production build
```

### Tests

From `WorkSphere-master`, run the backend unit and route smoke tests:

```bash
npm test
```

The frontend production bundle can be checked with `npm run build` from
`WorkSphere-master/frontend`.

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## Environment Variables Reference

### Backend (.env)

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port | No (default: 3000) |
| `MONGODB_URI` | MongoDB connection string | Yes |
| `ACCESS_TOKEN_SECRET` | JWT secret for access tokens | Yes |
| `REFRESH_TOKEN_SECRET` | JWT secret for refresh tokens | Yes |
| `CORS_ORIGIN` | Allowed frontend URL | Yes |
| `GMAIL_CLIENT_ID` | Google OAuth client ID for Gmail API | Yes |
| `GMAIL_CLIENT_SECRET` | Google OAuth client secret | Yes |
| `GMAIL_REDIRECT_URI` | OAuth redirect URI used to authorize the Gmail sender | Yes |
| `GMAIL_REFRESH_TOKEN` | OAuth refresh token for the Gmail sender | Yes |
| `GMAIL_USER` | Gmail address used in the From header | Yes |

### Frontend (.env)

| Variable | Description | Required |
|----------|-------------|----------|
| `VITE_API_URL` | Backend API base URL; optional when using the Netlify API proxy | No |
| `VITE_SOCKET_URL` | Backend origin for Socket.IO; required for live notifications in production | Yes in production |

## Troubleshooting

### MongoDB Connection Issues
- Ensure MongoDB is running locally or check your MongoDB Atlas connection string
- Check if IP is whitelisted in MongoDB Atlas

### CORS Errors
- Verify `CORS_ORIGIN` in backend `.env` matches your frontend URL
- Include `http://localhost:5173` for development

### Email Not Sending
- Confirm the Gmail API is enabled for the Google Cloud project.
- Check the Gmail OAuth environment variable names in Render; keep their values
  private.

### Verification emails in spam
- Send from the Gmail account authorized by the configured Gmail OAuth credentials.
- For a custom sending domain, configure and verify SPF, DKIM, and DMARC with the
  domain provider and make sure the Gmail sender address matches that domain.
- Inbox placement also depends on the sender's reputation and recipient mail
  provider; application code cannot guarantee that an email avoids spam.

## License

This project is licensed under the ISC License.

## Author

Created by Hamza

---

WorkSphere — plan clearly, collaborate confidently.
