import type { ReactNode } from "react";
import { CaptionsOff, MonitorPlay, Sparkles, Timer, type LucideIcon } from "lucide-react";
import { TAPE_ROLES, TAPE_ROLE_LABELS } from "@/lib/tape-submissions/validation";

const RULES: Array<{ icon: LucideIcon; text: string }> = [
  { icon: MonitorPlay, text: "YouTube link preferred" },
  { icon: Timer, text: "One set, 5 minutes or longer" },
  { icon: Sparkles, text: "Clear sound and picture" },
  { icon: CaptionsOff, text: "No subtitles" },
];

export const TAPE_HEADING_FONT = { fontFamily: "var(--font-heading, inherit)" };

const FIELD_BASE =
  "w-full rounded-xl border border-foreground/15 bg-foreground/[0.04] px-4 text-lg outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:bg-foreground/[0.07] focus:ring-4 focus:ring-primary/20";

/** 56px tall and 18px text: easy to tap, and phones don't zoom in when a field is focused. */
export const TAPE_INPUT_CLASS = `h-14 ${FIELD_BASE}`;

/** The tape rules, shown before any field so nobody fills the form for a tape that won't be watched. */
export function TapeRulesBox() {
  return (
    <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.04] p-5 @lg:p-7">
      <p className="text-2xl uppercase tracking-wide text-[var(--accent)]" style={TAPE_HEADING_FONT}>
        Before you send
      </p>
      <ul className="mt-4 grid gap-3 @lg:grid-cols-2">
        {RULES.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-3 text-base">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Icon className="size-5" />
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">{"Tapes that miss these likely won't be considered."}</p>
    </div>
  );
}

/** A numbered part of the form: a thin rule, the step number in the app's main colour, and a heading. */
export function TapeSection({ step, title, children }: { step: string; title: string; children?: ReactNode }) {
  return (
    <section className="space-y-5 border-t border-foreground/10 pt-7">
      <h3 className="flex items-baseline gap-3 text-3xl uppercase tracking-wide" style={TAPE_HEADING_FONT}>
        <span className="text-xl tabular-nums text-primary">{step}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Three radio buttons drawn as pills; the checked one fills with the app's main colour. */
export function TapeRoleChoice() {
  return (
    <fieldset>
      <legend className="text-base font-medium">
        {"I'm submitting to"} <span className="text-primary">*</span>
      </legend>
      <div className="mt-3 grid grid-cols-3 gap-2 @lg:gap-3">
        {TAPE_ROLES.map((role) => (
          <label
            key={role}
            className="flex h-14 cursor-pointer items-center justify-center rounded-xl border border-foreground/15 bg-foreground/[0.04] px-2 text-lg font-semibold transition hover:border-foreground/40 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:checked]:shadow-[0_10px_28px_-10px_var(--primary)] has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/30"
          >
            <input type="radio" name="role" value={role} required className="sr-only" />
            {TAPE_ROLE_LABELS[role]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function TapeTextField(props: {
  label: string;
  name: string;
  type?: "text" | "email";
  inputMode?: "text" | "email" | "url";
  required?: boolean;
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  hint?: string;
  multiline?: boolean;
}) {
  const id = `tape-${props.name}`;
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-base font-medium">
        {props.label}
        {props.required && <span className="text-primary"> *</span>}
      </label>
      {props.multiline ? (
        <textarea id={id} name={props.name} rows={4} maxLength={props.maxLength} placeholder={props.placeholder} className={`min-h-32 py-3 ${FIELD_BASE}`} />
      ) : (
        <input
          id={id}
          name={props.name}
          type={props.type ?? "text"}
          inputMode={props.inputMode}
          required={props.required}
          placeholder={props.placeholder}
          autoComplete={props.autoComplete}
          maxLength={props.maxLength}
          className={TAPE_INPUT_CLASS}
        />
      )}
      {props.hint && <p className="text-sm text-muted-foreground">{props.hint}</p>}
    </div>
  );
}
