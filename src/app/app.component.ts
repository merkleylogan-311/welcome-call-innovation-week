import { Component, computed, inject, signal } from '@angular/core';
import { Store } from './store';
import { IconComponent } from './icon.component';
import { DashboardComponent } from './dashboard.component';
import { CallsComponent } from './calls.component';
import { CallDetailComponent } from './call-detail.component';
import { SurveysComponent, BuilderComponent } from './surveys.component';
import { SherpaComponent } from './sherpa.component';
import { SetupComponent } from './setup.component';
import { HomeownerComponent } from './homeowner.component';
import { LOGO_ON_LIGHT, LOGO_ON_DARK } from './logo';

@Component({
  selector: 'wc-root',
  standalone: true,
  imports: [IconComponent, DashboardComponent, CallsComponent, CallDetailComponent, SurveysComponent, BuilderComponent, SherpaComponent, SetupComponent, HomeownerComponent],
  template: `
  <div class="proto-bar" role="note">
    <span><strong>Prototype</strong> · Next Gen Welcome Call · sample data{{ s.view() === 'homeowner' ? ' · homeowner view' : '' }}</span>
  </div>

  @if (s.view() === 'homeowner') {
    <main class="ho-page"><wc-homeowner [bare]="true" /></main>
  } @else {
  <div class="shell" [class.collapsed]="s.navCollapsed()">
    <aside class="side" aria-label="Main">
      <div class="brand">
        <div class="brand-text"><img class="logo l" [src]="logoL" alt="SubcontractorHub"/><img class="logo d" [src]="logoD" alt="SubcontractorHub"/><span class="prod">Welcome Call</span></div>
        <button class="icon-btn collapse-btn" (click)="s.navCollapsed.set(!s.navCollapsed())" [attr.aria-expanded]="!s.navCollapsed()" [attr.aria-label]="s.navCollapsed() ? 'Expand sidebar' : 'Collapse sidebar'" [title]="s.navCollapsed() ? 'Expand sidebar' : 'Collapse sidebar'">
          <sh-icon [name]="s.navCollapsed() ? 'menu-hamburger' : 'menu-collapse'" [size]="20"/></button>
      </div>
      <nav>
        <button [class.on]="s.view() === 'dashboard'" (click)="s.go('dashboard')" title="Dashboard"><sh-icon name="bar-chart" [size]="20"/><span class="lbl">Dashboard</span></button>
        <button [class.on]="s.view() === 'calls' || s.view() === 'call'" (click)="s.statuses.set([]); s.customer.set(null); s.go('calls')" title="Welcome calls"><sh-icon name="call" [size]="20"/><span class="lbl">Welcome calls</span>
          @if (s.counts()['needs-review']) { <span class="nav-dot" role="img" aria-label="Calls need review"></span> }</button>
        <button [class.on]="s.view() === 'surveys' || s.view() === 'builder' || s.view() === 'setup'" (click)="s.go('surveys')" title="Surveys"><sh-icon name="documents" [size]="20"/><span class="lbl">Surveys</span></button>
      </nav>
      <div class="side-foot">
        <button (click)="help.set(!help())" [attr.aria-expanded]="help()" title="Help and training"><sh-icon name="question" [size]="20"/><span class="lbl">Help and training</span></button>
        @if (help()) {
          <div class="help-pop">
            <p><strong>Getting started</strong></p>
            <ul><li class="done">Create a survey</li><li class="done">Add steps and flags</li><li class="done">Turn it on</li><li class="done">Send your first call</li></ul>
            <button class="link" (click)="s.toast('Opening the 4-minute walkthrough video.')">Watch the walkthrough</button>
          </div>
        }
      </div>
    </aside>
    <div class="main">
      <header class="top">
        <div class="org">Seamless Home <span class="muted small">Admin</span></div>
        <div class="top-actions">
          <div class="notif-wrap" (click)="$event.stopPropagation()">
            <button class="icon-btn bell" (click)="notifOpen.set(!notifOpen())" aria-haspopup="dialog" [attr.aria-expanded]="notifOpen()"
              [attr.aria-label]="unread().length ? 'Notifications, ' + unread().length + ' unread' : 'Notifications'">
              <sh-icon name="notification-bell" [size]="20"/>
              @if (unread().length) { <span class="bell-dot">{{ unread().length }}</span> }</button>
            @if (notifOpen()) {
              <section class="notif" role="dialog" aria-label="Notifications">
                <header><strong>Calls to review</strong>
                  @if (unread().length) { <button class="link small" (click)="markAll()">Mark all as read</button> }</header>
                <p class="muted small sub">Calls that were flagged during the welcome call. Review them before install.</p>
                <ul>
                  @for (c of alerts(); track c.id) {
                    <li [class.unread]="!read().includes(c.id)">
                      <button (click)="openAlert(c.id)">
                        <span class="flag-ic"><sh-icon name="flag" [size]="16"/></span>
                        <span class="txt"><span class="who"><strong>{{ c.name }}</strong> <span class="muted">· {{ c.city }}, {{ c.state }}</span></span>
                          <span class="why">{{ c.flags[0]?.text || 'Flagged for review' }}{{ c.flags.length > 1 ? ' (+' + (c.flags.length - 1) + ' more)' : '' }}</span>
                          <span class="muted small">{{ c.flags[0]?.step }} · {{ ago(c.sentDaysAgo) }}</span></span>
                        @if (!read().includes(c.id)) { <span class="unread-dot" aria-label="Unread"></span> }
                      </button></li>
                  } @empty { <li class="empty muted">No flagged calls. You're all caught up.</li> }
                </ul>
                <footer><button class="link" (click)="viewAll()">View all calls that need review</button></footer>
              </section>
            }
          </div>
          <div class="me"><span class="av">JD</span>
            <button class="link small" (click)="s.toast('Signed out (prototype).')">Sign out</button></div>
        </div>
      </header>
      <main class="content">
        @switch (s.view()) {
          @case ('dashboard') { <wc-dashboard /> }
          @case ('calls') { <wc-calls /> }
          @case ('call') { <wc-call-detail /> }
          @case ('surveys') { <wc-surveys /> }
          @case ('builder') { <wc-builder /> }
          @case ('setup') { <wc-setup /> }
        }
      </main>
    </div>
    <wc-sherpa />
  </div>
  }
  @if (s.toastMsg()) { <div class="toast" role="status"><sh-icon name="check-circle" [size]="16"/>{{ s.toastMsg() }}</div> }
  `,
  styleUrls: ['./app.component.css'],
  host: { '(document:click)': 'notifOpen.set(false)', '(document:keydown.escape)': 'notifOpen.set(false)' },
})
export class AppComponent {
  s = inject(Store);
  help = signal(false);
  // ----- notifications: flagged calls that need review -----
  notifOpen = signal(false);
  read = signal<number[]>(this.loadRead());
  alerts = computed(() => this.s.calls().filter(c => c.status === 'needs-review' && c.sentDaysAgo <= 90).sort((a, b) => a.sentDaysAgo - b.sentDaysAgo));
  unread = computed(() => this.alerts().filter(c => !this.read().includes(c.id)));
  private loadRead(): number[] { try { return JSON.parse(localStorage.getItem('wc-alerts-read') || '[]'); } catch { return []; } }
  private saveRead() { try { localStorage.setItem('wc-alerts-read', JSON.stringify(this.read())); } catch {} }
  markAll() { this.read.set(this.alerts().map(c => c.id)); this.saveRead(); }
  openAlert(id: number) { if (!this.read().includes(id)) { this.read.update(r => [...r, id]); this.saveRead(); } this.notifOpen.set(false); this.s.go('call', id); }
  viewAll() { this.notifOpen.set(false); this.s.statuses.set(['needs-review']); this.s.go('calls'); }
  ago(d: number) { return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : d + ' days ago'; }
  logoL = LOGO_ON_LIGHT; logoD = LOGO_ON_DARK;
}
