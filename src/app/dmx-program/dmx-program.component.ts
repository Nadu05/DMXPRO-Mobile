import { Component, ElementRef, ViewChild, AfterViewInit, NgZone } from '@angular/core';
import { IonicModule, ToastController, NavController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { DragDropModule, CdkDragMove, CdkDragEnd } from '@angular/cdk/drag-drop';
import { v4 as uuidv4 } from 'uuid';

import { SceneService } from '../../shared/scene.service';
import { FixtureProgram, DmxEffect, LightType } from '../../shared/scene.models';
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
  effectForm: FormGroup;

  // timeline view controls
  pxPerSecond = 60;           // zoom level (px per second)
  minPxPerSecond = 20;
  maxPxPerSecond = 200;
  tickStep = 1;               // seconds between ruler major ticks
  snapStep = 0.1;             // seconds snapping granularity

  get trackWidth(): number { return Math.max(1, this.program.duration) * this.pxPerSecond; }

  constructor(
    private route: ActivatedRoute,
    private fb: FormBuilder,
    private svc: SceneService,
    private zone: NgZone,
    private toastCtrl: ToastController,
    private nav: NavController
  ) {
    this.sceneId = Number(this.route.snapshot.paramMap.get('sceneId'));
    this.lightType = (this.route.snapshot.paramMap.get('lightType') as LightType) || 'godox';
    this.lightIndex = Number(this.route.snapshot.paramMap.get('index'));
    this.program = this.svc.getProgram(this.sceneId, this.lightType, this.lightIndex);

    this.effectForm = this.fb.group({
      type: ['value', Validators.required],
      startTime: [0, [Validators.required, Validators.min(0)]],
      duration: [5, [Validators.required, Validators.min(0.1)]],
      value: [128, [Validators.required, Validators.min(0), Validators.max(255)]],
      color: ['#3b82f6']
    });
  }

  ngAfterViewInit() {}

  // px <-> sec helpers (use zoom, not container width)
  secToPx = (sec: number) => sec * this.pxPerSecond;
  pxToSec = (px: number) => px / this.pxPerSecond;

  private clampStart(start: number, dur: number) {
    return Math.max(0, Math.min(start, this.program.duration - dur));
  }
  private clampDuration(start: number, dur: number) {
    return Math.max(0.1, Math.min(dur, this.program.duration - start));
  }
  private snap = (sec: number) => Math.round(sec / this.snapStep) * this.snapStep;

  onZoomChanged() {
    // re-render only; nothing to save
  }

  onSnapChanged() {
    // optional: snap all existing blocks to new step
    this.program.effects = this.program.effects.map(e => ({
      ...e,
      startTime: this.snap(this.clampStart(e.startTime, e.duration)),
      duration:  this.snap(this.clampDuration(e.startTime, e.duration))
    }));
    this.saveProgram(false);
  }

  addEffect() {
    if (this.effectForm.invalid) return;
    const e = { id: uuidv4(), ...this.effectForm.value } as DmxEffect;

    e.startTime = this.snap(this.clampStart(e.startTime, e.duration));
    e.duration  = this.snap(this.clampDuration(e.startTime, e.duration));

    this.program.effects.push(e);
    this.saveProgram(false); // persist only

    this.effectForm.reset({
      type: 'value', startTime: 0, duration: 5, value: 128, color: '#3b82f6'
    });
  }

  removeEffect(id: string) {
    this.program.effects = this.program.effects.filter(e => e.id !== id);
    this.saveProgram(false);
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
    this.saveProgram(false); // persist only
  }

  startResize(effect: DmxEffect, edge: 'left'|'right', mouseDown: MouseEvent) {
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
          effect.duration  = this.clampDuration(newStart, dur);
        }
      });
    };

    const up = async () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      await this.saveProgram(true); // toast only
    };

    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  async saveProgram(showToast = false) {
    try {
      this.svc.saveProgram(this.program);
      if (showToast) {
        const t = await this.toastCtrl.create({ message: 'Program saved', duration: 900 });
        await t.present();
      }
    } catch (e) {
      console.error(e);
      const t = await this.toastCtrl.create({ message: 'Save failed', duration: 1200, color: 'danger' });
      await t.present();
    }
  }

  async onClickSave() {
    await this.saveProgram(true);
    this.nav.back(); // go to fixtures list
  }
}
// === Add: swatch data + popover state ===
swatches: string[] = [
  '#ff3b30','#ff9500','#ffcc00','#34c759','#5ac8fa','#007aff','#5856d6','#ff2d55',
  '#ffffff','#c7c7cc','#8e8e93','#000000',
  '#f44336','#e91e63','#9c27b0','#673ab7',
  '#3f51b5','#2196f3','#03a9f4','#00bcd4',
  '#009688','#4caf50','#8bc34a','#cddc39'
];

isColorPopoverOpen = false;
colorPopoverEvent: any = null;

// Read the current color from the reactive form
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
