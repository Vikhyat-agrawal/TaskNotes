import mongoose from 'mongoose';

const { Schema } = mongoose;
const entry = fields => new Schema(fields, { timestamps: true });
const member = entry({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['view', 'editor', 'admin'], required: true }
});
const category = entry({
  name: String, description: String, color: String, icon: String,
  showProgress: Boolean, archived: { type: Boolean, default: false }, taskOrder: [String]
});
const note = entry({ title: String, content: String });
const task = entry({
  categoryId: String, title: String, description: String, status: String, priority: String,
  dueDate: Date, tags: [String], attachments: [new Schema({ name: String, url: String })],
  position: Number, submittedAt: Date, assignedTo: { type: String, default: null }, notes: [note]
});
const notification = new Schema({
  memberId: { type: String, required: true },
  taskId: { type: String, required: true },
  title: { type: String, required: true },
  kind: { type: String, enum: ['assigned', 'approved'], default: 'assigned' },
  createdAt: { type: Date, default: Date.now },
  readAt: Date
});
const project = new Schema({
  name: { type: String, required: true }, description: String, memberCount: Number, deadline: String,
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  code: { type: String, required: true, unique: true },
  members: [member], categories: [category], tasks: [task], notifications: [notification]
}, { timestamps: true, optimisticConcurrency: true });
project.index({ 'members.userId': 1, updatedAt: -1 });
export const Project = mongoose.model('Project', project);
