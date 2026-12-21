import React from 'react';
import { Coffee, X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F0E3] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#30221B]/15 p-8">
            <h1 className="font-display text-3xl text-[#16382D] mb-2">Something interrupted this view</h1>
            <p className="text-sm text-[#6A584E] mb-6 leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function SafeImage({
  src,
  alt,
  className = '',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFE5D3] text-[#16382D]/60 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Coffee className="w-7 h-7 mb-2 stroke-[1.5]" />
        <span className="text-xs font-medium text-center px-3 line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ToastStack() {
  const { toasts, dismissToast } = useCafe();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100%-2.5rem)] no-print" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-start gap-3 px-4 py-3 text-sm border shadow-sm transition-all ${
            toast.tone === 'success'
              ? 'bg-[#16382D] text-white border-[#16382D]'
              : toast.tone === 'error'
                ? 'bg-[#7A2021] text-white border-[#7A2021]'
                : 'bg-white text-[#30221B] border-[#30221B]/20'
          }`}
        >
          {toast.tone === 'success' && <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#DFBC80]" />}
          {toast.tone === 'error' && <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
          {toast.tone === 'info' && <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#C69A55]" />}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
