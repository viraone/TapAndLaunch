const STARTERS = [
  { label: "📅 Add or change an event", text: "I'd like to add or change an event: " },
  { label: "🖼️ Change a photo or words", text: "I'd like to change a photo or some words: " },
  { label: "🛠️ Something's broken", text: "Something's broken: " },
];

export function QuickStarters({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="mb-2">
      <p className="text-xs text-neutral-400">Need something? Tap to start your message</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {STARTERS.map((starter) => (
          <button
            key={starter.label}
            type="button"
            onClick={() => onPick(starter.text)}
            className="min-h-11 rounded-full bg-violet-500/10 px-4 text-sm text-neutral-100 ring-1 ring-violet-400/30 transition hover:bg-violet-500/20 active:scale-95"
          >
            {starter.label}
          </button>
        ))}
      </div>
    </div>
  );
}
