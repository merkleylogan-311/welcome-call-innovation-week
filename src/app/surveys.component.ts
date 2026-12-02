import { Component, computed, inject, signal } from '@angular/core';
import { Store } from './store';
import { IconComponent } from './icon.component';
import { DEAL, ORG, SURVEY_TYPE_LABEL, SURVEY_STATUS_LABEL, SurveyDraft, SurveyStatus, SurveyStep } from './data';

const MERGE: Record<string, string> = {
  first_name: DEAL.firstName, system_size: '8.4 kW', lender: DEAL.lender, term: DEAL.term, rate: DEAL.rate, payment: DEAL.payment, cancel_by: DEAL.cancelBy,
};

@Component({
  selector: 'wc-surveys',
  standalone: true,
  imports: [IconComponent],
  template: `
  <header class="page-head">
    <div><h1>Surveys</h1><p class="muted">Each survey is the script your AI presenter follows. Homeowners get the one that matches their trade and financing.</p></div>
    <div class="head-actions">
      <button class="btn primary" (click)="s.openSurvey(null)"><sh-icon name="plus" [size]="16"/>New survey</button>
    </div>
  </header>
  <section class="card flush sv-card">
    <div class="table-wrap"><table class="tbl sv-tbl">
      <thead><tr><th>Survey name</th><th>Type</th><th>Status</th><th>Last updated</th><th class="r"><span class="sr">Actions</span></th></tr></thead>
      <tbody>
        @for (v of s.surveys(); track v.id) {
          <tr class="click" tabindex="0" (click)="s.openSurvey(v.id)" (keydown.enter)="s.openSurvey(v.id)" [attr.aria-label]="'Open survey ' + (v.name || 'Untitled survey')">
            <td><strong>{{ v.name || 'Untitled survey' }}</strong></td>
            <td>{{ v.type ? typeLabel[v.type] : 'Not set' }}@if (v.changeOrder) { <div class="muted small">Change order</div> }</td>
            <td class="menu-cell" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
              <button class="st-btn" [class]="'st-btn ' + st(v)" (click)="toggle('st', v.id)" aria-haspopup="menu" [attr.aria-expanded]="open() === 'st:' + v.id"
                [attr.aria-label]="'Status: ' + stLabel[st(v)] + '. Change status'">
                {{ stLabel[st(v)] }}<sh-icon name="chevron-down" [size]="12"/></button>
              @if (open() === 'st:' + v.id) {
                <div class="menu" role="menu">
                  @for (k of stKeys; track k) {
                    <button role="menuitemradio" [attr.aria-checked]="st(v) === k" (click)="setStatus(v, k)">
                      <span [class]="'dot ' + k"></span>{{ stLabel[k] }}
                      @if (st(v) === k) { <sh-icon class="sel-check" name="check" [size]="16"/> }</button>
                  }
                </div>
              }
            </td>
            <td><span class="num-sm">{{ date(v.updatedAt) }}</span></td>
            <td class="r menu-cell" (click)="$event.stopPropagation()" (keydown.enter)="$event.stopPropagation()">
              <button class="icon-btn" (click)="toggle('more', v.id)" aria-haspopup="menu" [attr.aria-expanded]="open() === 'more:' + v.id" [attr.aria-label]="'More actions for ' + (v.name || 'Untitled survey')">
                <sh-icon name="more-horizontal" [size]="18"/></button>
              @if (open() === 'more:' + v.id) {
                <div class="menu right" role="menu">
                  <button role="menuitem" (click)="close(); s.openSurvey(v.id)"><sh-icon name="pencil" [size]="16"/>Edit</button>
                  <button role="menuitem" (click)="close(); s.duplicateSurvey(v.id)"><sh-icon name="documents" [size]="16"/>Duplicate</button>
                  <button role="menuitem" (click)="close(); details.set(v)"><sh-icon name="info" [size]="16"/>Details</button>
                  <hr/>
                  <button role="menuitem" class="danger" (click)="close(); confirmDel.set(v)"><sh-icon name="trash" [size]="16"/>Delete</button>
                </div>
              }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="5"><p class="empty">No surveys yet. Click New survey to set one up with the assistant.</p></td></tr>
        }
      </tbody>
    </table></div>
  </section>

  @if (details(); as v) {
    <div class="scrim" (click)="details.set(null)">
      <section class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-t" (click)="$event.stopPropagation()">
        <header><h2 id="dlg-t">Survey details</h2><button class="icon-btn" aria-label="Close" (click)="details.set(null)"><sh-icon name="close-cancel" [size]="18"/></button></header>
        <dl class="kv">
          <dt>Survey name</dt><dd>{{ v.name || 'Untitled survey' }}</dd>
          <dt>Survey ID</dt><dd class="id-row"><code>{{ v.id }}</code><button class="icon-btn copy-btn" (click)="copy(v.id)" [attr.aria-label]="copied() ? 'Copied' : 'Copy survey ID'" [title]="copied() ? 'Copied' : 'Copy survey ID'">
            <sh-icon [name]="copied() ? 'check' : 'copy'" [size]="16"/></button></dd>
          <dt>Created</dt><dd>{{ date(v.createdAt, true) }} <span class="muted">by {{ v.createdBy || 'Logan Merkley' }}</span></dd>
          <dt>Last updated</dt><dd>{{ date(v.updatedAt, true) }} <span class="muted">by {{ v.updatedBy || v.createdBy || 'Logan Merkley' }}</span></dd>
          <dt>Type</dt><dd>{{ v.type ? typeLabel[v.type] : 'Not set' }}{{ v.changeOrder ? ', change order' : '' }}</dd>
          <dt>Status</dt><dd>{{ stLabel[st(v)] }}</dd>
          <dt>Presenter</dt><dd>{{ presenter(v) }}</dd>
          <dt>Questions</dt><dd>{{ v.questions.length }} ({{ filtered(v) }} shown only to some customers)</dd>
          <dt>Email sends</dt><dd>{{ v.email.sendWhen || 'Not set' }}</dd>
        </dl>
        <footer><button class="btn" (click)="details.set(null)">Close</button><button class="btn primary" (click)="details.set(null); s.openSurvey(v.id)">Edit survey</button></footer>
      </section>
    </div>
  }
  @if (confirmDel(); as v) {
    <div class="scrim" (click)="confirmDel.set(null)">
      <section class="dlg sm" role="alertdialog" aria-modal="true" aria-labelledby="del-t" (click)="$event.stopPropagation()">
        <header><h2 id="del-t">Delete "{{ v.name || 'Untitled survey' }}"?</h2></header>
        <p class="muted">Homeowners won't get this survey anymore. Calls already sent keep their answers. This can't be undone.</p>
        <footer><button class="btn" (click)="confirmDel.set(null)">Cancel</button><button class="btn danger" (click)="s.deleteSurvey(v.id); confirmDel.set(null)">Delete survey</button></footer>
      </section>
    </div>
  }
  `,
  styleUrls: ['./admin.css'],
  host: { '(document:click)': 'close()', '(document:keydown.escape)': 'close(); details.set(null); confirmDel.set(null)' },
})
export class SurveysComponent {
  s = inject(Store);
  typeLabel = SURVEY_TYPE_LABEL;
  stLabel = SURVEY_STATUS_LABEL;
  stKeys: SurveyStatus[] = ['draft', 'enabled', 'disabled'];
  stHint: Record<SurveyStatus, string> = { draft: 'Not sent yet', enabled: 'Sending to homeowners', disabled: 'Paused' };
  open = signal<string | null>(null);
  details = signal<SurveyDraft | null>(null);
  confirmDel = signal<SurveyDraft | null>(null);
  st(v: SurveyDraft): SurveyStatus { return v.status || 'draft'; }
  toggle(kind: string, id: string) { const k = kind + ':' + id; this.open.set(this.open() === k ? null : k); }
  close() { this.open.set(null); }
  setStatus(v: SurveyDraft, k: SurveyStatus) {
    this.close(); if (this.st(v) === k) return;
    this.s.setSurveyStatus(v.id, k);
    this.s.toast(k === 'enabled' ? `"${v.name}" is enabled and will go to matching homeowners.` : k === 'disabled' ? `"${v.name}" is disabled. No new calls will be sent.` : `"${v.name}" is back to draft.`);
  }
  date(iso?: string, long = false) {
    if (!iso) return 'Not saved';
    const d = new Date(iso);
    return long ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  copied = signal(false);
  copy(t: string) {
    const done = () => { this.copied.set(true); this.s.toast('Survey ID copied.'); setTimeout(() => this.copied.set(false), 1600); };
    try { navigator.clipboard.writeText(t).then(done, () => this.fallbackCopy(t, done)); } catch { this.fallbackCopy(t, done); }
  }
  private fallbackCopy(t: string, done: () => void) {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); done();
  }
  presenter(v: SurveyDraft) { return ORG.presenters.find(p => p.id === v.presenter)?.name || 'Not set'; }
  filtered(v: SurveyDraft) { return v.questions.filter(q => q.filters.length).length; }
}

