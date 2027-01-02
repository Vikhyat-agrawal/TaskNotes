import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Project } from '../models/project.js';
import { User } from '../models/index.js';
import { authenticate } from '../services/auth.service.js';
import { validate } from '../middleware/http.js';
import { ApiError, requireFound } from '../utils/http.js';
import * as schema from '../validation/schemas.js';

const router = Router();
const roles = ['view', 'editor', 'admin'];
const patch = object => z.object(Object.fromEntries(Object.entries(object.shape)
  .map(([key, field]) => [key, (field instanceof z.ZodDefault ? field.unwrap() : field).optional()])))
  .refine(input => Object.keys(input).length > 0, 'Provide a field to update');
const creation = z.object({
  name: z.string().trim().min(1).max(120), description: z.string().trim().max(10000),
  memberCount: z.number().int().min(1).max(100), deadline: z.iso.date()
});
const join = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-F0-9]{12}$/, 'Enter a valid project code.') });
const roleSchema = z.object({ role: z.enum(roles) });
const projectScope = req => ({ 'members.userId': req.user._id });
const memberOf = (project, req) => project.members.find(member => String(member.userId) === req.user.id);

function progressCount(completed, total) {
  return { completed, total, progress: total ? Math.round(10000 * completed / total) / 100 : 0 };
}

const counts = tasks => progressCount(tasks.filter(task => task.status === 'completed').length, tasks.length);

function summary(project, stats = counts(project.tasks)) {
  const { _id, name, description, memberCount, deadline } = project;
  return { _id, name, description, memberCount, deadline, joinedCount: project.joinedCount ?? project.members.length, stats };
}

function taskView(task) {
  const { _id, title, description, categoryId, status, priority, dueDate, tags, attachments,
    position, assignedTo, submittedAt, createdAt, updatedAt } = task;
  return { _id, title, description, categoryId, status, priority, dueDate, tags, attachments,
    position, assignedTo, submittedAt, createdAt, updatedAt, noteCount: task.noteCount ?? task.notes.length };
}

function memberProgress(project) {
  const assigned = new Map();
  for (const task of project.tasks) {
    if (!task.assignedTo) continue;
    const group = assigned.get(task.assignedTo);
    if (group) group.push(task);
    else assigned.set(task.assignedTo, [task]);
  }
  return Object.fromEntries(project.members.map(member => [String(member._id), counts(assigned.get(String(member._id)) ?? [])]));
}

function taskResult(project, req, task) {
  if (req.query.compact !== '1') return;
  return { present: () => ({ task: taskView(task), version: project.__v ?? 0, stats: counts(project.tasks), memberStats: memberProgress(project) }) };
}

function notifyTask(project, task, memberId, kind) {
  project.notifications.push({ memberId, taskId: task.id, title: task.title, kind });
  if (project.notifications.length > 200) project.notifications.splice(0, project.notifications.length - 200);
}

async function workspace(project, req, profiles) {
  const membership = memberOf(project, req);
  const users = profiles ?? await User.find({ _id: { $in: project.members.map(member => member.userId) } }).select('name avatar').lean();
  const byId = new Map(users.map(user => [String(user._id), user]));
  const tasks = project.tasks.map(taskView);
  const progress = memberProgress(project);
  return {
    ...summary(project), version: project.__v ?? 0, categories: project.categories, tasks, role: membership.role, myMemberId: String(membership._id),
    isOwner: String(project.ownerId) === req.user.id,
    ...(membership.role === 'admin' && { code: project.code }),
    members: project.members.map(member => {
      const user = byId.get(String(member.userId));
      return { _id: String(member._id), name: user?.name ?? 'Deleted account', avatar: user?.avatar, role: member.role,
        isOwner: String(member.userId) === String(project.ownerId), stats: progress[String(member._id)] };
    })
  };
}

async function save(project) {
  if (mongoose.mongo.BSON.calculateObjectSize(project.toObject()) > 15 * 1024 * 1024) throw new ApiError(409, 'This project has reached its storage limit.');
  await project.save();
}

function mutate(role, handler) {
  return async (req, res, next) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const project = requireFound(await Project.findOne({ _id: schema.id.parse(req.params.projectId), ...projectScope(req) }));
        if (roles.indexOf(memberOf(project, req)?.role) < roles.indexOf(role)) throw new ApiError(403, 'You do not have permission for this action.');
        const result = await handler(project, req);
        await save(project);
        return res.status(result?.status ?? 200).json(result?.present?.() ?? result?.entry ?? await workspace(project, req));
      } catch (error) {
        if (error.name !== 'VersionError') return next(error);
      }
    }
    next(new ApiError(409, 'The project changed. Refresh and try again.'));
  };
}

