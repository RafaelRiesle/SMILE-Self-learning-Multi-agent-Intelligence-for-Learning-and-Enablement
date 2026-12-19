import { useId } from 'react';
import { SETTINGS_ITEMS } from '@/data/settingsItems';
import { InviteForm, OpenInvitations } from './Invitations';
import SettingItem from './SettingItem';
import UserManagement from './UserManagement';
import { useInvitations } from './useInvitations';
import styles from './AdminSection.module.css';

/**
 * Section "Verwaltung" (Figma items.ts, AGALL-156): invite a person, open invitations and people, each its own entry
 * with heading, one plain line and context help. The invitations are loaded once for form and list.
 */
export default function AdminSection({ onOwnAccessChange }) {
  const invitations = useInvitations(onOwnAccessChange);

  return (
    <>
      <AdminItem itemId="invite">
        <InviteForm store={invitations} />
      </AdminItem>
      <AdminItem itemId="invites">
        <OpenInvitations store={invitations} />
      </AdminItem>
      <AdminItem itemId="people">
        <UserManagement onOwnAccessChange={onOwnAccessChange} />
      </AdminItem>
    </>
  );
}

/** One admin entry: a region named by its heading, the plain line below and the context help on hover or focus. */
function AdminItem({ itemId, children }) {
  const headingId = useId();
  const { label, plain } = SETTINGS_ITEMS[itemId];

  return (
    <SettingItem itemId={itemId}>
      <section className={styles.item} aria-labelledby={headingId}>
        <div className={styles.heading}>
          <h3 id={headingId} className="t-heading c-ink">
            {label}
          </h3>
          <p className="t-small c-muted">{plain}</p>
        </div>
        {children}
      </section>
    </SettingItem>
  );
}
