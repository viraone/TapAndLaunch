/**
 * The shapes of a suggested site change, shared by the server code and the owner's chat screen.
 *
 * This file must stay free of `server-only`: the client components import these types.
 */

export type ClientChangeStatus =
  | "proposed"
  | "needs_code"
  | "applied"
  | "checked"
  | "check_failed"
  | "dismissed"
  | "undone";

/** One piece of text on the site that a suggestion is allowed to change. */
export interface EditTarget {
  /**
   * `block:<blockId>:<field>`, `theme.announcement.text`, `theme.header_title`, `theme.header_tagline`,
   * `theme.footer.text` or `theme.header_banner.<label|title|sub|button>`.
   */
  key: string;
  /** What the owner (and Qwen) read, e.g. "Big banner headline (Home page)". */
  label: string;
  /** The word used in the client's "Done!" message, e.g. "banner". */
  short: string;
  /** The page to open for the live check. "" is the home page. */
  pagePath: string;
  current: string;
  max: number;
}

/** One stored edit: what the field said when Qwen suggested it, and what it would say. */
export interface ChangeEdit {
  key: string;
  label: string;
  short: string;
  pagePath: string;
  before: string;
  after: string;
  /** Top bar only: whether it was switched on before, so Undo can put that back. */
  wasEnabled?: boolean;
}

/** The suggestion as the owner's chat shows it. The client never receives this. */
export interface ChangeView {
  id: string;
  requestId: string;
  status: ClientChangeStatus;
  edits: { label: string; before: string; after: string }[];
  /** True when the screenshot is of the private preview, not a public page. */
  preview: boolean;
  /** A short-lived signed URL for the check screenshot, or null. */
  screenshotUrl: string | null;
}

export type ChangeAction = "approve" | "dismiss" | "undo" | "retry";
