// Chunky two-tone sector icons for the landing wall: a light accent body with darker accent
// details, filled shapes only, no outlines. Our own drawings on a 48 x 48 grid.
import type { ReactNode } from "react";

export type SectorName =
  | "metal"
  | "automotive"
  | "textile"
  | "food"
  | "plastics-chemicals"
  | "electrical"
  | "packaging"
  | "industrial-supplies";

/** Light body colour: the accent mixed with white, so it follows the theme token. */
const body = "color-mix(in srgb, var(--color-accent) 42%, white)";
/** Dark detail colour. */
const detail = "var(--color-accent)";

function Icon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

const shapes: Record<SectorName, ReactNode> = {
  // Three stacked sheets, separated by thin white gaps.
  metal: (
    <>
      <path d="M24 26l16 8-16 8-16-8z" fill={body} stroke="white" strokeWidth="2.5" />
      <path d="M24 18l16 8-16 8-16-8z" fill={detail} stroke="white" strokeWidth="2.5" />
      <path d="M24 10l16 8-16 8-16-8z" fill={body} stroke="white" strokeWidth="2.5" />
    </>
  ),
  automotive: (
    <>
      <path d="M13 23l4.2-8.4a3 3 0 0 1 2.7-1.6h8.2a3 3 0 0 1 2.7 1.6L35 23z" fill={body} />
      <rect x="5" y="22" width="38" height="13" rx="5.5" fill={body} />
      <path d="M17.8 22l2.9-5.6h6.6l2.9 5.6z" fill={detail} />
      <rect x="37" y="26" width="4" height="3.4" rx="1.7" fill={detail} />
      <rect x="7" y="26" width="4" height="3.4" rx="1.7" fill={detail} />
      <circle cx="14.5" cy="35.5" r="5" fill={detail} />
      <circle cx="33.5" cy="35.5" r="5" fill={detail} />
    </>
  ),
  textile: (
    <>
      <path
        d="M18 8.5L8 13.5l3 8.5 5-2v18.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V20l5 2 3-8.5-10-5c-1.2 2.8-3.6 4.5-6 4.5s-4.8-1.7-6-4.5z"
        fill={body}
        stroke={body}
        strokeWidth="2.5"
      />
      <path d="M18 8.5c1.2 2.8 3.6 4.5 6 4.5s4.8-1.7 6-4.5" fill="none" stroke={detail} strokeWidth="3" />
      <rect x="26.5" y="22" width="6" height="5.5" rx="1.6" fill={detail} />
    </>
  ),
  food: (
    <>
      <path d="M24 42V16" stroke={detail} strokeWidth="3" />
      <ellipse cx="24" cy="11.5" rx="3.6" ry="6" fill={body} />
      {[19, 26, 33].map((y) => (
        <g key={y}>
          <ellipse cx="19" cy={y} rx="3.6" ry="6.2" transform={`rotate(-38 19 ${y})`} fill={body} />
          <ellipse cx="29" cy={y} rx="3.6" ry="6.2" transform={`rotate(38 29 ${y})`} fill={body} />
        </g>
      ))}
    </>
  ),
  "plastics-chemicals": (
    <>
      <path
        d="M19 8h10v10l10 17a4 4 0 0 1-3.5 6h-23a4 4 0 0 1-3.5-6l10-17z"
        fill={body}
        stroke={body}
        strokeWidth="2"
      />
      <path d="M14.8 29h18.4l4.6 7.6a2.6 2.6 0 0 1-2.2 4H12.4a2.6 2.6 0 0 1-2.2-4z" fill={detail} />
      <rect x="16.5" y="5" width="15" height="5" rx="2.5" fill={detail} />
      <circle cx="21" cy="35" r="1.8" fill={body} />
      <circle cx="27.5" cy="32.5" r="1.3" fill={body} />
    </>
  ),
  electrical: (
    <>
      <rect x="18" y="6" width="3.6" height="11" rx="1.8" fill={detail} />
      <rect x="26.4" y="6" width="3.6" height="11" rx="1.8" fill={detail} />
      <path d="M24 32v3.5c0 4-3 6.5-7 6.5h-5" fill="none" stroke={detail} strokeWidth="3.5" />
      <rect x="13" y="15" width="22" height="18" rx="6" fill={body} />
      <rect x="19" y="22" width="10" height="3.4" rx="1.7" fill={detail} />
    </>
  ),
  packaging: (
    <>
      <rect x="8" y="16" width="32" height="25" rx="4.5" fill={body} />
      <rect x="6" y="9" width="36" height="10" rx="3.5" fill={detail} />
      <rect x="21" y="9" width="6" height="14" rx="1.5" fill="white" opacity="0.9" />
      <rect x="13" y="30" width="10" height="3.4" rx="1.7" fill={detail} />
    </>
  ),
  "industrial-supplies": (
    <>
      <path d="M8 33a16 16 0 0 1 32 0z" fill={body} />
      <rect x="21.5" y="13" width="5" height="15" rx="2.5" fill={detail} />
      <rect x="5" y="31" width="38" height="6.5" rx="3.25" fill={detail} />
    </>
  ),
};

export function SectorIcon({ name, className }: { name: SectorName; className?: string }) {
  return <Icon className={className}>{shapes[name]}</Icon>;
}
