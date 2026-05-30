# logi-gamepad-bridge

Bridge the browser **Gamepad Haptics API** (`GamepadHapticActuator`) to [HapticWebPlugin](https://github.com/fallstop/HapticWebPlugin) on Logitech MX Master 4.

## Prerequisites

1. Install [HapticWebPlugin](https://haptics.jmw.nz/install) (Logi Options+ + MX Master 4).
2. Ensure `local.jmw.nz` resolves to `127.0.0.1`.
3. Grant **local network** access in the browser when prompted.

## Test UI

```bash
npm install
npm run dev
```

Opens http://localhost:5173 — click **Connect** (HapticWebPlugin must be running).

## Build

```bash
npm install
npm run build
```

## Usage

```ts
import { connectLogiGamepad } from 'logi-gamepad-bridge';

const bridge = connectLogiGamepad({
  patchGetGamepads: true,
});

window.addEventListener('gamepadconnected', (e) => {
  const actuator = e.gamepad.hapticActuators?.[0];
  if (!actuator) return;

  void actuator.playEffect('dual-rumble', {
    duration: 300,
    strongMagnitude: 0.9,
    weakMagnitude: 0.4,
  });
});
```

### Direct actuator

```ts
import { LogiGamepadBridge } from 'logi-gamepad-bridge';

const bridge = new LogiGamepadBridge();
bridge.connect();

void bridge.actuator.pulse(0.8, 200);
```

## How it works

| Gamepad API | Bridge | HapticWebPlugin |
|-------------|--------|-----------------|
| `playEffect('dual-rumble', params)` | Maps magnitude/duration → waveform index 0–14 | `ws.send(Uint8Array([index]))` |
| `pulse(value, duration)` | Same mapper | WebSocket |
| `reset()` | Clears pending delayed effects | — |

The MX Master 4 only supports **15 fixed waveforms**, not continuous rumble. Intensity is capped by Logi Options+ haptic strength.

## API

- `LogiGamepadBridge` — WebSocket client + actuator + optional synthetic `Gamepad`
- `LogiHapticActuator` — `GamepadHapticActuator` implementation
- `HapticWebClient` — low-level HapticWeb WebSocket client
- `mapEffectToWaveformIndex` / `mapPulseToWaveformIndex`
- `connectLogiGamepad()` / `getLogiGamepadBridge()`

## License

MIT
