import WeekModule from './WeekModule';
import ImpulseSection from './ImpulseSection';
import ModelSection from './ModelSection';
import NewsSection from './NewsSection';

/**
 * @typedef {object} HomeModule
 * @property {string} id - stable ID, used in ACTIVE_HOME_MODULES (and later per user)
 * @property {string} title - display name, e.g. for a later module picker
 * @property {import('react').ComponentType} Component - renders the module; takes no props and loads its own data
 */

/** Every module the Home page can show, by ID. Steps for a new module: frontend/README.md. */
export const HOME_MODULES = {
  week: { id: 'week', title: 'Diese Woche', Component: WeekModule },
  impulse: { id: 'impulse', title: 'Impulse aus deinem Alltag', Component: ImpulseSection },
  models: { id: 'models', title: 'Welches Modell für welche Aufgabe?', Component: ModelSection },
  news: { id: 'news', title: 'Aktuelle KI-Erkenntnisse', Component: NewsSection },
};