// The existing-survey editor (reached from the dashboard's "Edit that step" and from Sherpa).
@Component({
  selector: 'wc-builder',
  standalone: true,
  imports: [IconComponent],
  template: `
  <button class="back link" (click)="s.go('surveys')"><sh-icon name="arrow-left" [size]="16"/>Surveys</button>
  <header class="page-head">
    <div><div class="title-row"><h1>Solar loan</h1><span class="pill neutral">Draft changes</span></div>
      <p class="muted">Live version 7, published Nov 20, 2026. Your edits go live when you publish.</p></div>
    <div class="head-actions">
      <button class="btn" (click)="s.sherpaOpen.set(true)"><span class="ai-glyph">✦</span>Ask Sherpa</button>
      <button class="btn primary" (click)="publish()" [disabled]="issues().length > 0">Publish version 8</button>
    </div>
  </header>

  <nav class="stepper" aria-label="Builder steps">
    @for (st of stages; track st; let i = $index) {
      <button [class.on]="stage() === i" (click)="stage.set(i)"><span class="n">{{ i + 1 }}</span>{{ st }}</button>
    }
  </nav>

  @if (issues().length) {
    <section class="card checks-card" aria-label="Checks before publishing">
      <p><sh-icon name="warning" [size]="16"/><strong>{{ issues().length }} {{ issues().length === 1 ? 'thing' : 'things' }} to fix before publishing</strong></p>
      <ul>@for (i of issues(); track i.text) { <li><button class="link" (click)="s.selected.set(i.id); stage.set(i.stage)">{{ i.step }}</button> {{ i.text }}</li> }</ul>
    </section>
  }

  <div class="builder">
    <aside class="card steps-list" aria-label="Steps">
      <ol>
        @for (x of s.steps(); track x.id; let i = $index) {
          <li [class.on]="x.id === s.selected()">
            <button class="step-btn" (click)="s.selected.set(x.id)">
              <span class="n">{{ i + 1 }}</span><span class="t">{{ x.title }}</span>
              @if (issueFor(x.id)) { <sh-icon name="warning-fill" [size]="16" class="warn-ic"/> }
            </button>
            <span class="moves">
              <button class="icon-btn" [disabled]="i === 0" (click)="move(i, -1)" [attr.aria-label]="'Move ' + x.title + ' up'"><sh-icon name="chevron-up" [size]="16"/></button>
              <button class="icon-btn" [disabled]="i === s.steps().length - 1" (click)="move(i, 1)" [attr.aria-label]="'Move ' + x.title + ' down'"><sh-icon name="chevron-down" [size]="16"/></button>
            </span>
          </li>
        }
      </ol>
      <button class="btn sm ghost full" (click)="add()"><sh-icon name="plus" [size]="16"/>Add a step</button>
    </aside>

    @if (sel(); as x) {
      <section class="card editor" aria-label="Edit step">
        @switch (stage()) {
          @case (0) {
            <label class="fld">Step name<input class="inp" [value]="x.title" (input)="s.updateStep(x.id, { title: $any($event.target).value })"/></label>
            <label class="fld">Type
              <select class="sel" [value]="x.kind" (change)="s.updateStep(x.id, { kind: $any($event.target).value })">
                <option value="intro">Welcome</option><option value="review">Review deal details</option><option value="disclosure">Disclosure</option><option value="question">Question</option><option value="wrap">Wrap up</option>
              </select></label>
            @if (x.kind === 'review') {
              <p class="fld-label">Deal details shown</p>
              <div class="chips">@for (f of x.shows || []; track f) { <span class="chip">{{ f }}</span> }</div>
              <p class="muted small">Pulled from the deal in SubcontractorHub. If a detail is empty, the step is skipped and the call is flagged, so homeowners never confirm a blank screen.</p>
            }
            <label class="fld">Show this step when
              <select class="sel"><option>Always</option><option [selected]="x.showIf === 'HOA on file'">The deal has HOA details</option><option>Financing is a loan</option><option>Financing is a lease or PPA</option><option>State is CA</option></select></label>
          }
          @case (1) {
            <p class="fld-label">What Amy says</p>
            <textarea class="inp script" rows="5" [value]="x.say" (input)="s.updateStep(x.id, { say: $any($event.target).value })" aria-label="What Amy says"></textarea>
            <div class="script-meta">
              <span [class]="words(x.say) > 30 ? 'pill needs-review' : 'pill completed'">{{ words(x.say) }} words · about {{ secsFor(x.say) }} sec</span>
              <span class="muted small">Insert:</span>
              @for (m of mergeKeys; track m) { <button class="chip btn-chip" (click)="insert(x, m)">{{ '{' + m + '}' }}</button> }
            </div>
            @if (words(x.say) > 30) { <p class="hint warn"><sh-icon name="info" [size]="16"/>Long lines lose people. Try two short sentences, or ask Sherpa to shorten it.</p> }
            <div class="voice"><span class="muted small">Voice</span><span class="chip">Amy, warm</span><button class="btn sm ghost" (click)="s.toast('Video regenerates automatically when you publish.')"><sh-icon name="play-fill" [size]="16"/>Preview voice</button></div>
          }
          @case (2) {
            <p class="fld-label">Answers, in this order on every step</p>
            <div class="ans-edit">
              <div class="ans-row"><span class="btn primary sm static">{{ primary(x) }}</span><span class="muted small">Confirms and moves on</span></div>
              @if (x.kind !== 'intro' && x.kind !== 'wrap') {
                <div class="ans-row"><span class="btn sm static">{{ secondary(x) }}</span>
                  <label class="sw"><input type="checkbox" role="switch" [checked]="!!x.flagOn" (change)="s.updateStep(x.id, { flagOn: $any($event.target).checked ? secondary(x) : undefined })"/><span class="track"></span>Flag for review</label></div>
                <p class="muted small">When flagged, Amy explains the step, offers a callback, and the call goes to Needs review.</p>
              }
            </div>
            <label class="sw"><input type="checkbox" role="switch" checked/><span class="track"></span>Let homeowners ask Amy questions on this step</label>
            <label class="sw"><input type="checkbox" role="switch" checked/><span class="track"></span>Accept spoken answers</label>
          }
          @case (3) {
            <p class="fld-label">Ready to publish</p>
            <ul class="ready">
              <li><sh-icon [name]="issues().length ? 'warning' : 'check-circle'" [size]="16"/>{{ issues().length ? issues().length + ' checks to fix' : 'All checks pass' }}</li>
              <li><sh-icon name="check-circle" [size]="16"/>Videos and captions regenerate on publish</li>
              <li><sh-icon name="check-circle" [size]="16"/>Calls already sent keep version 7, so every recording matches the script the homeowner saw</li>
            </ul>
          }
        }
      </section>

      <aside class="preview" aria-label="Homeowner preview">
        <p class="eyebrow">Homeowner sees</p>
        <div class="mini-phone">
          <div class="mini-stage"><span class="mini-ai">✦ Amy</span><p>{{ fill(x.say) }}</p></div>
          <div class="mini-body">
            <strong>{{ x.title }}</strong>
            @if (x.shows) { <dl>@for (f of x.shows; track f) { <div><dt>{{ f }}</dt><dd>{{ sampleFor(f) }}</dd></div> }</dl> }
            @if (x.kind !== 'wrap') {
              <span class="btn primary sm static full">{{ primary(x) }}</span>
              @if (x.kind !== 'intro') { <span class="btn sm static full">{{ secondary(x) }}</span> }
            }
          </div>
        </div>
      </aside>
    }
  </div>
  `,
  styleUrls: ['./admin.css'],
})
export class BuilderComponent {
  s = inject(Store);
  stages = ['Steps', 'What Amy says', 'Answers and flags', 'Review and publish'];
  stage = signal(1);
  mergeKeys = Object.keys(MERGE);
  sel = computed(() => this.s.steps().find(x => x.id === this.s.selected()) || this.s.steps()[0]);

