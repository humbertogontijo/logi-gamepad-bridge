/** Must match HapticWebPlugin.cs HapticWaveforms order (WebSocket index 0–14). */
export const HAPTIC_WAVEFORM_NAMES = [
  'sharp_collision',
  'sharp_state_change',
  'knock',
  'damp_collision',
  'mad',
  'ringing',
  'subtle_collision',
  'completed',
  'jingle',
  'damp_state_change',
  'firework',
  'happy_alert',
  'wave',
  'angry_alert',
  'square',
] as const;

export type HapticWaveformName = (typeof HAPTIC_WAVEFORM_NAMES)[number];

export const DEFAULT_API_HOST = 'local.jmw.nz';
export const DEFAULT_API_PORT = 41443;
export const DEFAULT_API_BASE_URL = `https://${DEFAULT_API_HOST}:${DEFAULT_API_PORT}`;

export const HAPTICWEB_SERVICE_ID = 'HapticWebPlugin';

/** Synthetic gamepad id shown in navigator.getGamepads() when enumeration is patched. */
export const LOGI_GAMEPAD_ID = 'Logitech MX Master 4 (HapticWeb Bridge)';
