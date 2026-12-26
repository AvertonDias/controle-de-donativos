'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Animacao de abertura: exibe /abertura.mp4 (public/abertura.mp4) em tela
 * cheia ao abrir o app, uma vez por abertura (montado no layout raiz).
 * Some ao terminar o video ou ao tocar/clicar. Se o video falhar ou nao
 * existir (404), some sozinho e nao trava o app.
 */
export function SplashAnimation() {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);
  const doneRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const dismiss = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setFading(true);
    window.setTimeout(() => setVisible(false), 300);
  }, []);

  useEffect(() => {
    // Se em 4s o video nao estiver pronto para tocar (404, codec, rede),
    // dispensa a splash. Teto absoluto de 15s para nunca travar a abertura.
    const noPlayTimer = window.setTimeout(() => {
      if (!videoRef.current || videoRef.current.readyState < 2) dismiss();
    }, 4000);
    const capTimer = window.setTimeout(dismiss, 15000);
    return () => {
      window.clearTimeout(noPlayTimer);
      window.clearTimeout(capTimer);
    };
  }, [dismiss]);

  if (!visible) return null;

  return (
    <div
      role="presentation"
      aria-hidden="true"
      onClick={dismiss}
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-black transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={dismiss}
        onError={dismiss}
        onCanPlay={(event) => {
          event.currentTarget.play().catch(dismiss);
        }}
        className="h-full w-full object-contain"
      >
        <source src="/abertura.mp4" type="video/mp4" onError={dismiss} />
      </video>
    </div>
  );
}

export default SplashAnimation;
