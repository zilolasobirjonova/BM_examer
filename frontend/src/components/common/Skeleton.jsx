import './Skeleton.css';

/**
 * Yuklanish "skeleton"i. Dekorativ (aria-hidden): yuklanish holatini ota konteyner `aria-busy` /
 * `role="status"` bilan e'lon qiladi.
 */
export default function Skeleton({ width = '100%', height = 16, radius, className = '', style }) {
  return (
    <span
      className={`skeleton ${className}`.trim()}
      aria-hidden="true"
      style={{ width, height, ...(radius ? { borderRadius: radius } : {}), ...style }}
    />
  );
}
