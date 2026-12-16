import { useCallback, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import dialogStyles from '@/components/dialogs/Dialogs.module.css';
import styles from './DeleteAccount.module.css';

/**
 * Delete the own account at once and for good after a confirmation dialog with the password (AGALL-115) and the
 * confirmed warning (AGALL-136).
 * The backend deletes all data, ends every session and mails a confirmation; then the login page opens.
 */
export default function DeleteAccount() {
  const headingId = useId();
  const dialogTitleId = useId();
  const { deleteAccount } = useSmile();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const close = useCallback(() => {
    if (deleting) return;
    setOpen(false);
    setPassword('');
    setUnderstood(false);
    setError('');
  }, [deleting]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password || !understood || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await deleteAccount(password);
      navigate(ROUTES.login, { replace: true });
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  };

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.heading}>
        <h3 id={headingId} className="t-heading c-ink">
          Konto löschen
        </h3>
        <p className="t-small c-muted">
          Dein Konto, deine Chats und Einstellungen werden sofort und endgültig gelöscht.
        </p>
      </div>
      <div>
        <Button variant="outline" className={styles.open} onClick={() => setOpen(true)}>
          Konto löschen
        </Button>
      </div>

      <Modal open={open} onClose={close} labelledBy={dialogTitleId} width={520} padding={32} gap={24}>
        <h2 id={dialogTitleId} className="t-title c-ink">
          Konto wirklich löschen?
        </h2>
        <p className="t-body c-muted">
          Dein Konto und alles, was dazugehört, wird sofort gelöscht: Chats, Verlauf, angewendete Methoden und
          Einstellungen. Das lässt sich nicht rückgängig machen.
        </p>

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <TextField
            label="Dein Passwort"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError('');
            }}
          />

          <label className={`t-small c-ink ${styles.confirm}`}>
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            Ich habe verstanden, dass mein Konto und alle Daten endgültig gelöscht werden.
          </label>

          {error && (
            <p className="t-small c-danger" role="alert">
              {error}
            </p>
          )}

          <div className={dialogStyles.actions}>
            <Button type="submit" className={dialogStyles.w228} disabled={!password || !understood || deleting}>
              {deleting ? 'Wird gelöscht …' : 'Endgültig löschen'}
            </Button>
            <Button variant="secondary" className={dialogStyles.w180} onClick={close} disabled={deleting}>
              Abbrechen
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
