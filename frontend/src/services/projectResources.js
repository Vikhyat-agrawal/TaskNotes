import { get } from './api';

const preloads = new Map();
const maxAge = 10_000;

function request(path, accountId) {
  const key = accountId + ':' + path;
  for (const [entryKey, value] of preloads) {
    if (Date.now() - value.started > maxAge) preloads.delete(entryKey);
  }
  let entry = preloads.get(key);
  if (!entry) {
    entry = { started: Date.now(), promise: get(path) };
    preloads.set(key, entry);
    entry.promise.catch(() => { if (preloads.get(key) === entry) preloads.delete(key); });
  }
  return { key, entry };
}

export function warmProject(path, accountId) {
  if (accountId) request(path, accountId);
}

export function readProject(path, accountId) {
  const { key, entry } = request(path, accountId);
  return entry.promise.finally(() => {
    if (preloads.get(key) === entry) preloads.delete(key);
  });
}

export function invalidateProjectPreloads() {
  preloads.clear();
}

export const loadProjectList = () => import('../pages/projects/Projects');
export const loadProjectPage = () => import('../pages/projects/ProjectPage');

export function prepareProjectLink(path, accountId, load) {
  warmProject(path, accountId);
  load().catch(() => {});
}
