import { useCallback, useEffect, useRef, useState } from 'react';
import { safeStopMediaStream } from '../utils/cameraUtils';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: {
    results: {
      length: number;
      [index: number]: { isFinal: boolean; [sub: number]: { transcript: string } };
    };
  }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface UseVoiceInputOptions {
  isOnline: boolean;
  continuous?: boolean;
  onInterimText: (text: string) => void;
  onFinalTranscript: (text: string) => void;
  onRecordedAudio: (audioBase64: string, mimeType: string) => Promise<void>;
  onError: (message: string) => void;
}

export function useVoiceInput({
  isOnline,
  continuous = false,
  onInterimText,
  onFinalTranscript,
  onRecordedAudio,
  onError,
}: UseVoiceInputOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const latestTextRef = useRef('');
  const committedSessionRef = useRef('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      try {
        if (
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state !== 'inactive'
        ) {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore
      }
      safeStopMediaStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  const stopAudioRecording = useCallback(() => {
    try {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
    } catch {
      safeStopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    setIsRecordingAudio(false);
  }, []);

  const startAudioRecording = useCallback(async () => {
    if (!isOnline) {
      onError(
        'Enregistrement audio IA indisponible hors ligne. Utilisez la dictée directe ou la saisie écrite.'
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError('Microphone non accessible sur ce navigateur. Saisissez votre texte par écrit.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const supportedMime =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        safeStopMediaStream(stream);
        streamRef.current = null;
        setIsRecordingAudio(false);

        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size < 200) {
          onError('Audio trop court. Parlez clairement puis arrêtez l’enregistrement.');
          return;
        }

        setIsProcessingAudio(true);
        try {
          const reader = new FileReader();
          const base64: string = await new Promise((resolve, reject) => {
            reader.onerror = () => reject(new Error('Lecture audio impossible.'));
            reader.onload = () => {
              const res = String(reader.result || '');
              const idx = res.indexOf(',');
              resolve(idx >= 0 ? res.slice(idx + 1) : res);
            };
            reader.readAsDataURL(blob);
          });
          await onRecordedAudio(base64, mime.split(';')[0] || 'audio/webm');
        } catch (err) {
          onError(
            err instanceof Error
              ? err.message
              : 'Impossible d’analyser cet enregistrement vocal.'
          );
        } finally {
          setIsProcessingAudio(false);
        }
      };

      mediaRecorderRef.current = recorder;
      setIsRecordingAudio(true);
      recorder.start();
    } catch {
      safeStopMediaStream(streamRef.current);
      streamRef.current = null;
      setIsRecordingAudio(false);
      onError(
        'Permission microphone refusée ou indisponible. Vérifiez les réglages du navigateur.'
      );
    }
  }, [isOnline, onError, onRecordedAudio]);

  const toggleSpeechDictation = useCallback(() => {
    if (isRecordingAudio) {
      stopAudioRecording();
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      if (isOnline && typeof navigator.mediaDevices?.getUserMedia === 'function') {
        startAudioRecording();
      } else {
        onError(
          'Dictée vocale directe non supportée ici. Tapez le texte ou utilisez le bouton Audio micro en ligne.'
        );
      }
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'fr-FR';
    rec.continuous = continuous;
    rec.interimResults = true;
    committedSessionRef.current = '';
    latestTextRef.current = '';

    rec.onresult = (ev) => {
      let interim = '';
      let committed = '';
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        const t = res[0]?.transcript || '';
        if (res.isFinal) committed += t + ' ';
        else interim += t;
      }
      committedSessionRef.current = committed;
      const combined = (committed + interim).trim();
      latestTextRef.current = combined;
      onInterimText(combined);
    };

    rec.onerror = (ev) => {
      setIsListening(false);
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        onError(
          'Accès micro refusé pour la dictée directe. Vous pouvez utiliser « Audio micro » ou taper le texte.'
        );
      } else if (ev.error === 'network') {
        if (isOnline) {
          startAudioRecording();
        } else {
          onError('Service vocal navigateur indisponible hors ligne. Saisissez par écrit.');
        }
      }
    };

    rec.onend = () => {
      setIsListening(false);
      const finalCombined = latestTextRef.current.trim();
      if (finalCombined) {
        onInterimText(finalCombined);
        onFinalTranscript(finalCombined);
      }
    };

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
      if (isOnline) startAudioRecording();
    }
  }, [
    continuous,
    isListening,
    isOnline,
    isRecordingAudio,
    onError,
    onFinalTranscript,
    onInterimText,
    startAudioRecording,
    stopAudioRecording,
  ]);

  const toggleAudioRecording = useCallback(() => {
    if (isRecordingAudio) {
      stopAudioRecording();
    } else {
      startAudioRecording();
    }
  }, [isRecordingAudio, startAudioRecording, stopAudioRecording]);

  return {
    isListening,
    isRecordingAudio,
    isProcessingAudio,
    toggleSpeechDictation,
    toggleAudioRecording,
  };
}
