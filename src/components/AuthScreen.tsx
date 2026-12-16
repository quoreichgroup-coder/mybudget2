import { useState } from 'react';
import { Cloud, Lock, Moon, ShieldCheck, Smartphone, Sun, Wallet } from 'lucide-react';
import { Language, ThemeMode } from '../types';
import type { GoogleSignInResult } from '../firebase';

interface AuthScreenProps {
  lang: Language;
  theme: ThemeMode;
  onSignInWithGoogle: () => Promise<GoogleSignInResult>;
  onContinueOffline: () => void;
  onChangeLanguage: (lang: Language) => void;
  onToggleTheme: () => void;
}

export function AuthScreen({
  lang,
  theme,
  onSignInWithGoogle,
  onContinueOffline,
  onChangeLanguage,
  onToggleTheme,
}: AuthScreenProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await onSignInWithGoogle();
      if (result.user) return;
      if (result.cancelled) {
        setErrorMsg(
          lang === 'fr'
            ? 'Connexion annulée. Cliquez de nouveau pour vous connecter avec Google.'
            : 'Sign-in was cancelled. Click again to sign in with Google.'
        );
      } else if (result.errorCode === 'auth/popup-blocked') {
        setErrorMsg(
          lang === 'fr'
            ? 'La fenêtre Google a été bloquée par votre navigateur. Autorisez les pop-ups puis réessayez.'
            : 'The Google sign-in window was blocked by your browser. Please allow pop-ups and try again.'
        );
      } else if (result.errorCode === 'auth/network-request-failed') {
        setErrorMsg(
          lang === 'fr'
            ? 'Connexion réseau impossible. Vérifiez votre accès internet ou continuez en mode local.'
            : 'Network unavailable. Check your internet connection or continue in local mode.'
        );
      } else {
        setErrorMsg(
          lang === 'fr'
            ? 'Impossible de vous connecter pour le moment. Veuillez réessayer.'
            : 'Unable to sign in right now. Please try again.'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* Compact top utility bar */}
      <header className="w-full max-w-[1100px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="text-xl font-extrabold tracking-tight text-[#0F3D91] dark:text-blue-400">
          My<span className="text-orange-600 dark:text-orange-500">Budget</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <div
            className="inline-flex items-center p-0.5 bg-slate-200/80 dark:bg-slate-800 rounded-xl"
            role="group"
            aria-label="Language"
          >
            <button
              type="button"
              onClick={() => onChangeLanguage('fr')}
              className={`min-h-[34px] px-2.5 text-xs font-bold rounded-lg transition-colors ${
                lang === 'fr'
                  ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`min-h-[34px] px-2.5 text-xs font-bold rounded-lg transition-colors ${
                lang === 'en'
                  ? 'bg-white dark:bg-slate-700 text-[#0F3D91] dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Card */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
          {/* Left brand value panel */}
          <div className="lg:col-span-6 bg-[#0F3D91] text-white p-7 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-200">
                {lang === 'fr' ? 'Gestion financière en FCFA' : 'FCFA Personal Finance'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                {lang === 'fr'
                  ? 'Pilotez votre budget en toute sérénité, sur tous vos appareils.'
                  : 'Master your budget with confidence across all your devices.'}
              </h1>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                {lang === 'fr'
                  ? 'Connectez-vous pour synchroniser automatiquement vos transactions, budgets mensuels, portefeuilles Mobile Money et objectifs d’épargne dans un espace privé sécurisé.'
                  : 'Sign in to automatically sync your transactions, monthly budgets, Mobile Money wallets, and savings goals in your private cloud space.'}
              </p>
            </div>

            <div className="space-y-3.5 pt-2 border-t border-white/15">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4 text-orange-300" />
                </span>
                <div>
                  <p className="text-sm font-bold">
                    {lang === 'fr' ? 'Synchronisation Cloud temps réel' : 'Real-time Cloud Sync'}
                  </p>
                  <p className="text-xs text-blue-100/80">
                    {lang === 'fr'
                      ? 'Retrouvez votre historique sur ordinateur et smartphone.'
                      : 'Access your history seamlessly on desktop and mobile.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-orange-300" />
                </span>
                <div>
                  <p className="text-sm font-bold">
                    {lang === 'fr' ? 'Espace strictement privé' : 'Strictly Private Space'}
                  </p>
                  <p className="text-xs text-blue-100/80">
                    {lang === 'fr'
                      ? 'Chaque compte est isolé et protégé par des règles d’accès dédiées.'
                      : 'Every account is isolated and guarded by strict per-user access rules.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-orange-300" />
                </span>
                <div>
                  <p className="text-sm font-bold">
                    {lang === 'fr' ? 'Budgets mensuels & Portefeuilles' : 'Monthly Budgets & Wallets'}
                  </p>
                  <p className="text-xs text-blue-100/80">
                    {lang === 'fr'
                      ? 'Espèces, Mobile Money, Carte et Virement suivis au franc près.'
                      : 'Cash, Mobile Money, Card, and Bank transfers tracked accurately.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Sign-in action panel */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center">
            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                {lang === 'fr' ? 'Connexion à votre compte' : 'Sign in to your account'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {lang === 'fr'
                  ? 'Utilisez votre compte Google pour sauvegarder et retrouver vos données en toute sécurité.'
                  : 'Use your Google account to securely back up and sync your financial data.'}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-2xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-800/70 text-xs font-medium text-orange-800 dark:text-orange-200"
              >
                {errorMsg}
              </div>
            )}

            <div className="mt-6 space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-[#0F3D91] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-3 shadow-sm transition-colors active:scale-[0.99]"
              >
                <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.29A7.19 7.19 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
                    />
                  </svg>
                </span>
                <span>
                  {busy
                    ? lang === 'fr'
                      ? 'Connexion en cours...'
                      : 'Signing in...'
                    : lang === 'fr'
                      ? 'Continuer avec Google'
                      : 'Continue with Google'}
                </span>
              </button>

              <div className="relative py-2 flex items-center">
                <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span className="px-3 text-xs font-semibold text-slate-400 dark:text-slate-500">
                  {lang === 'fr' ? 'ou' : 'or'}
                </span>
                <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={onContinueOffline}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Smartphone className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>
                  {lang === 'fr'
                    ? 'Continuer en mode local (sans compte)'
                    : 'Continue in local mode (no account)'}
                </span>
              </button>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              <Lock className="w-4 h-4 text-[#0F3D91] dark:text-blue-400 shrink-0" />
              <span>
                {lang === 'fr'
                  ? 'Vous pourrez vous déconnecter ou basculer entre votre compte et vos données locales à tout moment dans Paramètres.'
                  : 'You can log out or migrate local data to your cloud account anytime from Settings.'}
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
