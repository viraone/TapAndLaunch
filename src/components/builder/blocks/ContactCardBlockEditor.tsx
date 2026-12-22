import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import type { ContactCardBlockConfig } from "@/types/database";
import { linked } from "@/lib/builder/field-link";

type TextField = "title" | "intro" | "handle" | "note" | "button_label" | "url" | "links_title";

const FIELDS: Array<{ key: TextField; label: string; placeholder?: string }> = [
  { key: "title", label: "Title" },
  { key: "intro", label: "Line under the title" },
  { key: "handle", label: "Handle", placeholder: "@yourname" },
  { key: "note", label: "Line under the handle" },
  { key: "button_label", label: "Button words" },
  { key: "url", label: "Button link", placeholder: "https://ig.me/m/yourname" },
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
      <p className="text-xs text-muted-foreground">The button link must start with https://. Change the quick links by clicking their words on the page.</p>
    </div>
  );
}
