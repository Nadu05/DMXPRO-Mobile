import { Routes } from '@angular/router';
import { AddScenesComponent } from './add-scenes/add-scenes.component';
import { SceneDetailsComponent } from './scene-details/scene-details.component';
import { DmxProgramComponent } from './dmx-program/dmx-program.component';
import { MotorControlComponent } from './motor-control/motor-control.component';
import { MotorControlPage } from './test/test.component';
import { DmxScenePlayerComponent } from './preprogramed-play/preprogramed-play.component';

export const routes: Routes = [
  { path: 'add', component: AddScenesComponent },
  { path: 'test', component: MotorControlPage },
  { path: 'motor', component: MotorControlComponent },
  { path: 'scene-details/:id', component: SceneDetailsComponent },
  { path: 'dmx-program/:sceneId/:lightType/:index', component: DmxProgramComponent },
  { path: '', component: DmxScenePlayerComponent },

];
