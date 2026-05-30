import { HAPTIC_WAVEFORM_NAMES } from './constants.js';

export interface RumbleParams {
  duration?: number;
  strongMagnitude?: number;
  weakMagnitude?: number;
  startDelay?: number;
}

/**
 * Maps Gamepad Haptics API parameters to a HapticWeb waveform index.
 * MX Master 4 only supports discrete presets, not continuous motor control.
 */
export function mapEffectToWaveformIndex(params: RumbleParams): number {
  const strong = clamp01(params.strongMagnitude ?? 0);
  const weak = clamp01(params.weakMagnitude ?? 0);
  const magnitude = Math.max(strong, weak);
  const duration = Math.max(0, params.duration ?? 0);

  if (duration >= 800) {
    if (magnitude >= 0.75) return indexOf('wave');
    if (magnitude >= 0.45) return indexOf('ringing');
    return indexOf('subtle_collision');
  }

  if (duration >= 400) {
    if (magnitude >= 0.7) return indexOf('mad');
    if (magnitude >= 0.45) return indexOf('damp_state_change');
    return indexOf('completed');
  }

  if (magnitude >= 0.85) return indexOf('sharp_collision');
  if (magnitude >= 0.7) return indexOf('angry_alert');
  if (magnitude >= 0.55) return indexOf('knock');
  if (magnitude >= 0.4) return indexOf('damp_collision');
  if (magnitude >= 0.25) return indexOf('subtle_collision');
  if (magnitude >= 0.1) return indexOf('wave');
  return indexOf('subtle_collision');
}

/** Maps pulse(value, duration) to a waveform index. */
export function mapPulseToWaveformIndex(value: number, duration: number): number {
  return mapEffectToWaveformIndex({
    strongMagnitude: clamp01(value),
    weakMagnitude: clamp01(value) * 0.5,
    duration,
  });
}

function indexOf(name: (typeof HAPTIC_WAVEFORM_NAMES)[number]): number {
  const i = HAPTIC_WAVEFORM_NAMES.indexOf(name);
  return i >= 0 ? i : 0;
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.min(1, Math.max(0, n));
}
