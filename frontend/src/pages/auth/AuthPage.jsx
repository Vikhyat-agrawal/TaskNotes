import { Link, Navigate } from 'react-router-dom';
import { ListChecks } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { message } from '../../services/api';
import { Button, Field } from '../../components/common/ui';
import InstallButton from '../../components/common/InstallButton';
const email = z.email('Enter a valid email address.');
const password = z.string().min(8, 'Use at least 8 characters.');
const forms = {
  login: { title: 'Sign in', fields: z.object({ email, password }) },
  signup: { title: 'Create account', fields: z.object({ name: z.string().trim().min(1, 'Enter your name.').max(120), email, password }) }
};
const labels = { name: 'Name', email: 'Email address', password: 'Password' };
export default function AuthPage({ mode }) {
  const { user, signIn } = useAuth();
  const config = forms[mode];
  const { register, handleSubmit, formState, setError } = useForm({ resolver: zodResolver(config.fields) });
  if (user) return <Navigate to="/" replace/>;
  async function submit(fields) {
    try {
      await signIn(mode, fields);
    } catch (error) { setError('root', { message: message(error) }); }
  }
  return <main className="auth-shell"><section className="auth-card">
    <div className="brand"><span><ListChecks size={21}/></span>TaskNote</div>
    <h1>{config.title}</h1>
    <form onSubmit={handleSubmit(submit)}>
      {Object.keys(config.fields.shape).map(key => <Field key={key} label={labels[key]} error={formState.errors[key]?.message}>
        <input type={key === 'name' ? 'text' : key} autoComplete={key === 'password' ? (mode === 'login' ? 'current-password' : 'new-password') : key} {...register(key)}/>
      </Field>)}
      {formState.errors.root && <div className="notice" role="alert">{formState.errors.root.message}</div>}
      <Button type="submit" disabled={formState.isSubmitting}>{formState.isSubmitting ? 'Please wait…' : config.title}</Button>
    </form>
    <div className="auth-links">{mode === 'login' ? <Link to="/signup">Create account</Link> : <Link to="/login">Back to sign in</Link>}</div>
    <InstallButton/>
  </section></main>;
}
