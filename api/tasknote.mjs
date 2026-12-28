import app from '../backend/src/app/app.js';
import { connectDatabase } from '../backend/src/config/db.js';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/tasknote' || url.pathname === '/api/tasknote.mjs') {
    const path = url.searchParams.get('__tasknote_path');
    if (path == null) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Route not found.' }));
      return;
    }
    url.pathname = '/api/v1/' + path;
    url.searchParams.delete('__tasknote_path');
    req.url = url.pathname + url.search;
  }
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    await connectDatabase({ waitForIndexes: false });
  } catch (error) {
    console.error('TaskNote database unavailable', error.name);
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'The database is temporarily unavailable.' }));
    return;
  }
  return app(req, res);
}
