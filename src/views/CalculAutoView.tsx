import {
  Calculator,
  CheckCircle2,
  Delete,
  Mic,
  MicOff,
  Radio,
  Trash2,
} from 'lucide-react';
import React, { useCallback, useMemo, useState } from 'react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useVoiceInput } from '../hooks/useVoiceInput';
import type { CompanySettings } from '../types';
import { formatMoney } from '../utils/invoiceUtils';
import {
  evaluateSpokenMath,
  formatReadableMath,
  parseAudioMathWithAI,
} from '../utils/mathVoiceParser';

interface MathHistoryEntry {
  id: string;
  expression: string;
  result: number;
  createdAt: string;
}

interface CalculAutoViewProps {
  settings: CompanySettings;
}

export const CalculAutoView: React.FC<CalculAutoViewProps> = ({ settings }) => {
  const isOnline = useOnlineStatus();
  const [expression, setExpression] = useState('');
  const [history, setHistory] = useState<MathHistoryEntry[]>([]);
  const [lastResult, setLastResult] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const livePreview = useMemo(() => {
    if (!expression.trim()) return null;
    return evaluateSpokenMath(expression);
  }, [expression]);

  const cumulativeTotal = useMemo(
    () => history.reduce((sum, item) => sum + item.result, 0),
    [history]
  );

  const handleEvaluateAndSave = useCallback((raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setStatusMsg(null);

    const evalRes = evaluateSpokenMath(trimmed);
    if (!evalRes.ok || evalRes.result === undefined) {
      setStatusMsg({
        type: 'error',
        text:
          evalRes.error ||
          'Format mathématique non reconnu. Exemple : "1500 + 3 × 500 - 200 : 2".',
      });
      return;
    }

    const entry: MathHistoryEntry = {
      id: `math-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      expression: evalRes.formattedExpression,
      result: evalRes.result,
      createdAt: new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setHistory((prev) => [entry, ...prev]);
    setLastResult(evalRes.result);
    setExpression('');
    setStatusMsg({
      type: 'success',
      text: `${evalRes.formattedExpression} = ${evalRes.result.toLocaleString('fr-FR')}`,
    });
  }, []);

  const {
    isListening,
    isRecordingAudio,
    isProcessingAudio,
    toggleSpeechDictation,
    toggleAudioRecording,
  } = useVoiceInput({
    isOnline,
    onInterimText: (text) => setExpression(text),
    onFinalTranscript: (text) => handleEvaluateAndSave(text),
    onRecordedAudio: async (audioBase64, mimeType) => {
      const res = await parseAudioMathWithAI(audioBase64, mimeType);
      const exprToEval = res.expression || res.transcript;
      if (exprToEval) {
        setExpression(formatReadableMath(exprToEval));
        handleEvaluateAndSave(exprToEval);
      }
    },
    onError: (msg) => setStatusMsg({ type: 'error', text: msg }),
  });

  const appendToken = (token: string) => {
    setStatusMsg(null);
    setExpression((prev) => {
      if (!prev && lastResult !== null && /^[+\-×:*\/]$/.test(token.trim())) {
        return `${lastResult}${token}`;
      }
      return prev + token;
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Voice & Written Arithmetic Calculator (+ - × :) */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Calcul Auto Rapide (Chiffres & Signes + - × :)
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Dictez ou tapez vos calculs avec les chiffres et les signes{' '}
            <strong className="text-slate-800">+</strong> (plus),{' '}
            <strong className="text-slate-800">-</strong> (moins),{' '}
            <strong className="text-slate-800">×</strong> (fois) et{' '}
            <strong className="text-slate-800">:</strong> (divisé par) pour obtenir le résultat immédiatement.
          </p>
        </div>

        {/* Live Screen Preview */}
        <div className="rounded-xl bg-slate-900 p-4 sm:p-5 text-white space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Opération en cours</span>
            <span>Signes supportés : + · - · × · :</span>
          </div>
          <p className="min-h-[1.75rem] font-mono text-base sm:text-lg text-slate-200 break-all">
            {expression ? formatReadableMath(expression) : '0'}
          </p>
          <p className="font-mono text-3xl sm:text-4xl font-extrabold tabular-nums text-emerald-400 text-right">
            {livePreview?.ok && livePreview.result !== undefined
              ? `= ${livePreview.result.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}`
              : lastResult !== null && !expression
                ? formatMoney(lastResult, settings.currency)
                : '0'}
          </p>
        </div>

        {/* Voice & Written Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleEvaluateAndSave(expression);
          }}
          className="space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={toggleSpeechDictation}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold text-white transition-colors shrink-0 cursor-pointer ${
                isListening
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-emerald-700 hover:bg-emerald-800'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="h-5 w-5" />
                  <span>Arrêter</span>
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" />
                  <span>Dicter (+ - × :)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleAudioRecording}
              disabled={isProcessingAudio}
              title="Enregistrer un calcul audio haute précision"
              className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 py-3.5 text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                isRecordingAudio
                  ? 'border-red-300 bg-red-600 text-white hover:bg-red-700'
                  : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Radio className="h-4 w-4 shrink-0" />
              <span>
                {isProcessingAudio
                  ? 'Analyse...'
                  : isRecordingAudio
                    ? 'Calculer audio'
                    : 'Audio micro'}
              </span>
            </button>

            <input
              type="text"
              value={expression}
              onChange={(e) => setExpression(e.target.value)}
              placeholder='Ex : "2500 + 3 x 500 - 400 : 2"'
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm sm:text-base font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </form>

        {statusMsg && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
              statusMsg.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Full Arithmetic Tactile Keypad (+, -, ×, :) */}
        <div className="grid grid-cols-4 gap-2.5">
          {[
            { label: '7', val: '7', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '8', val: '8', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '9', val: '9', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: ':', val: ' : ', style: 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800' },
            { label: '4', val: '4', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '5', val: '5', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '6', val: '6', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '×', val: ' × ', style: 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800' },
            { label: '1', val: '1', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '2', val: '2', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '3', val: '3', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '-', val: ' - ', style: 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800' },
            { label: '0', val: '0', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '00', val: '00', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '.', val: '.', style: 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100' },
            { label: '+', val: ' + ', style: 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800' },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              onClick={() => appendToken(btn.val)}
              className={`h-14 rounded-xl border font-mono text-xl font-bold transition-colors cursor-pointer ${btn.style}`}
            >
              {btn.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setExpression((prev) => prev.slice(0, -1))}
            className="h-14 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            aria-label="Effacer un caractère"
          >
            <Delete className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setExpression('');
              setLastResult(null);
              setStatusMsg(null);
            }}
            className="h-14 rounded-xl border border-red-200 bg-red-50 text-sm font-bold text-red-700 hover:bg-red-100 cursor-pointer"
          >
            C
          </button>

          <button
            type="button"
            onClick={() => handleEvaluateAndSave(expression)}
            disabled={!expression.trim()}
            className="col-span-2 h-14 rounded-xl bg-emerald-700 font-mono text-2xl font-extrabold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
          >
            =
          </button>
        </div>
      </div>

      {/* Right: Calculation History */}
      <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-emerald-700" />
            <h3 className="text-base font-bold text-slate-900">
              Historique des calculs
            </h3>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                setLastResult(null);
              }}
              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
            >
              Effacer tout
            </button>
          )}
        </div>

        <div className="rounded-xl bg-slate-900 p-5 text-white">
          <p className="text-xs font-medium text-slate-300">
            {history.length > 0 ? 'Dernier résultat calculé' : 'Prêt pour vos calculs'}
          </p>
          <p className="mt-1 font-mono text-3xl sm:text-4xl font-extrabold tabular-nums text-emerald-400">
            {lastResult !== null
              ? formatMoney(lastResult, settings.currency)
              : formatMoney(0, settings.currency)}
          </p>
          {history.length > 1 && (
            <p className="mt-2 text-xs text-slate-300 font-mono tabular-nums">
              Cumul des {history.length} calculs : {formatMoney(cumulativeTotal, settings.currency)}
            </p>
          )}
        </div>

        {history.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Dictez ou tapez une opération avec +, -, × ou : à gauche pour voir le résultat ici.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 py-3 text-sm"
              >
                <button
                  type="button"
                  onClick={() => setExpression(String(item.result))}
                  className="min-w-0 flex-1 text-left hover:text-emerald-700 cursor-pointer"
                  title="Réutiliser ce résultat dans le calcul"
                >
                  <p className="truncate font-mono text-xs text-slate-500">
                    {item.expression} · {item.createdAt}
                  </p>
                  <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    = {formatMoney(item.result, settings.currency)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setHistory((prev) => prev.filter((h) => h.id !== item.id))
                  }
                  className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label="Supprimer ce calcul"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
};
