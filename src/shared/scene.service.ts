import { Injectable } from '@angular/core';
import { Scene, FixtureProgram, LightType } from './scene.models';

@Injectable({ providedIn: 'root' })
export class SceneService {
  private SCENES_KEY = 'scenes';

  getScenes(): Scene[] {
    return JSON.parse(localStorage.getItem(this.SCENES_KEY) || '[]');
  }
  saveScenes(scenes: Scene[]) {
    localStorage.setItem(this.SCENES_KEY, JSON.stringify(scenes));
  }
  addScene(scene: Scene) {
    const scenes = this.getScenes();
    scenes.push(scene);
    this.saveScenes(scenes);
  }

  private programKey(sceneId: number, type: LightType, index: number) {
    return `dmx_${sceneId}_${type}_${index}`;
  }

  getProgram(sceneId: number, type: LightType, index: number): FixtureProgram {
    const raw = localStorage.getItem(this.programKey(sceneId, type, index));
    if (raw) return JSON.parse(raw);
    // default empty program
    return { sceneId, lightType: type, lightIndex: index, duration: 60, effects: [] };
  }

  saveProgram(program: FixtureProgram) {
    localStorage.setItem(
      this.programKey(program.sceneId, program.lightType, program.lightIndex),
      JSON.stringify(program)
    );
  }
}
