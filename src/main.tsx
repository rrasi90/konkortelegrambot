import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import AppErrorBoundary from './components/AppErrorBoundary.tsx';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('root container not found');

createRoot(container, {
  // React 19: لاگ خطاها بدون سرکوب. مرز خطای App صفحهٔ fallback را نشان می‌دهد.
  onUncaughtError: (error, errorInfo) => {
    console.error('onUncaughtError:', error, errorInfo.componentStack);
  },
  onCaughtError: (error, errorInfo) => {
    console.error('onCaughtError:', error, errorInfo.componentStack);
  },
  onRecoverableError: (error, errorInfo) => {
    console.error('onRecoverableError:', error, errorInfo.componentStack);
  },
}).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
