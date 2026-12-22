import { TAPE_ROLES, TAPE_ROLE_LABELS } from "@/lib/tape-submissions/validation";

const RULES = ["YouTube link preferred", "One set, 5 minutes or longer", "Clear sound and picture", "No subtitles"];

/** 44px tall and 16px text, so phones don't zoom in when a field is tapped. */
export const TAPE_INPUT_CLASS = "min-h-11 w-full rounded-md border border-foreground/25 bg-transparent px-3 py-2 text-base placeholder:text-muted-foreground";

/** The tape rules, shown before any field so nobody fills the form for a tape that won't be watched. */
export function TapeRulesBox() {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-lg font-semibold uppercase tracking-wide" style={{ fontFamily: "var(--font-heading, inherit)" }}>
        Before you send
      </p>
      <ul className="mt-2 space-y-1 text-sm">
        {RULES.map((rule) => (
          <li key={rule} className="flex gap-2">
            <span aria-hidden="true" className="text-primary">
              ✓
            </span>
            <span>{rule}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">{"Tapes that miss these likely won't be considered."}</p>
    </div>
  );
}

/** Three radio buttons drawn as pills; the checked one fills with the app's main colour. */
export function TapeRoleChoice() {
  return (
    <fieldset>
      <legend className="text-sm font-medium">
        {"I'm submitting to"} <span className="text-destructive">*</span>
      </legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {TAPE_ROLES.map((role) => (
          <label
            key={role}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-foreground/25 px-2 text-sm font-medium has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary"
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
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">
        {props.label}
        {props.required && <span className="text-destructive"> *</span>}
      </label>
      {props.multiline ? (
        <textarea id={id} name={props.name} rows={3} maxLength={props.maxLength} placeholder={props.placeholder} className={TAPE_INPUT_CLASS} />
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
      {props.hint && <p className="text-xs text-muted-foreground">{props.hint}</p>}
    </div>
  );
}
