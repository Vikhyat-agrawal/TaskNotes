import { useState } from 'react';
import { CalendarDays, Check, ChevronDown, GripVertical, NotebookPen, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import toast from 'react-hot-toast';
import { dateInput, formatDate, priorityLabels } from '../../utils/constants';
import { isOverdue } from '../../utils/notebook';
import { message } from '../../services/api';
import { ConfirmDialog } from '../common/ui';
import TaskForm from './TaskForm';
import TaskNotes from './TaskNotes';

export default function TaskItem({ task, archived, canDrag, sorting, onChange, onDelete, onRestore, onNoteCountChange }) {
  const [view, setView] = useState(null);
  const [notesMounted, setNotesMounted] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const done = task.status === 'completed';
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: task._id, disabled: { draggable: !canDrag || sorting, droppable: !canDrag }
  });
  const style = transform ? { transform: 'translate3d(' + transform.x + 'px,' + transform.y + 'px,0)', transition } : { transition };
  async function changeCompletion(completed) {
    setSaving(true);
    try {
      if (completed) await onChange({ status: 'completed' });
      else await onRestore();
    } catch (error) { toast.error(message(error)); }
    finally { setSaving(false); }
  }
  return <li ref={setNodeRef} style={style} className={'task-item' + (done ? ' task-done' : '') + (isDragging ? ' dragging' : '')}>
    <div className="task-row">
      {canDrag && <button ref={setActivatorNodeRef} className="icon-btn drag-handle" disabled={sorting} {...attributes} {...listeners} aria-label={'Reorder ' + task.title}><GripVertical size={18}/></button>}
      <label className="task-check">
        <input type="checkbox" aria-label={'Complete ' + task.title} checked={done} disabled={archived || saving} onChange={event => changeCompletion(event.target.checked)}/><span aria-hidden="true"><Check size={16} strokeWidth={3}/></span>
      </label>
      <button className="task-name" type="button" aria-expanded={view !== null} aria-controls={'task-' + task._id} onClick={() => setView(current => current === 'actions' ? null : 'actions')}><span title={task.title}>{task.title}</span><ChevronDown size={15}/></button>
      <div className="task-labels">
        {task.noteCount > 0 && <button className="note-indicator" type="button" aria-expanded={view === 'notes'} aria-label={task.noteCount + (task.noteCount === 1 ? ' note for ' : ' notes for ') + task.title} onClick={() => {
          setNotesMounted(true);
          setView(current => current === 'notes' ? null : 'notes');
        }}><NotebookPen size={16}/><span aria-hidden="true">{task.noteCount}</span></button>}
        {task.dueDate && <time dateTime={task.dueDate} className={isOverdue(task, dateInput(new Date())) ? 'overdue' : ''}><CalendarDays size={14}/>{formatDate(task.dueDate)}</time>}
        <span className={'priority ' + task.priority}>{priorityLabels[task.priority]}</span>
        {done && <button className="text-button restore-task" type="button" disabled={saving} onClick={() => changeCompletion(false)} aria-label={'Restore task ' + task.title}><RotateCcw size={15}/> Restore task</button>}
      </div>
    </div>
    <div id={'task-' + task._id} className="task-details" hidden={view === null}>
      {task.description && <p className="task-description">{task.description}</p>}
      {task.tags?.length > 0 && <p className="muted">{task.tags.join(' · ')}</p>}
      {task.attachments?.length > 0 && <ul>{task.attachments.map(item => <li key={item._id}><a href={item.url} target="_blank" rel="noreferrer">{item.name}</a></li>)}</ul>}
      {view === 'actions' && <div className="task-actions">
        <button className="text-button" type="button" onClick={() => { setNotesMounted(true); setView('notes'); }}><NotebookPen size={15}/> Notes</button>
        {!archived && <button className="text-button" type="button" onClick={() => setView('edit')}><Pencil size={15}/> Edit task</button>}
        {!archived && <button className="text-button" type="button" onClick={() => setConfirm(true)}><Trash2 size={15}/> Delete task</button>}
      </div>}
      {view === 'edit' && <TaskForm task={task} onSave={onChange} onClose={() => setView('actions')}/>}
      {notesMounted && <div hidden={view !== 'notes'}><TaskNotes taskId={task._id} onCountChange={onNoteCountChange} onHide={() => setView('actions')}/></div>}
    </div>
    {confirm && <ConfirmDialog title="Delete task?" description="This permanently deletes the task and its notes." onClose={() => setConfirm(false)} onConfirm={onDelete}/>}
  </li>;
}
