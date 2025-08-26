// esp32.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, throwError, timer, of } from 'rxjs';
import { catchError, retry, timeout, retryWhen, delayWhen, take, concatMap } from 'rxjs/operators';

// Motor Control Interfaces
export interface MotorCommand {
  motor: number;
  direction: 'forward' | 'backward' | 'stop';
  action: 'start' | 'stop';
  speed?: number; // Optional speed control (0-255)
}

export interface MotorResponse {
  success: boolean;
  motor: number;
  status: string;
  message?: string;
}

// DMX Control Interfaces
export interface DmxChannel {
  channel: number;
  value: number; // 0-255
}

export interface DmxScene {
  sceneId: number;
  name: string;
  channels: DmxChannel[];
  fadeTime?: number; // Fade time in milliseconds
}

export interface DmxCommand {
  action: 'set_scene' | 'set_channel' | 'get_status' | 'emergency_stop';
  sceneId?: number;
  channels?: DmxChannel[];
  fadeTime?: number;
}

export interface DmxResponse {
  success: boolean;
  message?: string;
  currentScene?: number;
  channels?: DmxChannel[];
}

// General ESP32 Response
export interface ESP32Response {
  success: boolean;
  timestamp: number;
  data?: any;
  error?: string;
}

// Service Configuration
export interface ESP32Config {
  baseUrl: string;
  motorEndpoint: string;
  dmxEndpoint: string;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
}

@Injectable({
  providedIn: 'root'
})
export class ESP32Service {
  private readonly config: ESP32Config = {
    baseUrl: 'http://192.168.43.67',
    motorEndpoint: '/motor',
    dmxEndpoint: '/dmx',
    timeout: 5000, // 5 seconds
    retryAttempts: 3,
    retryDelay: 1000 // 1 second
  };

