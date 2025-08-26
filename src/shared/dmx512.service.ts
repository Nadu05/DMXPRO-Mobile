import { Injectable } from '@angular/core';
import { SceneService } from './scene.service';
import { WebSocketService } from './websocket.service';
import { TestWebSocketService } from 'src/app/test/test.service';
import { Scene, FixtureProgram, DmxEffect, LightType } from './scene.models';

@Injectable({
  providedIn: 'root'
})
export class DmxService {
  private dmxUniverse: number[] = new Array(512).fill(0);
  private currentTime: number = 0;
  private isPlaying: boolean = false;
  private intervalId: any;
  private fps: number = 30;
  private currentSceneId: number = -1;

  constructor(
    private sceneService: SceneService,
    private webSocketService: WebSocketService,
    private testsvc: TestWebSocketService
  ) {
    this.testsvc.connect();
    this.setupWebSocketListeners();
  }

  private setupWebSocketListeners(): void {
    this.webSocketService.getStatus().subscribe(status => {
      console.log('WebSocket status:', status);

      if (status.connected && this.isPlaying) {
        this.resumePlayback();
      }
    });
  }

  configureEsp32(ip: string = "192.168.43.202", port: number = 81): void {
    this.webSocketService.configure({ ip, port });
  }

  connectToEsp32(): Promise<boolean> {
    return this.webSocketService.connect();
  }

  disconnectFromEsp32(): void {
    this.webSocketService.disconnect();
  }

  isConnectedToEsp32(): boolean {
    return this.webSocketService.isConnected();
  }

  public async sendToEsp32(universe: number[]): Promise<void> {
    if (!this.webSocketService.isConnected()) {
      console.warn('Not connected to ESP32');
      return;
    }

    try {
      const dmxData = this.packDmxData(universe);
      const success = this.webSocketService.send(dmxData);

      if (!success) {
        console.warn('Failed to send DMX data to ESP32');
      }
    } catch (error) {
      console.error('Error sending to ESP32:', error);
    }
  }

  ////dmx pack data
  private packDmxData(universe: number[]): ArrayBuffer {
    const buffer = new ArrayBuffer(514);
    const view = new Uint8Array(buffer);
    view[0] = 0;
    for (let i = 0; i < 512; i++) {
      view[i + 1] = universe[i];
    }
    view[513] = 255;
    return buffer;
  }


  ///dmx dmx universe

  generateDmxUniverse(sceneId: number, timePosition: number): number[] {
    const scene = this.sceneService.getScene(sceneId);
    if (!scene) return new Array(512).fill(0);

    this.dmxUniverse.fill(0);
    this.currentTime = timePosition;

    this.processLightType(scene.programs.godox, 'godox', timePosition);
    this.processLightType(scene.programs.dj, 'dj', timePosition);
    this.processLightType(scene.programs.moving, 'moving', timePosition);

    return [...this.dmxUniverse];
  }

  private processLightType(programs: FixtureProgram[], lightType: LightType, timePosition: number): void {
    programs.forEach((program, index) => {
      const baseAddress = this.getBaseAddress(lightType, index);
      const activeEffects = this.getActiveEffects(program.effects, timePosition);

      if (activeEffects.length > 0) {
        this.applyEffectsToDmx(activeEffects, baseAddress, lightType);
      } else {
        this.setDefaultValues(baseAddress, lightType);
      }
    });
  }

  private getActiveEffects(effects: DmxEffect[], timePosition: number): DmxEffect[] {
    return effects.filter(effect =>
      timePosition >= effect.startTime &&
      timePosition <= effect.startTime + effect.duration
    );
  }

  private applyEffectsToDmx(effects: DmxEffect[], baseAddress: number, lightType: LightType): void {
    const effect = effects[effects.length - 1];

    switch (lightType) {
      case 'godox':
        this.applyGodoxEffect(effect, baseAddress);
        break;
      case 'dj':
        this.applyDjEffect(effect, baseAddress);
        break;
      case 'moving':
        this.applyMovingLightEffect(effect, baseAddress);
        break;
    }
  }

  private applyGodoxEffect(effect: DmxEffect, baseAddress: number): void {
    this.dmxUniverse[baseAddress] = effect.value;

    if (effect.type === 'color') {

      //base add +1 this should be change to mode select
      this.dmxUniverse[baseAddress + 1] = this.colorToFunctionValue(effect.color);
      const rgb = this.hexToRgb(effect.color);
      if (rgb) {
        this.dmxUniverse[baseAddress + 2] = rgb.r;
        this.dmxUniverse[baseAddress + 3] = rgb.g;
        this.dmxUniverse[baseAddress + 4] = rgb.b;
      }
    }
  }

