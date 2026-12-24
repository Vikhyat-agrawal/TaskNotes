import { dateInput } from './constants';
export const icons = {
  folder: '📁', book: '📚', briefcase: '💼', heart: '💗', target: '🎯', code: '💻',
  star: '⭐', sprout: '🌱', coffee: '☕', sparkles: '✨', palette: '🎨', home: '🏡'
};
export const colors = ['#FFB7C5', '#B8E0F7', '#C8F7C5', '#FFE69A', '#D9C8FF', '#FFD3AB'];
const priorityRanks = { high: 0, medium: 1, low: 2 };

export function orderTasks(tasks, taskOrder = []) {
  const ranks = new Map(taskOrder.map((id, index) => [id, index]));
  return [...tasks].sort((a, b) =>
    (priorityRanks[a.priority] ?? 1) - (priorityRanks[b.priority] ?? 1) || (ranks.get(a._id) ?? Infinity) - (ranks.get(b._id) ?? Infinity) || a.position - b.position || a._id.localeCompare(b._id));
}
export const isOverdue = (task, today) => task.status !== 'completed' && task.dueDate && dateInput(task.dueDate) < today;

export function filterTasks(tasks, { filter, query, categoryMatches, today }) {
  return tasks.filter(task => {
    if (filter === 'pending' && task.status === 'completed') return false;
    if (filter === 'completed' && task.status !== 'completed') return false;
    if (filter === 'overdue' && !isOverdue(task, today)) return false;
    return categoryMatches || [task.title, task.description, ...(task.tags || [])].some(text => text?.toLowerCase().includes(query));
  });

}
