import { useId, type CSSProperties } from "react";
import type { BoardRow } from "@/lib/openmic/tv-board";

// Sizes are in cqh/cqw of the board (drawn for 1920x1080), so it fits any screen.
const COLUMNS = "grid grid-cols-[3.2cqw_minmax(0,1fr)_5.4cqw_8.6cqw] items-center gap-x-[0.7cqw] px-[0.9cqw]";

/** A longer lineup goes in two columns, so the room can read it: rows get twice the height. */
const ONE_COLUMN = 9;
/** A full row's height and name size in cqh; more comics than fit at this height shrink both together. */
const ROW_HEIGHT = 8.82;
const ROW_TEXT = 4.5;
const ROW_GAP = 0.45;
const LIST_HEIGHT = 83.5;

const ROW_STYLE: Record<BoardRow["state"], CSSProperties> = {
  performing: { background: "linear-gradient(90deg,rgba(34,197,94,.42),rgba(34,197,94,.08))", borderColor: "rgba(74,222,128,.75)", boxShadow: "0 0 4.3cqh rgba(34,197,94,.34)" },
  deck: { background: "linear-gradient(90deg,rgba(250,204,21,.27),rgba(250,204,21,.04))", borderColor: "rgba(251,191,36,.6)", boxShadow: "0 0 3.1cqh rgba(250,204,21,.16)" },
  done: { background: "linear-gradient(180deg,rgba(255,255,255,.065),rgba(255,255,255,.028))", borderColor: "rgba(255,255,255,.075)", opacity: 0.3 },
  waiting: { background: "linear-gradient(180deg,rgba(255,255,255,.065),rgba(255,255,255,.028))", borderColor: "rgba(255,255,255,.075)" },
};

const ROW_TONE: Record<BoardRow["state"], { number: string; name: string; time: string; tag: string | null; tagColor: string }> = {
  performing: { number: "text-[#6ee7a0]", name: "text-[#6ee7a0]", time: "text-[#6ee7a0]", tag: "On stage", tagColor: "bg-[#4ade80] text-[#04210f]" },
  deck: { number: "text-[#fbbf24]", name: "text-[#fbbf24]", time: "text-[#fbbf24]", tag: "On deck", tagColor: "bg-[#fbbf24] text-[#2a1c00]" },
  done: { number: "text-white/30", name: "text-white", time: "text-[#fbbf24]", tag: null, tagColor: "" },
  waiting: { number: "text-white/30", name: "text-white", time: "text-[#fbbf24]", tag: null, tagColor: "" },
};

/** `size` em of the row's text, smaller when the text is too long for `room` cqw, so it stays on one line. */
function fit(text: string, size: number, room: number): string {
  return `min(${size}em, ${(room / Math.max(text.length * 0.58, 1)).toFixed(2)}cqw)`;
}

/** Instagram's logo in its own colors. */
function InstagramLogo({ className }: { className: string }) {
  const gradientId = useId();
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
      <defs>
        <radialGradient id={gradientId} cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#fdf497" />
          <stop offset="5%" stopColor="#fdf497" />
          <stop offset="45%" stopColor="#fd5949" />
          <stop offset="60%" stopColor="#d6249f" />
          <stop offset="90%" stopColor="#285aeb" />
        </radialGradient>
      </defs>
      <rect x="0.5" y="0.5" width="23" height="23" rx="6.5" fill={`url(#${gradientId})`} />
      <rect x="4.5" y="4.5" width="15" height="15" rx="4.5" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3.6" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16.4" cy="7.6" r="1.15" fill="#fff" />
    </svg>
  );
}

