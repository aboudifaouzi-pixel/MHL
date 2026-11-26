import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendlyDetail = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string };
      if (parsed?.error) {
        friendlyDetail = parsed.error;
      }
    } catch {
      // Non-JSON error string
    }

    return (
      <div className="min-h-screen bg-white text-[#141916] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-[#141916]/12 p-8 text-center">
          <h2 className="text-xl font-semibold">Workspace Sync Interrupted</h2>
          <p className="mt-2 text-sm text-[#5b655e] break-words">
            {friendlyDetail}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 px-5 py-2.5 rounded-full text-xs font-semibold bg-[#141916] text-white hover:bg-[#27302a] transition-colors"
          >
            Reload Catalog
          </button>
        </div>
      </div>
    );
  }
}
