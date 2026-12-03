import AiCompassCard from './AiCompassCard';
import WeeklyUpdateCard from './WeeklyUpdateCard';
import styles from './WeekModule.module.css';

/** Week cards side by side: AI compass and weekly update. */
export default function WeekModule() {
  return (
    <div className={styles.weekRow}>
      <AiCompassCard />
      <WeeklyUpdateCard />
    </div>
  );
}
