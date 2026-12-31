import { lazy, Suspense, useState } from 'react';
import { CalendarDays, Check, ChevronDown, GripVertical, NotebookPen, Pencil, RotateCcw, Trash2, UserMinus } from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import toast from 'react-hot-toast';
import { dateInput, formatDate, priorityLabels, statusLabels } from '../../utils/constants';
import { isOverdue } from '../../utils/notebook';
import { message } from '../../services/api';
import { ConfirmDialog } from '../common/ui';
import TaskForm from './TaskForm';
const loadTaskNotes = () => import('./TaskNotes');
const TaskNotes = lazy(loadTaskNotes);

export default function TaskItem({ task, archived, canDrag, sorting, onChange, onDelete, onRestore, onNoteCountChange, project }) {
  const [view, setView] = useState(null);
  const [notesMounted, setNotesMounted] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const done = task.status === 'completed';
  const submitAssignment = project?.onSubmitAssignment;
  const assigned = Boolean(project && task.assignedTo);
  const awaitingReview = Boolean(project && task.submittedAt);
  const canEdit = !project || project.canEdit;
  const canDelete = !project || project.canAdmin;
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: task._id, disabled: { draggable: !canDrag || sorting, droppable: !canDrag }
  });
  const style = transform ? { transform: 'translate3d(' + transform.x + 'px,' + transform.y + 'px,0)', transition } : { transition };
  async function changeCompletion(completed) {
    setSaving(true);
    try {
      if (submitAssignment) {
        await submitAssignment(task._id);
        toast.success('Task sent for approval');
      } else if (completed) await onChange({ status: 'completed' });
      else await onRestore();
    } catch (error) { toast.error(message(error)); }
    finally { setSaving(false); }
  }
  async function review(approved) {
    setSaving(true);
    try {
      await project.onReview(task._id, approved);
      toast.success(approved ? 'Task approved' : 'Task returned to the assignee');
    } catch (error) { toast.error(message(error)); }
    finally { setSaving(false); }
  }
  return <li ref={setNodeRef} style={style} className={'task-item' + (done ? ' task-done' : '') + (isDragging ? ' dragging' : '')}>
    <div className={'task-row' + (assigned ? ' project-assigned-row' : '')}>
      {canDrag && <button ref={setActivatorNodeRef} className="icon-btn drag-handle" disabled={sorting} {...attributes} {...listeners} aria-label={(project ? 'Move or assign ' : 'Reorder ') + task.title}><GripVertical size={18}/></button>}
      {(!assigned || submitAssignment) && <label className="task-check">
        <input type="checkbox" aria-label={(submitAssignment ? 'Submit for approval: ' : 'Complete ') + task.title}
          checked={done || Boolean(submitAssignment && awaitingReview)}
          disabled={archived || saving || task.statusSaving || (submitAssignment ? done || awaitingReview : !canEdit)}
          onChange={event => changeCompletion(event.target.checked)}/><span aria-hidden="true"><Check size={16} strokeWidth={3}/></span>
      </label>}
      <button className="task-name" type="button" aria-expanded={view !== null} aria-controls={'task-' + task._id} onClick={() => setView(current => current === 'actions' ? null : 'actions')}><span title={task.title}>{task.title}</span><ChevronDown size={15}/></button>
      <div className="task-labels">
        {project && !submitAssignment && (project.memberNames[task.assignedTo] ? <span className="project-assignment-chip"><button type="button" className="text-button project-assignee"
          aria-label={'View ' + project.memberNames[task.assignedTo] + '’s project profile'}
          onClick={() => project.onMemberProfile(task.assignedTo)}>{project.memberNames[task.assignedTo]}</button>
          {project.canAdmin && <button type="button" className="icon-btn project-unassign" title="Unassign task"
            aria-label={'Unassign ' + task.title} disabled={project.assigning} onClick={() => project.onUnassign(task._id)}>
            <UserMinus size={16} aria-hidden="true"/>
          </button>}</span>
          : <span className="project-assignee">Unassigned</span>)}
        {awaitingReview && <>
          <span className="project-task-status status-review">Awaiting approval</span>
          {project.canAdmin && <>
            <button type="button" className="text-button project-review-action" disabled={saving || project.assigning} onClick={() => review(true)}>Approve</button>
            <button type="button" className="text-button" disabled={saving || project.assigning} onClick={() => review(false)}>Return</button>
          </>}
        </>}
        {task.noteCount > 0 && <button className="note-indicator" type="button" aria-expanded={view === 'notes'} aria-label={task.noteCount + (task.noteCount === 1 ? ' note for ' : ' notes for ') + task.title} onClick={() => {
          setNotesMounted(true);
          setView(current => current === 'notes' ? null : 'notes');
        }}><NotebookPen size={16}/><span aria-hidden="true">{task.noteCount}</span></button>}
        {task.dueDate && <time dateTime={task.dueDate} className={isOverdue(task, dateInput(new Date())) ? 'overdue' : ''}><CalendarDays size={14}/>{formatDate(task.dueDate)}</time>}
        <span className={'priority ' + task.priority}>{priorityLabels[task.priority]}</span>
        {done && canEdit && (!project || !archived || canDelete) && <button className="text-button restore-task" type="button" disabled={saving || task.statusSaving} onClick={() => changeCompletion(false)} aria-label={'Restore task ' + task.title}><RotateCcw size={15}/> Restore task</button>}
      </div>
    </div>
    <div id={'task-' + task._id} className="task-details" hidden={view === null}>
      {task.description && <p className="task-description">{task.description}</p>}
      {task.tags?.length > 0 && <p className="muted">{task.tags.join(' · ')}</p>}
      {task.attachments?.length > 0 && <ul>{task.attachments.map(item => <li key={item._id}><a href={item.url} target="_blank" rel="noreferrer">{item.name}</a></li>)}</ul>}
      {view === 'actions' && <div className="task-actions">
        <button className="text-button" type="button" onClick={() => { setNotesMounted(true); setView('notes'); }}><NotebookPen size={15}/> Notes</button>
        {!archived && canEdit && <button className="text-button" type="button" onClick={() => setView('edit')}><Pencil size={15}/> Edit task</button>}
        {!archived && canDelete && <button className="text-button" type="button" onClick={() => setConfirm(true)}><Trash2 size={15}/> Delete task</button>}
      </div>}
      {view === 'actions' && project?.canEdit && !archived && !awaitingReview && <label className="field project-assign-select">Status
        <select value={task.status} disabled={saving} onChange={async event => {
          setSaving(true);
          try { await onChange({ status: event.target.value }); }
          catch (error) { toast.error(message(error)); }
          finally { setSaving(false); }
        }}>
          {Object.entries(statusLabels).filter(([value]) => !assigned || value !== 'completed' || done).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </label>}
      {view === 'actions' && project?.canAdmin && <label className="field project-assign-select">Assigned member
        <select value={task.assignedTo ?? ''} disabled={saving || project.assigning} onChange={async event => {
          setSaving(true);
          try { await project.onAssign(task._id, event.target.value || null); }
          catch (error) { toast.error(message(error)); }
          finally { setSaving(false); }
        }}>
          <option value="">Unassigned</option>
          {project.members.map(member => <option key={member._id} value={member._id}>{member.name}</option>)}
        </select>
      </label>}
      {view === 'edit' && canEdit && <TaskForm task={task} onSave={onChange} onClose={() => setView('actions')}/>}
      {notesMounted && <div hidden={view !== 'notes'}><Suspense fallback={<p className="muted" role="status">Opening notes…</p>}><TaskNotes taskId={task._id} projectPath={project?.path} readOnly={!canEdit} onCountChange={onNoteCountChange} onHide={() => setView('actions')}/></Suspense></div>}
    </div>
    {confirm && <ConfirmDialog title="Delete task?" description="This permanently deletes the task and its notes." onClose={() => setConfirm(false)} onConfirm={onDelete}/>}
  </li>;
}
