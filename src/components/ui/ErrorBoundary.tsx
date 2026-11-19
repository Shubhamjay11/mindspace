import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { formatCloudErrorMessage } from '../../services/firebaseClient';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: formatCloudErrorMessage(error),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#FAF9F6] dark:bg-[#121316] text-zinc-900 dark:text-zinc-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#1A1C21] border border-[#E6E3DC] dark:border-[#2A2D36] p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h1 className="font-display text-lg font-semibold">Something went wrong</h1>
            </div>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              {this.state.errorMessage || 'An unexpected error interrupted this screen. Your local MindSpace data remains safely stored on this device.'}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#7C5CFC] hover:bg-[#6A48F5] text-white text-sm font-medium inline-flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Reload MindSpace
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
