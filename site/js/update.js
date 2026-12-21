// Offline copy and updates. Skipped in development and in the preview.
import { canReload } from './app.js';

if (window.SPLIT_BUILD && 'serviceWorker' in navigator) {
  const hadOne = !!navigator.serviceWorker.controller;
  let waiting = false;
  const maybeReload = () => { if (waiting && canReload()) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadOne) return; // first install, already on the newest version
    waiting = true;
    maybeReload();
  });
  const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    maybeReload();
    reg.update().catch(() => { /* offline */ });
  });
}
