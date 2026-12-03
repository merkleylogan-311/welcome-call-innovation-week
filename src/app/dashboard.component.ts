import { Component, computed, inject, signal } from '@angular/core';
import { Store } from './store';
import { FiltersComponent } from './filters.component';
import { IconComponent } from './icon.component';
import { REPS, STATES, STATUS_LABEL, SURVEYS_BY_STATE, CUSTOMER_ACTIVITY } from './data';
import { DecimalPipe } from '@angular/common';

@Component({
  selector: 'wc-dashboard',
  standalone: true,
  imports: [FiltersComponent, IconComponent, DecimalPipe],
  template: `
  <header class="page-head">
    <div>
      <h1>Good morning, Justin</h1>
      <p class="muted">{{ s.counts()['needs-review'] }} calls need review and {{ stale().length }} homeowners haven't finished.</p>
    </div>
    <div class="head-actions">
      <button class="btn icon-only gear-btn" (click)="customize.set(!customize())" [attr.aria-expanded]="customize()" aria-label="Customize dashboard" title="Customize dashboard"><sh-icon name="settings-gear" [size]="18"/></button>
    </div>
  </header>

  @if (customize()) {
    <section class="card customize" aria-label="Choose dashboard widgets">
      <p class="eyebrow">Show on my dashboard</p>
      <div class="switches">
        @for (w of s.widgets(); track w.id) {
          <label class="sw"><input type="checkbox" role="switch" [checked]="w.on" (change)="s.toggleWidget(w.id)"/><span class="track"></span>{{ w.title }}</label>
        }
      </div>
    </section>
  }

  <wc-filters />

  <section class="kpis" aria-label="Key numbers">
    <button class="card kpi" (click)="open('all')">
      <span class="eyebrow">Sent</span><strong class="num">{{ total() }}</strong><span class="muted small">{{ s.rangeLabel() }}</span></button>
    <button class="card kpi" (click)="open('completed')">
      <span class="eyebrow">Completion rate</span><strong class="num">{{ rate() }}%</strong><span class="muted small">{{ done() }} of {{ total() }} finished</span></button>
    <button class="card kpi warn" (click)="open('needs-review')">
      <span class="kpi-head"><span class="eyebrow">Needs review</span>
        <span class="info-tip" tabindex="0" role="note" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()"
          aria-label="Needs review: a call lands here when the homeowner's answer hit a flag on a question, ID verification failed, or someone else was influencing the homeowner on the call.">
          <sh-icon name="info" [size]="14"/>
          <span class="tip wide" aria-hidden="true"><strong>A call needs review when:</strong>
            <span class="tip-li">The homeowner's answer hit a flag on a question</span>
            <span class="tip-li">ID verification failed</span>
            <span class="tip-li">Someone else was influencing the homeowner on the call</span></span>
        </span></span><strong class="num">{{ s.counts()['needs-review'] }}</strong><span class="small link-text">Open the review queue</span></button>
  </section>

  <div class="grid">
    @if (s.isOn('attention')) {
      <section class="card span2" aria-labelledby="att">
        <div class="card-head"><h2 id="att">Needs attention</h2><button class="link" (click)="open('needs-review')">See all</button></div>
        @if (attention().length) {
          <ul class="att">
            @for (c of attention(); track c.id) {
              <li>
                <button class="att-row" (click)="s.go('call', c.id)">
                  <span class="pill" [class]="'pill ' + c.status">{{ labels[c.status] }}</span>
                  <span class="who"><strong>{{ c.name }}</strong><span class="muted small">{{ c.city }}, {{ c.state }} · {{ c.rep }}</span></span>
                  <sh-icon name="chevron-right" [size]="16"/>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="empty">Nothing needs attention for these filters. New flags show up here as soon as a homeowner answers.</p>
        }
      </section>
    }

    @if (s.isOn('funnel')) {
      <section class="card" aria-labelledby="fun">
        <div class="card-head"><h2 id="fun">Completion funnel</h2></div>
        <div class="funnel">
          @for (f of funnel(); track f.label; let i = $index) {
            <div class="fstep">
              <div class="flabel"><span class="fname">{{ f.label }}<span class="info-tip" tabindex="0" role="note" [attr.aria-label]="f.label + ': ' + defs[f.label]"><sh-icon name="info" [size]="14"/><span class="tip" aria-hidden="true">{{ defs[f.label] }}</span></span></span><strong class="num-sm">{{ f.n }}</strong></div>
              <div class="fbar"><span [style.width.%]="total() ? f.n / total() * 100 : 0" [style.background]="'var(--chart-seq-' + (i + 1) + ')'"></span></div>
            </div>
          }
          @for (f of dropOff(); track f.key) {
            <button class="fstep drop" (click)="open(f.key)" [attr.aria-label]="f.label + ': ' + f.n + ' calls. Show them'">
              <div class="flabel"><span class="fname">{{ f.label }}<span class="info-tip" tabindex="0" role="note" [attr.aria-label]="f.label + ': ' + defs[f.label]" (click)="$event.stopPropagation()"><sh-icon name="info" [size]="14"/><span class="tip" aria-hidden="true">{{ defs[f.label] }}</span></span></span><strong class="num-sm">{{ f.n }}</strong></div>
              <div class="fbar"><span [style.width.%]="total() ? f.n / total() * 100 : 0" [style.background]="f.color"></span></div>
            </button>
          }
        </div>
      </section>
    }

    @if (s.isOn('trend')) {
      <section class="card span2" aria-labelledby="tr">
        <div class="card-head"><h2 id="tr">Welcome calls over time</h2>
          <span class="legend"><i class="k1"></i>Sent <i class="k2"></i>Completed</span></div>
        <svg class="line" viewBox="0 0 600 200" preserveAspectRatio="none" role="img" [attr.aria-label]="'Calls sent and completed per ' + bucketName()">
          @for (g of [0, 1, 2, 3]; track g) { <line x1="36" x2="600" [attr.y1]="20 + g * 50" [attr.y2]="20 + g * 50" class="gl"/> }
          @for (g of [0, 1, 2, 3]; track g) { <text x="28" [attr.y]="24 + g * 50" class="ax" text-anchor="end">{{ Math.round(trendMax() * (3 - g) / 3) }}</text> }
          <polyline [attr.points]="pts('sent')" class="s1"/>
          <polyline [attr.points]="pts('done')" class="s2"/>
        </svg>
        <div class="xaxis">@for (b of trend(); track $index) { <span>{{ trend().length < 8 || $index % 2 === 0 ? b.label : '' }}</span> }</div>
      </section>
    }

    @if (s.isOn('dropoff')) {
      <section class="card" aria-labelledby="dr">
        <div class="card-head"><h2 id="dr">Where people stop</h2></div>
        @if (drop().length) {
          <ul class="bars">
            @for (d of drop(); track d.step; let i = $index) {
              <li><span class="bl">{{ d.step }}</span>
                <span class="bt"><span [style.width.%]="d.n / drop()[0].n * 100" [class.hot]="i === 0"></span></span>
                <strong class="num-sm">{{ d.n }}</strong></li>
            }
          </ul>
          <p class="muted small">{{ drop()[0].step }} loses the most homeowners. <button class="link" (click)="s.go('builder')">Edit that step</button></p>
        } @else { <p class="empty">No incomplete calls for these filters.</p> }
      </section>
    }

    @if (s.isOn('reps')) {
      <section class="card span3" aria-labelledby="rp">
        <div class="card-head"><h2 id="rp">Rep scorecard</h2><span class="muted small">Sorted by flag rate</span></div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr><th>Rep</th><th class="r">Sent</th><th class="r">Completed</th><th class="r">Median time</th><th class="r">Flagged calls</th><th class="r" title="Flagged calls ÷ calls sent">Flag rate</th></tr></thead>
          <tbody>
            @for (r of reps(); track r.rep) {
              <tr (click)="s.rep.set(r.rep); open('all')" class="click">
                <td><strong>{{ r.rep }}</strong></td><td class="r num-sm">{{ r.sent }}</td><td class="r num-sm">{{ r.rate }}%</td>
                <td class="r num-sm">{{ r.median }} min</td>
                <td class="r num-sm">{{ r.flagged }}</td>
                <td class="r num-sm">{{ r.flagPct }}%</td>
              </tr>
            }
          </tbody>
        </table></div>
      </section>
    }

    @if (s.isOn('location')) {
      <section class="card" aria-labelledby="lc">
        <div class="card-head"><h2 id="lc">Calls by state</h2></div>
        <ul class="bars">
          @for (d of byState(); track d.k) {
            <li><span class="bl">{{ d.k }}</span><span class="bt"><span [style.width.%]="d.n / byState()[0].n * 100"></span></span><strong class="num-sm">{{ d.n }}</strong></li>
          }
        </ul>
      </section>
    }

    @if (s.isOn('device')) {
      <section class="card" aria-labelledby="dv">
        <div class="card-head"><h2 id="dv">Devices</h2></div>
        <ul class="bars">
          @for (d of byDevice(); track d.k) {
            <li><span class="bl">{{ d.k }}</span><span class="bt"><span [style.width.%]="d.n / total() * 100"></span></span><strong class="num-sm">{{ pctOf(d.n) }}%</strong></li>
          }
        </ul>
        <p class="muted small">Most homeowners take the call on a phone, so the call is designed phone-first.</p>
      </section>
    }
  </div>

  @if (s.isOn('surveyLocation') || s.isOn('activity')) {
  <div class="grid2">
    @if (s.isOn('surveyLocation')) {
      <section class="card" aria-labelledby="sbl">
        <div class="card-head"><h2 id="sbl">Surveys by location</h2><span class="muted small">{{ locTotal() | number }} surveys, all time</span></div>
        <div class="chart-ctl">
          <select class="sel" (change)="locState.set($any($event.target).value)" aria-label="Select by state">
            <option value="" [selected]="!locState()">All states</option>
            @for (d of locData; track d.abbr) { <option [value]="d.abbr" [selected]="locState() === d.abbr">{{ d.abbr }}, {{ d.name }}</option> }
          </select>
          @if (locPick(); as d) {
            <span class="chart-note"><strong>{{ d.name }}:</strong> {{ d.n | number }} surveys · {{ (d.n / locTotal() * 100).toFixed(1) }}% of all · #{{ d.rank }} of {{ locData.length }}</span>
          }
        </div>
        <div class="hscroll">
          <svg [attr.width]="locW" height="300" [attr.viewBox]="'0 0 ' + locW + ' 300'" role="img" aria-label="Surveys by state, highest first">
            @for (t of locTicks(); track t) {
              <line class="gl" [attr.x1]="48" [attr.x2]="locW - 6" [attr.y1]="locY(t)" [attr.y2]="locY(t)"/>
              <text class="tk" x="42" [attr.y]="locY(t) + 4" text-anchor="end">{{ t | number }}</text>
            }
            @for (d of locData; track d.abbr; let i = $index) {
              <g class="b" [class.dim]="locState() && locState() !== d.abbr" (click)="locState.set(locState() === d.abbr ? '' : d.abbr)">
                <title>{{ d.name }}: {{ d.n | number }} surveys</title>
                <rect [attr.x]="56 + i * 40" [attr.y]="locY(d.n)" width="28" [attr.height]="200 - locY(d.n) + 10" rx="3" class="bar1"/>
                <text class="xl" [attr.transform]="'translate(' + (70 + i * 40) + ',222) rotate(-40)'" text-anchor="end">{{ d.abbr }}, {{ d.name }}</text>
              </g>
            }
          </svg>
        </div>
      </section>
    }
    @if (s.isOn('activity')) {
      <section class="card" aria-labelledby="tca">
        <div class="card-head"><h2 id="tca">Total customer activity</h2><span class="muted small">New customers per month</span></div>
        <div class="chart-ctl">
          <select class="sel" (change)="actYear.set($any($event.target).value)" aria-label="Year">
            @for (y of actYears; track y) { <option [value]="y" [selected]="actYear() === y">{{ y === '2026' ? 'This year (2026)' : y }}</option> }
          </select>
          <span class="chart-note"><strong>Total customers:</strong> {{ actTotal() | number }}</span>
        </div>
        <svg class="act" viewBox="0 0 620 280" role="img" [attr.aria-label]="'New customers per month in ' + actYear()">
          @for (t of actTicks(); track t) {
            <line class="gl" x1="52" x2="614" [attr.y1]="actY(t)" [attr.y2]="actY(t)"/>
            <text class="tk" x="46" [attr.y]="actY(t) + 4" text-anchor="end">{{ t | number }}</text>
          }
          @for (v of actData(); track $index; let i = $index) {
            <g class="b">
              <title>{{ months[i] }} {{ actYear() }}: {{ v === null ? 'not reached yet' : (v | number) + ' customers' }}</title>
              @if (v !== null) { <rect [attr.x]="60 + i * 46.5" [attr.y]="actY(v)" width="32" [attr.height]="240 - actY(v)" rx="3" class="bar2"/> }
              @else { <rect [attr.x]="60 + i * 46.5" y="236" width="32" height="4" rx="2" class="bar-empty"/> }
              <text class="xl" [attr.x]="76 + i * 46.5" y="260" text-anchor="middle">{{ months[i] }}</text>
            </g>
          }
        </svg>
      </section>
    }
  </div>
  }
  `,
  styleUrls: ['./admin.css'],
})
export class DashboardComponent {
  s = inject(Store);
  Math = Math;
  labels = STATUS_LABEL;
  customize = signal(false);

