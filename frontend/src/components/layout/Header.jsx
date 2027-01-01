import { NavLink } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { BookOpen, FolderKanban, LogOut, Plus, UserRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { message } from '../../services/api';
import { Button, Field, Modal } from '../common/ui';
import ThemeToggle from '../common/ThemeToggle';
import ProjectNotifications from '../projects/ProjectNotifications';
import InstallButton from '../common/InstallButton';
import { loadProjectList, prepareProjectLink } from '../../services/projectResources';

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function NotebookDateTime() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer;
    function update() {
      const current = new Date();
      setNow(current);
      timer = window.setTimeout(update, 60_000 - current.getTime() % 60_000);
    }

    update();
    return () => window.clearTimeout(timer);
  }, []);

  return <time dateTime={now.toISOString()}>{dateFormat.format(now)} · <span className="heading-time">{timeFormat.format(now)}</span></time>;
}

function Profile({ onClose }) {
  const { user, update } = useAuth();
  const { register, handleSubmit, formState, setError } = useForm({
    defaultValues: { name: user.name, avatar: user.avatar || '' }
  });
  return <Modal title="Your profile" onClose={onClose}>
    <form onSubmit={handleSubmit(async fields => {
      try { await update(fields); toast.success('Profile saved'); onClose(); }
      catch (error) { setError('root', { message: message(error) }); }
    })}>
      <Field label="Name"><input required maxLength={120} {...register('name')}/></Field>
      <Field label="Email address"><input value={user.email} readOnly/></Field>
      <Field label="Avatar URL"><input type="url" {...register('avatar')}/></Field>
      {formState.errors.root && <p className="notice" role="alert">{formState.errors.root.message}</p>}
      <div className="actions"><Button type="submit" disabled={formState.isSubmitting}>Save profile</Button></div>
    </form>
  </Modal>;
}

export default function Header({ onAdd, canAdd, workspace = 'notebook' }) {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  return <>
    <header className="masthead">
      <div className="masthead-inner">
        <span className="brand"><span className="brand-icon"><BookOpen size={23} aria-hidden="true"/></span><span>Personalise Manager</span></span>
        <nav className="workspace-switcher" aria-label="Workspaces">
          <NavLink className="workspace-link" to="/" end><BookOpen size={18} aria-hidden="true"/> TaskNote</NavLink>
          <NavLink className="workspace-link" to="/projects"
            onPointerEnter={() => workspace !== 'projects' && prepareProjectLink('/projects', user.id, loadProjectList)}
            onPointerDown={() => workspace !== 'projects' && prepareProjectLink('/projects', user.id, loadProjectList)}
            onFocus={() => workspace !== 'projects' && prepareProjectLink('/projects', user.id, loadProjectList)}><FolderKanban size={20} aria-hidden="true"/> Project Manager</NavLink>
        </nav>
        <div className="account-bar">
          <ProjectNotifications/>
          <ThemeToggle/>
          <button className="profile-button" type="button" onClick={() => setProfile(true)} aria-label="Your profile">
            {user.avatar ? <img src={user.avatar} alt=""/> : <UserRound size={18}/>}<span title={user.name}>{user.name}</span>
          </button>
          <button className="icon-btn" aria-label="Log out" type="button" disabled={signingOut} onClick={async () => {
            setSigningOut(true);
            try { await signOut(); } catch (error) { toast.error(message(error)); setSigningOut(false); }
          }}><LogOut size={19}/></button>
        </div>
      </div>
    </header>
    {workspace === 'notebook' && <section className="greeting">
      <div>
        <p className="today-label"><span aria-hidden="true">✦</span> <NotebookDateTime/></p>
        <h1 title={user.name}>Hey, {user.name.trim().split(/\s+/)[0]}!</h1>
        <p>Let’s get things done!</p>
      </div>
      <div className="greeting-actions"><div className="doodle" aria-hidden="true"><span>✧</span><span>☺</span><span>✦</span></div><Button onClick={onAdd} disabled={!canAdd}><Plus size={19}/> Add category</Button><InstallButton/></div>
    </section>}
    {profile && <Profile onClose={() => setProfile(false)}/>}
  </>;
}
