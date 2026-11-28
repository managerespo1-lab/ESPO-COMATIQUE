import { BrowserQRCodeSvgWriter } from '@zxing/browser';
import React, { useEffect, useRef } from 'react';

interface QrCodeBoxProps {
  value: string;
  size?: number;
  className?: string;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({
  value,
  size = 220,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !value) return;
    host.replaceChildren();
    try {
      const writer = new BrowserQRCodeSvgWriter();
      writer.writeToDom(host, value, size, size);
      const svg = host.querySelector('svg');
      if (svg) {
        svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
        svg.style.width = '100%';
        svg.style.height = 'auto';
        svg.style.display = 'block';
      }
    } catch {
      // Ignore transient QR render failure
    }
  }, [value, size]);

  return (
    <div
      ref={hostRef}
      style={{ width: size, maxWidth: '100%' }}
      className={`rounded-xl border border-slate-200 bg-white p-3 ${className}`}
      aria-label="Code QR de connexion téléphone"
    />
  );
};
