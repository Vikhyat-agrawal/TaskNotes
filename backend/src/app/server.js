import mongoose from 'mongoose';
import { config } from '../config/env.js';
import app from './app.js';
import * as models from '../models/index.js';
if (!config.secret || Buffer.byteLength(config.secret) < 32) throw new Error('Set JWT_SECRET to at least 32 bytes in backend/.env.');
await mongoose.connect(config.mongo, { serverSelectionTimeoutMS: 5000 });
await Promise.all(Object.values(models).map(model => model.init()));
const server = app.listen(config.port, () => console.log('TaskNote API listening on port ' + config.port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(async () => { await mongoose.disconnect(); }));
}
