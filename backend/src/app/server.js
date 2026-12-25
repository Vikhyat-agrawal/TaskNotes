import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { connectDatabase } from '../config/db.js';
import app from './app.js';

await connectDatabase();
const server = app.listen(config.port, () => console.log('TaskNote API listening on port ' + config.port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(async () => { await mongoose.disconnect(); }));
}
