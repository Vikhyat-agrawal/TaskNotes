import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useDroppable, useDndMonitor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { GripVertical } from 'lucide-react';
import { createPortal } from 'react-dom';
import { icons } from '../../utils/notebook';

const stackId = 'category-stack';

function readColumns(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

function categoryColumn(layout, id, index, count) {
  const saved = layout[count]?.[id];
  return Number.isInteger(saved) && saved >= 0 && saved < count ? saved : index % count;
}

function CategoryStack({ stackRef, enabled, children }) {
  const { setNodeRef } = useDroppable({ id: stackId, disabled: !enabled });
  const [marker, setMarker] = useState(null);
  const attachStack = useCallback(node => { stackRef.current = node; setNodeRef(node); }, [stackRef, setNodeRef]);
  function updateMarker({ collisions }) {
    const next = collisions?.[0]?.data?.marker ?? null;
    setMarker(previous => previous && next && previous.left === next.left &&
      previous.top === next.top && previous.width === next.width ? previous : next);
  }
  useDndMonitor({
    onDragMove: updateMarker,
    onDragOver: updateMarker,
    onDragEnd: () => setMarker(null),
    onDragCancel: () => setMarker(null)
  });
  return <div ref={attachStack} className="category-stack">
    {children}
    {marker && <div className="category-insertion-marker" aria-hidden="true"
      style={{ '--drop-x': marker.left + 'px', '--drop-y': marker.top + 'px', width: marker.width }}>
      <span>Drop here</span>
    </div>}
  </div>;
}

function keyboardCategoryCoordinates(event, args) {
  const droppableRects = new Map(args.context.droppableRects);
  droppableRects.delete(stackId);
  return sortableKeyboardCoordinates(event, { ...args, context: { ...args.context, droppableRects } });
}

function keepCardsInPlace() {
  return null;
}

function SortableCategory({ category, enabled, saving, children }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging, isOver } = useSortable({
    id: category._id, disabled: !enabled || saving
  });
  const style = {
    transform: transform ? 'translate3d(' + transform.x + 'px,' + transform.y + 'px,0)' : undefined,
    transition
  };
  const handle = enabled && <button ref={setActivatorNodeRef} type="button" className="icon-btn category-drag-handle"
    {...attributes} {...listeners} disabled={saving} aria-label={'Reorder category ' + category.name}><GripVertical size={18}/></button>;
  return <div ref={setNodeRef} className={'category-grid-item' + (isDragging ? ' dragging' : isOver ? ' drop-target' : '')} style={style}>
    {children(handle)}
  </div>;
}

