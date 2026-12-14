import React, { useState } from 'react';

type Slot = 'morning' | 'afternoon' | 'evening' | 'night';

export function timeSlot(hour = new Date().getHours()): Slot {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

// Each part of the day gets its own sky; the sun (or moon) sits where it would be.
const SCENES: Record<Slot, { sky: [string, string]; orb: string; orbTop: number; hills: [string, string, string]; light: boolean }> = {
  morning: { sky: ['#FFD3BD', '#FFF3E8'], orb: '#FFB042', orbTop: 30, hills: ['#F7B79A', '#EE9C7F', '#DD846C'], light: true },
  afternoon: { sky: ['#9FD2FF', '#E6F4FF'], orb: '#FFD45C', orbTop: 56, hills: ['#9FDDB4', '#74C795', '#52AE7B'], light: true },
  evening: { sky: ['#A98CEB', '#FFBFA3'], orb: '#FF9265', orbTop: 26, hills: ['#8A69C7', '#7255B0', '#5B4297'], light: true },
  night: { sky: ['#1C1947', '#3A3079'], orb: '#F4F1FA', orbTop: 58, hills: ['#2D2660', '#251F52', '#1B1742'], light: false },
};

const STARS = [
  [40, 30], [92, 62], [150, 24], [205, 50], [360, 34], [380, 90], [60, 100], [262, 22],
];

// Rise once per session: Home opens many times a day, so repeat visits stay still.
function useFirstVisit() {
  const [first] = useState(() => {
    try {
      if (sessionStorage.getItem('ms_sky_seen')) return false;
      sessionStorage.setItem('ms_sky_seen', '1');
    } catch {
      return false;
    }
    return true;
  });
  return first;
}

export const SkyHero: React.FC<{ children: React.ReactNode; slot?: Slot; className?: string; corner?: boolean }> = ({ children, slot = timeSlot(), className = '', corner = false }) => {
  const s = SCENES[slot];
  const rise = useFirstVisit();
  const id = `sky-${slot}`;
  return (
    <div className={`relative isolate overflow-hidden rounded-[28px] shadow-[var(--shadow-lift)] ${s.light ? 'text-[#2B2340]' : 'text-white'} ${className}`}>
      <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={s.sky[0]} />
            <stop offset="1" stopColor={s.sky[1]} />
          </linearGradient>
        </defs>
        <rect width="400" height="220" fill={`url(#${id})`} />
      </svg>
      {/* Stars and clouds keep to the bottom band, clear of the text above. */}
      {slot === 'night' &&
        STARS.map(([x, y]) => (
          <span
            key={`${x}-${y}`}
            aria-hidden="true"
            className="absolute -z-10 h-[3px] w-[3px] rounded-full bg-white/80"
            style={{ left: `${(x / 400) * 100}%`, bottom: `${18 + (y / 110) * 22}%` }}
          />
        ))}
      {/* The sun or moon sits on the horizon, below the text and half behind the hills. */}
      <div
        aria-hidden="true"
        className={`absolute -z-10 h-14 w-14 ${rise ? 'ms-sun-rise' : ''}`}
        style={corner ? { right: 28, top: 22 } : { left: '58%', bottom: s.orbTop }}
      >
        {slot !== 'night' && <span className="absolute -inset-3 rounded-full opacity-30" style={{ backgroundColor: s.orb }} />}
        {/* The moon is cut into a crescent with a mask, so it works on any sky behind it. */}
        <span
          className="absolute inset-0 rounded-full"
          style={
            slot === 'night'
              ? {
                  backgroundColor: s.orb,
                  WebkitMaskImage: 'radial-gradient(circle at 78% 28%, transparent 42%, #000 43%)',
                  maskImage: 'radial-gradient(circle at 78% 28%, transparent 42%, #000 43%)',
                }
              : { backgroundColor: s.orb }
          }
        />
      </div>
      <svg className="absolute inset-x-0 bottom-0 -z-10 h-[46%] w-full" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 30 C 70 0, 140 8, 210 26 S 340 50, 400 16 V100 H0 Z" fill={s.hills[0]} />
        <path d="M0 56 C 90 30, 170 40, 250 58 S 360 76, 400 52 V100 H0 Z" fill={s.hills[1]} />
        <path d="M0 80 C 110 64, 220 70, 300 84 S 380 94, 400 86 V100 H0 Z" fill={s.hills[2]} />
      </svg>
      {children}
    </div>
  );
};

// Progress ring for the sky card.
export const ProgressRing: React.FC<{ done: number; total: number; light: boolean }> = ({ done, total, light }) => {
  const r = 30;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? done / total : 0;
  return (
    <div className="relative h-[84px] w-[84px] shrink-0" role="img" aria-label={`${done} of ${total} done today`}>
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke={light ? 'rgba(43,35,64,0.12)' : 'rgba(255,255,255,0.22)'} strokeWidth="8" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke={light ? '#2B2340' : '#FFFFFF'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="transition-[stroke-dashoffset] duration-500 ease-[var(--ease-out)]"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-display text-[22px] font-extrabold tabular-nums">{done}</span>
        <span className="mt-0.5 text-[12px] font-bold opacity-80">of {total}</span>
      </span>
    </div>
  );
};

export function isLightSlot(slot: Slot) {
  return SCENES[slot].light;
}
