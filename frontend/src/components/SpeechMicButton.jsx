import { useRef, useState } from 'react';
import { TRANSLATIONS } from '../i18n.js';

export default function SpeechMicButton({ onTranscript, onError, disabled = false, lang = 'mk' }) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const t = TRANSLATIONS[lang] || TRANSLATIONS.mk;

  const handleToggle = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      onError?.(t.micUnsupported);
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'mk-MK';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      onError?.('');
    };

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      onTranscript(transcript.trim());
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed') {
        onError?.(t.micDenied);
      } else if (event.error !== 'aborted') {
        onError?.(t.micFailed);
      }
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={disabled}
      title={listening ? t.micTitleStop : t.micTitleIdle}
      aria-label={listening ? t.micTitleStop : t.micLabel}
      className={`sredi-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 transition shrink-0 disabled:opacity-50 ${
        listening
          ? 'bg-[#8B5E3C] text-[#F6F1E7] animate-pulse border border-[#B69A70]'
          : 'sredi-btn-secondary'
      }`}
    >
      <svg
        className="h-4 w-4"
        style={{ color: listening ? '#F6F1E7' : 'var(--accent)' }}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </svg>
      <span className="hidden sm:inline">{listening ? t.micListen : t.micLabel}</span>
    </button>
  );
}
