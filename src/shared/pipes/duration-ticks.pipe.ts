import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ 
  name: 'durationTicks',
  standalone: true
})
export class DurationTicksPipe implements PipeTransform {
  transform(duration: number): number[] {
    if (!duration || duration <= 0) return [];
    const count = Math.ceil(duration) + 1; // +1 to include the 0
    return Array.from({length: count}, (_, i) => i);
  }
}