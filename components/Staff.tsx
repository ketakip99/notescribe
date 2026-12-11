import type { ReactElement } from 'react';
import type { Item } from '../lib/instruments';
import { PCSTEP, SHARP, PC_COLORS, noteName, pc } from '../lib/instruments';

const BASE = 100; 
const stepOf = (m: number) => Math.floor(m / 12 - 1) * 7 + PCSTEP[pc(m)];

export default function Staff({ items, onPlay }: { items: Item[]; onPlay?: (n: Item, i: number) => void }) {
  const W = Math.max(320, 80 + items.length * 40);
  const ledger = (x: number, y: number, k: string) => <line key={k} x1={x - 11} x2={x + 11} y1={y} y2={y} stroke="var(--color-ink)" strokeWidth="1.2" />;

  return (
    <svg width={W} height={216} viewBox={`0 0 ${W} 216`} role="img" aria-label="Notes on a treble staff">
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1="6" x2={W - 6} y1={BASE - i * 8} y2={BASE - i * 8} stroke="var(--color-ink)" strokeWidth="1.2" />
      ))}
      <text x="10" y={BASE + 4} fontSize="60" fill="var(--color-ink)" fontFamily="serif">𝄞</text>
      {items.map((n, i) => {
        const x = 66 + i * 40;
        const s = stepOf(n.w);
        const y = BASE - (s - 30) * 4;
        const col = n.out ? '#e8590c' : PC_COLORS[pc(n.w)];
        const lines: ReactElement[] = [];
        for (let l = 28; l >= s; l -= 2) lines.push(ledger(x, BASE - (l - 30) * 4, 'd' + l));
        for (let l = 40; l <= s; l += 2) lines.push(ledger(x, BASE - (l - 30) * 4, 'u' + l));
        return (
          <g key={i} onClick={() => onPlay?.(n, i)} className="cursor-pointer">
            <rect x={x - 19} y={0} width="38" height="216" fill="transparent" />
            {lines}
            <ellipse cx={x} cy={y} rx="7" ry="5.2" transform={`rotate(-18 ${x} ${y})`}
              fill={n.dur >= 0.6 ? '#fff' : col} stroke={col} strokeWidth="2.4" />
            <ellipse cx={x} cy={y} rx="7" ry="5.2" transform={`rotate(-18 ${x} ${y})`}
              fill="none" stroke="var(--color-ink)" strokeWidth="1.2" />
            {SHARP[pc(n.w)] === 1 && <text x={x - 19} y={y + 5} fontSize="16" fill="var(--color-ink)">♯</text>}
            <text x={x} y="190" fontSize="11" textAnchor="middle" fill="var(--color-mute)">{noteName(n.w).replace('♯', '#')}</text>
            {n.word && <text x={x} y="207" fontSize="12" fontWeight="600" textAnchor="middle" fill="var(--color-ink)">{n.word}</text>}
          </g>
        );
      })}
    </svg>
  );
}
