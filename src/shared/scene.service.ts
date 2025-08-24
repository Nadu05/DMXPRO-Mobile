import { Injectable } from '@angular/core';
import { Scene, FixtureProgram, DmxEffect, LightType } from './scene.models';

@Injectable({
  providedIn: 'root'
})
export class SceneService {
  private readonly STORAGE_KEY = 'dmx-scenes';
  private scenes: Scene[] = [];

  constructor() {
    this.loadFromStorage();
    this.initializeDefaultData();
  }

  getScenes(): Scene[] {
    return [...this.scenes];
  }

  getScene(sceneId: number): Scene | undefined {
    return this.scenes.find(scene => scene.id === sceneId);
  }

  addScene(sceneData: { name: string; godox: number; dj: number; moving: number }): number {
    const newScene: Scene = {
      id: this.generateId(),
      name: sceneData.name,
      godox: sceneData.godox,
      dj: sceneData.dj,
      moving: sceneData.moving,
      programs: {
        godox: this.createFixturePrograms('godox', sceneData.godox),
        dj: this.createFixturePrograms('dj', sceneData.dj),
        moving: this.createFixturePrograms('moving', sceneData.moving)
      }
    };

    this.scenes.push(newScene);
    this.saveToStorage();
    return newScene.id;
  }

  updateScene(sceneId: number, updates: Partial<Scene>): boolean {
    const index = this.scenes.findIndex(scene => scene.id === sceneId);
    if (index === -1) return false;

    this.scenes[index] = { ...this.scenes[index], ...updates };
    this.saveToStorage();
    return true;
  }

  deleteScene(sceneId: number): boolean {
    const index = this.scenes.findIndex(scene => scene.id === sceneId);
    if (index === -1) return false;

    this.scenes.splice(index, 1);
    this.saveToStorage();
    return true;
  }

  getProgram(sceneId: number, lightType: LightType, lightIndex: number): FixtureProgram {
    const scene = this.getScene(sceneId);
    if (!scene) {
      throw new Error(`Scene ${sceneId} not found`);
    }

    const program = scene.programs[lightType]?.[lightIndex - 1];
    if (!program) {
      return this.createDefaultProgram(lightType, lightIndex);
    }

    return { ...program };
  }

  saveProgram(program: FixtureProgram): void {
    this.saveToStorage();
  }

  updateProgramDuration(sceneId: number, lightType: LightType, lightIndex: number, duration: number): boolean {
    const scene = this.getScene(sceneId);
    if (!scene) return false;

    const program = scene.programs[lightType]?.[lightIndex - 1];
    if (!program) return false;

    program.duration = Math.max(1, duration);
    this.saveToStorage();
    return true;
  }

  addEffectToProgram(sceneId: number, lightType: LightType, lightIndex: number, effect: DmxEffect): boolean {
    const scene = this.getScene(sceneId);
    if (!scene) return false;

    const program = scene.programs[lightType]?.[lightIndex - 1];
    if (!program) return false;

    program.effects.push(effect);
    program.effects.sort((a, b) => a.startTime - b.startTime);
    this.saveToStorage();
    return true;
  }

  removeEffectFromProgram(sceneId: number, lightType: LightType, lightIndex: number, effectId: string): boolean {
    const scene = this.getScene(sceneId);
    if (!scene) return false;

    const program = scene.programs[lightType]?.[lightIndex - 1];
    if (!program) return false;

    program.effects = program.effects.filter(effect => effect.id !== effectId);
    this.saveToStorage();
    return true;
  }

  private createFixturePrograms(lightType: LightType, count: number): FixtureProgram[] {
    const programs: FixtureProgram[] = [];
    for (let i = 1; i <= count; i++) {
      programs.push(this.createDefaultProgram(lightType, i));
    }
    return programs;
  }

  private createDefaultProgram(lightType: LightType, lightIndex: number): FixtureProgram {
    return {
      lightIndex,
      duration: 60,
      effects: []
    };
  }

  private generateId(): number {
    const maxId = this.scenes.reduce((max, scene) => Math.max(max, scene.id), 0);
    return maxId + 1;
  }

  private loadFromStorage(): void {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        this.scenes = JSON.parse(stored);
        
        this.scenes.forEach(scene => {
          scene.programs.godox = scene.programs.godox || [];
          scene.programs.dj = scene.programs.dj || [];
          scene.programs.moving = scene.programs.moving || [];
        });
      }
    } catch (error) {
      console.error('Error loading scenes from storage:', error);
      this.scenes = [];
    }
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.scenes));
    } catch (error) {
      console.error('Error saving scenes to storage:', error);
    }
  }

  private initializeDefaultData(): void {
    if (this.scenes.length === 0) {
      this.addScene({
        name: 'Demo Show',
        godox: 2,
        dj: 1,
        moving: 1
      });
    }
  }

  exportData(): string {
    return JSON.stringify(this.scenes, null, 2);
  }

  importData(jsonData: string): boolean {
    try {
      const importedScenes: Scene[] = JSON.parse(jsonData);
      
      if (!Array.isArray(importedScenes)) {
        throw new Error('Invalid data format');
      }

      this.scenes = importedScenes;
      this.saveToStorage();
      return true;
    } catch (error) {
      console.error('Error importing data:', error);
      return false;
    }
  }

  clearAllData(): void {
    this.scenes = [];
    localStorage.removeItem(this.STORAGE_KEY);
  }
}