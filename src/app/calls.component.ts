import { Component, computed, inject, signal } from '@angular/core';
import { Store } from './store';
import { FiltersComponent } from './filters.component';
import { IconComponent } from './icon.component';
import { STATUS_LABEL, Status, Call } from './data';
import { buildXlsx } from './xlsx';

@Component({
  selector: 'wc-calls',
  standalone: true,
  imports: [FiltersComponent, IconComponent],
  template: `
  <header class="page-head">
    <div><h1>Welcome calls</h1><p class="muted">Flagged calls sort to the top. Open one to review the answers, transcript and recording.</p></div>
  </header>

  <div class="scards" role="group" aria-label="Filter by status">
    @for (t of tabs; track t) {
      <button class="scard" [class]="'scard ' + t" [class.on]="!s.customer() && (t === 'all' ? !s.statuses().length : s.statuses().includes(t))"
        [attr.aria-pressed]="t === 'all' ? !s.statuses().length : s.statuses().includes(t)" (click)="pick(t)">
        <span class="sc-top"><span class="lbl">{{ t === 'all' ? 'All calls' : labels[t] }}</span></span>
        <strong class="n">{{ s.counts()[t] }}</strong>
      </button>
    }
  </div>
  @if (s.statuses().length) {
    <p class="muted small sc-note">Showing {{ s.statuses().length }} of 5 statuses. Select more cards to add them, or <button class="link" (click)="s.statuses.set([]); page.set(0)">show all</button>.</p>
  }

  <div class="find-stack">
  <label class="search calls-search"><sh-icon name="search" [size]="16"/>
    <input class="inp" placeholder="Search name, city, rep or job type" [value]="s.query()" (input)="s.query.set($any($event.target).value)" aria-label="Search welcome calls"/></label>

  @if (s.customer(); as k) {
    <div class="hist-bar" role="status">
      <sh-icon name="clock" [size]="16"/>
      <span><strong>Call history for {{ k.name }}</strong> <span class="muted hist-meta">· {{ k.city }}, {{ k.state }} · {{ s.customerCalls().length }} {{ s.customerCalls().length === 1 ? 'call' : 'calls' }}, newest first</span></span>
      <button class="btn sm" (click)="clearHistory()">Show all calls</button>
    </div>
  } @else {
  <wc-filters [bare]="true" />
  }
  </div>

  <section class="card flush sv-card">
    <div class="table-wrap"><table class="tbl">
      <thead><tr><th>Homeowner</th><th>Status</th><th>What happened</th><th class="col-st">Survey type</th><th class="col-jt">Job type</th><th class="r">Sent</th><th class="r"><span class="sr">Actions</span></th></tr></thead>
      <tbody>
        @for (c of rows(); track c.id) {
          <tr class="click" (click)="s.go('call', c.id)">
            <td><strong>{{ c.name }}</strong><div class="muted small">{{ c.city }}, {{ c.state }}</div></td>
            <td><span [class]="'pill ' + c.status">{{ labels[c.status] }}</span>@if (c.resolved) { <div class="muted small">Resolved</div> }</td>
            <td class="what">
              @if (c.flags.length) { <span class="flagtxt"><sh-icon name="flag" [size]="16"/>{{ c.flags[0].text }}</span>@if (c.flags.length > 1) { <span class="muted small"> +{{ c.flags.length - 1 }} more</span> } }
              @else if (c.status === 'incomplete') { Stopped at {{ c.stoppedAt }}<div class="muted small">Send a reminder from ⋯</div> }
              @else if (c.status === 'in-progress') { Taking the call now }
              @else if (c.status === 'canceled') { Canceled by contractor }
              @else { Nothing was flagged }
            </td>
            <td class="col-st">{{ stype(c).type }}@if (stype(c).co) { <div class="muted small">Change order</div> }</td>
            <td class="col-jt">{{ c.trade }}</td>
            <td class="r num-sm">{{ when(c.sentDaysAgo) }}</td>
            <td class="r menu-cell">
              <span class="row-acts">
                <button class="icon-btn" (click)="$event.stopPropagation(); toggleMenu(c.id)" aria-haspopup="menu" [attr.aria-expanded]="menuFor() === c.id" [attr.aria-label]="'More actions for ' + c.name">
                  <sh-icon name="more-horizontal" [size]="18"/></button>
                <button class="icon-btn open-btn" (click)="$event.stopPropagation(); s.go('call', c.id)" [attr.aria-label]="'Open call details for ' + c.name" title="Open call details">
                  <sh-icon name="chevron-right" [size]="18"/></button>
              </span>
              @if (menuFor() === c.id) {
                <div class="menu right" role="menu" (click)="$event.stopPropagation()">
                  <button role="menuitem" (click)="menuFor.set(null); viewHistory(c)"><sh-icon name="clock" [size]="16"/>View call history</button>
                  @if (c.status === 'incomplete') { <button role="menuitem" (click)="menuFor.set(null); s.resend(c.id)"><sh-icon name="email" [size]="16"/>Send reminder</button> }
                  <button role="menuitem" (click)="menuFor.set(null); exportRows([c], 'csv')"><sh-icon name="download" [size]="16"/>Export to CSV</button>
                  <button role="menuitem" (click)="menuFor.set(null); exportRows([c], 'xls')"><sh-icon name="download" [size]="16"/>Export as Excel</button>
                  <button role="menuitem" (click)="menuFor.set(null); details.set(c)"><sh-icon name="info" [size]="16"/>Details</button>
                </div>
              }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="7"><p class="empty">No welcome calls match these filters. <button class="link" (click)="clear()">Clear filters</button></p></td></tr>
        }
      </tbody>
    </table></div>
    <footer class="pager">
      <span class="muted small">{{ from() }}–{{ to() }} of {{ s.filtered().length }}</span>
      <div><button class="btn sm ghost" [disabled]="page() === 0" (click)="page.set(page() - 1)"><sh-icon name="chevron-left" [size]="16"/>Previous</button>
        <button class="btn sm ghost" [disabled]="to() >= s.filtered().length" (click)="page.set(page() + 1)">Next<sh-icon name="chevron-right" [size]="16"/></button></div>
    </footer>
  </section>

  @if (details(); as c) {
    <div class="scrim" (click)="details.set(null)">
      <section class="dlg" role="dialog" aria-modal="true" aria-labelledby="cd-t" (click)="$event.stopPropagation()">
        <header><h2 id="cd-t">{{ c.name }}</h2><button class="icon-btn" aria-label="Close" (click)="details.set(null)"><sh-icon name="close-cancel" [size]="18"/></button></header>
        <dl class="kv">
          <dt>Status</dt><dd><span [class]="'pill ' + c.status">{{ labels[c.status] }}</span></dd>
          <dt>Survey type</dt><dd>{{ stype(c).type }}{{ stype(c).co ? ', change order' : '' }}</dd>
          <dt>Job type</dt><dd>{{ c.trade }}</dd>
          <dt>Sent</dt><dd>{{ fmt(sentAt(c)) }}</dd>
          <dt>Completed</dt><dd>{{ completedText(c) }}</dd>
          <dt>Call duration</dt><dd>{{ duration(c) }}</dd>
          <dt>Rep</dt><dd>{{ c.rep }}</dd>
          <dt>Device</dt><dd>{{ c.device }}</dd>
        </dl>
        <footer><button class="btn" (click)="details.set(null)">Close</button><button class="btn primary" (click)="details.set(null); s.go('call', c.id)">Open call</button></footer>
      </section>
    </div>
  }
  `,
  styleUrls: ['./admin.css'],
  host: { '(document:click)': 'menuFor.set(null)', '(document:keydown.escape)': 'menuFor.set(null); details.set(null)' },
})
export class CallsComponent {
  s = inject(Store);
  labels = STATUS_LABEL;
  tabs: (Status | 'all')[] = ['all', 'needs-review', 'in-progress', 'incomplete', 'completed', 'canceled'];
  page = signal(0);
  per = 12;
  rows = computed(() => this.s.filtered().slice(this.page() * this.per, (this.page() + 1) * this.per));
  from = computed(() => this.s.filtered().length ? this.page() * this.per + 1 : 0);
  to = computed(() => Math.min((this.page() + 1) * this.per, this.s.filtered().length));
  when(d: number) {
    if (d === 0) return 'Today';
    if (d === 1) return 'Yesterday';
    const dt = new Date(2026, 10, 27); dt.setDate(dt.getDate() - d);
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d > 330 ? 'numeric' : undefined });
  }
  viewHistory(c: Call) { this.s.customer.set({ name: c.name, city: c.city, state: c.state }); this.page.set(0); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  clearHistory() { this.s.customer.set(null); this.page.set(0); }
  clear() { this.s.customer.set(null); this.s.state.set('all'); this.s.rep.set('all'); this.s.statuses.set([]); this.s.query.set(''); }
  pick(t: Status | 'all') { this.s.customer.set(null); if (t === 'all') this.s.statuses.set([]); else this.s.toggleStatus(t); this.page.set(0); }
  // ----- row actions -----
  menuFor = signal<number | null>(null);
  details = signal<Call | null>(null);
  toggleMenu(id: number) { this.menuFor.set(this.menuFor() === id ? null : id); }
  /** Survey type for a call (sample data: derived from the call id). */
  stype(c: Call) { return { type: c.id % 10 >= 7 ? 'Post-install' : 'Pre-install', co: c.id % 7 === 3 }; }
  sentAt(c: Call) { const d = new Date(2026, 10, 27, 8 + (c.id % 10), (c.id * 7) % 60); d.setDate(d.getDate() - c.sentDaysAgo); return d; }
  completedAt(c: Call) {
    if (c.minutes == null || (c.status !== 'completed' && c.status !== 'needs-review')) return null;
    const d = new Date(this.sentAt(c)); d.setMinutes(d.getMinutes() + (c.id % 4) * 47 + 12 + Math.round(c.minutes)); return d;
  }
  fmt(d: Date) { return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  completedText(c: Call) {
    const d = this.completedAt(c); if (d) return this.fmt(d);
    return c.status === 'incomplete' ? `Not completed (stopped at ${c.stoppedAt})` : c.status === 'in-progress' ? 'In progress' : 'Canceled before it started';
  }
  duration(c: Call) {
    if (c.minutes == null) return c.status === 'in-progress' ? 'In progress' : 'Not completed';
    const m = Math.floor(c.minutes), sec = Math.round((c.minutes - m) * 60);
    return `${m} min ${sec} sec`;
  }
  private what(c: Call) {
    return c.flags.length ? c.flags.map(f => f.text).join('; ') : c.status === 'incomplete' ? `Stopped at ${c.stoppedAt}` : c.status === 'in-progress' ? 'Taking the call now' : c.status === 'canceled' ? 'Canceled by contractor' : 'Nothing was flagged';
  }
  private downloads: Promise<any> = (async () => { try { return (window as any).claude?.use ? await (window as any).claude.use('downloads') : null; } catch { return null; } })();
  async exportRows(list: Call[], kind: 'csv' | 'xls') {
    const head = ['Homeowner', 'City', 'State', 'Status', 'What happened', 'Survey type', 'Change order', 'Job type', 'Rep', 'Sent', 'Completed', 'Duration (min)'];
    const rows = list.map(c => [c.name, c.city, c.state, this.labels[c.status], this.what(c), this.stype(c).type, this.stype(c).co ? 'Yes' : 'No', c.trade, c.rep,
      this.fmt(this.sentAt(c)), this.completedAt(c) ? this.fmt(this.completedAt(c)!) : '', c.minutes == null ? '' : String(c.minutes)]);
    const base = list.length === 1 ? 'welcome-call-' + list[0].name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'welcome-calls';
    let data: string | Uint8Array, name: string;
    if (kind === 'csv') {
      const esc = (v: string) => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      data = '\ufeff' + [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n'); name = base + '.csv';
    } else { data = buildXlsx('Welcome calls', [head, ...rows]); name = base + '.xlsx'; }
    const label = list.length === 1 ? list[0].name : list.length + ' welcome calls';
    const fmt = kind === 'csv' ? 'CSV' : 'Excel';
    const dl = await this.downloads;
    if (dl) {
      try { await dl.save({ filename: name, data }); this.s.toast(`Exported ${label} to ${fmt}.`); }
      catch (e: any) {
        if (e?.code === 'declined') return;
        this.s.toast(e?.code === 'rate_limited' ? 'A save is already waiting for you. Finish it, then try again.' : `Couldn't save the ${fmt} file here.`);
      }
      return;
    }
    // Outside the artifact viewer (local preview): a plain browser download.
    try {
      const blob = new Blob([data], { type: kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch {}
    this.s.toast(`Exported ${label} to ${fmt}.`);
  }
}