  issues = computed(() => {
    const out: { id: string; step: string; text: string; stage: number }[] = [];
    this.s.steps().forEach(x => {
      if (this.words(x.say) > 30) out.push({ id: x.id, step: x.title, text: `is ${this.words(x.say)} words. Keep Amy's lines under 30.`, stage: 1 });
      if (/\bis\s*$/.test(x.say.trim())) out.push({ id: x.id, step: x.title, text: 'ends mid-sentence. Say the value, or reference what is shown.', stage: 1 });
    });
    return out;
  });
  issueFor(id: string) { return this.issues().some(i => i.id === id); }

  words(t: string) { return t.trim().split(/\s+/).filter(Boolean).length; }
  secsFor(t: string) { return Math.max(2, Math.round(this.words(t) / 2.6)); }
  fill(t: string) { return t.replace(/\{(\w+)\}/g, (_, k) => MERGE[k] ?? `{${k}}`); }
  primary(x: SurveyStep) { return x.kind === 'intro' ? 'Start' : x.kind === 'review' ? 'Looks right' : x.kind === 'disclosure' ? 'Makes sense' : x.kind === 'wrap' ? 'Done' : 'No'; }
  secondary(x: SurveyStep) { return x.flagOn || (x.kind === 'review' ? 'Something is wrong' : x.kind === 'disclosure' ? "I don't understand" : 'Yes'); }
  sampleFor(f: string) {
    const m: Record<string, string> = { Name: DEAL.homeowner, Email: DEAL.email, Phone: DEAL.phone, Address: DEAL.address, System: DEAL.system, 'Yearly production': DEAL.production, Lender: DEAL.lender, Term: DEAL.term, Rate: DEAL.rate, Payment: DEAL.payment };
    return m[f] ?? '—';
  }
  insert(x: SurveyStep, k: string) { this.s.updateStep(x.id, { say: `${x.say.trimEnd()} {${k}}` }); }
  move(i: number, d: number) {
    const a = [...this.s.steps()]; const [m] = a.splice(i, 1); a.splice(i + d, 0, m); this.s.steps.set(a);
  }
  add() {
    const id = 's' + Date.now();
    const a = [...this.s.steps()]; a.splice(a.length - 1, 0, { id, title: 'New step', kind: 'question', say: 'Write what Amy should say.' });
    this.s.steps.set(a); this.s.selected.set(id); this.stage.set(0);
  }
  publish() { this.s.toast('Published version 8. New welcome calls use it now.'); }
}
