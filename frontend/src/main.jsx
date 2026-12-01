import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/jetbrains-mono/500.css';
import '@/styles/global.css';

import App from './App';
import { SmileProvider } from '@/context/SmileContext';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <SmileProvider>
        <App />
      </SmileProvider>
    </BrowserRouter>
  </StrictMode>,
);
