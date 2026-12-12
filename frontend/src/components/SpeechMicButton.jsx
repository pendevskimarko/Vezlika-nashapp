import { useRef, useState } from 'react';
import { transcribeAudio } from '../api.js';
import { getLangMeta, getTranslations } from '../i18n.js';

export default function SpeechMicButton({ onTranscript, onError, disabled = false, lang = 'mk' }) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  const t = getTranslations(lang);
  const { speechLocale } = getLangMeta(lang);

  const startWhisperRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError?.(t.micUnsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setTranscribing(true);
        try {
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              resolve(result.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const data = await transcribeAudio(base64, blob.type);
          if (data.text) {
            onTranscript(data.text);
          } else {
            onError?.(t.micNoSpeech);
          }
        } catch (err) {
          onError?.(err.message);
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setListening(true);
      onError?.('');
    } catch {
      onError?.(t.micDenied);
    }
  };

  const handleToggle = () => {
    if (listening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setListening(false);
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      startWhisperRecording();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = speechLocale;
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
        startWhisperRecording();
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
      disabled={disabled || transcribing}
      title={listening ? t.micStop : t.micSpeak}
      aria-label={listening ? t.micStop : t.micSpeak}
      className={`sredi-chip inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 transition shrink-0 disabled:opacity-50 ${
        listening
          ? 'bg-rose-700 text-[#F6F1E7] animate-pulse shadow-sm'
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
      <span className="hidden sm:inline">
        {transcribing ? 'Whisper...' : listening ? t.micListening : t.micLabel}
      </span>
    </button>
  );
}
