import React from 'react';
import { createRoot } from 'react-dom/client';
import { ShowcaseApp } from './ShowcaseApp';

const rootEl = document.getElementById('showcase-root');
if (!rootEl) throw new Error('Missing #showcase-root');
createRoot(rootEl).render(
  <React.StrictMode>
    <ShowcaseApp />
  </React.StrictMode>,
);
