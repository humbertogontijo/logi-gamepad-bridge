/**
 * Silent browser injection: patches navigator.getGamepads + connects to HapticWeb.
 */
import { connectLogiGamepad } from './index.js';

const INJECTED = Symbol.for('logi-gamepad-bridge.injected');

if ((globalThis as Record<symbol, boolean>)[INJECTED]) {
  console.info('[logi-gamepad-bridge] Already active');
} else {
  (globalThis as Record<symbol, boolean>)[INJECTED] = true;

  connectLogiGamepad({
    patchGetGamepads: true,
    onStateChange: (state, _err, msg) => {
      if (state === 'connected') {
        console.info('[logi-gamepad-bridge] Gamepad API patched (MX Master 4 haptics)');
      } else if (state === 'disconnected' && msg) {
        console.warn(`[logi-gamepad-bridge] ${msg}`);
      }
    },
    onGamepadConnected: (gamepad) => {
      if (typeof GamepadEvent === 'undefined') return;
      try {
        window.dispatchEvent(new GamepadEvent('gamepadconnected', { gamepad }));
      } catch {
        /* ignore */
      }
    },
  });
}
