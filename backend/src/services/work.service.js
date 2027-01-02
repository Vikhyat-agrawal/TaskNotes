import { Project } from '../models/project.js';
import { Category, Task, Note, User } from '../models/index.js';
import { ApiError, pageInfo, requireFound, textMatch } from '../utils/http.js';

async function paginate(model, filter, query, sort) {
  const { page, limit, skip } = pageInfo(query);
  const [items, total] = await Promise.all([
    model.find(filter).sort(sort).skip(skip).limit(limit).lean(), model.countDocuments(filter)
  ]);
  return { items, total, page, limit };
}
export async function notebook(userId) {
  const [categories, tasks, notes] = await Promise.all([
    Category.find({ userId, $or: [{ archived: false }, { archived: true, completedAt: { $exists: true } }] })
      .select('name description color icon showProgress archived taskOrder').sort({ name: 1, _id: 1 }).lean(),
    Task.find({ userId }).select('categoryId title description status priority dueDate tags attachments position')
      .sort({ position: 1, _id: 1 }).lean(),
    Note.aggregate([{ $match: { userId } }, { $group: { _id: '$taskId', count: { $sum: 1 } } }])
  ]);
  const counts = new Map(notes.map(note => [String(note._id), note.count]));
  return { categories, tasks: tasks.map(task => ({ ...task, noteCount: counts.get(String(task._id)) ?? 0 })) };
}
export async function assignedProjects(userId) {
  const projects = await Project.aggregate([
    { $match: { 'members.userId': userId } },
    { $set: { ownMember: { $first: { $filter: {
      input: '$members', as: 'member', cond: { $eq: ['$$member.userId', userId] }
    } } } } },
    { $project: {
      name: 1, 'categories._id': 1, 'categories.name': 1, 'categories.color': 1, 'categories.icon': 1, 'categories.taskOrder': 1,
      tasks: { $map: {
        input: { $filter: { input: '$tasks', as: 'task', cond: { $eq: ['$$task.assignedTo', { $toString: '$ownMember._id' }] } } },
        as: 'task',
        in: { _id: '$$task._id', categoryId: '$$task.categoryId', title: '$$task.title',
          status: '$$task.status', priority: '$$task.priority', submittedAt: '$$task.submittedAt',
          dueDate: '$$task.dueDate', position: '$$task.position', description: '$$task.description',
          noteCount: { $size: { $ifNull: ['$$task.notes', []] } } }
      } }
    } },
    { $match: { 'tasks.0': { $exists: true } } },
    { $sort: { name: 1, _id: 1 } }
  ]);
  return projects.map(project => {
    const categories = new Map();
    for (const task of project.tasks) {
      if (!categories.has(task.categoryId)) categories.set(task.categoryId, []);
      categories.get(task.categoryId).push(task);
    }
    return { _id: project._id, name: project.name, categories: project.categories
      .filter(category => categories.has(String(category._id)))
      .map(category => ({ ...category, tasks: categories.get(String(category._id)) })) };
  });
}

export async function listCategories(userId, query) {
  const filter = query.completed ? { userId, archived: true, completedAt: { $exists: true } } : { userId, archived: false };
  if (query.q) filter.name = textMatch(query.q);
  const { page, limit, skip } = pageInfo(query);
  const [items, total] = await Promise.all([
    Category.aggregate([
      { $match: filter },
      { $sort: { name: 1, _id: 1 } },
      { $skip: skip },
      { $limit: limit },
      { $lookup: {
        from: Task.collection.name, localField: '_id', foreignField: 'categoryId',
        pipeline: [{ $match: { userId } }, { $count: 'count' }], as: 'counts'
      } },
      { $set: { taskCount: { $ifNull: [{ $first: '$counts.count' }, 0] } } },
      { $unset: 'counts' }
    ]),
    Category.countDocuments(filter)
  ]);
  return { items, total, page, limit };
}
export async function getCategory(userId, id) {
  const category = requireFound(await Category.findOne({ _id: id, userId, archived: false }).lean());
  return { ...category, taskCount: await Task.countDocuments({ userId, categoryId: id }) };
}
export const createCategory = (userId, body) => Category.create({ ...body, userId });
export async function updateCategory(userId, id, fields) {
  return requireFound(await Category.findOneAndUpdate({ _id: id, userId, archived: false }, fields, { new: true, runValidators: true }));
}
export async function deleteCategory(userId, id) {
  const categoryScope = { _id: id, userId };
  const taskScope = { userId, categoryId: id };
  const category = requireFound(await Category.findOne(categoryScope));
  if (await Task.exists({ ...taskScope, status: { $ne: 'completed' } })) {
    throw new ApiError(409, 'Finish or move the pending tasks before deleting this category.');
  }
  if (!category.archived || category.completedAt) {
    const state = category.archived ? { archived: true, completedAt: category.completedAt } : { archived: false };
    requireFound(await Category.findOneAndUpdate({ ...categoryScope, ...state }, {
      $set: { archived: true }, $unset: { completedAt: '' }
    }));
  }
  const completed = await Task.find({ ...taskScope, status: 'completed' }).select('_id').lean();
  const taskIds = completed.map(task => task._id);
  if (taskIds.length) {
    await Note.deleteMany({ userId, taskId: { $in: taskIds } });
    await Task.deleteMany({ ...taskScope, _id: { $in: taskIds }, status: 'completed' });
  }
}

