import { createContext, useContext } from 'react';

/**
 * Shared by one section view of the settings page: `showHelp(item)` points the context help at a setting (an id from
 * SETTINGS_ITEMS or a help object with `key`), `helpKey` names the one shown,
 * `save(run)` runs a change and reports it in the save status ("Gespeichert" or the error); it resolves to true on
 * success.
 */
export const SettingsPageContext = createContext({ showHelp: () => {}, helpKey: null, save: async () => false });

/** Return the helpers of the surrounding settings section. */
export const useSettingsPage = () => useContext(SettingsPageContext);