  total = computed(() => this.s.inScope().length);
  done = computed(() => this.s.inScope().filter(c => c.status === 'completed' || c.status === 'needs-review').length);
  rate = computed(() => this.total() ? Math.round(this.done() / this.total() * 100) : 0);
  median = computed(() => {
    const m = this.s.inScope().map(c => c.minutes).filter((x): x is number => x != null).sort((a, b) => a - b);
    return m.length ? m[Math.floor(m.length / 2)].toFixed(1) : '0';
  });
  stale = computed(() => this.s.inScope().filter(c => c.status === 'incomplete' && c.sentDaysAgo >= 2));
  attention = computed(() => [
    ...this.s.inScope().filter(c => c.status === 'needs-review').sort((a, b) => b.flags.length - a.flags.length || a.sentDaysAgo - b.sentDaysAgo),
    ...this.stale().sort((a, b) => a.sentDaysAgo - b.sentDaysAgo),
  ].slice(0, 6));

  funnel = computed(() => {
    const c = this.s.inScope();
    const started = c.filter(x => x.status !== 'canceled').length;
    return [{ label: 'Sent', n: c.length }, { label: 'Started', n: started }, { label: 'Completed', n: this.done() }];
  });

  defs: Record<string, string> = {
    'Sent': 'Welcome call emails sent to homeowners in this time frame.',
    'Started': 'The homeowner opened the call and answered at least one step.',
    'Completed': 'The homeowner finished every step, flagged or not.',
    'Incomplete': 'The homeowner started the call but stopped partway.',
    'Canceled': 'The call was canceled before the homeowner started it.',
  };
  dropOff = computed(() => {
    const c = this.s.inScope();
    return [
      { key: 'incomplete', label: 'Incomplete', n: c.filter(x => x.status === 'incomplete').length, color: 'var(--status-danger-text)' },
      { key: 'canceled', label: 'Canceled', n: c.filter(x => x.status === 'canceled').length, color: 'var(--status-neutral-text)' },
    ];
  });

