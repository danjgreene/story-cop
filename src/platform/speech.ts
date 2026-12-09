// Dictation (speech to text). The mic button only appears when it's available.
import { use } from './claude';
import { render } from '../ui/refresh';

export const speech: { dict: any; state: string; target: HTMLInputElement | HTMLTextAreaElement | null; base: string } = { dict: null, state: 'idle', target: null, base: '' };

// The browser's own speech recognition, used when Claude's dictation isn't
// offered in this window (Dec 8, 2026). Same shape as Claude's dictation.
export function browserDictation(): any {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition; if (!SR) return null;
  const cb = { partial: null, final: null, state: null }; let rec = null;
  return {
    browser: true,
    onPartial: (f) => { cb.partial = f; }, onFinal: (f) => { cb.final = f; }, onState: (f) => { cb.state = f; },
    start() {
      return new Promise<void>((res, rej) => {
        try {
          rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = navigator.language || 'en-US';
          rec.onstart = () => { cb.state && cb.state({ state: 'listening' }); res(); };
          rec.onresult = (e) => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) cb.final && cb.final({ text: t }); else interim += (interim ? ' ' : '') + t; } if (interim) cb.partial && cb.partial({ text: interim }); };
          rec.onerror = (e) => { const code = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'not_granted' : e.error; cb.state && cb.state({ state: 'idle', reason: code }); rej({ code }); };
          rec.onend = () => { cb.state && cb.state({ state: 'idle', reason: 'stopped' }); };
          rec.start();
        } catch (err) { rej({ code: 'unavailable' }); }
      });
    },
    stop() { try { rec && rec.stop(); } catch (e) { /* already stopped */ } return Promise.resolve(); },
  };
}

export function initSpeech() {
  use('dictation').catch(() => null).then((d) => {
    d = d || browserDictation();
    speech.dict = d; if (!d) { render(); return; }
    const put = (t) => { if (!speech.target) return; speech.target.value = t; speech.target.dispatchEvent(new Event('input')); };
    d.onPartial(({ text }) => put(speech.base + (speech.base && text ? ' ' : '') + text));
    d.onFinal(({ text }) => { speech.base = speech.base + (speech.base && text ? ' ' : '') + text; put(speech.base); });
    d.onState(({ state }) => { speech.state = state; document.querySelectorAll('.mic').forEach((b) => { b.classList.toggle('on', state === 'listening'); b.setAttribute('aria-label', state === 'listening' ? 'Stop dictation' : 'Dictate'); }); });
    render();
  });
}
