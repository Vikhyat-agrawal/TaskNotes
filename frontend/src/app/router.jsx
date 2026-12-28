import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
const AuthPage = lazy(() => import('../pages/auth/AuthPage'));
const Home = lazy(() => import('../pages/Home'));

const Projects = lazy(() => import('../pages/projects/Projects'));
const ProjectPage = lazy(() => import('../pages/projects/ProjectPage'));

function Protected({ Workspace = Home, ...props }) {
  const { user, loading } = useAuth();
  if (loading) return <main className="auth-shell" role="status">Opening your notebook…</main>;
  return user ? <Suspense fallback={<main className="auth-shell" role="status">Opening workspace.</main>}><Workspace key={user.id} {...props}/></Suspense> : <Navigate to="/login" replace/>;
}

export default function AppRouter() {
  return <Suspense fallback={<main className="auth-shell" role="status">Opening TaskNote.</main>}><Routes>
    <Route index element={<Protected/>}/>
    <Route path="projects" element={<Protected Workspace={Projects}/>}/>
    <Route path="projects/:projectId" element={<Protected Workspace={ProjectPage}/>}/>
    <Route path="projects/:projectId/connect" element={<Protected Workspace={ProjectPage} connecting/>}/>
    <Route path="login" element={<AuthPage key="login" mode="login"/>}/>
    <Route path="signup" element={<AuthPage key="signup" mode="signup"/>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></Suspense>;
}
