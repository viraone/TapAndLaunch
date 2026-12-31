import type { CSSProperties } from "react";
import type { BoardRow } from "@/lib/openmic/tv-board";

// Sizes are in cqh/cqw of the board (drawn for 1920x1080), so it fits any screen.
const COLUMNS = "grid grid-cols-[5cqw_1fr_9.9cqw_13.5cqw_29.2cqw] items-center px-[1.56cqw]";

/** A full row's height and text size in cqh; more comics than fit at this height shrink both together. */
const ROW_HEIGHT = 6.48;
const ROW_TEXT = 3.15;
const ROW_GAP = 0.65;
const LIST_HEIGHT = 78;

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
function InstagramLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-[2.8cqh] w-[2.8cqh] shrink-0" aria-hidden="true">
      <defs>
        <radialGradient id="tv-board-instagram" cx="30%" cy="107%" r="150%">
          <stop offset="0%" stopColor="#fdf497" />
          <stop offset="5%" stopColor="#fdf497" />
          <stop offset="45%" stopColor="#fd5949" />
          <stop offset="60%" stopColor="#d6249f" />
          <stop offset="90%" stopColor="#285aeb" />
        </radialGradient>
      </defs>
      <rect x="0.5" y="0.5" width="23" height="23" rx="6.5" fill="url(#tv-board-instagram)" />
      <rect x="4.5" y="4.5" width="15" height="15" rx="4.5" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3.6" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16.4" cy="7.6" r="1.15" fill="#fff" />
    </svg>
  );
}

/** The small outline mark beside each handle. */
function HandleMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-[1em] w-[1em] shrink-0 opacity-55" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5.5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function TvLineupBoard({ rows, time, overline }: { rows: BoardRow[]; time?: string; overline?: string }) {
  const height = Math.min(ROW_HEIGHT, LIST_HEIGHT / Math.max(rows.length, 1) - ROW_GAP);
  const text = (ROW_TEXT * height) / ROW_HEIGHT;
  const [clock, meridiem] = (time ?? "").split(/\s+/);
  return (
    <div className="h-full w-full overflow-hidden bg-[#06070c] bg-[radial-gradient(ellipse_68%_57%_at_8%_-12%,rgba(45,88,230,.62),transparent_62%),radial-gradient(ellipse_47%_46%_at_105%_110%,rgba(45,88,230,.25),transparent_60%)] text-white tabular-nums [container-type:size]">
      <div className="flex h-full flex-col whitespace-nowrap px-[2.92cqw]">
        <header className="flex h-[16.3cqh] shrink-0 items-center justify-between">
          <div>
            {overline ? <p className="mb-[0.93cqh] text-[1.94cqh] font-bold uppercase leading-none tracking-[0.34em] text-[#93abff]">{overline}</p> : null}
            <h1 className="text-[6.85cqh] font-extrabold leading-none tracking-[-0.025em]">Tonight’s Lineup</h1>
          </div>
          {clock ? (
            <p className="text-[7.8cqh] font-light leading-none tracking-[-0.03em]">
              {clock}
              {meridiem ? <span className="ml-[0.6cqw] text-[3.3cqh] font-semibold tracking-[0.06em] text-[#93abff]">{meridiem}</span> : null}
            </p>
          ) : null}
        </header>
        <div className={`${COLUMNS} h-[4.1cqh] shrink-0 text-[1.67cqh] font-bold uppercase tracking-[0.28em] text-white/40`}>
          <div />
          <div>Name</div>
          <div>Set</div>
          <div>Time</div>
          <div className="flex items-center gap-[0.6cqw]">
            <InstagramLogo />Instagram
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="p-[4cqh] text-[4cqh] text-white/70">No lineup posted yet.</p>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col" style={{ gap: `${ROW_GAP}cqh` }}>
            {rows.map((row, i) => {
              const tone = ROW_TONE[row.state];
              const handle = (row.instagram ?? "").replace(/^@/, "");
              return (
                <div
                  key={`${i}-${row.name}`}
                  data-state={row.state}
                  className={`${COLUMNS} shrink-0 rounded-[1.85cqh] border font-semibold leading-none`}
                  style={{ ...ROW_STYLE[row.state], height: `${height.toFixed(2)}cqh`, fontSize: `${text.toFixed(2)}cqh` }}
                >
                  <div className={`text-[0.59em] font-bold ${tone.number}`}>{String(i + 1).padStart(2, "0")}</div>
                  <div className="flex min-w-0 items-center gap-[1.1cqw]">
                    <span className={`truncate py-[0.2em] ${tone.name}`} style={{ fontSize: fit(row.name, 1, 23) }}>{row.name}</span>
                    {tone.tag ? <span className={`rounded-full px-[0.9em] py-[0.5em] text-[0.47em] font-extrabold uppercase tracking-[0.18em] ${tone.tagColor}`}>{tone.tag}</span> : null}
                  </div>
                  <div className="text-[0.79em] font-medium text-white/60">{row.set}</div>
                  <div className={`font-bold ${tone.time}`}>{row.time.replace(/\s*[AP]M$/i, "")}</div>
                  <div className="min-w-0 font-medium text-white/80">
                    {handle ? (
                      <span className="flex items-center gap-[0.45em]" style={{ fontSize: fit(handle, 0.82, 26) }}>
                        <HandleMark />
                        <span className="truncate py-[0.2em]">{handle}</span>
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
