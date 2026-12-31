import type { ReactNode } from "react";
import type { BoardRow } from "@/lib/openmic/tv-board";

const COLUMNS = "grid grid-cols-[38%_11%_18%_33%]";
const CELL = "flex h-full min-w-0 items-center overflow-hidden whitespace-nowrap border-r border-white/15 px-[1.2cqw] last:border-r-0";

const ROW_TONE: Record<BoardRow["state"], { row: string; name: string; time: string }> = {
  performing: { row: "bg-[#16a34a]/25", name: "text-[#4ade80]", time: "text-[#4ade80]" },
  deck: { row: "bg-[#facc15]/15", name: "text-[#fbbf24]", time: "text-[#fbbf24]" },
  done: { row: "opacity-35", name: "text-white", time: "text-white" },
  waiting: { row: "", name: "text-white", time: "text-[#fbbf24]" },
};

/** Font size in the row's size, smaller when the text is too long for `room` cqw, so it stays on one line. */
function fit(text: string, size: number, room: number): string {
  return `min(${size.toFixed(2)}cqh, ${(room / Math.max(text.length * 0.64, 1)).toFixed(2)}cqw)`;
}

export function TvLineupBoard({ rows, clock }: { rows: BoardRow[]; clock?: ReactNode }) {
  const size = Math.min(6.5, 50 / Math.max(rows.length, 1));
  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#111319] text-white [container-type:size]">
      <div className="flex h-[13cqh] shrink-0 items-center justify-between bg-[#1e3a9f] px-[2cqw]">
        <h1 className="text-[7cqh] font-bold leading-none">Lineup Information</h1>
        {clock}
      </div>
      <div className={`${COLUMNS} h-[7cqh] shrink-0 border-b border-white/25 text-[3.4cqh] font-semibold uppercase text-white/70`}>
        <div className={CELL}>Name</div>
        <div className={CELL}>Set</div>
        <div className={CELL}>Time</div>
        <div className={CELL}>Instagram</div>
      </div>
      {rows.length === 0 ? (
        <p className="p-[4cqh] text-[4cqh] text-white/70">No lineup posted yet.</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {rows.map((row, i) => {
            const tone = ROW_TONE[row.state];
            return (
              <div key={`${i}-${row.name}`} data-state={row.state} className={`${COLUMNS} max-h-[11cqh] min-h-0 flex-1 border-b border-white/15 font-semibold uppercase leading-none ${tone.row}`}>
                <div className={`${CELL} ${tone.name}`} style={{ fontSize: fit(row.name, size, 34) }}>{row.name}</div>
                <div className={CELL} style={{ fontSize: `${size.toFixed(2)}cqh` }}>{row.set}</div>
                <div className={`${CELL} ${tone.time}`} style={{ fontSize: `${size.toFixed(2)}cqh` }}>{row.time}</div>
                <div className={`${CELL} normal-case`} style={{ fontSize: fit(row.instagram ?? "", size, 29) }}>{row.instagram ?? ""}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
