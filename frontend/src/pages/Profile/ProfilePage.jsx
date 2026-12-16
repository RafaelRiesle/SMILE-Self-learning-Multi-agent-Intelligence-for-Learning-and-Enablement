import { useCallback, useState } from 'react';
import { useSmile } from '@/context/SmileContext';
import { ANSWER_STYLES, POSITIONS, UPDATE_DAYS, labelOf } from '@/data/profileOptions';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import SelectField from '@/components/ui/SelectField';
import SelectDialog from '@/components/dialogs/SelectDialog';
import ProfileInfoPanel from './ProfileInfoPanel';
import ChangePassword from './ChangePassword';
import ConnectedServices from './ConnectedServices';
import DeleteAccount from './DeleteAccount';
import UserManagement from './UserManagement';
import styles from './ProfilePage.module.css';

/** Konfiguration der drei Auswahlfelder + zugehörige Dialoge (Figma: Profilauswahl · …). */
const SELECT_FIELDS = [
  {
    key: 'position',
    label: 'Aktuelle Position',
    hint: 'Damit Beispiele zu deinen Aufgaben passen.',
    dialogTitle: 'Position ändern',
    options: POSITIONS,
  },
  {
    key: 'answerStyle',
    label: 'Antwortstil',
    hint: 'So ausführlich antwortet dein KI-Begleiter.',
    dialogTitle: 'Antwortstil ändern',
    options: ANSWER_STYLES,
  },
  {
    key: 'updateDay',
    label: 'Wöchentliches KI-Update',
    hint: 'An diesem Wochentag erhältst du neue Tipps.',
    dialogTitle: 'Update-Tag ändern',
    options: UPDATE_DAYS,
  },
];

/** Figma: „Profil" */
export default function ProfilePage() {
  const { name, profile, updateProfile, isAdmin, reloadMe } = useSmile();
  const savedValues = { name, ...profile };

  const [draft, setDraft] = useState(savedValues);
  const [openDialog, setOpenDialog] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [servicesVersion, setServicesVersion] = useState(0);

  const isDirty = Object.keys(draft).some((k) => draft[k] !== savedValues[k]);
  const activeField = SELECT_FIELDS.find((f) => f.key === openDialog);

  const change = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!draft.name.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      if (isDirty) await updateProfile({ ...draft, name: draft.name.trim() });
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  /** Reload own profile and services after the own grants or admin role changed. */
  const handleOwnAccessChange = useCallback(async () => {
    await reloadMe().catch(() => {});
    setServicesVersion((v) => v + 1);
  }, [reloadMe]);

  const handleCancel = () => {
    setDraft(savedValues);
    setSaved(false);
    setError('');
  };

  return (
    <>
      <PageHeader title="Profil" />

      <div className={styles.content}>
        <div className={styles.heading}>
          <h2 className="t-title c-ink">Dein Profil</h2>
          <p className="t-body c-muted">Deine Angaben für passende Antworten und persönliche KI-Tipps.</p>
        </div>

        <div className={styles.settings}>
          <div className={styles.mainColumn}>
            <form className={styles.form} onSubmit={handleSave}>
              <TextField
                label="Dein Name"
                hint="So spricht SMILE dich an."
                value={draft.name}
                onChange={(e) => change('name', e.target.value)}
                autoComplete="given-name"
              />

              {SELECT_FIELDS.map((field) => (
                <SelectField
                  key={field.key}
                  label={field.label}
                  value={labelOf(field.options, draft[field.key])}
                  hint={field.hint}
                  onClick={() => setOpenDialog(field.key)}
                />
              ))}

              <div className={styles.formActions}>
                <Button type="submit" className={styles.saveButton} disabled={!draft.name.trim() || saving}>
                  {saving ? 'Wird gespeichert …' : 'Änderungen speichern'}
                </Button>
                <button type="button" className={`t-body c-muted ${styles.cancel}`} onClick={handleCancel}>
                  Abbrechen
                </button>
              </div>

              <div className={styles.saveStatus} role="status">
                {saved && <span className="t-small c-akzent">✓ Änderungen gespeichert.</span>}
                {error && <span className="t-small c-danger">{error}</span>}
              </div>
            </form>

            <ChangePassword />

            <ConnectedServices reloadKey={servicesVersion} />

            {isAdmin && <UserManagement onOwnAccessChange={handleOwnAccessChange} />}

            <DeleteAccount />
          </div>

          <ProfileInfoPanel />
        </div>
      </div>

      {activeField && (
        <SelectDialog
          open
          title={activeField.dialogTitle}
          current={draft[activeField.key]}
          options={activeField.options}
          onSelect={(value) => {
            change(activeField.key, value);
            setOpenDialog(null);
          }}
          onClose={() => setOpenDialog(null)}
        />
      )}
    </>
  );
}
