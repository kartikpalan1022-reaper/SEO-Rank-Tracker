import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
    state: State = { hasError: false };

    static getDerivedStateFromError(): State {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("UI error:", error, info.componentStack);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-background flex items-center justify-center px-4">
                    <div className="text-center bg-card border border-border rounded-2xl p-10 max-w-md">
                        <h1 className="text-xl font-semibold text-foreground mb-2">Something went wrong</h1>
                        <p className="text-sm text-muted-foreground mb-6">
                            The page hit an error. Reload to try again.
                        </p>
                        <button
                            onClick={() => window.location.assign("/")}
                            className="bg-primary px-5 py-2.5 rounded-xl text-sm font-semibold text-primary-foreground"
                            style={{ color: "var(--background)" }}
                        >
                            Go to home
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}
