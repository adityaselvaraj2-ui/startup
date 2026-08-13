import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props { children: ReactNode; }
interface State { hasError: boolean; }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Campus Compass crashed:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center text-center px-6" style={{ minHeight: '60vh' }}>
          <AlertTriangle className="w-10 h-10 text-nova mb-4" />
          <h2 className="font-ui text-sm tracking-widest text-foreground mb-2">SOMETHING WENT WRONG</h2>
          <p className="text-xs text-muted-foreground/60 max-w-sm mb-6">
            This tab hit an unexpected error. The rest of the app is unaffected — try reloading.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2.5 rounded-lg bg-primary/20 text-primary border border-primary/30 font-ui text-xs tracking-widest hover:bg-primary/30 transition-all"
          >
            RELOAD
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
