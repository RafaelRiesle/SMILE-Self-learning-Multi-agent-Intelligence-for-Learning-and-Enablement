import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { checkInvitation } from '@/services/smileApi';
import { ROUTES } from '@/routes';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import logoUrl from '@/assets/brand/smile-logo.svg';
import styles from './InvitationPage.module.css';

const MIN_PASSWORD = 10;
const INVALID_LINK = 'Dieser Einladungslink ist ungültig oder abgelaufen. Bitte frag nach einer neuen Einladung.';

/**
 * Konto aus dem Einladungslink anlegen (AGALL-112). Der Token steht im Fragment (`/einladung#<token>`),
 * damit er nicht in Server-Logs landet, und wird nach dem Lesen aus der Adresszeile entfernt.
 */
export default function InvitationPage() {
  const { acceptInvitation } = useSmile();
  const navigate = useNavigate();
  // Read once on mount; StrictMode may call this twice, both before the effect below clears the hash.
  const [token] = useState(() => window.location.hash.slice(1));
  const [invitation, setInvitation] = useState(null);
  const [linkError, setLinkError] = useState(token ? '' : INVALID_LINK);
  const [form, setForm] = useState({ name: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    // Keep the token out of the address bar, the history and screenshots.
    navigate(ROUTES.invitation, { replace: true });
    checkInvitation(token)
      .then(setInvitation)
      .catch((e) => setLinkError(e.status === 404 ? INVALID_LINK : e.message));
  }, [token, navigate]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const canSubmit = form.name.trim() && form.password.length >= MIN_PASSWORD;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await acceptInvitation({ token, name: form.name.trim(), password: form.password });
      navigate(ROUTES.onboarding, { replace: true });
    } catch (err) {
      // 404: the link was used or expired since the check; then the form makes no sense any more.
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
            <p className="t-label c-muted">Einladung</p>
            <h1 className="t-title c-ink">Konto erstellen</h1>
            <p className="t-body c-muted">Du wurdest zu SMILE eingeladen.</p>
          </div>

          {linkError && (
            <p className="t-small c-danger" role="alert">
              {linkError}
            </p>
          )}
          {!linkError && !invitation && (
            <p className="t-small c-muted" role="status">
              Einladung wird geprüft …
            </p>
          )}
          {!linkError && invitation && (
            <form className={styles.form} onSubmit={handleSubmit} noValidate>
              <div className={styles.fields}>
                <TextField label="E-Mail" type="email" size="lg" value={invitation.email} readOnly />
                <TextField
                  label="Dein Name"
                  hint="Für den Einstieg genügt dein Vorname."
                  placeholder="Wie heißt du?"
                  size="lg"
                  autoComplete="given-name"
                  autoFocus
                  value={form.name}
                  onChange={set('name')}
                />
                <TextField
                  label="Passwort"
                  type="password"
                  hint={`Mindestens ${MIN_PASSWORD} Zeichen.`}
                  size="lg"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={set('password')}
                />
              </div>

              {error && (
                <p className="t-small c-danger" role="alert">
                  {error}
                </p>
              )}

              <Button type="submit" className={styles.submit} disabled={!canSubmit || submitting}>
                {submitting ? 'Einen Moment …' : 'Konto erstellen'}
              </Button>
            </form>
          )}

          <p className={`t-small c-muted ${styles.center}`}>
            Schon ein Konto?{' '}
            <Link to={ROUTES.login} className="t-label c-akzent">
              Zur Anmeldung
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