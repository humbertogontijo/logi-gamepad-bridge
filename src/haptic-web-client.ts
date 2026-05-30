import { DEFAULT_API_BASE_URL, HAPTICWEB_SERVICE_ID } from './constants.js';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export type HapticWebErrorType =
  | 'none'
  | 'connection_refused'
  | 'timeout'
  | 'wrong_service'
  | 'websocket_error'
  | 'ssl_error';

export interface HapticWebClientOptions {
  baseUrl?: string;
  initialReconnectDelay?: number;
  maxReconnectDelay?: number;
  connectionTimeout?: number;
  onStateChange?: (
    state: ConnectionState,
    errorType: HapticWebErrorType,
    errorMessage: string | null,
  ) => void;
}

export interface HapticWebClientState {
  connectionState: ConnectionState;
  errorType: HapticWebErrorType;
  errorMessage: string | null;
}

const DEFAULTS = {
  baseUrl: DEFAULT_API_BASE_URL,
  initialReconnectDelay: 1000,
  maxReconnectDelay: 15000,
  connectionTimeout: 5000,
} as const;

/**
 * Low-latency WebSocket client for HapticWebPlugin (1-byte waveform index protocol).
 */
export class HapticWebClient {
  private readonly options: Required<Omit<HapticWebClientOptions, 'onStateChange'>> &
    Pick<HapticWebClientOptions, 'onStateChange'>;
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connectionTimer: ReturnType<typeof setTimeout> | null = null;
  private currentReconnectDelay: number;
  private destroyed = false;
  private readonly sendBuffer = new Uint8Array(1);

  private _state: HapticWebClientState = {
    connectionState: 'disconnected',
    errorType: 'none',
    errorMessage: null,
  };

  constructor(options: HapticWebClientOptions = {}) {
    this.options = { ...DEFAULTS, ...options };
    this.currentReconnectDelay = this.options.initialReconnectDelay;
  }

  get state(): Readonly<HapticWebClientState> {
    return this._state;
  }

  get isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  connect(): void {
    if (this.destroyed) return;
    void this.attemptConnection();
  }

  disconnect(): void {
    this.clearTimers();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.updateState('disconnected', 'none', null);
  }

  destroy(): void {
    this.destroyed = true;
    this.disconnect();
  }

  triggerWaveformIndex(index: number): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.sendBuffer[0] = index & 0xff;
    this.ws.send(this.sendBuffer);
    return true;
  }

  private async attemptConnection(): Promise<void> {
    if (this.destroyed) return;

    this.clearTimers();
    this.updateState(
      this._state.connectionState === 'disconnected' ? 'connecting' : 'reconnecting',
      'none',
      null,
    );

    const validation = await this.validateService();
    if (!validation.valid) {
      this.updateState('disconnected', validation.errorType, validation.errorMessage);
      this.scheduleReconnect();
      return;
    }

    const wsUrl = this.options.baseUrl.replace(/^http/, 'ws') + '/ws';

    try {
      this.ws = new WebSocket(wsUrl);
      this.ws.binaryType = 'arraybuffer';

      this.connectionTimer = setTimeout(() => {
        if (this.ws?.readyState === WebSocket.CONNECTING) {
          this.ws.close();
          this.updateState('disconnected', 'timeout', 'Connection timed out');
          this.scheduleReconnect();
        }
      }, this.options.connectionTimeout);

      this.ws.onopen = () => {
        this.clearTimers();
        this.currentReconnectDelay = this.options.initialReconnectDelay;
        this.updateState('connected', 'none', null);
      };

      this.ws.onclose = (event) => {
        this.clearTimers();
        if (!this.destroyed) {
          this.updateState('disconnected', 'websocket_error', event.reason || 'Connection closed');
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = () => {
        /* onclose follows */
      };
    } catch (error) {
      this.updateState('disconnected', 'websocket_error', String(error));
      this.scheduleReconnect();
    }
  }

  private async validateService(): Promise<{
    valid: boolean;
    errorType: HapticWebErrorType;
    errorMessage: string | null;
  }> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.options.connectionTimeout);

    try {
      const response = await fetch(`${this.options.baseUrl}/`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        return {
          valid: false,
          errorType: 'wrong_service',
          errorMessage: `Unexpected status: ${response.status}`,
        };
      }

      const data = (await response.json()) as { service?: string };
      if (data.service !== HAPTICWEB_SERVICE_ID) {
        return {
          valid: false,
          errorType: 'wrong_service',
          errorMessage: `Wrong service on port: ${data.service ?? 'unknown'}`,
        };
      }

      return { valid: true, errorType: 'none', errorMessage: null };
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          return { valid: false, errorType: 'timeout', errorMessage: 'Health check timed out' };
        }
        if (
          error.message.includes('SSL') ||
          error.message.includes('certificate') ||
          error.message.includes('CERT')
        ) {
          return { valid: false, errorType: 'ssl_error', errorMessage: 'SSL certificate error' };
        }
        if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
          return {
            valid: false,
            errorType: 'connection_refused',
            errorMessage: 'HapticWebPlugin not running or not installed',
          };
        }
      }

      return {
        valid: false,
        errorType: 'connection_refused',
        errorMessage: 'Cannot connect to HapticWebPlugin',
      };
    }
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.reconnectTimer) return;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.attemptConnection();
    }, this.currentReconnectDelay);

    this.currentReconnectDelay = Math.min(
      this.currentReconnectDelay * 2,
      this.options.maxReconnectDelay,
    );
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.connectionTimer) {
      clearTimeout(this.connectionTimer);
      this.connectionTimer = null;
    }
  }

  private updateState(
    connectionState: ConnectionState,
    errorType: HapticWebErrorType,
    errorMessage: string | null,
  ): void {
    this._state = { connectionState, errorType, errorMessage };
    this.options.onStateChange?.(connectionState, errorType, errorMessage);
  }
}
