export {
  DEFAULT_API_BASE_URL,
  DEFAULT_API_HOST,
  DEFAULT_API_PORT,
  HAPTIC_WAVEFORM_NAMES,
  HAPTICWEB_SERVICE_ID,
  LOGI_GAMEPAD_ID,
  type HapticWaveformName,
} from './constants.js';

export { mapEffectToWaveformIndex, mapPulseToWaveformIndex, type RumbleParams } from './effect-mapper.js';

export {
  HapticWebClient,
  type ConnectionState,
  type HapticWebClientOptions,
  type HapticWebClientState,
  type HapticWebErrorType,
} from './haptic-web-client.js';

export { LogiHapticActuator } from './logi-haptic-actuator.js';

export {
  LogiGamepadBridge,
  connectLogiGamepad,
  getLogiGamepadBridge,
  type LogiGamepadBridgeOptions,
} from './logi-gamepad-bridge.js';
