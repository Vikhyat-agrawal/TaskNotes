import axios from 'axios';
const options = { baseURL: import.meta.env.VITE_API_URL || '/api/v1', withCredentials: true };
const session = axios.create(options);
const api = axios.create(options);
let token;
let pendingRefresh;
export function setAccessToken(value) {
  token = value;
}
export function refreshSession() {
  if (!pendingRefresh) {
    const run = async () => {
      const { data } = await session.post('/auth/refresh');
      setAccessToken(data.accessToken);
      return data.user;
    };
    const refresh = () => navigator.locks ? navigator.locks.request('tasknote-session', run) : run();
    pendingRefresh = refresh().finally(() => { pendingRefresh = null; });
  }
  return pendingRefresh;
}
api.interceptors.request.use(config => {
  if (token) config.headers.Authorization = 'Bearer ' + token;
  return config;
});
api.interceptors.response.use(response => response, async error => {
  const request = error.config;
  if (error.response?.status !== 401 || !request || request.retried) throw error;
  request.retried = true;
  try {
    if (!token || request.headers.Authorization === 'Bearer ' + token) await refreshSession();
  } catch (refreshError) {
    setAccessToken(undefined);
    window.dispatchEvent(new Event('tasknote-session-ended'));
    throw refreshError;
  }
  return api(request);
});
export const get = (path, params) => api.get(path, { params }).then(response => response.data);
export const write = (method, path, data) => api({ method, url: path, data }).then(response => response.data);
export const authRequest = (path, data) => session.post('/auth/' + path, data).then(response => response.data);
export const message = error => error.response?.data?.message || error.message || 'Request failed.';
