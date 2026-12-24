import { createContext, useContext, useEffect, useState } from 'react';
import { authRequest, refreshSession, setAccessToken, write } from '../services/api';
const Auth = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const ended = () => setUser(null);
    window.addEventListener('tasknote-session-ended', ended);
    refreshSession().then(value => { if (active) setUser(value); }).catch(() => {}).finally(() => { if (active) setLoading(false); });
    return () => { active = false; window.removeEventListener('tasknote-session-ended', ended); };
  }, []);
  async function signIn(mode, fields) {
    const data = await authRequest(mode, fields);
    setAccessToken(data.accessToken);
    setUser(data.user);
  }
  async function signOut() {
    await authRequest('logout');
    setAccessToken(undefined);
    setUser(null);
  }
  async function update(fields) {
    setUser(await write('patch', '/users/me', fields));
  }
  return <Auth.Provider value={{ user, loading, signIn, signOut, update }}>{children}</Auth.Provider>;
}
export const useAuth = () => useContext(Auth);
