import { useForm } from 'react-hook-form';
import { Button, Field, Modal } from '../common/ui';
import { colors, icons } from '../../utils/notebook';
import { message } from '../../services/api';

export default function CategoryForm({ category, onSave, onClose }) {
  const { register, handleSubmit, formState, setError } = useForm({
    defaultValues: { name: category?.name || '', color: category?.color || colors[0], icon: category?.icon || 'book', showProgress: category?.showProgress ?? true }
  });
  return <Modal title={category ? 'Edit category' : 'New category'} onClose={onClose}>
    <form onSubmit={handleSubmit(async fields => {
      try { await onSave(fields); onClose(); }
      catch (error) { setError('root', { message: message(error) }); }
    })}>
      <Field label="Category name" error={formState.errors.name?.message}><input autoFocus maxLength={120} placeholder="e.g. College" {...register('name', { validate: name => Boolean(name.trim()) || 'Give your category a name.' })}/></Field>
      <fieldset><legend>Color</legend><div className="choices">
        {[...new Set([...(category?.color ? [category.color] : []), ...colors])].map(color => <label className="color-option" key={color}><input type="radio" value={color} aria-label={color} {...register('color')}/><span style={{ background: color }}/></label>)}
      </div></fieldset>
      <fieldset><legend>Icon</legend><div className="choices">
        {Object.entries(icons).map(([name, emoji]) => <label className="emoji-option" key={name}><input type="radio" value={name} aria-label={name} {...register('icon')}/><span aria-hidden="true">{emoji}</span></label>)}
      </div></fieldset>
      <label className="category-progress-option">
        <input type="checkbox" {...register('showProgress')}/> Show progress bar
      </label>
      {formState.errors.root && <p className="notice" role="alert">{formState.errors.root.message}</p>}
      <div className="actions"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={formState.isSubmitting} type="submit">Save category</Button></div>
    </form>
  </Modal>;
}
