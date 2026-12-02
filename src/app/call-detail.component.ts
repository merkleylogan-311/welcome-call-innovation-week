import { Component, computed, inject, signal, OnDestroy } from '@angular/core';
import { Store } from './store';
import { IconComponent } from './icon.component';
import { Answer, Call, JENNY_ANSWERS, JENNY_TRANSCRIPT, STATUS_LABEL, STEPS } from './data';
import { OLIVIA_IMG } from './avatars';

const secs = (t: string) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
const fmt = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;

@Component({
  selector: 'wc-call-detail',
  standalone: true,
  imports: [IconComponent],
  template: `
  @if (call(); as c) {
    <button class="back link" (click)="s.go('calls')"><sh-icon name="arrow-left" [size]="16"/>All welcome calls</button>
    <header class="page-head">
      <div>
        <div class="title-row"><h1>{{ c.name }}</h1><span [class]="'pill ' + c.status">{{ labels[c.status] }}</span></div>
        <p class="meta muted">{{ c.city }}, {{ c.state }} · {{ c.survey }} · {{ c.financing }} · Rep {{ c.rep }}
          @if (c.minutes) { · Finished in {{ c.minutes }} min on {{ c.device.toLowerCase() }} }</p>
      </div>
      <div class="head-actions">
        @if (c.status === 'incomplete') {
          <button class="btn primary" (click)="s.resend(c.id)"><sh-icon name="email" [size]="16"/>Send reminder</button>
        }
        @if (c.status === 'needs-review') {
          <button class="btn primary" (click)="resolving.set(true)"><sh-icon name="check" [size]="16"/>Mark resolved</button>
        }
      </div>
    </header>

    @if (resolving()) {
      <section class="card resolve" aria-label="Resolve this call">
        <label>What did you do about these flags?
          <textarea class="inp" rows="2" placeholder="e.g. Called Nat, explained redesign; rep confirmed no roof work is included" (input)="note = $any($event.target).value"></textarea></label>
        <div class="row-actions"><button class="btn ghost" (click)="resolving.set(false)">Cancel</button>
          <button class="btn primary" (click)="resolve(c)">Save and resolve</button></div>
      </section>
    }

    <div class="detail">
      <div class="col">
        @if (c.flags.length || c.status === 'incomplete') {
          <section class="card ai" aria-labelledby="sum">
            <div class="card-head"><h2 id="sum"><span class="ai-glyph">✦</span>Call summary</h2><span class="muted small">Written by AI from the transcript</span></div>
            <p>{{ summary() }}</p>
            @if (c.flags.length) {
              <ul class="flags">
                @for (f of c.flags; track f.text) {
                  <li><span [class]="'fk ' + f.kind">{{ kindLabel[f.kind] }}</span><span>{{ f.text }}</span></li>
                }
              </ul>
            }
          </section>
        }

        @if (c.idv; as v) {
          <section class="card idv" aria-labelledby="idv">
            <div class="card-head"><h2 id="idv">ID verification</h2>
              <span [class]="'pill ' + (v.result === 'pass' ? 'completed' : 'idv-fail')">{{ v.result === 'pass' ? 'Passed' : 'Failed' }}</span></div>
            @if (v.reason) { <p class="idv-reason"><sh-icon name="warning" [size]="16"/>{{ v.reason }}</p> }
            <dl class="idv-list">
              <div><dt>ID type</dt><dd>{{ v.idType }}</dd></div>
              <div><dt>Name matches contract</dt><dd [class.bad]="!v.nameMatch">{{ v.nameMatch ? 'Yes' : 'No' }}</dd></div>
              <div><dt>Selfie matches ID photo</dt><dd [class.bad]="!v.faceMatch">{{ v.faceMatch ? 'Yes' : 'No' }}</dd></div>
              <div><dt>ID is current</dt><dd [class.bad]="v.expired">{{ v.expired ? 'No, expired' : 'Yes' }}</dd></div>
            </dl>
          </section>
        }

        <section class="card" aria-labelledby="ans">
          <div class="card-head"><h2 id="ans">Answers</h2><span class="muted small">What the homeowner saw, and what they said</span></div>
          <ol class="answers-list">
            @for (a of answers(); track $index) {
              <li [class.flag]="a.tone === 'flag'">
                <div class="a-head">
                  <span class="step-name">{{ a.step }}</span>
                  <button class="time link" (click)="seek(a.at)" [attr.aria-label]="'Play from ' + a.at"><sh-icon name="play-fill" [size]="12"/>{{ a.at }}</button>
                </div>
                <p class="q">{{ a.question }}</p>
                @if (a.shown) {
                  <dl class="shown">@for (r of a.shown; track r.label) { <div><dt>{{ r.label }}</dt><dd>{{ r.value }}</dd></div> }</dl>
                }
                <p class="a"><span [class]="'ans ' + a.tone">{{ a.answer }}</span></p>
                @if (a.correction) {
                  @for (x of a.correction; track x.field) {
                    <p class="diff"><span class="muted">{{ x.field }}</span> <s>{{ x.from }}</s> <sh-icon name="arrow-right" [size]="12"/> <strong>{{ x.to }}</strong></p>
                  }
                }
                @if (a.note) { <p class="note">{{ a.note }}</p> }
              </li>
            }
            @if (c.status === 'incomplete') {
              <li class="stopped"><p><sh-icon name="warning" [size]="16"/> Stopped at <strong>{{ c.stoppedAt }}</strong> {{ c.sentDaysAgo }} days ago. Reminders: 1 sent.</p></li>
            }
          </ol>
        </section>
      </div>

      <div class="col sticky">
        <section class="card player-card" aria-label="Recording">
          <div class="player">
            <div class="frame has-av">
              <img class="av-bg" [src]="avatarImg" alt="" aria-hidden="true"/>
              <img class="av-tile" [src]="avatarImg" alt="Olivia, the AI presenter" [class.talking]="playing()"/>
              <span class="av-tag"><span class="ai-glyph">✦</span>Olivia · AI presenter</span>
              <span class="ph">{{ c.status === 'incomplete' ? 'Partial recording' : 'Recording' }} · {{ fmt(t()) }} / {{ fmt(dur()) }}</span>
              <p class="cap">{{ currentLine() }}</p>
            </div>
            <div class="chapters" role="group" aria-label="Chapters">
              @for (ch of chapters(); track $index) {
                <button class="chap" [style.flex]="ch.len" [class.flag]="ch.flag" [class.past]="t() >= ch.start" (click)="seekN(ch.start)"
                  [attr.aria-label]="ch.step + (ch.flag ? ', flagged' : '')" [title]="ch.step"></button>
              }
            </div>
            <div class="pctrls">
              <button class="btn sm" (click)="toggle()" [attr.aria-label]="playing() ? 'Pause' : 'Play'"><sh-icon [name]="playing() ? 'pause-fill' : 'play-fill'" [size]="16"/>{{ playing() ? 'Pause' : 'Play' }}</button>
              <span class="muted small">Chapters marked in amber have flags</span>
            </div>
          </div>
        </section>

        <section class="card" aria-labelledby="tx">
          <div class="card-head"><h2 id="tx">Transcript</h2>
            <label class="search sm"><sh-icon name="search" [size]="16"/><input class="inp" placeholder="Search" (input)="tq.set($any($event.target).value)" aria-label="Search transcript"/></label></div>
          <ol class="tx">
            @for (l of transcript(); track $index) {
              <li [class.cur]="isCur(l.at)" [class.flag]="l.flag">
                <button class="time link" (click)="seek(l.at)">{{ l.at }}</button>
                <p><strong>{{ l.who }}</strong> {{ l.text }}</p>
              </li>
            } @empty { <li class="muted">No lines match.</li> }
          </ol>
        </section>
      </div>
    </div>
  } @else {
    <p class="empty">That welcome call isn't in this list. <button class="link" (click)="s.go('calls')">Back to welcome calls</button></p>
  }
  `,
  styleUrls: ['./admin.css'],
})
export class CallDetailComponent implements OnDestroy {
  avatarImg = OLIVIA_IMG;   // placeholder: the survey's presenter (Olivia) until real recordings are wired in
  s = inject(Store);
  labels = STATUS_LABEL;
  fmt = fmt;
  kindLabel: Record<string, string> = { misunderstood: "Didn't understand", promise: 'Side promise', correction: 'Correction', question: 'Question', id: 'ID verification' };
  resolving = signal(false);
  note = '';
  t = signal(0);
  playing = signal(false);
  tq = signal('');
  private timer: any;

