import './Badge.css';

/**
 * Holat/rol belgisi. Ma'no HAR DOIM matn bilan beriladi (rang faqat qo'shimcha belgi).
 * variant: neutral | primary | success | warning | danger | info
 */
export default function Badge({ variant = 'neutral', children, className = '' }) {
  return <span className={`ui-badge ui-badge--${variant} ${className}`.trim()}>{children}</span>;
}
