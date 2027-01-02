import React, { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';
import { mergeTranscript, recognitionCtor, voiceErrorMessage, voiceLocale } from '../lib/voiceSearch';

/* Mic button for search bars. Hidden where the browser has no speech
   recognition (incl. native WebViews today). While listening, the words
   fill the search box live and stay editable. */
export default function VoiceSearchButton({ value, onChange, lang }: {
  value: string;
  onChange: (v: string) => void;
  lang?: string;
}) {
  const [supported] = useState(() => recognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recRef = useRef<any>(null);
  const baseRef = useRef('');

  useEffect(() => () => { try { recRef.current?.abort() } catch { /* already stopped */ } }, []);
  if (!supported) return null;

  function stop() {
    try { recRef.current?.stop() } catch { /* already stopped */ }
  }

  function start() {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    setError('');
    baseRef.current = value;
    const rec = new Ctor();
    recRef.current = rec;
    rec.lang = voiceLocale(lang);
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e: any) => {
      let spoken = '';
      for (let i = 0; i < e.results.length; i++) spoken += e.results[i][0]?.transcript || '';
      onChange(mergeTranscript(baseRef.current, spoken));
    };
    rec.onerror = (e: any) => {
      setListening(false);
      const msg = voiceErrorMessage(String(e?.error || ''));
      if (msg) setError(msg);
    };
    rec.onend = () => setListening(false);
    try {
      rec.start();
      setListening(true);
    } catch {
      setError('Voice search stopped. You can still type your search.');
    }
  }

  return (
    <span className="voice-wrap">
      <button
        type="button"
        className={'voice-btn' + (listening ? ' listening' : '')}
        aria-pressed={listening}
        aria-label={listening ? 'Listening… tap to stop' : 'Search by voice'}
        title={listening ? 'Listening… tap to stop' : 'Search by voice'}
        onClick={() => (listening ? stop() : start())}
      >
        <Mic className="ui-icon" />
      </button>
      {listening && <span className="voice-live" role="status">Listening…</span>}
      {error && !listening && <span className="voice-error" role="status">{error}</span>}
    </span>
  );
}
