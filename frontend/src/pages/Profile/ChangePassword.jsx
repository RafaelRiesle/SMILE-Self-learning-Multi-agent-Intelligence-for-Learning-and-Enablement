import { useId, useState } from 'react';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { changePassword } from '@/services/smileApi';
import styles from './ChangePassword.module.css';

const MIN_PASSWORD = 10;
const CHANGED = '✓ Dein Passwort ist geändert. Andere Geräte sind abgemeldet.';

/**
 * Change the own password with the current one (AGALL-114). The backend logs out every other device;
 * this one stays logged in, so the page needs no reload.
 */
export default function ChangePassword() {
  const headingId = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);

  /** Store a field and hide the message of the last attempt, since it no longer fits what is typed. */
  const edit = (setValue) => (e) => {
    setValue(e.target.value);
    setError('');
    setChanged(false);
  };

  const canSubmit = currentPassword.length > 0 && newPassword.length >= MIN_PASSWORD;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit || saving) return;
    setSaving(true);
    setError('');
    setChanged(false);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setChanged(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.heading}>
        <h3 id={headingId} className="t-heading c-ink">
          Passwort ändern
        </h3>
        <p className="t-small c-muted">Danach bist du auf allen anderen Geräten abgemeldet.</p>
      </div>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <TextField
          label="Aktuelles Passwort"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={edit(setCurrentPassword)}
        />
        <TextField
          label="Neues Passwort"
          type="password"
          hint={`Mindestens ${MIN_PASSWORD} Zeichen.`}
          autoComplete="new-password"
          value={newPassword}
          onChange={edit(setNewPassword)}
        />

        {error && (
          <p className="t-small c-danger" role="alert">
            {error}
          </p>
        )}

        <div className={styles.actions}>
          <Button type="submit" className={styles.submit} disabled={!canSubmit || saving}>
            {saving ? 'Wird gespeichert …' : 'Passwort ändern'}
          </Button>
        </div>

        <div className={styles.status} role="status">
          {changed && <span className="t-small c-akzent">{CHANGED}</span>}
        </div>
      </form>
    </section>
  );
}
