import { ZodError } from 'zod';
import { ApiError } from '../utils/http.js';
export const validate = (schema, source = 'body') => (req, _res, next) => {
  req.input ??= {};
  req.input[source] = schema.parse(req[source]);
  next();
};
export const notFound = (_req, _res, next) => next(new ApiError(404, 'Route not found.'));
export function handleError(error, _req, res, _next) {
  if (error instanceof ZodError) return res.status(400).json({ message: error.issues.map(issue => [issue.path.join('.'), issue.message].filter(Boolean).join(' — ')).join('. ') });
  if (error.code === 11000) return res.status(409).json({ message: 'That value is already in use.' });
  if (error.name === 'ValidationError') return res.status(400).json({ message: 'Invalid data.' });
  const status = error.status || 500;
  if (status >= 500) console.error(error.name);
  res.status(status).json({ message: status >= 500 && !(error instanceof ApiError) ? 'Something went wrong.' : error.message });
}
