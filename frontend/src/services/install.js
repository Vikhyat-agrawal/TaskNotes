let installPrompt = null;
const listeners = new Set();

function publish(prompt) {
  installPrompt = prompt;
  for (const listener of listeners) listener();
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  publish(event);
});

window.addEventListener('appinstalled', () => publish(null));

export function subscribeToInstallPrompt(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getInstallPrompt() {
  return installPrompt;
}

export async function installApp() {
  const prompt = installPrompt;
  if (!prompt) return;
  publish(null);
  await prompt.prompt();
}
