import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import type { ContactCardBlockConfig } from "@/types/database";
import { linked } from "@/lib/builder/field-link";

type TextField = "title" | "intro" | "button_label" | "handle" | "url" | "audience_title" | "links_title";

const FIELDS: Array<{ key: TextField; label: string; placeholder?: string }> = [
  { key: "title", label: "Title" },
  { key: "intro", label: "Line under the title" },
  { key: "button_label", label: "Message row words" },
  { key: "handle", label: "Handle under them", placeholder: "@yourname" },
  { key: "url", label: "Message row link", placeholder: "https://ig.me/m/yourname" },
  { key: "audience_title", label: "Heading above the show links" },
  { key: "links_title", label: "Heading above the quick links" },
];

export function ContactCardBlockEditor({
  config,
  onChange,
}: {
  config: ContactCardBlockConfig;
  onChange: (config: ContactCardBlockConfig) => void;
}) {
  return (
    <div className="space-y-3">
      {FIELDS.map((field) => (
        <div key={field.key} className="space-y-1">
          <Label htmlFor={`contact-card-${field.key}`}>{field.label}</Label>
          <Input
            id={`contact-card-${field.key}`}
            {...linked(field.key)}
            value={config[field.key] ?? ""}
            placeholder={field.placeholder}
            onChange={(e) => onChange({ ...config, [field.key]: e.target.value })}
          />
        </div>
      ))}
      <p className="text-xs text-muted-foreground">The link must start with https://. Change the quick links by clicking their words on the page.</p>
    </div>
  );
}
