import { Component, Input, inject } from '@angular/core';
import { Store } from './store';
import { REPS, STATES, STATUS_LABEL, Status } from './data';
import { IconComponent } from './icon.component';

@Component({
  selector: 'wc-filters',
  standalone: true,
  imports: [IconComponent],
  template: `
  <div class="filters" [class.bare]="bare" role="group" aria-label="Filter welcome calls">
    <label class="f"><span class="fl">Time frame</span>
      <select class="sel" (change)="setRange($any($event.target).value)">
        <option value="30" [selected]="!s.custom() && s.range() === 30">Last 30 days</option>
        <option value="90" [selected]="!s.custom() && s.range() === 90">Last 90 days</option>
        <option value="365" [selected]="!s.custom() && s.range() === 365">Last 12 months</option>
        <option value="custom" [selected]="!!s.custom()">Custom range…</option>
      </select></label>
    @if (s.custom(); as c) {
      <label class="f"><span>From</span>
        <input class="inp date" type="date" [value]="c.from" [max]="maxDate" (change)="s.setCustom($any($event.target).value, c.to)" /></label>
      <label class="f"><span>To</span>
        <input class="inp date" type="date" [value]="c.to" [min]="c.from" [max]="maxDate" (change)="s.setCustom(c.from, $any($event.target).value)" /></label>
    }
    <label class="f"><span class="fl">State</span>
      <select class="sel" [value]="s.state()" (change)="s.state.set($any($event.target).value)">
        <option value="all">All states</option>
        @for (st of states; track st) { <option [value]="st">{{ st }}</option> }
      </select></label>
    <label class="f"><span class="fl">Rep</span>
      <select class="sel" [value]="s.rep()" (change)="s.rep.set($any($event.target).value)">
        <option value="all">All reps</option>
        @for (r of reps; track r) { <option [value]="r">{{ r }}</option> }
      </select></label>
    @if (showStatus) {
      <label class="f"><span class="fl">Status</span>
        <select class="sel" [value]="s.statuses().length === 1 ? s.statuses()[0] : 'all'" (change)="s.statuses.set($any($event.target).value === 'all' ? [] : [$any($event.target).value])">
          <option value="all">All statuses</option>
          @for (k of statusKeys; track k) { <option [value]="k">{{ labels[k] }}</option> }
        </select></label>
    }
    @if (dirty()) { <button class="btn sm ghost" (click)="reset()">Clear filters</button> }
  </div>`,
  styles: [`.filters{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end}
    .f{display:grid;gap:4px;font:500 12px/1 Inter,sans-serif;color:var(--text-muted)}
    .sel{min-width:150px}
    .bare .fl{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    .date{width:160px;height:40px}`],
})
export class FiltersComponent {
  @Input() showStatus = false;
  /** Hide the field titles (the dropdowns' first option already says what they are). */
  @Input() bare = false;
  s = inject(Store);
  states = STATES; reps = REPS; labels = STATUS_LABEL;
  statusKeys = Object.keys(STATUS_LABEL) as Status[];
  maxDate = this.s.isoDaysAgo(0);
  dirty() { return !!this.s.custom() || this.s.range() !== 90 || this.s.state() !== 'all' || this.s.rep() !== 'all' || (this.showStatus && this.s.statuses().length > 0); }
  setRange(v: string) { if (v === 'custom') this.s.setCustom(this.s.isoDaysAgo(Math.min(this.s.range(), 30)), this.s.isoDaysAgo(0)); else this.s.setPreset(+v); }
  reset() { this.s.setPreset(90); this.s.state.set('all'); this.s.rep.set('all'); this.s.statuses.set([]); }
}
