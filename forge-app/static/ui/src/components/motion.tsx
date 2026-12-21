import { useEffect, useState } from 'react';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Counts up to `target` once on mount (and again when it changes). Jumps straight there under reduced motion. */
export function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(reduced() ? target : 0);
  useEffect(() => {
    if (reduced() || !Number.isFinite(target)) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(target * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

/** Animates the first number in a short display string ("7 / 8", "3", "12 days"); anything else renders unchanged. */
export function AnimatedValue({ text }: { text: string }) {
  const match = /^(\d+(?:\.\d+)?)(.*)$/.exec(text);
  const target = match ? Number(match[1]) : NaN;
  const value = useCountUp(Number.isFinite(target) ? target : 0);
  if (!match) return <>{text}</>;
  const decimals = match[1].includes('.') ? match[1].split('.')[1].length : 0;
  return <>{value.toFixed(decimals)}{match[2]}</>;
}

/** A progress ring whose arc draws itself in. `value` is 0 to 1. */
export function ProgressRing({ value, size = 92, stroke = 9, tone = 'mint', label }: { value: number; size?: number; stroke?: number; tone?: 'mint' | 'violet' | 'amber' | 'coral'; label?: string }) {
  const [drawn, setDrawn] = useState(reduced());
  useEffect(() => {
    const id = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const clamped = Math.max(0, Math.min(1, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg className={`pring pring-${tone}`} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label ?? `${Math.round(clamped * 100)} percent`}>
      <circle className="pring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
      <circle
        className="pring-arc"
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={drawn ? c * (1 - clamped) : c}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}
