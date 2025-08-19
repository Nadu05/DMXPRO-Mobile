import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { SceneService } from '../../shared/scene.service';
import { LightType } from '../../shared/scene.models';

@Component({
  selector: 'app-scene-details',
  standalone: true,
  imports: [IonicModule, CommonModule, RouterModule],
  templateUrl: './scene-details.component.html',
})
export class SceneDetailsComponent {
  sceneId!: number;
  scene?: { name: string; godox: number; dj: number; moving: number };
  lights: { type: LightType; label: string; index: number }[] = [];

  constructor(private route: ActivatedRoute, private router: Router, private sceneSvc: SceneService) {
    this.sceneId = Number(this.route.snapshot.paramMap.get('id'));
    const scenes = this.sceneSvc.getScenes();
    this.scene = scenes[this.sceneId];

    if (this.scene) {
      for (let i = 1; i <= this.scene.godox; i++) this.lights.push({ type: 'godox', label: `Godox ${i}`, index: i });
      for (let i = 1; i <= this.scene.moving; i++) this.lights.push({ type: 'moving', label: `Moving ${i}`, index: i });
      for (let i = 1; i <= this.scene.dj; i++) this.lights.push({ type: 'dj', label: `DJ ${i}`, index: i });
    }
  }

  openProgram(light: { type: LightType; index: number }) {
    this.router.navigate(['/dmx-program', this.sceneId, light.type, light.index]);
  }
}
