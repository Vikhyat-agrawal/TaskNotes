import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import TaskItem from './TaskItem';

export default function TaskList({ tasks, archived, canDrag, sorting, onOrder, onChange, onDelete, onRestore, onNoteCountChange, project }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const ids = tasks.map(task => task._id);
  const content = (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      <ul className="task-list">{tasks.map(task => task.pendingSave ? <li className="task-item task-pending-save" key={task._id}><strong>{task.title}</strong><small role="status">Saving…</small></li> : <TaskItem key={task._id} task={task} project={project} archived={archived} canDrag={canDrag} sorting={sorting} onChange={fields => onChange(task._id, fields)} onDelete={() => onDelete(task._id)} onRestore={() => onRestore(task._id)} onNoteCountChange={delta => onNoteCountChange(task._id, delta)}/>)}</ul>
    </SortableContext>
  );
  if (project) return content;
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
    if (!canDrag || !over || over.id === active.id) return;
    const from = ids.indexOf(active.id);
    const to = ids.indexOf(over.id);
    if (from >= 0 && to >= 0) onOrder(arrayMove(ids, from, to), tasks[from], tasks[to]);
  }}>
    {content}
  </DndContext>;
}