export async function setCategoryCompleted(userId, id, completed) {
  const scope = { _id: id, userId };
  if (!completed) {
    return requireFound(await Category.findOneAndUpdate({ ...scope, archived: true, completedAt: { $exists: true } }, {
      $set: { archived: false }, $unset: { completedAt: '' }
    }, { new: true }));
  }
  const category = requireFound(await Category.findOne(scope));
  if (category.archived && category.completedAt) return category;
  const filter = { userId, categoryId: id };
  if (!await Task.exists(filter) || await Task.exists({ ...filter, status: { $ne: 'completed' } })) {
    throw new ApiError(409, 'Finish the tasks in this category before putting it away.');
  }
  return requireFound(await Category.findOneAndUpdate({ ...scope, archived: false }, {
    $set: { archived: true, completedAt: new Date() }
  }, { new: true }));
}
export async function reorderCategories(userId, categoryIds) {
  const categories = await Category.find({ userId, archived: false }).select('_id').lean();
  const ownedIds = new Set(categories.map(category => String(category._id)));
  if (ownedIds.size !== categoryIds.length || categoryIds.some(id => !ownedIds.has(id))) {
    throw new ApiError(409, 'The category list changed. Refresh and try again.');
  }
  requireFound(await User.findByIdAndUpdate(userId, { $set: { categoryOrder: categoryIds } }));
  return { categoryIds };
}
export async function setCategoryOrder(userId, id, taskIds) {
  await checkCategory(userId, id);
  const tasks = await Task.find({ userId, categoryId: id }).select('_id').lean();
  const owned = new Set(tasks.map(task => String(task._id)));
  if (owned.size !== taskIds.length || taskIds.some(taskId => !owned.has(taskId))) {
    throw new ApiError(409, 'The task list changed. Refresh and try again.');
  }
  return requireFound(await Category.findOneAndUpdate({ _id: id, userId, archived: false }, {
    $set: { taskOrder: taskIds }
  }, { new: true }));
}
async function withNoteCounts(userId, result) {
  const notes = await Note.aggregate([
    { $match: { userId, taskId: { $in: result.items.map(task => task._id) } } },
    { $group: { _id: '$taskId', count: { $sum: 1 } } }
  ]);
  const counts = new Map(notes.map(note => [String(note._id), note.count]));
  return { ...result, items: result.items.map(task => ({ ...task, noteCount: counts.get(String(task._id)) ?? 0 })) };
}
const taskSorts = {
  newest: { createdAt: -1, _id: -1 }, oldest: { createdAt: 1, _id: 1 },
  due: { dueDate: 1, _id: 1 }, position: { position: 1, _id: 1 }
};
export async function listTasks(userId, query) {
  const filter = { userId };
  for (const key of ['categoryId', 'status', 'priority']) if (query[key]) filter[key] = query[key];
  if (query.q) {
    const match = textMatch(query.q);
    filter.$or = [{ title: match }, { description: match }, { tags: match }];
  }
  if (query.from || query.to) {
    filter.dueDate = {};
    if (query.from) filter.dueDate.$gte = new Date(query.from);
    if (query.to) filter.dueDate.$lt = new Date(query.to);
  }
  if (query.sort === 'due' && !filter.dueDate) {
    const { page, limit, skip } = pageInfo(query);
    const dated = { ...filter, dueDate: { $ne: null } };
    const undated = { ...filter, dueDate: null };
    const [datedCount, undatedCount] = await Promise.all([Task.countDocuments(dated), Task.countDocuments(undated)]);
    const items = skip < datedCount ? await Task.find(dated).sort(taskSorts.due).skip(skip).limit(limit).lean() : [];
    if (items.length < limit && undatedCount) {
      items.push(...await Task.find(undated).sort(taskSorts.newest).skip(Math.max(0, skip - datedCount)).limit(limit - items.length).lean());
    }
    return withNoteCounts(userId, { items, total: datedCount + undatedCount, page, limit });
  }
  return withNoteCounts(userId, await paginate(Task, filter, query, taskSorts[query.sort] || taskSorts.newest));
}
export async function getTask(userId, id) {
  return requireFound(await Task.findOne({ _id: id, userId }));
}
async function checkCategory(userId, id) {
  requireFound(await Category.exists({ _id: id, userId, archived: false }));
}
export async function createTask(userId, fields) {
  await checkCategory(userId, fields.categoryId);
  return Task.create({ ...fields, userId });
}
export async function updateTask(userId, id, fields) {
  if (fields.categoryId) await checkCategory(userId, fields.categoryId);
  return requireFound(await Task.findOneAndUpdate({ _id: id, userId }, fields, { new: true, runValidators: true }));
}
export async function deleteTask(userId, id) {
  requireFound(await Task.findOneAndDelete({ _id: id, userId }));
  await Note.deleteMany({ userId, taskId: id });
}
export async function listNotes(userId, taskId) {
  const [task, notes] = await Promise.all([
    Task.exists({ _id: taskId, userId }),
    Note.find({ userId, taskId }).sort({ createdAt: -1 }).lean()
  ]);
  requireFound(task);
  return notes;
}
export async function createNote(userId, taskId, fields) {
  await getTask(userId, taskId);
  const note = await Note.create({ ...fields, userId, taskId });
  if (!await Task.exists({ _id: taskId, userId })) {
    await Note.deleteOne({ _id: note.id, userId });
    throw new ApiError(404, 'Task no longer exists.');
  }
  return note;
}
export async function updateNote(userId, id, fields) {
  const note = requireFound(await Note.findOne({ _id: id, userId }));
  await getTask(userId, note.taskId);
  return requireFound(await Note.findOneAndUpdate({ _id: id, userId }, fields, { new: true, runValidators: true }));
}
export async function deleteNote(userId, id) {
  requireFound(await Note.findOneAndDelete({ _id: id, userId }));
}
export async function stats(userId, { from, to }) {
  const now = new Date();
  const start = from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = to ? new Date(to) : new Date(start.getTime() + 86400000);
  const [groups, categories] = await Promise.all([
    Task.aggregate([
      { $match: { userId } },
      { $group: {
        _id: '$status', count: { $sum: 1 },
        today: { $sum: { $cond: [{ $and: [{ $gte: ['$dueDate', start] }, { $lt: ['$dueDate', end] }] }, 1, 0] } },
        overdue: { $sum: { $cond: [{ $and: [
          { $ne: ['$status', 'completed'] }, { $eq: [{ $type: '$dueDate' }, 'date'] }, { $lt: ['$dueDate', start] }
        ] }, 1, 0] } },
        highPriority: { $sum: { $cond: [{ $eq: ['$priority', 'high'] }, 1, 0] } }
      } }
    ]),
    listCategories(userId, { limit: 8 })
  ]);
  const statuses = Object.fromEntries(groups.map(entry => [entry._id, entry.count]));
  const { total, today, overdue, highPriority } = groups.reduce((sum, group) => ({
    total: sum.total + group.count, today: sum.today + group.today,
    overdue: sum.overdue + group.overdue, highPriority: sum.highPriority + group.highPriority
  }), { total: 0, today: 0, overdue: 0, highPriority: 0 });
  const completed = statuses.completed || 0;
  return { total, completed, pending: total - completed, today, overdue, highPriority, statuses, categories: categories.items };
}
export const upcoming = (userId, { from = new Date() }) => Task.find({ userId, dueDate: { $gte: from }, status: { $ne: 'completed' } }).sort({ dueDate: 1 }).limit(8);

