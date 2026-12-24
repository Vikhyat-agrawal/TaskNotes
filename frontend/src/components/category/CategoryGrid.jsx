import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { GripVertical } from 'lucide-react';

function SortableCategory({ category, enabled, saving, children }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: category._id, disabled: !enabled || saving
  });
  const style = {
    transform: transform ? 'translate3d(' + transform.x + 'px,' + transform.y + 'px,0)' : undefined,
    transition
  };
  const handle = enabled && <button ref={setActivatorNodeRef} type="button" className="icon-btn category-drag-handle"
    {...attributes} {...listeners} disabled={saving} aria-label={'Reorder category ' + category.name}><GripVertical size={18}/></button>;
  return <div ref={setNodeRef} className={'category-grid-item' + (isDragging ? ' dragging' : '')} style={style}>
    {children(handle)}
  </div>;
}

export default function CategoryGrid({ cards, enabled, saving, onReorder, renderCard }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const ids = cards.map(({ category }) => category._id);
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
    if (!enabled || saving || !over || active.id === over.id) return;
    const from = ids.indexOf(active.id);
    const to = ids.indexOf(over.id);
    if (from >= 0 && to >= 0) onReorder(arrayMove(ids, from, to));
  }}>
    <SortableContext items={ids} strategy={rectSortingStrategy}>
      <div className="category-stack">{cards.map(card => <SortableCategory key={card.category._id} category={card.category} enabled={enabled} saving={saving}>
        {handle => renderCard(card, handle)}
      </SortableCategory>)}</div>
    </SortableContext>
  </DndContext>;
}
