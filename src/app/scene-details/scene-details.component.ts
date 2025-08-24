import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { SceneService } from '../../shared/scene.service';
import { DmxService } from '../../shared/dmx512.service';
import { LightType, Scene } from '../../shared/scene.models';

@Component({
  selector: 'app-scene-details',
  standalone: true,
  imports: [IonicModule, CommonModule, RouterModule],
  templateUrl: './scene-details.component.html',
})
export class SceneDetailsComponent {
  sceneId!: number;
  scene?: Scene;
  lights: { type: LightType; label: string; index: number }[] = [];
  isTesting: boolean = false;

  constructor(
    private route: ActivatedRoute, 
    private router: Router, 
    private sceneSvc: SceneService,
    private dmxSvc: DmxService
  ) {
    this.sceneId = Number(this.route.snapshot.paramMap.get('id'));
    this.loadScene();
  }

  private loadScene() {
    this.scene = this.sceneSvc.getScene(this.sceneId);
    
    if (this.scene) {
      this.lights = [];
      
      for (let i = 1; i <= this.scene.godox; i++) {
        this.lights.push({ type: 'godox', label: `Godox ${i}`, index: i });
      }
      for (let i = 1; i <= this.scene.moving; i++) {
        this.lights.push({ type: 'moving', label: `Moving ${i}`, index: i });
      }
      for (let i = 1; i <= this.scene.dj; i++) {
        this.lights.push({ type: 'dj', label: `DJ ${i}`, index: i });
      }
    }
  }

  openProgram(light: { type: LightType; index: number }) {
    this.router.navigate(['/dmx-program', this.sceneId, light.type, light.index]);
  }

  deleteScene() {
    if (confirm('Are you sure you want to delete this scene?')) {
      const success = this.sceneSvc.deleteScene(this.sceneId);
      if (success) {
        this.router.navigate(['/scenes']);
      }
    }
  }

  async testScene() {
    this.isTesting = true;
    try {
      await this.dmxSvc.startPlayback(this.sceneId, 30);
      setTimeout(() => {
        this.dmxSvc.stopPlayback();
        this.isTesting = false;
      }, 5000); // Test for 5 seconds
    } catch (error) {
      console.error('Test failed:', error);
      this.isTesting = false;
    }
  }

  stopTest() {
    this.dmxSvc.stopPlayback();
    this.isTesting = false;
  }
}