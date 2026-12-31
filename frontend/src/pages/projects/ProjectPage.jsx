import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Pencil, Plus, Trash2, UserMinus, Users } from 'lucide-react';
import { DndContext, DragOverlay, KeyboardSensor, MeasuringStrategy, PointerSensor, closestCenter,
  pointerWithin, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import Header from '../../components/layout/Header';
import { Button, ConfirmDialog, Empty, Modal, Result } from '../../components/common/ui';
import CategoryCard from '../../components/category/CategoryCard';
import CategoryForm from '../../components/category/CategoryForm';
import { get, write, message } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { invalidateProjectPreloads, loadProjectList, prepareProjectLink, readProject } from '../../services/projectResources';
import { orderTasks } from '../../utils/notebook';
import { statusLabels } from '../../utils/constants';
import { ProjectForm, ProjectProgress } from './Projects';

const memberPrefix = 'member:';
const roleNames = { view: 'View', editor: 'Editor', admin: 'Admin' };

function memberTargets(args) {
  if (!args.pointerCoordinates) return closestCenter(args);
  const hits = pointerWithin(args);
  return hits.filter(hit => String(hit.id).startsWith(memberPrefix)).concat(hits.filter(hit => !String(hit.id).startsWith(memberPrefix)));
}

function MemberIdentity({ member, onProfile }) {
  return <div className="project-member-name">
    {member.avatar ? <img src={member.avatar} alt=""/> : <span aria-hidden="true">{member.name.slice(0, 2).toUpperCase()}</span>}
    {onProfile ? <button type="button" className="project-profile-link" onClick={onProfile}>{member.name}</button> : <h3>{member.name}</h3>}
    <small>{member.isOwner ? 'Owner · Admin' : roleNames[member.role]}</small>
  </div>;
}

function AssignedTasks({ tasks, categories, onUnassign, onSubmit, busy }) {
  const [submitting, setSubmitting] = useState(null);
  if (!tasks.length) return <p className="muted">No assigned tasks yet.</p>;
  return <ul className={'project-assigned-list' + (onSubmit ? ' project-assigned-list-checkable' : '')}>{tasks.map(task => <li key={task._id}>
    {onSubmit && <label className="task-check">
      <input type="checkbox" aria-label={'Submit ' + task.title + ' for approval'}
        checked={Boolean(task.submittedAt) || task.status === 'completed'}
        disabled={busy || Boolean(submitting) || Boolean(task.submittedAt) || task.status === 'completed'}
        onChange={async () => {
          setSubmitting(task._id);
          try { await onSubmit(task._id); toast.success('Task sent for approval'); }
          catch (error) { toast.error(message(error)); }
          finally { setSubmitting(null); }
        }}/><span aria-hidden="true"><Check size={16} strokeWidth={3}/></span>
    </label>}
    <div className="project-assigned-info">
      <strong>{task.title}</strong>
      <small>{categories.find(category => category._id === task.categoryId)?.name ?? 'Category'}</small>
    </div>
    <span className={'project-task-status status-' + (task.submittedAt ? 'review' : task.status)}>{task.submittedAt ? 'Awaiting approval' : statusLabels[task.status]}</span>
    {onUnassign && <button className="icon-btn project-unassign" type="button" disabled={busy}
      title="Unassign task" aria-label={'Unassign ' + task.title} onClick={() => onUnassign(task._id)}>
      <UserMinus size={16} aria-hidden="true"/>
    </button>}
  </li>)}</ul>;
}

function MemberProfile({ member, tasks, categories, onClose, onUnassign, busy }) {
  return <Modal title="Project profile" onClose={onClose}>
    <div className="project-profile">
      <MemberIdentity member={member}/>
      <ProjectProgress label="Assigned task progress" stats={member.stats}/>
      <h3>Assigned tasks</h3>
      <AssignedTasks tasks={tasks} categories={categories} onUnassign={onUnassign} busy={busy}/>
    </div>
  </Modal>;
}

function MemberCard({ member, tasks, categories, assigning, canAdmin, onProfile, onUnassign, onSubmit, busy }) {
  const [showAll, setShowAll] = useState(false);
  const { setNodeRef, isOver } = useDroppable({ id: memberPrefix + member._id, disabled: !canAdmin });
  return <article ref={setNodeRef} className={'project-member' + (assigning && isOver ? ' project-member-target' : '')}>
    <MemberIdentity member={member} onProfile={assigning ? undefined : onProfile}/>
    <ProjectProgress label={member.name + ' progress'} stats={member.stats}/>
    <AssignedTasks tasks={showAll ? tasks : tasks.slice(0, 3)} categories={categories} onUnassign={onUnassign} onSubmit={onSubmit} busy={busy || assigning}/>
    {tasks.length > 3 && <button className="text-button project-view-all" type="button" disabled={assigning}
      aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer tasks' : 'View all ' + tasks.length + ' tasks'}</button>}
  </article>;
}

function Connect({ project, onRole, onRemove }) {
  const [saving, setSaving] = useState(null);
  const [removing, setRemoving] = useState(null);
  return <section className="project-connect">
    <h2>Connect</h2>
    {project.code ? <div className="project-member">
      <h3>Joining code</h3>
      <p>Share this code with a registered TaskNote user. New members join with View access.</p>
      <div className="project-controls"><code className="project-code">{project.code}</code>
        <Button variant="secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(project.code); toast.success('Joining code copied'); }
          catch { toast.error('Select and copy the joining code above.'); }
        }}><Copy size={16}/> Copy code</Button>
      </div>
    </div> : <p>Ask a project admin for the joining code.</p>}
    <div className="project-cards">{project.members.map(member => {
      const manage = project.role === 'admin' && !member.isOwner && (member.role !== 'admin' || project.isOwner);
      return <article className="project-member" key={member._id}>
        <h3>{member.name}</h3>
        {manage ? <label className="field">Permission
          <select disabled={Boolean(saving)} value={member.role} onChange={async event => {
            setSaving(member._id);
            try { await onRole(member._id, event.target.value); toast.success('Permission updated'); }
            catch (error) { toast.error(message(error)); }
            finally { setSaving(null); }
          }}>
            {Object.entries(roleNames).filter(([role]) => role !== 'admin' || project.isOwner).map(([role, title]) => <option key={role} value={role}>{title}</option>)}
          </select>
        </label> : <p>{member.isOwner ? 'Owner · Admin' : roleNames[member.role]}</p>}
        {manage && <Button variant="danger" disabled={Boolean(saving)} onClick={() => setRemoving(member)}>Remove member</Button>}
      </article>;
    })}</div>
    {removing && <ConfirmDialog title={'Remove ' + removing.name + '?'}
      description="They will lose access and their assigned tasks will become unassigned."
      onClose={() => setRemoving(null)} onConfirm={async () => { await onRemove(removing._id); toast.success('Member removed'); }}/>}
  </section>;
}

