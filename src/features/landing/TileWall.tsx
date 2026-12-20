"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";
import { copy, departments } from "./messages";
import { SectorIcon } from "./SectorIcons";

// Offset the second row so the same sector never sits directly below itself.
const rows = [departments, [...departments.slice(3), ...departments.slice(0, 3)]];

const tileClass = [
  "grid aspect-[4/3] w-(--tile) place-items-center",
  "rounded-[calc(var(--tile)*0.16)] border border-line bg-white",
].join(" ");

export function TileWall() {
  const [paused, setPaused] = useState(false);
  return (
    <div className="relative mx-auto max-w-[112rem] pt-4">
      <div aria-hidden className="landing-wall" data-paused={paused}>
        {rows.map((row, i) => (
          <div key={i} className="landing-track">
            {[...row, ...row].map(({ name, label }, index) => (
              <div key={index} title={label} className={tileClass}>
                <SectorIcon name={name} className="h-[68%] w-auto" />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-end px-4 motion-reduce:hidden sm:px-8">
        <button
          type="button"
          aria-label={paused ? copy.play : copy.pause}
          onClick={() => setPaused(!paused)}
          className="grid size-8 cursor-pointer place-items-center rounded-full text-muted transition-colors
            hover:bg-ink/5 hover:text-ink"
        >
          {paused ? <Play aria-hidden size={14} /> : <Pause aria-hidden size={14} />}
        </button>
      </div>
    </div>
  );
}
