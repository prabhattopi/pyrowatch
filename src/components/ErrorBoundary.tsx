import { Component, type ErrorInfo, type ReactNode } from "react";
import { ShieldAlert, RotateCcw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected runtime error." };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("PyroWatch ErrorBoundary caught:", error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--color-steel-950)] p-6 text-center text-zinc-100">
          <ShieldAlert className="h-12 w-12 text-red-400" />
          <h1 className="text-xl font-bold">PyroWatch encountered an unexpected error</h1>
          <p className="max-w-md text-sm text-zinc-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-lg border border-amber-500/50 bg-amber-500/20 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
          >
            <RotateCcw className="h-4 w-4" />
            Reload Workstation
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
