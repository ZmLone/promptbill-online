import React from 'react';
import { createRoot } from 'react-dom/client';
import { AppShellPrototype } from './AppShellPrototype';
import type { AppShellSnapshot } from './types';

const rootEl = document.getElementById('app-shell-root');
const snapshot = window.__PB_APP_SHELL_SNAPSHOT__ as AppShellSnapshot | undefined;

if (rootEl && snapshot) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <AppShellPrototype snapshot={snapshot} />
    </React.StrictMode>,
  );
}
