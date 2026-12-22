import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import type { TapeSubmissionBlockConfig } from "@/types/database";
import { linked } from "@/lib/builder/field-link";

export function TapeSubmissionBlockEditor({
  config,
  onChange,
}: {
  config: TapeSubmissionBlockConfig;
  onChange: (config: TapeSubmissionBlockConfig) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="tape-title">Title</Label>
        <Input id="tape-title" {...linked("title")} value={config.title ?? ""} onChange={(e) => onChange({ ...config, title: e.target.value })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="tape-intro">Line under the title</Label>
        <Input id="tape-intro" {...linked("intro")} value={config.intro ?? ""} onChange={(e) => onChange({ ...config, intro: e.target.value })} />
      </div>
      <p className="text-xs text-muted-foreground">Each tape is emailed to the addresses set up for this app. Ask TapAndLaunch to change them.</p>
    </div>
  );
}
