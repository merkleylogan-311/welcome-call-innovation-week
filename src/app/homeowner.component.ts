// Homeowner call experience. Opened from the email preview's "Start my welcome call" button (#homeowner).
import { Component, computed, inject, signal, OnDestroy, ElementRef, ViewChild, Input } from '@angular/core';
import { IconComponent } from './icon.component';
import { AiService } from './ai.service';
import { DEAL, DEAL_DOCS } from './data';

type Kind = 'intro' | 'review' | 'disclosure' | 'question' | 'wrap';
interface Step {
  id: string; title: string; kind: Kind; say: string;
  rows?: { label: string; value: string; key?: string }[];
  yes: string; no: string;
  flagWhen?: 'no' | 'yes';
  help?: string;
}

const STEPS: Step[] = [
  { id: 'intro', title: 'Welcome', kind: 'intro', yes: 'Start', no: '',
    say: `Hi ${DEAL.firstName}, I'm Amy from ${DEAL.contractor}. This takes about 5 minutes. Tap an answer or just say it out loud, and ask me anything along the way.` },
  { id: 'details', title: 'Your details', kind: 'review', yes: 'Looks right', no: 'Something is wrong', flagWhen: 'no',
    say: 'First, is this your name, email and phone number?',
    rows: [{ label: 'Name', value: DEAL.homeowner, key: 'name' }, { label: 'Email', value: DEAL.email, key: 'email' }, { label: 'Phone', value: DEAL.phone, key: 'phone' }] },
  { id: 'system', title: 'Your system', kind: 'review', yes: 'Looks right', no: 'Something is wrong', flagWhen: 'no',
    say: `Here's where we're installing, and your ${DEAL.system} system. Does this look right?`,
    rows: [{ label: 'Install address', value: DEAL.address, key: 'address' }, { label: 'System', value: DEAL.system }, { label: 'Yearly production', value: DEAL.production }] },
  { id: 'financing', title: 'Your financing', kind: 'review', yes: 'Looks right', no: 'Something is wrong', flagWhen: 'no',
    say: `Your ${DEAL.lender} loan is ${DEAL.term} at ${DEAL.rate}, about ${DEAL.payment}. Is that what you agreed to?`,
    rows: [{ label: 'Lender', value: DEAL.lender }, { label: 'Term', value: DEAL.term }, { label: 'Rate', value: DEAL.rate }, { label: 'Estimated payment', value: DEAL.payment }, { label: 'First payment', value: DEAL.firstPayment }] },
  { id: 'payment-change', title: 'Your payment can change', kind: 'disclosure', yes: 'Makes sense', no: "I don't understand", flagWhen: 'no',
    say: 'After the site survey, the design can change. If it does, your payment can change too. Your contractor will confirm any change with you before install.',
    help: 'The site survey checks your roof up close. If it finds shade or less space than expected, the panel count can change, and so can the loan amount. Nothing changes without you agreeing to it first.' },
  { id: 'hoa', title: 'HOA', kind: 'question', yes: 'No HOA', no: "Yes, there's an HOA",
    say: 'Is there a homeowners association where you live? We have none on file.' },
  { id: 'cancel', title: 'Your right to cancel', kind: 'disclosure', yes: 'Yes, they did', no: 'No, they didn\'t', flagWhen: 'no',
    say: `You can cancel within 3 business days, by ${DEAL.cancelBy}. Did your rep walk you through that?`,
    help: `To cancel, send the signed cancellation notice to ${DEAL.contractor} by ${DEAL.cancelBy}. You can also ask us to call you.` },
  { id: 'promises', title: 'Anything else promised?', kind: 'question', yes: 'No, nothing else', no: 'Yes, something else', flagWhen: 'yes',
    say: "Did your rep promise anything that isn't written in your contract, like free roof work or a gift card?" },
  { id: 'savings', title: 'About your savings', kind: 'disclosure', yes: 'Got it', no: "I don't understand", flagWhen: 'no',
    say: 'Your savings are an estimate based on your past usage. You may still get a small utility bill, especially if you use more power.',
    help: 'Your system was sized from your last 12 months of usage. If you add an EV or a pool, you could use more than it makes, and the utility bills you for the difference.' },
  { id: 'wrap', title: 'All done', kind: 'wrap', yes: '', no: '',
    say: `That's everything, ${DEAL.firstName}. Your site survey is next. You'll get a text within 3 days to schedule it.` },
];

