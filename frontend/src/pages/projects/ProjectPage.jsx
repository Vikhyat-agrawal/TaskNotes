import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { Copy, Plus, Users } from 'lucide-react';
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
import { orderTasks } from '../../utils/notebook';
import { statusLabels } from '../../utils/constants';
import { ProjectProgress } from './Projects';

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

function MemberProfile({ member, tasks, categories, onClose }) {
  return <Modal title="Project profile" onClose={onClose}>
    <div className="project-profile">
      <MemberIdentity member={member}/>
      <ProjectProgress label="Assigned task progress" stats={member.stats}/>
      <h3>Assigned tasks</h3>
      {tasks.length ? <ul className="project-profile-tasks">{tasks.map(task => <li key={task._id}>
        <strong>{task.title}</strong>
        <span>{categories.find(category => category._id === task.categoryId)?.name ?? 'Category'} · {statusLabels[task.status]}</span>
      </li>)}</ul> : <Empty text="No tasks assigned yet."/>}
    </div>
  </Modal>;
}

function MemberCard({ member, tasks, assigning, canAdmin, onProfile }) {
  const { setNodeRef, isOver } = useDroppable({ id: memberPrefix + member._id, disabled: !canAdmin });
  return <article ref={setNodeRef} className={'project-member' + (assigning && isOver ? ' project-member-target' : '')}>
    <MemberIdentity member={member} onProfile={assigning ? undefined : onProfile}/>
    <ProjectProgress label={member.name + ' progress'} stats={member.stats}/>
    <details><summary>Assigned tasks ({tasks.length})</summary>
      {tasks.length ? <ul>{tasks.map(task => <li key={task._id}>{task.title} · {statusLabels[task.status]}</li>)}</ul> : <p>No assigned tasks yet.</p>}
    </details>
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
  const path = '/projects/' + projectId;
  const [resource, setResource] = useState({ loading: true });
  const [revision, setRevision] = useState(0);
  const [creating, setCreating] = useState(false);
  const [archived, setArchived] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [assignment, setAssignment] = useState(null);
  const [profileId, setProfileId] = useState(null);
  const queue = useRef(Promise.resolve());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    let current = true;
    get(path).then(data => { if (current) setResource({ data }); },
      error => { if (current) setResource({ error: message(error) }); });
    return () => { current = false; };
  }, [path, revision]);

  function save(method, endpoint, body) {
    const operation = queue.current.then(async () => {
      const data = await write(method, path + endpoint, body);
      setResource({ data });
    });
    queue.current = operation.catch(() => {});
    return operation;
  }

  async function assign(id, assignedTo) {
    setAssignment({ id, assignedTo });
    try { await save('patch', '/tasks/' + id + '/assignment', { assignedTo }); }
    finally { setAssignment(null); }
  }

  const actions = {
    saveCategory: (id, fields) => save(id ? 'patch' : 'post', id ? '/categories/' + id : '/categories', fields),
    deleteCategory: id => save('delete', '/categories/' + id),
    archive: (id, completed) => save('patch', '/categories/' + id + '/completion', { completed }),
    addTask: (categoryId, fields) => save('post', '/tasks', { ...fields, categoryId }),
    updateTask: (id, fields) => save('patch', '/tasks/' + id, fields),
    deleteTask: id => save('delete', '/tasks/' + id),
    changeNoteCount(id, delta) {
      setResource(previous => ({ data: { ...previous.data, tasks: previous.data.tasks.map(task =>
        task._id === id ? { ...task, noteCount: Math.max(0, task.noteCount + delta) } : task) } }));
    }
  };

  function show(project) {
    const canAdmin = project.role === 'admin';
    const canEdit = project.role !== 'view';
    const tasks = assignment ? project.tasks.map(task => task._id === assignment.id ? { ...task, assignedTo: assignment.assignedTo } : task) : project.tasks;
    const memberNames = Object.fromEntries(project.members.map(member => [member._id, member.name]));
    const taskOptions = { path, members: project.members, memberNames, canEdit, canAdmin, assigning: Boolean(assignment), onAssign: assign, onMemberProfile: setProfileId };
    const profile = project.members.find(member => member._id === profileId);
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
        const ids = orderTasks(tasks.filter(task => task.categoryId === category._id), category.taskOrder).map(task => task._id);
        await save('patch', '/categories/' + category._id + '/task-order', {
          taskIds: arrayMove(ids, ids.indexOf(moved._id), ids.indexOf(neighbor._id)),
          ...(moved.priority !== neighbor.priority && { priorityChange: { id: moved._id, priority: neighbor.priority } })
        });
      } catch (error) { toast.error(message(error)); }
    }

    return <>
      <div className="project-navbar">
        <div><Link to="/projects">← Projects</Link><h1>{project.name}</h1></div>
        <nav className="feature-switcher" aria-label="Project sections">
          <NavLink end to={path}>Tasks</NavLink><NavLink to={path + '/connect'}>Connect</NavLink>
          <button type="button" className="text-button" onClick={() => setProfileId(project.myMemberId)}>My project profile</button>
        </nav>
      </div>
      {connecting ? <Connect project={project} onRole={(id, role) => save('patch', '/members/' + id, { role })} onRemove={id => save('delete', '/members/' + id)}/> :
        <DndContext sensors={sensors} collisionDetection={memberTargets} measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          onDragStart={({ active }) => setDragging(active.id)} onDragCancel={() => setDragging(null)} onDragEnd={drop}>
          {activeTask && <div className="project-drag-backdrop" aria-hidden="true"/>}
          <div className="project-columns">
            <section className="project-task-area" aria-label="Task categories">
              <div className="project-controls">
                {canAdmin && <Button onClick={() => setCreating(true)}><Plus size={17}/> Add category</Button>}
                <Button variant="secondary" onClick={() => setArchived(value => !value)}>{archived ? 'Active categories' : 'Archived categories'}</Button>
              </div>
              {categories.length ? categories.map(category => {
                const items = orderTasks(tasks.filter(task => task.categoryId === category._id), category.taskOrder);
                return <CategoryCard key={category._id} category={category} allTasks={items} visibleTasks={items}
                  history={archived} canDrag={canAdmin && !assignment} actions={actions} project={taskOptions}/>;
              }) : <Empty text={archived ? 'No archived categories.' : 'No active categories.'}/>}
            </section>
            <aside className={'project-team' + (activeTask ? ' project-team-assigning' : '')} aria-label="Team assignment">
              <h2><Users size={21} aria-hidden="true"/> {activeTask ? 'Drop on a team member' : 'Team assignment'}</h2>
              {activeTask && <p>Drop the task back in its category to reorder it.</p>}
              {project.members.map(member => {
                const assigned = tasks.filter(task => task.assignedTo === member._id);
                const completed = assigned.filter(task => task.status === 'completed').length;
                const current = assignment ? { ...member, stats: { completed, total: assigned.length,
                  progress: assigned.length ? Math.round(10000 * completed / assigned.length) / 100 : 0 } } : member;
                return <MemberCard key={member._id} member={current} tasks={assigned} assigning={Boolean(activeTask)} canAdmin={canAdmin} onProfile={() => setProfileId(member._id)}/>;
              })}
            </aside>
          </div>
          {createPortal(<DragOverlay zIndex={30} dropAnimation={null}>
            {activeTask && <div className="project-drag-preview">{activeTask.title}</div>}
          </DragOverlay>, document.body)}
        </DndContext>}
      {profile && <MemberProfile member={profile} tasks={tasks.filter(task => task.assignedTo === profile._id)}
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
