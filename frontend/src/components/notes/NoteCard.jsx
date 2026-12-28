import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { formatTime } from '../../utils/constants';
import { message, write } from '../../services/api';
import { Button, ConfirmDialog } from '../common/ui';

export default function NoteCard({ note, color, onDeleted, readOnly = false, notePath }) {
  const [draft, setDraft] = useState({ title: note.title ?? '', content: note.content ?? '' });
  const [updated, setUpdated] = useState(note.updatedAt);
  const [state, setState] = useState('Saved');
  const [confirm, setConfirm] = useState(false);
  const latest = useRef(draft);
  const persisted = useRef(draft);
  const queue = useRef(Promise.resolve());
  const timer = useRef();
  const deleting = useRef(false);
  const path = notePath ?? '/notes/' + note._id;

  function flush() {
    clearTimeout(timer.current);
    queue.current = queue.current.then(async () => {
      const value = latest.current;
      if (deleting.current || value === persisted.current) return;
      const fields = Object.fromEntries(Object.entries(value).filter(([key, text]) => text !== persisted.current[key]));
      setState('Saving…');
      try {
        const saved = Object.keys(fields).length ? await write('patch', path, fields) : null;
        persisted.current = value;
        if (saved) setUpdated(saved.updatedAt);
        setState(latest.current === value ? 'Saved' : 'Unsaved changes');
      } catch (error) {
        setState(message(error));
      }
    });
    return queue.current;
  }

  useEffect(() => {
    const guard = event => { if (latest.current !== persisted.current && !deleting.current) event.preventDefault(); };
    window.addEventListener('beforeunload', guard);
    return () => { window.removeEventListener('beforeunload', guard); flush(); };
  }, [path]);

  function change(field, event) {
    const value = { ...latest.current, [field]: event.target.value };
    latest.current = value;
    setDraft(value);
    setState('Unsaved changes');
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  }

  return <article className="note-card" data-note-color={color}>
    <div className="row-between">
      <input className="note-title" aria-label="Note title" placeholder="Add title" maxLength={120} readOnly={readOnly} value={draft.title} onChange={event => change('title', event)} onBlur={flush}/>
      {!readOnly && <button className="icon-btn" aria-label="Delete note" onClick={() => setConfirm(true)}><Trash2 size={17}/></button>}
    </div>
    <textarea className="note-content" aria-label="Note content" placeholder="Write a note…" rows={2} maxLength={50000} readOnly={readOnly} value={draft.content} onChange={event => change('content', event)} onBlur={flush}/>
    <footer className="row-between">
      <div className="note-dates">
        <time className="muted" dateTime={note.createdAt}>{formatTime(note.createdAt)}</time>
        {updated !== note.createdAt && <time className="muted" dateTime={updated}>Edited {formatTime(updated)}</time>}
      </div>
      <small role="status">{state !== 'Saved' && state}</small>
      {!['Saved', 'Saving…', 'Unsaved changes'].includes(state) && <Button variant="secondary" onClick={flush}>Retry save</Button>}
    </footer>
    {confirm && <ConfirmDialog title="Delete note?" description="This permanently deletes the note." onClose={() => setConfirm(false)} onConfirm={async () => {
      deleting.current = true;
      clearTimeout(timer.current);
      await queue.current;
      try { await write('delete', path); onDeleted(note._id); }
      catch (error) { deleting.current = false; throw error; }
    }}/>}
  </article>;
}
