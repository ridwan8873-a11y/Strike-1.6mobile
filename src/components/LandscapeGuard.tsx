import React, { useEffect, useState } from 'react';
import { Maximize2, RotateCw } from 'lucide-react';

interface LandscapeGuardProps {
  children: React.ReactNode;
}

export const LandscapeGuard: React.FC<LandscapeGuardProps> = ({ children }) => {
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth + 40 : false
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      setIsPortrait(window.innerHeight > window.innerWidth + 40);
    };
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  const enterLandscapeFullscreen = async () => {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
      };
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // Fallback: user can rotate device physically
    }
  };

  if (isPortrait && !dismissed) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#121512] p-6 text-center">
        <div className="w-full max-w-sm rounded-xl border border-amber-500/30 bg-[#191e1a] p-6">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <RotateCw className="h-7 w-7" />
          </div>
          <h2 className="font-display text-xl font-bold text-stone-100">
            Putar HP ke Posisi Miring (Landscape)
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-400">
            Strike 1.6 dimainkan dalam mode layar miring penuh agar kontrol jempol kiri-kanan terasa seperti CS 1.6 asli.
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={enterLandscapeFullscreen}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-stone-950 transition hover:bg-amber-400"
            >
              <Maximize2 className="h-4 w-4" />
              Kunci Layar Miring Fullscreen
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-stone-300 transition hover:bg-white/10"
            >
              Tetap Lanjutkan Sekarang
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
