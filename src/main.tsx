import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import CloudApp from './CloudApp';
import { cloudEnabled } from './utils/cloud';
import './index.css';

createRoot(document.getElementById('root')!).render(cloudEnabled ? <CloudApp /> : <App />);

if (import.meta.env.PROD && location.hostname !== 'appassets.androidplatform.net' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
    .catch((error) => console.warn('No se pudo iniciar la aplicación instalable.', error));
}
