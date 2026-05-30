import { mapEffectToWaveformIndex, mapPulseToWaveformIndex } from './effect-mapper.js';
import type { HapticWebClient } from './haptic-web-client.js';

const SUPPORTED_EFFECTS: GamepadHapticEffectType[] = ['dual-rumble'];

/**
 * GamepadHapticActuator implementation backed by HapticWebPlugin waveforms.
 */
export class LogiHapticActuator implements GamepadHapticActuator {
  readonly type: GamepadHapticActuatorType = 'vibration';
  readonly effects: readonly GamepadHapticEffectType[] = SUPPORTED_EFFECTS;

  private pendingDelay: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly client: HapticWebClient,
    /** Optional callback when an effect is played (for debugging). */
    private readonly onTrigger?: (waveformIndex: number) => void,
  ) {}

  playEffect(
    type: GamepadHapticEffectType,
    params?: GamepadEffectParameters,
  ): Promise<GamepadHapticsResult> {
    if (!this.effects.includes(type)) {
      return Promise.reject(new DOMException('Effect type not supported', 'NotSupportedError'));
    }

    const rumble = (params ?? {}) as GamepadDualRumbleEffect;
    const startDelay = Math.max(0, rumble.startDelay ?? 0);

    return new Promise((resolve) => {
      this.clearPendingDelay();

      const run = () => {
        const index = mapEffectToWaveformIndex({
          duration: rumble.duration,
          strongMagnitude: rumble.strongMagnitude,
          weakMagnitude: rumble.weakMagnitude,
        });
        const sent = this.client.triggerWaveformIndex(index);
        this.onTrigger?.(index);
        resolve(sent ? 'complete' : 'preempted');
      };

      if (startDelay > 0) {
        this.pendingDelay = setTimeout(run, startDelay);
      } else {
        run();
      }
    });
  }

  pulse(value: number, duration: number): Promise<GamepadHapticsResult> {
    return new Promise((resolve) => {
      this.clearPendingDelay();
      const index = mapPulseToWaveformIndex(value, duration);
      const sent = this.client.triggerWaveformIndex(index);
      this.onTrigger?.(index);
      resolve(sent ? 'complete' : 'preempted');
    });
  }

  reset(): Promise<GamepadHapticsResult> {
    this.clearPendingDelay();
    return Promise.resolve('complete');
  }

  private clearPendingDelay(): void {
    if (this.pendingDelay !== null) {
      clearTimeout(this.pendingDelay);
      this.pendingDelay = null;
    }
  }
}
