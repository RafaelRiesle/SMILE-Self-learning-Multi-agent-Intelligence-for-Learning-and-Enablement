import { useEffect, useId, useState } from 'react';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { createInvitation, listInvitations, resendInvitation, revokeInvitation } from '@/services/smileApi';
import styles from './Invitations.module.css';

/** Format an ISO timestamp as a German date, e.g. 16.12.2026. */
const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/**
 * Admin-only part of the user management: invite people by email, resend or revoke open invitations (AGALL-111).
 * `onOwnAccessChange` runs on a 403, because another admin may have removed the own admin role meanwhile.
 */
export default function Invitations({ onOwnAccessChange }) {
  const headingId = useId();
  const [invitations, setInvitations] = useState(null); // null = still loading
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState(() => new Set()); // invitation IDs with a request in flight
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    listInvitations()
      .then((list) => {
        if (!cancelled) setInvitations(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        if (err.status === 403) onOwnAccessChange?.();
      });
    return () => {
      cancelled = true;
    };
  }, [onOwnAccessChange]);

  /** Run one API call, show its message and report a lost admin role. */
  const run = async (call, successMessage) => {
    setError('');
    setNotice('');
    try {
      await call();
      setNotice(successMessage);
    } catch (err) {
      setError(err.message);
      if (err.status === 403) await onOwnAccessChange?.();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const address = email.trim();
    if (!address || sending) return;
    setSending(true);
    await run(async () => {
      const created = await createInvitation(address);
      setInvitations((list) => [created, ...(list ?? [])]);
      setEmail('');
    }, `Einladung an ${address.toLowerCase()} verschickt.`);
    setSending(false);
  };

  /** Run `call` for one invitation while its buttons are disabled. */
  const act = async (invitation, call, successMessage) => {
    setPending((ids) => new Set(ids).add(invitation.id));
    await run(call, successMessage);
    setPending((ids) => {
      const next = new Set(ids);
      next.delete(invitation.id);
      return next;
    });
  };

  const resend = (invitation) =>
    act(
      invitation,
      async () => {
        const updated = await resendInvitation(invitation.id);
        setInvitations((list) => list.map((i) => (i.id === invitation.id ? updated : i)));
      },
      `Neuer Link an ${invitation.email} verschickt.`,
    );

  const revoke = (invitation) =>
    act(
      invitation,
      async () => {
        await revokeInvitation(invitation.id);
        setInvitations((list) => list.filter((i) => i.id !== invitation.id));
      },
      `Einladung an ${invitation.email} widerrufen.`,
    );

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <div className={styles.heading}>
        <h4 id={headingId} className="t-label c-ink">
          Einladungen
        </h4>
        <p className="t-small c-muted">
          Neue Personen bekommen einen persönlichen Link per Mail. Er gilt 7 Tage und funktioniert nur einmal.
        </p>
      </div>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        <TextField
          label="E-Mail-Adresse"
          type="email"
          autoComplete="off"
          placeholder="vorname.nachname@firma.de"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={styles.field}
        />
        <Button type="submit" disabled={!email.trim() || sending}>
          {sending ? 'Wird gesendet …' : 'Einladen'}
        </Button>
      </form>

      <div role="status" className="t-small c-akzent">
        {notice}
      </div>
      {error && (
        <p className="t-small c-danger" role="alert">
          {error}
        </p>
      )}

      {invitations === null && !error && <p className="t-small c-muted">Einladungen werden geladen …</p>}
      {invitations?.length === 0 && <p className="t-small c-muted">Keine offenen Einladungen.</p>}
      {invitations?.length > 0 && (
        <ul className={styles.list}>
          {invitations.map((invitation) => {
            const busy = pending.has(invitation.id);
            const expired = new Date(invitation.expiresAt) < new Date();
            return (
              <li key={invitation.id} className={styles.item}>
                <div className={styles.person}>
                  <span className="t-label c-ink">{invitation.email}</span>
                  <span className={`t-small ${expired ? 'c-danger' : 'c-muted'}`}>
                    {expired ? 'abgelaufen am' : 'gültig bis'} {formatDate(invitation.expiresAt)}
                  </span>
                </div>
                <div className={styles.actions}>
                  <Button
                    variant="outline"
                    onClick={() => resend(invitation)}
                    disabled={busy}
                    aria-label={`Einladung an ${invitation.email} erneut senden`}
                  >
                    Erneut senden
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => revoke(invitation)}
                    disabled={busy}
                    aria-label={`Einladung an ${invitation.email} widerrufen`}
                  >
                    Widerrufen
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}