/**
 * Auswahlmöglichkeiten für Onboarding und Profil.
 * `id` wird gespeichert und ans Backend geschickt (muss zu app/schemas.py passen),
 * `label` ist nur die Anzeige und darf frei geändert werden.
 */

export const POSITIONS = [
  { id: 'project_manager', label: 'Projektmanager:in' },
  { id: 'leadership', label: 'Führungskraft' },
  { id: 'marketing', label: 'Marketing & Kommunikation' },
  { id: 'specialist', label: 'Fachspezialist:in' },
];

export const ANSWER_STYLES = [
  { id: 'concise', label: 'Kurz & prägnant' },
  { id: 'examples', label: 'Mit Beispielen' },
  { id: 'detailed', label: 'Ausführlich' },
];

export const UPDATE_DAYS = [
  { id: 'monday', label: 'Montag' },
  { id: 'tuesday', label: 'Dienstag' },
  { id: 'wednesday', label: 'Mittwoch' },
  { id: 'thursday', label: 'Donnerstag' },
  { id: 'friday', label: 'Freitag' },
];

/** AI experience levels (AGALL-168), asked in the onboarding and in the section "Über dich" (AGALL-170). */
export const AI_EXPERIENCES = [
  { id: 'beginner', label: 'Ich fange gerade an' },
  { id: 'intermediate', label: 'Ich nutze KI ab und zu' },
  { id: 'advanced', label: 'Ich nutze KI regelmäßig' },
];

/** Anzeigetext zu einer gespeicherten ID */
export const labelOf = (options, id) => options.find((o) => o.id === id)?.label ?? '';

export const positionLabel = (id) => labelOf(POSITIONS, id);
export const answerStyleLabel = (id) => labelOf(ANSWER_STYLES, id);
export const updateDayLabel = (id) => labelOf(UPDATE_DAYS, id);
export const aiExperienceLabel = (id) => labelOf(AI_EXPERIENCES, id);
