import { Component } from '@angular/core';
import { IonicModule, PopoverController } from '@ionic/angular';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-scene-popover',
  standalone: true,
  imports: [IonicModule, CommonModule, ReactiveFormsModule],
  templateUrl: './scenes-popover.component.html',
})
export class ScenePopoverComponent {
  form: FormGroup;
  
  constructor(
    private fb: FormBuilder, 
    private popoverCtrl: PopoverController
  ) {
    this.form = this.fb.group({
      name: ['', Validators.required],
      godox: [0, [Validators.required, Validators.min(0)]],
      dj: [0, [Validators.required, Validators.min(0)]],
      moving: [0, [Validators.required, Validators.min(0)]],
    });
  }
  
  close(action: 'cancel' | 'go') {
    if (action === 'go' && this.form.valid && this.validateForm()) {
      this.popoverCtrl.dismiss(this.form.value);
    } else {
      this.popoverCtrl.dismiss();
    }
  }

  validateForm(): boolean {
    const values = this.form.value;
    return values.godox > 0 || values.dj > 0 || values.moving > 0;
  }

  onSubmit() {
    if (this.form.valid && this.validateForm()) {
      this.close('go');
    }
  }
}