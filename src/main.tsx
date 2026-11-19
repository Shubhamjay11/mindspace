import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (sessionStorage.getItem('mindspace_sw_reloaded') === '1') return;
    sessionStorage.setItem('mindspace_sw_reloaded', '1');
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      registration?.update().catch(() => {});
      // Ensure offline fallback page is cached even in dev mode
      fetch('/offline.html', { cache: 'reload' }).catch(() => {});
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
