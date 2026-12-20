import { departments } from "./messages";
import { SectorIcon } from "./SectorIcons";

// Offset the second row so the same sector never sits directly below itself.
const rows = [departments, [...departments.slice(3), ...departments.slice(0, 3)]];

const tileClass = [
  "grid aspect-[4/3] w-(--tile) place-items-center",
  "rounded-[calc(var(--tile)*0.16)] border border-line bg-white",
].join(" ");

export function TileWall() {
  return (
    <div className="relative mx-auto max-w-[112rem] pt-4">
      <div aria-hidden className="landing-wall">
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
    </div>
  );
}
