import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import styles from './RouteGuards.module.css';

function FullPageLoader() {
  return (
    <div className={styles.loader} role="status">
      <span className="t-small c-muted">SMILE wird geladen …</span>
    </div>
  );
}

/** Nur angemeldet erreichbar. Merkt sich die Zielseite für nach dem Login. */
export function RequireLogin() {
  const { status } = useSmile();
  const location = useLocation();
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'anonymous') return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Erst nach abgeschlossener Einrichtung erreichbar. */
export function RequireOnboarding() {
  const { onboarded } = useSmile();
  return onboarded ? <Outlet /> : <Navigate to={ROUTES.onboarding} replace />;
}

export { FullPageLoader };
