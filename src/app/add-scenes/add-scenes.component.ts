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

  constructor(private popoverCtrl: PopoverController, private sceneSvc: SceneService) {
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
      this.scenes = this.sceneSvc.getScenes();
    }
  }
}
