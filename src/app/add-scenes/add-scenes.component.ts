import { Component } from '@angular/core';
import { IonicModule, PopoverController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { SceneService } from '../../shared/scene.service';
import { Scene } from '../../shared/scene.models';
import { ScenePopoverComponent } from '../scenes-popover/scenes-popover.component';

@Component({
  selector: 'app-add-scenes',
  standalone: true,
  imports: [IonicModule, CommonModule, RouterModule],
  templateUrl: './add-scenes.component.html',
  styleUrls: ['./add-scenes.component.scss']
})
export class AddScenesComponent {
  scenes: Scene[] = [];

  constructor(
    private popoverCtrl: PopoverController, 
    private sceneSvc: SceneService
  ) {
    this.loadScenes();
  }

  private loadScenes() {
    this.scenes = this.sceneSvc.getScenes();
  }

  async openAddScene(ev: any) {
    const popover = await this.popoverCtrl.create({
      component: ScenePopoverComponent,
      event: ev,
      translucent: true
    });
    
    await popover.present();
    const { data } = await popover.onDidDismiss();
    
    if (data) {
      this.sceneSvc.addScene(data);
      this.loadScenes();
    }
  }

  deleteScene(sceneId: number) {
    if (confirm('Are you sure you want to delete this scene?')) {
      const success = this.sceneSvc.deleteScene(sceneId);
      if (success) {
        this.loadScenes();
      }
    }
  }

  exportData() {
    const data = this.sceneSvc.exportData();
    this.downloadFile(data, 'dmx-scenes.json', 'application/json');
  }

  importData(event: any) {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        const success = this.sceneSvc.importData(content);
        if (success) {
          this.loadScenes();
          alert('Scenes imported successfully!');
        } else {
          alert('Failed to import scenes. Invalid file format.');
        }
      };
      reader.readAsText(file);
    }
  }

  private downloadFile(data: string, filename: string, type: string) {
    const blob = new Blob([data], { type });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.URL.revokeObjectURL(url);
  }
}