function taskIn(project, key) {
  return requireFound(project.tasks.id(schema.id.parse(key)));
}

function categoryIn(project, key) {
  return requireFound(project.categories.id(schema.id.parse(key)));
}

router.use(authenticate);
router.get('/', async (req, res) => {
  const projects = await Project.aggregate([
    { $match: projectScope(req) },
    { $sort: { updatedAt: -1 } },
    { $project: { name: 1, description: 1, memberCount: 1, deadline: 1,
      joinedCount: { $size: '$members' }, taskCount: { $size: '$tasks' },
      completedCount: { $size: { $filter: { input: '$tasks', as: 'task', cond: { $eq: ['$$task.status', 'completed'] } } } }
    } }
  ]);
  res.json(projects.map(project => summary(project, progressCount(project.completedCount, project.taskCount))));
});
router.post('/', validate(creation), async (req, res) => {
  await Project.init();
  const project = await Project.create({
    ...req.input.body, ownerId: req.user._id, code: randomBytes(6).toString('hex').toUpperCase(),
    members: [{ userId: req.user._id, role: 'admin' }],
    categories: [schema.category.parse({ name: 'Tasks' })]
  });
  res.status(201).json(await workspace(project, req));
});
router.post('/join', rateLimit({ windowMs: 60_000, limit: 20 }), validate(join), async (req, res) => {
  const filter = { code: req.input.body.code };
  const project = requireFound(await Project.findOneAndUpdate(
    { ...filter, 'members.userId': { $ne: req.user._id }, 'members.99': { $exists: false } },
    { $push: { members: { userId: req.user._id, role: 'view' } }, $inc: { __v: 1 } },
    { returnDocument: 'after' }
  ) ?? await Project.findOne({ ...filter, ...projectScope(req) }));
  res.json(await workspace(project, req));
});
router.get('/notifications', async (req, res) => {
  const notifications = await Project.aggregate([
    { $match: { ...projectScope(req), 'notifications.0': { $exists: true } } },
    { $set: { ownMember: { $first: { $filter: {
      input: '$members', as: 'member', cond: { $eq: ['$$member.userId', req.user._id] }
    } } } } },
    { $project: {
      name: 1,
      notifications: { $filter: { input: '$notifications', as: 'entry',
        cond: { $eq: ['$$entry.memberId', { $toString: '$ownMember._id' }] } } }
    } },
    { $unwind: '$notifications' },
    { $sort: { 'notifications.createdAt': -1, 'notifications._id': -1 } },
    { $limit: 50 },
    { $project: { _id: '$notifications._id', projectId: '$_id', projectName: '$name',
      taskId: '$notifications.taskId', title: '$notifications.title',
      kind: { $ifNull: ['$notifications.kind', 'assigned'] },
      createdAt: '$notifications.createdAt', readAt: '$notifications.readAt' } }
  ]);
  res.json(notifications);
});

router.patch('/:projectId/notifications/:notificationId/read', async (req, res) => {
  const projectId = schema.id.parse(req.params.projectId);
  const notificationId = schema.id.parse(req.params.notificationId);
  const scope = { _id: projectId, ...projectScope(req) };
  const project = requireFound(await Project.findOne({ ...scope, 'notifications._id': notificationId },
    { members: { $elemMatch: { userId: req.user._id } }, notifications: { $elemMatch: { _id: notificationId } } }).lean());
  const notification = project.notifications[0];
  const memberId = String(project.members[0]._id);
  if (notification.memberId !== memberId) throw new ApiError(404, 'Notification not found.');
  if (notification.readAt) return res.json({ readAt: notification.readAt });
  const criteria = { _id: notificationId, memberId };
  const readAt = new Date();
  const result = await Project.updateOne(
    { ...scope, notifications: { $elemMatch: { ...criteria, readAt: null } } },
    { $set: { 'notifications.$[entry].readAt': readAt }, $inc: { __v: 1 } },
    { timestamps: false, arrayFilters: [{ 'entry._id': notificationId, 'entry.memberId': memberId, 'entry.readAt': null }] }
  );
  if (result.matchedCount) return res.json({ readAt });
  const updated = requireFound(await Project.findOne(
    { ...scope, notifications: { $elemMatch: criteria } }, { notifications: { $elemMatch: criteria } }
  ).lean());
  res.json({ readAt: updated.notifications[0].readAt });
});

