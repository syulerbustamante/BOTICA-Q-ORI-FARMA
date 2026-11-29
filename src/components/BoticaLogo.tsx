import React from 'react';
import defaultLogo from '../assets/images/logo_qori_farma.jpg';

interface BoticaLogoProps {
  boticaName: string;
  logoDataUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const BoticaLogo: React.FC<BoticaLogoProps> = ({ boticaName, logoDataUrl, size = 'md' }) => {
  const dim = size === 'lg' ? 'h-20 w-auto max-w-[200px]' : size === 'sm' ? 'h-9 w-auto max-w-[110px]' : 'h-12 w-auto max-w-[140px]';

  return (
    <img
      src={logoDataUrl || defaultLogo}
      alt={`Logo de ${boticaName}`}
      referrerPolicy="no-referrer"
      className={`${dim} rounded-xl object-contain shrink-0`}
    />
  );
};
