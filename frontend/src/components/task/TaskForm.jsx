import { useForm } from 'react-hook-form';
import { message } from '../../services/api';
import { dateInput, dateStart, priorityLabels } from '../../utils/constants';
import { Button, Field } from '../common/ui';

export default function TaskForm({ task, onClose, onSave }) {
  const { register, setError, handleSubmit, formState } = useForm({ defaultValues: {
    title: task?.title || '',
    ...(task ? { description: task.description || '', dueDate: dateInput(task.dueDate) } : {}),
    priority: task?.priority || 'medium'
  } });
  return <form className="inline-form" onSubmit={handleSubmit(async fields => {
    try {
      const { dueDate, ...otherFields } = fields;
      await onSave(task ? {
        ...otherFields, dueDate: dueDate ? (dueDate === dateInput(task.dueDate) ? task.dueDate : dateStart(dueDate)) : null
      } : otherFields);
      onClose();
    } catch (error) { setError('root', { message: message(error) }); }
  })}>
    <Field label="Task title" error={formState.errors.title?.message}><input autoFocus maxLength={120} placeholder="What do you want to do?" {...register('title', { validate: title => Boolean(title.trim()) || 'Enter a title.' })}/></Field>
    {task && <Field label="Description (optional)"><textarea rows={2} maxLength={10000} {...register('description')}/></Field>}
    <div className={task ? 'form-grid' : 'field'}>
      {task && <Field label="Due date (optional)"><input type="date" {...register('dueDate')}/></Field>}
      <Field label="Priority"><select {...register('priority')}>{Object.entries(priorityLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></Field>
    </div>
    {formState.errors.root && <p className="notice" role="alert">{formState.errors.root.message}</p>}
    <div className="actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={formState.isSubmitting}>Save task</Button></div>
  </form>;
}