  private applyDjEffect(effect: DmxEffect, baseAddress: number): void {
    this.dmxUniverse[baseAddress] = effect.value;

    if (effect.type === 'color') {
      const rgb = this.hexToRgb(effect.color);
      if (rgb) {
        this.dmxUniverse[baseAddress + 1] = rgb.r;
        this.dmxUniverse[baseAddress + 2] = rgb.g;
        this.dmxUniverse[baseAddress + 3] = rgb.b;
        this.dmxUniverse[baseAddress + 4] = 255;
      }
    }
  }

  private applyMovingLightEffect(effect: DmxEffect, baseAddress: number): void {
    this.dmxUniverse[baseAddress] = effect.value;
    this.dmxUniverse[baseAddress + 1] = effect.value;

    if (effect.type === 'color') {
      const rgb = this.hexToRgb(effect.color);
      if (rgb) {
        this.dmxUniverse[baseAddress + 2] = rgb.r;
        this.dmxUniverse[baseAddress + 3] = rgb.g;
        this.dmxUniverse[baseAddress + 4] = rgb.b;
      }
    }

    this.dmxUniverse[baseAddress + 5] = 128;
    this.dmxUniverse[baseAddress + 6] = 128;
    this.dmxUniverse[baseAddress + 7] = 255;
  }

  private getBaseAddress(lightType: LightType, index: number): number {
    const baseAddresses: Record<LightType, number> = {
      'godox': 1,
      'dj': 50,
      'moving': 100
    };

    const channelsPerFixture: Record<LightType, number> = {
      'godox': 8,
      'dj': 16,
      'moving': 24
    };

    return baseAddresses[lightType] + (index * channelsPerFixture[lightType]);
  }

  private setDefaultValues(baseAddress: number, lightType: LightType): void {
    const channels = this.getChannelsPerFixture(lightType);
    for (let i = 0; i < channels; i++) {
      this.dmxUniverse[baseAddress + i] = 0;
    }
  }

  private getChannelsPerFixture(lightType: LightType): number {
    const channels: Record<LightType, number> = {
      'godox': 6,
      'dj': 6,
      'moving': 24
    };
    return channels[lightType];
  }

  private hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : null;
  }

  private colorToFunctionValue(color: string): number {
    const colorMap: Record<string, number> = {
      '#ff0000': 10, '#00ff00': 20, '#0000ff': 30,
      '#00ffff': 40, '#ff00ff': 50, '#ffff00': 60,
      '#ffbf00': 70, '#ff9900': 80, '#ff66b2': 90,
      '#b57edc': 100, '#800080': 110, '#4b0082': 120,
      '#fff5e1': 130, '#f0f8ff': 140
    };
    return colorMap[color.toLowerCase()] || 255;
  }

  async startPlayback(sceneId: number, fps: number = 30): Promise<void> {
    if (this.isPlaying) this.stopPlayback();

    if (!this.isConnectedToEsp32()) {
      await this.connectToEsp32();
    }

    this.isPlaying = true;
    this.currentSceneId = sceneId;
    this.fps = fps;
    let time = 0;

    this.intervalId = setInterval(async () => {
      const universe = this.generateDmxUniverse(sceneId, time);
      console.log('DMX Universe at time', time, ':', universe);
      this.testsvc.send(universe);
      await this.sendToEsp32(universe);
      time += 1 / fps;

      const scene = this.sceneService.getScene(sceneId);
      if (scene && time > this.getMaxDuration(scene)) {
        time = 0;
      }
    }, 1000 / fps);
  }

  private resumePlayback(): void {
    if (this.isPlaying && this.currentSceneId !== -1) {
      this.startPlayback(this.currentSceneId, this.fps);
    }
  }

  stopPlayback(): void {
    this.isPlaying = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    this.dmxUniverse.fill(0);
    this.sendToEsp32(this.dmxUniverse);
  }

  private getMaxDuration(scene: Scene): number {
    let maxDuration = 0;

    ['godox', 'dj', 'moving'].forEach(lightType => {
      scene.programs[lightType as LightType].forEach(program => {
        maxDuration = Math.max(maxDuration, program.duration);
      });
    });

    return maxDuration;
  }

  async setChannelValue(channel: number, value: number): Promise<void> {
    if (channel < 1 || channel > 512 || value < 0 || value > 255) {
      throw new Error('Invalid channel or value');
    }

    this.dmxUniverse[channel] = value;
    await this.sendToEsp32(this.dmxUniverse);
  }

  async blackout(): Promise<void> {
    this.dmxUniverse.fill(0);
    await this.sendToEsp32(this.dmxUniverse);
  }

  async fullOn(): Promise<void> {
    this.dmxUniverse.fill(255);
    await this.sendToEsp32(this.dmxUniverse);
  }

  getCurrentUniverse(): number[] {
    return [...this.dmxUniverse];
  }

  getCurrentTime(): number {
    return this.currentTime;
  }

  getPlayingStatus(): boolean {
    return this.isPlaying;
  }
}