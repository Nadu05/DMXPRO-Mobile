import { Component, ElementRef, ViewChild, AfterViewInit, NgZone } from '@angular/core';
import { IonicModule, ToastController } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { DragDropModule } from '@angular/cdk/drag-drop';
import {  CdkDragMove } from '@angular/cdk/drag-drop';
import { v4 as uuidv4 } from 'uuid';
import { SceneService } from '../../shared/scene.service';
import { FixtureProgram, DmxEffect, LightType } from '../../shared/scene.models';
import { FormsModule } from '@angular/forms';
import { DurationTicksPipe } from '../../shared/pipes/duration-ticks.pipe';


@Component({
  selector: 'app-dmx-program',
  standalone: true,
  imports: [IonicModule, CommonModule, ReactiveFormsModule, DragDropModule, FormsModule, DurationTicksPipe],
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

  private containerPx = 1; // updated in ngAfterViewInit

  

  constructor(
    private route: ActivatedRoute,
    private fb: FormBuilder,
    private svc: SceneService,
    private zone: NgZone,
    private toastCtrl: ToastController
  ) {
    this.sceneId = Number(this.route.snapshot.paramMap.get('sceneId'));
    this.lightType = (this.route.snapshot.paramMap.get('lightType') as LightType) || 'godox';
    this.lightIndex = Number(this.route.snapshot.paramMap.get('index'));

    this.program = this.svc.getProgram(this.sceneId, this.lightType, this.lightIndex);

    this.effectForm = this.fb.group({
      type: ['value', Validators.required],
      startTime: [0, [Validators.required, Validators.min(0)]],
      duration: [5, [Validators.required, Validators.min(0.2)]],
      value: [128, [Validators.required, Validators.min(0), Validators.max(255)]],
      color: ['#3b82f6']
    });
  }

  ngAfterViewInit() {
    this.zone.runOutsideAngular(() => {
      const resizeObs = new ResizeObserver(entries => {
        for (const e of entries) {
          this.containerPx = e.contentRect.width;
        }
      });
      resizeObs.observe(this.timelineEl.nativeElement);
      this.containerPx = this.timelineEl.nativeElement.clientWidth || 1;
    });
  }

  // helpers
  secToPct(sec: number) { return (sec / this.program.duration) * 100; }
  pctToSec(pct: number) { return (pct / 100) * this.program.duration; }
  secToPx(sec: number) { return (sec / this.program.duration) * this.containerPx; }
  pxToSec(px: number) { return (px / this.containerPx) * this.program.duration; }

  addEffect() {
    if (this.effectForm.invalid) return;
    const e: DmxEffect = { id: uuidv4(), ...this.effectForm.value };
    // clamp inside timeline
    e.startTime = Math.max(0, Math.min(e.startTime, this.program.duration - 0.2));
    e.duration = Math.max(0.2, Math.min(e.duration, this.program.duration - e.startTime));
    this.program.effects.push(e);
    this.saveProgram();
  }

  removeEffect(id: string) {
    this.program.effects = this.program.effects.filter(e => e.id !== id);
    this.saveProgram();
  }

  onDragMoved(ev: CdkDragMove, effect: DmxEffect) {
    // convert absolute left px of the block to seconds
    const host = ev.source.element.nativeElement as HTMLElement;
    const leftPx = parseFloat((host.style.left || '0').replace('px',''));
    const newStart = this.pxToSec(leftPx);
    effect.startTime = Math.max(0, Math.min(newStart, this.program.duration - effect.duration));
  }

  startResize(effect: DmxEffect, edge: 'left'|'right', mouseDown: MouseEvent) {
    mouseDown.preventDefault();
    const startX = mouseDown.clientX;
    const initialStart = effect.startTime;
    const initialDur = effect.duration;

    const move = (mm: MouseEvent) => {
      const dx = mm.clientX - startX;          // px moved
      const dSec = this.pxToSec(dx);           // seconds moved
      if (edge === 'right') {
        effect.duration = Math.max(0.2, Math.min(initialDur + dSec, this.program.duration - initialStart));
      } else {
        const newStart = Math.max(0, Math.min(initialStart + dSec, initialStart + initialDur - 0.2));
        effect.duration = (initialStart + initialDur) - newStart;
        effect.startTime = newStart;
      }
    };

    const up = async () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      this.saveProgram();
      const t = await this.toastCtrl.create({ message: 'Effect updated', duration: 900 });
      t.present();
    };

    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }

  saveProgram() {
    this.svc.saveProgram(this.program);
  }
}
