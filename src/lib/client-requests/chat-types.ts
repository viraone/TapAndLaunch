/**
 * The shapes of a client chat message, shared by the server loaders and the two chat screens.
 *
 * This file must stay free of `server-only`: the client components import these types. The server loader in
 * `chat.ts` is what decides which fields are read from the database.
 */

import type { ChangeView } from "./changes-types";
import type { EarlierFlyerCaptionView, FlyerJobView } from "./flyer-types";

/** One file in a chat message, with a short-lived signed URL when it is still in storage. */
export interface ChatFileView {
  name: string;
  type: string;
  size: number;
  /** A short-lived signed URL; null when the file was removed or could not be signed. */
  url: string | null;
}

/** One message in a chat. `client` messages are the client's requests; `owner` messages are the replies. */
export interface ClientChatMessage {
  id: string;
  from: "client" | "owner";
  /** When the client submitted the message, or when the owner's reply was written. */
  at: string;
  body: string;
  files: ChatFileView[];
  /** True when the files were removed after the Mac Studio saved its copy. */
  filesRemoved: boolean;
}

/** A message as the owner sees it: the client message also carries its status and private Qwen note. */
export interface OwnerChatMessage extends ClientChatMessage {
  /** Client messages only. */
  status?: "new" | "done";
  archivedAt?: string | null;
  aiSummary?: string | null;
  aiDraft?: string | null;
  /** Client messages only: the suggested site change, when there is one. */
  change?: ChangeView | null;
  /** Client messages only: Instagram flyer staging jobs queued for this message's images. */
  flyerJobs?: FlyerJobView[];
  /** Client messages only: the newest earlier good flyer caption to offer before queuing a replacement. */
  earlierFlyerCaption?: EarlierFlyerCaptionView | null;
}
