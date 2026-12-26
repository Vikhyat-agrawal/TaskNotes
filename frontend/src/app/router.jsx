import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthPage from '../pages/auth/AuthPage';
import Home from '../pages/Home';
import Download from '../pages/Download';

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <main className="auth-shell" role="status">Opening your notebook…</main>;
  return user ? <Home key={user.id}/> : <Navigate to="/login" replace/>;
}

export default function AppRouter() {
  return <Routes>
    <Route index element={<Protected/>}/>
    <Route path="login" element={<AuthPage key="login" mode="login"/>}/>
    <Route path="download" element={<Download/>}/>
    <Route path="signup" element={<AuthPage key="signup" mode="signup"/>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>;
}