  // ----- bottom charts -----
  locData = [...SURVEYS_BY_STATE].sort((a, b) => b.n - a.n).map((d, i) => ({ ...d, rank: i + 1 }));
  locW = Math.max(640, 64 + this.locData.length * 40);
  locState = signal('');
  locPick = computed(() => this.locData.find(d => d.abbr === this.locState()) || null);
  locTotal = computed(() => this.locData.reduce((a, d) => a + d.n, 0));
  private locMax = computed(() => niceMax(this.locData[0]?.n || 1));
  locTicks = computed(() => ticks(this.locMax()));
  locY(v: number) { return 210 - (v / this.locMax()) * 190; }
  months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  actYears = Object.keys(CUSTOMER_ACTIVITY).sort().reverse();
  actYear = signal('2026');
  actData = computed(() => CUSTOMER_ACTIVITY[this.actYear()] || []);
  actTotal = computed(() => this.actData().reduce((a: number, v) => a + (v || 0), 0));
  private actMax = computed(() => niceMax(Math.max(1, ...this.actData().map(v => v || 0))));
  actTicks = computed(() => ticks(this.actMax()));
  actY(v: number) { return 240 - (v / this.actMax()) * 220; }

  bucketName = computed(() => this.s.range() > 120 ? 'month' : this.s.range() <= 21 ? 'day' : 'week');
  trend = computed(() => {
    const r = this.s.range();
    const size = r > 120 ? 30 : r <= 21 ? 1 : 7; const n = Math.max(1, Math.ceil((r + 1) / size));
    const out = Array.from({ length: n }, () => ({ label: '', sent: 0, done: 0 }));
    const now = new Date(2026, 10, 27);
    out.forEach((b, i) => {
      const d = new Date(now); d.setDate(d.getDate() - (n - 1 - i) * size);
      b.label = size !== 30 ? `${d.toLocaleString('en-US', { month: 'short' })} ${d.getDate()}` : d.toLocaleString('en-US', { month: 'short' });
    });
    this.s.inScope().forEach(c => {
      const i = n - 1 - Math.floor(c.sentDaysAgo / size); if (i < 0) return;
      out[i].sent++; if (c.status === 'completed' || c.status === 'needs-review') out[i].done++;
    });
    return out;
  });
  trendMax = computed(() => Math.max(3, ...this.trend().map(b => b.sent)));
  pts(k: 'sent' | 'done') {
    const t = this.trend(), max = this.trendMax();
    return t.map((b, i) => `${36 + (i / Math.max(1, t.length - 1)) * 560},${170 - (b[k] / max) * 150}`).join(' ');
  }

