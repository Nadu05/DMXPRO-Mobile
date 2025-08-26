import { Injectable } from '@angular/core';
import { Subject, Observable } from 'rxjs';

export interface WebSocketConfig {
  ip: string;
  port: number;
  protocol?: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

export interface WebSocketStatus {
  connected: boolean;
  connecting: boolean;
  error: string | null;
  reconnectAttempts: number;
}

@Injectable({
  providedIn: 'root'
})
export class WebSocketService {
  private ws: WebSocket | null = null;
  private config: WebSocketConfig;
  private status: WebSocketStatus = {
    connected: false,
    connecting: false,
    error: null,
    reconnectAttempts: 0
  };

  private statusSubject = new Subject<WebSocketStatus>();
  private messageSubject = new Subject<ArrayBuffer>();
  private reconnectTimer: any = null;
  private reconnectAttempts = 0;

  constructor() {
    this.config = {
      ip: '192.168.43.202',
      port: 81,
      protocol: 'ws',
      reconnectInterval: 2000,
      maxReconnectAttempts: 10
    };
  }

  getStatus(): Observable<WebSocketStatus> {
    return this.statusSubject.asObservable();
  }

  getMessages(): Observable<ArrayBuffer> {
    return this.messageSubject.asObservable();
  }

  configure(config: Partial<WebSocketConfig>): void {
    this.config = { ...this.config, ...config };
  }

  connect(): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.status.connected || this.status.connecting) {
        resolve(false);
        return;
      }

      this.updateStatus({ connecting: true, error: null });
      this.reconnectAttempts = 0;

      try {
        const url = `${this.config.protocol}://${this.config.ip}:${this.config.port}`;
        this.ws = new WebSocket(url);

        this.ws.onopen = (event) => this.handleOpen(event);
        this.ws.onclose = (event) => this.handleClose(event);
        this.ws.onerror = (event) => this.handleError(event);
        this.ws.onmessage = (event) => this.handleMessage(event);

        setTimeout(() => {
          if (!this.status.connected) {
            this.handleError(new Event('timeout'));
            resolve(false);
          }
        }, 5000);

      } catch (error) {
        this.handleError(error as Event);
        resolve(false);
      }
    });
  }

  disconnect(): void {
    this.clearReconnectTimer();

    if (this.ws) {
      this.ws.close(1000, 'Normal closure');
      this.ws = null;
    }

    this.updateStatus({
      connected: false,
      connecting: false,
      error: null,
      reconnectAttempts: 0
    });
  }

  send(data: ArrayBuffer): boolean {
    if (!this.status.connected || !this.ws) {
      console.warn('WebSocket not connected');
      return false;
    }

    try {
      this.ws.send(data);
      return true;
    } catch (error) {
      console.error('Error sending data:', error);
      this.updateStatus({ error: 'Send failed' });
      return false;
    }
  }

  sendString(data: string): boolean {
    if (!this.status.connected || !this.ws) {
      console.warn('WebSocket not connected');
      return false;
    }

    try {
      this.ws.send(data);
      return true;
    } catch (error) {
      console.error('Error sending string:', error);
      this.updateStatus({ error: 'Send failed' });
      return false;
    }
  }

  private handleOpen(event: Event): void {
    console.log('WebSocket connected to ESP32');
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();

    this.updateStatus({
      connected: true,
      connecting: false,
      error: null,
      reconnectAttempts: 0
    });
  }

  private handleClose(event: CloseEvent): void {
    console.log('WebSocket disconnected:', event.code, event.reason);

    this.updateStatus({
      connected: false,
      connecting: false,
      error: `Disconnected: ${event.reason || 'Unknown reason'}`
    });

    this.attemptReconnect();
  }

  private handleError(event: Event): void {
    console.error('WebSocket error:', event);

    this.updateStatus({
      connected: false,
      connecting: false,
      error: 'Connection failed'
    });

    this.attemptReconnect();
  }

  private handleMessage(event: MessageEvent): void {
    if (event.data instanceof ArrayBuffer) {
      this.messageSubject.next(event.data);
    } else if (typeof event.data === 'string') {
      try {
        const parsed = JSON.parse(event.data);
        this.messageSubject.next(parsed);
      } catch {
        console.warn('Non-JSON text message:', event.data);
      }
    }
  }


  private attemptReconnect(): void {
    if (this.reconnectTimer || this.reconnectAttempts >= this.config.maxReconnectAttempts!) {
      return;
    }

    this.reconnectAttempts++;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      console.log(`Reconnection attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts}`);

      this.updateStatus({
        reconnectAttempts: this.reconnectAttempts,
        connecting: true
      });

      this.connect();
    }, this.config.reconnectInterval);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private updateStatus(updates: Partial<WebSocketStatus>): void {
    this.status = { ...this.status, ...updates };
    this.statusSubject.next({ ...this.status });
  }

  isConnected(): boolean {
    return this.status.connected;
  }

  getConnectionUrl(): string {
    const url = `${this.config.protocol}://${this.config.ip}:${this.config.port}`;
    console.log('Connecting WebSocket to:', url);  // 👀 check this in browser console
    return url;
  }


  ngOnDestroy(): void {
    this.disconnect();
    this.statusSubject.complete();
    this.messageSubject.complete();
  }
}