interface Msg { who: 'amy' | 'you'; text: string; handoff?: boolean; }

@Component({
  selector: 'wc-homeowner',
  standalone: true,
  imports: [IconComponent],
  template: `
  <div class="ho-wrap" [class.bare]="bare">
    @if (!bare) {
    <aside class="ho-notes" aria-label="What changed">
      <p class="eyebrow">Homeowner call</p>
      <h2>A video call that reviews the deal, not a quiz</h2>
      <ul>
        <li><strong>Deal review cards</strong> group name, address, system and loan so the homeowner checks one screen instead of fifteen yes-or-no questions.</li>
        <li><strong>Answers never move.</strong> The confirming answer is always first and always blue.</li>
        <li><strong>Talk or tap.</strong> Spoken answers work, and the prompts say so.</li>
        <li><strong>Live captions</strong> on every line Amy says, plus read aloud.</li>
        <li><strong>Ask Amy</strong> answers from this deal's approved documents only, and hands anything else to a person.</li>
        <li><strong>"No" gets help</strong> right away, plus a callback, and it's flagged for the contractor.</li>
      </ul>
    </aside>
    }

    <section class="phone" aria-label="Homeowner welcome call">
      <div class="stage" [class.speaking]="typing()">
        <div class="stage-top">
          <span class="live"><span class="dot"></span>{{ contractor }}</span>
          <span class="step-count">{{ isWrap() ? 'Complete' : stepIndex() === 0 ? 'About 5 min' : 'Step ' + stepIndex() + ' of ' + (steps.length - 2) }}</span>
        </div>
        <div class="avatar" aria-hidden="true">
          <svg viewBox="0 0 160 160">
            <circle cx="80" cy="80" r="64" class="ring" />
            <g class="mesh">
              <line x1="80" y1="34" x2="40" y2="70"/><line x1="80" y1="34" x2="120" y2="70"/>
              <line x1="40" y1="70" x2="58" y2="118"/><line x1="120" y1="70" x2="102" y2="118"/>
              <line x1="58" y1="118" x2="102" y2="118"/><line x1="40" y1="70" x2="120" y2="70"/>
              <line x1="80" y1="34" x2="80" y2="88"/><line x1="80" y1="88" x2="58" y2="118"/><line x1="80" y1="88" x2="102" y2="118"/>
              <circle cx="80" cy="34" r="5"/><circle cx="40" cy="70" r="5"/><circle cx="120" cy="70" r="5"/>
              <circle cx="58" cy="118" r="5"/><circle cx="102" cy="118" r="5"/>
              <circle cx="80" cy="88" r="6" class="core"/>
            </g>
          </svg>
          <span class="avatar-name">Amy <span class="ai-mark">✦ AI guide</span></span>
        </div>
        <div class="self" [class.off]="!camera()">
          @if (camera()) { <span>You</span> } @else { <sh-icon name="video-camera-null" [size]="16" /><span>Camera off</span> }
        </div>
        <div class="stage-ctrls">
          <button class="ctrl" (click)="captions.set(!captions())" [attr.aria-pressed]="captions()" [attr.aria-label]="captions() ? 'Hide captions' : 'Show captions'"><span class="cc">CC</span></button>
          <button class="ctrl" (click)="toggleAloud()" [attr.aria-pressed]="aloud()" [attr.aria-label]="aloud() ? 'Stop reading aloud' : 'Read aloud'" [disabled]="!ai.tts()">
            <sh-icon [name]="aloud() ? 'speaker-on' : 'speaker-mute'" [size]="18" /></button>
          <button class="ctrl" (click)="camera.set(!camera())" [attr.aria-pressed]="camera()" [attr.aria-label]="camera() ? 'Turn camera off' : 'Turn camera on'">
            <sh-icon [name]="camera() ? 'video-camera' : 'video-camera-null'" [size]="18" /></button>
          <button class="ctrl" (click)="replay()" aria-label="Replay what Amy said"><sh-icon name="refresh" [size]="18" /></button>
        </div>
      </div>
      @if (captions()) { <p class="caption" aria-live="polite">{{ caption() }}</p> }
      <div class="progress" role="progressbar" [attr.aria-valuenow]="pct()" aria-valuemin="0" aria-valuemax="100"><span [style.width.%]="pct()"></span></div>

      <div class="sheet" #sheet>
        <h3>{{ step().title }}</h3>
        @switch (step().kind) {
          @case ('intro') {
            <p class="lede">We'll check your project details together. Nothing here changes your contract.</p>
            <ul class="checks">
              <li><sh-icon name="clock" [size]="16"/>About 5 minutes, 8 short steps</li>
              <li><sh-icon name="microphone" [size]="16"/>Tap or say your answers</li>
              <li><sh-icon name="chat" [size]="16"/>Ask Amy questions any time</li>
              <li><sh-icon name="video-camera" [size]="16"/>Camera is optional. Audio is recorded for quality.</li>
            </ul>
          }
          @case ('review') {
            <dl class="deal">
              @for (r of step().rows; track r.label) {
                <div class="row" [class.changed]="corrections()[r.key || '']">
                  <dt>{{ r.label }}</dt>
                  @if (editing() === r.key) {
                    <dd><input class="inp" [value]="corrections()[r.key!] || r.value" (input)="draft = $any($event.target).value" (keydown.enter)="saveEdit(r)" [attr.aria-label]="'Correct ' + r.label" />
                      <button class="btn sm primary" (click)="saveEdit(r)">Save</button></dd>
                  } @else {
                    <dd>
                      @if (corrections()[r.key || '']) { <s>{{ r.value }}</s> <strong>{{ corrections()[r.key!] }}</strong> } @else { {{ r.value }} }
                      @if (r.key && wrongMode()) { <button class="link" (click)="startEdit(r)">Fix this</button> }
                    </dd>
                  }
                </div>
              }
            </dl>
            @if (wrongMode()) { <p class="hint"><sh-icon name="info" [size]="16"/>Fix what's wrong, or tell Amy below. We'll send the change to {{ contractor }} to confirm.</p> }
          }
          @case ('disclosure') { <p class="lede">{{ step().say }}</p> }
          @case ('question') {
            <p class="lede">{{ step().say }}</p>
            @if (step().id === 'hoa' && hoaOpen()) {
              <div class="form">
                <label>HOA name<input class="inp" placeholder="e.g. Desert Ridge HOA" (input)="hoaName = $any($event.target).value"/></label>
              </div>
            }
            @if (step().id === 'promises' && promiseOpen()) {
              <label class="form">What did they promise?
                <textarea class="inp" rows="3" placeholder="For example: free roof vent replacement" (input)="promiseText = $any($event.target).value"></textarea>
              </label>
            }
          }
          @case ('wrap') {
            <p class="lede">Here's what happens next.</p>
            <ol class="timeline">
              <li class="now"><span>Site survey</span><small>Text to schedule within 3 days</small></li>
              <li><span>Final design</span><small>You'll approve any change</small></li>
              <li><span>Permit</span><small>2 to 4 weeks</small></li>
              <li><span>Install</span><small>Usually 1 day</small></li>
              <li><span>Utility approval, system on</span><small>First payment 30+ days later</small></li>
            </ol>
            @if (flags().length) {
              <div class="sent"><sh-icon name="flag" [size]="16"/><div><strong>We passed {{ flags().length }} {{ flags().length === 1 ? 'note' : 'notes' }} to {{ contractor }}</strong>
                <ul>@for (f of flags(); track f) { <li>{{ f }}</li> }</ul>
                @if (callback()) { <p>Someone will call you at {{ phone }} within 1 business day.</p> }</div></div>
            }
          }
        }
        @if (helpOpen()) {
          <div class="help" role="region" aria-label="More about this">
            <p><span class="ai-mark">✦ Amy</span> {{ step().help }}</p>
            <div class="help-actions">
              <button class="btn sm" [class.done]="callback()" (click)="requestCallback()"><sh-icon [name]="callback() ? 'check' : 'call'" [size]="16"/>{{ callback() ? 'Callback requested' : 'Have someone call me' }}</button>
            </div>
          </div>
        }
        @if (thread().length) {
          <div class="thread" aria-live="polite">
            @for (m of thread(); track $index) {
              <p class="msg" [class.you]="m.who === 'you'">@if (m.who === 'amy') { <span class="ai-mark">✦ Amy</span> } {{ m.text }}
                @if (m.handoff) { <button class="link" (click)="requestCallback()">{{ callback() ? 'Callback requested' : 'Have someone call me' }}</button> }</p>
            }
            @if (asking()) { <p class="msg thinking"><span class="ai-mark">✦ Amy</span> Checking your documents…</p> }
          </div>
        }
      </div>

      <div class="answers">
        @if (!isWrap()) {
          <div class="choice">
            <button class="btn primary lg" (click)="helpOpen() ? next() : answer('yes')" [disabled]="needsText()">{{ primaryLabel() }}</button>
            @if (step().no && !wrongMode() && !hoaOpen() && !promiseOpen() && !helpOpen()) {
              <button class="btn lg" (click)="answer('no')">{{ step().no }}</button>
            }
          </div>
          <div class="ask">
            <input class="inp" [value]="question()" (input)="question.set($any($event.target).value)" (keydown.enter)="ask()" placeholder="Ask Amy a question" aria-label="Ask Amy a question" />
            <button class="btn sm primary" (click)="ask()" [disabled]="!question().trim() || asking()">Ask</button>
          </div>
        } @else {
          <button class="btn primary lg full" (click)="restart()">Done</button>
        }
      </div>
    </section>
  </div>
  `,
  styleUrls: ['./homeowner.component.css'],
})
export class HomeownerComponent implements OnDestroy {
  @Input() bare = false;
  ai = inject(AiService);
  steps = STEPS;
  contractor = DEAL.contractor;
  phone = DEAL.phone;

