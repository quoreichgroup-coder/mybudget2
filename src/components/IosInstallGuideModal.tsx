import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Info,
  PlusSquare,
  Share,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { Language } from '../types';

interface IosInstallGuideModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onCopiedLink?: () => void;
}

type AppleDevice = 'iphone' | 'ipad';

export function IosInstallGuideModal({
  open,
  lang,
  onClose,
  onCopiedLink,
}: IosInstallGuideModalProps) {
  const [device, setDevice] = useState<AppleDevice>(() => {
    if (typeof navigator !== 'undefined' && /iPad/i.test(navigator.userAgent)) {
      return 'ipad';
    }
    return 'iphone';
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isFr = lang === 'fr';
  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      onCopiedLink?.();
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard API unavailable
    }
  };

  const steps = [
    {
      num: '1',
      icon: Compass,
      accent: 'bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300',
      title: isFr ? 'Ouvrez MyBudget dans Safari' : 'Open MyBudget in Safari',
      description: isFr
        ? 'Assurez-vous d’ouvrir l’adresse de l’application directement dans le navigateur Safari d’Apple (pas depuis Chrome, WhatsApp ou un navigateur intégré).'
        : 'Make sure you open the app link directly in Apple Safari (not Chrome, WhatsApp, or an in-app browser).',
    },
    {
      num: '2',
      icon: Share,
      accent: 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400',
      title: isFr ? 'Touchez le bouton « Partager »' : 'Tap the "Share" button',
      description:
        device === 'iphone'
          ? isFr
            ? 'Dans la barre inférieure de Safari sur iPhone, appuyez sur l’icône Partager (un carré traversé d’une flèche vers le haut).'
            : 'In the bottom Safari toolbar on iPhone, tap the Share icon (a square with an upward arrow).'
          : isFr
            ? 'Dans la barre supérieure de Safari sur iPad (en haut à droite, à côté de la barre d’adresse), appuyez sur l’icône Partager.'
            : 'In the top-right Safari toolbar on iPad (next to the address bar), tap the Share icon.',
    },
    {
      num: '3',
      icon: PlusSquare,
      accent: 'bg-blue-50 dark:bg-blue-950/60 text-[#0F3D91] dark:text-blue-300',
      title: isFr
        ? 'Sélectionnez « Sur l’écran d’accueil »'
        : 'Select "Add to Home Screen"',
      description: isFr
        ? 'Faites défiler le menu de partage vers le bas puis touchez l’option « Sur l’écran d’accueil » accompagnée d’une icône « + ».'
        : 'Scroll down the iOS share sheet and tap "Add to Home Screen" with the "+" square icon.',
    },
    {
      num: '4',
      icon: CheckCircle2,
      accent: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400',
      title: isFr ? 'Confirmez avec « Ajouter »' : 'Confirm by tapping "Add"',
      description: isFr
        ? 'Touchez « Ajouter » en haut à droite. L’icône MyBudget apparaît sur votre écran d’accueil et s’ouvre désormais en plein écran comme une application native.'
        : 'Tap "Add" in the top-right corner. The MyBudget icon appears on your Home Screen and launches full-screen like a native app.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#0F3D91] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div>
              <h3
                id="ios-install-guide-title"
                className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100"
              >
                {isFr ? 'Installer MyBudget sur iPhone & iPad' : 'Install MyBudget on iPhone & iPad'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isFr
                  ? 'Mode application plein écran via Safari (gratuit, sans App Store)'
                  : 'Full-screen standalone mode via Safari (free, no App Store needed)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isFr ? 'Fermer' : 'Close'}
            className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Device selector: iPhone vs iPad */}
        <div
          className="mt-5 grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl"
          role="tablist"
          aria-label={isFr ? 'Choisir votre appareil Apple' : 'Choose your Apple device'}
        >
          <button
            type="button"
            role="tab"
            aria-selected={device === 'iphone'}
            onClick={() => setDevice('iphone')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
              device === 'iphone'
                ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            <span>iPhone</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={device === 'ipad'}
            onClick={() => setDevice('ipad')}
            className={`min-h-[40px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
              device === 'ipad'
                ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Tablet className="w-4 h-4" />
            <span>iPad</span>
          </button>
        </div>

        {/* Step-by-step instructions */}
        <ol className="mt-5 space-y-3">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <li
                key={step.num}
                className="flex items-start gap-3.5 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
              >
                <div className="relative shrink-0">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${step.accent}`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-extrabold flex items-center justify-center font-mono">
                    {step.num}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {step.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        {/* Copy link helper for opening directly in Safari */}
        {appUrl && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/60">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#0F3D91] dark:text-blue-300">
                {isFr ? 'Lien à ouvrir dans Safari' : 'Link to open in Safari'}
              </p>
              <p className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate">
                {appUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copied
                  ? isFr
                    ? 'Lien copié'
                    : 'Link copied'
                  : isFr
                    ? 'Copier le lien'
                    : 'Copy link'}
              </span>
            </button>
          </div>
        )}

        {/* Troubleshooting tip */}
        <div className="mt-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <Info className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
          <p>
            {isFr
              ? 'Astuce : si l’option « Sur l’écran d’accueil » n’apparaît pas, vérifiez que vous utilisez bien Safari (hors navigation privée). Une fois installée, votre compte Google et vos budgets restent synchronisés automatiquement.'
              : 'Tip: If "Add to Home Screen" is missing, make sure you are using Safari (outside Private Browsing). Once installed, your Google account and budgets stay synced automatically.'}
          </p>
        </div>

        {/* Footer Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[46px] rounded-xl bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 text-sm font-bold transition-colors"
        >
          {isFr ? 'J’ai compris' : 'Got it'}
        </button>
      </div>
    </div>
  );
}
