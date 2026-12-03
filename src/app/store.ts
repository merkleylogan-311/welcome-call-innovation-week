import { Injectable, computed, signal } from '@angular/core';
import { CALLS, Call, Status, STATUS_LABEL, SOLAR_LOAN_STEPS, SurveyStep, SurveyDraft, SurveyStatus, exampleSurvey, EXAMPLE_SURVEY_ID, newSurveyId, CURRENT_USER, withIntro, OLD_INTRO_TEXT } from './data';

export type View = 'dashboard' | 'calls' | 'call' | 'surveys' | 'builder' | 'setup' | 'homeowner';

export interface Widget { id: string; title: string; on: boolean; }

const SURVEYS_KEY = 'wc-surveys-v3';

@Injectable({ providedIn: 'root' })
export class Store {
  // ----- routing (plain #name hashes so views can be bookmarked) -----
  view = signal<View>('dashboard');
  callId = signal<number>(2914);

  constructor() {
    const read = () => {
      const h = (location.hash || '').replace('#', '');
      if (h.startsWith('call-')) { this.callId.set(+h.slice(5) || 2914); this.view.set('call'); return; }
      // 'homeowner' is the standalone welcome call a homeowner opens from the email; it isn't in the back-office nav.
      const ok: View[] = ['dashboard', 'calls', 'surveys', 'builder', 'setup', 'homeowner'];
      this.view.set(ok.includes(h as View) ? (h as View) : 'dashboard');
    };
    read();
    window.addEventListener('hashchange', read);
  }
  go(v: View, id?: number) {
    const h = v === 'call' ? `call-${id}` : v;
    if (location.hash !== '#' + h) location.hash = h; else { if (id) this.callId.set(id); this.view.set(v); }
  }

  // ----- data -----
  calls = signal<Call[]>(CALLS.map(c => ({ ...c })));
  byId(id: number) { return this.calls().find(c => c.id === id); }
  resolve(id: number, note: string) {
    this.calls.update(cs => cs.map(c => c.id === id ? { ...c, status: 'completed' as Status, resolved: true, flags: c.flags } : c));
    this.toast(`Marked resolved. ${note}`);
  }
  resend(id: number) { this.toast(`Reminder sent by text and email to ${this.byId(id)?.name}.`); }