export function TvLineupBoard({ rows, time }: { rows: BoardRow[]; time?: string }) {
  const columns = rows.length > ONE_COLUMN ? 2 : 1;
  const perColumn = Math.max(Math.ceil(rows.length / columns), 1);
  const height = Math.min(ROW_HEIGHT, LIST_HEIGHT / perColumn - ROW_GAP);
  const text = (ROW_TEXT * height) / ROW_HEIGHT;
  const room = columns === 2 ? 26 : 70;
  const [clock, meridiem] = (time ?? "").split(/\s+/);
  const slots = Array.from({ length: columns }, (_, c) => rows.slice(c * perColumn, (c + 1) * perColumn));
  const split = columns === 2 ? "grid grid-cols-2 gap-x-[1.2cqw]" : "grid grid-cols-1";
  return (
    <div className="h-full w-full overflow-hidden bg-[#06070c] bg-[radial-gradient(ellipse_68%_57%_at_8%_-12%,rgba(45,88,230,.62),transparent_62%),radial-gradient(ellipse_47%_46%_at_105%_110%,rgba(45,88,230,.25),transparent_60%)] text-white tabular-nums [container-type:size]">
      <div className="flex h-full flex-col whitespace-nowrap px-[1.4cqw]">
        <header className="flex h-[11.5cqh] shrink-0 items-center justify-between px-[0.9cqw]">
          <h1 className="text-[7.6cqh] font-extrabold leading-none tracking-[-0.025em]">Tonight’s Lineup</h1>
          {clock ? (
            <p className="text-[8.4cqh] font-light leading-none tracking-[-0.03em]">
              {clock}
              {meridiem ? <span className="ml-[0.6cqw] text-[3.6cqh] font-semibold tracking-[0.06em] text-[#93abff]">{meridiem}</span> : null}
            </p>
          ) : null}
        </header>
        <div className={`${split} h-[3.8cqh] shrink-0 text-[2.5cqh] font-bold uppercase tracking-[0.2em] text-white/85`}>
          {slots.map((_, c) => (
            <div key={c} className={COLUMNS}>
              <div />
              <div className="flex gap-[1.4cqw]">
                <span>Name</span>
                <span className="text-white/50">Follow us</span>
              </div>
              <div className="text-right">Set</div>
              <div className="text-right">Time</div>
            </div>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className="p-[4cqh] text-[4cqh] text-white/70">No lineup posted yet.</p>
        ) : (
          <div className={`${split} min-h-0 flex-1 content-start`}>
            {slots.map((slot, c) => (
              <div key={c} className="flex min-w-0 flex-col" style={{ gap: `${ROW_GAP}cqh` }}>
                {slot.map((row, j) => {
                  const i = c * perColumn + j;
                  const tone = ROW_TONE[row.state];
                  const handle = (row.instagram ?? "").replace(/^@/, "");
                  return (
                    <div
                      key={`${i}-${row.name}`}
                      data-state={row.state}
                      className={`${COLUMNS} shrink-0 rounded-[1.85cqh] border font-semibold leading-none`}
                      style={{ ...ROW_STYLE[row.state], height: `${height.toFixed(2)}cqh`, fontSize: `${text.toFixed(2)}cqh` }}
                    >
                      <div className={`text-[0.52em] font-bold ${tone.number}`}>{String(i + 1).padStart(2, "0")}</div>
                      <div className="flex min-w-0 flex-col">
                        <div className="flex min-w-0 items-center gap-[0.8cqw]">
                          <span className={`truncate leading-[1.12] ${tone.name}`} style={{ fontSize: fit(row.name, 1, tone.tag ? room - 7.5 : room) }}>{row.name}</span>
                          {tone.tag ? <span className={`rounded-full px-[0.7em] py-[0.35em] text-[0.42em] font-extrabold uppercase tracking-[0.14em] ${tone.tagColor}`}>{tone.tag}</span> : null}
                        </div>
                        {handle ? (
                          <span className="flex min-w-0 items-center gap-[0.35em] font-medium text-white/85" style={{ fontSize: fit(handle, 0.7, room - 2) }}>
                            <InstagramLogo className="h-[0.95em] w-[0.95em]" />
                            <span className="truncate leading-[1.12]">{handle}</span>
                          </span>
                        ) : null}
                      </div>
                      <div className="text-right text-[0.62em] font-medium text-white/65">{row.set}</div>
                      <div className={`text-right text-[1.12em] font-bold ${tone.time}`}>{row.time.replace(/\s*[AP]M$/i, "")}</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