  drop = computed(() => {
    const m = new Map<string, number>();
    this.s.inScope().filter(c => c.status === 'incomplete' && c.stoppedAt).forEach(c => m.set(c.stoppedAt!, (m.get(c.stoppedAt!) || 0) + 1));
    return [...m].map(([step, n]) => ({ step, n })).sort((a, b) => b.n - a.n);
  });

  reps = computed(() => REPS.map(rep => {
    const c = this.s.calls().filter(x => this.s.inRange(x.sentDaysAgo) && (this.s.state() === 'all' || x.state === this.s.state()) && x.rep === rep);
    const done = c.filter(x => x.status === 'completed' || x.status === 'needs-review');
    const mins = done.map(x => x.minutes!).sort((a, b) => a - b);
    return {
      rep, sent: c.length, rate: c.length ? Math.round(done.length / c.length * 100) : 0,
      median: mins.length ? mins[Math.floor(mins.length / 2)].toFixed(1) : '0',
      flagged: c.filter(x => x.flags.length).length,
      promises: c.filter(x => x.flags.some(f => f.kind === 'promise')).length,
      ratio: c.length ? c.filter(x => x.flags.length).length / c.length : 0,
      flagPct: c.length ? Math.round(c.filter(x => x.flags.length).length / c.length * 100) : 0,
    };
  }).filter(r => r.sent).sort((a, b) => b.ratio - a.ratio));

  byState = computed(() => STATES.map(k => ({ k, n: this.s.inScope().filter(c => c.state === k).length })).filter(x => x.n).sort((a, b) => b.n - a.n));
  byDevice = computed(() => ['Phone', 'Tablet', 'Desktop'].map(k => ({ k, n: this.s.inScope().filter(c => c.device === k).length })));
  pctOf(n: number) { return this.total() ? Math.round(n / this.total() * 100) : 0; }

  open(st: any) { this.s.statuses.set(st === 'all' ? [] : [st]); this.s.go('calls'); }
}

function niceStep(max: number) { const raw = max / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
function niceMax(max: number) { const st = niceStep(max); return Math.ceil(max / st) * st; }
function ticks(max: number) { const st = niceStep(max); const out: number[] = []; for (let v = 0; v <= max + 1e-9; v += st) out.push(Math.round(v)); return out; }
