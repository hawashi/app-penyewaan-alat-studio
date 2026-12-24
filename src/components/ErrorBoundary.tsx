import { Component, type ErrorInfo, type ReactNode } from 'react';
import { parseFirestoreErrorMessage } from '../utils/format';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: parseFirestoreErrorMessage(error),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E6E6E1] rounded-xl p-8 text-center">
            <h1 className="text-xl font-semibold text-[#18181B]">Terjadi kendala pada tampilan</h1>
            <p className="mt-3 text-sm text-[#5C5C63] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 text-sm font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] transition-colors whitespace-nowrap"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
