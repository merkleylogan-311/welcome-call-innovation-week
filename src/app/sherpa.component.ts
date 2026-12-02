import { Component, inject, signal } from '@angular/core';
import { Store } from './store';
import { IconComponent } from './icon.component';

interface Turn { who: 'you' | 'sherpa'; text: string; action?: { label: string; run: () => void; done?: boolean }; diff?: { from: string; to: string }; }

// Scripted preview of the in-product agent. Each suggestion shows what Sherpa would do and lets the user apply it.
@Component({
  selector: 'wc-sherpa',
  standalone: true,
  imports: [IconComponent],
  template: `
  <aside class="sherpa" [class.open]="s.sherpaOpen()" aria-label="Sherpa assistant" [attr.aria-hidden]="!s.sherpaOpen()">
    <header>
      <div><strong><span class="ai-glyph">✦</span>Sherpa</strong><span class="muted small">Preview · builds surveys and dashboards with you</span></div>
      <button class="icon-btn" (click)="s.sherpaOpen.set(false)" aria-label="Close Sherpa"><sh-icon name="close-cancel" [size]="20"/></button>
    </header>
    <div class="turns" aria-live="polite">
      @if (!turns().length) {
        <p class="muted">Tell Sherpa what you want to change. It drafts the change and you approve it.</p>
      }
      @for (t of turns(); track $index) {
        <div class="turn" [class.you]="t.who === 'you'">
          <p>{{ t.text }}</p>
          @if (t.diff) { <div class="diff-box"><p class="from"><span class="muted small">Before</span><s>{{ t.diff.from }}</s></p><p class="to"><span class="muted small">After</span>{{ t.diff.to }}</p></div> }
          @if (t.action) {
            <button class="btn sm" [class.primary]="!t.action.done" [disabled]="t.action.done" (click)="t.action.run(); t.action.done = true">
              @if (t.action.done) { <sh-icon name="check" [size]="16"/>Applied } @else { {{ t.action.label }} }</button>
          }
        </div>
      }
      @if (thinking()) { <p class="muted">Sherpa is working…</p> }
    </div>
    <div class="suggest">
      @for (p of prompts; track p) { <button class="chip btn-chip" (click)="run(p)">{{ p }}</button> }
    </div>
    <div class="composer">
      <input class="inp" placeholder="Ask Sherpa to build or change something" [value]="draft()" (input)="draft.set($any($event.target).value)" (keydown.enter)="run(draft())" aria-label="Message Sherpa"/>
      <button class="btn primary sm" (click)="run(draft())" [disabled]="!draft().trim()">Send</button>
    </div>
  </aside>
  @if (s.sherpaOpen()) { <div class="scrim" (click)="s.sherpaOpen.set(false)"></div> }
  `,
  styleUrls: ['./admin.css'],
})
export class SherpaComponent {
  s = inject(Store);
  turns = signal<Turn[]>([]);
  draft = signal('');
  thinking = signal(false);
  prompts = [
    'Shorten the savings disclosure',
    'Show side promises by rep on my dashboard',
    'Why are homeowners stopping at financing?',
  ];

  run(p: string) {
    p = p.trim(); if (!p) return;
    this.draft.set('');
    this.turns.update(t => [...t, { who: 'you', text: p }]);
    this.thinking.set(true);
    setTimeout(() => { this.thinking.set(false); this.turns.update(t => [...t, this.reply(p)]); }, 700);
  }

  private reply(p: string): Turn {
    const t = p.toLowerCase();
    if (t.includes('savings') || t.includes('shorten')) {
      const step = this.s.steps().find(x => x.title === 'Savings estimates');
      const to = 'Your savings are an estimate based on your past usage. You may still get a small utility bill, especially if you use more power.';
      return {
        who: 'sherpa', text: `I split the ${step ? step.say.split(/\s+/).length : 56}-word disclosure into two short sentences. The legal meaning is the same; the full text stays in the signed contract.`,
        diff: { from: step?.say ?? '', to },
        action: { label: 'Apply to draft', run: () => { if (step) { this.s.updateStep(step.id, { say: to }); this.s.selected.set(step.id); } this.s.toast('Savings disclosure updated in the draft.'); } },
      };
    }
    if (t.includes('promise') || t.includes('dashboard') || t.includes('rep')) {
      return {
        who: 'sherpa', text: 'I can add the Rep scorecard with a "Side promises" column, sorted by flags per call, and pin Needs attention above it.',
        action: { label: 'Add to my dashboard', run: () => { this.s.toggleWidget('reps', true); this.s.toggleWidget('attention', true); this.s.go('dashboard'); this.s.toast('Rep scorecard added to your dashboard.'); } },
      };
    }
    if (t.includes('financing') || t.includes('stop') || t.includes('why')) {
      const inc = this.s.inScope().filter(c => c.status === 'incomplete');
      const fin = inc.filter(c => c.stoppedAt === 'Your financing').length;
      return {
        who: 'sherpa', text: `${fin} of ${inc.length} incomplete calls stopped at Your financing in this period. Most were on phones, and the step shows 5 loan details at once. Splitting it into "Your loan" and "When payments start" usually helps.`,
        action: { label: 'Open the financing step', run: () => { this.s.selected.set('s4'); this.s.go('builder'); } },
      };
    }
    return { who: 'sherpa', text: 'In this preview I can shorten a step, add a dashboard, or explain where homeowners stop. The full Sherpa will handle anything in Welcome Call.' };
  }
}
