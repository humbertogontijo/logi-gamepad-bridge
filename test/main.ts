import {
  HAPTIC_WAVEFORM_NAMES,
  LOGI_GAMEPAD_ID,
  LogiGamepadBridge,
  mapEffectToWaveformIndex,
} from 'logi-gamepad-bridge';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const statusBadge = $('status-badge');
const statusDetail = $('status-detail');
const btnConnect = $('btn-connect') as HTMLButtonElement;
const btnDisconnect = $('btn-disconnect') as HTMLButtonElement;
const patchGamepads = $('patch-gamepads') as HTMLInputElement;
const gamepadDump = $('gamepad-dump');
const eventLog = $('event-log');
const mappedWaveform = $('mapped-waveform');
const mappedIndex = $('mapped-index');
const btnPlay = $('btn-play') as HTMLButtonElement;
const btnReset = $('btn-reset') as HTMLButtonElement;
const btnPulse = $('btn-pulse') as HTMLButtonElement;
const waveformGrid = $('waveform-grid');

const duration = $('duration') as HTMLInputElement;
const strong = $('strong') as HTMLInputElement;
const weak = $('weak') as HTMLInputElement;
const delay = $('delay') as HTMLInputElement;
const pulseValue = $('pulse-value') as HTMLInputElement;
const pulseDuration = $('pulse-duration') as HTMLInputElement;

let bridge: LogiGamepadBridge | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

function logEvent(message: string): void {
  const li = document.createElement('li');
  li.textContent = `${new Date().toLocaleTimeString()} — ${message}`;
  eventLog.prepend(li);
  while (eventLog.children.length > 12) {
    eventLog.lastElementChild?.remove();
  }
}

function setConnectedUI(connected: boolean): void {
  btnPlay.disabled = !connected;
  btnReset.disabled = !connected;
  btnPulse.disabled = !connected;
  waveformGrid.querySelectorAll('button').forEach((b) => {
    (b as HTMLButtonElement).disabled = !connected;
  });
}

function updateMappedPreview(): void {
  const index = mapEffectToWaveformIndex({
    duration: Number(duration.value),
    strongMagnitude: Number(strong.value) / 100,
    weakMagnitude: Number(weak.value) / 100,
  });
  mappedIndex.textContent = String(index);
  mappedWaveform.textContent = HAPTIC_WAVEFORM_NAMES[index] ?? '?';
}

function refreshGamepadDump(): void {
  const pads = navigator.getGamepads?.();
  if (!pads) {
    gamepadDump.textContent = 'navigator.getGamepads not available';
    return;
  }

  const logi = bridge?.getGamepad() ?? [...pads].find((p) => p?.id.includes('HapticWeb Bridge'));
  const lines: string[] = [];

  if (logi) {
    lines.push(
      `Logi bridge gamepad:`,
      `  id: ${logi.id}`,
      `  index: ${logi.index}`,
      `  connected: ${logi.connected}`,
      `  vibrationActuator: ${logi.vibrationActuator ? 'yes' : 'no'}`,
      '',
    );
  } else {
    lines.push('Logi bridge gamepad: (not in list)', '');
  }

  lines.push('navigator.getGamepads():');
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p) continue;
    lines.push(`  [${i}] ${p.id.slice(0, 48)}… connected=${p.connected}`);
  }

  if ([...pads].every((p) => !p)) {
    lines.push('  (no physical gamepads)');
  }

  gamepadDump.textContent = lines.join('\n');
}

function bindSlider(input: HTMLInputElement, outId: string, format: (n: number) => string): void {
  const out = $(outId);
  const update = () => {
    out.textContent = format(Number(input.value));
    updateMappedPreview();
  };
  input.addEventListener('input', update);
  update();
}

bindSlider(duration, 'duration-out', (n) => String(n));
bindSlider(strong, 'strong-out', (n) => (n / 100).toFixed(2));
bindSlider(weak, 'weak-out', (n) => (n / 100).toFixed(2));
bindSlider(delay, 'delay-out', (n) => String(n));
bindSlider(pulseValue, 'pulse-value-out', (n) => (n / 100).toFixed(2));
bindSlider(pulseDuration, 'pulse-duration-out', (n) => String(n));

HAPTIC_WAVEFORM_NAMES.forEach((name, index) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.disabled = true;
  btn.innerHTML = `${name}<small>#${index}</small>`;
  btn.addEventListener('click', () => {
    bridge?.client.triggerWaveformIndex(index);
    logEvent(`Direct WS index ${index} (${name})`);
  });
  waveformGrid.appendChild(btn);
});

window.addEventListener('gamepadconnected', (e) => {
  logEvent(`gamepadconnected: ${e.gamepad.id}`);
  refreshGamepadDump();
});

window.addEventListener('gamepaddisconnected', (e) => {
  logEvent(`gamepaddisconnected: ${e.gamepad.id}`);
  refreshGamepadDump();
});

btnConnect.addEventListener('click', () => {
  bridge?.destroy();

  bridge = new LogiGamepadBridge({
    patchGetGamepads: patchGamepads.checked,
    onStateChange: (state, _err, msg) => {
      statusBadge.textContent = state;
      statusBadge.className = `badge badge--${state}`;
      statusDetail.textContent =
        state === 'connected'
          ? `WebSocket OK — ${LOGI_GAMEPAD_ID}`
          : msg ?? (state === 'connecting' ? 'Checking HapticWeb health…' : state);
      setConnectedUI(state === 'connected');
      btnConnect.disabled = state === 'connecting' || state === 'connected' || state === 'reconnecting';
      btnDisconnect.disabled = state === 'disconnected' && !bridge;
      refreshGamepadDump();
    },
    onGamepadConnected: (gp) => logEvent(`Bridge attached gamepad [${gp.index}]`),
    onGamepadDisconnected: () => logEvent('Bridge detached gamepad'),
    onTrigger: (index) => logEvent(`Triggered waveform #${index} (${HAPTIC_WAVEFORM_NAMES[index]})`),
  });

  bridge.connect();
  btnConnect.disabled = true;
  btnDisconnect.disabled = false;
  logEvent('Connecting…');

  if (!pollTimer) {
    pollTimer = setInterval(refreshGamepadDump, 1000);
  }
});

btnDisconnect.addEventListener('click', () => {
  bridge?.destroy();
  bridge = null;
  statusBadge.textContent = 'idle';
  statusBadge.className = 'badge badge--idle';
  statusDetail.textContent = 'Disconnected.';
  setConnectedUI(false);
  btnConnect.disabled = false;
  btnDisconnect.disabled = true;
  refreshGamepadDump();
  logEvent('Disconnected');
});

btnPlay.addEventListener('click', async () => {
  if (!bridge) return;
  const result = await bridge.actuator.playEffect('dual-rumble', {
    duration: Number(duration.value),
    strongMagnitude: Number(strong.value) / 100,
    weakMagnitude: Number(weak.value) / 100,
    startDelay: Number(delay.value),
  });
  logEvent(`playEffect → ${result}`);
});

btnReset.addEventListener('click', () => {
  void bridge?.actuator.reset().then((r) => logEvent(`reset → ${r}`));
});

btnPulse.addEventListener('click', () => {
  void bridge?.actuator
    .pulse(Number(pulseValue.value) / 100, Number(pulseDuration.value))
    .then((r) => logEvent(`pulse → ${r}`));
});

updateMappedPreview();
refreshGamepadDump();
