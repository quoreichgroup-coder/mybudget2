import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('MyBudget ErrorBoundary caught:', error, info.componentStack);
  }

  private getFriendlyMessage(): { title: string; description: string } {
    const isFrench = typeof document !== 'undefined' && document.documentElement.lang !== 'en';
    const raw = this.state.errorMessage;

    if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
      return isFrench
        ? {
            title: 'Accès refusé par le serveur',
            description:
              'Votre session a peut-être expiré ou l’opération demandée n’est pas autorisée. Rechargez l’application ou reconnectez-vous.',
          }
        : {
            title: 'Access denied by server',
            description:
              'Your session may have expired or this operation is not permitted. Reload the app or sign in again.',
          };
    }

    return isFrench
      ? {
          title: 'Une erreur inattendue est survenue',
          description:
            'Vos données enregistrées sont en sécurité. Rechargez l’application pour reprendre normalement.',
        }
      : {
          title: 'An unexpected error occurred',
          description:
            'Your saved data is safe. Reload the application to continue normally.',
        };
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isFrench = typeof document !== 'undefined' && document.documentElement.lang !== 'en';
    const { title, description } = this.getFriendlyMessage();

    return (
      <div className="min-h-screen bg-[#F5F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {title}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {description}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {isFrench ? 'Réessayer' : 'Try again'}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0F3D91] hover:bg-[#1D4ED8] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isFrench ? 'Recharger' : 'Reload'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
