import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import AppRouter from './router';

export default function App() {
  return <ThemeProvider><AuthProvider><BrowserRouter><AppRouter/><Toaster position="bottom-right" toastOptions={{ style: { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--line)' } }}/></BrowserRouter></AuthProvider></ThemeProvider>;
}
