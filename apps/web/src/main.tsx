import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import '@gst/ui/design.css';
import './style.css';
import './workspace.css';
import './billing/invoices.css';
import { applyAppearance } from './appearance.js';
import { defaultAppearance } from '@gst/contracts';

applyAppearance(
  defaultAppearance,
  window.matchMedia('(prefers-color-scheme: dark)').matches,
);

const root = document.getElementById('root');
if (!root) throw new Error('Application root missing');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
