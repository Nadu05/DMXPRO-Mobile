// src/app/test/test.page.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { TestWebSocketService } from './test.service';
import { Subscription } from 'rxjs';
import { CommonModule } from '@angular/common';
import { IonButton, IonHeader, IonToolbar, IonTitle, IonContent, IonCard, IonCardHeader, IonCardTitle, IonCardContent, } from '@ionic/angular/standalone';

@Component({
  selector: 'app-test',
  templateUrl: './test.component.html',
  styleUrls: ['./test.component.scss'],
  imports: [CommonModule, IonButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent,  IonHeader, IonToolbar, IonTitle, IonContent]
})

export class TestPage implements OnInit, OnDestroy {
  connectionStatus = false;
  messages: string[] = [];
  sub: Subscription | null = null;

  constructor(private wsService: TestWebSocketService) { }

  ngOnInit() {
    this.wsService.connect();

    this.sub = this.wsService.connectionStatus.subscribe(status => {
      this.connectionStatus = status;
    });

    // Override onmessage to capture messages in component
    (this.wsService as any).socket.onmessage = (event: MessageEvent) => {
      this.messages.push(event.data);
    };
  }

  sendMessage() {
    if (this.connectionStatus) {
      this.wsService.send('Hello ESP32!');
    } else {
      alert('WebSocket not connected!');
    }
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
    this.wsService.disconnect();
  }
}
