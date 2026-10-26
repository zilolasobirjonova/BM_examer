import { forwardRef } from 'react';
import { Spinner } from './Spinner';
import { useT } from '../../i18n';
import './Button.css';

/**
 * variant: primary | secondary | ghost | danger
 * size: sm | md | lg
 * loading: bosilmaydi, spinner ko'rsatadi, aria-busy
 */
const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    fullWidth = false,
    icon = null,
    type = 'button',
    className = '',
    children,
    ...rest
  },
  ref,
) {
  const t = useT();
  const classes = ['btn', `btn--${variant}`, `btn--${size}`, fullWidth && 'btn--block', loading && 'is-loading', className]
    .filter(Boolean)
    .join(' ');

  return (
    <button ref={ref} type={type} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner size={16} label={t('common.loading')} /> : icon}
      {children != null && <span className="btn__label">{children}</span>}
    </button>
  );
});

export default Button;
