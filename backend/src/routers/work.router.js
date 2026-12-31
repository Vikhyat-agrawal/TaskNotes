import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../services/auth.service.js';
import { profile } from '../controllers/auth.controller.js';
import * as controller from '../controllers/work.controller.js';
import { validate } from '../middleware/http.js';
import * as schema from '../validation/schemas.js';
const router = Router();
const params = key => validate(z.object({ [key]: schema.id }), 'params');
const patch = object => z.object(Object.fromEntries(Object.entries(object.shape).map(([key, field]) => [key, (field instanceof z.ZodDefault ? field.unwrap() : field).optional()]))).refine(value => Object.keys(value).length > 0, 'Provide a field to update');
router.use(authenticate);
router.get('/notebook', controller.notebook);
router.get('/notebook/assignments', controller.assignedProjects);
router.patch('/users/me', validate(patch(schema.profile)), profile);
const categoryList = schema.paging.extend({ completed: z.enum(['true', 'false']).optional().transform(value => value === 'true') });
const taskOrder = z.object({ taskIds: z.array(schema.id).refine(items => new Set(items).size === items.length, 'Task IDs must be unique') });
router.get('/categories', validate(categoryList, 'query'), controller.listCategories);
router.post('/categories', validate(schema.category), controller.createCategory);
router.patch('/categories/order', validate(z.object({
  categoryIds: z.array(schema.id).refine(ids => new Set(ids).size === ids.length, 'Category IDs must be unique')
})), controller.reorderCategories);
router.get('/categories/:categoryId', params('categoryId'), controller.getCategory);
router.patch('/categories/:categoryId', params('categoryId'), validate(patch(schema.category)), controller.updateCategory);
router.delete('/categories/:categoryId', params('categoryId'), controller.deleteCategory);
router.patch('/categories/:categoryId/completion', params('categoryId'), validate(z.object({ completed: z.boolean() })), controller.setCategoryCompleted);
router.patch('/categories/:categoryId/task-order', params('categoryId'), validate(taskOrder), controller.setCategoryOrder);
router.get('/tasks', validate(schema.taskQuery, 'query'), controller.listTasks);
router.post('/tasks', validate(schema.task), controller.createTask);
router.patch('/tasks/reorder', validate(z.object({ taskId: schema.id, position: z.number().int().nonnegative(), priority: z.enum(schema.priorities).optional() })), controller.reorderTask);
router.get('/tasks/:taskId', params('taskId'), controller.getTask);
router.patch('/tasks/:taskId', params('taskId'), validate(patch(schema.task)), controller.updateTask);
router.delete('/tasks/:taskId', params('taskId'), controller.deleteTask);
for (const field of ['priority', 'status', 'categoryId']) {
  router.patch('/tasks/:taskId/' + (field === 'categoryId' ? 'category' : field), params('taskId'), validate(z.object({
    [field]: schema.task.shape[field] instanceof z.ZodDefault ? schema.task.shape[field].unwrap() : schema.task.shape[field]
  })), controller.updateTask);
}
router.get('/tasks/:taskId/notes', params('taskId'), controller.listNotes);
router.post('/tasks/:taskId/notes', params('taskId'), validate(schema.note), controller.createNote);
router.patch('/notes/:noteId', params('noteId'), validate(patch(schema.note)), controller.updateNote);
router.delete('/notes/:noteId', params('noteId'), controller.deleteNote);
router.get('/dashboard/stats', validate(schema.dates, 'query'), controller.stats);
router.get('/dashboard/recent-tasks', controller.recent);
router.get('/dashboard/upcoming-tasks', validate(schema.dates, 'query'), controller.upcoming);
router.get('/search', validate(schema.taskQuery, 'query'), controller.listTasks);
export default router;
