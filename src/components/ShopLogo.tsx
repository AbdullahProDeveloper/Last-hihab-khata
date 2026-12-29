import React from 'react';
import {Store} from 'lucide-react';
import {useApp} from '../context/AppContext';
import {safeImageUrl} from '../utils/image';

interface Props {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}

export const ShopLogo: React.FC<Props> = ({size = 'md', className = ''}) => {
  const {shopLogo, shopName} = useApp();
  const safe = safeImageUrl(shopLogo);

  const dims =
    size === 'sm'
      ? 'w-8 h-8 rounded-lg'
      : size === 'lg'
        ? 'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl'
        : size === 'xl'
          ? 'w-16 h-16 sm:w-18 sm:h-18 rounded-2xl'
          : size === '2xl'
            ? 'w-20 h-20 sm:w-24 sm:h-24 rounded-3xl'
            : 'w-10 h-10 rounded-xl';

  const iconSize =
    size === 'sm' ? 16 : size === 'lg' ? 24 : size === 'xl' ? 30 : size === '2xl' ? 38 : 20;

  if (safe) {
    return (
      <div
        className={`${dims} shrink-0 overflow-hidden bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center ${className}`}
      >
        <img
          src={safe}
          alt={shopName}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-0.5"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} shrink-0 text-white flex items-center justify-center ${className}`}
      style={{background: 'linear-gradient(135deg, var(--primary), var(--primary-h))'}}
    >
      <Store size={iconSize} />
    </div>
  );
};