  stepIndex = signal(0);
  step = computed(() => this.steps[this.stepIndex()]);
  isWrap = computed(() => this.step().kind === 'wrap');
  pct = computed(() => Math.round((this.stepIndex() / (this.steps.length - 1)) * 100));

  captions = signal(true);
  aloud = signal(false);
  camera = signal(false);
  caption = signal('');
  typing = signal(false);
  wrongMode = signal(false);
  editing = signal<string | null>(null);
  corrections = signal<Record<string, string>>({});
  draft = '';
  helpOpen = signal(false);
  callback = signal(false);
  hoaOpen = signal(false);
  promiseOpen = signal(false);
  hoaName = ''; promiseText = '';
  flags = signal<string[]>([]);
  question = signal('');
  asking = signal(false);
  thread = signal<Msg[]>([]);
  private timer: any;
  @ViewChild('sheet') sheet?: ElementRef<HTMLElement>;

  primaryLabel = computed(() => {
    const s = this.step();
    if (this.helpOpen()) return 'Continue';
    if (this.wrongMode()) return 'Save and continue';
    if (s.id === 'hoa' && this.hoaOpen()) return 'Save HOA details';
    if (s.id === 'promises' && this.promiseOpen()) return 'Send to my contractor';
    return s.yes;
  });

  constructor() { this.sayLine(this.step().say); }
  ngOnDestroy() { clearInterval(this.timer); this.ai.stopSpeaking(); }
  needsText() { return this.step().id === 'promises' && this.promiseOpen() && !this.promiseText.trim(); }

