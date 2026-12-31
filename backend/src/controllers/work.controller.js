import * as service from '../services/work.service.js';
export const assignedProjects = async (req, res) => res.json(await service.assignedProjects(req.user._id));
export const notebook = async (req, res) => res.json(await service.notebook(req.user._id));
export const listCategories = async (req, res) => res.json(await service.listCategories(req.user._id, req.input.query));
export const createCategory = async (req, res) => res.status(201).json(await service.createCategory(req.user._id, req.input.body));
export const getCategory = async (req, res) => res.json(await service.getCategory(req.user._id, req.params.categoryId));
export const updateCategory = async (req, res) => res.json(await service.updateCategory(req.user._id, req.params.categoryId, req.input.body));
export async function deleteCategory(req, res) {
  await service.deleteCategory(req.user._id, req.params.categoryId);
  res.sendStatus(204);
}
export const setCategoryCompleted = async (req, res) => res.json(await service.setCategoryCompleted(req.user._id, req.params.categoryId, req.input.body.completed));
export const reorderCategories = async (req, res) => res.json(await service.reorderCategories(req.user._id, req.input.body.categoryIds));
export const setCategoryOrder = async (req, res) => res.json(await service.setCategoryOrder(req.user._id, req.params.categoryId, req.input.body.taskIds));
export const listTasks = async (req, res) => res.json(await service.listTasks(req.user._id, req.input.query));
export const createTask = async (req, res) => res.status(201).json(await service.createTask(req.user._id, req.input.body));
export const getTask = async (req, res) => res.json(await service.getTask(req.user._id, req.params.taskId));
export const updateTask = async (req, res) => res.json(await service.updateTask(req.user._id, req.params.taskId, req.input.body));
export async function reorderTask(req, res) {
  const { taskId, ...fields } = req.input.body;
  res.json(await service.updateTask(req.user._id, taskId, fields));
}
export async function deleteTask(req, res) {
  await service.deleteTask(req.user._id, req.params.taskId);
  res.sendStatus(204);
}
export const listNotes = async (req, res) => res.json(await service.listNotes(req.user._id, req.params.taskId));
export const createNote = async (req, res) => res.status(201).json(await service.createNote(req.user._id, req.params.taskId, req.input.body));
export const updateNote = async (req, res) => res.json(await service.updateNote(req.user._id, req.params.noteId, req.input.body));
export async function deleteNote(req, res) {
  await service.deleteNote(req.user._id, req.params.noteId);
  res.sendStatus(204);
}
export const stats = async (req, res) => res.json(await service.stats(req.user._id, req.input.query));
export const recent = async (req, res) => res.json((await service.listTasks(req.user._id, { limit: 8 })).items);
export const upcoming = async (req, res) => res.json(await service.upcoming(req.user._id, req.input.query));