router.get('/:projectId', async (req, res) => {
  const projectId = new mongoose.Types.ObjectId(schema.id.parse(req.params.projectId));
  const scope = { _id: projectId, ...projectScope(req) };
  const knownVersion = req.query.version;
  if (typeof knownVersion === 'string' && /^\d+$/.test(knownVersion)) {
    const current = requireFound(await Project.findOne(scope).select('__v').lean());
    if (String(current.__v ?? 0) === knownVersion) return res.status(204).end();
  }
  const [record] = await Project.aggregate([
    { $match: scope },
    { $set: { tasks: { $map: { input: '$tasks', as: 'task', in: {
      $mergeObjects: ['$$task', { noteCount: { $size: { $ifNull: ['$$task.notes', []] } } }]
    } } } } },
    { $unset: 'tasks.notes' },
    { $lookup: { from: User.collection.name, localField: 'members.userId', foreignField: '_id',
      pipeline: [{ $project: { name: 1, avatar: 1 } }], as: 'profiles' } }
  ]);
  const project = requireFound(record);
  res.json(await workspace(project, req, project.profiles));
});
router.patch('/:projectId', validate(patch(creation)), mutate('admin', (project, req) => {
  project.set(req.input.body);
}));
router.delete('/:projectId', async (req, res) => {
  const project = requireFound(await Project.findOne({ _id: schema.id.parse(req.params.projectId), ...projectScope(req) }).select('ownerId'));
  if (String(project.ownerId) !== req.user.id) throw new ApiError(403, 'Only the project owner can delete this project.');
  await Project.deleteOne({ _id: project._id, ownerId: req.user._id });
  res.sendStatus(204);
});
router.patch('/:projectId/members/:memberId', validate(roleSchema), mutate('admin', (project, req) => {
  const member = requireFound(project.members.id(schema.id.parse(req.params.memberId)));
  const owner = String(project.ownerId);
  if (String(member.userId) === owner || ((member.role === 'admin' || req.input.body.role === 'admin') && req.user.id !== owner)) {
    throw new ApiError(403, 'Only the project owner can appoint or change other admins.');
  }
  member.role = req.input.body.role;
}));

router.delete('/:projectId/members/:memberId', mutate('admin', (project, req) => {
  const member = requireFound(project.members.id(schema.id.parse(req.params.memberId)));
  if (String(member.userId) === String(project.ownerId) ||
      (member.role === 'admin' && req.user.id !== String(project.ownerId))) {
    throw new ApiError(403, 'This member cannot be removed by your role.');
  }
  for (const task of project.tasks) {
    if (task.assignedTo !== member.id) continue;
    task.assignedTo = null;
    task.submittedAt = null;
  }
  project.notifications = project.notifications.filter(notification => notification.memberId !== member.id);
  member.deleteOne();
}));

router.post('/:projectId/categories', validate(schema.category), mutate('admin', (project, req) => {
  if (project.categories.length >= 200) throw new ApiError(409, 'This project has reached its category limit.');
  project.categories.push(req.input.body);
}));
router.patch('/:projectId/categories/:categoryId', validate(patch(schema.category)), mutate('admin', (project, req) => {
  categoryIn(project, req.params.categoryId).set(req.input.body);
}));
router.patch('/:projectId/categories/:categoryId/completion', validate(z.object({ completed: z.boolean() })), mutate('admin', (project, req) => {
  const category = categoryIn(project, req.params.categoryId);
  if (req.input.body.completed && project.tasks.some(task => task.categoryId === category.id && task.status !== 'completed')) {
    throw new ApiError(409, 'Complete all tasks before archiving the category.');
  }
  category.archived = req.input.body.completed;
}));
router.patch('/:projectId/categories/:categoryId/task-order', validate(z.object({
  taskIds: z.array(schema.id).max(500), priorityChange: z.object({ id: schema.id, priority: z.enum(schema.priorities) }).optional()
})), mutate('admin', (project, req) => {
  const category = categoryIn(project, req.params.categoryId);
  const ids = new Set(project.tasks.filter(task => task.categoryId === category.id).map(task => task.id));
  const { taskIds, priorityChange } = req.input.body;
  if (taskIds.length !== ids.size || new Set(taskIds).size !== ids.size || taskIds.some(id => !ids.has(id))) {
    throw new ApiError(409, 'The category tasks changed. Refresh and try again.');
  }
  if (priorityChange && !ids.has(priorityChange.id)) throw new ApiError(400, 'The task is outside this category.');
  if (priorityChange) taskIn(project, priorityChange.id).priority = priorityChange.priority;
  category.taskOrder = taskIds;
}));
router.delete('/:projectId/categories/:categoryId', mutate('admin', (project, req) => {
  const category = categoryIn(project, req.params.categoryId);
  if (project.tasks.some(task => task.categoryId === category.id && task.status !== 'completed')) throw new ApiError(409, 'Finish or remove the pending tasks first.');
  project.tasks = project.tasks.filter(task => task.categoryId !== category.id);
  category.deleteOne();
}));

