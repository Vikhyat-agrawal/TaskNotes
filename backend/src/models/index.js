import mongoose from 'mongoose';
const { Schema } = mongoose;
const ref = model => ({ type: Schema.Types.ObjectId, ref: model, required: true });
const timestamps = { timestamps: true };
const user = new Schema({
  name: { type: String, required: true }, email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false }, avatar: { type: String, default: '' },
  sessionVersion: { type: Number, default: 0 },
  categoryOrder: [{ type: Schema.Types.ObjectId, ref: 'Category' }]
}, timestamps);
const category = new Schema({
  userId: ref('User'), name: { type: String, required: true }, description: String, color: String, icon: String,
  showProgress: { type: Boolean, default: true },
  archived: { type: Boolean, default: false }, completedAt: Date, taskOrder: [{ type: Schema.Types.ObjectId, ref: 'Task' }]
}, timestamps);
category.index({ userId: 1, createdAt: -1 });
category.index({ userId: 1, archived: 1, name: 1, _id: 1 });
const task = new Schema({
  userId: ref('User'), categoryId: ref('Category'), title: { type: String, required: true }, description: String,
  status: { type: String, enum: ['todo', 'progress', 'completed'], default: 'todo' },
  priority: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
  dueDate: Date, tags: [String], attachments: [{ name: String, url: String }], position: { type: Number, default: 0 }
}, timestamps);
task.index({ userId: 1, categoryId: 1 });
task.index({ userId: 1, dueDate: 1 });
task.index({ userId: 1, position: 1, _id: 1 });
task.index({ userId: 1, createdAt: -1, _id: -1 });
const note = new Schema({ userId: ref('User'), taskId: ref('Task'), title: String, content: String }, timestamps);
note.index({ userId: 1, taskId: 1, createdAt: -1 });
const session = new Schema({
  userId: ref('User'), tokenHash: { type: String, unique: true, required: true },
  expiresAt: { type: Date, expires: 0, required: true }, sessionVersion: Number
}, timestamps);
session.index({ userId: 1 });
export const User = mongoose.model('User', user);
export const Category = mongoose.model('Category', category);
export const Task = mongoose.model('Task', task);
export const Note = mongoose.model('Note', note);
export const RefreshToken = mongoose.model('RefreshToken', session);
