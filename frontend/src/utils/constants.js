import { BookOpen, Briefcase, Code, Folder, Heart, Target } from 'lucide-react';
export const statusLabels = { todo: 'To do', progress: 'In progress', completed: 'Completed' };
export const priorityLabels = { high: 'High', medium: 'Medium', low: 'Low' };
export const categoryIcons = { folder: Folder, book: BookOpen, briefcase: Briefcase, heart: Heart, target: Target, code: Code };
export const formatDate = value => value ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value)) : 'No due date';
export const formatTime = value => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
export function dateInput(value) {
  if (!value) return '';
  const local = new Date(value);
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
  return local.toISOString().slice(0, 10);
}
export const dateStart = value => new Date(value + 'T00:00:00').toISOString();
export function dateEnd(value) {
  const date = new Date(value + 'T00:00:00');
  date.setDate(date.getDate() + 1);
  return date.toISOString();
}
