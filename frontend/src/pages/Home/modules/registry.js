import HeroModule from './HeroModule';
import WeekModule from './WeekModule';
import ImpulseModule from './ImpulseModule';

/**
 * @typedef {object} HomeModule
 * @property {string} id - stable ID, used in ACTIVE_HOME_MODULES (and later per user)
 * @property {string} title - display name, e.g. for a later module picker
 * @property {import('react').ComponentType} Component - renders the module; takes no props and loads its own data
 */

/** Every module the Home page can show, by ID. Steps for a new module: frontend/README.md. */
export const HOME_MODULES = {
  hero: { id: 'hero', title: 'Begrüßung und Frage an SMILE', Component: HeroModule },
  week: { id: 'week', title: 'Diese Woche', Component: WeekModule },
  impulse: { id: 'impulse', title: 'Impulse aus deinem Alltag', Component: ImpulseModule },
};
