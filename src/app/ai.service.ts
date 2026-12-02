import { Injectable, signal } from '@angular/core';

declare global { interface Window { claude?: { use: (n: string) => Promise<any> } } }

// Wraps the artifact runtime capabilities. Every feature degrades when a capability is absent.
@Injectable({ providedIn: 'root' })
export class AiService {
  sample = signal<any>(null);
  tts = signal<any>(null);
  dictation = signal<any>(null);
  ready = signal(false);

  constructor() { this.init(); }

  private async use(name: string) {
    try { return window.claude?.use ? await window.claude.use(name) : null; } catch { return null; }
  }

  private async init() {
    const [s, t, d] = await Promise.all([this.use('sample'), this.use('tts'), this.use('dictation')]);
    this.sample.set(s); this.tts.set(t); this.dictation.set(d); this.ready.set(true);
  }

  async speak(text: string, opts: { voice?: string; language?: string } = {}) {
    const t = this.tts();
    if (!t) return this.browserSpeak(text, opts.voice);
    try { await t.speak(text, { voice: opts.voice || 'airy', ...(opts.language ? { language: opts.language } : {}) }); return true; } catch { return false; }
  }
  stopSpeaking() { try { this.tts()?.stop(); } catch {} try { window.speechSynthesis?.cancel(); } catch {} }

  /** Outside claude.ai (for example on Vercel): fall back to the browser's own voices. */
  private browserSpeak(text: string, voice?: string): Promise<boolean> {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (!synth) return Promise.resolve(false);
    return new Promise(resolve => {
      const pick = () => {
        const en = synth.getVoices().filter(v => v.lang?.startsWith('en'));
        const order = ['airy', 'rounded', 'buttery', 'glassy'];
        return en.length ? en[Math.max(0, order.indexOf(voice || 'airy')) % en.length] : undefined;
      };
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = pick(); if (v) u.voice = v;
      u.rate = 1; u.onend = () => resolve(true); u.onerror = () => resolve(false);
      synth.speak(u);
    });
  }
}
