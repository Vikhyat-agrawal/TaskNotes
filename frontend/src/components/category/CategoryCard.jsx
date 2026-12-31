import { useState } from 'react';
import { Check, ChevronDown, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { message } from '../../services/api';
import { icons } from '../../utils/notebook';
import { Button, ConfirmDialog } from '../common/ui';
import CategoryForm from './CategoryForm';
import TaskForm from '../task/TaskForm';
import TaskList from '../task/TaskList';

const taskPreviewLimit = 3;

export default function CategoryCard({ category, allTasks, visibleTasks, history, canDrag, actions, dragHandle, project, projectTitle }) {
  const canEdit = !project || project.canEdit;
  const canAdmin = !project || project.canAdmin;
  const [expanded, setExpanded] = useState(false);
  const [adding, setAdding] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [moving, setMoving] = useState(false);
  const [sorting, setSorting] = useState(false);
  const [localOrder, setLocalOrder] = useState(null);
  const completed = allTasks.filter(task => task.status === 'completed').length;
  const hasPendingChanges = allTasks.some(task => task.pendingSave || task.statusSaving);
  const remaining = allTasks.length - completed;
  const complete = allTasks.length > 0 && remaining === 0;
  const canToggleTasks = (!project || projectTitle) && visibleTasks.length > taskPreviewLimit;
  const preview = canToggleTasks && !expanded ? visibleTasks.slice(0, taskPreviewLimit) : visibleTasks;
  const shownTasks = localOrder && canDrag && localOrder.length === preview.length
    ? [...preview].sort((a, b) => localOrder.indexOf(a._id) - localOrder.indexOf(b._id)) : preview;
  const showAddTask = canEdit && !history && !category.archived && !adding;
  const taskListId = 'category-tasks-' + category._id;
  const taskForm = adding && canEdit && !history && !category.archived
    ? <TaskForm onClose={() => setAdding(null)} onSave={fields => actions.addTask(category._id, fields)}/>
    : null;
  async function toggleArchive() {
    setMoving(true);
    try { await actions.archive(category._id, !category.archived); }
    catch (error) { toast.error(message(error)); }
    finally { setMoving(false); }
  }
  return <section className="category-sheet" style={{ '--category-color': category.color || '#FFB7C5' }} aria-labelledby={'category-' + category._id}>
    <div className="category-header">
      <div className="category-title">{dragHandle}<span className="emoji-sticker" aria-hidden="true">{icons[category.icon] || icons.folder}</span><div className="category-card-heading"><h2 id={'category-' + category._id} title={projectTitle ?? category.name}>{projectTitle ?? category.name}</h2>
        {projectTitle && <p className="muted">{category.name}</p>}</div></div>
      {category.archived ? canAdmin && <div className="category-actions">
        <Button variant="secondary" disabled={moving} onClick={toggleArchive}><RotateCcw size={16}/> Restore</Button>
        <button className="icon-btn" type="button" aria-label={'Delete ' + category.name} disabled={moving} onClick={() => setConfirm(true)}><Trash2 size={17}/></button>
      </div> : !history && (canEdit || canAdmin) && <div className="category-actions">
        {canEdit && <button className="icon-btn" type="button" title="Add task" aria-label={'Add task to ' + category.name}
          disabled={Boolean(adding)} onClick={() => setAdding('header')}><Plus size={18}/></button>}
        {canAdmin && <button className="icon-btn" aria-label={'Edit ' + category.name} onClick={() => setEditing(true)}><Pencil size={17}/></button>}
        {canAdmin && <button className="icon-btn" aria-label={'Delete ' + category.name} onClick={() => setConfirm(true)}><Trash2 size={17}/></button>}
      </div>}
    </div>
    <div className="category-body">
      {adding === 'header' && taskForm}
      {category.description && <p className="category-description">{category.description}</p>}
      {category.showProgress !== false
        ? <div className="category-progress"><progress value={completed} max={allTasks.length || 1} aria-label={category.name + ' completion'}/><span>{completed}/{allTasks.length} done</span></div>
        : <p className="category-progress" aria-live="polite">{remaining} {remaining === 1 ? 'task' : 'tasks'} left</p>}
      {visibleTasks.length ? <div id={taskListId}><TaskList tasks={shownTasks} project={project} archived={category.archived} canDrag={canDrag && !hasPendingChanges && !category.archived && (Boolean(project) || shownTasks.length > 1)} sorting={sorting}
        onChange={actions.updateTask} onDelete={actions.deleteTask} onNoteCountChange={actions.changeNoteCount}
        onRestore={async id => {
          if (category.archived) await actions.archive(category._id, false);
          await actions.updateTask(id, { status: 'todo' });
        }} onOrder={async (ids, movedTask, neighbor) => {
          if (sorting) return;
          setSorting(true);
          setLocalOrder(ids);
          const reordered = new Set(ids);
          let next = 0;
          const taskOrder = allTasks.map(task => reordered.has(task._id) ? ids[next++] : task._id);
          try {
            await actions.order(category._id, taskOrder);
            if (movedTask.priority !== neighbor.priority) {
              await actions.updateTask(movedTask._id, { priority: neighbor.priority });
            }
          }
          catch (error) { toast.error(message(error)); }
          finally { setLocalOrder(null); setSorting(false); }
        }}/></div>
      : <p className="category-empty">{allTasks.length ? (complete ? 'All tasks are complete.' : 'No tasks match this view.') : 'No tasks yet.'}</p>}
      {(canToggleTasks || showAddTask) &&
        <div className={project && !projectTitle ? undefined : 'category-footer-actions'}>
          {canToggleTasks && <button className="text-button category-task-toggle" type="button"
            aria-expanded={expanded} aria-controls={taskListId} disabled={sorting}
            onClick={() => setExpanded(value => !value)}>
            <ChevronDown size={17} aria-hidden="true"/> {expanded ? 'Show fewer tasks' : 'Show all ' + visibleTasks.length + ' tasks'}
          </button>}
          {showAddTask && <button className="text-button add-task" type="button" onClick={() => setAdding('footer')}><Plus size={18}/> Add task</button>}
        </div>}
      {adding === 'footer' && taskForm}
      {canAdmin && !history && complete && !category.archived && <div className="celebration" role="status">
        <p>🎉 Yay! You finished everything!</p><Button variant="secondary" disabled={moving || sorting || hasPendingChanges} onClick={toggleArchive}><Check size={20}/> Put away category</Button>
      </div>}
    </div>
    {editing && <CategoryForm category={category} onClose={() => setEditing(false)} onSave={fields => actions.saveCategory(category._id, fields)}/>}
    {confirm && <ConfirmDialog title={'Delete ' + category.name + '?'} description={remaining > 0 ? 'Finish or remove the pending tasks before deleting this category.' : complete ? 'This permanently deletes the category, its completed tasks, and their notes.' : 'This removes the empty category from your notebook.'} onClose={() => setConfirm(false)} onConfirm={() => actions.deleteCategory(category._id)}/>}
  </section>;
}
