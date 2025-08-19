import { Routes } from '@angular/router';
import { AddScenesComponent } from './add-scenes/add-scenes.component';
import { SceneDetailsComponent } from './scene-details/scene-details.component';
import { DmxProgramComponent } from './dmx-program/dmx-program.component';

export const routes: Routes = [
  { path: '', component: AddScenesComponent },
  { path: 'scene-details/:id', component: SceneDetailsComponent },
  { path: 'dmx-program/:sceneId/:lightType/:index', component: DmxProgramComponent },
  { path: '**', redirectTo: '' }
];
