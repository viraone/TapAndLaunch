import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import type { ShowCardsBlockConfig } from "@/types/database";
import { linked } from "@/lib/builder/field-link";

type ShowField = keyof NonNullable<ShowCardsBlockConfig["shows"]>[number];

const SHOW_FIELDS: Array<{ key: ShowField; label: string; placeholder?: string }> = [
  { key: "tag", label: "Night", placeholder: "Every Friday" },
  { key: "time", label: "Time", placeholder: "7–9 PM" },
  { key: "name", label: "Name" },
  { key: "text", label: "What happens" },
  { key: "button_label", label: "Button words" },
  { key: "url", label: "Button link", placeholder: "https://" },
  { key: "note", label: "Note under the card" },
];

export function ShowCardsBlockEditor({
  config,
  onChange,
}: {
  config: ShowCardsBlockConfig;
  onChange: (config: ShowCardsBlockConfig) => void;
}) {
  function setShow(i: number, field: ShowField, value: string) {
    onChange({
      ...config,
      shows: (config.shows ?? []).map((show, j) => (j === i ? { ...show, [field]: value } : show)),
    });
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="show-cards-title">Title</Label>
        <Input
          id="show-cards-title"
          {...linked("title")}
          value={config.title ?? ""}
          onChange={(e) => onChange({ ...config, title: e.target.value })}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="show-cards-intro">Line under the title</Label>
        <Input
          id="show-cards-intro"
          {...linked("intro")}
          value={config.intro ?? ""}
          onChange={(e) => onChange({ ...config, intro: e.target.value })}
        />
      </div>
      {(config.shows ?? []).map((show, i) => (
        <div key={i} className="space-y-3">
          <p className="text-sm font-semibold">Show {i + 1}</p>
          {SHOW_FIELDS.map((field) => (
            <div key={field.key} className="space-y-1">
              <Label htmlFor={`show-cards-${i}-${field.key}`}>{field.label}</Label>
              <Input
                id={`show-cards-${i}-${field.key}`}
                value={show[field.key] ?? ""}
                placeholder={field.placeholder}
                onChange={(e) => setShow(i, field.key, e.target.value)}
              />
            </div>
          ))}
          <button
            type="button"
            className="min-h-11 text-sm text-destructive"
            onClick={() =>
              onChange({
                ...config,
                shows: (config.shows ?? []).filter((_, j) => j !== i),
              })
            }
          >
            Remove show
          </button>
        </div>
      ))}
      <button
        type="button"
        className="min-h-11 rounded-md border px-3 text-sm"
        onClick={() => onChange({ ...config, shows: [...(config.shows ?? []), {}] })}
      >
        Add a show
      </button>
      <p className="text-xs text-muted-foreground">
        The button link must start with https://. A card shows no button on the live page unless it has both button
        words and a link.
      </p>
    </div>
  );
}