router.post('/:projectId/tasks', validate(schema.task), mutate('editor', (project, req) => {
  const category = categoryIn(project, req.input.body.categoryId);
  if (category.archived) throw new ApiError(409, 'Restore the category before adding tasks.');
  if (project.tasks.length >= 500) throw new ApiError(409, 'This project has reached its task limit.');
  project.tasks.push({ ...req.input.body, categoryId: category.id });
}));
router.patch('/:projectId/tasks/:taskId', validate(patch(schema.task.omit({ categoryId: true, position: true }))), mutate('editor', (project, req) => {
  const task = taskIn(project, req.params.taskId);
  if (categoryIn(project, task.categoryId).archived && req.input.body.status && req.input.body.status !== 'completed') {
    throw new ApiError(409, 'Restore the category before reopening its tasks.');
  }
  const status = req.input.body.status;
  if (status && status !== task.status && (task.submittedAt || (task.assignedTo && status === 'completed'))) {
    throw new ApiError(409, 'Assigned tasks must go through completion review.');
  }
  task.set(req.input.body);
  return taskResult(project, req, task);
}));
router.patch('/:projectId/tasks/:taskId/assignment', validate(z.object({ assignedTo: schema.id.nullable() })), mutate('admin', (project, req) => {
  const task = taskIn(project, req.params.taskId);
  const id = req.input.body.assignedTo;
  if (id && !project.members.id(id)) throw new ApiError(400, 'Choose a member of this project.');
  const assignedTo = id ? project.members.id(id).id : null;
  if (task.assignedTo !== assignedTo) {
    task.submittedAt = null;
    if (assignedTo) notifyTask(project, task, assignedTo, 'assigned');
  }
  task.assignedTo = assignedTo;
  return taskResult(project, req, task);
}));
router.post('/:projectId/tasks/:taskId/submit', mutate('view', (project, req) => {
  const task = taskIn(project, req.params.taskId);
  if (task.assignedTo !== memberOf(project, req).id) throw new ApiError(403, 'Only the assigned member can submit this task.');
  if (task.status === 'completed' || categoryIn(project, task.categoryId).archived) throw new ApiError(409, 'This task is already closed.');
  task.submittedAt ??= new Date();
  return taskResult(project, req, task);
}));
router.patch('/:projectId/tasks/:taskId/review', validate(z.object({ approved: z.boolean() })), mutate('admin', (project, req) => {
  const task = taskIn(project, req.params.taskId);
  if (!task.assignedTo || !task.submittedAt) throw new ApiError(409, 'This task is not awaiting approval.');
  task.status = req.input.body.approved ? 'completed' : 'progress';
  if (req.input.body.approved) notifyTask(project, task, task.assignedTo, 'approved');
  task.submittedAt = null;
  return taskResult(project, req, task);
}));
router.delete('/:projectId/tasks/:taskId', mutate('admin', (project, req) => {
  const task = taskIn(project, req.params.taskId);
  const category = categoryIn(project, task.categoryId);
  category.taskOrder = category.taskOrder.filter(id => id !== task.id);
  task.deleteOne();
}));

router.get('/:projectId/tasks/:taskId/notes', async (req, res) => {
  const projectId = schema.id.parse(req.params.projectId);
  const taskId = schema.id.parse(req.params.taskId);
  const project = requireFound(await Project.findOne(
    { _id: projectId, ...projectScope(req), 'tasks._id': taskId },
    { tasks: { $elemMatch: { _id: taskId } } }
  ).lean());
  res.json(project.tasks[0].notes.reverse());
});
router.post('/:projectId/tasks/:taskId/notes', validate(schema.note), mutate('editor', (project, req) => {
  const task = taskIn(project, req.params.taskId);
  if (task.notes.length >= 100) throw new ApiError(409, 'This task has reached its note limit.');
  task.notes.push(req.input.body);
  return { status: 201, entry: task.notes.at(-1) };
}));
router.patch('/:projectId/tasks/:taskId/notes/:noteId', validate(patch(schema.note)), mutate('editor', (project, req) => {
  const note = requireFound(taskIn(project, req.params.taskId).notes.id(schema.id.parse(req.params.noteId)));
  note.set(req.input.body);
  return { entry: note };
}));
router.delete('/:projectId/tasks/:taskId/notes/:noteId', mutate('editor', (project, req) => {
  const note = requireFound(taskIn(project, req.params.taskId).notes.id(schema.id.parse(req.params.noteId)));
  note.deleteOne();
  return { entry: { deleted: true } };
}));
export default router;
