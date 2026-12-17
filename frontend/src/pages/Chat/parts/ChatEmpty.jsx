import avatarUrl from '@/assets/brand/smile-avatar.svg';
import styles from './ChatEmpty.module.css';

/** Empty new chat (Figma „Chat“): SMILE symbol and the opening question. */
export default function ChatEmpty() {
  return (
    <div className={styles.empty}>
      <img src={avatarUrl} alt="SMILE" width={48} height={48} />
      <h2 className="t-title c-ink">Wo könntest du KI heute ausprobieren?</h2>
      <p className={`t-body c-muted ${styles.text}`}>
        Ich schlage dir Methoden und Modelle vor. Ausprobieren und entscheiden bleibt bei dir.
      </p>
    </div>
  );
}
