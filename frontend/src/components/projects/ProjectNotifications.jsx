import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { get, message, write } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { canNotify, notificationWorker, readNotificationPreference, showProjectNotifications } from '../../services/systemNotifications';
import { Empty, Modal } from '../common/ui';

const notificationTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function ProjectNotifications() {
  const { user } = useAuth();
  const preferenceKey = 'tasknote-system-notifications:' + user.id;
  const [enabled, setEnabled] = useState(() => Boolean(readNotificationPreference(preferenceKey)));
  const [systemMessage, setSystemMessage] = useState('');
  const [toggling, setToggling] = useState(false);
  const [entries, setEntries] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const readGeneration = useRef(0);

  useEffect(() => {
    let active = true;
    let fetching = false;
    async function refresh() {
      if (fetching || (document.hidden && !enabled)) return;
      fetching = true;
      const generation = readGeneration.current;
      try {
        const data = await get('/projects/notifications');
        if (active && generation === readGeneration.current) {
          setEntries(data);
          if (enabled) showProjectNotifications(preferenceKey, data).catch(() => setSystemMessage('System alerts could not be delivered.'));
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
  }, [open, enabled, preferenceKey]);

  async function toggleSystemNotifications() {
    setToggling(true);
    setSystemMessage('');
    try {
      if (enabled) {
        localStorage.removeItem(preferenceKey);
        setEnabled(false);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setSystemMessage(permission === 'denied' ? 'Allow notifications in your browser’s site settings.' : 'Notification permission was not granted.');
        return;
      }
      await notificationWorker();
      localStorage.setItem(preferenceKey, JSON.stringify({ since: Date.now(), seen: [] }));
      setEnabled(true);
    } catch {
      setSystemMessage('System alerts could not be enabled in this browser.');
    } finally {
      setToggling(false);
    }
  }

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
      <div className="notification-settings">
        {canNotify() ? <button type="button" className="button secondary" disabled={toggling} onClick={toggleSystemNotifications}>
          {enabled ? 'Turn off system notifications' : 'Enable system notifications'}
        </button> : <p className="muted">System notifications are unavailable in this browser.</p>}
        {systemMessage && <p className="muted" role="status">{systemMessage}</p>}
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {loading ? <p role="status">Loading notifications…</p> : entries.length ? <ul className="notification-list">
        {entries.map(entry => <li key={entry._id} data-unread={!entry.readAt}>
          <Link className="notification-link" to={'/projects/' + entry.projectId} onClick={() => { markRead(entry); setOpen(false); }}>
            <p className="notification-title">{entry.title}</p>
            <p className="notification-context">{entry.kind === 'approved' ? 'Approved in ' : 'Assigned to you in '}<strong>{entry.projectName}</strong></p>
            <p className="notification-time"><time dateTime={entry.createdAt}>{notificationTime.format(new Date(entry.createdAt))}</time></p>
          </Link>
          {!entry.readAt && <button type="button" className="text-button notification-read" onClick={() => markRead(entry)}>Mark as read</button>}
        </li>)}
      </ul> : !error && <Empty text="No project notifications yet."/>}
    </Modal>}
  </>;
}
