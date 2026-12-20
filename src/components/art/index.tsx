// Original line drawings for the editorial panels, in a light hand-drawn style: thin ink
// lines, mostly unfilled objects, one soft accent disc like a sun, a broken horizon and a
// few small scene details (pines, clouds, birds, a paper plane).
import type { ReactNode } from "react";

function Art({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 200"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`text-ink/75 ${className}`}
    >
      {children}
    </svg>
  );
}

/** The sun: a flat accent tint, strong enough to read on the paper colour. */
const disc = "fill-[color-mix(in_srgb,var(--color-accent)_24%,white)] stroke-none";

/** A horizon drawn in a few strokes with gaps, and a short second line under it. */
function Ground() {
  return <path d="M10 170h98M118 170h114M242 170h68M60 177h44M196 177h30" />;
}

/** A small line pine: a trunk with three pairs of branches. */
function Pine({ x, height = 26 }: { x: number; height?: number }) {
  const top = 170 - height;
  const d = [
    `M${x} 170V${top}`,
    `M${x} ${top + 5}l-4 4M${x} ${top + 5}l4 4`,
    `M${x} ${top + 11}l-5.5 5M${x} ${top + 11}l5.5 5`,
    `M${x} ${top + 17}l-7 6M${x} ${top + 17}l7 6`,
  ].join("");
  return <path d={d} />;
}

/** An open cloud: a flat base line and three soft bumps. */
function Cloud({ x, y }: { x: number; y: number }) {
  return <path d={`M${x} ${y}h34M${x + 5} ${y}a6 6 0 0 1 9-6.5a8.5 8.5 0 0 1 15.5 1.5a5 5 0 0 1 4 5`} />;
}

/** Two small birds in flight. */
function Birds({ x, y }: { x: number; y: number }) {
  return <path d={`M${x} ${y}q3-3 6 0q3-3 6 0M${x + 16} ${y - 7}q2.5-2.5 5 0q2.5-2.5 5 0`} strokeWidth="1.2" />;
}

/** A paper plane with a dotted trail behind it. */
function Plane({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path d={`M${x} ${y}l24-9-7 19-5-7zM${x + 12} ${y + 3}l12-12`} className="fill-white" />
      <path d={`M${x - 34} ${y + 14}c10-2 20-7 30-12`} strokeDasharray="1 5" />
    </g>
  );
}

/** A plant: saw-tooth roof, chimney and a conveyor carrying boxes. */
export function FactoryArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <circle cx="238" cy="64" r="36" className={disc} />
      <Cloud x={84} y={44} />
      <Birds x={146} y={34} />
      <Ground />
      <Pine x={18} height={22} />
      <Pine x={30} height={30} />
      <path d="M44 170V98l32-22v22l32-22v22l32-22v22l32-22v94" className="fill-white" />
      <path d="M196 170V60h14v110" className="fill-white" />
      <path d="M203 52c-7-7 6-11 0-18s6-11 0-18" />
      <rect x="58" y="116" width="18" height="14" rx="3" />
      <rect x="90" y="116" width="18" height="14" rx="3" />
      <rect x="122" y="116" width="18" height="14" rx="3" />
      <path d="M67 116v14M99 116v14M131 116v14" strokeWidth="1" />
      <path d="M132 170v-20a6 6 0 0 1 6-6h10a6 6 0 0 1 6 6v20" />
      <path d="M218 152h86M218 160h86" />
      <circle cx="226" cy="156" r="2" />
      <circle cx="296" cy="156" r="2" />
      <rect x="228" y="130" width="22" height="22" rx="3" className="fill-white" />
      <rect x="258" y="130" width="22" height="22" rx="3" className="fill-white" />
      <path d="M239 130v8M269 130v8" strokeWidth="1" />
    </Art>
  );
}

