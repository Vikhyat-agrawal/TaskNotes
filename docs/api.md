# TaskNote API reference

All paths below are relative to `/api/v1`. Send JSON for request bodies. Protected routes require `Authorization: Bearer <access-token>`. Error responses use a `message` property.

## Health and authentication

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/health` | API health check |
| POST | `/auth/signup` | Create an account using `name`, `email`, and `password` |
| POST | `/auth/login` | Sign in with `email` and `password` |
| POST | `/auth/refresh` | Rotate the refresh cookie and return a new access token |
| POST | `/auth/logout` | Revoke the refresh session and clear its cookie |
| GET | `/auth/me` | Read the authenticated profile |
| PATCH | `/users/me` | Update profile fields |

Signup and login return the access token and user, and set an HTTP-only refresh cookie. Refresh and logout use that cookie. The frontend uses credentialed requests and retries eligible API calls after refreshing the session.

## Personal notebook

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/notebook` | Load categories, tasks, and note counts |
| GET | `/notebook/assignments` | List the current user's shared tasks under project categories |
| GET, POST | `/categories` | List or create categories |
| GET, PATCH, DELETE | `/categories/:categoryId` | Read, edit, or remove a category |
| PATCH | `/categories/order` | Save category ordering |
| PATCH | `/categories/:categoryId/completion` | Archive or restore a category |
| PATCH | `/categories/:categoryId/task-order` | Save task ordering in a category |
| GET, POST | `/tasks` | List or create personal tasks |
| GET, PATCH, DELETE | `/tasks/:taskId` | Read, update, or delete a task |
| PATCH | `/tasks/reorder` | Set a task's position and optional priority |
| PATCH | `/tasks/:taskId/status`, `/tasks/:taskId/priority`, `/tasks/:taskId/category` | Update one task field |
| GET, POST | `/tasks/:taskId/notes` | List or add task notes |
| PATCH, DELETE | `/notes/:noteId` | Update or remove a note |
| GET | `/search` | Search personal tasks |
| GET | `/dashboard/stats`, `/dashboard/recent-tasks`, `/dashboard/upcoming-tasks` | Read notebook statistics or task summaries |

## Project Manager

Use `P` in the table as shorthand for `/projects/:projectId`.

| Method | Route | Purpose |
| --- | --- | --- |
| GET, POST | `/projects` | List projects the user belongs to or create a project |
| POST | `/projects/join` | Join using a project `code` |
| GET, PATCH, DELETE | `P` | Read a project, edit its details, or delete it |
| PATCH, DELETE | `P/members/:memberId` | Change a member role or remove a member |
| POST | `P/categories` | Create a shared category |
| PATCH, DELETE | `P/categories/:categoryId` | Edit or remove a shared category |
| PATCH | `P/categories/:categoryId/completion` | Archive or restore a shared category |
| PATCH | `P/categories/:categoryId/task-order` | Reorder the shared category's tasks |
| POST | `P/tasks` | Create a shared task |
| PATCH, DELETE | `P/tasks/:taskId` | Edit or remove a shared task |
| PATCH | `P/tasks/:taskId/assignment` | Assign using a member ID in `assignedTo`, or unassign with `null` |
| POST | `P/tasks/:taskId/submit` | Submit an assigned task for review |
| PATCH | `P/tasks/:taskId/review` | Approve or return a submission using `approved` |
| GET, POST | `P/tasks/:taskId/notes` | List or add shared task notes |
| PATCH, DELETE | `P/tasks/:taskId/notes/:noteId` | Edit or remove a shared task note |
| GET | `/projects/notifications` | Read the current user's assignment notifications |
| PATCH | `P/notifications/:notificationId/read` | Mark an owned notification as read |

A project is created with `name`, `description`, `memberCount`, and an ISO calendar-date `deadline` such as `2027-06-30`. The planned member count is displayed alongside the number of joined members.

The project workspace includes a `version`. A GET with `?version=<known-version>` returns `204 No Content` when the project is unchanged. Task edit, assignment, submission, and review endpoints accept `?compact=1` to return the changed task and refreshed statistics.

Project reads require membership. Editors can create and update tasks and notes. Admins manage categories, assignments, and members and review task submissions. Only the assignee can submit a task. Only the owner can manage other admins or delete the project.

The route and validation code is the source of truth for exact fields and statuses. See the [auth router](../backend/src/routers/auth.router.js), [notebook router](../backend/src/routers/work.router.js), [project router](../backend/src/routers/project.router.js), and [shared request schemas](../backend/src/validation/schemas.js).
