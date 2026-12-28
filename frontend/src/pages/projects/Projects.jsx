import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FolderKanban, Plus, Search, Users } from 'lucide-react';
import Header from '../../components/layout/Header';
import { Button, Empty, Field, Modal, Result } from '../../components/common/ui';
import { message, write } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { invalidateProjectPreloads, loadProjectPage, prepareProjectLink, readProject } from '../../services/projectResources';

export function ProjectProgress({ stats, label }) {
  return <div className="project-progress">
    <div className="row-between"><strong>{label}</strong><span>{stats.progress}%</span></div>
    <progress value={stats.progress} max={100} aria-label={label}/>
    <small>{stats.completed} of {stats.total} tasks complete</small>
  </div>;
}

export function ProjectForm({ joining, project, onCancel, onSave }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <form onSubmit={async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!joining) values.memberCount = Number(values.memberCount);
    setBusy(true);
    setError('');
    try { await onSave(values); }
    catch (failure) { setError(message(failure)); setBusy(false); }
  }}>
    {joining ? <Field label="Joining code"><input name="code" required minLength={12} maxLength={12} autoCapitalize="characters" autoComplete="off"/></Field> :
      <>
        <Field label="Project name"><input name="name" defaultValue={project?.name} required maxLength={120}/></Field>
        <Field label="Description"><textarea name="description" defaultValue={project?.description} rows={3} maxLength={10000}/></Field>
        <Field label="Number of members"><input name="memberCount" type="number" min={1} max={100} defaultValue={project?.memberCount ?? 1} required/></Field>
        <Field label="Deadline"><input name="deadline" type="date" defaultValue={project?.deadline} required/></Field>
      </>}
    {error && <p className="notice" role="alert">{error}</p>}
    <div className="actions"><Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : joining ? 'Join project' : project ? 'Save changes' : 'Add project'}</Button></div>
  </form>;
}

export default function Projects() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [resource, setResource] = useState({ loading: true });
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    readProject('/projects', user.id).then(data => { if (current) setResource({ data }); },
      error => { if (current) setResource({ error: message(error) }); });
    return () => { current = false; };
  }, [revision, user.id]);

  const totals = (resource.data ?? []).reduce((total, { stats }) => ({
    completed: total.completed + stats.completed, total: total.total + stats.total
  }), { completed: 0, total: 0 });
  totals.progress = totals.total ? Math.round(10000 * totals.completed / totals.total) / 100 : 0;
  return <main id="notebook" className="notebook">
    <Header workspace="projects"/>
    <div className="project-heading">
      <h1><FolderKanban aria-hidden="true"/> Project Manager</h1>
      <div className="project-controls">
        <Button variant="secondary" onClick={() => setModal('join')}>Join project</Button>
        <Button disabled={!resource.data} onClick={() => setModal('create')}><Plus size={18}/> Add project</Button>
      </div>
    </div>
    {resource.data && <ProjectProgress label="Overall project progress" stats={totals}/>}
    <label className="search-box project-search"><Search size={19}/><input type="search" aria-label="Search projects"
      placeholder="Search projects" value={query} onChange={event => setQuery(event.target.value)}/></label>
    <Result resource={{ ...resource, reload: () => { setResource({ loading: true }); setRevision(value => value + 1); } }} empty="Add a project or join one with a code.">
      {projects => {
        const term = query.trim().toLowerCase();
        const shown = projects.filter(project => [project.name, project.description].some(value => value?.toLowerCase().includes(term)));
        return shown.length ? <div className="project-cards">{shown.map(project => <Link className="project-card" key={project._id} to={'/projects/' + project._id}
          onPointerEnter={() => prepareProjectLink('/projects/' + project._id, user.id, loadProjectPage)}
          onPointerDown={() => prepareProjectLink('/projects/' + project._id, user.id, loadProjectPage)}
          onFocus={() => prepareProjectLink('/projects/' + project._id, user.id, loadProjectPage)}>
          <h2>{project.name}</h2>
          {project.description && <p className="project-summary">{project.description}</p>}
          <p><Users size={16} aria-hidden="true"/> {project.joinedCount} joined · {project.memberCount} planned</p>
          <p>Deadline <time dateTime={project.deadline}>{new Date(project.deadline + 'T00:00:00').toLocaleDateString()}</time></p>
          <ProjectProgress label="Project progress" stats={project.stats}/>
        </Link>)}</div> : <Empty text="No projects match your search."/>;
      }}
    </Result>
    {modal && <Modal title={modal === 'join' ? 'Join project' : 'Add project'} onClose={() => setModal(null)}>
      <ProjectForm joining={modal === 'join'} onCancel={() => setModal(null)} onSave={async fields => {
        const project = await write('post', modal === 'join' ? '/projects/join' : '/projects', fields);
        invalidateProjectPreloads();
        setModal(null);
        if (modal === 'join') navigate('/projects/' + project._id);
        else setResource(previous => ({ data: [project, ...(previous.data ?? [])] }));
      }}/>
    </Modal>}
  </main>;
}
