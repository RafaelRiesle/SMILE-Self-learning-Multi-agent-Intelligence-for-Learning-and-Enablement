import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { FullPageLoader } from '@/components/layout/RouteGuards';
import logoUrl from '@/assets/brand/smile-logo.svg';
import styles from './LoginPage.module.css';

/**
 * Figma: „Login" – erweitert um E-Mail + Passwort, damit mehrere Nutzer:innen eigene, geschützte Verläufe haben.
 * Konten entstehen nur über einen Einladungslink (AGALL-112, siehe InvitationPage).
 */
export default function LoginPage() {
  const { status, onboarded, login } = useSmile();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'ready') {
    const target = onboarded ? location.state?.from ?? ROUTES.home : ROUTES.onboarding;
    return <Navigate to={target} replace />;
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const canSubmit = form.email.trim() && form.password;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await login({ email: form.email.trim(), password: form.password });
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
            <h1 className="t-title c-ink">Willkommen bei SMILE</h1>
            <p className="t-body c-muted">Dein Begleiter für mehr KI im Arbeitsalltag.</p>
          </div>

          <div className={styles.fields}>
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

          {location.state?.notice && (
            <p className="t-small c-muted" role="status">
              {location.state.notice}
            </p>
          )}
            <Link to={ROUTES.forgotPassword} className={`t-small c-akzent ${styles.forgot}`}>
              Passwort vergessen?
            </Link>
            <TextField
              label="Passwort"
              type="password"
              size="lg"
              autoComplete="current-password"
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
            {submitting ? 'Einen Moment …' : 'Anmelden'}
          </Button>

          <p className={`t-small c-muted ${styles.center}`}>Neu bei SMILE? Du bekommst eine Einladung per E-Mail.</p>
        </form>
      </main>

      <footer className={styles.footer}>
        <p className="t-small c-muted">SMILE · Dein persönlicher KI-Lernbegleiter</p>
      </footer>
    </div>
  );
}