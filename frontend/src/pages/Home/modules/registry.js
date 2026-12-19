import WeekModule from './WeekModule';
import BriefingsModule from './BriefingsModule';
import ImpulseModule from './ImpulseModule';
import ModelModule from './ModelModule';
import NewsModule from './NewsModule';

/**
 * @typedef {object} HomeModule
 * @property {string} id - stable ID, used in ACTIVE_HOME_MODULES (and later per user)
 * @property {string} title - display name, e.g. for a later module picker
 * @property {import('react').ComponentType} Component - renders the module; takes no props and loads its own data
 */

/** Every module the Home page can show, by ID. Steps for a new module: frontend/README.md. */
export const HOME_MODULES = {
  week: { id: 'week', title: 'Diese Woche', Component: WeekModule },
  briefings: { id: 'briefings', title: 'Neu für dich', Component: BriefingsModule },
  impulse: { id: 'impulse', title: 'Impulse aus deinem Alltag', Component: ImpulseModule },
  models: { id: 'models', title: 'Welches Modell für welche Aufgabe?', Component: ModelModule },
  news: { id: 'news', title: 'Aktuelle KI-Erkenntnisse', Component: NewsModule },
};
