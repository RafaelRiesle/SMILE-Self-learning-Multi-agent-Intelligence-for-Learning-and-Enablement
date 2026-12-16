import { useNavigate } from 'react-router-dom';
import { useSmile } from '@/context/SmileContext';
import { ROUTES } from '@/routes';
import { SETTINGS_ITEMS } from '@/data/settingsItems';
import Button from '@/components/ui/Button';
import ChangePassword from './ChangePassword';
import DeleteAccount from './DeleteAccount';
import SettingItem from './SettingItem';
import styles from './AccountSection.module.css';

/** Section "Konto": login address and logout, password change and account deletion. */
export default function AccountSection() {
  const { email, logout } = useSmile();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate(ROUTES.login, { replace: true });
  };

  return (
    <>
      <SettingItem itemId="account">
        <section className={styles.account} aria-labelledby="konto-anmeldung">
          <h3 id="konto-anmeldung" className="t-heading c-ink">
            {SETTINGS_ITEMS.account.label}
          </h3>
          <p className="t-small c-muted">{SETTINGS_ITEMS.account.plain}</p>
          <p className="t-body c-ink">{email}</p>
          <Button variant="secondary" className={styles.logout} onClick={handleLogout}>
            Abmelden
          </Button>
        </section>
      </SettingItem>

      <SettingItem itemId="password">
        <ChangePassword />
      </SettingItem>

      <SettingItem itemId="deleteAccount">
        <DeleteAccount />
      </SettingItem>
    </>
  );
}