  // ----- shared filters (apply to dashboard and calls list) -----
  range = signal<number>(90);   // 30, 90, 365 or, for a custom range, how many days back it starts
  /** Custom time frame as yyyy-mm-dd dates; null means a preset is in use. */
  custom = signal<{ from: string; to: string } | null>(null);
  readonly today = new Date(2026, 10, 27);   // the sample data's "today"
  daysAgo(iso: string) { const [y, m, d] = iso.split('-').map(Number); return Math.round((this.today.getTime() - new Date(y, m - 1, d).getTime()) / 864e5); }
  isoDaysAgo(n: number) { const d = new Date(this.today); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  setCustom(from: string, to: string) {
    if (!from || !to) return;
    if (from > to) [from, to] = [to, from];
    this.custom.set({ from, to }); this.range.set(Math.max(1, this.daysAgo(from)));
  }
  setPreset(n: number) { this.custom.set(null); this.range.set(n); }
  inRange(daysAgo: number) {
    const c = this.custom();
    return c ? daysAgo <= this.daysAgo(c.from) && daysAgo >= this.daysAgo(c.to) : daysAgo <= this.range();
  }
  rangeLabel = computed(() => {
    const c = this.custom();
    if (!c) return this.range() === 365 ? 'in the last 12 months' : `in the last ${this.range()} days`;
    const f = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
    return c.from === c.to ? `on ${f(c.from)}` : `from ${f(c.from)} to ${f(c.to)}`;
  });
  state = signal<string>('all');
  rep = signal<string>('all');
  /** Status card filters: any number can be on; none on means all statuses. */
  statuses = signal<Status[]>([]);
  toggleStatus(st: Status) { this.statuses.update(l => l.includes(st) ? l.filter(x => x !== st) : [...l, st]); }
  query = signal('');

  inScope = computed(() => this.calls().filter(c =>
    this.inRange(c.sentDaysAgo) &&
    (this.state() === 'all' || c.state === this.state()) &&
    (this.rep() === 'all' || c.rep === this.rep())));

  /** Call history: when set, the list shows every call for this one homeowner. */
  customer = signal<{ name: string; city: string; state: string } | null>(null);
  customerCalls = computed(() => { const k = this.customer(); return k ? this.calls().filter(c => c.name === k.name && c.city === k.city && c.state === k.state).sort((a, b) => a.sentDaysAgo - b.sentDaysAgo) : []; });
  filtered = computed(() => {
    if (this.customer()) return this.customerCalls();
    const q = this.query().toLowerCase().trim();
    return this.inScope()
      .filter(c => !this.statuses().length || this.statuses().includes(c.status))
      .filter(c => !q || `${c.name} ${c.city} ${c.state} ${c.rep} ${c.survey} ${c.trade}`.toLowerCase().includes(q))
      .sort((a, b) => (a.status === 'needs-review' ? -1 : 0) - (b.status === 'needs-review' ? -1 : 0) || a.sentDaysAgo - b.sentDaysAgo);
  });

  counts = computed(() => {
    const out: Record<string, number> = { all: 0 };
    (Object.keys(STATUS_LABEL) as Status[]).forEach(s => out[s] = 0);
    this.inScope().forEach(c => { out[c.status]++; out['all']++; });
    return out;
  });

  // ----- left sidebar (collapsed state shared so pages can collapse it) -----
  navCollapsed = signal(false);

  // ----- customer-chosen dashboard widgets -----
  widgets = signal<Widget[]>([
    { id: 'attention', title: 'Needs attention', on: true },
    { id: 'funnel', title: 'Completion funnel', on: true },
    { id: 'trend', title: 'Welcome calls over time', on: true },
    { id: 'dropoff', title: 'Where people stop', on: true },
    { id: 'reps', title: 'Rep scorecard', on: true },
    { id: 'location', title: 'Calls by state', on: false },
    { id: 'device', title: 'Devices', on: false },
    { id: 'surveyLocation', title: 'Surveys by location', on: true },
    { id: 'activity', title: 'Total customer activity', on: true },
  ]);
  toggleWidget(id: string, on?: boolean) { this.widgets.update(ws => ws.map(w => w.id === id ? { ...w, on: on ?? !w.on } : w)); }
  isOn(id: string) { return !!this.widgets().find(w => w.id === id)?.on; }

  // ----- survey builder (existing-survey editor; Sherpa can edit it too) -----
  steps = signal<SurveyStep[]>(SOLAR_LOAN_STEPS.map(x => ({ ...x })));
  selected = signal<string>('s5');
  updateStep(id: string, patch: Partial<SurveyStep>) { this.steps.update(ss => ss.map(x => x.id === id ? { ...x, ...patch } : x)); }

  // ----- surveys made with the setup assistant (kept in this browser) -----
  surveys = signal<SurveyDraft[]>(this.loadSurveys());
  editId = signal<string | null>(null);   // survey to open in setup; null = new survey
  private loadSurveys(): SurveyDraft[] {
    try {
      const v = JSON.parse(localStorage.getItem(SURVEYS_KEY) || 'null');
      if (Array.isArray(v) && v.length) return v.map((x: SurveyDraft): SurveyDraft => ({ status: 'draft' as SurveyStatus, createdAt: '2026-11-30T17:00:00Z', updatedAt: '2026-11-30T17:00:00Z', createdBy: CURRENT_USER, updatedBy: CURRENT_USER, ...x, ...(x.id === 'example-solar-pre' ? { id: EXAMPLE_SURVEY_ID } : {}), ...(x.id === 'example-solar-pre' && !x.status ? { status: 'enabled', createdAt: '2026-11-12T16:20:00Z', updatedAt: '2026-11-24T21:05:00Z' } : {}) }))
        .map((x: SurveyDraft) => /^[0-9a-f]{8}-/.test(x.id) ? x : { ...x, id: newSurveyId() })
        .map((x: SurveyDraft) => x.id !== EXAMPLE_SURVEY_ID ? x
          // saved before the new main template: swap in its questions
          : (x.questions || []).some(q => q.text === OLD_INTRO_TEXT) ? { ...x, questions: exampleSurvey().questions }
          : { ...x, questions: withIntro(x.questions || []) });
    } catch {}
    return [exampleSurvey()];
  }
  private persist() { try { localStorage.setItem(SURVEYS_KEY, JSON.stringify(this.surveys())); } catch {} }
  setSurveyStatus(id: string, status: SurveyStatus) {
    this.surveys.update(l => l.map(x => x.id === id ? { ...x, status, updatedAt: new Date().toISOString(), updatedBy: CURRENT_USER } : x)); this.persist();
  }
  duplicateSurvey(id: string) {
    const src = this.surveys().find(x => x.id === id); if (!src) return;
    const now = new Date().toISOString();
    const copy: SurveyDraft = { ...JSON.parse(JSON.stringify(src)), id: newSurveyId(), name: (src.name || 'Untitled survey') + ' (copy)', status: 'draft', createdAt: now, updatedAt: now, createdBy: CURRENT_USER, updatedBy: CURRENT_USER };
    this.surveys.update(l => { const i = l.findIndex(x => x.id === id); const n = [...l]; n.splice(i + 1, 0, copy); return n; }); this.persist();
    this.toast(`Duplicated as "${copy.name}". It starts as a draft.`);
  }
  deleteSurvey(id: string) {
    const v = this.surveys().find(x => x.id === id);
    this.surveys.update(l => l.filter(x => x.id !== id)); this.persist();
    this.toast(`Deleted "${v?.name || 'Untitled survey'}".`);
  }
  saveSurvey(d: SurveyDraft, status?: SurveyStatus) {
    const now = new Date().toISOString();
    const prev = this.surveys().find(x => x.id === d.id);
    const copy = { ...JSON.parse(JSON.stringify(d)), status: status || prev?.status || d.status || 'draft', createdAt: prev?.createdAt || d.createdAt || now, createdBy: prev?.createdBy || d.createdBy || CURRENT_USER, updatedAt: now, updatedBy: CURRENT_USER } as SurveyDraft;
    this.surveys.update(list => list.some(x => x.id === copy.id) ? list.map(x => x.id === copy.id ? copy : x) : [copy, ...list]);
    try { localStorage.setItem(SURVEYS_KEY, JSON.stringify(this.surveys())); } catch {}
  }
  openSurvey(id: string | null) { this.editId.set(id); this.go('setup'); }

  // ----- Sherpa panel -----
  sherpaOpen = signal(false);

  // ----- toast -----
  toastMsg = signal('');
  private t: any;
  toast(m: string) { this.toastMsg.set(m); clearTimeout(this.t); this.t = setTimeout(() => this.toastMsg.set(''), 3600); }
}
