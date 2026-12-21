// Aceternity UI Spotlight (New). CSS handles the mirrored motion in the static export.
import styles from './Spotlight.module.css';

export function Spotlight() {
  return (
    <div aria-hidden="true" className={`${styles.spotlight} aj:pointer-events-none aj:absolute aj:inset-0 aj:overflow-hidden aj:-z-10`}>
      {['left', 'right'].map((side) => (
        <div key={side} className={`${styles.beams} aj:absolute aj:inset-0`}>
          <div className={styles.wash} />
          <div className={styles.beam} />
          <div className={styles.beam} />
        </div>
      ))}
    </div>
  );
}
