import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { connectMicrosoft, disconnectMicrosoft, getMicrosoftConnection } from '@/services/smileApi';
import { MICROSOFT_TEXTS as T } from '@/data/briefingTexts';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/pages/Chat/parts/ConfirmDialog';
import styles from './MicrosoftAccount.module.css';

/**
 * Connect or disconnect the Microsoft account that feeds „Neu für dich" (ADR 0006).
 * Rendered only if an admin granted Outlook or the calendar. The sign-in runs on Microsoft's page; the backend
 * callback sends the browser back here with `?microsoft=connected` or `?microsoft=error`.
 */
export default function MicrosoftAccount() {
  const headingId = useId();
  const [searchParams] = useSearchParams();
  const result = searchParams.get('microsoft');
  const [connection, setConnection] = useState(null); // last GET /api/microsoft answer; null = none yet
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMicrosoftConnection()
      .then((answer) => {
        if (!cancelled) setConnection(answer);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleConnect = async () => {
    setError('');
    setBusy(true);
    try {
      const { authorizationUrl } = await connectMicrosoft();
      window.location.assign(authorizationUrl);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setError('');
    setBusy(true);
    try {
      await disconnectMicrosoft();
      setConnection({ state: 'not_connected', accountEmail: null, lastCheckedAt: null });
      setConfirmOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const state = connection?.state;

  return (
    <section className={styles.account} aria-labelledby={headingId}>
      <div className={styles.heading}>
        <h4 id={headingId} className="t-label c-ink">
          {T.heading}
        </h4>
        <p className="t-small c-muted">{T.intro}</p>
      </div>

      {result === 'connected' && state === 'connected' && (
        <p className="t-small c-ink" role="status">
          {T.connectedNotice}
        </p>
      )}
      {result === 'error' && (
        <p className="t-small c-danger" role="alert">
          {T.errorNotice}
        </p>
      )}

      {connection && (
        <div className={styles.row}>
          <span className={styles.status}>
            <span className={`${styles.dot} ${state === 'connected' ? styles.dotOn : ''}`} aria-hidden="true" />
            <span className="t-label c-ink">
              {state === 'connected'
                ? T.connectedAs(connection.accountEmail)
                : state === 'reconnect_required'
                  ? T.reconnect
                  : T.notConnected}
            </span>
          </span>
          {state === 'connected' ? (
            <Button variant="outline" onClick={() => setConfirmOpen(true)} disabled={busy}>
              {T.disconnect}
            </Button>
          ) : (
            <Button variant="primary" onClick={handleConnect} disabled={busy}>
              {state === 'reconnect_required' ? T.reconnectButton : T.connect}
            </Button>
          )}
        </div>
      )}

      {loadFailed && (
        <p className="t-small c-danger" role="alert">
          {T.loadError}
        </p>
      )}
      {error && !confirmOpen && (
        <p className="t-small c-danger" role="alert">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={T.confirmTitle}
        text={T.confirmText}
        confirmLabel={T.disconnect}
        busy={busy}
        error={error}
        onConfirm={handleDisconnect}
        onCancel={() => {
          setConfirmOpen(false);
          setError('');
        }}
      />
    </section>
  );
}
