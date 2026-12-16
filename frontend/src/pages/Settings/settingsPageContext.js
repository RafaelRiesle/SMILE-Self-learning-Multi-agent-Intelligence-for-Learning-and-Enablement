import { createContext, useContext } from 'react';

/**
 * Shared by one section view of the settings page: `showHelp(itemId)` points the context help at a setting,
 * `save(run)` runs a change and reports it in the save status ("Gespeichert" or the error); it resolves to true on
 * success.
 */
export const SettingsPageContext = createContext({ showHelp: () => {}, save: async () => false });

/** Return the helpers of the surrounding settings section. */
export const useSettingsPage = () => useContext(SettingsPageContext);
