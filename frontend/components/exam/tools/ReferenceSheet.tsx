"use client";

import { FloatingPanel } from "./FloatingPanel";

/**
 * Tech spec tool #7: "Formulalar varag'i (yuza, hajm, Pifagor, maxsus
 * to'g'ri burchakli uchburchaklar, aylana); o'zimiz chizgan rasm, rasmiy
 * varaq nusxasi emas." Everything here is drawn as our own inline SVG.
 */

function Figure({ children, formula }: { children: React.ReactNode; formula: string }) {
  return (
    <div className="flex items-center gap-3 rounded border border-gray-200 p-2">
      <div className="shrink-0 text-gray-700">{children}</div>
      <code className="text-sm text-gray-900">{formula}</code>
    </div>
  );
}

export function ReferenceSheet({ onClose }: { onClose: () => void }) {
  return (
    <FloatingPanel title="Reference" onClose={onClose} initialWidth={380}>
      <div className="flex flex-col gap-2 p-3">
        <Figure formula="A = πr², C = 2πr">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <circle cx="26" cy="26" r="18" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <line x1="26" y1="26" x2="44" y2="26" stroke="currentColor" strokeWidth="1.5" />
            <text x="33" y="22" fontSize="9" fill="currentColor">
              r
            </text>
          </svg>
        </Figure>

        <Figure formula="A = lw">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <rect x="8" y="16" width="36" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <text x="24" y="13" fontSize="9" fill="currentColor">
              l
            </text>
            <text x="46" y="30" fontSize="9" fill="currentColor">
              w
            </text>
          </svg>
        </Figure>

        <Figure formula="A = ½bh">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <polygon points="8,40 44,40 20,12" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <line x1="20" y1="12" x2="20" y2="40" stroke="currentColor" strokeWidth="1" strokeDasharray="3 2" />
            <text x="22" y="28" fontSize="9" fill="currentColor">
              h
            </text>
            <text x="24" y="49" fontSize="9" fill="currentColor">
              b
            </text>
          </svg>
        </Figure>

        <Figure formula="c² = a² + b²">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <polygon points="10,42 42,42 10,14" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <rect x="10" y="36" width="6" height="6" fill="none" stroke="currentColor" strokeWidth="1" />
            <text x="4" y="30" fontSize="9" fill="currentColor">
              a
            </text>
            <text x="24" y="50" fontSize="9" fill="currentColor">
              b
            </text>
            <text x="30" y="24" fontSize="9" fill="currentColor">
              c
            </text>
          </svg>
        </Figure>

        <Figure formula="30°-60°-90° → x, x√3, 2x">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <polygon points="10,42 44,42 10,16" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <text x="12" y="39" fontSize="7" fill="currentColor">
              60°
            </text>
            <text x="33" y="39" fontSize="7" fill="currentColor">
              30°
            </text>
          </svg>
        </Figure>

        <Figure formula="45°-45°-90° → x, x, x√2">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <polygon points="10,42 42,42 10,10" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <text x="12" y="39" fontSize="7" fill="currentColor">
              45°
            </text>
            <text x="30" y="39" fontSize="7" fill="currentColor">
              45°
            </text>
          </svg>
        </Figure>

        <Figure formula="V = lwh">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <rect x="10" y="20" width="26" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <polyline points="10,20 18,12 44,12 36,20" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <line x1="36" y1="40" x2="44" y2="32" stroke="currentColor" strokeWidth="1.5" />
            <line x1="44" y1="12" x2="44" y2="32" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </Figure>

        <Figure formula="V = πr²h">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <ellipse cx="26" cy="16" rx="14" ry="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <line x1="12" y1="16" x2="12" y2="38" stroke="currentColor" strokeWidth="1.5" />
            <line x1="40" y1="16" x2="40" y2="38" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 38 A14 5 0 0 0 40 38" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </Figure>

        <Figure formula="V = (4/3)πr³">
          <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden>
            <circle cx="26" cy="26" r="16" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <ellipse cx="26" cy="26" rx="16" ry="5" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 2" />
          </svg>
        </Figure>

        <div className="mt-1 rounded bg-gray-50 p-2 text-xs text-gray-600">
          Aylana 360° = 2π radian · Uchburchak burchaklari yig&apos;indisi 180°
        </div>
      </div>
    </FloatingPanel>
  );
}
