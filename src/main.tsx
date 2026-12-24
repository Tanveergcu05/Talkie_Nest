import {lazy, StrictMode, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';

// Loaded apart, so the admin panel does not carry the prototype and the other way round.
const Page = window.location.pathname.startsWith('/admin')
  ? lazy(() => import('./admin/AdminApp.tsx'))
  : lazy(() => import('./App.tsx'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}><Page /></Suspense>
  </StrictMode>,
);
