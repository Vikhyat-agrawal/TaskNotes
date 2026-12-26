import * as SecureStore from 'expo-secure-store';

const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
const sessionKey = 'tasknote-refresh-token';
let accessToken;
let pendingRefresh;

async function request(path, method, data, token) {
  if (!base?.startsWith('https://')) throw new Error('Configure the HTTPS TaskNote API URL for this build.');
  const response = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (response.status === 204) return;
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(result?.message || 'Request failed (' + response.status + ').');
    error.status = response.status;
    throw error;
  }
  if (!result) throw new Error('The server returned an unexpected response.');
  return result;
}

async function saveSession(session) {
  await SecureStore.setItemAsync(sessionKey, session.refreshToken);
  accessToken = session.accessToken;
  return session.user;
}

export async function signIn(mode, fields) {
  return saveSession(await request('/auth/mobile/' + mode, 'POST', fields));
}

export function restoreSession() {
  pendingRefresh ??= (async () => {
    const token = await SecureStore.getItemAsync(sessionKey);
    if (!token) return null;
    try {
      return await saveSession(await request('/auth/mobile/refresh', 'POST', undefined, token));
    } catch (error) {
      if (error.status !== 401) throw error;
      accessToken = undefined;
      await SecureStore.deleteItemAsync(sessionKey);
      return null;
    }
  })().finally(() => { pendingRefresh = undefined; });
  return pendingRefresh;
}

export async function signOut() {
  await pendingRefresh;
  const token = await SecureStore.getItemAsync(sessionKey);
  if (token) await request('/auth/mobile/logout', 'POST', undefined, token);
  await SecureStore.deleteItemAsync(sessionKey);
  accessToken = undefined;
}

export async function api(path, method = 'GET', data) {
  const token = accessToken;
  try {
    return await request(path, method, data, token);
  } catch (error) {
    if (error.status !== 401) throw error;
    if ((!accessToken || token === accessToken) && !await restoreSession()) throw error;
    return request(path, method, data, accessToken);
  }
}

export async function list(path) {
  const items = [];
  for (let page = 1; ; page++) {
    const result = await api(path + (path.includes('?') ? '&' : '?') + 'limit=100&page=' + page);
    items.push(...result.items);
    if (result.items.length < 100 || items.length >= result.total) return items;
  }
}
