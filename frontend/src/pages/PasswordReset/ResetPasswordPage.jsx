import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import logoUrl from '@/assets/brand/smile-logo.svg';
import styles from './ResetPasswordPage.module.css';

const MIN_PASSWORD = 10;
const INVALID_LINK = 'Dieser Link zum Zurücksetzen ist ungültig oder abgelaufen. Bitte fordere einen neuen an.';
const CHANGED = 'Dein Passwort ist geändert. Melde dich mit dem neuen an.';

/**
 * Neues Passwort mit dem Link aus der Mail setzen (AGALL-113). Der Token steht im Fragment
 * (`/passwort-zuruecksetzen#<token>`), damit er nicht in Server-Logs landet, und wird sofort aus der Adresszeile
 * entfernt. Danach ist das Konto überall abgemeldet; die Seite schickt zum Login.
 */
export default function ResetPasswordPage() {
  const { resetPassword } = useSmile();
  const navigate = useNavigate();
  // Read once on mount; StrictMode may call this twice, both before the effect below clears the hash.
  const [token] = useState(() => window.location.hash.slice(1));
  const [linkError, setLinkError] = useState(token ? '' : INVALID_LINK);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Keep the token out of the address bar, the history and screenshots.
    if (token) navigate(ROUTES.resetPassword, { replace: true });
  }, [token, navigate]);

  const canSubmit = password.length >= MIN_PASSWORD;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await resetPassword({ token, password });
      navigate(ROUTES.login, { replace: true, state: { notice: CHANGED } });
    } catch (err) {
      // 404: unknown, used or expired; there is no check endpoint, so this shows up on saving.
      if (err.status === 404) setLinkError(INVALID_LINK);
      else setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.brand}>
        <img src={logoUrl} alt="SMILE" width={140} height={47.81} />
      </header>

      <main className={styles.main}>
        <div className={styles.form}>
          <div className={styles.greeting}>
            <h1 className="t-title c-ink">Neues Passwort</h1>
            <p className="t-body c-muted">Danach meldest du dich auf allen Geräten neu an.</p>
          </div>

          {linkError ? (
            <p className="t-small c-danger" role="alert">
              {linkError}
            </p>
          ) : (
            <form className={styles.form} onSubmit={handleSubmit} noValidate>
              <TextField
                label="Neues Passwort"
                type="password"
                hint={`Mindestens ${MIN_PASSWORD} Zeichen.`}
                size="lg"
                autoComplete="new-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              {error && (
                <p className="t-small c-danger" role="alert">
                  {error}
                </p>
              )}

              <Button type="submit" className={styles.submit} disabled={!canSubmit || submitting}>
                {submitting ? 'Einen Moment …' : 'Passwort speichern'}
              </Button>
            </form>
          )}

          <p className={`t-small c-muted ${styles.center}`}>
            Link abgelaufen?{' '}
            <Link to={ROUTES.forgotPassword} className="t-label c-akzent">
              Neuen Link anfordern
            </Link>
          </p>
        </div>
      </main>

      <footer className={styles.footer}>
        <p className="t-small c-muted">SMILE · Dein persönlicher KI-Lernbegleiter</p>
      </footer>
    </div>
  );
}