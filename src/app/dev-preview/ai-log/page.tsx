import { notFound } from "next/navigation";
import { AiLogList } from "@/components/pwa-runtime/AiLogPanel";
import type { AiLogEntry } from "@/lib/openmic/ai-log-view";

const SAMPLE: AiLogEntry[] = [
  {
    id: -1,
    who: "Google Sheet",
    at: "2026-12-25T07:53:00Z",
    asked: "Noah Nguyen (row 8): email changed from noah@example.com to Noah Nguyen\nNoah Nguyen (row 8): slot type changed from First Available to Noah Nguyen\nAdded Sam Example (row 9)",
    answer: "",
    kind: "sheet",
  },
  {
    id: 1,
    who: "Noah",
    at: "2026-12-25T07:52:00Z",
    asked: "move Dana to 4",
    answer: "Done. Dana is now #4.",
    kind: "change",
  },
  {
    id: 2,
    who: "Viradeth",
    at: "2026-12-25T04:40:00Z",
    asked: "add Sam after Ken",
    answer: "Sam is already on the sheet.",
    kind: "not-changed",
  },
  {
    id: 3,
    who: "Nick",
    at: "2026-12-25T04:06:00Z",
    asked: "swap Ali and Quincy",
    answer: "The AI didn't answer. Try again.",
    kind: "failed",
  },
  {
    id: 4,
    who: "Noah",
    at: "2026-12-24T21:56:00Z",
    asked: "who is closing tonight?",
    answer: "Ahmed closes the show.",
    kind: "question",
  },
];

export default function AiLogPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="dark mx-auto min-h-screen max-w-md bg-background p-4 text-foreground">
      <AiLogList entries={SAMPLE} />
    </main>
  );
}
