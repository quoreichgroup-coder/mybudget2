import { useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck, X } from 'lucide-react';
import { Language } from '../types';
import { TRANSLATIONS } from '../i18n';
import { hashPin, verifyPin } from '../utils/pin';

interface PinLockScreenProps {
  pinHash: string;
  lang: Language;
  onUnlock: () => void;
}

export function PinLockScreen({ pinHash, lang, onUnlock }: PinLockScreenProps) {
  const t = TRANSLATIONS[lang];
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  const handleInput = async (digit: string) => {
    if (digits.length >= 4) return;
    const next = digits + digit;
    setDigits(next);
    setError(false);

    if (next.length === 4) {
      const ok = await verifyPin(next, pinHash);
      if (ok) {
        onUnlock();
      } else {
        setError(true);
        window.setTimeout(() => {
          setDigits('');
        }, 380);
      }
    }
  };

  const handleBackspace = () => {
    setDigits((prev) => prev.slice(0, -1));
    setError(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        void handleInput(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="fixed inset-0 z-50 bg-[#F5F7FB] dark:bg-slate-950 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-xs text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#0F3D91] text-white flex items-center justify-center mx-auto shadow-lg shadow-blue-900/20">
          <Lock className="w-6 h-6" />
        </div>

        <h1 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          {t.pinEnterTitle}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.pinEnterSubtitle}</p>

        {/* 4 PIN Indicators */}
        <div
          className={`mt-7 flex items-center justify-center gap-4 ${error ? 'animate-shake' : ''}`}
          aria-live="polite"
        >
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`w-4 h-4 rounded-full border-2 transition-all ${
                error
                  ? 'bg-orange-600 border-orange-600'
                  : idx < digits.length
                    ? 'bg-[#0F3D91] dark:bg-blue-400 border-[#0F3D91] dark:border-blue-400 scale-110'
                    : 'border-slate-300 dark:border-slate-700'
              }`}
            />
          ))}
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-orange-600 dark:text-orange-400">
            {t.pinWrongError}
          </p>
        )}

        {/* Touch-friendly Numeric Keypad */}
        <div className="mt-8 grid grid-cols-3 gap-3">
          {keys.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => void handleInput(num)}
              className="h-16 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => void handleInput('0')}
            className="h-16 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95 transition-all"
          >
            <Delete className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface PinSetupModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onSaved: (pinHash: string) => void;
}

export function PinSetupModal({ open, lang, onClose, onSaved }: PinSetupModalProps) {
  const [step, setStep] = useState<'enter' | 'confirm'>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [mismatch, setMismatch] = useState(false);

  useEffect(() => {
    if (open) {
      setStep('enter');
      setFirstPin('');
      setConfirmPin('');
      setMismatch(false);
    }
  }, [open]);

  if (!open) return null;

  const currentVal = step === 'enter' ? firstPin : confirmPin;

  const pushDigit = async (digit: string) => {
    if (currentVal.length >= 4) return;
    setMismatch(false);

    if (step === 'enter') {
      const next = firstPin + digit;
      setFirstPin(next);
      if (next.length === 4) {
        window.setTimeout(() => setStep('confirm'), 120);
      }
    } else {
      const next = confirmPin + digit;
      setConfirmPin(next);
      if (next.length === 4) {
        if (next === firstPin) {
          const hashed = await hashPin(next);
          onSaved(hashed);
          onClose();
        } else {
          setMismatch(true);
          window.setTimeout(() => {
            setConfirmPin('');
          }, 360);
        }
      }
    }
  };

  const popDigit = () => {
    if (step === 'enter') setFirstPin((p) => p.slice(0, -1));
    else setConfirmPin((p) => p.slice(0, -1));
    setMismatch(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {step === 'enter'
                ? lang === 'fr'
                  ? 'Choisir un code PIN (4 chiffres)'
                  : 'Choose a 4-digit PIN'
                : lang === 'fr'
                  ? 'Confirmez le code PIN'
                  : 'Confirm your PIN'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`mt-6 flex items-center justify-center gap-4 ${mismatch ? 'animate-shake' : ''}`}>
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                mismatch
                  ? 'bg-orange-600 border-orange-600'
                  : idx < currentVal.length
                    ? 'bg-[#0F3D91] dark:bg-blue-400 border-[#0F3D91] dark:border-blue-400'
                    : 'border-slate-300 dark:border-slate-700'
              }`}
            />
          ))}
        </div>

        {mismatch && (
          <p className="mt-2.5 text-center text-xs font-semibold text-orange-600 dark:text-orange-400">
            {lang === 'fr' ? 'Les codes ne correspondent pas.' : 'PIN codes do not match.'}
          </p>
        )}

        <div className="mt-6 grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => void pushDigit(num)}
              className="h-14 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xl font-bold font-mono text-slate-900 dark:text-slate-100 active:scale-95 transition-transform"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => void pushDigit('0')}
            className="h-14 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xl font-bold font-mono text-slate-900 dark:text-slate-100 active:scale-95 transition-transform"
          >
            0
          </button>
          <button
            type="button"
            onClick={popDigit}
            aria-label="Backspace"
            className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center active:scale-95 transition-transform"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
