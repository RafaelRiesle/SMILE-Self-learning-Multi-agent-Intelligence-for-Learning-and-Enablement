import { useEffect, useState } from 'react';
import { getInsights } from '@/services/smileApi';

const POLL_MS = 5_000;
const MAX_POLLS = 24; // höchstens 2 Minuten nachfragen, solange das Backend aktualisiert

/**
 * Live-Überblick aus Artificial Analysis für die Home-Seite.
 * Liefert null, solange nichts da ist – die Abschnitte zeigen dann ihre Beispieldaten.
 */
export default function useInsights() {
  const [insights, setInsights] = useState(null);

  useEffect(() => {
    let cancelled = false;
    let timer;
    let polls = 0;

    const load = async () => {
      try {
        const data = await getInsights();
        if (cancelled) return;
        setInsights(data);
        if (data.status === 'refreshing' && polls < MAX_POLLS) {
          polls += 1;
          timer = setTimeout(load, POLL_MS);
        }
      } catch {
        /* ohne Live-Daten bleiben die Beispieldaten stehen */
      }
    };
    load();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return insights;
}