  call = computed(() => this.s.byId(this.s.callId()));
  answers = computed<Answer[]>(() => {
    const c = this.call(); if (!c) return [];
    if (c.id === 2914) return JENNY_ANSWERS;
    return genAnswers(c);
  });
  baseTranscript = computed(() => {
    const c = this.call(); if (!c) return [];
    if (c.id === 2914) return JENNY_TRANSCRIPT;
    const first = c.name.split(' ')[0];
    return this.answers().flatMap(a => [
      { at: a.at, who: 'Olivia' as const, text: a.question },
      { at: fmt(secs(a.at) + 6), who: first as any, text: a.note ? a.note.replace(/^Homeowner wrote: /, '') : a.answer + '.', flag: a.tone === 'flag' },
    ]);
  });
  transcript = computed(() => {
    const q = this.tq().toLowerCase().trim();
    return this.baseTranscript().filter(l => !q || l.text.toLowerCase().includes(q));
  });
  dur = computed(() => { const a = this.answers(); return a.length ? secs(a[a.length - 1].at) + 20 : 0; });
  chapters = computed(() => {
    const a = this.answers(); const d = this.dur();
    return a.map((x, i) => { const start = secs(x.at); const end = i + 1 < a.length ? secs(a[i + 1].at) : d; return { step: x.step, start, len: Math.max(1, end - start), flag: x.tone === 'flag' }; });
  });
  currentLine = computed(() => {
    const t = this.t(); const lines = this.baseTranscript();
    let cur = lines[0]?.text || '';
    for (const l of lines) if (secs(l.at) <= t) cur = `${l.who}: ${l.text}`;
    return cur;
  });
  summary = computed(() => {
    const c = this.call()!;
    if (c.id === 2914) return 'Jenny (goes by Nat) confirmed her address, system and loan terms. She did not understand that her payment can change after the site survey and asked for a callback. She also said the rep promised free roof vent replacement, which is not in the contract.';
    if (c.status === 'incomplete') return `${c.name.split(' ')[0]} confirmed their details and system, then stopped at ${c.stoppedAt}. Homeowners on this survey most often stop at that step. A reminder text went out automatically.`;
    return `${c.name.split(' ')[0]} finished in ${c.minutes} minutes. ${c.flags.map(f => f.text).join('. ')}.`;
  });