export default function CategoryGrid({ cards, enabled, saving, onReorder, renderCard, accountId }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardCategoryCoordinates })
  );
  const storageKey = 'tasknote-category-columns:' + accountId;
  const [draggingId, setDraggingId] = useState(null);
  const [layout, setLayout] = useState(() => readColumns(storageKey));
  const stackRef = useRef(null);
  const geometry = useRef({ columns: 1, gap: 0 });

  useLayoutEffect(() => {
    const stack = stackRef.current;
    const items = Array.from(stack.children).filter(item => item.classList.contains('category-grid-item'));

    function placeCards() {
      const style = getComputedStyle(stack);
      const columnGap = parseFloat(style.columnGap);
      const minWidth = parseFloat(style.gridAutoColumns);
      const width = stack.getBoundingClientRect().width;
      const columns = Math.max(1, Math.floor((width + columnGap) / (minWidth + columnGap)));
      geometry.current = { columns, gap: columnGap };
      const gap = parseFloat(style.rowGap);
      const heights = items.map(item => item.getBoundingClientRect().height);
      const offsets = Array(columns).fill(0);

      items.forEach((item, index) => {
        const column = categoryColumn(layout, cards[index].category._id, index, columns);
        item.style.gridColumnStart = column + 1;
        item.style.marginBlockStart = offsets[column] + 'px';
        offsets[column] += heights[index] + gap;
      });
    }

    placeCards();
    const observer = new ResizeObserver(placeCards);
    observer.observe(stack);
    items.forEach(item => observer.observe(item, { box: 'border-box' }));
    return () => observer.disconnect();
  }, [cards, layout]);

  const ids = cards.map(({ category }) => category._id);
  const draggedCard = cards.find(card => card.category._id === draggingId);

  function collisionDetection(args) {
    const { pointerCoordinates: pointer, droppableRects, droppableContainers, active } = args;
    if (!pointer) {
      return closestCenter({ ...args, droppableContainers: droppableContainers.filter(item => item.id !== stackId) });
    }

    const bounds = droppableRects.get(stackId);
    if (!bounds || pointer.x < bounds.left || pointer.x > bounds.right ||
      pointer.y < bounds.top || pointer.y > bounds.bottom) return [];

    const { columns, gap } = geometry.current;
    const stride = (bounds.width + gap) / columns;
    const column = Math.min(columns - 1, Math.floor((pointer.x - bounds.left + gap / 2) / stride));
    let before;
    let bottom = bounds.top;
    let insertionY = bounds.top;
    for (const [index, id] of ids.entries()) {
      if (id === active.id || categoryColumn(layout, id, index, columns) !== column) continue;
      const rect = droppableRects.get(id);
      if (!rect) continue;
      if (pointer.y < rect.top + rect.height / 2) {
        before = id;
        insertionY = rect.top - (rect.top - bottom) / 2;
        break;
      }
      bottom = rect.bottom;
      insertionY = bottom + gap / 2;
    }

    const marker = { left: column * stride, top: insertionY - bounds.top, width: stride - gap };
    return [{ id: before ?? stackId, data: { placement: { column, before }, marker } }];
  }

  async function moveCategory({ active, over, collisions }) {
    setDraggingId(null);
    if (!enabled || saving || !over || active.id === over.id) return;
    const from = ids.indexOf(active.id);
    const to = ids.indexOf(over.id);
    if (from < 0) return;
    const { columns } = geometry.current;
    const placement = collisions?.[0]?.data?.placement;
    if (!placement && to < 0) return;
    const sourceColumn = categoryColumn(layout, active.id, from, columns);
    const column = placement?.column ?? categoryColumn(layout, over.id, to, columns);
    const groups = Array.from({ length: columns }, () => []);
    ids.forEach((id, index) => {
      if (id !== active.id) groups[categoryColumn(layout, id, index, columns)].push(id);
    });

    const target = groups[column];
    const anchor = placement ? placement.before : over.id;
    const insertAt = target.indexOf(anchor);
    const afterAnchor = !placement && sourceColumn === column && from < to;
    target.splice(insertAt < 0 ? target.length : insertAt + Number(afterAnchor), 0, active.id);

    const assignments = { ...layout[columns] };
    groups.forEach((group, index) => {
      group.forEach(id => { assignments[id] = index; });
    });
    const order = [];
    const rowCount = Math.max(...groups.map(group => group.length));
    for (let row = 0; row < rowCount; row++) {
      for (const group of groups) if (row < group.length) order.push(group[row]);
    }

    const nextLayout = { ...layout, [columns]: assignments };
    setLayout(nextLayout);
    if (order.some((id, index) => id !== ids[index]) && !await onReorder(order)) {
      setLayout(layout);
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextLayout));
    } catch {
      // The layout is still available for this visit.
    }
  }

  return <DndContext sensors={sensors} collisionDetection={collisionDetection}
    onDragStart={({ active }) => setDraggingId(active.id)} onDragCancel={() => setDraggingId(null)} onDragEnd={moveCategory}>
    <SortableContext items={ids} strategy={keepCardsInPlace}>
      <CategoryStack stackRef={stackRef} enabled={enabled && !saving}>
        {cards.map(card => <SortableCategory key={card.category._id} category={card.category} enabled={enabled} saving={saving}>
          {handle => renderCard(card, handle)}
        </SortableCategory>)}
      </CategoryStack>
    </SortableContext>
    {createPortal(<DragOverlay zIndex={30} dropAnimation={null}>
      {draggedCard && <div className="category-drag-preview" aria-hidden="true"
        style={{ '--category-color': draggedCard.category.color }}>
        <GripVertical size={18}/>
        <span className="emoji-sticker">{icons[draggedCard.category.icon] || icons.folder}</span>
        <div><strong>{draggedCard.category.name}</strong><small>{draggedCard.allTasks.length} {draggedCard.allTasks.length === 1 ? 'task' : 'tasks'}</small></div>
      </div>}
    </DragOverlay>, document.body)}
  </DndContext>;
}
