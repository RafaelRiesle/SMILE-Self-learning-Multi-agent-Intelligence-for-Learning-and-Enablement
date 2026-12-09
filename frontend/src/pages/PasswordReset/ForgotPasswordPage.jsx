import { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestPasswordReset } from '@/services/smileApi';
import { ROUTES } from '@/routes';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import logoUrl from '@/assets/brand/smile-logo.svg';
import styles from './ForgotPasswordPage.module.css';

const SENT = 'Wenn es zu dieser Adresse ein Konto gibt, haben wir dir einen Link geschickt. Er gilt eine Stunde.';

/** Link zum Zurücksetzen anfordern (AGALL-113). Die Bestätigung ist für jede Adresse gleich, damit sie nichts verrät. */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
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
            <h1 className="t-title c-ink">Passwort vergessen</h1>
            <p className="t-body c-muted">
              Gib deine E-Mail-Adresse ein. Wir schicken dir einen Link, mit dem du ein neues Passwort setzt.
            </p>
          </div>

          {sent ? (
            <p className="t-small c-muted" role="status">
              {SENT}
            </p>
          ) : (
            <form className={styles.form} onSubmit={handleSubmit} noValidate>
              <TextField
                label="E-Mail"
                type="email"
                placeholder="name@firma.de"
                size="lg"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              {error && (
                <p className="t-small c-danger" role="alert">
                  {error}
                </p>
              )}

              <Button type="submit" className={styles.submit} disabled={!email.trim() || submitting}>
                {submitting ? 'Einen Moment …' : 'Link schicken'}
              </Button>
            </form>
          )}

          <p className={`t-small ${styles.center}`}>
            <Link to={ROUTES.login} className="t-label c-akzent">
              Zurück zur Anmeldung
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