  private sayLine(text: string) {
    clearInterval(this.timer);
    this.caption.set(''); this.typing.set(true);
    const words = text.split(' '); let i = 0;
    this.timer = setInterval(() => {
      i++; this.caption.set(words.slice(0, i).join(' '));
      if (i >= words.length) { clearInterval(this.timer); this.typing.set(false); }
    }, 70);
    if (this.aloud()) this.ai.speak(text);
  }
  replay() { this.sayLine(this.step().say); }
  toggleAloud() { this.aloud.set(!this.aloud()); if (this.aloud()) this.ai.speak(this.step().say); else this.ai.stopSpeaking(); }

  private go(i: number) {
    this.stepIndex.set(i);
    this.wrongMode.set(false); this.editing.set(null); this.helpOpen.set(false);
    this.hoaOpen.set(false); this.promiseOpen.set(false); this.thread.set([]);
    this.sayLine(this.step().say);
    this.sheet?.nativeElement.scrollTo({ top: 0 });
  }
  next() { this.go(Math.min(this.stepIndex() + 1, this.steps.length - 1)); }
  private flag(t: string) { if (!this.flags().includes(t)) this.flags.set([...this.flags(), t]); }

  answer(which: 'yes' | 'no') {
    const s = this.step();
    if (which === 'yes') {
      if (this.wrongMode()) {
        const c = this.corrections();
        Object.keys(c).forEach(k => this.flag(`Corrected ${k}: ${c[k]}`));
        if (!Object.keys(c).length) this.flag(`${s.title}: homeowner said something is wrong`);
        return this.next();
      }
      if (s.id === 'hoa' && this.hoaOpen()) { this.flag(`HOA added: ${this.hoaName || 'name not given'}`); return this.next(); }
      if (s.id === 'promises' && this.promiseOpen()) { this.flag(`Rep promise not in contract: "${this.promiseText.trim()}"`); return this.next(); }
      return this.next();
    }
    if (s.kind === 'review') { this.wrongMode.set(true); this.sayLine("No problem. Tap Fix this next to what's wrong, or just tell me."); return; }
    if (s.id === 'hoa') { this.hoaOpen.set(true); this.sayLine("Thanks. Add your HOA's name so your contractor can get approval before install."); return; }
    if (s.id === 'promises') { this.promiseOpen.set(true); this.sayLine("Thanks for telling me. What did they promise? I'll pass it to your contractor."); return; }
    if (s.help) { this.flag(`${s.title}: "${s.no}"`); this.helpOpen.set(true); this.sayLine(s.help); return; }
    this.next();
  }
  requestCallback() { if (!this.callback()) { this.callback.set(true); this.flag('Callback requested'); } }
  startEdit(r: { key?: string; value: string }) { this.draft = this.corrections()[r.key!] || r.value; this.editing.set(r.key!); }
  saveEdit(r: { key?: string; value: string }) {
    const v = this.draft.trim();
    if (v && v !== r.value) this.corrections.set({ ...this.corrections(), [r.key!]: v });
    this.editing.set(null);
  }

