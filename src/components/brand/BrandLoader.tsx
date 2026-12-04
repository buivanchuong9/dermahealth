import AppLogo from './AppLogo';
import styles from './BrandLoader.module.scss';

/** Màn chờ toàn trang: logo và ba chấm nảy lần lượt, dùng chung cho mọi vai trò. */
export default function BrandLoader({ label = 'Vui lòng chờ trong giây lát…' }: { label?: string }) {
  return (
    <div className={styles.screen} role="status" aria-live="polite">
      <AppLogo size={72} />
      <div className={styles.dots} aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <p className={styles.label}>{label}</p>
    </div>
  );
}
