import { Component, EventEmitter, Output, computed, signal } from '@angular/core';
import { CUSTOM_FIELDS, CUSTOM_PREFIX, CustomField, Filter } from './data';

const OPS: Record<string, string[]> = {
  date: ['is after', 'is before', 'is on', 'is between', 'is in the last'],
  number: ['is more than', 'is less than', 'equals', 'is between'],
  text: ['contains', 'is', 'starts with', "doesn't contain"],
  select: ['is', 'is not'],
};
const fmtDate = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** "Custom filter…": pick any field on the project record, then define the rule (dates, numbers, text or a list). */
@Component({
  selector: 'wc-custom-filter',
  standalone: true,
  template: `
  <span class="cf">
    <select class="sel sm" (change)="pick($any($event.target).value)" aria-label="Custom filter field">
      <option value="" disabled [selected]="!field()">Choose a field…</option>
      @for (g of groups; track g) {
        <optgroup [label]="g">@for (f of byGroup(g); track f.key) { <option [value]="f.key" [selected]="field()?.key === f.key">{{ f.label }}</option> }</optgroup>
      }
    </select>
    @if (field(); as f) {
      <select class="sel sm" (change)="op.set($any($event.target).value); b.set('')" aria-label="Condition">
        @for (o of ops(); track o) { <option [value]="o" [selected]="op() === o">{{ o }}</option> }
      </select>
      @switch (f.kind) {
        @case ('date') {
          @if (op() === 'is in the last') {
            <input class="inp sm num" type="number" min="1" placeholder="30" [value]="a()" (input)="a.set($any($event.target).value)" aria-label="Number of days"/><span class="unit">days</span>
          } @else {
            <input class="inp sm date" type="date" [value]="a()" (input)="a.set($any($event.target).value)" [attr.aria-label]="op() === 'is between' ? 'Start date' : 'Date'"/>
            @if (op() === 'is between') { <span class="unit">and</span><input class="inp sm date" type="date" [value]="b()" (input)="b.set($any($event.target).value)" aria-label="End date"/> }
          }
        }
        @case ('number') {
          @if (f.prefix) { <span class="unit">{{ f.prefix }}</span> }
          <input class="inp sm num" type="number" [value]="a()" (input)="a.set($any($event.target).value)" aria-label="Value"/>
          @if (op() === 'is between') { <span class="unit">and</span><input class="inp sm num" type="number" [value]="b()" (input)="b.set($any($event.target).value)" aria-label="Upper value"/> }
          @if (f.unit) { <span class="unit">{{ f.unit }}</span> }
        }
        @case ('select') {
          <select class="sel sm" (change)="a.set($any($event.target).value)" aria-label="Value">
            <option value="" [selected]="!a()">Value…</option>
            @for (v of f.values || []; track v) { <option [value]="v">{{ v }}</option> }
          </select>
        }
        @default { <input class="inp sm" placeholder="e.g. Maricopa" [value]="a()" (input)="a.set($any($event.target).value)" aria-label="Value"/> }
      }
    }
    <button class="btn sm primary" [disabled]="!valid()" (click)="emit()">Add</button>
  </span>`,
  styles: [`
    .cf { display: inline-flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .cf .sel { width: auto; }
    .cf .inp { width: 140px; }
    .cf .inp.num { width: 90px; }
    .cf .inp.date { width: 150px; }
    .unit { font-size: 13px; color: var(--text-muted); }
  `],
})
export class CustomFilterComponent {
  @Output() add = new EventEmitter<Filter>();
  fields = CUSTOM_FIELDS;
  groups = [...new Set(CUSTOM_FIELDS.map(f => f.group))];
  field = signal<CustomField | null>(null);
  op = signal(''); a = signal(''); b = signal('');
  ops = computed(() => OPS[this.field()?.kind || 'text']);
  byGroup(g: string) { return this.fields.filter(f => f.group === g); }
  pick(k: string) { const f = this.fields.find(x => x.key === k) || null; this.field.set(f); this.op.set(f ? OPS[f.kind][0] : ''); this.a.set(''); this.b.set(''); }
  valid = computed(() => !!this.field() && !!this.a().trim() && (this.op() !== 'is between' || !!this.b().trim()));
  describe(): string {
    const f = this.field()!; const op = this.op(); const a = this.a().trim(), b = this.b().trim();
    const v = (x: string) => f.kind === 'date' ? fmtDate(x) : f.kind === 'number' ? `${f.prefix || ''}${Number(x).toLocaleString('en-US')}${f.unit ? ' ' + f.unit : ''}` : f.kind === 'text' ? `"${x}"` : x;
    if (op === 'is in the last') return `${op} ${a} ${a === '1' ? 'day' : 'days'}`;
    if (op === 'is between') return `${op} ${v(a)} and ${v(b)}`;
    return `${op} ${v(a)}`;
  }
  emit() { if (!this.valid()) return; this.add.emit({ field: CUSTOM_PREFIX + this.field()!.key, values: [this.describe()] }); this.field.set(null); this.a.set(''); this.b.set(''); }
}
