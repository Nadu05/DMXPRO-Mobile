// src/app/test-simple/test-simple.page.ts
import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { BehaviorSubject } from 'rxjs';

@Component({
    selector: 'app-test-simple',
    template: `
<ion-header>
  <ion-toolbar>
    <ion-title>WebSocket Test</ion-title>
  </ion-toolbar>
</ion-header>

<ion-content class="ion-padding">
  <p>Status: 
    <strong [style.color]="connected ? 'green' : 'red'">
      {{ connected ? 'Connected' : 'Disconnected' }}
    </strong>
  </p>

  <p>Retry attempt: {{ retryCount }}</p>

  <ion-button (click)="sendTestMessage()" [disabled]="!connected">
    Send Test Message
  </ion-button>

  <ion-card *ngIf="messages.length > 0">
    <ion-card-header>
      <ion-card-title>Incoming Messages</ion-card-title>
    </ion-card-header>
    <ion-card-content>
      <ion-list>
        <ion-item *ngFor="let msg of messages">{{ msg }}</ion-item>
      </ion-list>
    </ion-card-content>
  </ion-card>
</ion-content>
`,
    standalone: true,
    imports: [IonicModule, CommonModule]
})
export class TestSimplePage {
    private ws: WebSocket | null = null;
    connected = false;
    retryCount = 0;
    messages: string[] = [];

    private minDelay = 1000;      // 1 second
    private maxDelay = 30000;     // 30 seconds
    private currentDelay = this.minDelay;

    // BehaviorSubjects for internal state (optional)
    private connectionStatus$ = new BehaviorSubject<boolean>(false);
    private messages$ = new BehaviorSubject<string[]>([]);

    constructor() {
        this.connectWithBackoff();
        // Subscribe to BehaviorSubjects
        this.connectionStatus$.subscribe(status => this.connected = status);
        this.messages$.subscribe(msgs => this.messages = msgs);
    }

    private connectWithBackoff() {
        console.log(`Trying to connect... Attempt #${this.retryCount + 1}`);
        this.ws = new WebSocket('ws://192.168.43.202:81/'); // Update port if needed

        this.ws.onopen = () => {
            console.log('✅ Connected to ESP32');
            this.connectionStatus$.next(true);
            this.retryCount = 0;
            this.currentDelay = this.minDelay; // reset backoff
        };

        this.ws.onmessage = (event) => {
            console.log('⬅️ Message from ESP32:', event.data);
            const updatedMessages = [...this.messages$.value, event.data];
            this.messages$.next(updatedMessages);
        };

        this.ws.onclose = () => {
            console.log('❌ Disconnected');
            this.connectionStatus$.next(false);
            this.retryCount++;
            this.scheduleReconnect();
        };

        this.ws.onerror = (error) => {
            console.error('⚠️ WebSocket error', error);
            this.ws?.close(); // trigger reconnect
        };
    }

    private scheduleReconnect() {
        const delay = Math.min(this.currentDelay, this.maxDelay);
        console.log(`Retrying in ${delay / 1000}s...`);
        setTimeout(() => this.connectWithBackoff(), delay);
        this.currentDelay *= 2; // exponential backoff
    }

    sendTestMessage() {
        if (this.ws && this.connected) {
            this.ws.send('Hello ESP32!');
        } else {
            console.warn('Cannot send message, not connected.');
        }
    }
}
