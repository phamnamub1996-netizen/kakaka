import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// iOS ignores user-scalable=no, so pinch zoom has to be cancelled here
document.addEventListener('gesturestart', (event) => event.preventDefault());

createRoot(document.getElementById('root')!).render(<App />);
