# TaskNote

TaskNote is a full-stack task notebook for personal planning and shared project work. Organize your own tasks and notes, or join a project to assign work, submit it for review, and track completion.

**[Open the live demo](https://task-notes-rose.vercel.app/)** · [API reference](docs/api.md) · [Local setup](#local-setup)

![React 19](https://img.shields.io/badge/React-19-149ECA) ![Express 5](https://img.shields.io/badge/Express-5-303030) ![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-168A52)

## Overview

Personal lists and team boards serve different purposes. TaskNote keeps private notebook tasks separate from shared project data while giving each user a single place to see their project assignments.

| Workspace | What it supports |
| --- | --- |
| **Personal notebook** | Categories, priorities, due dates, search, completion filters, drag ordering, archived categories, and autosaving multiline notes. Cards show a three-task preview with an option to expand. |
| **Project Manager** | Create or join projects with a code, manage shared categories, assign tasks to teammates, and view project and member progress. |
| **Assigned work** | See project assignments in the personal notebook, submit completed work for admin approval, and receive in-app assignment notifications. |
| **Account and display** | Profile editing, responsive layouts, light and dark themes, and browser installation on supported devices. The installed web app uses the online API. |

New project members join with **View** access. Assigned members can submit their own tasks for review. **Editors** can create and update shared tasks and notes. **Admins** can assign tasks, manage categories and membership, and approve or return submissions. The project owner manages administrator roles and can delete the project.

## Screenshots

The screenshots below show the live sign-in screen. Authenticated notebook and Project Manager screenshots are unavailable because the capture browser could not reach the isolated local preview.

| Desktop sign-in | Phone-width sign-in |
| --- | --- |
| ![TaskNote desktop sign-in in dark mode](docs/screenshots/sign-in-desktop.jpg) | ![TaskNote sign-in at a phone-width viewport](docs/screenshots/sign-in-mobile.jpg) |

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, React Router 7, Vite 7, Tailwind CSS 4 and custom CSS |
| Interaction | dnd-kit, React Hook Form, Lucide icons, React Hot Toast |
| API | Node.js, Express 5, Axios, Zod |
| Persistence | MongoDB, Mongoose 9 |
| Authentication | JWT bearer access tokens, rotating refresh cookies, bcryptjs password hashing |
| Testing and deployment | Node.js test runner, Supertest, Docker Compose for local MongoDB, Vercel |

## Architecture

```mermaid
flowchart TD
  Browser["Browser or installed web app"] --> SPA["React and Vite frontend"]
  SPA -->|"HTTPS JSON requests"| Entry["Vite proxy locally or Vercel rewrite in production"]
  SPA -->|"Loads Comic Neue"| Fonts["Google Fonts"]
  Entry --> API["Express REST API"]
  API --> Auth["JWT authentication and refresh session rotation"]
  API --> Work["Notebook and project routes"]
  Auth --> DB[("MongoDB via Mongoose")]
  Work --> DB
```

The personal notebook uses separate `User`, `Category`, `Task`, `Note`, and `RefreshToken` models. Shared categories, tasks, notes, members, and notifications live inside a `Project` document. The API checks project membership and role permissions before reading or changing shared data. Project boards check for version changes while visible and refresh when the server reports newer data.

### Assigned-task workflow

```mermaid
flowchart LR
  Assign["Admin assigns task"] --> Notify["Assignee receives an in-app notification"]
  Notify --> Submit["Assignee submits work"]
  Submit --> Review{"Admin review"}
  Review -->|Approve| Done["Completed and counted in progress"]
  Review -->|Return| Progress["In progress"]
  Progress --> Submit
```

## Repository structure

```text
.
├── api/
│   └── tasknote.mjs        Vercel API entry point
├── backend/src/
│   ├── app/                Express app and standalone server
│   ├── config/             Environment and database connection
│   ├── controllers/        Authentication and personal task handlers
│   ├── middleware/         Validation and error handling
│   ├── models/             Personal and project MongoDB schemas
│   ├── routers/            Auth, notebook, and project endpoints
│   ├── services/           Authentication and notebook operations
│   ├── tests/              HTTP integration coverage
│   └── validation/         Zod request schemas
├── frontend/
│   ├── public/             Web app manifest and install icons
│   └── src/                Routes, pages, shared components, and API client
├── docs/
│   ├── api.md              REST API reference
│   └── screenshots/        Application captures
├── compose.yaml            Local MongoDB service
└── vercel.json             Production build and rewrites
```

## Local setup

**Prerequisites:** Node.js **22.12 or later**, npm, and access to MongoDB. Docker is optional if you already have a MongoDB instance.

1. Clone the repository and install its locked workspace dependencies.

   ```sh
   git clone https://github.com/Vikhyat-agrawal/TaskNotes.git
   cd TaskNotes
   npm ci
   ```

2. Start MongoDB locally if needed.

   ```sh
   docker compose up -d mongo
   ```

3. Copy [`backend/.env.example`](backend/.env.example) to `backend/.env`. Set `MONGODB_URI` and generate a private `JWT_SECRET` locally.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
   ```

4. Run both workspaces from the repository root.

   ```sh
   npm run dev
   ```

5. Open [http://localhost:5173](http://localhost:5173) and create a local account. The API listens on port `4000` by default.

### Environment variables

| Variable | Where to set it | Example or purpose |
| --- | --- | --- |
| `MONGODB_URI` | Backend | `mongodb://127.0.0.1:27017/tasknote` for local development. Use a private connection string in production. |
| `JWT_SECRET` | Backend | Generate a private value with the command above. Minimum length is 32 bytes. |
| `PORT` | Backend, optional | `4000`. If you change it locally, update the proxy target in [`frontend/vite.config.js`](frontend/vite.config.js). |
| `CLIENT_URL` | Backend, optional | `http://localhost:5173`. Set this to the trusted frontend origin for a separate deployment. |
| `VITE_API_URL` | Frontend, optional | `https://api.example.com/api/v1` for a separate API. Leave it unset for the local proxy and same-origin Vercel setup. |
| `TEST_MONGODB_URI` | Test environment | `mongodb://127.0.0.1:27017`. The integration suites create and drop their own temporary databases. |

## API

The API is mounted at `/api/v1`. Sign in to obtain a bearer access token. The browser uses an HTTP-only refresh cookie to renew the session. Project routes enforce membership and role access on the server.

| Area | Example endpoints |
| --- | --- |
| Health and session | `GET /health`, `POST /auth/login`, `POST /auth/refresh` |
| Personal notebook | `GET /notebook`, `GET /notebook/assignments`, `POST /tasks` |
| Projects | `GET /projects`, `POST /projects/join`, `GET /projects/:projectId` |
| Collaboration | Task assignment, submission and review, project notes, and in-app notifications |

See the [API reference](docs/api.md) for route groups, authorization, and collaboration behavior.

## Testing

```sh
npm run build
npm test
```

Set `TEST_MONGODB_URI` before running `npm test` to include MongoDB-backed integration coverage for session rotation, task ownership, project membership, notes, assignment, and approval. The integration tests are skipped when the variable is unset.

On PowerShell:

```powershell
$env:TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017'
npm test
```

## Deployment

### Vercel

1. Import the repository using the **repository root**. [`vercel.json`](vercel.json) specifies `npm ci`, `npm run build`, and the `frontend/dist` output directory.
2. Configure production `MONGODB_URI` and `JWT_SECRET`. The MongoDB deployment must accept connections from the API runtime. Configure Preview separately if needed.
3. Leave `VITE_API_URL` unset for same-origin requests. Vercel rewrites `/api/v1/*` to [`api/tasknote.mjs`](api/tasknote.mjs).
4. After deploying, check `/api/v1/health`, sign in, and verify a project page still opens after a browser refresh.

### Self-hosted

Build the frontend with `npm run build` and serve `frontend/dist` with a single-page-app fallback. Run `npm run start -w backend` behind HTTPS and proxy `/api/v1` to Express before applying the frontend fallback. Set `NODE_ENV=production` and `CLIENT_URL` to the public frontend origin.

## Future improvements

- Add browser automation for drag-and-drop assignment, admin review, and mobile layouts.
- Add offline support for the installed web app, including a strategy for syncing offline edits.
- Evaluate push delivery for project updates and assignment alerts.

## Author

[Vikhyat Agrawal](https://github.com/Vikhyat-agrawal) · [GitHub repository](https://github.com/Vikhyat-agrawal/TaskNotes)
