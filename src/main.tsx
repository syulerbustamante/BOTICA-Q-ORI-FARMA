import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import CloudApp from './CloudApp';
import { cloudEnabled } from './utils/cloud';
import './index.css';

createRoot(document.getElementById('root')!).render(cloudEnabled ? <CloudApp /> : <App />);
