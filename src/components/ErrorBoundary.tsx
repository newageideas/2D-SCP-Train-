import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Nightline 05 ErrorBoundary caught error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <main className="flex h-[100dvh] w-full items-center justify-center bg-[#090B0E] px-6 text-[#EAE4D9]">
          <div className="w-full max-w-md border border-[#D4A359]/35 bg-[#12100F] p-7 text-center">
            <h1 className="font-display text-2xl font-bold text-[#F5EFE4]">
              Nightline 05 Interrupted
            </h1>
            <p className="mt-3 text-sm text-[#BFB6A6]">
              Something went wrong while loading this car. Reload to continue riding.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 min-h-[44px] bg-[#B91C1C] px-6 py-2.5 text-sm font-semibold text-[#F8F4EC] hover:bg-[#DC2626] cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
