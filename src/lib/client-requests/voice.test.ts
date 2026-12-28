import { describe, it, expect } from 'vitest';
import {
  VOICE_MAX_SECONDS,
  pickVoiceMimeType,
  voiceFileType,
  voiceFileName,
  formatVoiceTime,
} from './voice';

describe('VOICE_MAX_SECONDS', () => {
  it('is 300', () => {
    expect(VOICE_MAX_SECONDS).toBe(300);
  });
});

describe('pickVoiceMimeType', () => {
  it('returns audio/mp4 when it is supported', () => {
    const result = pickVoiceMimeType((type) => type === 'audio/mp4');
    expect(result).toBe('audio/mp4');
  });

  it('falls through to audio/webm;codecs=opus when mp4 is not supported', () => {
    const result = pickVoiceMimeType(
      (type) => type === 'audio/webm;codecs=opus',
    );
    expect(result).toBe('audio/webm;codecs=opus');
  });

  it('falls through to audio/webm when earlier types are not supported', () => {
    const result = pickVoiceMimeType((type) => type === 'audio/webm');
    expect(result).toBe('audio/webm');
  });

  it('falls through to audio/ogg;codecs=opus when earlier types are not supported', () => {
    const result = pickVoiceMimeType(
      (type) => type === 'audio/ogg;codecs=opus',
    );
    expect(result).toBe('audio/ogg;codecs=opus');
  });

  it('returns null when nothing is supported', () => {
    const result = pickVoiceMimeType(() => false);
    expect(result).toBeNull();
  });
});

describe('voiceFileType', () => {
  it('returns the part before the semicolon', () => {
    expect(voiceFileType('audio/webm;codecs=opus')).toBe('audio/webm');
  });

  it('returns the full type when there is no semicolon', () => {
    expect(voiceFileType('audio/mp4')).toBe('audio/mp4');
  });

  it('lowercases the result', () => {
    expect(voiceFileType('Audio/MP4')).toBe('audio/mp4');
  });

  it('returns audio/mp4 for an empty string', () => {
    expect(voiceFileType('')).toBe('audio/mp4');
  });
});

describe('voiceFileName', () => {
  it('produces m4a extension for audio/mp4', () => {
    const now = new Date(2024, 0, 1, 9, 5, 3);
    expect(voiceFileName('audio/mp4', now)).toBe('voice-message-090503.m4a');
  });

  it('produces webm extension for audio/webm', () => {
    const now = new Date(2024, 0, 1, 14, 30, 45);
    expect(voiceFileName('audio/webm;codecs=opus', now)).toBe(
      'voice-message-143045.webm',
    );
  });

  it('produces ogg extension for audio/ogg', () => {
    const now = new Date(2024, 0, 1, 0, 0, 0);
    expect(voiceFileName('audio/ogg;codecs=opus', now)).toBe(
      'voice-message-000000.ogg',
    );
  });

  it('zero-pads hours, minutes, and seconds', () => {
    const now = new Date(2024, 0, 1, 1, 2, 3);
    expect(voiceFileName('audio/mp4', now)).toBe('voice-message-010203.m4a');
  });
});

describe('formatVoiceTime', () => {
  it('formats zero seconds', () => {
    expect(formatVoiceTime(0)).toBe('0:00');
  });

  it('formats seconds less than a minute', () => {
    expect(formatVoiceTime(5)).toBe('0:05');
  });

  it('formats exactly one minute', () => {
    expect(formatVoiceTime(60)).toBe('1:00');
  });

  it('formats minutes and seconds', () => {
    expect(formatVoiceTime(125)).toBe('2:05');
  });

  it('pads single-digit seconds', () => {
    expect(formatVoiceTime(90)).toBe('1:30');
  });

  it('formats five minutes', () => {
    expect(formatVoiceTime(300)).toBe('5:00');
  });
});
