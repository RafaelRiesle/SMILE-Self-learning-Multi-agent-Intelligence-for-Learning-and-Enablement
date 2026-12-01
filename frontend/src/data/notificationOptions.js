/** Optionen auf der Seite „Benachrichtigungen". */

export const RHYTHMS = [
  {
    id: 'event',
    label: 'Bei jedem Ereignis',
    description: 'Nach jedem passenden neuen Termin oder einer relevanten E-Mail.',
  },
  {
    id: 'hourly',
    label: 'Stündlich bündeln',
    description: 'Neue Anlässe gesammelt, höchstens einmal pro Stunde.',
  },
  {
    id: 'daily',
    label: 'Einmal täglich',
    description: 'Ein kompakter Überblick pro Tag statt einzelner Hinweise.',
  },
];

export const DETAIL_LEVELS = [
  { id: 'short', label: 'Kurz' },
  { id: 'reasoned', label: 'Mit Begründung' },
];

export const getRhythmLabel = (id) => RHYTHMS.find((r) => r.id === id)?.label ?? '';
export const getDetailLabel = (id) => DETAIL_LEVELS.find((d) => d.id === id)?.label ?? '';
