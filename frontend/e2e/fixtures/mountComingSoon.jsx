// Loaded in the browser by e2e/coming-soon.spec.js through the Vite dev server; no page uses ComingSoon yet.
import { createRoot } from 'react-dom/client';
import ComingSoon from '@/components/ui/ComingSoon';

/** Render a ComingSoon around a button into a fresh container on the current page. */
export function mountComingSoon(feature) {
  const container = document.createElement('div');
  document.body.append(container);
  createRoot(container).render(
    <ComingSoon feature={feature}>
      <button type="button">Gespräch archivieren</button>
    </ComingSoon>,
  );
}