  // Ask Amy (live Claude, guarded to this deal's documents)
  async ask() {
    const q = this.question().trim();
    if (!q || this.asking()) return;
    this.thread.set([...this.thread(), { who: 'you', text: q }]);
    this.question.set(''); this.asking.set(true);
    const sample = this.ai.sample();
    let reply: Msg = this.scripted(q);
    if (sample) {
      const prompt = `You are Amy, a friendly AI guide on a solar welcome call for ${DEAL.contractor}.
Answer ONLY from the approved project facts below. If they don't cover the question, or it's about tax, legal advice, or changing the contract, set "handoff" to true and say a person will follow up.
Plain words, at most 2 short sentences.
${DEAL_DOCS}
Homeowner's question: """${q.slice(0, 400)}"""
Reply with JSON only: {"answer": string, "handoff": boolean}`;
      try {
        const res = await sample.json(prompt, { modelTier: 'quick', cache: false });
        reply = { who: 'amy', text: String(res?.answer ?? '').slice(0, 600) || 'Let me get someone who can answer that.', handoff: !!res?.handoff };
      } catch { /* keep scripted reply */ }
    }
    if (reply.handoff) this.flag(`Question for a person: "${q}"`);
    this.thread.set([...this.thread(), reply]);
    this.asking.set(false);
    this.sayLine(reply.text);
  }
  private scripted(q: string): Msg {
    const t = q.toLowerCase();
    if (t.includes('first payment')) return { who: 'amy', text: 'Your first payment is due at least 30 days after your system is turned on.' };
    if (t.includes('payment')) return { who: 'amy', text: 'Your payment only changes if the site survey changes the design, and your contractor confirms any change with you first.' };
    if (t.includes('cancel')) return { who: 'amy', text: `You can cancel by ${DEAL.cancelBy} by sending the signed cancellation notice to ${DEAL.contractor}.` };
    return { who: 'amy', text: `That's not in your documents, so I'll have someone from ${DEAL.contractor} follow up.`, handoff: true };
  }
  restart() { this.flags.set([]); this.callback.set(false); this.corrections.set({}); this.go(0); }
}