/** A warehouse with a rolling door, a pallet of boxes and a checked list. */
export function WarehouseArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <circle cx="212" cy="64" r="34" className={disc} />
      <Cloud x={34} y={54} />
      <Birds x={116} y={42} />
      <Ground />
      <Pine x={304} height={24} />
      <path d="M100 170v-66l60-34 60 34v66" className="fill-white" />
      <path d="M90 108l70-40 70 40" />
      <circle cx="160" cy="96" r="7" />
      <rect x="132" y="122" width="56" height="48" rx="4" />
      <path d="M132 134h56M132 146h56M132 158h56" />
      <path d="M36 170v-6h56v6M36 164h56" />
      <rect x="40" y="136" width="24" height="28" rx="3" className="fill-white" />
      <rect x="64" y="136" width="24" height="28" rx="3" className="fill-white" />
      <rect x="52" y="108" width="24" height="28" rx="3" className="fill-white" />
      <path d="M52 136v-8M76 164v-8M64 108v8" strokeWidth="1" />
      <rect x="246" y="114" width="42" height="56" rx="6" className="fill-white" />
      <rect x="258" y="108" width="18" height="10" rx="3" className="fill-white" />
      <path d="M256 136l6 6 12-12M256 156h22" />
    </Art>
  );
}

/** A truck on the road under a clock: the delivery that must not be late. */
export function TruckArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <circle cx="248" cy="58" r="38" className={disc} />
      <circle cx="248" cy="58" r="17" className="fill-white" />
      <path d="M248 47v11l8 6" />
      <Cloud x={64} y={42} />
      <Birds x={150} y={36} />
      <path d="M8 166h120M138 166h174" />
      <path d="M26 180h20M86 180h20M146 180h20M206 180h20M266 180h20" strokeWidth="1" className="opacity-60" />
      <Pine x={290} height={24} />
      <Pine x={302} height={18} />
      <rect x="34" y="86" width="152" height="66" rx="10" className="fill-white" />
      <path d="M54 108h64M54 120h40" />
      <path
        d="M186 104h38a10 10 0 0 1 7.6 3.5l22.8 26.6a10 10 0 0 1 2.6 6.6V146a6 6 0 0 1-6 6h-65z"
        className="fill-white"
      />
      <path d="M200 113h22a5 5 0 0 1 3.7 1.6l11 12a2 2 0 0 1-1.5 3.4H200a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4z" />
      {[72, 102, 226].map((x) => (
        <g key={x}>
          <circle cx={x} cy="158" r="11" className="fill-white" />
          <circle cx={x} cy="158" r="3" />
        </g>
      ))}
    </Art>
  );
}

/** A score card with stars: two earned, one still to earn. */
export function ScoreArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <circle cx="236" cy="56" r="30" className={disc} />
      <Cloud x={20} y={40} />
      <Ground />
      <Pine x={284} height={24} />
      <Pine x={296} height={16} />
      <rect x="64" y="56" width="192" height="92" rx="14" className="fill-white" />
      <path d="M84 136h48" strokeWidth="1" />
      <g className="fill-current text-accent">
        <path d="M104 80l7 14 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2z" />
        <path d="M160 80l7 14 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2z" />
      </g>
      <path d="M216 80l7 14 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2z" />
    </Art>
  );
}

/** A sentence becoming a plan: a speech bubble with a spark, and the request flying out. */
export function RequestArt({ className }: { className?: string }) {
  return (
    <Art className={className}>
      <circle cx="90" cy="70" r="40" className={disc} />
      <Cloud x={14} y={34} />
      <Ground />
      <Plane x={268} y={128} />
      <path
        d="M106 52h138a16 16 0 0 1 16 16v46a16 16 0 0 1-16 16h-90l-22 18a2 2 0 0 1-3.3-1.5V130h-22.7a16 16 0 0 1-16-16V68a16 16 0 0 1 16-16z"
        className="fill-white"
      />
      <path d="M118 76h104M118 92h76M118 108h90" />
      <path d="M266 34v16M258 42h16M282 66v10M277 71h10" />
    </Art>
  );
}
