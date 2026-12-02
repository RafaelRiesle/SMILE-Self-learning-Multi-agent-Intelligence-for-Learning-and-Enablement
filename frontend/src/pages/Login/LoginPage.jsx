import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { FullPageLoader } from '@/components/layout/RouteGuards';
import logoUrl from '@/assets/brand/smile-logo.svg';
import styles from './LoginPage.module.css';

const MIN_PASSWORD = 10;

/**
 * Figma: „Login" – erweitert um E-Mail + Passwort und eine Registrieren-Ansicht,
 * damit mehrere Nutzer:innen eigene, geschützte Verläufe haben.
 */
export default function LoginPage() {
  const { status, onboarded, login, register } = useSmile();
  const location = useLocation();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'ready') {
    const target = onboarded ? location.state?.from ?? ROUTES.home : ROUTES.onboarding;
    return <Navigate to={target} replace />;
  }

  const isRegister = mode === 'register';
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const canSubmit =
    form.email.trim() &&
    form.password &&
    (!isRegister || (form.name.trim() && form.password.length >= MIN_PASSWORD));

  const switchMode = () => {
    setMode(isRegister ? 'login' : 'register');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      if (isRegister) {
        await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      } else {
        await login({ email: form.email.trim(), password: form.password });
      }
      // Weiterleitung übernimmt der <Navigate> oben, sobald status === 'ready'
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.brand}>
        <img src={logoUrl} alt="SMILE" width={140} height={47.81} className={styles.logo} />
      </header>

      <main className={styles.main}>
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.greeting}>
            <p className="t-label c-muted">Learning &amp; Enablement</p>
            <h1 className="t-title c-ink">{isRegister ? 'Konto erstellen' : 'Willkommen bei SMILE'}</h1>
            <p className="t-body c-muted">Dein Begleiter für mehr KI im Arbeitsalltag.</p>
          </div>

          <div className={styles.fields}>
            {isRegister && (
              <TextField
                label="Dein Name"
                hint="Für den Einstieg genügt dein Vorname."
                placeholder="Wie heißt du?"
                size="lg"
                autoComplete="given-name"
                value={form.name}
                onChange={set('name')}
              />
            )}
            <TextField
              label="E-Mail"
              type="email"
              placeholder="name@firma.de"
              size="lg"
              autoComplete="email"
              autoFocus
              value={form.email}
              onChange={set('email')}
            />
            <TextField
              label="Passwort"
              type="password"
              hint={isRegister ? `Mindestens ${MIN_PASSWORD} Zeichen.` : undefined}
              size="lg"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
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
            {submitting ? 'Einen Moment …' : isRegister ? 'Konto erstellen' : 'Anmelden'}
          </Button>

          <p className={`t-small c-muted ${styles.center}`}>
            {isRegister ? 'Schon ein Konto? ' : 'Neu bei SMILE? '}
            <button type="button" className={`t-label c-akzent ${styles.switch}`} onClick={switchMode}>
              {isRegister ? 'Anmelden' : 'Konto erstellen'}
            </button>
          </p>
        </form>
      </main>

      <footer className={styles.footer}>
        <p className="t-small c-muted">SMILE · Dein persönlicher KI-Lernbegleiter</p>
      </footer>
    </div>
  );
}
