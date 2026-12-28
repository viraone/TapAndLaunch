import { AudioLines, Check, FileText, Film, Image as ImageIcon } from "lucide-react";
import type { SavedFile } from "@/lib/desktop/saved-notice";

function iconFor(extension: string) {
  if (/^\.(mov|mp4|m4v|webm)$/i.test(extension)) return Film;
  if (/^\.(png|jpe?g|gif|webp|heic)$/i.test(extension)) return ImageIcon;
  if (/^\.(mp3|m4a|wav|ogg|aac)$/i.test(extension)) return AudioLines;
  return FileText;
}

/** "Saved to Desktop/…" answers from the Mac helper, drawn as file cards. */
export default function SavedFileCards({ files }: { files: SavedFile[] }) {
  return (
    <div className="flex w-full max-w-[92%] flex-col gap-2">
      {files.map((file, index) => {
        const dot = file.name.lastIndexOf(".");
        const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
        const extension = dot > 0 ? file.name.slice(dot) : "";
        const Icon = iconFor(extension);
        return (
          <div
            key={index}
            className="flex items-center gap-3.5 rounded-3xl bg-gradient-to-r from-emerald-400/[0.16] via-emerald-400/[0.05] to-white/[0.02] p-3 pr-5 ring-1 ring-inset ring-emerald-300/25 shadow-[0_16px_44px_-20px_rgba(52,211,153,0.55)]"
          >
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-emerald-300 to-teal-500 text-emerald-950 shadow-[0_10px_26px_-10px_rgba(52,211,153,0.9)]">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300">
                <Check className="h-3 w-3" strokeWidth={3} /> Saved to your Mac
              </p>
              {/* The extension stays visible when a long name is cut off. */}
              <p className="mt-0.5 flex text-sm font-semibold text-white" title={file.name}>
                <span className="truncate">{stem}</span>
                <span className="shrink-0">{extension}</span>
              </p>
              <p className="truncate text-xs text-neutral-400">{file.folder}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
