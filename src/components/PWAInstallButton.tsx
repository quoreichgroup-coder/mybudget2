import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { Language } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'compact' | 'card';
  onInstalled?: () => void;
}

export function PWAInstallButton({
  lang,
  variant = 'compact',
  onInstalled,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const labels =
    lang === 'fr'
      ? {
          installBtn: 'Installer l’app',
          installIOSBtn: 'Installer sur iPhone',
          guideBtn: 'Guide d’installation',
          alreadyInstalled: 'Application installée en mode autonome',
          modalTitle: 'Installer MyBudget sur votre smartphone',
          androidTitle: 'Sur Android (Chrome / Edge)',
          androidStep1: 'Ouvrez MyBudget via son lien HTTPS dans Chrome.',
          androidStep2: 'Appuyez sur le menu (⋮) en haut à droite, puis sélectionnez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
          androidStep3: 'Confirmez : l’icône MyBudget apparaît sur votre écran d’accueil et s’ouvre sans barre de navigateur.',
          iosTitle: 'Sur iPhone / iPad (Safari)',
          iosStep1: 'Ouvrez MyBudget dans Safari.',
          iosStep2: 'Appuyez sur le bouton Partager en bas de l’écran.',
          iosStep3: 'Faites défiler puis touchez « Sur l’écran d’accueil », puis « Ajouter ».',
          close: 'Fermer',
        }
      : {
          installBtn: 'Install App',
          installIOSBtn: 'Install on iPhone',
          guideBtn: 'Install Guide',
          alreadyInstalled: 'Installed in standalone mode',
          modalTitle: 'Install MyBudget on your smartphone',
          androidTitle: 'On Android (Chrome / Edge)',
          androidStep1: 'Open MyBudget over HTTPS in Chrome.',
          androidStep2: 'Tap the menu (⋮) in the top right, then choose "Install app" or "Add to Home screen".',
          androidStep3: 'Confirm: MyBudget appears on your home screen and launches in standalone mode.',
          iosTitle: 'On iPhone / iPad (Safari)',
          iosStep1: 'Open MyBudget in Safari.',
          iosStep2: 'Tap the Share button at the bottom of the screen.',
          iosStep3: 'Scroll down, tap "Add to Home Screen", then tap "Add".',
          close: 'Close',
        };

  const handleInstallClick = async () => {
    const accepted = await install();
    if (accepted && onInstalled) {
      onInstalled();
    }
  };

  if (variant === 'compact') {
    if (isInstalled) return null;

    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={handleInstallClick}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{labels.installBtn}</span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-[#0F3D91] dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Share className="w-3.5 h-3.5" />
            <span>{labels.installIOSBtn}</span>
          </button>
          {showGuideModal && (
            <InstallGuideModal labels={labels} onClose={() => setShowGuideModal(false)} />
          )}
        </>
      );
    }

    return null;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {isInstalled ? (
          <p className="text-xs font-semibold text-[#0F3D91] dark:text-blue-400">
            {labels.alreadyInstalled}
          </p>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={handleInstallClick}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{labels.installBtn}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4" />
            <span>{isIOS ? labels.installIOSBtn : labels.guideBtn}</span>
          </button>
        )}
      </div>

      {showGuideModal && (
        <InstallGuideModal labels={labels} onClose={() => setShowGuideModal(false)} />
      )}
    </>
  );
}

interface GuideModalProps {
  labels: {
    modalTitle: string;
    androidTitle: string;
    androidStep1: string;
    androidStep2: string;
    androidStep3: string;
    iosTitle: string;
    iosStep1: string;
    iosStep2: string;
    iosStep3: string;
    close: string;
  };
  onClose: () => void;
}

function InstallGuideModal({ labels, onClose }: GuideModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 id="pwa-guide-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {labels.modalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.close}
            className="min-h-[40px] min-w-[40px] -mt-1 -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm text-slate-600 dark:text-slate-300">
          <div>
            <h4 className="font-bold text-[#0F3D91] dark:text-blue-400 mb-2">
              {labels.androidTitle}
            </h4>
            <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
              <li>{labels.androidStep1}</li>
              <li>{labels.androidStep2}</li>
              <li>{labels.androidStep3}</li>
            </ol>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="font-bold text-orange-600 dark:text-orange-400 mb-2">
              {labels.iosTitle}
            </h4>
            <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
              <li>{labels.iosStep1}</li>
              <li>{labels.iosStep2}</li>
              <li>{labels.iosStep3}</li>
            </ol>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full min-h-[46px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-bold text-slate-800 dark:text-slate-100 transition-colors"
        >
          {labels.close}
        </button>
      </div>
    </div>
  );
}
