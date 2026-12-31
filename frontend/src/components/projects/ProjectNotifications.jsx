import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { get, message, write } from '../../services/api';
import { Empty, Modal } from '../common/ui';

const notificationTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function ProjectNotifications() {
  const [entries, setEntries] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const readGeneration = useRef(0);

  useEffect(() => {
    let active = true;
    let fetching = false;
    async function refresh() {
      if (fetching || document.hidden) return;
      fetching = true;
      const generation = readGeneration.current;
      try {
        const data = await get('/projects/notifications');
        if (active && generation === readGeneration.current) {
          setEntries(data);
          setError(null);
        }
      } catch (failure) {
        if (active) setError(message(failure));
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }
    refresh();
    const timer = window.setInterval(refresh, 10000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [open]);

  async function markRead(entry) {
    if (entry.readAt) return;
    try {
      const { readAt } = await write('patch', '/projects/' + entry.projectId + '/notifications/' + entry._id + '/read');
      readGeneration.current++;
      setEntries(current => current.map(item => item._id === entry._id ? { ...item, readAt } : item));
    } catch (failure) {
      setError(message(failure));
    }
  }

  const unread = entries.filter(entry => !entry.readAt).length;
  return <>
    <button type="button" className="icon-btn notification-bell" onClick={() => setOpen(true)}
      aria-label={unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'} title="Notifications">
      <Bell size={19} aria-hidden="true"/>
      {unread > 0 && <span aria-hidden="true">{unread}</span>}
    </button>
    {open && <Modal title="Notifications" className="notification-dialog" onClose={() => setOpen(false)}>
      {error && <p className="notice" role="alert">{error}</p>}
      {loading ? <p role="status">Loading notifications…</p> : entries.length ? <ul className="notification-list">
        {entries.map(entry => <li key={entry._id} data-unread={!entry.readAt}>
          <Link className="notification-link" to={'/projects/' + entry.projectId} onClick={() => { markRead(entry); setOpen(false); }}>
            <p className="notification-title">{entry.title}</p>
            <p className="notification-context">Assigned to you in <strong>{entry.projectName}</strong></p>
            <p className="notification-time"><time dateTime={entry.createdAt}>{notificationTime.format(new Date(entry.createdAt))}</time></p>
          </Link>
          {!entry.readAt && <button type="button" className="text-button notification-read" onClick={() => markRead(entry)}>Mark as read</button>}
        </li>)}
      </ul> : !error && <Empty text="No project notifications yet."/>}
    </Modal>}
  </>;
}