export default function ProjectPage({ connecting = false }) {
  const { projectId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const path = '/projects/' + projectId;
  const [resource, setResource] = useState({ loading: true });
  const [revision, setRevision] = useState(0);
  const [creating, setCreating] = useState(false);
  const [projectAction, setProjectAction] = useState(null);
  const [archived, setArchived] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const [profileId, setProfileId] = useState(null);
  const queue = useRef(Promise.resolve());
  const pendingWrites = useRef(0);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    let current = true;
    readProject(path, user.id).then(data => { if (current) setResource({ data }); },
      error => { if (current) setResource({ error: message(error) }); });
    return () => { current = false; };
  }, [path, revision, user.id]);

  const version = resource.data?._id === projectId ? resource.data.version : undefined;
  useEffect(() => {
    if (version === undefined || dragging) return;
    let active = true;
    let checking = false;

    async function sync() {
      if (!active || checking || pendingWrites.current || document.hidden) return;
      checking = true;
      const writes = queue.current;
      try {
        const data = await get(path, { version });
        if (active && writes === queue.current && data?._id === projectId) {
          invalidateProjectPreloads();
          setResource({ data });
        }
      } catch (error) {
        if (active && writes === queue.current && [403, 404].includes(error.response?.status)) {
          invalidateProjectPreloads();
          setResource({ error: message(error) });
        }
      } finally {
        checking = false;
      }
    }

    const timer = window.setInterval(sync, 4000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [path, projectId, version, dragging]);

  function save(method, endpoint, body, compact = false) {
    pendingWrites.current++;
    const operation = queue.current.then(async () => {
      const data = await write(method, path + endpoint + (compact ? '?compact=1' : ''), body);
      invalidateProjectPreloads();
      if (compact) {
        setResource(previous => ({ data: {
          ...previous.data, stats: data.stats,
          version: data.version === previous.data.version + 1 ? data.version : previous.data.version,
          tasks: previous.data.tasks.map(task => task._id === data.task._id ? data.task : task),
          members: previous.data.members.map(member => ({ ...member, stats: data.memberStats[member._id] ?? member.stats }))
        } }));
      } else {
        setResource({ data });
      }
    });
    const tracked = operation.finally(() => { pendingWrites.current--; });
    queue.current = tracked.catch(() => {});
    return tracked;
  }

  async function assign(id, assignedTo) {
    setAssignment({ id, assignedTo });
    try { await save('patch', '/tasks/' + id + '/assignment', { assignedTo }, true); }
    finally { setAssignment(null); }
  }

  async function unassign(id) {
    try {
      await assign(id, null);
      toast.success('Task unassigned');
    } catch (error) {
      toast.error(message(error));
    }
  }

  const actions = {
    saveCategory: (id, fields) => save(id ? 'patch' : 'post', id ? '/categories/' + id : '/categories', fields),
    deleteCategory: id => save('delete', '/categories/' + id),
    archive: (id, completed) => save('patch', '/categories/' + id + '/completion', { completed }),
    addTask: (categoryId, fields) => save('post', '/tasks', { ...fields, categoryId }),
    updateTask: (id, fields) => save('patch', '/tasks/' + id, fields, true),
    deleteTask: id => save('delete', '/tasks/' + id),
    changeNoteCount(id, delta) {
      setResource(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.map(task =>
        task._id === id ? { ...task, noteCount: Math.max(0, task.noteCount + delta) } : task) } }));
    }
  };

  function show(project) {
    const canAdmin = project.role === 'admin';
    const canEdit = project.role !== 'view';
    const tasks = assignment ? project.tasks.map(task => task._id === assignment.id ? { ...task, assignedTo: assignment.assignedTo, submittedAt: task.assignedTo === assignment.assignedTo ? task.submittedAt : null } : task) : project.tasks;
    const memberNames = Object.fromEntries(project.members.map(member => [member._id, member.name]));
    const taskOptions = { path, members: project.members, memberNames, canEdit, canAdmin, assigning: Boolean(assignment), onAssign: assign, onUnassign: unassign, onMemberProfile: setProfileId,
      onReview: (id, approved) => save('patch', '/tasks/' + id + '/review', { approved }, true)
    };
    const byCategory = new Map();
    const byMember = new Map();
    for (const task of tasks) {
      if (!byCategory.has(task.categoryId)) byCategory.set(task.categoryId, []);
      byCategory.get(task.categoryId).push(task);
      if (task.assignedTo) {
        if (!byMember.has(task.assignedTo)) byMember.set(task.assignedTo, []);
        byMember.get(task.assignedTo).push(task);
      }
    }
    function assignedWork(member) {
      const assigned = (byMember.get(member._id) ?? [])
        .sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed'));
      if (!assignment) return { member, tasks: assigned };
      const completed = assigned.filter(task => task.status === 'completed').length;
      const total = assigned.length;
      return { member: { ...member, stats: { completed, total, progress: total ? Math.round(10000 * completed / total) / 100 : 0 } }, tasks: assigned };
    }

    const selectedMember = project.members.find(member => member._id === profileId);
    const profile = selectedMember && assignedWork(selectedMember);
    const activeTask = tasks.find(task => task._id === dragging);
    const categories = project.categories.filter(category => category.archived === archived);

    async function drop({ active, over }) {
      setDragging(null);
      if (!canAdmin || !over || active.id === over.id) return;
      const moved = tasks.find(task => task._id === active.id);
      if (!moved) return;
      try {
        if (String(over.id).startsWith(memberPrefix)) {
          const memberId = String(over.id).slice(memberPrefix.length);
          if (memberId !== moved.assignedTo) {
            await assign(moved._id, memberId);
            toast.success('Assigned to ' + memberNames[memberId]);
          }
          return;
        }
        const neighbor = tasks.find(task => task._id === over.id);
        if (!neighbor || moved.categoryId !== neighbor.categoryId) return;
        const category = project.categories.find(item => item._id === moved.categoryId);
        const ids = orderTasks(byCategory.get(category._id) ?? [], category.taskOrder).map(task => task._id);
        await save('patch', '/categories/' + category._id + '/task-order', {
          taskIds: arrayMove(ids, ids.indexOf(moved._id), ids.indexOf(neighbor._id)),
          ...(moved.priority !== neighbor.priority && { priorityChange: { id: moved._id, priority: neighbor.priority } })
        });
      } catch (error) { toast.error(message(error)); }
    }

    return <>
      <div className="project-navbar">
        <div><Link className="button secondary project-back" to="/projects"
          onPointerEnter={() => prepareProjectLink('/projects', user.id, loadProjectList)}
          onPointerDown={() => prepareProjectLink('/projects', user.id, loadProjectList)}
          onFocus={() => prepareProjectLink('/projects', user.id, loadProjectList)}><ArrowLeft size={17} aria-hidden="true"/> Back</Link><h1>{project.name}</h1></div>
        <nav className="feature-switcher" aria-label="Project sections">
          <NavLink end to={path}>Tasks</NavLink><NavLink to={path + '/connect'}>Connect</NavLink>
          <button type="button" className="text-button" onClick={() => setProfileId(project.myMemberId)}>My project profile</button>
        </nav>
        {canAdmin && <div className="project-controls" aria-label="Manage project">
          <Button variant="secondary" onClick={() => setProjectAction('edit')}><Pencil size={16}/> Edit project</Button>
          {project.isOwner && <Button variant="danger" onClick={() => setProjectAction('delete')}><Trash2 size={16}/> Delete project</Button>}
        </div>}
      </div>
      {!connecting && <div className="project-overview-strip">
        <ProjectProgress label="Project progress" stats={project.stats}/>
        <div><strong>{tasks.filter(task => !task.assignedTo).length}</strong><span>Unassigned</span></div>
        <div><strong>{project.joinedCount}</strong><span>Team members</span></div>
      </div>}
      {connecting ? <Connect project={project} onRole={(id, role) => save('patch', '/members/' + id, { role })} onRemove={id => save('delete', '/members/' + id)}/> :
        <DndContext sensors={sensors} collisionDetection={memberTargets} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={({ active }) => setDragging(active.id)} onDragCancel={() => setDragging(null)} onDragEnd={drop}>
          {activeTask && <div className="project-drag-backdrop" aria-hidden="true"/>}
          <div className="project-columns">
            <section id="project-tasks" className="project-task-area" aria-label="Task categories">
              <div className="project-controls">
                <a className="button secondary project-mobile-jump" href="#project-team"><Users size={17} aria-hidden="true"/> Team</a>
                {canAdmin && <Button onClick={() => setCreating(true)}><Plus size={17}/> Add category</Button>}
                <Button variant="secondary" onClick={() => setArchived(value => !value)}>{archived ? 'Active categories' : 'Archived categories'}</Button>
              </div>
              {categories.length ? categories.map(category => {
                const items = orderTasks(byCategory.get(category._id) ?? [], category.taskOrder);
                return <CategoryCard key={category._id} category={category} allTasks={items} visibleTasks={items}
                  history={archived} canDrag={canAdmin && !assignment} actions={actions} project={taskOptions}/>;
              }) : <Empty text={archived ? 'No archived categories.' : 'No active categories.'}/>}
            </section>
            <aside id="project-team" className={'project-team' + (activeTask ? ' project-team-assigning' : '')} aria-label="Team assignment">
              <div className="project-team-heading">
                <h2><Users size={21} aria-hidden="true"/> {activeTask ? 'Drop on a team member' : 'Team assignment'}</h2>
                {!activeTask && <a className="text-button project-mobile-jump" href="#project-tasks">Back to tasks</a>}
              </div>
              {activeTask && <p>Drop the task back in its category to reorder it.</p>}
              {project.members.map(member => <MemberCard key={member._id} {...assignedWork(member)}
                categories={project.categories} assigning={Boolean(activeTask)} canAdmin={canAdmin}
                onProfile={() => setProfileId(member._id)}
                onSubmit={member._id === project.myMemberId ? id => save('post', '/tasks/' + id + '/submit', undefined, true) : undefined}
                onUnassign={canAdmin ? unassign : undefined} busy={Boolean(assignment)}/>)}
            </aside>
          </div>
          {createPortal(<DragOverlay zIndex={30} dropAnimation={null}>
            {activeTask && <div className="project-drag-preview">{activeTask.title}</div>}
          </DragOverlay>, document.body)}
        </DndContext>}
      {projectAction === 'edit' && canAdmin && <Modal title="Edit project" onClose={() => setProjectAction(null)}>
        <ProjectForm project={project} onCancel={() => setProjectAction(null)} onSave={async fields => {
          await save('patch', '', fields);
          setProjectAction(null);
          toast.success('Project updated');
        }}/>
      </Modal>}
      {projectAction === 'delete' && project.isOwner && <ConfirmDialog title={'Delete ' + project.name + '?'}
        description="This permanently deletes the project, its categories, tasks, notes, and team memberships."
        onClose={() => setProjectAction(null)} onConfirm={async () => {
          await queue.current;
          await write('delete', path);
          invalidateProjectPreloads();
          toast.success('Project deleted');
          navigate('/projects', { replace: true });
        }}/>}
      {profile && <MemberProfile {...profile} onUnassign={canAdmin ? unassign : undefined} busy={Boolean(assignment)}
        categories={project.categories} onClose={() => setProfileId(null)}/>}
      {creating && canAdmin && <CategoryForm onClose={() => setCreating(false)} onSave={async fields => {
        await actions.saveCategory(null, fields); setArchived(false);
      }}/>}
    </>;
  }

  return <main id="notebook" className="notebook">
    <Header workspace="projects"/>
    <Result resource={{ ...resource, reload: () => { setResource({ loading: true }); setRevision(value => value + 1); } }}>{show}</Result>
  </main>;
}
