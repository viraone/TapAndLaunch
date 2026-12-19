export type ClientFlyerJobStatus = "queued" | "running" | "ready_for_audio" | "failed";

export type ClientFlyerCaptionSource = "client" | "flyer";

/** Status of one flyer post staged to the owner's MacBook emulator, attached to its client message. */
export interface FlyerJobView {
  id: string;
  requestId: string;
  fileIndex: number;
  status: ClientFlyerJobStatus;
  showDate: string | null;
  folderPath: string | null;
  flyerFile: string | null;
  captionFile: string | null;
  captionSource: ClientFlyerCaptionSource | null;
  error: string | null;
  updatedAt: string;
}
