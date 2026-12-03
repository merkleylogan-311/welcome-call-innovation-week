import { SUNLINE_MARK } from './sunline-logo';
import { Component, computed, inject, signal, effect, untracked, ElementRef, ViewChild, OnDestroy } from '@angular/core';
import { Store } from './store';
import { AiService } from './ai.service';
import { IconComponent } from './icon.component';
import { CustomFilterComponent } from './custom-filter.component';
import {
  ORG, SurveyDraft, DraftQuestion, Filter, EMPTY_DRAFT, SurveyType, SURVEY_TYPE_LABEL,
  AnswerType, ANSWER_LABEL, SAMPLE_DEALS, SEND_WHEN, suggestedQuestions, draftEmail, withIntro, customField, MERGE_TOKENS } from './data';

type Stage = 'type' | 'changeOrder' | 'name' | 'presenter' | 'email' | 'questions' | 'review';
interface Msg { who: 'agent' | 'you'; text: string; q?: DraftQuestion; }

const FILTER = (k: string) => ORG.filterFields.find(f => f.key === k);
const DEALF = (k: string) => ORG.dealFields.find(f => f.key === k);
const uid = () => 'q' + Math.random().toString(36).slice(2, 9);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
/** Small RFC 4180 reader: quoted fields, doubled quotes, commas and newlines inside quotes. */
function parseCsv(text: string): string[][] {
  text = text.replace(/^\ufeff/, '');
  const rows: string[][] = []; let row: string[] = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; continue; }
    if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const SAMPLE_CSV = [
  'question,answer type,flag on,tags,filters',
  '"Is this your name, email and phone number?",Confirm details,Something is wrong,"Homeowner name; Email; Phone",',
  '"Is this the address where we are installing?",Confirm details,Something is wrong,Install address,',
  '"Here is your loan: lender, term, rate and monthly payment. Is this what you agreed to?",Confirm details,Something is wrong,"Finance partner; Lender; Loan term; Rate; Monthly payment",Deal type=Loan',
  '"Your lease payment goes up a little each year. Does that match what your rep told you?",Yes / No,No,Lease escalator,Deal type=Lease/PPA',
  '"Your HOA may need to approve the install. Is this your HOA?",Confirm details,Something is wrong,HOA name,HOA on file=Yes',
  '"Did your rep explain how many hours the battery can back up your home?",Yes / No,No,,Job type=Battery|Solar + Battery',
  '"Did your rep promise anything that is not written in your contract?",Yes / No,Yes,,',
  '"How clearly did your rep explain your project, from 1 to 5?",1 to 5 rating,,,',
].join('\r\n');
// More fields from the org's SubHub data, offered under "Other" in the email card.
const OTHER_MERGE = [
  { group: 'Project', fields: [{ key: 'system_size', label: 'System size', sample: '8.4 kW' }, { key: 'yearly_production', label: 'Yearly production', sample: 'about 12,400 kWh' }, { key: 'install_date', label: 'Install date', sample: 'Jan 14, 2027' }, { key: 'installer_name', label: 'Installer name', sample: 'Sunline Install Team' }, { key: 'utility', label: 'Utility', sample: 'APS' }, { key: 'hoa_name', label: 'HOA name', sample: 'Desert Ridge HOA' }] },
  { group: 'Financing', fields: [{ key: 'deal_type', label: 'Deal type', sample: 'loan' }, { key: 'finance_partner', label: 'Finance partner', sample: 'GoodLeap' }, { key: 'lender', label: 'Lender', sample: 'Cross River Bank' }, { key: 'monthly_payment', label: 'Monthly payment', sample: '$142.18' }, { key: 'total_price', label: 'Total price', sample: '$28,450' }, { key: 'cancel_by', label: 'Cancel-by date', sample: 'midnight, Dec 1, 2026' }] },
  { group: 'Contacts', fields: [{ key: 'rep_phone', label: 'Rep phone', sample: '(602) 555-0188' }, { key: 'rep_email', label: 'Rep email', sample: 'marcus@sunline.example' }, { key: 'contractor_phone', label: 'Contractor phone', sample: '(602) 555-0140' }, { key: 'contractor_website', label: 'Contractor website', sample: 'sunline.example' }] },
];
const FLAG_OPTIONS = ['Something is wrong', "I don't understand", 'No', 'Yes'];

