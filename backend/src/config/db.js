import mongoose from 'mongoose';
import { config } from './env.js';
import * as models from '../models/index.js';
import { Project } from '../models/project.js';

let pending;
let indexes;

export function connectDatabase({ waitForIndexes = true } = {}) {
  if (!config.secret || Buffer.byteLength(config.secret) < 32) {
    throw new Error('Set JWT_SECRET to at least 32 bytes.');
  }
  if (!config.mongo) throw new Error('Set MONGODB_URI for the Vercel deployment.');
  if (!pending) {
    pending = mongoose.connect(config.mongo, { serverSelectionTimeoutMS: 5000, maxPoolSize: 10 })
      .catch(error => {
        pending = undefined;
        throw error;
      });
  }
  if (!waitForIndexes) return pending;
  indexes ??= pending.then(() => Promise.all([...Object.values(models), Project].map(model => model.init())))
    .catch(error => {
      indexes = undefined;
      throw error;
    });
  return indexes;
}
