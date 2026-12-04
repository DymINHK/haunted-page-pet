import React from 'react';
import { createRoot } from 'react-dom/client';
import { NocturneGalleryApp } from './demo/NocturneGalleryApp';

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <NocturneGalleryApp />
    </React.StrictMode>,
  );
}