@Component({
  selector: 'wc-setup',
  standalone: true,
  imports: [IconComponent, CustomFilterComponent],
  template: `
  <div class="setup-top">
    <button class="back link" (click)="s.go('surveys')"><sh-icon name="arrow-left" [size]="16"/>Surveys</button>
    <button class="draft-toggle" [class.open]="draftOpen()" (click)="draftOpen.set(!draftOpen())" [attr.aria-expanded]="draftOpen()" aria-controls="survey-draft"
      [attr.aria-label]="draftOpen() ? 'Hide survey draft' : 'Show survey draft'" [title]="draftOpen() ? 'Hide survey draft' : 'Show survey draft'">
      <sh-icon name="documents" [size]="16"/><sh-icon [name]="draftOpen() ? 'chevron-left' : 'chevron-right'" [size]="12"/></button>
  </div>
  @if (d().name.trim()) {
    <header class="page-head">
      <div>
        <div class="title-row"><h1>{{ d().name }}</h1><span class="pill" [class]="'pill ' + statusPill()">{{ statusText() }}</span></div>
        @if (summary()) { <p class="muted">{{ summary() }}</p> }
      </div>
      <div class="head-actions">
        <button class="btn" (click)="openCall()"><sh-icon name="video-camera" [size]="16"/>Test survey</button>
        <button class="btn primary" [disabled]="missing().length > 0" (click)="save()" [title]="missing().length ? 'Still needed: ' + missing().join(', ') : ''">Save survey</button>
      </div>
    </header>
  }


  <div class="setup" [class.draft-closed]="!draftOpen()" [class.chat-closed]="!chatOpen()">
    <!-- ================= Chat with inline cards (collapsed to a rail when editing an existing survey) ================= -->
    @if (!chatOpen()) {
      <aside class="chat-rail" aria-label="Survey Builder">
        <button class="rail-btn" (click)="openChat()" aria-controls="survey-builder" [attr.aria-expanded]="false" aria-label="Open Survey Builder" title="Open Survey Builder">
          <span class="ai-glyph" aria-hidden="true">✦</span></button>
      </aside>
    }
    <section class="card chat" id="survey-builder" aria-label="Survey Builder" [hidden]="!chatOpen()">
      <header class="chat-head">
        <strong><span class="ai-glyph">✦</span>Survey Builder</strong>
        <span class="chat-meta">
          @if (!editing()) { <button class="btn sm ghost" (click)="restart()">Start over</button> }
          @if (editing()) { <button class="icon-btn" (click)="closeChat()" aria-label="Collapse Survey Builder" title="Collapse Survey Builder"><sh-icon name="chevron-right" [size]="16"/></button> }</span>
      </header>
      <div class="chat-body" #body aria-live="polite">
        @for (m of msgs(); track $index) {
          @if (m.q) {
            <div class="qmini" [class.you]="m.who === 'you'">
              <span class="qmini-h"><sh-icon name="check-circle-filled" [size]="16"/>{{ m.text }}</span>
              <p>{{ m.q.text }}</p>
              <span class="qmini-meta">{{ tagSummary(m.q) }} · {{ filterSummary(m.q) }}</span>
            </div>
          } @else if ($index === typingAt() && dots()) {
            <div class="bubble typing" role="status" aria-label="Assistant is typing"><span></span><span></span><span></span></div>
          } @else if ($index === typingAt()) {
            <div class="bubble appear" aria-hidden="true"><p>{{ m.text.slice(0, typedN()) }}<span class="caret"></span></p></div>
          } @else {
            <div class="bubble" [class.you]="m.who === 'you'" [class.appear]="m.who === 'you'"><p>{{ m.text }}</p></div>
          }
        }
        @if (thinking()) { <div class="bubble thinking"><p>Working on your survey…</p></div> }

        @if (!thinking() && cardsIn()) {
          <div class="stage-cards">
          @switch (stage()) {
            <!-- Survey type -->
            @case ('type') {
              <div class="opt-cards" role="radiogroup" aria-label="Survey type">
                @for (o of typeOptions; track o.value) {
                  <button class="opt" role="radio" [attr.aria-checked]="false" (click)="pickType(o.value)">
                    <sh-icon [name]="o.icon" [size]="20"/><strong>{{ o.label }}</strong><span class="muted small">{{ o.note }}</span></button>
                }
              </div>
            }
            <!-- Change order -->
            @case ('changeOrder') {
              <div class="opt-cards" role="radiogroup" aria-label="Change order">
                <button class="opt" role="radio" [attr.aria-checked]="false" (click)="pickChangeOrder(false)">
                  <sh-icon name="documents" [size]="20"/><strong>Standard survey</strong><span class="muted small">The regular {{ typeWord() }} welcome call</span></button>
                <button class="opt" role="radio" [attr.aria-checked]="false" (click)="pickChangeOrder(true)">
                  <sh-icon name="edit-facets" [size]="20"/><strong>Change order survey</strong><span class="muted small">Sent when a {{ typeWord() }} change order is signed</span></button>
              </div>
            }
            <!-- Name -->
            @case ('name') { }
            <!-- Presenter -->
            @case ('presenter') {
              <div class="pres-cards" role="radiogroup" aria-label="Choose a presenter">
                @for (p of presenters; track p.id) {
                  <div class="pcard" [class.on]="d().presenter === p.id" [class.playing]="playing() === p.id">
                    <div class="face" aria-hidden="true" [class.talking]="playing() === p.id">
                      @if (p.clip) { <video [src]="p.clip" muted playsinline #vid [attr.data-id]="p.id"></video> }
                      @else if (p.img) { <img [src]="p.img" alt=""/> }
                      @else { <span class="initial">{{ p.name.charAt(0) }}</span><small>HeyGen avatar</small> }
                      @if (p.img || p.clip) { <span class="wave"><i></i><i></i><i></i><i></i></span> } @else { <span class="mouth"></span> }
                    </div>
                    <strong>{{ p.name }}</strong>
                    <span class="muted small">Voice: {{ p.voice }}</span>
                    <button class="btn sm ghost" (click)="playSample(p.id)" [attr.aria-label]="'Play a voice sample: ' + p.name">
                      <sh-icon [name]="playing() === p.id ? 'speaker-on' : 'play-fill'" [size]="12"/>{{ playing() === p.id ? 'Playing' : 'Play sample' }}</button>
                    <button class="btn sm primary" role="radio" [attr.aria-checked]="d().presenter === p.id" (click)="pickPresenter(p.id)">Choose {{ p.name }}</button>
                  </div>
                }
              </div>
            }
            <!-- Email -->
            @case ('email') {
              <div class="icard email-card">
                <div class="icard-head"><strong><sh-icon name="email" [size]="16"/>Email to the homeowner</strong>
                  <span class="head-btns"><button class="btn sm ghost" (click)="custView.set('desktop'); custPreview.set(true)" [disabled]="!d().email.body.trim()"><sh-icon name="eye-view" [size]="14"/>Preview</button></span></div>
                @if (!emailPreview()) {
                  <label class="fld">Subject<input class="inp" [value]="d().email.subject" (input)="patchEmail({ subject: $any($event.target).value })"/></label>
                  <label class="fld">Message<textarea class="inp" rows="8" #bodyArea [value]="d().email.body" (input)="patchEmail({ body: $any($event.target).value })"></textarea></label>
                  <div class="merge"><span class="muted small">Insert field:</span>
                    @for (m of merge; track m) { <button class="chip btn-chip" (click)="insertMerge(m, bodyArea)">{{ '{' + m + '}' }}</button> }
                    @if (otherOpen()) {
                      <select class="sel sm other-sel" (change)="insertMerge($any($event.target).value, bodyArea); otherOpen.set(false)" aria-label="Other fields">
                        <option value="">Choose a field…</option>
                        @for (g of otherFields; track g.group) {
                          <optgroup [label]="g.group">@for (f of g.fields; track f.key) { <option [value]="f.key">{{ f.label }}</option> }</optgroup>
                        }
                      </select>
                      <button class="btn sm ghost" (click)="otherOpen.set(false)">Cancel</button>
                    } @else {
                      <button class="chip btn-chip other-chip" (click)="otherOpen.set(true)" [attr.aria-expanded]="otherOpen()"><sh-icon name="plus" [size]="12"/>Other</button>
                    }</div>
                } @else {
                  <div class="mail">
                    <p class="muted small">From {{ org }}@if (d().email.sendWhen) { · {{ d().email.sendWhen }} }</p>
                    <p class="mail-subj">{{ fill(d().email.subject) }}</p>
                    <p class="mail-body">@for (part of bodyParts(); track $index) {@if (part === LINK) {<button class="btn primary sm mail-cta" (click)="openCall()"><sh-icon name="video-camera" [size]="16"/>Start my welcome call</button>} @else {{{ part }}}}</p>
                    @if (!hasLink()) { <p class="muted small">Add {{ '{survey_link}' }} to the message to give the homeowner a button that starts the call.</p> }
                  </div>
                }
                <div class="icard-actions"><button class="btn primary sm" [disabled]="!emailReady()" (click)="approveEmail()"><sh-icon name="check" [size]="16"/>Approve email</button></div>
              </div>
            }
            <!-- Questions: one card at a time -->
            @case ('questions') {
              @if (!qMode()) {
                <div class="opt-cards three" role="radiogroup" aria-label="How to build the questions">
                  <button class="opt" role="radio" [attr.aria-checked]="false" (click)="pickQMode('template')">
                    <sh-icon name="documents" [size]="20"/><strong>Use a template</strong><span class="muted small">Start with our {{ typeWord() }} questions, then change any details</span></button>
                  <button class="opt" role="radio" [attr.aria-checked]="false" (click)="pickQMode('import')">
                    <sh-icon name="upload" [size]="20"/><strong>Import</strong><span class="muted small">Upload a CSV of questions, tags and filters</span></button>
                  <button class="opt" role="radio" [attr.aria-checked]="false" (click)="pickQMode('own')">
                    <sh-icon name="pencil" [size]="20"/><strong>Create your own</strong><span class="muted small">Start from a blank question</span></button>
                </div>
              } @else if (card()) {
                @let c = card()!;
                <div class="icard qcard">
                  <div class="icard-head">
                    <strong>{{ editIdx() >= 0 ? 'Question ' + (editIdx() + 1) : qMode() === 'suggest' && c.source === 'agent' ? '✦ Suggested question' : 'New question' }}
                      @if (qMode() === 'suggest' && c.source === 'agent' && editIdx() < 0) { <span class="muted small">{{ suggestIdx() }} of {{ suggestTotal() }}</span> }</strong>
                  </div>
                  <label class="fld">What {{ presenterLabel() }} asks
                    <textarea class="inp q-text" [rows]="rowsFor(c.text)" [value]="c.text" placeholder="e.g. Did your rep explain how the battery backup works?" (input)="editCard({ text: $any($event.target).value })"></textarea></label>
                  <p class="muted small tok-hint">Type &#123;name&#125;, &#123;sales_rep&#125;, &#123;system_size&#125;, &#123;install_date&#125;, &#123;price&#125;, &#123;lender&#125; or &#123;monthly_payment&#125; to fill in the homeowner's details.</p>
                  <div class="row2">
                    <label class="fld">Answer type
                      <select class="sel" (change)="editCard({ answer: $any($event.target).value })">
                        @for (a of answerTypes; track a) { <option [value]="a" [selected]="c.answer === a">{{ answerLabel[a] }}</option> }
                      </select></label>
                    <label class="fld">Flag the call when they answer
                      <select class="sel" (change)="editCard({ flagOn: $any($event.target).value || undefined })">
                        <option value="" [selected]="!c.flagOn">Never</option>
                        @for (f of flagOptions; track f) { <option [value]="f" [selected]="c.flagOn === f">{{ f }}</option> }
                      </select></label>
                  </div>
                  <div class="q-opts">
                    <label class="chk"><input type="checkbox" [checked]="!!c.verbatim" (change)="editCard({ verbatim: $any($event.target).checked })"/>
                      <span>Read word for word <span class="muted small">{{ presenterLabel() }} says "I'm going to read this verbatim" first</span></span></label>
                    <label class="chk"><input type="checkbox" [checked]="!!c.optional" (change)="editCard({ optional: $any($event.target).checked })"/>
                      <span>Optional <span class="muted small">The homeowner can skip it</span></span></label>
                  </div>
                  @if (c.answer === 'choice') {
                    <label class="fld">Answer options (one per line)
                      <textarea class="inp" [rows]="Math.max(2, (c.choices || []).length)" [value]="(c.choices || []).join('\n')" (input)="editCard({ choices: lines($any($event.target).value) })"></textarea></label>
                  }

                  <div class="qsec">
                    <p class="qsec-h">Tags <span class="muted small">Deal details the homeowner confirms on this question</span></p>
                    <div class="chips">
                      @for (t of c.tags; track t) {
                        <span class="tag"><span class="tk">{{ dealLabel(t) }}</span> {{ dealSample(t) }}
                          <button class="tx" (click)="removeCardTag(t)" [attr.aria-label]="'Remove tag ' + dealLabel(t)"><sh-icon name="close-cancel" [size]="12"/></button></span>
                      }
                      <select class="sel sm add-sel" (change)="addCardTag($any($event.target).value); $any($event.target).value = ''" aria-label="Add a tag">
                        <option value="">+ Add tag</option>
                        @for (f of dealFields; track f.key) { @if (!c.tags.includes(f.key)) { <option [value]="f.key">{{ f.label }}</option> } }
                      </select>
                    </div>
                  </div>

                  <div class="qsec">
                    <p class="qsec-h">Filters <span class="muted small">Who sees this question</span></p>
                    <div class="chips">
                      @for (f of c.filters; track f.field; let fi = $index) {
                        <span class="filt"><span class="tk">{{ filterLabel(f.field) }}</span> {{ f.values.join(' or ') }}
                          <button class="tx" (click)="removeCardFilter(fi)" [attr.aria-label]="'Remove filter ' + filterLabel(f.field)"><sh-icon name="close-cancel" [size]="12"/></button></span>
                      } @empty { <span class="all-cust"><sh-icon name="users" [size]="12"/>All customers</span> }
                      @if (filterOpen()) {
                        <span class="filt-add">
                          <select class="sel sm" (change)="filterField.set($any($event.target).value); filterVal.set('')" aria-label="Filter field">
                            <option value="" disabled [selected]="!filterField()">Choose a filter…</option>
                            @for (f of filterFields; track f.key) { <option [value]="f.key" [selected]="filterField() === f.key">{{ f.label }}</option> }
                            <option value="__custom" [selected]="filterField() === '__custom'">Custom filter…</option>
                          </select>
                          @if (!filterField()) {
                          } @else if (filterField() === '__custom') {
                            <wc-custom-filter (add)="addCustom($event, 'card')"/>
                          } @else if (filterOf(filterField())?.freeText) {
                            <input class="inp sm" placeholder="e.g. 850" (input)="filterVal.set($any($event.target).value)" aria-label="Filter value"/>
                          } @else {
                            <select class="sel sm" (change)="filterVal.set($any($event.target).value)" aria-label="Filter value">
                              <option value="">Value…</option>
                              @for (v of filterOf(filterField())?.values || []; track v) { <option [value]="v">{{ v }}</option> }
                            </select>
                          }
                          @if (filterField() !== '__custom') { <button class="btn sm primary" [disabled]="!filterField() || !filterVal().trim()" (click)="addCardFilter()">Add</button> }
                          <button class="btn sm ghost" (click)="filterOpen.set(false)">Cancel</button>
                        </span>
                      } @else {
                        <button class="link small" (click)="filterField.set(''); filterVal.set(''); filterOpen.set(true)"><sh-icon name="plus" [size]="12"/>Add filter</button>
                      }
                    </div>
                  </div>

                  <div class="icard-actions">
                    @if (editIdx() >= 0) {
                      <button class="btn sm ghost" (click)="cancelEdit()">Cancel</button>
                      <button class="btn primary sm" [disabled]="!c.text.trim()" (click)="saveEdit()"><sh-icon name="check" [size]="16"/>Save changes</button>
                    } @else if (qMode() === 'suggest') {
                      @if (d().questions.length) { <button class="btn sm ghost done-btn" (click)="finishQuestions()">Done with questions</button> }
                      <button class="btn sm ghost" (click)="skipCard()">Skip</button>
                      <button class="btn sm" (click)="startOwn()">Write my own instead</button>
                      <button class="btn primary sm" [disabled]="!c.text.trim()" (click)="approveCard()"><sh-icon name="plus" [size]="16"/>Add question</button>
                    } @else {
                      @if (qMode() === 'own' && d().questions.length) { <button class="btn sm ghost done-btn" (click)="finishQuestions()">Done with questions</button> }
                      @if (qMode() !== 'own') { <button class="btn sm ghost" (click)="cancelEdit()">Cancel</button> }
                      <button class="btn primary sm" [disabled]="!c.text.trim()" (click)="approveCard()"><sh-icon name="plus" [size]="16"/>Add question</button>
                    }
                  </div>
                </div>
              } @else if (qMode() === 'import' && !importDone()) {
                <div class="icard imp">
                  <div class="icard-head"><strong><sh-icon name="upload" [size]="16"/>Import questions from a CSV</strong></div>
                  <label class="drop" [class.over]="dropOver()" (dragover)="$event.preventDefault(); dropOver.set(true)" (dragleave)="dropOver.set(false)" (drop)="onFileDrop($event)">
                    <input class="sr-only" type="file" accept=".csv,text/csv" (change)="onFile($any($event.target))"/>
                    <sh-icon name="upload" [size]="24"/>
                    <strong>Drop a CSV here, or click to choose a file</strong>
                    <span class="muted small">One question per row. Columns: question, answer type, flag on, tags, filters. I'll match tags and filters to your SubHub fields, and you can edit anything after.</span>
                  </label>
                  @if (importErr()) { <p class="imp-err small"><sh-icon name="warning" [size]="16"/>{{ importErr() }}</p> }
                  <div class="icard-actions">
                    <button class="btn sm ghost" (click)="downloadSample()"><sh-icon name="download" [size]="16"/>Download sample CSV</button>
                    <span class="grow"></span>
                    <button class="btn sm ghost" (click)="backToModes()">Back</button>
                    <button class="btn sm" (click)="importText(sampleCsv, 'sample-questions.csv')">Try the sample file</button>
                  </div>
                </div>
              } @else if (qMode() !== 'suggest') {
                <div class="icard qpick">
                  <div class="icard-head"><strong>{{ qMode() === 'import' ? 'Imported questions' : qMode() === 'template' ? 'Template questions' : 'Your questions' }}</strong><span class="muted small">{{ d().questions.length }} {{ d().questions.length === 1 ? 'question' : 'questions' }}</span></div>
                  @if (importNote() && qMode() === 'import') { <p class="imp-note small">{{ importNote() }}</p> }
                  <ol class="ql">
                    @for (q of d().questions; track q.id; let i = $index) {
                      <li>
                        <span class="ql-n">{{ i + 1 }}</span>
                        <div class="ql-body"><p>@if (q.verbatim) { <span class="vb-pill">Read verbatim</span> }@for (g of segs(q.text); track $index) {@if (g.tok) {<span class="mtok">{{ g.t }}</span>}@else{<ng-container>{{ g.t }}</ng-container>}}</p>
                          <span class="muted small">{{ answerLabel[q.answer] }} · {{ tagSummary(q) }} · {{ filterSummary(q) }}</span></div>
                        <span class="ql-acts">
                          <button class="btn sm ghost icon-only" (click)="editQ(i)" [attr.aria-label]="'Edit question ' + (i + 1)"><sh-icon name="pencil" [size]="16"/></button>
                          <button class="btn sm ghost icon-only" (click)="removeQ(q.id)" [attr.aria-label]="'Remove question ' + (i + 1)"><sh-icon name="trash" [size]="16"/></button></span>
                      </li>
                    } @empty { <li class="ql-empty muted">No questions yet.</li> }
                  </ol>
                  <div class="icard-actions">
                    <button class="btn sm" (click)="newBlank()"><sh-icon name="plus" [size]="16"/>Add a question</button>
                    <span class="grow"></span>
                    <button class="btn primary sm" [disabled]="!d().questions.length" (click)="finishQuestions()"><sh-icon name="check" [size]="16"/>Done with questions</button>
                  </div>
                </div>
              } @else {
                <div class="icard">
                  <div class="icard-head"><strong>Add your own question</strong><span class="muted small">{{ d().questions.length }} added so far</span></div>
                  <div class="add-q">
                    <input class="inp" placeholder="e.g. Did your rep explain the battery backup hours?" [value]="ownText()" (input)="ownText.set($any($event.target).value)" (keydown.enter)="createOwn()" aria-label="Your question"/>
                    <button class="btn" [disabled]="!ownText().trim()" (click)="createOwn()">Next: tags and filters</button>
                  </div>
                  <div class="icard-actions">
                    @if (queue().length) { <button class="btn sm ghost" (click)="resumeSuggestions()">Back to suggestions ({{ queue().length }} left)</button> }
                    <button class="btn primary sm" [disabled]="!d().questions.length" (click)="finishQuestions()"><sh-icon name="check" [size]="16"/>Done with questions</button>
                  </div>
                </div>
              }
            }
            @case ('review') {
              <div class="icard">
                <div class="icard-head"><strong><sh-icon name="check-circle-filled" [size]="16"/>Ready to save</strong></div>
                <p class="muted">{{ summary() }}</p>
                @if (!confirmPublish()) {
                  <div class="icard-actions review-acts">
                    <button class="btn sm" (click)="openCall()"><sh-icon name="video-camera" [size]="16"/>Test survey</button>
                    <button class="btn sm" (click)="draftOpen.set(true)"><sh-icon name="documents" [size]="16"/>Review full draft</button>
                    <span class="grow"></span>
                    <button class="btn sm" [disabled]="missing().length > 0" (click)="save('draft')">Save as draft</button>
                    <button class="btn primary sm" [disabled]="missing().length > 0" (click)="confirmPublish.set(true)">Save and publish</button>
                  </div>
                } @else {
                  <div class="pub-confirm" role="alertdialog" aria-label="Publish survey">
                    <p><strong>Publish "{{ d().name }}"?</strong> Homeowners who match it will get the email {{ (d().email.sendWhen || 'when it is sent').toLowerCase() }}.</p>
                    <div class="icard-actions">
                      <button class="btn sm ghost" (click)="confirmPublish.set(false)">Cancel</button>
                      <button class="btn primary sm" (click)="save('enabled')">Publish</button>
                    </div>
                  </div>
                }
              </div>
            }
          }
          </div>
        }
      </div>
      <div class="composer">
        <div class="pill-input" [class.busy]="thinking()">
          <textarea #composerTa rows="1" [style.height]="draftMsg() ? null : 'auto'" [value]="draftMsg()" (input)="draftMsg.set($any($event.target).value); autoGrow($any($event.target))"
            (keydown.enter)="onEnter($event)" [placeholder]="placeholder()" aria-label="Message Survey Builder"></textarea>
          <button class="pill-send" (click)="send(draftMsg())" [disabled]="!draftMsg().trim() || thinking()" aria-label="Send"><sh-icon name="arrow-right" [size]="20"/></button>
        </div>
      </div>
    </section>

    <!-- ================= Survey draft (collapsed by default, kept in sync) ================= -->
    @if (draftOpen()) {
      <section class="draft" id="survey-draft" aria-label="Survey draft">
        <div class="card sec" [class.focus]="stage() === 'type' || stage() === 'changeOrder' || stage() === 'name'">
          <h2>Survey</h2>
          <div class="row3">
            <label class="fld">Survey type
              <select class="sel" (change)="patch({ type: $any($event.target).value || null })">
                <option value="" [selected]="!d().type">Choose…</option>
                @for (t of types; track t) { <option [value]="t" [selected]="d().type === t">{{ typeLabel[t] }}</option> }
              </select></label>
            <label class="fld">Change order survey
              <select class="sel" (change)="patch({ changeOrder: $any($event.target).value === '' ? null : $any($event.target).value === 'yes' })">
                <option value="" [selected]="d().changeOrder === null">Choose…</option>
                <option value="no" [selected]="d().changeOrder === false">No</option>
                <option value="yes" [selected]="d().changeOrder === true">Yes</option>
              </select></label>
            <label class="fld">Survey name
              <input class="inp" [value]="d().name" (change)="patch({ name: $any($event.target).value })" placeholder="e.g. Solar loan welcome call"/></label>
          </div>
        </div>

        <div class="card sec" [class.focus]="stage() === 'presenter'">
          <h2>Presenter and voice</h2>
          <div class="presenters" role="radiogroup" aria-label="Presenter">
            @for (p of presenters; track p.id) {
              <button class="pres" role="radio" [attr.aria-checked]="d().presenter === p.id" [class.on]="d().presenter === p.id" [class.playing]="playing() === p.id" (click)="patch({ presenter: p.id }); playSample(p.id)">
                @if (p.img) { <img class="pres-img" [src]="p.img" alt="" /> } @else { <span class="node" aria-hidden="true"></span> }<strong>{{ p.name }}</strong><span class="muted small">{{ p.voice }}</span>
                <span class="sample"><sh-icon [name]="playing() === p.id ? 'speaker-on' : 'play-fill'" [size]="12"/>{{ playing() === p.id ? 'Playing sample' : 'Play sample' }}</span></button>
            }
          </div>
        </div>

        <div class="card sec" [class.focus]="stage() === 'email'">
          <div class="sec-head"><h2>Email to the homeowner</h2>
            <span class="sec-actions">@if (emailApproved()) { <span class="pill completed">Approved</span> }
              <button class="btn sm" (click)="custView.set('desktop'); custPreview.set(true)" [disabled]="!d().email.body.trim()"><sh-icon name="eye-view" [size]="16"/>Preview</button></span></div>
          <label class="fld">Subject<input class="inp" [value]="d().email.subject" (change)="patchEmail({ subject: $any($event.target).value })"/></label>
          <label class="fld">Message<textarea class="inp" rows="6" [value]="d().email.body" (change)="patchEmail({ body: $any($event.target).value })"></textarea></label>
        </div>

        <div class="card sec" [class.focus]="stage() === 'questions'">
          <div class="sec-head"><h2>Questions <span class="count">{{ d().questions.length }}</span></h2>
            <span class="sec-actions"><button class="btn sm" (click)="addQuestionFlow()" [disabled]="!!qEdit()"><sh-icon name="plus" [size]="16"/>Add question</button>
            <label class="test">Test with
              <select class="sel sm" (change)="testIdx.set(+$any($event.target).value)">
                <option value="-1" [selected]="testIdx() < 0">All deals</option>
                @for (dl of deals; track dl.label; let i = $index) { <option [value]="i" [selected]="testIdx() === i">{{ dl.label }}</option> }
              </select></label></span>
          </div>
          @if (testIdx() >= 0) { <p class="test-sum"><sh-icon name="eye-view" [size]="16"/>This homeowner sees {{ visibleCount() }} of {{ d().questions.length }} questions.</p> }
          @if (!d().questions.length) { <p class="empty-q">No questions yet. Add them one at a time in the chat.</p> }
          <ol class="qlist">
            @for (q of d().questions; track q.id; let i = $index) {
              <li [class.hidden-q]="testIdx() >= 0 && !shows(q)" [class.editing]="qEdit()?.id === q.id"
                [class.drag-over]="dragOver() === i && dragFrom() !== i" [class.dragging]="dragFrom() === i"
                (dragover)="onDragOver($event, i)" (drop)="onDrop($event, i)" (dragleave)="dragOver.set(-1)">
                @if (qEdit()?.id === q.id) {
                  <!-- edit mode: changes stay local until Save -->
                  @let e = qEdit()!;
                  <div class="q-edit">
                    <div class="qe-head"><span class="qn">{{ i + 1 }}</span><strong>Editing question {{ i + 1 }}</strong></div>
                    <label class="fld">What {{ presenterLabel() }} asks
                      <textarea class="inp q-text" [rows]="rowsFor(e.text)" [value]="e.text" (input)="patchQEdit({ text: $any($event.target).value })"></textarea></label>
                    <p class="muted small tok-hint">Type &#123;name&#125;, &#123;sales_rep&#125;, &#123;system_size&#125;, &#123;install_date&#125;, &#123;price&#125;, &#123;lender&#125; or &#123;monthly_payment&#125; to fill in the homeowner's details.</p>
                    <div class="row2">
                      <label class="fld">Answer type
                        <select class="sel" (change)="patchQEdit({ answer: $any($event.target).value })">
                          @for (a of answerTypes; track a) { <option [value]="a" [selected]="e.answer === a">{{ answerLabel[a] }}</option> }
                        </select></label>
                      <label class="fld">Flag the call when they answer
                        <select class="sel" (change)="patchQEdit({ flagOn: $any($event.target).value || undefined })">
                          <option value="" [selected]="!e.flagOn">Never</option>
                          @for (f of flagOptions; track f) { <option [value]="f" [selected]="e.flagOn === f">{{ f }}</option> }
                        </select></label>
                    </div>
                    <div class="q-opts">
                      <label class="chk"><input type="checkbox" [checked]="!!e.verbatim" (change)="patchQEdit({ verbatim: $any($event.target).checked })"/>
                        <span>Read word for word <span class="muted small">{{ presenterLabel() }} says "I'm going to read this verbatim" first</span></span></label>
                      <label class="chk"><input type="checkbox" [checked]="!!e.optional" (change)="patchQEdit({ optional: $any($event.target).checked })"/>
                        <span>Optional <span class="muted small">The homeowner can skip it</span></span></label>
                    </div>
                    @if (e.answer === 'choice') {
                      <label class="fld">Answer options (one per line)
                        <textarea class="inp" [rows]="Math.max(2, (e.choices || []).length)" [value]="(e.choices || []).join('\n')" (input)="patchQEdit({ choices: lines($any($event.target).value) })"></textarea></label>
                    }
                    <div class="qsec">
                      <p class="qsec-h">Tags <span class="muted small">Deal details the homeowner confirms</span></p>
                      <div class="chips">
                        @for (t of e.tags; track t) {
                          <span class="tag">{{ dealLabel(t) }}<button class="tx" (click)="patchQEdit({ tags: without(e.tags, t) })" [attr.aria-label]="'Remove tag ' + dealLabel(t)"><sh-icon name="close-cancel" [size]="12"/></button></span>
                        } @empty { <span class="muted small">None</span> }
                        <select class="sel sm add-sel" (change)="addQEditTag($any($event.target)); " aria-label="Add a tag">
                          <option value="" selected disabled>Add tag…</option>
                          @for (f of dealFields; track f.key) { @if (!e.tags.includes(f.key)) { <option [value]="f.key">{{ f.label }}</option> } }
                        </select>
                      </div>
                    </div>
                    <div class="qsec">
                      <p class="qsec-h">Filters <span class="muted small">Who sees this question</span></p>
                      <div class="chips">
                        @for (f of e.filters; track f.field; let fi = $index) {
                          <span class="filt">{{ filterText(f) }}<button class="tx" (click)="removeQEditFilter(fi)" [attr.aria-label]="'Remove filter ' + filterLabel(f.field)"><sh-icon name="close-cancel" [size]="12"/></button></span>
                        } @empty { <span class="all-cust"><sh-icon name="users" [size]="12"/>All customers</span> }
                      </div>
                      <div class="filt-add qe-filt">
                        <select class="sel sm" (change)="qeField.set($any($event.target).value); qeVal.set('')" aria-label="Filter field">
                          <option value="" disabled [selected]="!qeField()">Choose a filter…</option>
                          @for (f of filterFields; track f.key) { <option [value]="f.key" [selected]="qeField() === f.key">{{ f.label }}</option> }
                          <option value="__custom" [selected]="qeField() === '__custom'">Custom filter…</option>
                        </select>
                        @if (!qeField()) {
                        } @else if (qeField() === '__custom') {
                          <wc-custom-filter (add)="addCustom($event, 'qe')"/>
                        } @else if (filterOf(qeField())?.freeText) {
                          <input class="inp sm" placeholder="e.g. 850" [value]="qeVal()" (input)="qeVal.set($any($event.target).value)" aria-label="Filter value"/>
                        } @else {
                          <select class="sel sm" (change)="qeVal.set($any($event.target).value)" aria-label="Filter value">
                            <option value="" [selected]="!qeVal()">Value…</option>
                            @for (v of filterOf(qeField())?.values || []; track v) { <option [value]="v">{{ v }}</option> }
                          </select>
                        }
                        @if (qeField() !== '__custom') { <button class="btn sm" [disabled]="!qeField() || !qeVal().trim()" (click)="addQEditFilter()">Add filter</button> }
                      </div>
                    </div>
                    <div class="qe-actions">
                      <button class="btn sm ghost" (click)="cancelQEdit()">Cancel</button>
                      <button class="btn sm primary" [disabled]="!e.text.trim() || !qEditDirty()" (click)="saveQEdit()"><sh-icon name="check" [size]="16"/>Save</button>
                    </div>
                  </div>
                } @else {
                  <div class="q-top">
                    <button class="drag-handle" draggable="true" [disabled]="!!qEdit()" (dragstart)="onDragStart($event, i)" (dragend)="dragFrom.set(-1); dragOver.set(-1)"
                      (keydown.arrowup)="$event.preventDefault(); kbMove(i, -1)" (keydown.arrowdown)="$event.preventDefault(); kbMove(i, 1)"
                      [attr.aria-label]="'Reorder question ' + (i + 1) + '. Drag, or use the up and down arrow keys'" title="Drag to reorder"><sh-icon name="menu-hamburger" [size]="20"/></button>
                    <span class="qn">{{ i + 1 }}</span>
                    <p class="q-read">@if (q.verbatim) { <span class="vb-pill" title="{{ presenterLabel() }} says &quot;I'm going to read this verbatim,&quot; then reads it word for word">Read verbatim</span> }@for (g of segs(q.text); track $index) {@if (g.tok) {<span class="mtok">{{ g.t }}</span>}@else{<ng-container>{{ g.t }}</ng-container>}}</p>
                    <div class="q-acts">
                      <button class="btn sm edit-q" (click)="startQEdit(q)" [disabled]="!!qEdit()" [attr.aria-label]="'Edit question ' + (i + 1)"><sh-icon name="pencil" [size]="14"/>Edit</button>
                      <button class="icon-btn q-del" [disabled]="!!qEdit()" (click)="removeQ(q.id)" [attr.aria-label]="'Remove question ' + (i + 1)" title="Remove question"><sh-icon name="trash" [size]="16"/></button>
                    </div>
                  </div>
                  <div class="q-meta">
                    <span class="lbl-sm">Answer</span><span class="small">{{ answerLabel[q.answer] }}@if (q.choices?.length) {<span>: {{ q.choices!.join(' / ') }}</span>}@if (q.flagOn) { <span class="muted"> · flags on "{{ q.flagOn }}"</span> }@if (q.optional) { <span class="muted"> · optional</span> }</span>
                  </div>
                  <div class="q-meta">
                    <span class="lbl-sm">Tags</span>
                    @for (t of q.tags; track t) { <span class="tag sm">{{ dealLabel(t) }}</span> }
                    @empty { <span class="muted small">None</span> }
                  </div>
                  <div class="q-meta">
                    <span class="lbl-sm">Filters</span>
                    @for (f of q.filters; track f.field) { <span class="filt sm">{{ filterText(f) }}</span> }
                    @empty { <span class="muted small">All customers</span> }
                    @if (testIdx() >= 0 && !shows(q)) { <span class="muted small">· Hidden: {{ whyHidden(q) }}</span> }
                  </div>
                }
              </li>
            }
          </ol>
        </div>
      </section>
    }
  </div>

  @if (custPreview()) {
    <div class="scrim" (click)="custPreview.set(false)">
      <section class="cust-dlg" role="dialog" aria-modal="true" aria-labelledby="cp-t" (click)="$event.stopPropagation()">
        <header class="cp-head">
          <div><h2 id="cp-t">What the homeowner sees</h2>
            <p class="muted small">Sample homeowner: Jenny Griffith. Merge fields are filled in with her deal. Sent {{ (d().email.sendWhen || 'when you choose').toLowerCase() }}.</p></div>
          <div class="cp-tools">
            <div class="seg" role="tablist" aria-label="Device">
              <button role="tab" [attr.aria-selected]="custView() === 'desktop'" [class.on]="custView() === 'desktop'" (click)="custView.set('desktop')">Desktop</button>
              <button role="tab" [attr.aria-selected]="custView() === 'phone'" [class.on]="custView() === 'phone'" (click)="custView.set('phone')">Phone</button>
            </div>
            <button class="icon-btn" aria-label="Close preview" (click)="custPreview.set(false)"><sh-icon name="close-cancel" [size]="18"/></button>
          </div>
        </header>
        <div class="cp-stage" [class.phone]="custView() === 'phone'">
          <div class="client">
            <!-- inbox row -->
            <p class="client-lbl">In their inbox</p>
            <div class="inbox-row">
              <img class="sender-av logo-av" [src]="orgLogo" alt="Sunline Energy logo"/>
              <span class="ir-main"><span class="ir-top"><strong>{{ org }}</strong><span class="muted small">{{ custView() === 'phone' ? '9:41 AM' : 'Today, 9:41 AM' }}</span></span>
                <strong class="ir-subj">{{ fill(d().email.subject) || '(no subject)' }}</strong>
                <span class="ir-snip">{{ snippet() }}</span></span>
            </div>
            <p class="client-lbl">When they open it</p>
            <article class="opened">
              <div class="om-head"><img class="sender-av logo-av" [src]="orgLogo" alt="Sunline Energy logo"/>
                <span class="om-from"><strong>{{ org }}</strong> <span class="muted small">&lt;welcome&#64;sunline.subhub.app&gt;</span>
                  <span class="muted small">to Jenny Griffith &lt;jgriffith&#64;example.com&gt;</span></span></div>
              <h3 class="om-subj">{{ fill(d().email.subject) || '(no subject)' }}</h3>
              <div class="em">
                <div class="em-brand"><img class="em-logo" [src]="orgLogo" alt=""/><span class="em-word"><strong>Sunline</strong> Energy</span></div>
                <div class="em-body">
                  @for (part of bodyParts(); track $index) {
                    @if (part === LINK) {
                      <div class="em-cta-wrap"><button class="em-cta" (click)="openCall()">Start my welcome call</button>
                        <span class="em-cta-note">About 5 minutes · works on your phone or computer</span></div>
                    } @else { <p class="em-p">{{ part.trim() }}</p> }
                  }
                  @if (!hasLink()) { <p class="em-warn"><sh-icon name="warning" [size]="14"/>No start button: add {{ '{survey_link}' }} to the message so they can start the call.</p> }
                </div>
                <div class="em-foot">Sent by {{ org }} through SubcontractorHub because you signed a project agreement with us.<br/>Questions? Reply to this email or call your rep, Marcus Ellison.</div>
              </div>
            </article>
          </div>
        </div>
      </section>
    </div>
  }
  `,
  styleUrls: ['./admin.css', './setup.component.css'],
  host: { '(document:keydown.escape)': 'custPreview.set(false); quickOpen.set(false)', '(document:click)': 'quickOpen.set(false)' },
})
export class SetupComponent implements OnDestroy {
  s = inject(Store);
  ai = inject(AiService);
  @ViewChild('body') body?: ElementRef<HTMLElement>;
  @ViewChild('composerTa') composerTa?: ElementRef<HTMLTextAreaElement>;

