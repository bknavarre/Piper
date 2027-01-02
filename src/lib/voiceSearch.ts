/* Voice-to-text search helpers (Brandon, 2027-01-02).
   Uses the browser's Web Speech API where it exists (Chrome, Edge, Safari
   on recent macOS/iOS web). Native Capacitor WebViews generally do NOT
   expose SpeechRecognition, and no speech plugin is bundled — the mic
   button simply hides there instead of promising something broken.
   Adding native voice later needs a Capacitor speech plugin + store rebuild. */

export type RecognitionCtor = new () => any;

/** The SpeechRecognition constructor on this window, or null if unsupported. */
export function recognitionCtor(win: any = typeof window !== 'undefined' ? window : undefined): RecognitionCtor | null {
  if (!win) return null;
  const ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor : null;
}

export const voiceSupported = (win?: any) => recognitionCtor(win) !== null;

/** Recognition locale follows the app language. */
export const voiceLocale = (lang?: string) => (lang === 'es' ? 'es-ES' : 'en-US');

/** Join what was already typed with the spoken words, one space between. */
export function mergeTranscript(base: string, spoken: string): string {
  const b = String(base || '').trim();
  const s = String(spoken || '').replace(/\s+/g, ' ').trim();
  if (!s) return b;
  return b ? `${b} ${s}` : s;
}

/** Plain-words message for a recognition error; '' means say nothing. */
export function voiceErrorMessage(error: string): string {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone is blocked. Allow mic access in your browser, or just type.';
    case 'no-speech':
      return "Didn't hear anything — try again, or just type.";
    case 'audio-capture':
      return 'No microphone found. You can still type your search.';
    case 'network':
      return 'Voice search needs a connection. You can still type.';
    case 'aborted':
      return '';
    default:
      return 'Voice search stopped. You can still type your search.';
  }
}
