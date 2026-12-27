'use client';

import dynamic from 'next/dynamic';

// Next includes the root 404 reference in successful App Router responses.
// Keep its legacy navigation and the page content together in a deferred chunk.
// Let SSR wait for the module so the exported 404 works without JavaScript.
export const LazyNotFoundView = dynamic(() => import('./NotFoundView'));
