import { useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { AI_EXPERIENCES, ANSWER_STYLES, POSITIONS } from '@/data/profileOptions';
import { SETTINGS_ITEMS } from '@/data/settingsItems';
import TextField from '@/components/ui/TextField';
import OptionGroup from './OptionGroup';
import SettingItem from './SettingItem';
import { useSettingsPage } from './settingsPageContext';

const CHOICES = [
  { key: 'position', options: POSITIONS },
  { key: 'aiExperience', options: AI_EXPERIENCES },
  { key: 'answerStyle', options: ANSWER_STYLES },
];

/** Section "Über dich": name, role, AI experience and answer style; every change is saved at once. */
export default function AboutSection() {
  const { name, profile, updateProfile } = useSmile();
  const { save } = useSettingsPage();
  const [draftName, setDraftName] = useState(name);
  const [shownName, setShownName] = useState(name);

  // The saved name changed (saved, reverted or reloaded): show it in the field.
  if (name !== shownName) {
    setShownName(name);
    setDraftName(name);
  }

  /** Save the name on blur or Enter; an empty or unchanged name puts the saved one back. */
  const saveName = async () => {
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === name) {
      setDraftName(name);
      return;
    }
    if (!(await save(() => updateProfile({ name: trimmed })))) setDraftName(name);
  };

  return (
    <>
      <SettingItem itemId="name">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <TextField
            label={SETTINGS_ITEMS.name.label}
            hint={SETTINGS_ITEMS.name.plain}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={saveName}
            maxLength={60}
            autoComplete="given-name"
          />
        </form>
      </SettingItem>

      {CHOICES.map(({ key, options }) => (
        <SettingItem key={key} itemId={key}>
          <OptionGroup
            label={SETTINGS_ITEMS[key].label}
            hint={SETTINGS_ITEMS[key].plain}
            options={options}
            value={profile[key]}
            onChange={(value) => save(() => updateProfile({ [key]: value }))}
          />
        </SettingItem>
      ))}
    </>
  );
}
