"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Bookmark, Check } from "lucide-react";
import { getPlaceholderKind } from "@/lib/client-requests/deepseek-reply";

export interface PlaceholderFillBarProps {
  placeholders: string[];
  onApply: (placeholder: string, value: string) => void;
  onSelect: (placeholder: string) => void;
  disabled?: boolean;
}

export function PlaceholderFillBar({
  placeholders,
  onApply,
  onSelect,
  disabled,
}: PlaceholderFillBarProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [savedEmail, setSavedEmail] = useState<string>("");
  const [savedPhone, setSavedPhone] = useState<string>("");
  const [justSaved, setJustSaved] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const email = window.localStorage.getItem("tl:owner-contact-email") ?? "";
        const phone = window.localStorage.getItem("tl:owner-contact-phone") ?? "";
        setSavedEmail(email);
        setSavedPhone(phone);
      } catch {
        // ignore SSR / storage errors
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const applyValue = (ph: string, value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onApply(ph, trimmed);
    setValues((prev) => ({ ...prev, [ph]: "" }));
  };

  const saveValue = (ph: string, value: string, kind: "email" | "phone") => {
    const trimmed = value.trim();
    if (!trimmed) return;
    try {
      if (kind === "email") {
        window.localStorage.setItem("tl:owner-contact-email", trimmed);
        setSavedEmail(trimmed);
      } else {
        window.localStorage.setItem("tl:owner-contact-phone", trimmed);
        setSavedPhone(trimmed);
      }
      setJustSaved(ph);
      setTimeout(() => setJustSaved((cur) => (cur === ph ? null : cur)), 1500);
    } catch {
      // ignore storage errors
    }
  };

  if (placeholders.length === 0) return null;

  return (
    <div className="mt-3.5 rounded-2xl bg-amber-500/15 p-3 ring-1 ring-amber-400/40">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
        <span className="text-xs font-semibold text-amber-100">Fill in before sending</span>
      </div>

      {placeholders.map((ph) => {
        const kind = getPlaceholderKind(ph);
        const lower = ph.toLowerCase();
        const showEmailSaved = kind === "email" && Boolean(savedEmail);
        const showPhoneSaved =
          (kind === "phone" || (lower.includes("email") && /\b(number|phone)\b/.test(lower))) &&
          Boolean(savedPhone);
        const trimmed = (values[ph] ?? "").trim();
        const canSave =
          (kind === "email" || kind === "phone") &&
          trimmed.length > 0 &&
          trimmed !== (kind === "email" ? savedEmail : savedPhone);

        return (
          <div key={ph} className="mt-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelect(ph)}
                className="min-h-11 shrink-0 rounded-md bg-amber-400/20 px-2 py-0.5 text-xs font-semibold text-amber-100 hover:bg-amber-400/35"
              >
                {ph}
              </button>
              <input
                type="text"
                value={values[ph] ?? ""}
                onChange={(e) => setValues((prev) => ({ ...prev, [ph]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    applyValue(ph, values[ph] ?? "");
                  }
                }}
                placeholder={ph}
                disabled={disabled}
                className="min-h-11 min-w-0 flex-1 rounded-xl bg-black/40 px-3 text-sm text-white outline-none ring-1 ring-amber-300/30 placeholder:text-amber-100/60 focus:ring-amber-300"
              />
              <button
                type="button"
                onClick={() => applyValue(ph, values[ph] ?? "")}
                disabled={disabled || !trimmed}
                className="min-h-11 shrink-0 rounded-xl bg-amber-300 px-3 text-xs font-semibold text-neutral-950 hover:bg-amber-200 disabled:opacity-40"
              >
                Apply
              </button>
            </div>

            {(showEmailSaved || showPhoneSaved || canSave) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {showEmailSaved && (
                  <button
                    type="button"
                    onClick={() => onApply(ph, savedEmail)}
                    className="min-h-11 rounded-md bg-black/30 px-2 text-xs text-amber-100 hover:bg-black/50"
                  >
                    Use {savedEmail}
                  </button>
                )}
                {showPhoneSaved && (
                  <button
                    type="button"
                    onClick={() => onApply(ph, savedPhone)}
                    className="min-h-11 rounded-md bg-black/30 px-2 text-xs text-amber-100 hover:bg-black/50"
                  >
                    Use {savedPhone}
                  </button>
                )}
                {canSave && (
                  <button
                    type="button"
                    onClick={() => saveValue(ph, trimmed, kind as "email" | "phone")}
                    className="min-h-11 rounded-md bg-black/30 px-2 text-xs text-amber-100 hover:bg-black/50"
                  >
                    {justSaved === ph ? (
                      <span className="flex items-center gap-1">
                        <Check className="h-3 w-3" /> Saved
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <Bookmark className="h-3 w-3" /> Save
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
