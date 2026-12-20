export type ClientFlyerJobStatus = "scanned" | "queued" | "running" | "ready_for_audio" | "failed";

export type ClientFlyerCaptionSource = "client" | "flyer";

export type ClientFlyerCaptionChoice = "reuse" | "add_names" | "new";

/** Earlier good caption available for a replacement flyer of the same show. */
export interface EarlierFlyerCaptionView {
  jobId: string;
  showDate: string;
  captionText: string;
  addedNames: string[];
  suggestedCaption: string | null;
}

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
  captionText: string | null;
  replacesJobId: string | null;
  captionChoice: ClientFlyerCaptionChoice | null;
  addedNames: string[];
  suggestedCaption: string | null;
  error: string | null;
  updatedAt: string;
  isFlyer?: boolean | null;
  scannedAt?: string | null;
  scanAttempts?: number;
  scanError?: string | null;
  headliners?: string[];
  features?: string[];
}
