import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'durationTicks',
  standalone: true
})
export class DurationTicksPipe implements PipeTransform {
  /**
   * Create an array of tick positions (in seconds) from 0 to duration,
   * spaced by `step` seconds.
   *
   * @param duration total length in seconds
   * @param step     spacing between ticks in seconds (default 1)
   */
  transform(duration: number, step: number = 1): number[] {
    const d = Number(duration);
    const s = Number(step);

    if (!isFinite(d) || d <= 0) return [0];
    const safeStep = isFinite(s) && s > 0 ? s : 1;

    const count = Math.floor(d / safeStep) + 1; // include 0
    const ticks = Array.from({ length: count }, (_, i) => +(i * safeStep).toFixed(6));

    // Ensure we include the exact duration as a final tick if it's not aligned
    const last = ticks[ticks.length - 1];
    const diff = Math.abs(last - d);
    if (diff > 1e-6) {
      ticks.push(+d.toFixed(6));
    }
    return ticks;
  }
}
