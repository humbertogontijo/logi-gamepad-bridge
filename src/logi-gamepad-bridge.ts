import { LOGI_GAMEPAD_ID } from './constants.js';
import { HapticWebClient, type HapticWebClientOptions } from './haptic-web-client.js';
import { LogiHapticActuator } from './logi-haptic-actuator.js';

export interface LogiGamepadBridgeOptions extends HapticWebClientOptions {
  /**
   * When true, patches `navigator.getGamepads` to include the synthetic Logi gamepad.
   * May fail in strict environments; use `getGamepad()` as fallback.
   */
  patchGetGamepads?: boolean;
  /** Fired when the synthetic gamepad becomes available (after WebSocket connects). */
  onGamepadConnected?: (gamepad: Gamepad) => void;
  /** Fired when the bridge disconnects. */
  onGamepadDisconnected?: (gamepad: Gamepad) => void;
  /** Called after mapping each haptic effect to a HapticWeb waveform index. */
  onTrigger?: (waveformIndex: number) => void;
}

/**
 * Connects HapticWebPlugin to the browser Gamepad Haptics API.
 */
export class LogiGamepadBridge {
  readonly client: HapticWebClient;
  readonly actuator: LogiHapticActuator;

  private gamepad: Gamepad | null = null;
  private gamepadIndex = 0;
  private installedPatch = false;
  private originalGetGamepads: (() => Gamepad[]) | null = null;
  private readonly options: LogiGamepadBridgeOptions;

  constructor(options: LogiGamepadBridgeOptions = {}) {
    this.options = options;
    this.client = new HapticWebClient({
      ...options,
      onStateChange: (state, errorType, errorMessage) => {
        options.onStateChange?.(state, errorType, errorMessage);
        if (state === 'connected') {
          this.attachGamepad();
        } else if (state === 'disconnected') {
          this.detachGamepad();
        }
      },
    });
    this.actuator = new LogiHapticActuator(this.client, options.onTrigger);
  }

  /** Start WebSocket connection to HapticWebPlugin. */
  connect(): void {
    if (this.options.patchGetGamepads) {
      this.installGetGamepadsPatch();
    }
    this.client.connect();
  }

  disconnect(): void {
    this.detachGamepad();
    this.client.disconnect();
  }

  destroy(): void {
    this.uninstallGetGamepadsPatch();
    this.detachGamepad();
    this.client.destroy();
  }

  /** Synthetic Gamepad with `hapticActuators`, or null if not connected. */
  getGamepad(): Gamepad | null {
    return this.gamepad;
  }

  private attachGamepad(): void {
    if (this.gamepad?.connected) return;

    this.gamepadIndex = this.pickGamepadIndex();
    this.gamepad = this.buildGamepad(this.gamepadIndex, true);
    this.options.onGamepadConnected?.(this.gamepad);
    this.dispatchGamepadEvent('gamepadconnected', this.gamepad);
  }

  private detachGamepad(): void {
    if (!this.gamepad) return;

    const disconnected = this.buildGamepad(this.gamepad.index, false);
    this.options.onGamepadDisconnected?.(disconnected);
    this.dispatchGamepadEvent('gamepaddisconnected', disconnected);
    this.gamepad = null;
  }

  private buildGamepad(index: number, connected: boolean): Gamepad {
    const pad = {
      id: LOGI_GAMEPAD_ID,
      index,
      connected,
      mapping: 'standard',
      axes: [] as number[],
      buttons: [] as GamepadButton[],
      timestamp: performance.now(),
      hapticActuators: connected ? [this.actuator] : [],
    };

    return pad as Gamepad;
  }

  private pickGamepadIndex(): number {
    try {
      const existing = navigator.getGamepads?.() ?? [];
      for (let i = 0; i < existing.length; i++) {
        if (!existing[i]) return i;
      }
      return existing.length;
    } catch {
      return 0;
    }
  }

  private dispatchGamepadEvent(type: 'gamepadconnected' | 'gamepaddisconnected', gamepad: Gamepad): void {
    if (typeof GamepadEvent === 'undefined') return;
    try {
      window.dispatchEvent(new GamepadEvent(type, { gamepad }));
    } catch {
      /* GamepadEvent not constructible in some browsers */
    }
  }

  private installGetGamepadsPatch(): void {
    if (this.installedPatch || typeof navigator.getGamepads !== 'function') return;

    this.originalGetGamepads = navigator.getGamepads.bind(navigator);
    const bridge = this;

    try {
      navigator.getGamepads = function patchedGetGamepads(this: Navigator): Gamepad[] {
        const pads = bridge.originalGetGamepads!();
        const result: Gamepad[] = [];
        for (let i = 0; i < pads.length; i++) {
          result[i] = pads[i]!;
        }
        const logi = bridge.getGamepad();
        if (logi?.connected) {
          result[logi.index] = logi;
        }
        return result;
      };
      this.installedPatch = true;
    } catch {
      /* getGamepads may be read-only */
    }
  }

  private uninstallGetGamepadsPatch(): void {
    if (!this.installedPatch || !this.originalGetGamepads) return;
    try {
      navigator.getGamepads = this.originalGetGamepads;
    } catch {
      /* ignore */
    }
    this.installedPatch = false;
    this.originalGetGamepads = null;
  }
}

/** Shared bridge instance for simple apps. */
let defaultBridge: LogiGamepadBridge | null = null;

export function getLogiGamepadBridge(options?: LogiGamepadBridgeOptions): LogiGamepadBridge {
  if (!defaultBridge) {
    defaultBridge = new LogiGamepadBridge(options);
  }
  return defaultBridge;
}

export function connectLogiGamepad(options?: LogiGamepadBridgeOptions): LogiGamepadBridge {
  const bridge = getLogiGamepadBridge(options);
  bridge.connect();
  return bridge;
}
