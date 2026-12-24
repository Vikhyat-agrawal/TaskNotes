# TaskNote

TaskNote is a personal notebook for tasks and notes. The React and Vite interface puts categories, task checkboxes, notes, and search on one page. Express and MongoDB store each user's notebook.

## Run locally

Use Node.js 22.12 or later, npm, and MongoDB.

1. Start a local MongoDB instance with `docker compose up -d` or use an existing MongoDB server.
2. Run `npm ci` in the project root.
3. Copy `backend/.env.example` to `backend/.env`. Set `MONGODB_URI` and a private `JWT_SECRET`. Generate a value locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
4. Run `npm run dev` and open http://localhost:5173.

## Use the notebook

- Add a category, choose its icon and color, and add tasks directly to its card. Drag a category by its header handle to change its position in the active notebook.
- Check tasks off to remove them from the default Pending view. Find them again under Completed categories, or use the Completed task filter. Open a task by selecting its title to edit it or add multiline notes. Notes save after a short pause or when the editor loses focus.
- Tasks are grouped from high to low priority. In the Pending or All tasks view, drag a task by its handle to give it the priority of the task it lands on and set its position within that priority. With a keyboard, focus the handle, press Space, use the arrow keys, and press Space again.
- When every task in a category is complete, choose **Put away category** to archive it. Open **Completed categories** to view and restore it. You can delete an empty category or one with only completed tasks. Deleting a completed category from either view also deletes its tasks and notes.
- Search matches category names and descriptions, as well as task titles, descriptions, and tags. The task filter includes pending, completed, and overdue tasks.

## Checks

Run `npm test` for the helper test. Set `TEST_MONGODB_URI` to a MongoDB instance that permits temporary databases to run the HTTP suite. The suite creates and removes its own database.

```powershell
$env:TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017'
npm.cmd test
npm.cmd run build
```

## Production

Serve `frontend/dist` with an SPA fallback, and route `/api/v1` to the backend before that fallback. Start the backend with `npm run start -w backend`. Set `NODE_ENV=production` and set `CLIENT_URL` to the deployed frontend origin. Serve over HTTPS and keep the frontend and API on the same site for refresh cookies.

The backend keeps the existing task and note documents and stores each category's manual task order in its category document. Tasks without a saved manual rank use their previous position.

