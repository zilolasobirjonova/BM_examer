import { useState } from 'react';
import { fullName } from '../../utils/labels';
import './Avatar.css';

function Img({ src, onError }) {
  return <img className="avatar__img" src={src} alt="" loading="lazy" decoding="async" onError={onError} />;
}

/**
 * Foydalanuvchi avatari: rasm bo'lsa rasm, yuklanmasa/yo'q bo'lsa ism bosh harfi.
 * Dekorativ (alt=""): ism yonida alohida matn sifatida ko'rsatiladi.
 */
export default function Avatar({ user, src, size = 30, className = '' }) {
  const url = src !== undefined ? src : user?.avatar;
  const [failed, setFailed] = useState(null); // qaysi URL yuklanmagan
  const initial = (fullName(user) || '?').charAt(0).toUpperCase();
  const showImage = Boolean(url) && failed !== url;

  return (
    <span className={`avatar ${className}`.trim()} aria-hidden="true" style={{ '--avatar-size': `${size}px` }}>
      {showImage ? <Img src={url} onError={() => setFailed(url)} /> : initial}
    </span>
  );
}
