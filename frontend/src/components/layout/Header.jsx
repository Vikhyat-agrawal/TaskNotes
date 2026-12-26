import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, LogOut, Plus, UserRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { message } from '../../services/api';
import { Button, Field, Modal } from '../common/ui';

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

export default function Header({ onAdd, canAdd }) {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  return <>
    <header className="masthead">
      <div className="masthead-inner">
        <a className="brand" href="#notebook"><span className="brand-icon"><BookOpen size={23}/></span>TaskNote<span className="brand-star" aria-hidden="true">✦</span></a>
        <div className="account-bar">
          <Link to="/download">Android app</Link>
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
    <section className="greeting">
      <div>
        <p className="today-label"><span aria-hidden="true">✦</span> {new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</p>
        <h1 title={user.name}>Hey, {user.name.trim().split(/\s+/)[0]}!</h1>
        <p>Let’s get things done!</p>
      </div>
      <div className="greeting-actions"><div className="doodle" aria-hidden="true"><span>✧</span><span>☺</span><span>✦</span></div><Button onClick={onAdd} disabled={!canAdd}><Plus size={19}/> Add category</Button></div>
    </section>
    {profile && <Profile onClose={() => setProfile(false)}/>}
  </>;
}
