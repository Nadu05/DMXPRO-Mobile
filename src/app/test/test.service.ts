// src/app/services/websocket.service.ts
import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class TestWebSocketService {
  private socket: WebSocket | null = null;
  private wsUrl: string = 'ws://192.168.43.202:81/';
  public connectionStatus = new BehaviorSubject<boolean>(false);

  constructor(private zone: NgZone) { }

  // Connect to ESP32 WebSocket
  connect(): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return; // Already connected
    }

    this.socket = new WebSocket(this.wsUrl);

    this.socket.onopen = () => {
      console.log('WebSocket connected to ESP32!');
      this.zone.run(() => this.connectionStatus.next(true));
    };

    this.socket.onmessage = (event) => {
      console.log('Message from ESP32:', event.data);
      // You can add code here to process incoming messages
    };

    this.socket.onclose = (event) => {
      console.log('WebSocket disconnected', event);
      this.zone.run(() => this.connectionStatus.next(false));
      // Auto-reconnect after 3 seconds
      setTimeout(() => this.connect(), 3000);
    };

    this.socket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }

  // Send data to ESP32
  send(data: any): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(data);
    } else {
      console.warn('WebSocket not connected. Cannot send data.');
    }
  }

  // Disconnect from ESP32
  disconnect(): void {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
}
