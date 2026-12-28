import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { config } from '../config/env.js';
import { ApiError } from '../utils/http.js';
import { handleError, notFound } from '../middleware/http.js';
import auth from '../routers/auth.router.js';
import work from '../routers/work.router.js';
import projects from '../routers/project.router.js';
const app = express();
app.disable('x-powered-by');
app.use(helmet());
if (config.vercel) app.set('trust proxy', 1);
function allowedOrigin(req, origin) {
  return origin === config.client || (config.vercel && origin === 'https://' + req.get('host'));
}
app.use(cors((req, callback) => {
  const origin = req.get('origin');
  callback(null, { origin: Boolean(origin && allowedOrigin(req, origin)), credentials: true });
}));
app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan((tokens, req, res) => [req.method, req.path, tokens.status(req, res), tokens['response-time'](req, res) + 'ms'].join(' ')));
}
app.use('/api/v1', (req, _res, next) => {
  const origin = req.get('origin');
  if (origin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !allowedOrigin(req, origin)) throw new ApiError(403, 'Origin is not allowed.');
  next();
});
app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/v1/auth', auth, notFound);
app.use('/api/v1/projects', projects, notFound);
app.use('/api/v1', work);
app.use(notFound, handleError);
export default app;
