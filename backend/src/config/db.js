import mongoose from 'mongoose';
import { config } from './env.js';
import * as models from '../models/index.js';

let pending;

export function connectDatabase() {
  if (!config.secret || Buffer.byteLength(config.secret) < 32) {
    throw new Error('Set JWT_SECRET to at least 32 bytes.');
  }
  if (!config.mongo) throw new Error('Set MONGODB_URI for the Vercel deployment.');
  if (!pending) {
    pending = mongoose.connect(config.mongo, { serverSelectionTimeoutMS: 5000, maxPoolSize: 10 })
      .then(() => Promise.all(Object.values(models).map(model => model.init())))
      .catch(error => {
        pending = undefined;
        throw error;
      });
  }
  return pending;
}
