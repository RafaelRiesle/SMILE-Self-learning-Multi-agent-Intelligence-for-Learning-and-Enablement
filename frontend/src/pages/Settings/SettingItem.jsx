import { useSettingsPage } from './settingsPageContext';
import styles from './SettingItem.module.css';

/** Wrap one setting so that hovering it or moving keyboard focus into it shows its text in the context help. */
export default function SettingItem({ itemId, className = '', children }) {
  const { showHelp } = useSettingsPage();
  const show = () => showHelp(itemId);

  return (
    <div className={`${styles.item} ${className}`} onMouseEnter={show} onFocus={show}>
      {children}
    </div>
  );
}
