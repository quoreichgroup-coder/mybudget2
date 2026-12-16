import { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Repeat,
  Users,
  X,
} from 'lucide-react';
import { Language, ReminderItem } from '../types';
import { formatDateLocalized, formatFCFA } from '../i18n';

interface RemindersDrawerProps {
  open: boolean;
  reminders: ReminderItem[];
  lang: Language;
  masked: boolean;
  onClose: () => void;
  onApplyRecurring: (ruleId: string) => void;
  onOpenDebts: () => void;
  onNotify: (message: string) => void;
}

export function RemindersDrawer({
  open,
  reminders,
  lang,
  masked,
  onClose,
  onApplyRecurring,
  onOpenDebts,
  onNotify,
}: RemindersDrawerProps) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotify(
        lang === 'fr'
          ? 'Notifications système non prises en charge sur ce navigateur.'
          : 'System notifications are not supported in this browser.'
      );
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        new Notification('MyBudget', {
          body:
            reminders.length > 0
              ? lang === 'fr'
                ? `${reminders.length} échéance(s) à venir dans les 3 prochains jours.`
                : `${reminders.length} upcoming due item(s) within the next 3 days.`
              : lang === 'fr'
                ? 'Rappels locaux activés : vous serez alerté 3 jours avant vos échéances.'
                : 'Local reminders enabled: you will be alerted 3 days before due dates.',
        });
        onNotify(
          lang === 'fr' ? 'Notifications locales activées.' : 'Local notifications enabled.'
        );
      } else {
        onNotify(
          lang === 'fr'
            ? 'Autorisation refusée dans le navigateur.'
            : 'Notification permission denied.'
        );
      }
    } catch {
      onNotify(
        lang === 'fr'
          ? 'Impossible d’activer les notifications ici.'
          : 'Unable to enable notifications here.'
      );
    }
  };

  const formatCountdown = (daysUntil: number) => {
    if (daysUntil < 0) {
      const d = Math.abs(daysUntil);
      return lang === 'fr' ? `En retard de ${d} j` : `Overdue by ${d}d`;
    }
    if (daysUntil === 0) return lang === 'fr' ? "Aujourd'hui" : 'Today';
    if (daysUntil === 1) return lang === 'fr' ? 'Demain' : 'Tomorrow';
    return lang === 'fr' ? `Dans ${daysUntil} jours` : `In ${daysUntil} days`;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex justify-end"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'fr' ? 'Centre de rappels' : 'Reminders center'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0F3D91] dark:text-blue-400" />
              <span>{lang === 'fr' ? 'Rappels & Échéances (J-3)' : 'Reminders & Due Dates (3d)'}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'fr'
                ? 'Factures récurrentes, cotisations de tontine et dettes à venir.'
                : 'Upcoming recurring bills, tontines, and debt due dates.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Local Notification Permission Bar */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
              {lang === 'fr' ? 'Notifications locales' : 'Local notifications'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {permission === 'granted'
                ? lang === 'fr'
                  ? 'Activées sur cet appareil'
                  : 'Enabled on this device'
                : permission === 'denied'
                  ? lang === 'fr'
                    ? 'Bloquées dans les paramètres du navigateur'
                    : 'Blocked in browser settings'
                  : permission === 'unsupported'
                    ? lang === 'fr'
                      ? 'Rappels affichés directement dans l’application'
                      : 'Reminders shown directly inside the app'
                    : lang === 'fr'
                      ? 'Recevez une alerte locale à J-3'
                      : 'Get a local alert 3 days ahead'}
            </p>
          </div>
          {permission !== 'unsupported' && permission !== 'denied' && (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="min-h-[38px] px-3 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>
                {permission === 'granted'
                  ? lang === 'fr'
                    ? 'Tester'
                    : 'Test'
                  : lang === 'fr'
                    ? 'Activer'
                    : 'Enable'}
              </span>
            </button>
          )}
        </div>

        {/* Reminders List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {reminders.length === 0 ? (
            <div className="py-12 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'fr' ? 'Tout est à jour !' : 'All caught up!'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                {lang === 'fr'
                  ? 'Aucune facture récurrente, dette ou tontine n’arrive à échéance dans les 3 prochains jours.'
                  : 'No recurring bill, debt, or tontine is due within the next 3 days.'}
              </p>
            </div>
          ) : (
            reminders.map((item) => {
              const urgent = item.daysUntil <= 0;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                        {item.kind === 'recurring' ? (
                          <Repeat className="w-4 h-4" />
                        ) : item.kind === 'tontine' ? (
                          <Users className="w-4 h-4" />
                        ) : (
                          <CalendarClock className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          <span
                            className={
                              urgent
                                ? 'font-bold text-red-600 dark:text-red-400'
                                : 'font-semibold text-amber-700 dark:text-amber-400'
                            }
                          >
                            {formatCountdown(item.daysUntil)}
                          </span>
                          {' · '}
                          {formatDateLocalized(item.dueDate, lang)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-sm font-extrabold tabular-nums whitespace-nowrap ${
                        item.isIncome
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatFCFA(item.amount, lang, item.isIncome ? '+' : '-', masked)}
                    </span>
                  </div>

                  <div className="flex justify-end">
                    {item.kind === 'recurring' ? (
                      <button
                        type="button"
                        onClick={() => onApplyRecurring(item.sourceId)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold whitespace-nowrap"
                      >
                        {lang === 'fr' ? 'Enregistrer maintenant' : 'Record now'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDebts();
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-xs font-bold whitespace-nowrap"
                      >
                        {lang === 'fr' ? 'Gérer dans Dettes & Tontines' : 'Manage in Debts & Tontines'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
