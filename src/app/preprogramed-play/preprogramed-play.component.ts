import { Component, OnInit, OnDestroy } from '@angular/core';
import { IonicModule, ToastController, AlertController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { interval, Subscription } from 'rxjs';

import { SceneService } from '../../shared/scene.service';
import { DmxService } from '../../shared/dmx512.service';
import { Scene } from '../../shared/scene.models';
import { DurationTicksPipe } from '../../shared/pipes/duration-ticks.pipe';

@Component({
  selector: 'app-dmx-scene-player',
  standalone: true,
  imports: [IonicModule, CommonModule, FormsModule, DurationTicksPipe],
  templateUrl: './preprogramed-play.component.html',
  styleUrls: ['./preprogramed-play.component.scss'],
})

export class DmxScenePlayerComponent implements OnInit, OnDestroy {
  scenes: Scene[] = [];
  selectedSceneId: number | null = null;
  selectedScene: Scene | null = null;

  isConnected = false;
  isConnecting = false;
  isPlaying = false;
  isPaused = false;

  fps = 30;
  loopEnabled = false;
  currentTime = 0;
  
  showUniverseMonitor = false;
  showAllChannels = false;
  currentUniverse: number[] = new Array(512).fill(0);

  private playbackSubscription?: Subscription;
  private monitorSubscription?: Subscription;

  constructor(
    private sceneService: SceneService,
    private dmxService: DmxService,
    private toastCtrl: ToastController,
    private alertCtrl: AlertController
  ) {}

  ngOnInit() {
    this.loadScenes();
    this.checkConnectionStatus();
    this.startUniverseMonitoring();
  }

  ngOnDestroy() {
    this.stopScene();
    this.monitorSubscription?.unsubscribe();
  }

  loadScenes() {
    this.scenes = this.sceneService.getScenes();
  }

  checkConnectionStatus() {
    this.isConnected = this.dmxService.isConnectedToEsp32();
  }

  onSceneChanged() {
    this.selectedScene = this.selectedSceneId 
      ? (this.sceneService.getScene(this.selectedSceneId) || null)
      : null;
    
    if (this.isPlaying) {
      this.stopScene();
    }
  }

  get progressPercentage(): number {
    const maxDuration = this.getMaxSceneDuration();
    if (maxDuration === 0) return 0;
    return Math.min(this.currentTime / maxDuration, 1);
  }

  getMaxSceneDuration(): number {
    if (!this.selectedScene) return 0;
    
    let maxDuration = 0;
    
    // Check all program types for maximum duration
    Object.values(this.selectedScene.programs).forEach(programs => {
      programs.forEach(program => {
        maxDuration = Math.max(maxDuration, program.duration);
      });
    });
    
    return maxDuration;
  }

  async toggleConnection() {
    this.isConnecting = true;
    
    try {
      if (this.isConnected) {
        this.dmxService.disconnectFromEsp32();
        this.isConnected = false;
        await this.showToast('Disconnected from ESP32', 'warning');
      } else {
        const connected = await this.dmxService.connectToEsp32();
        this.isConnected = connected;
        
        if (connected) {
          await this.showToast('Connected to ESP32', 'success');
        } else {
          await this.showToast('Failed to connect to ESP32', 'danger');
        }
      }
    } catch (error) {
      console.error('Connection error:', error);
      await this.showToast('Connection error occurred', 'danger');
    } finally {
      this.isConnecting = false;
    }
  }

  async toggleConnectionSettings() {
    const alert = await this.alertCtrl.create({
      header: 'ESP32 Connection Settings',
      inputs: [
        {
          name: 'ip',
          type: 'text',
          placeholder: 'ESP32 IP Address',
          value: '192.168.1.100' // Default value
        },
        {
          name: 'port',
          type: 'number',
          placeholder: 'Port',
          value: 80
        }
      ],
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel'
        },
        {
          text: 'Configure',
          handler: (data) => {
            if (data.ip && data.port) {
              this.dmxService.configureEsp32(data.ip, parseInt(data.port));
              this.showToast('ESP32 configuration updated', 'success');
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async playScene() {
    if (!this.selectedScene || !this.isConnected) {
      await this.showToast('Please select a scene and connect to ESP32', 'warning');
      return;
    }

    const maxDuration = this.getMaxSceneDuration();
    if (maxDuration === 0) {
      await this.showToast('Scene has no programmed effects', 'warning');
      return;
    }

    try {
      this.isPlaying = true;
      this.isPaused = false;
      
      if (this.currentTime >= maxDuration) {
        this.currentTime = 0;
      }

      await this.dmxService.startPlayback(this.selectedScene.id, this.fps);
      this.startPlaybackTimer();
      
      await this.showToast(`Playing scene: ${this.selectedScene.name}`, 'success');
    } catch (error) {
      console.error('Playback error:', error);
      this.isPlaying = false;
      await this.showToast('Failed to start playback', 'danger');
    }
  }

  pauseScene() {
    if (this.isPlaying) {
      this.isPaused = true;
      this.isPlaying = false;
      this.dmxService.stopPlayback();
      this.playbackSubscription?.unsubscribe();
      this.showToast('Scene paused', 'warning');
    }
  }

  stopScene() {
    this.isPlaying = false;
    this.isPaused = false;
    this.currentTime = 0;
    
    this.dmxService.stopPlayback();
    this.playbackSubscription?.unsubscribe();
    
    if (this.selectedScene) {
      this.showToast('Scene stopped', 'medium');
    }
  }

  private startPlaybackTimer() {
    this.playbackSubscription?.unsubscribe();
    
    this.playbackSubscription = interval(1000 / this.fps).subscribe(() => {
      if (!this.isPlaying || !this.selectedScene) return;
      
      this.currentTime += 1 / this.fps;
      const maxDuration = this.getMaxSceneDuration();
      
      if (this.currentTime >= maxDuration) {
        if (this.loopEnabled) {
          this.currentTime = 0;
        } else {
          this.stopScene();
        }
      }
    });
  }

  private startUniverseMonitoring() {
    this.monitorSubscription = interval(100).subscribe(() => {
      this.currentUniverse = this.dmxService.getCurrentUniverse();
    });
  }

  async blackoutAll() {
    try {
      await this.dmxService.blackout();
      await this.showToast('Blackout activated', 'dark');
    } catch (error) {
      await this.showToast('Blackout failed', 'danger');
    }
  }

  async fullOnAll() {
    try {
      await this.dmxService.fullOn();
      await this.showToast('Full on activated', 'light');
    } catch (error) {
      await this.showToast('Full on failed', 'danger');
    }
  }

  async testOutput() {
    if (!this.selectedScene) return;
    
    try {
      const universe = this.dmxService.generateDmxUniverse(this.selectedScene.id, 0);
      await this.dmxService.sendToEsp32(universe);
      await this.showToast('Test signal sent', 'secondary');
    } catch (error) {
      await this.showToast('Test failed', 'danger');
    }
  }

  toggleUniverseMonitor() {
    this.showUniverseMonitor = !this.showUniverseMonitor;
  }

  private async showToast(message: string, color: string = 'success') {
    const toast = await this.toastCtrl.create({
      message,
      duration: color === 'success' ? 900 : 1200,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}