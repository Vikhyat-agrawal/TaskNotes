import { createRoot } from 'react-dom/client';
import App from './App';
import AppErrorBoundary from './AppErrorBoundary';
import '../styles/index.css';
createRoot(document.getElementById('root')).render(<AppErrorBoundary><App/></AppErrorBoundary>);
