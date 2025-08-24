// motor-control.component.ts
import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { 
  IonButton, 
  IonHeader, 
  IonToolbar, 
  IonTitle, 
  IonContent, 
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonIcon,
  IonSpinner,
  IonToast
} from "@ionic/angular/standalone";
import { addIcons } from 'ionicons';
import { 
  arrowUpOutline, 
  arrowDownOutline, 
  stopOutline,
  playOutline 
} from 'ionicons/icons';
import { Subject, takeUntil, timeout, catchError, of } from 'rxjs';

interface MotorCommand {
  motor: number;
  direction: 'forward' | 'backward' | 'stop';
  action: 'start' | 'stop';
}

interface MotorStatus {
  id: number;
  status: 'idle' | 'forward' | 'backward' | 'error';
  isLoading: boolean;
}

@Component({
  selector: 'app-motor-control',
  templateUrl: './test.component.html',
  styleUrls: ['./test.component.scss'],
  imports: [
    IonButton, IonHeader, IonToolbar, IonTitle, IonContent,
    IonCard, IonCardHeader, IonCardTitle, IonCardContent,
    IonIcon, IonSpinner, IonToast, CommonModule
  ],
  standalone: true
})
export class MotorControlPage implements OnDestroy {
  private readonly apiUrl = 'http://192.168.4.1/motor';
  private readonly requestTimeout = 5000; // 5 seconds timeout
  private destroy$ = new Subject<void>();

  motors: MotorStatus[] = [
    { id: 1, status: 'idle', isLoading: false },
    { id: 2, status: 'idle', isLoading: false },
    { id: 3, status: 'idle', isLoading: false }
  ];

  showToast = false;
  toastMessage = '';
  toastColor = 'success';

  // Track active button presses to prevent multiple simultaneous commands
  private activeCommands = new Set<string>();

  constructor(private http: HttpClient) {
    addIcons({ 
      arrowUpOutline, 
      arrowDownOutline, 
      stopOutline, 
      playOutline 
    });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    // Stop all motors on component destruction
    this.emergencyStopAll();
  }

  /**
   * Handle pointer down events (start motor)
   */
  onPointerDown(event: PointerEvent, motorId: number, direction: 'forward' | 'backward') {
    event.preventDefault();
    const commandKey = `${motorId}-${direction}`;
    
    // Prevent multiple simultaneous commands for the same motor-direction
    if (this.activeCommands.has(commandKey)) {
      return;
    }

    this.activeCommands.add(commandKey);
    this.sendMotorCommand(motorId, direction, 'start');
  }

  /**
   * Handle pointer up events (stop motor)
   */
  onPointerUp(event: PointerEvent, motorId: number, direction: 'forward' | 'backward') {
    event.preventDefault();
    const commandKey = `${motorId}-${direction}`;
    
    this.activeCommands.delete(commandKey);
    this.sendMotorCommand(motorId, direction, 'stop');
  }

  /**
   * Handle pointer leave events (stop motor when user moves away)
   */
  onPointerLeave(event: PointerEvent, motorId: number, direction: 'forward' | 'backward') {
    this.onPointerUp(event, motorId, direction);
  }

  /**
   * Emergency stop for a specific motor
   */
  emergencyStop(motorId: number) {
    this.sendMotorCommand(motorId, 'forward', 'stop');
    this.activeCommands.clear();
  }

  /**
   * Emergency stop for all motors
   */
  emergencyStopAll() {
    this.motors.forEach(motor => {
      this.sendMotorCommand(motor.id, 'forward', 'stop');
    });
    this.activeCommands.clear();
  }

  /**
   * Send motor command to ESP32
   */
  private sendMotorCommand(motorId: number, direction: 'forward' | 'backward', action: 'start' | 'stop') {
    const motor = this.motors.find(m => m.id === motorId);
    if (!motor) return;

    // Update motor status
    motor.isLoading = true;
    if (action === 'start') {
      motor.status = direction;
    } else {
      motor.status = 'idle';
    }

    const payload: MotorCommand = {
      motor: motorId,
      direction,
      action
    };

    this.http.post(this.apiUrl, payload)
      .pipe(
        timeout(this.requestTimeout),
        catchError((error: any) => {
          console.error('Motor command error:', error);
          motor.status = 'error';
          
          let errorMessage = 'Motor command failed';
          if (error.name === 'TimeoutError') {
            errorMessage = 'Motor command timed out';
          } else if (error instanceof HttpErrorResponse) {
            if (error.status === 0) {
              errorMessage = 'Cannot connect to motor controller';``
            } else {
              errorMessage = `Motor error: ${error.message}`;
            }
          } else {
            errorMessage = `Unexpected error: ${error.message || error}`;
          }
          
          this.showToastMessage(errorMessage, 'danger');
          return of(null); // Return empty observable to continue the stream
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: (response) => {
          motor.isLoading = false;
          if (response) {
            console.log('Motor command successful:', response);
            this.showToastMessage(
              `Motor ${motorId} ${action === 'start' ? 'started' : 'stopped'} ${direction}`, 
              'success'
            );
          }
        },
        error: (error) => {
          motor.isLoading = false;
          motor.status = 'error';
          console.error('Unexpected error:', error);
        }
      });
  }

  /**
   * Show toast message
   */
  private showToastMessage(message: string, color: 'success' | 'danger' | 'warning') {
    this.toastMessage = message;
    this.toastColor = color;
    this.showToast = true;
  }

  /**
   * Get status icon for motor
   */
  getStatusIcon(status: string): string {
    switch (status) {
      case 'forward': return 'arrow-up-outline';
      case 'backward': return 'arrow-down-outline';
      case 'error': return 'stop-outline';
      default: return 'play-outline';
    }
  }

  /**
   * Get status color for motor card
   */
  getStatusColor(status: string): string {
    switch (status) {
      case 'forward': return 'success';
      case 'backward': return 'primary';
      case 'error': return 'danger';
      default: return 'medium';
    }
  }

  /**
   * Check if motor is active
   */
  isMotorActive(motorId: number): boolean {
    const motor = this.motors.find(m => m.id === motorId);
    return motor ? motor.status !== 'idle' && motor.status !== 'error' : false;
  }
}