import { Component, ElementRef, ViewChild, AfterViewInit, NgZone } from '@angular/core';
import { IonicModule, ToastController, NavController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { DragDropModule, CdkDragMove, CdkDragEnd } from '@angular/cdk/drag-drop';
import { v4 as uuidv4 } from 'uuid';

import { SceneService } from '../../shared/scene.service';
import { DmxService } from '../../shared/dmx512.service';
import { FixtureProgram, DmxEffect, LightType, Scene } from '../../shared/scene.models';
import { DurationTicksPipe } from '../../shared/pipes/duration-ticks.pipe';

@Component({
  selector: 'app-dmx-program',
  standalone: true,
  imports: [
    IonicModule, CommonModule, ReactiveFormsModule, FormsModule,
    DragDropModule, DurationTicksPipe
  ],
  templateUrl: './dmx-program.component.html',
  styleUrls: ['./dmx-program.component.scss']
})
export class DmxProgramComponent implements AfterViewInit {
  @ViewChild('timelineEl') timelineEl!: ElementRef<HTMLDivElement>;

  sceneId!: number;
  lightType!: LightType;
  lightIndex!: number;

  program!: FixtureProgram;
  scene!: Scene;
  effectForm: FormGroup;

  pxPerSecond = 60;
  minPxPerSecond = 20;
  maxPxPerSecond = 200;
  tickStep = 1;
  snapStep = 0.1;

  get trackWidth(): number { return Math.max(1, this.program.duration) * this.pxPerSecond; }

  swatches: string[] = [
    '#ff0000', '#00ff00', '#0000ff', '#00ffff', '#ff00ff', 
    '#ffff00', '#ffbf00', '#ff9900', '#ff66b2', '#b57edc', 
    '#800080', '#4b0082', '#fff5e1', '#f0f8ff'
  ];

  isColorPopoverOpen = false;
  colorPopoverEvent: any = null;

  constructor(
    private route: ActivatedRoute,
    private fb: FormBuilder,
    private sceneSvc: SceneService,
    private dmxSvc: DmxService,
    private zone: NgZone,
    private toastCtrl: ToastController,
    private nav: NavController
  ) {
    this.sceneId = Number(this.route.snapshot.paramMap.get('sceneId'));
    this.lightType = (this.route.snapshot.paramMap.get('lightType') as LightType) || 'godox';
    this.lightIndex = Number(this.route.snapshot.paramMap.get('index'));
    
    this.scene = this.sceneSvc.getScene(this.sceneId)!;
    this.program = this.sceneSvc.getProgram(this.sceneId, this.lightType, this.lightIndex);

    this.effectForm = this.fb.group({
      type: ['value', Validators.required],
      startTime: [0, [Validators.required, Validators.min(0)]],
      duration: [5, [Validators.required, Validators.min(0.1)]],
      value: [128, [Validators.required, Validators.min(0), Validators.max(255)]],
      color: ['#3b82f6']
    });
  }

  ngAfterViewInit() { }

  secToPx = (sec: number) => sec * this.pxPerSecond;
  pxToSec = (px: number) => px / this.pxPerSecond;

  private clampStart(start: number, dur: number) {
    return Math.max(0, Math.min(start, this.program.duration - dur));
  }

  private clampDuration(start: number, dur: number) {
    return Math.max(0.1, Math.min(dur, this.program.duration - start));
  }

  private snap = (sec: number) => Math.round(sec / this.snapStep) * this.snapStep;

  onZoomChanged() { }

  onSnapChanged() {
    this.program.effects = this.program.effects.map(e => ({
      ...e,
      startTime: this.snap(this.clampStart(e.startTime, e.duration)),
      duration: this.snap(this.clampDuration(e.startTime, e.duration))
    }));
    this.saveProgram(false);
  }

  addEffect() {
    if (this.effectForm.invalid) return;
    const e = { id: uuidv4(), ...this.effectForm.value } as DmxEffect;

    e.startTime = this.snap(this.clampStart(e.startTime, e.duration));
    e.duration = this.snap(this.clampDuration(e.startTime, e.duration));

    const success = this.sceneSvc.addEffectToProgram(this.sceneId, this.lightType, this.lightIndex, e);
    
    if (success) {
      this.program = this.sceneSvc.getProgram(this.sceneId, this.lightType, this.lightIndex);
      this.effectForm.reset({
        type: 'value', startTime: 0, duration: 5, value: 128, color: '#3b82f6'
      });
    } else {
      this.showToast('Failed to add effect', 'danger');
    }
  }

  removeEffect(id: string) {
    const success = this.sceneSvc.removeEffectFromProgram(this.sceneId, this.lightType, this.lightIndex, id);
    
    if (success) {
      this.program = this.sceneSvc.getProgram(this.sceneId, this.lightType, this.lightIndex);
    } else {
      this.showToast('Failed to remove effect', 'danger');
    }
  }

  onDragMoved(ev: CdkDragMove, effect: DmxEffect) {
    const host = ev.source.element.nativeElement as HTMLElement;
    const baseLeft = parseFloat((host.style.left || '0').replace('px', '')) || 0;
    const trans = ev.source.getFreeDragPosition();
    const leftPx = baseLeft + trans.x;

    let newStart = this.pxToSec(leftPx);
    newStart = this.snap(this.clampStart(newStart, effect.duration));

    this.zone.run(() => (effect.startTime = newStart));
  }

  onDragEnded(ev: CdkDragEnd) {
    ev.source.reset();
    this.saveProgram(false);
  }

  startResize(effect: DmxEffect, edge: 'left' | 'right', mouseDown: MouseEvent) {
    mouseDown.preventDefault();
    const startX = mouseDown.clientX;
    const s0 = effect.startTime;
    const d0 = effect.duration;

    const move = (mm: MouseEvent) => {
      const dx = mm.clientX - startX;
      const dSec = this.pxToSec(dx);

      this.zone.run(() => {
        if (edge === 'right') {
          const dur = this.snap(this.clampDuration(s0, d0 + dSec));
          effect.duration = dur;
        } else {
          let newStart = this.snap(this.clampStart(s0 + dSec, d0));
          const dur = this.snap((s0 + d0) - newStart);
          effect.startTime = newStart;
          effect.duration = this.clampDuration(newStart, dur);
        }
      });
    };

    const up = async () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      await this.saveProgram(true);
    };

    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  async saveProgram(showToast = false) {
    try {
      this.sceneSvc.saveProgram(this.program);
      if (showToast) {
        await this.showToast('Program saved', 'success');
      }
    } catch (e) {
      console.error(e);
      await this.showToast('Save failed', 'danger');
    }
  }

  async onClickSave() {
    await this.saveProgram(true);
    this.nav.back();
  }

  get selectedColor(): string {
    return this.effectForm.get('color')?.value || '#3b82f6';
  }

  openColorPicker(ev: Event) {
    this.colorPopoverEvent = ev;
    this.isColorPopoverOpen = true;
  }

  pickColor(hex: string) {
    this.effectForm.patchValue({ color: hex });
    this.isColorPopoverOpen = false;
  }

  private async showToast(message: string, color: string = 'success') {
    const t = await this.toastCtrl.create({ 
      message, 
      duration: color === 'success' ? 900 : 1200, 
      color 
    });
    await t.present();
  }

  // Test DMX output
  async testDmxOutput() {
    const universe = this.dmxSvc.generateDmxUniverse(this.sceneId, 0);
    await this.dmxSvc.sendToEsp32(universe);
    this.showToast('DMX test signal sent', 'success');
  }
}