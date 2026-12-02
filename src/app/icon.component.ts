import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { ICONS } from './icons';

// Renders a SubHub Icon Library glyph as a CSS mask so it takes the colour of its label.
@Component({
  selector: 'sh-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="sh-icon" aria-hidden="true" [style]="st()"></span>`,
  styles: [`:host{display:inline-flex;flex:none} .sh-icon{display:inline-block;background-color:currentColor;
    mask-size:100% 100%;-webkit-mask-size:100% 100%;mask-repeat:no-repeat;-webkit-mask-repeat:no-repeat}`],
})
export class IconComponent {
  @Input() size = 20;
  url = '';
  st() { return { width: this.size + 'px', height: this.size + 'px', 'mask-image': this.url, '-webkit-mask-image': this.url }; }
  @Input() set name(n: string) {
    const svg = ICONS[n] ?? ICONS['placeholder'];
    if (!ICONS[n]) console.warn(`[SubHub icons] missing "${n}"`);
    this.url = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }
}
