import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { loadProjectList, loadProjectPage, warmProject } from '../services/projectResources';
const AuthPage = lazy(() => import('../pages/auth/AuthPage'));
const loadHome = () => import('../pages/Home');
const Home = lazy(loadHome);

const Projects = lazy(loadProjectList);
const ProjectPage = lazy(loadProjectPage);

function Protected({ Workspace = Home, ...props }) {
  const { user, loading } = useAuth();
  const { projectId } = useParams();
  const accountId = user?.id;
  useEffect(() => {
    if (!loading) return;
    const load = Workspace === Projects ? loadProjectList : Workspace === ProjectPage ? loadProjectPage : loadHome;
    load().catch(() => {});
  }, [Workspace, loading]);
  useEffect(() => {
    if (Workspace === Projects) warmProject('/projects', accountId);
    if (Workspace === ProjectPage) warmProject('/projects/' + projectId, accountId);
  }, [Workspace, accountId, projectId]);
  if (loading) return <main className="auth-shell" role="status">Opening your notebook…</main>;
  return user ? <Suspense fallback={<main className="auth-shell" role="status">Opening workspace.</main>}><Workspace key={projectId ? user.id + ':' + projectId : user.id} {...props}/></Suspense> : <Navigate to="/login" replace/>;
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
