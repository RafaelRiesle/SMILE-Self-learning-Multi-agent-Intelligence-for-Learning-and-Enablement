import AiCompassCard from './AiCompassCard';
import WeeklyUpdateCard from './WeeklyUpdateCard';
import styles from './WeekModule.module.css';

/** Week cards side by side as in Figma: weekly update (2/3) and AI compass (1/3). */
export default function WeekModule() {
  return (
    <div className={styles.weekRow}>
      <WeeklyUpdateCard />
      <AiCompassCard />
    </div>
  );
}