  isCur(at: string) { const lines = this.baseTranscript(); const t = this.t(); const i = lines.findIndex(l => l.at === at); const next = lines[i + 1]; return secs(at) <= t && (!next || secs(next.at) > t); }
  seek(at: string) { this.seekN(secs(at)); }
  seekN(n: number) { this.t.set(n); }
  toggle() {
    if (this.playing()) { this.playing.set(false); clearInterval(this.timer); return; }
    this.playing.set(true);
    this.timer = setInterval(() => { if (this.t() >= this.dur()) { this.toggle(); return; } this.t.set(this.t() + 1); }, 250);
  }
  resolve(c: Call) { this.s.resolve(c.id, this.note ? 'Note saved to the call.' : ''); this.resolving.set(false); }
  ngOnDestroy() { clearInterval(this.timer); }
}

function genAnswers(c: Call): Answer[] {
  const stopIdx = c.stoppedAt ? STEPS.indexOf(c.stoppedAt) : STEPS.length;
  const first = c.name.split(' ')[0];
  const q: Record<string, string> = {
    'Welcome': 'Ready to review your project?', 'Your details': 'Is this your name, email and phone?', 'Your system': 'Is this where we are installing, and is the system right?',
    'Your financing': `Your ${c.financing}: is this what you agreed to?`, 'HOA': 'Is there an HOA where you live?', 'Cancellation rights': 'Did your rep walk you through your 3-day right to cancel?',
    'Side promises': "Did your rep promise anything that isn't written in your contract?", 'Savings estimates': 'Savings are estimates. You may still get a small utility bill. Okay?', 'Wrap up': 'All set. Here is what happens next.',
  };
  const out: Answer[] = [];
  STEPS.slice(0, stopIdx).forEach((step, i) => {
    const f = c.flags.find(x => x.step === step);
    const at = fmt(i * 24);
    let answer = i === 0 ? 'Started' : step === 'Wrap up' ? 'Finished' : step === 'HOA' ? 'No' : step === 'Side promises' ? 'No' : step === 'Cancellation rights' ? 'Yes' : 'Looks right';
    let tone: Answer['tone'] = i === 0 || step === 'Wrap up' ? 'info' : 'ok';
    let correction: Answer['correction']; let note: string | undefined;
    if (f) {
      tone = 'flag';
      if (f.kind === 'promise') { answer = 'Yes'; note = c.id === 11474 ? 'Homeowner wrote: "None." Answer and note conflict; confirm with the homeowner.' : 'Homeowner wrote: "Rep said the first two payments would be covered."'; }
      if (f.kind === 'misunderstood') { answer = "I don't understand"; note = `Olivia explained it. ${first} asked for a callback.`; }
      if (f.kind === 'correction') { answer = 'Something is wrong'; correction = step === 'HOA' ? [{ field: 'HOA name', from: '(blank)', to: 'Ramage HOA' }, { field: 'HOA phone', from: '(blank)', to: '(559) 555-0172' }] : [{ field: 'Email', from: 'old address', to: 'updated address' }]; }
    }
    out.push({ step, question: q[step], answer, tone, correction, note, at });
  });
  return out;
}
