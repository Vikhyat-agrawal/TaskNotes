import { useState } from 'react';
import { ChevronUp, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { useResource } from '../../hooks/useResource';
import { message, write } from '../../services/api';
import { Result } from '../common/ui';
import NoteCard from '../notes/NoteCard';

export default function TaskNotes({ taskId, onCountChange, onHide, projectPath, readOnly = false }) {
  const path = (projectPath ?? '') + '/tasks/' + taskId + '/notes';
  const resource = useResource(path);
  const [added, setAdded] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [saving, setSaving] = useState(false);
  return <div className="task-notes">
    <div className="row-between"><h3>Notes</h3><div className="note-actions"><button type="button" className="text-button" onClick={onHide}><ChevronUp size={16}/> Hide</button>{!readOnly && <button type="button" className="icon-btn add-note" title="Add note" aria-label="Add note" disabled={saving || !resource.data} onClick={async () => {
      setSaving(true);
      try {
        const note = await write('post', path, {});
        setAdded(previous => [note, ...previous]);
        onCountChange(1);
      } catch (error) { toast.error(message(error)); }
      finally { setSaving(false); }
    }}><Plus size={20}/></button>}</div></div>
    <Result resource={{ ...resource, data: resource.data && { items: resource.data } }}>{({ items }) => {
      const notes = [...added, ...items.filter(note => !added.some(item => item._id === note._id))].filter(note => !removed.includes(note._id));
      return notes.length ? <div className="note-list">
        {notes.map((note, index) => <NoteCard key={note._id} note={note} readOnly={readOnly} notePath={projectPath ? path + '/' + note._id : undefined} color={(notes.length - 1 - index) % 5} onDeleted={id => {
          setRemoved(previous => [...previous, id]);
          onCountChange(-1);
        }}/>)} 
      </div> : <p className="muted">No notes yet.</p>;
    }}</Result>
  </div>;
}
