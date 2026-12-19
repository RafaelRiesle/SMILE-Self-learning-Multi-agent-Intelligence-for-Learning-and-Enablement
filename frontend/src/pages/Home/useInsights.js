import { useSyncExternalStore } from 'react';
import { getInsights } from '@/services/smileApi';

const POLL_MS = 5_000;
const MAX_POLLS = 24; // poll for at most 2 minutes while the backend is refreshing

/**
 * One shared store for all Home modules that need insights: the first subscriber starts the request
 * (and polling), later subscribers reuse it, so the page fetches /api/insights only once.
 * When the last subscriber leaves, the store resets so the next visit loads fresh data.
 */
let insights = null;
let generation = 0; // bumped on reset so responses of an earlier visit are ignored
let running = false;
let polls = 0;
let pollTimer;
let resetTimer;
const listeners = new Set();

async function load(gen) {
  try {
    const data = await getInsights();
    if (gen !== generation) return;
    insights = data;
    listeners.forEach((listener) => listener());
    if (data.status === 'refreshing' && polls < MAX_POLLS) {
      polls += 1;
      pollTimer = setTimeout(() => load(gen), POLL_MS);
    }
  } catch {
    /* without live data the modules keep showing their sample data */
  }
}

function reset() {
  if (listeners.size > 0) return;
  generation += 1;
  running = false;
  polls = 0;
  insights = null;
  clearTimeout(pollTimer);
}

function subscribe(listener) {
  listeners.add(listener);
  clearTimeout(resetTimer);
  if (!running) {
    running = true;
    load(generation);
  }
  return () => {
    listeners.delete(listener);
    // Deferred so StrictMode's unmount/remount in dev (and modules mounting in one render) keep the request.
    if (listeners.size === 0) resetTimer = setTimeout(reset, 0);
  };
}

const getSnapshot = () => insights;

/**
 * Live overview from Artificial Analysis for the weekly update card on Home.
 * Returns null while nothing is there; the card then shows its sample data.
 */
export default function useInsights() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