  org = ORG.name;
  types: SurveyType[] = ['pre-install', 'post-install'];
  typeLabel = SURVEY_TYPE_LABEL;
  typeOptions = [
    { value: 'pre-install' as SurveyType, label: 'Pre-install', icon: 'calendar', note: 'Before install: confirm the deal, financing and disclosures' },
    { value: 'post-install' as SurveyType, label: 'Post-install', icon: 'check-circle', note: 'After install: check the work, the system and next steps' },
  ];
  answerTypes = Object.keys(ANSWER_LABEL) as AnswerType[];
  answerLabel = ANSWER_LABEL;
  flagOptions = FLAG_OPTIONS;
  Math = Math;
  lines(v: string) { return v.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8); }
  /** Split question text into plain runs and {merge} tokens, shown as the field they fill in. */
  segs(text: string): { t: string; tok: boolean }[] {
    const out: { t: string; tok: boolean }[] = [];
    let last = 0;
    for (const m of text.matchAll(/\{([a-z_]+)\}/g)) {
      const k = m[1]; const label = k === 'presenter' ? this.presenterLabel() : MERGE_TOKENS[k] ? this.dealLabel(MERGE_TOKENS[k]) : null;
      if (!label) continue;
      if (m.index! > last) out.push({ t: text.slice(last, m.index), tok: false });
      out.push({ t: label, tok: true }); last = m.index! + m[0].length;
    }
    if (last < text.length) out.push({ t: text.slice(last), tok: false });
    return out;
  }
  presenters = ORG.presenters;
  merge = ORG.mergeFields;
  otherFields = OTHER_MERGE;
  otherOpen = signal(false);
  dealFields = ORG.dealFields;
  filterFields = ORG.filterFields;
  deals = SAMPLE_DEALS;
  sendWhen = SEND_WHEN;

  d = signal<SurveyDraft>(EMPTY_DRAFT());
  msgs = signal<Msg[]>([]);
  draftMsg = signal('');
  thinking = signal(false);
  liveFailed = signal(false);
  draftOpen = signal(false);
  statusText() { const st = this.d().status || 'draft'; return st === 'enabled' ? 'Enabled' : st === 'disabled' ? 'Disabled' : 'Draft'; }
  statusPill() { const st = this.d().status || 'draft'; return st === 'enabled' ? 'completed' : st === 'disabled' ? 'incomplete' : 'neutral'; }
  presenterLabel() { return this.presenters.find(p => p.id === this.d().presenter)?.name || 'the presenter'; }
  rowsFor(t: string) { return Math.min(9, Math.max(2, Math.ceil((t || '').length / 90))); }
  // full "what the homeowner sees" email preview
  custPreview = signal(false);
  custView = signal<'desktop' | 'phone'>('desktop');
  orgLogo = SUNLINE_MARK;
  orgInitials = ORG.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  snippet = computed(() => this.fill(this.d().email.body.replace(/\{survey_link\}/g, '')).replace(/\s+/g, ' ').trim().slice(0, 110) + '…');
  // Opening the survey draft collapses the left sidebar to make room; closing it puts the sidebar back.
  private navWasCollapsed: boolean | null = null;
  private navSync = effect(() => {
    const open = this.draftOpen();
    untracked(() => {
      if (open && this.navWasCollapsed === null) { this.navWasCollapsed = this.s.navCollapsed(); this.s.navCollapsed.set(true); }
      else if (!open && this.navWasCollapsed !== null) { this.s.navCollapsed.set(this.navWasCollapsed); this.navWasCollapsed = null; }
    });
  }, { allowSignalWrites: true });
  ngOnDestroy() { if (this.navWasCollapsed !== null) this.s.navCollapsed.set(this.navWasCollapsed); }
  // ----- per-question edit mode in the draft: edits stay local until Save -----
  qEdit = signal<DraftQuestion | null>(null);
  private qOrig = '';
  qeField = signal(''); qeVal = signal('');
  startQEdit(q: DraftQuestion) { const c = JSON.parse(JSON.stringify(q)); this.qOrig = JSON.stringify(c); this.qEdit.set(c); this.qeField.set(''); this.qeVal.set(''); }
  patchQEdit(p: Partial<DraftQuestion>) { const e = this.qEdit(); if (e) this.qEdit.set({ ...e, ...p }); }
  qEditDirty() { return JSON.stringify(this.qEdit()) !== this.qOrig; }
  addQEditTag(sel: HTMLSelectElement) { const k = sel.value; const e = this.qEdit(); if (k && e && !e.tags.includes(k)) this.patchQEdit({ tags: [...e.tags, k] }); sel.value = ''; }
  addQEditFilter() {
    const e = this.qEdit(); const f = this.qeField(), v = this.qeVal().trim(); if (!e || !f || !v) return;
    const ex = e.filters.find(x => x.field === f);
    this.patchQEdit({ filters: ex ? e.filters.map(x => x.field === f ? { ...x, values: [...new Set([...x.values, v])] } : x) : [...e.filters, { field: f, values: [v] }] });
    this.qeField.set(''); this.qeVal.set('');
  }
  removeQEditFilter(i: number) { const e = this.qEdit(); if (e) this.patchQEdit({ filters: e.filters.filter((_, j) => j !== i) }); }
  cancelQEdit() { this.qEdit.set(null); }
  saveQEdit() {
    const e = this.qEdit(); if (!e || !e.text.trim()) return;
    this.updateQ(e.id, { text: e.text.trim(), answer: e.answer, flagOn: e.flagOn, tags: e.tags, filters: e.filters, verbatim: e.verbatim, optional: e.optional, choices: e.answer === 'choice' ? e.choices : undefined });
    this.qEdit.set(null); this.s.toast('Question saved. Save the survey to publish your changes.');
  }
  // composer: pill input with quick actions
  quickOpen = signal(false);
  quickActions = computed(() => {
    const st = this.stage();
    const base = ['Add a question about the HOA', 'Change the presenter', 'Rewrite the email to be shorter'];
    return st === 'questions' ? ['Add a question about the HOA', 'Done with questions', 'Show me what is left'] : st === 'review' ? ['Rewrite the email to be shorter', 'Add a question about the HOA', 'Change the presenter'] : base;
  });
  onEnter(e: Event) { const k = e as KeyboardEvent; if (k.shiftKey) return; k.preventDefault(); this.send(this.draftMsg()); }
  autoGrow(t: HTMLTextAreaElement) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 132) + 'px'; }
  // drag to reorder draft questions (keyboard: arrow keys on the handle)
  dragFrom = signal(-1); dragOver = signal(-1);
  onDragStart(e: DragEvent, i: number) { this.dragFrom.set(i); e.dataTransfer?.setData('text/plain', String(i)); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; }
  onDragOver(e: DragEvent, i: number) { if (this.dragFrom() < 0) return; e.preventDefault(); this.dragOver.set(i); }
  onDrop(e: DragEvent, i: number) {
    e.preventDefault(); const from = this.dragFrom(); this.dragFrom.set(-1); this.dragOver.set(-1);
    if (from < 0 || from === i) return;
    const a = [...this.d().questions]; const [m] = a.splice(from, 1); a.splice(i, 0, m); this.patch({ questions: a });
  }
  kbMove(i: number, dir: number) {
    const j = i + dir; if (j < 0 || j >= this.d().questions.length) return;
    this.moveQ(i, dir);
    setTimeout(() => (document.querySelectorAll('.qlist .drag-handle')[j] as HTMLElement)?.focus(), 0);
  }
  chatOpen = signal(true);      // collapsed by default when editing an existing survey
  editing = signal(false);      // true when an existing survey was opened
  openChat() { this.chatOpen.set(true); setTimeout(() => this.scroll(), 0); }
  closeChat() { this.chatOpen.set(false); this.draftOpen.set(true); }
  emailApproved = signal(false);
  emailPreview = signal(false);
  questionsDone = signal(false);
  nameDraft = signal('');
  queue = signal<DraftQuestion[]>([]);     // suggested questions not yet reviewed
  card = signal<DraftQuestion | null>(null); // the question card on screen
  suggestTotal = signal(0);
  suggestedLoaded = signal(false);
  ownText = signal('');
  filterOpen = signal(false);
  filterField = signal('');
  filterVal = signal('');
  testIdx = signal(-1);
  playing = signal<string | null>(null);

  live = computed(() => !!this.ai.sample() && !this.liveFailed());
  stage = computed<Stage>(() => {
    const d = this.d();
    if (!d.type) return 'type';
    if (d.changeOrder === null) return 'changeOrder';
    if (!d.name.trim()) return 'name';
    if (!d.presenter) return 'presenter';
    if (!this.emailApproved()) return 'email';
    if (!this.questionsDone()) return 'questions';
    return 'review';
  });
  stages = computed(() => {
    const d = this.d();
    return [
      { key: 'type', label: 'Pre or post install', done: !!d.type },
      { key: 'changeOrder', label: 'Change order', done: d.changeOrder !== null },
      { key: 'name', label: 'Name', done: !!d.name.trim() },
      { key: 'presenter', label: 'Presenter and voice', done: !!d.presenter },
      { key: 'email', label: 'Email', done: this.emailApproved() },
      { key: 'questions', label: 'Questions, tags and filters', done: this.questionsDone() && d.questions.length > 0 },
    ];
  });
  missing = computed(() => {
    const d = this.d(); const m: string[] = [];
    if (!d.type) m.push('survey type'); if (d.changeOrder === null) m.push('change order');
    if (!d.name.trim()) m.push('name'); if (!d.presenter) m.push('presenter');
    if (!this.emailReady()) m.push('email'); if (!d.questions.length) m.push('questions');
    return m;
  });
  summary = computed(() => {
    const d = this.d(); const out: string[] = [];
    const pres = ORG.presenters.find(p => p.id === d.presenter)?.name;
    let first = d.type ? `${SURVEY_TYPE_LABEL[d.type]}${d.changeOrder ? ' change order' : ''} survey` : 'Survey';
    if (pres) first += `, presented by ${pres}`;
    if (d.type || pres) out.push(first + '.');
    if (d.email.sendWhen) out.push(`Email sends ${d.email.sendWhen.charAt(0).toLowerCase() + d.email.sendWhen.slice(1)}.`);
    if (d.questions.length) {
      const f = d.questions.filter(q => q.filters.length).length;
      out.push(`${d.questions.length} ${d.questions.length === 1 ? 'question' : 'questions'}${f ? `, ${f} shown only to matching customers` : ''}.`);
    }
    return out.join(' ');
  });
  nameIdeas = computed(() => {
    const d = this.d();
    if (d.changeOrder) return [d.type === 'post-install' ? 'Post-install change order' : 'Pre-install change order', 'Solar change order review'];
    return d.type === 'post-install' ? ['Install check-in', 'Solar post-install check-in'] : ['Solar pre-install welcome call', 'Roofing welcome call', 'Battery welcome call'];
  });
  placeholder = computed(() => ({
    type: 'Or type pre-install or post-install',
    changeOrder: 'Or type yes or no',
    name: 'Type a name for this survey',
    presenter: 'Or type a presenter name',
    email: 'Ask for changes, e.g. make it shorter or friendlier',
    questions: 'Add a question, or ask to change this one',
    review: 'Ask for any last changes',
  } as Record<Stage, string>)[this.stage()]);
  suggestIdx = computed(() => this.suggestTotal() - this.queue().length);
  typeWord = computed(() => this.d().type === 'post-install' ? 'post-install' : 'pre-install');
  emailReady = computed(() => { const e = this.d().email; return !!(e.subject.trim() && e.body.trim()); });

  constructor() {
    const id = this.s.editId();
    const existing = id ? this.s.surveys().find(x => x.id === id) : null;
    this.s.editId.set(null);
    if (existing) {
      this.d.set(clone(existing));
      this.emailApproved.set(true); this.questionsDone.set(true); this.suggestedLoaded.set(true);
      this.draftOpen.set(true);
      this.editing.set(true);
      this.chatOpen.set(false);
      this.say(`This is "${existing.name}", already set up. Edit any section in the survey draft, or tell me what to change, like adding a question or rewording the email.`);
    } else {
      this.say(this.promptFor('type'));
    }
  }

  // ---------- prompts ----------
  private promptFor(st: Stage): string {
    const d = this.d();
    switch (st) {
      case 'type': return "Let's set up a new welcome call survey. First, is this a pre-install or post-install survey?";
      case 'changeOrder': return `Is this a change order survey? That tells us whether it's a ${this.typeWord()} change order or the standard ${this.typeWord()} call.`;
      case 'name': return `What should we call it? Type a name below, like "${this.nameIdeas()[0] || 'Solar pre-install welcome call'}".`;
      case 'presenter': return 'Who should present it? Play a sample of each presenter, then choose one.';
      case 'email': return "Here's a draft of the email the homeowner gets when the survey goes out. Edit anything in the card, then approve it.";
      case 'questions': return 'Now the questions. How do you want to start? Use a template, import your own from a CSV, or create them from scratch.';
      case 'review': {
        const f = d.questions.filter(q => q.filters.length).length;
        return `That's everything: ${d.questions.length} questions, ${f} shown only to matching customers. Save the survey, or review the full draft first.`;
      }
    }
  }
  // ---------- agent presence: typing dots, typed-out reply, then the cards pop in ----------
  typingAt = signal(-1);   // index of the agent message being typed
  typedN = signal(0);      // characters revealed so far
  dots = signal(false);    // "…" indicator before the text starts
  cardsIn = signal(true);  // stage cards show once the agent finishes typing
  private chain: Promise<void> = Promise.resolve();
  private calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private wait(ms: number) { return new Promise<void>(r => setTimeout(r, ms)); }
  private say(text: string) {
    if (this.calm) { this.msgs.update(m => [...m, { who: 'agent', text }]); this.scroll(); return; }
    this.cardsIn.set(false);
    this.chain = this.chain.then(async () => {
      this.msgs.update(m => [...m, { who: 'agent', text }]);
      this.typingAt.set(this.msgs().length - 1); this.typedN.set(0); this.dots.set(true); this.scroll();
      await this.wait(this.msgs().length === 1 ? 900 : 550);
      this.dots.set(false);
      const step = Math.max(2, Math.ceil(text.length / 60));
      for (let n = 0; n < text.length; n += step) { this.typedN.set(n); await this.wait(16); }
      this.typedN.set(text.length); this.typingAt.set(-1);
      await this.wait(120);
      this.cardsIn.set(true); this.scroll();
      if (this.stage() === 'name') setTimeout(() => this.composerTa?.nativeElement.focus(), 0);
    });
  }
  private you(text: string, q?: DraftQuestion) { this.msgs.update(m => [...m, { who: 'you', text, q }]); }
  private advance() {
    const st = this.stage();
    if (st === 'name' && !this.nameDraft()) this.nameDraft.set(this.nameIdeas()[0]);
    if (st === 'email' && !this.d().email.subject) this.patchEmail(draftEmail(this.d().type, this.d().changeOrder));
    if (st === 'questions' && this.qMode() === 'suggest' && !this.suggestedLoaded()) { this.loadSuggestions(); return; }
    this.say(this.promptFor(st));
  }
  private scroll() { setTimeout(() => this.body?.nativeElement.scrollTo({ top: 1e6, behavior: 'smooth' }), 40); }

  // ---------- card choices ----------
  pickType(t: SurveyType) { this.you(SURVEY_TYPE_LABEL[t]); this.patch({ type: t }); this.advance(); }
  pickChangeOrder(v: boolean) { this.you(v ? 'Change order survey' : 'Standard survey'); this.patch({ changeOrder: v }); this.advance(); }
  pickName() { const n = this.nameDraft().trim(); if (!n) return; this.you(n); this.patch({ name: n.slice(0, 80) }); this.advance(); }
  pickPresenter(id: string) {
    const p = ORG.presenters.find(x => x.id === id)!;
    this.you(`${p.name} (${p.voice.toLowerCase()} voice)`); this.patch({ presenter: id }); this.advance();
  }
  approveEmail() { if (!this.emailReady()) return; this.emailPreview.set(false); this.emailApproved.set(true); this.you('Email approved'); this.advance(); }

  // ---------- question cards ----------
  private async loadSuggestions() {
    this.suggestedLoaded.set(true);
    let qs = suggestedQuestions(this.d().type, this.d().changeOrder);
    if (this.live()) {
      this.thinking.set(true); this.scroll();
      try {
        const got = await this.liveSuggestions();
        if (got.length >= 3) qs = withIntro(got);
      } catch (e: any) { if (e?.code === 'not_granted' || e?.code === 'unavailable') this.liveFailed.set(true); }
      this.thinking.set(false);
    }
    const have = new Set(this.d().questions.map(q => q.text.toLowerCase()));
    qs = qs.filter(q => !have.has(q.text.toLowerCase()));
    this.queue.set(qs); this.suggestTotal.set(qs.length);
    this.say(this.promptFor('questions'));
    this.nextCard();
  }
  private nextCard() {
    const [first, ...rest] = this.queue();
    this.card.set(first ? clone(first) : null);
    this.queue.set(rest);
    this.filterOpen.set(false);
    if (!first && this.stage() === 'questions') this.say('Those are all my suggestions. Add your own questions below, or tell me you\'re done.');
    this.scroll();
  }
  editCard(p: Partial<DraftQuestion>) { const c = this.card(); if (c) this.card.set({ ...c, ...p }); }
  addCardTag(k: string) { const c = this.card(); if (c && k && !c.tags.includes(k)) this.card.set({ ...c, tags: [...c.tags, k] }); }
  removeCardTag(k: string) { const c = this.card(); if (c) this.card.set({ ...c, tags: c.tags.filter(t => t !== k) }); }
  addCardFilter() {
    const c = this.card(); const f = this.filterField(), v = this.filterVal().trim(); if (!c || !f || !v) return;
    const ex = c.filters.find(x => x.field === f);
    const filters = ex ? c.filters.map(x => x.field === f ? { ...x, values: [...new Set([...x.values, v])] } : x) : [...c.filters, { field: f, values: [v] }];
    this.card.set({ ...c, filters }); this.filterOpen.set(false); this.filterVal.set('');
  }
  removeCardFilter(i: number) { const c = this.card(); if (c) this.card.set({ ...c, filters: c.filters.filter((_, j) => j !== i) }); }
  approveCard() {
    const c = this.card(); if (!c || !c.text.trim()) return;
    const q = { ...clone(c), text: c.text.trim() };
    this.patch({ questions: [...this.d().questions, q] });
    this.you(`Added question ${this.d().questions.length}`, q);
    if (this.qMode() === 'suggest') this.nextCard();
    else if (this.qMode() === 'own') { this.card.set(this.blankQ()); this.scroll(); }
    else { this.card.set(null); this.scroll(); }
  }
  skipCard() { this.you('Skipped'); this.nextCard(); }
  startOwn() {
    const c = this.card(); if (c && c.source === 'agent') this.queue.set([c, ...this.queue()]);
    this.card.set(null); this.scroll();
  }
  resumeSuggestions() { this.nextCard(); }
  /** From the draft: reopen Survey Builder on the question step, like a new survey. */
  addQuestionFlow() {
    this.openChat(); this.questionsDone.set(false); this.suggestedLoaded.set(true); this.qMode.set('suggest'); this.editIdx.set(-1);
    const have = new Set(this.d().questions.map(q => q.text.toLowerCase()));
    const qs = suggestedQuestions(this.d().type, this.d().changeOrder).filter(q => !have.has(q.text.toLowerCase()));
    this.queue.set(qs); this.suggestTotal.set(qs.length); this.card.set(null);
    this.say(qs.length ? "Let's add a question. Here's one this survey doesn't have yet. Check its tags and filters, then add it, skip it, or write your own." : "Let's add a question. Type it below and I'll suggest tags and filters.");
    if (qs.length) setTimeout(() => this.nextCard(), 0);
    else setTimeout(() => this.composerTa?.nativeElement.focus(), 0);
  }
  createOwn(text?: string) {
    const t = (text ?? this.ownText()).trim(); if (!t) return;
    this.ownText.set('');
    const c = this.card(); if (c && c.source === 'agent') this.queue.set([c, ...this.queue()]);
    this.card.set(this.guessQuestion(t));
    this.say('Here\'s your question with the tags and filters I\'d suggest. Adjust them, then add it.');
  }
  // ---------- how to start the questions: template, import or blank ----------
  qMode = signal<'template' | 'import' | 'own' | 'suggest' | null>(null);
  editIdx = signal(-1);          // index of the draft question open in the card, -1 when adding
  importDone = signal(false);
  importNote = signal('');
  importErr = signal('');
  dropOver = signal(false);
  sampleCsv = SAMPLE_CSV;
  pickQMode(m: 'template' | 'import' | 'own') {
    this.qMode.set(m); this.editIdx.set(-1); this.importErr.set('');
    if (m === 'template') {
      this.you('Use a template');
      const have = new Set(this.d().questions.map(q => q.text.toLowerCase()));
      const qs = suggestedQuestions(this.d().type, this.d().changeOrder).filter(q => !have.has(q.text.toLowerCase())).map(q => ({ ...clone(q), id: uid() }));
      this.patch({ questions: [...this.d().questions, ...qs] });
      this.card.set(null);
      this.say(`I added the ${qs.length} questions from our ${this.typeWord()} template. Edit any question to change its wording, tags or filters, remove what you don't need, or add your own.`);
    } else if (m === 'import') {
      this.you('Import from a CSV'); this.card.set(null); this.importDone.set(false);
      this.say("Upload a CSV with one question per row. Columns can be question, answer type, flag on, tags and filters. I'll read it and turn each row into a question you can edit.");
    } else {
      this.you('Create your own'); this.card.set(this.blankQ());
      this.say('Starting from a blank question. Write what the presenter should ask, pick the answer type, then add any tags and filters.');
    }
  }
  blankQ(): DraftQuestion { return { id: uid(), text: '', answer: 'yes-no', tags: [], filters: [], source: 'user' }; }
  newBlank() { this.editIdx.set(-1); this.filterOpen.set(false); this.card.set(this.blankQ()); this.scroll(); }
  editQ(i: number) { const q = this.d().questions[i]; if (!q) return; this.editIdx.set(i); this.filterOpen.set(false); this.card.set(clone(q)); this.scroll(); }
  cancelEdit() { this.editIdx.set(-1); this.card.set(null); this.filterOpen.set(false); this.scroll(); }
  saveEdit() {
    const i = this.editIdx(); const c = this.card(); if (i < 0 || !c || !c.text.trim()) return;
    this.patch({ questions: this.d().questions.map((q, j) => j === i ? { ...clone(c), text: c.text.trim() } : q) });
    this.you(`Updated question ${i + 1}`); this.cancelEdit();
  }
  backToModes() { this.qMode.set(null); this.importErr.set(''); this.say(this.promptFor('questions')); }

  onFileDrop(e: DragEvent) { e.preventDefault(); this.dropOver.set(false); const f = e.dataTransfer?.files?.[0]; if (f) this.readFile(f); }
  onFile(el: HTMLInputElement) { const f = el.files?.[0]; if (f) this.readFile(f); el.value = ''; }
  private async readFile(f: File) {
    if (!/\.csv$/i.test(f.name) && f.type !== 'text/csv') { this.importErr.set("That file isn't a CSV. Save your sheet as .csv and try again."); return; }
    if (f.size > 500_000) { this.importErr.set('That file is too big. Keep it under 500 KB (a few hundred questions).'); return; }
    this.importText(await f.text(), f.name);
  }
  async importText(text: string, filename: string) {
    this.importErr.set('');
    const rows = parseCsv(text).filter(r => r.some(c => c.trim()));
    if (!rows.length) { this.importErr.set('That file is empty.'); return; }
    this.you(`Uploaded ${filename}`);
    let qs: DraftQuestion[] = []; let note = '';
    if (this.live()) {
      this.thinking.set(true); this.scroll();
      try {
        const res = await this.ai.sample().json(`You turn a contractor's CSV of welcome call survey questions into structured questions for SubcontractorHub.
Each row is one question. Columns may be named anything; infer which column is the question text, answer type, the answer that flags the call, tags and filters.
Map tags and filters ONLY to the keys and values below; drop anything that does not match. If a row has no tags or filters, suggest sensible ones from the question text. Keep the admin's wording.
${this.orgContext()}
CSV:
${text.slice(0, 12000)}
Respond with JSON only: {"questions":[{"text":string,"answer":string,"flagOn":string,"tags":[string],"filters":[{"field":string,"values":[string]}]}],"note":string}  (note: one short sentence on anything you skipped or could not match, or "")`, { modelTier: 'default', cache: false });
        qs = (Array.isArray(res?.questions) ? res.questions : []).slice(0, 60).map((q: any) => this.cleanQ(q, 'user')).filter((q: DraftQuestion) => q.text);
        note = String(res?.note || '').slice(0, 240);
      } catch (e: any) { if (e?.code === 'not_granted' || e?.code === 'unavailable') this.liveFailed.set(true); }
      this.thinking.set(false);
    }
    if (!qs.length) { const r = this.digestRows(rows); qs = r.qs; note = r.note; }
    if (!qs.length) { this.importErr.set("I couldn't find any questions in that file. Put one question per row, with the question text in the first column or a column named \"question\"."); return; }
    this.patch({ questions: [...this.d().questions, ...qs] });
    this.importDone.set(true);
    this.importNote.set(`From ${filename}.${note ? ' ' + note : ''}`);
    this.say(`I read ${filename} and made ${qs.length} ${qs.length === 1 ? 'question' : 'questions'}, with tags and filters matched to your SubHub fields. Check each one and edit anything that looks off.`);
  }
  /** Offline reading of the CSV: find the columns, match tags and filters to the org's fields, fill gaps with guesses. */
  private digestRows(rows: string[][]): { qs: DraftQuestion[]; note: string } {
    const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
    const head = rows[0].map(norm);
    const col = (...names: string[]) => head.findIndex(h => names.some(n => h === n || h.startsWith(n)));
    let qi = col('question', 'text', 'prompt', 'ask'); const hasHead = qi >= 0;
    if (!hasHead) qi = 0;
    const ai = hasHead ? col('answertype', 'answer', 'type') : -1, fi = hasHead ? col('flagon', 'flag') : -1;
    const ti = hasHead ? col('tags', 'tag', 'confirms') : -1, li = hasHead ? col('filters', 'filter', 'whosees', 'showto') : -1;
    const tagOf = (x: string) => { const n = norm(x); return ORG.dealFields.find(f => norm(f.key) === n || norm(f.label) === n)?.key; };
    const filtOf = (x: string) => { const n = norm(x); return ORG.filterFields.find(f => norm(f.key) === n || norm(f.label) === n); };
    const ansOf = (x: string): AnswerType | null => { const n = norm(x); if (!n) return null; if (n.includes('confirm')) return 'confirm'; if (n.includes('yes')) return 'yes-no'; if (n.includes('choice') || n.includes('multiple')) return 'choice'; if (n.includes('rating') || n.includes('scale')) return 'rating'; if (n.includes('text') || n.includes('free')) return 'text'; return null; };
    let skipped = 0; const unmatched = new Set<string>();
    const qs: DraftQuestion[] = [];
    for (const r of rows.slice(hasHead ? 1 : 0)) {
      const text = (r[qi] || '').trim(); if (!text) { skipped++; continue; }
      const g = this.guessQuestion(text.slice(0, 240));
      const tagCell = ti >= 0 ? (r[ti] || '').trim() : '', filtCell = li >= 0 ? (r[li] || '').trim() : '';
      let tags = g.tags; let filters = g.filters;
      if (ti >= 0) { tags = []; for (const t of tagCell.split(/[;,]/).map(x => x.trim()).filter(Boolean)) { const k = tagOf(t); if (k) { if (!tags.includes(k)) tags.push(k); } else unmatched.add(t); } }
      if (li >= 0) {
        filters = [];
        for (const part of filtCell.split(';').map(x => x.trim()).filter(Boolean)) {
          const [fRaw, vRaw = ''] = part.split(/[=:]/); const ff = filtOf(fRaw || ''); if (!ff) { unmatched.add(part); continue; }
          const vals = vRaw.split('|').map(v => v.trim()).filter(Boolean).map(v => ff.freeText ? v : ff.values!.find(x => norm(x) === norm(v))).filter(Boolean) as string[];
          if (vals.length) filters.push({ field: ff.key, values: [...new Set(vals)] }); else unmatched.add(part);
        }
      }
      const answer = (ai >= 0 && ansOf(r[ai] || '')) || g.answer;
      const flagRaw = fi >= 0 ? (r[fi] || '').trim() : '';
      const flagOn = fi >= 0 ? (flagRaw && !/^(never|none|no flag)$/i.test(flagRaw) ? flagRaw.slice(0, 40) : undefined) : g.flagOn;
      qs.push({ id: uid(), text: text.slice(0, 240), answer, flagOn, tags, filters, source: 'user' });
    }
    const bits: string[] = [];
    if (skipped) bits.push(`Skipped ${skipped} ${skipped === 1 ? 'row' : 'rows'} with no question text.`);
    if (unmatched.size) bits.push(`Couldn't match ${[...unmatched].slice(0, 3).map(x => '"' + x + '"').join(', ')}${unmatched.size > 3 ? ' and more' : ''} to a SubHub field, so I left ${unmatched.size === 1 ? 'it' : 'them'} out.`);
    if (ti < 0 && li < 0) bits.push('The file had no tags or filters, so I suggested them from each question.');
    return { qs, note: bits.join(' ') };
  }
  private downloadsCap: Promise<any> = (async () => { try { return (window as any).claude?.use ? await (window as any).claude.use('downloads') : null; } catch { return null; } })();
  async downloadSample() {
    const name = 'welcome-call-questions-sample.csv'; const data = '\ufeff' + SAMPLE_CSV;
    const dl = await this.downloadsCap;
    if (dl) { try { await dl.save({ filename: name, data }); } catch (e: any) { if (e?.code !== 'declined') this.s.toast("Couldn't save the sample file here."); } return; }
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } catch { this.s.toast("Couldn't save the sample file here."); }
  }

  finishQuestions() {
    if (!this.d().questions.length) return;
    this.card.set(null); this.editIdx.set(-1); this.questionsDone.set(true);
    this.you('Done with questions'); this.say(this.promptFor('review'));
  }

  // Tag and filter guesses for a question the admin writes (offline; live mode refines through chat).
  private guessQuestion(text: string): DraftQuestion {
    const t = text.toLowerCase(); const tags: string[] = []; const filters: Filter[] = [];
    const tag = (...k: string[]) => k.forEach(x => !tags.includes(x) && tags.push(x));
    const filt = (field: string, ...values: string[]) => { if (!filters.some(f => f.field === field)) filters.push({ field, values }); };
    if (/\b(name|email|phone|contact)\b/.test(t)) tag('name', 'email', 'phone');
    if (/address|where we/.test(t)) tag('address');
    if (/system|panel|kw/.test(t)) tag('systemSize');
    if (/loan|apr|rate|term/.test(t)) { tag('financePartner', 'term', 'rate', 'payment'); filt('dealType', 'Loan'); }
    else if (/payment/.test(t)) tag('payment');
    if (/lease|ppa|escalator/.test(t)) { tag('escalator'); filt('dealType', 'Lease/PPA'); }
    if (/cash|total price/.test(t)) { tag('totalPrice'); filt('dealType', 'Cash'); }
    if (/\bhoa\b|homeowners association/.test(t)) { tag('hoaName'); filt('hoa', 'Yes'); }
    if (/battery|backup/.test(t)) filt('jobType', 'Battery', 'Solar + Battery');
    if (/roof/.test(t)) filt('jobType', 'Roofing');
    if (/hvac|furnace|heat pump|\bac\b/.test(t)) filt('jobType', 'HVAC');
    if (/california|\bca\b/.test(t)) filt('state', 'CA');
    for (const p of FILTER('financePartner')!.values!) if (t.includes(p.toLowerCase())) filt('financePartner', p);
    if (/cancel/.test(t)) tag('cancelBy');
    const answer: AnswerType = /rate|how would|scale/.test(t) ? 'rating' : /what|anything|tell us/.test(t) && !t.endsWith('?') ? 'text' : tags.length && /is this|correct|right/.test(t) ? 'confirm' : 'yes-no';
    return { id: uid(), text, answer, tags, filters, flagOn: answer === 'confirm' ? 'Something is wrong' : answer === 'yes-no' ? 'No' : undefined, source: 'user' };
  }

  // ---------- draft edits ----------
  patch(p: Partial<SurveyDraft>) { this.d.update(d => ({ ...d, ...p })); }
  patchEmail(p: Partial<SurveyDraft['email']>) { this.d.update(d => ({ ...d, email: { ...d.email, ...p } })); }
  // Email preview: {survey_link} renders as a button that opens the welcome call in a new window.
  LINK = '\u0000link';
  hasLink = computed(() => this.d().email.body.includes('{survey_link}'));
  bodyParts = computed(() => {
    const txt = this.d().email.body.replace(/Start here:\s*\{survey_link\}/gi, '{survey_link}');
    return txt.split('{survey_link}').flatMap((seg, i, arr) => i < arr.length - 1 ? [this.fill(seg), this.LINK] : [this.fill(seg)]);
  });
  openCall() {
    const url = location.href.split('#')[0] + '#homeowner';
    const w = window.open(url, '_blank', 'popup,width=480,height=920');
    if (!w) this.s.toast('Your browser blocked the new window. Allow pop-ups for this page and try again.');
  }
  insertMerge(m: string, area?: HTMLTextAreaElement) {
    if (!m) return;
    const body = this.d().email.body; const token = '{' + m + '}';
    if (area && typeof area.selectionStart === 'number') {
      const a = area.selectionStart, b = area.selectionEnd;
      this.patchEmail({ body: body.slice(0, a) + token + body.slice(b) });
    } else this.patchEmail({ body: (body.trimEnd() + ' ' + token).trim() });
  }
  fill(t: string) {
    const m: Record<string, string> = { first_name: 'Jenny', last_name: 'Griffith', rep_name: 'Marcus Ellison', contractor_name: ORG.name, job_type: 'solar', install_address: '2501 W Phelps Rd, Phoenix, AZ', survey_link: 'sunline.subhub.app/w/7Kq2', link_expires: 'in 7 days' };
    OTHER_MERGE.forEach(g => g.fields.forEach(f => m[f.key] = f.sample));
    return (t || '').replace(/\{(\w+)\}/g, (_, k) => m[k] ?? `{${k}}`);
  }
  updateQ(id: string, p: Partial<DraftQuestion>) { this.d.update(d => ({ ...d, questions: d.questions.map(q => q.id === id ? { ...q, ...p } : q) })); }
  removeQ(id: string) { this.d.update(d => ({ ...d, questions: d.questions.filter(q => q.id !== id) })); }
  removeQFilter(id: string, i: number) { const q = this.d().questions.find(x => x.id === id)!; this.updateQ(id, { filters: q.filters.filter((_, j) => j !== i) }); }
  moveQ(i: number, dir: number) { const a = [...this.d().questions]; const [m] = a.splice(i, 1); a.splice(i + dir, 0, m); this.patch({ questions: a }); }
  without(a: string[], k: string) { return a.filter(x => x !== k); }
  dealLabel(k: string) { return DEALF(k)?.label || k; }
  dealSample(k: string) { return DEALF(k)?.sample || ''; }
  filterLabel(k: string) { return FILTER(k)?.label || customField(k)?.label || k; }
  filterText(f: Filter) { return customField(f.field) ? `${this.filterLabel(f.field)} ${f.values.join(' or ')}` : `${this.filterLabel(f.field)}: ${f.values.join(' or ')}`; }
  /** A custom filter replaces any earlier rule on the same field. */
  addCustom(f: Filter, where: 'card' | 'qe') {
    if (where === 'card') {
      const c = this.card(); if (!c) return;
      this.card.set({ ...c, filters: [...c.filters.filter(x => x.field !== f.field), f] }); this.filterOpen.set(false); this.filterField.set('');
    } else {
      const e = this.qEdit(); if (!e) return;
      this.patchQEdit({ filters: [...e.filters.filter(x => x.field !== f.field), f] }); this.qeField.set('');
    }
  }
  filterOf(k: string) { return FILTER(k); }
  tagSummary(q: DraftQuestion) { return q.tags.length ? 'Confirms ' + q.tags.map(t => this.dealLabel(t).toLowerCase()).join(', ') : 'No deal details'; }
  filterSummary(q: DraftQuestion) { return q.filters.length ? 'Only ' + q.filters.map(f => this.filterText(f)).join('; ') : 'All customers'; }

  // ---------- test against a sample deal ----------
  private match(f: Filter, vals: Record<string, string>) {
    if (customField(f.field)) return true;   // sample deals don't carry custom fields
    const v = vals[f.field] || '';
    return FILTER(f.field)?.freeText ? f.values.some(x => v.startsWith(x)) : f.values.includes(v);
  }
  shows(q: DraftQuestion) { const i = this.testIdx(); if (i < 0) return true; return q.filters.every(f => this.match(f, this.deals[i].vals)); }
  whyHidden(q: DraftQuestion) {
    const vals = this.deals[this.testIdx()].vals; const f = q.filters.find(x => !this.match(x, vals))!;
    return `${this.filterLabel(f.field)} is ${vals[f.field] || 'empty'}`;
  }
  visibleCount = computed(() => this.d().questions.filter(q => this.shows(q)).length);

  // ---------- voice samples ----------
  async playSample(id: string) {
    const p = ORG.presenters.find(x => x.id === id); if (!p) return;
    if (!p.clip && !this.ai.tts()) { this.s.toast('Voice samples play in Chrome or the Claude desktop app.'); return; }
    this.playing.set(p.id);
    const vid = document.querySelector(`video[data-id="${p.id}"]`) as HTMLVideoElement | null;
    if (vid) { vid.currentTime = 0; vid.muted = false; vid.play().catch(() => {}); }
    else await this.ai.speak(`Hi, I'm ${p.name} from ${ORG.name}. Let's review your project details together. It only takes about five minutes.`, { voice: p.tts, language: 'en' });
    if (vid) await new Promise(r => vid.addEventListener('ended', r, { once: true }));
    if (this.playing() === p.id) this.playing.set(null);
  }

  // ---------- typed messages ----------
  async send(text: string) {
    text = (text || '').trim(); if (!text || this.thinking()) return;
    this.draftMsg.set(''); this.you(text); this.scroll();
    if (this.live()) {
      this.thinking.set(true);
      try { await this.liveTurn(text); this.thinking.set(false); this.scroll(); return; }
      catch (e: any) { if (e?.code === 'not_granted' || e?.code === 'unavailable') this.liveFailed.set(true); }
      this.thinking.set(false);
    }
    this.scriptedTurn(text);
  }

  private scriptedTurn(text: string) {
    const t = text.toLowerCase();
    switch (this.stage()) {
      case 'type': {
        const type: SurveyType | null = t.includes('post') ? 'post-install' : t.includes('pre') ? 'pre-install' : null;
        if (!type) return this.say('Pick one of the cards above: pre-install or post-install.');
        this.patch({ type }); return this.advance();
      }
      case 'changeOrder': {
        if (/^(y|yes|change)/.test(t)) { this.patch({ changeOrder: true }); return this.advance(); }
        if (/^(n|no|standard)/.test(t)) { this.patch({ changeOrder: false }); return this.advance(); }
        return this.say('Is it a change order survey? Pick a card above, or answer yes or no.');
      }
      case 'name': this.patch({ name: text.slice(0, 80) }); return this.advance();
      case 'presenter': {
        const p = ORG.presenters.find(x => t.includes(x.name.toLowerCase()));
        if (!p) return this.say('Choose Olivia, Daniel, James or Sarah. Play a sample on each card to hear them.');
        this.patch({ presenter: p.id }); return this.advance();
      }
      case 'email':
        if (/approve|looks good|good|done|ok/.test(t)) return this.approveEmail();
        if (/short/.test(t)) {
          this.patchEmail({ body: this.d().email.body.split('\n\n').filter(p => !/^Thanks for choosing/.test(p)).join('\n\n') });
          return this.say('I removed the intro paragraph to shorten it. Edit anything else in the card, then approve it.');
        }
        return this.say('Edit the subject, message or send timing right in the email card, then approve it.');
      case 'questions':
        if (!this.qMode()) {
          if (/template/.test(t)) return this.pickQMode('template');
          if (/import|csv|upload/.test(t)) return this.pickQMode('import');
          if (/own|scratch|blank|create/.test(t)) return this.pickQMode('own');
          return this.say('Pick one of the cards above: use a template, import a CSV, or create your own.');
        }
        if (/^(done|that's all|finish)/.test(t)) return this.finishQuestions();
        if (/^skip/.test(t) && this.card()) return this.skipCard();
        return this.createOwn(text.replace(/^add( a question)?[:,]?\s*/i, ''));
      default: return this.say('Everything is set. Save the survey, or keep editing in the survey draft.');
    }
  }

  // ---------- live Claude ----------
  private orgContext() {
    return `ORG: ${ORG.name}
FILTER FIELDS (decide which customers see a question; use only these keys and values): ${JSON.stringify(ORG.filterFields.map(f => ({ key: f.key, label: f.label, values: f.freeText ? 'free text, prefix match' : f.values })))}
TAG FIELDS (deal details shown on a question for the homeowner to confirm; use only these keys): ${JSON.stringify(ORG.dealFields.map(f => ({ key: f.key, label: f.label })))}
ANSWER TYPES: confirm (review the tagged details), yes-no, choice, text, rating.`;
  }
  private async liveSuggestions(): Promise<DraftQuestion[]> {
    const d = this.d();
    const prompt = `You design welcome call surveys for SubcontractorHub contractors. An AI presenter walks a homeowner through the questions on a video call.
Survey: ${d.type}${d.changeOrder ? ' change order' : ''} survey named "${d.name}".
Suggest 8 to 11 questions. Plain language, under 25 words, one idea each, complete sentences.
For each: "tags" = deal fields the homeowner sees and confirms on that question (empty if none); "filters" = which customers see it (empty = all customers), e.g. loan terms only for dealType Loan, escalator only for Lease/PPA, total price only for Cash, HOA approval only when hoa is Yes. "flagOn" = the answer that should flag the call for review, or omit.
${this.orgContext()}
Respond with JSON only: {"questions":[{"text":string,"answer":string,"flagOn":string,"tags":[string],"filters":[{"field":string,"values":[string]}]}]}`;
    const res = await this.ai.sample().json(prompt, { modelTier: 'quick', cache: false });
    return (Array.isArray(res?.questions) ? res.questions : []).slice(0, 12).map((q: any) => this.cleanQ(q, 'agent')).filter((q: DraftQuestion) => q.text);
  }
  private async liveTurn(text: string) {
    const d = this.d(); const st = this.stage();
    const history = this.msgs().slice(-12).map(m => `${m.who === 'you' ? 'ADMIN' : 'ASSISTANT'}: ${m.q ? m.text + ' — ' + m.q.text : m.text}`).join('\n');
    const prompt = `You are the survey setup assistant in SubcontractorHub's Welcome Call product. The admin builds a survey step by step; each step has a card in the chat they can click. The current step is "${st}". Steps in order: type (pre-install or post-install), changeOrder (true/false), name, presenter (one of: ${ORG.presenters.map(p => p.id + '=' + p.name).join(', ')}), email (subject, body, sendWhen), questions (one card at a time with tags and filters), review.
Handle the admin's message: answer it, and apply any change they ask for. Only change what they asked.
- To set survey fields, put them in "set" (type, changeOrder, name, presenter, email{subject,body,sendWhen}). sendWhen must be one of: ${SEND_WHEN.join('; ')}. Email body is plain text, 60-110 words, using merge fields from: ${ORG.mergeFields.join(', ')}.
- If they ask to change the question card on screen, return the full updated card in "card".
- If they dictate a new question, return it in "newQuestion" with sensible tags and filters.
- If they say they are done with questions, set "doneQuestions": true.
Reply: 1-2 short sentences, no markdown.
${this.orgContext()}
CURRENT DRAFT: ${JSON.stringify({ type: d.type, changeOrder: d.changeOrder, name: d.name, presenter: d.presenter, email: d.email, questions: d.questions.map(q => ({ text: q.text, tags: q.tags, filters: q.filters })) })}
QUESTION CARD ON SCREEN: ${JSON.stringify(this.card())}
CONVERSATION:
${history}
JSON only: {"reply":string,"set":object|null,"card":object|null,"newQuestion":object|null,"doneQuestions":boolean}`;
    const res = await this.ai.sample().json(prompt, { modelTier: 'quick', cache: false });
    const before = this.stage();
    const set = res?.set || {};
    if (set.type === 'pre-install' || set.type === 'post-install') this.patch({ type: set.type });
    if (typeof set.changeOrder === 'boolean') this.patch({ changeOrder: set.changeOrder });
    if (typeof set.name === 'string' && set.name.trim()) this.patch({ name: set.name.trim().slice(0, 80) });
    if (ORG.presenters.some(p => p.id === set.presenter)) this.patch({ presenter: set.presenter });
    if (set.email && typeof set.email === 'object') {
      const e = set.email; const cur = this.d().email;
      this.patchEmail({
        subject: typeof e.subject === 'string' ? e.subject.slice(0, 140) : cur.subject,
        body: typeof e.body === 'string' ? e.body.slice(0, 1500) : cur.body,
        sendWhen: SEND_WHEN.includes(e.sendWhen) ? e.sendWhen : cur.sendWhen,
      });
    }
    if (res?.card && this.card()) this.card.set({ ...this.cleanQ(res.card, this.card()!.source), id: this.card()!.id });
    if (res?.newQuestion) {
      const c = this.card(); if (c && c.source === 'agent') this.queue.set([c, ...this.queue()]);
      this.card.set(this.cleanQ(res.newQuestion, 'user'));
    }
    this.say(String(res?.reply || 'Done.').slice(0, 600));
    if (res?.doneQuestions === true && before === 'questions' && this.d().questions.length) { this.card.set(null); this.questionsDone.set(true); this.say(this.promptFor('review')); return; }
    if (this.stage() !== before) this.advance();
  }
  // Keep whatever the model returns inside the org's real fields and values.
  private cleanQ(q: any, source: 'agent' | 'user'): DraftQuestion {
    const tags = (Array.isArray(q?.tags) ? q.tags : []).map(String).filter((k: string) => !!DEALF(k));
    const filters: Filter[] = (Array.isArray(q?.filters) ? q.filters : []).map((f: any) => {
      const ff = FILTER(f?.field); if (!ff) return null;
      const vals = (Array.isArray(f.values) ? f.values : [f.values]).map(String).filter((v: string) => ff.freeText ? !!v : ff.values!.includes(v));
      return vals.length ? { field: ff.key, values: [...new Set(vals)] as string[] } : null;
    }).filter(Boolean) as Filter[];
    return {
      id: uid(), text: String(q?.text || '').slice(0, 240),
      answer: (Object.keys(ANSWER_LABEL) as AnswerType[]).includes(q?.answer) ? q.answer : 'yes-no',
      flagOn: q?.flagOn ? String(q.flagOn).slice(0, 40) : undefined,
      tags: [...new Set(tags)] as string[], filters, source,
    };
  }

  // ---------- start over / save ----------
  restart() {
    this.d.set(EMPTY_DRAFT()); this.emailApproved.set(false); this.questionsDone.set(false); this.suggestedLoaded.set(false);
    this.queue.set([]); this.card.set(null); this.nameDraft.set(''); this.testIdx.set(-1);
    this.qMode.set(null); this.editIdx.set(-1); this.importDone.set(false); this.importNote.set(''); this.importErr.set('');
    this.msgs.set([]); this.say(this.promptFor('type'));
  }
  confirmPublish = signal(false);
  save(status?: 'draft' | 'enabled') {
    if (this.missing().length) return;
    this.s.saveSurvey(this.d(), status);
    this.confirmPublish.set(false);
    const n = this.d().questions.length;
    this.s.toast(status === 'enabled' ? `Published "${this.d().name}". It's live for matching homeowners.` : status === 'draft' ? `Saved "${this.d().name}" as a draft with ${n} questions.` : `Saved "${this.d().name}" with ${n} questions.`);
    this.s.go('surveys');
  }
}