  private readonly httpOptions = {
    headers: new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    })
  };

  constructor(private http: HttpClient) {}

  // ===========================================
  // MOTOR CONTROL METHODS
  // ===========================================

  /**
   * Send motor command to ESP32
   */
  sendMotorCommand(command: MotorCommand): Observable<MotorResponse> {
    const url = `${this.config.baseUrl}${this.config.motorEndpoint}`;
    
    return this.http.post<MotorResponse>(url, command, this.httpOptions)
      .pipe(
        timeout(this.config.timeout),
        retryWhen(errors => 
          errors.pipe(
            delayWhen(() => timer(this.config.retryDelay)),
            take(this.config.retryAttempts),
            concatMap(error => {
              if (this.isRetriableError(error)) {
                console.warn(`Retrying motor command for motor ${command.motor}...`);
                return of(error);
              }
              return throwError(() => error);
            })
          )
        ),
        catchError(this.handleError.bind(this))
      );
  }

  /**
   * Start motor in specified direction
   */
  startMotor(motorId: number, direction: 'forward' | 'backward', speed?: number): Observable<MotorResponse> {
    const command: MotorCommand = {
      motor: motorId,
      direction,
      action: 'start',
      speed: speed || 255
    };
    return this.sendMotorCommand(command);
  }

  /**
   * Stop specific motor
   */
  stopMotor(motorId: number): Observable<MotorResponse> {
    const command: MotorCommand = {
      motor: motorId,
      direction: 'stop',
      action: 'stop'
    };
    return this.sendMotorCommand(command);
  }

  /**
   * Emergency stop all motors
   */
  emergencyStopAllMotors(): Observable<MotorResponse> {
    const command: MotorCommand = {
      motor: 0, // 0 means all motors
      direction: 'stop',
      action: 'stop'
    };
    return this.sendMotorCommand(command);
  }

  /**
   * Get motor status
   */
  getMotorStatus(): Observable<any> {
    const url = `${this.config.baseUrl}${this.config.motorEndpoint}/status`;
    
    return this.http.get(url, this.httpOptions)
      .pipe(
        timeout(this.config.timeout),
        catchError(this.handleError.bind(this))
      );
  }

  // ===========================================
  // DMX CONTROL METHODS
  // ===========================================

  /**
   * Send DMX command to ESP32
   */
  sendDmxCommand(command: DmxCommand): Observable<DmxResponse> {
    const url = `${this.config.baseUrl}${this.config.dmxEndpoint}`;
    
    return this.http.post<DmxResponse>(url, command, this.httpOptions)
      .pipe(
        timeout(this.config.timeout),
        retryWhen(errors => 
          errors.pipe(
            delayWhen(() => timer(this.config.retryDelay)),
            take(this.config.retryAttempts),
            concatMap(error => {
              if (this.isRetriableError(error)) {
                console.warn('Retrying DMX command...');
                return of(error);
              }
              return throwError(() => error);
            })
          )
        ),
        catchError(this.handleError.bind(this))
      );
  }

  /**
   * Set DMX scene
   */
  setDmxScene(sceneId: number, fadeTime?: number): Observable<DmxResponse> {
    const command: DmxCommand = {
      action: 'set_scene',
      sceneId,
      fadeTime: fadeTime || 1000
    };
    return this.sendDmxCommand(command);
  }

  /**
   * Set individual DMX channels
   */
  setDmxChannels(channels: DmxChannel[], fadeTime?: number): Observable<DmxResponse> {
    const command: DmxCommand = {
      action: 'set_channel',
      channels,
      fadeTime: fadeTime || 0
    };
    return this.sendDmxCommand(command);
  }

  /**
   * Set single DMX channel
   */
  setDmxChannel(channel: number, value: number): Observable<DmxResponse> {
    return this.setDmxChannels([{ channel, value }]);
  }

  /**
   * Upload complete DMX scene to ESP32
   */
  uploadDmxScene(scene: DmxScene): Observable<DmxResponse> {
    const url = `${this.config.baseUrl}${this.config.dmxEndpoint}/scene`;
    
    return this.http.post<DmxResponse>(url, scene, this.httpOptions)
      .pipe(
        timeout(this.config.timeout * 2), // Longer timeout for scene upload
        retry(2),
        catchError(this.handleError.bind(this))
      );
  }

  /**
   * Get current DMX status
   */
  getDmxStatus(): Observable<DmxResponse> {
    const url = `${this.config.baseUrl}${this.config.dmxEndpoint}/status`;
    
    return this.http.get<DmxResponse>(url, this.httpOptions)
      .pipe(
        timeout(this.config.timeout),
        catchError(this.handleError.bind(this))
      );
  }

  /**
   * DMX Emergency stop (blackout)
   */
  dmxEmergencyStop(): Observable<DmxResponse> {
    const command: DmxCommand = {
      action: 'emergency_stop'
    };
    return this.sendDmxCommand(command);
  }

  // ===========================================
  // UTILITY METHODS
  // ===========================================

  /**
   * Test ESP32 connectivity
   */
  testConnection(): Observable<ESP32Response> {
    const url = `${this.config.baseUrl}/ping`;
    
    return this.http.get<ESP32Response>(url, this.httpOptions)
      .pipe(
        timeout(2000), // Shorter timeout for connectivity test
        catchError(() => of({ 
          success: false, 
          timestamp: Date.now(), 
          error: 'ESP32 not reachable' 
        }))
      );
  }

  /**
   * Get ESP32 system information
   */
  getSystemInfo(): Observable<any> {
    const url = `${this.config.baseUrl}/info`;
    
    return this.http.get(url, this.httpOptions)
      .pipe(
        timeout(this.config.timeout),
        catchError(this.handleError.bind(this))
      );
  }

  /**
   * Update ESP32 configuration
   */
  updateConfig(newConfig: Partial<ESP32Config>): void {
    Object.assign(this.config, newConfig);
  }

  /**
   * Get current configuration
   */
  getConfig(): ESP32Config {
    return { ...this.config };
  }

  // ===========================================
  // PRIVATE HELPER METHODS
  // ===========================================

  /**
   * Handle HTTP errors
   */
  private handleError(error: any): Observable<never> {
    let errorMessage = 'An unknown error occurred';
    
    if (error.name === 'TimeoutError') {
      errorMessage = 'Request timed out - ESP32 may be unreachable';
    } else if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        errorMessage = 'Unable to connect to ESP32 - check network connection';
      } else if (error.status >= 400 && error.status < 500) {
        errorMessage = `Client error: ${error.message}`;
      } else if (error.status >= 500) {
        errorMessage = `ESP32 server error: ${error.message}`;
      } else {
        errorMessage = `HTTP error ${error.status}: ${error.message}`;
      }
    } else if (error.message) {
      errorMessage = error.message;
    }

    console.error('ESP32 Service Error:', error);
    return throwError(() => new Error(errorMessage));
  }

  /**
   * Check if error is retriable
   */
  private isRetriableError(error: any): boolean {
    if (error.name === 'TimeoutError') return true;
    if (error instanceof HttpErrorResponse) {
      // Retry on network errors, server errors, but not client errors
      return error.status === 0 || (error.status >= 500 && error.status < 600);
    }
    return false;
  }

  /**
   * Create batch commands for multiple operations
   */
  createBatchCommand(commands: (MotorCommand | DmxCommand)[]): Observable<any[]> {
    const requests = commands.map(command => {
      if ('motor' in command) {
        return this.sendMotorCommand(command as MotorCommand);
      } else {
        return this.sendDmxCommand(command as DmxCommand);
      }
    });

    // Execute all commands concurrently
    return new Observable(observer => {
      Promise.allSettled(requests.map(req => req.toPromise()))
        .then(results => {
          observer.next(results);
          observer.complete();
        })
        .catch(error => observer.error(error));
    });
  }
}