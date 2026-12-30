/** 食物碗上方的臭味線（PRD §8.D 貓碗）；形狀與節奏取自 pet-session，減少動態時由 CSS 停住。 */
import type { CSSProperties } from 'react';
import { SMELL_CYCLE_MS, SMELL_LINES, SMELL_RECT, SMELL_STROKES, smellStrength } from '@shinuan/pet-session';

export function FoodSmell({ heavy, style }: { heavy: boolean; style: CSSProperties }): React.JSX.Element {
  return (
    <svg className="home-layer home-smell" style={{ ...style, opacity: smellStrength(heavy) }} viewBox={`0 0 ${SMELL_RECT.width} ${SMELL_RECT.height}`}
      aria-hidden="true" data-testid="home-food-smell" data-heavy={heavy || undefined}>
      {SMELL_LINES.map((line) => (
        <g key={line.phase} className="home-smell-line" style={{ animationDuration: `${SMELL_CYCLE_MS}ms`, animationDelay: `${-line.phase * SMELL_CYCLE_MS}ms` }}>
          {SMELL_STROKES.map((stroke) => (
            <polyline key={stroke.color} points={line.points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={stroke.color}
              strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </g>
      ))}
    </svg>
  );
}
