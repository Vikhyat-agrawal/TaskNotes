import { useSyncExternalStore } from 'react';
import toast from 'react-hot-toast';
import { getInstallPrompt, installApp, subscribeToInstallPrompt } from '../../services/install';
import { Button } from './ui';

export default function InstallButton() {
  const prompt = useSyncExternalStore(subscribeToInstallPrompt, getInstallPrompt);
  if (!prompt) return null;

  async function onInstall() {
    try {
      await installApp();
    } catch {
      toast.error('Open the Chrome menu to try installing TaskNote.');
    }
  }

  return <Button variant="secondary" onClick={onInstall}>Install TaskNote</Button>;
}
