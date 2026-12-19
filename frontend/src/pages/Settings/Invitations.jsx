import { useState } from 'react';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { createInvitation, resendInvitation, revokeInvitation } from '@/services/smileApi';
import styles from './Invitations.module.css';

/** Format an ISO timestamp as a German date, e.g. 16.12.2026. */
const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Keep one success notice and one error for a part, and report a lost admin role. */
function useMessages(onOwnAccessChange) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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

  return { error, notice, run };
}

/** Show the part's success notice (always present, so screen readers announce it) and its error. */
function Messages({ notice, error }) {
  return (
    <>
      <div role="status" className="t-small c-akzent">
        {notice}
      </div>
      {error && (
        <p className="t-small c-danger" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** Figma "Person einladen": send a personal link by email; the new invitation joins the shared list. */
export function InviteForm({ store }) {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const { error, notice, run } = useMessages(store.onOwnAccessChange);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const address = email.trim();
    if (!address || sending) return;
    setSending(true);
    await run(async () => {
      store.add(await createInvitation(address));
      setEmail('');
    }, `Einladung an ${address.toLowerCase()} verschickt.`);
    setSending(false);
  };

  return (
    <>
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
      <Messages notice={notice} error={error} />
    </>
  );
}

/** Figma "Offene Einladungen": expiry date per invitation, resend or revoke it. */
export function OpenInvitations({ store }) {
  const { invitations, loadError } = store;
  const [pending, setPending] = useState(() => new Set()); // invitation IDs with a request in flight
  const { error, notice, run } = useMessages(store.onOwnAccessChange);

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
      async () => store.replace(await resendInvitation(invitation.id)),
      `Neuer Link an ${invitation.email} verschickt.`,
    );

  const revoke = (invitation) =>
    act(
      invitation,
      async () => {
        await revokeInvitation(invitation.id);
        store.remove(invitation.id);
      },
      `Einladung an ${invitation.email} widerrufen.`,
    );

  return (
    <>
      {/* The load error only matters while there is no list; a new invitation brings one. */}
      <Messages notice={notice} error={error || (invitations === null ? loadError : '')} />

      {invitations === null && !loadError && <p className="t-small c-muted">Einladungen werden geladen …</p>}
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
    </>
  );
}
