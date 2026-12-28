export const VOICE_MAX_SECONDS = 300;

export function pickVoiceMimeType(
  isSupported: (type: string) => boolean,
): string | null {
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (isSupported(type)) {
      return type;
    }
  }
  return null;
}

export function voiceFileType(mimeType: string): string {
  const base = mimeType.split(';')[0].trim().toLowerCase();
  return base === '' ? 'audio/mp4' : base;
}

export function voiceFileName(mimeType: string, now: Date): string {
  const baseType = voiceFileType(mimeType);
  let ext: string;
  if (baseType === 'audio/webm') {
    ext = 'webm';
  } else if (baseType === 'audio/ogg') {
    ext = 'ogg';
  } else {
    ext = 'm4a';
  }
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `voice-message-${hours}${minutes}${seconds}.${ext}`;
}

export function formatVoiceTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
