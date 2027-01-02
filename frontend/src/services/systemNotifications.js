export const canNotify = () => window.isSecureContext && 'Notification' in window && 'serviceWorker' in navigator;
let registration;

export function notificationWorker() {
  registration ??= navigator.serviceWorker.register('/project-notifications-sw.js')
    .then(() => navigator.serviceWorker.ready)
    .catch(error => { registration = undefined; throw error; });
  return registration;
}

export function readNotificationPreference(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

export async function showProjectNotifications(key, entries) {
  if (!canNotify() || Notification.permission !== 'granted' || !readNotificationPreference(key)) return;
  async function deliver() {
    const preference = readNotificationPreference(key);
    if (!preference) return;
    const seen = new Set(preference.seen);
    const pending = entries.filter(entry => !entry.readAt && !seen.has(entry._id) &&
      Date.parse(entry.createdAt) >= preference.since);
    if (!pending.length) return;
    const worker = await notificationWorker();
    for (const entry of pending.reverse()) {
      if (!readNotificationPreference(key)) return;
      await worker.showNotification(entry.kind === 'approved' ? 'Project task approved' : 'New project assignment', {
        body: entry.title + ' · ' + entry.projectName,
        icon: '/icons/tasknote-192.png',
        tag: 'tasknote-project-' + entry._id,
        data: { path: '/projects/' + entry.projectId }
      });
      seen.add(entry._id);
      localStorage.setItem(key, JSON.stringify({ since: preference.since, seen: [...seen].slice(-100) }));
    }
  }

  return navigator.locks ? navigator.locks.request(key, deliver) : deliver();
}
