import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { IonButton, IonHeader, IonToolbar, IonTitle, IonContent } from "@ionic/angular/standalone";

@Component({
  selector: 'app-motor-control',
  templateUrl: './motor-control.component.html', // Match your actual file name
  styleUrls: ['./motor-control.component.scss'],   // Update this too if needed
  imports: [IonButton, IonHeader, IonToolbar, IonTitle, IonContent, CommonModule],
  standalone: true
})
export class MotorControlComponent {
  private apiUrl = 'http://192.168.43.67/motor'; // ESP32 API endpoint

  constructor(private http: HttpClient) { }

  // Improved method to handle both mouse and touch events without duplication
  sendCommand(motor: number, direction: string, action: 'start' | 'stop') {
    const payload = {
      motor,
      direction,
      action
    };

    this.http.post(this.apiUrl, payload).subscribe({
      next: res => console.log('ESP response:', res),
      error: err => console.error('ESP error:', err)
    });
  }

  // Alternative methods to prevent event duplication
  onPointerDown(motor: number, direction: string) {
    this.sendCommand(motor, direction, 'start');
  }

  onPointerUp(motor: number, direction: string) {
    this.sendCommand(motor, direction, 'stop');
  }
}