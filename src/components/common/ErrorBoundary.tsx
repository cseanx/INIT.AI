import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
    children: ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
}

/**
 * Catches render errors anywhere in the tree so a single broken page can
 * never blank the whole application (black screen).
 */
export default class ErrorBoundary extends Component<
    ErrorBoundaryProps,
    ErrorBoundaryState
> {
    state: ErrorBoundaryState = { hasError: false };

    static getDerivedStateFromError(): ErrorBoundaryState {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('INIT.AI render error:', error, info);
        // Never let a transient runtime/chunk failure become the search snippet.
        document.title = 'Something went wrong | INIT.AI';
        for (const name of ['robots', 'googlebot']) {
            const meta = document.head.querySelector<HTMLMetaElement>(
                `meta[name="${name}"]`,
            );
            meta?.setAttribute('content', 'noindex, nofollow');
        }
    }

    render() {
        if (this.state.hasError) {
            return (
                <div
                    role="alert"
                    className="flex h-screen flex-col items-center justify-center gap-4 bg-base px-6 text-center text-white"
                >
                    <i
                        className="fa-solid fa-triangle-exclamation text-3xl text-accent"
                        aria-hidden="true"
                    ></i>
                    <div>
                        <h1 className="mb-1 text-lg font-semibold">
                            Something went wrong
                        </h1>
                        <p className="max-w-[420px] text-sm text-[#888]">
                            The page hit an unexpected error. Reload, or head
                            back home to continue.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="report-cta inline-flex min-h-11 cursor-pointer items-center rounded-[14px] border-none px-5 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5"
                        >
                            Reload application
                        </button>
                        <a
                            href="/"
                            className="inline-flex min-h-11 items-center rounded-[14px] border border-white/12 bg-white/[.05] px-5 text-sm font-semibold text-white transition hover:bg-white/10"
                        >
                            Go to home
                        </a>
                        <a
                            href="/verify"
                            className="inline-flex min-h-11 items-center rounded-[14px] border border-white/12 bg-white/[.05] px-5 text-sm font-semibold text-white transition hover:bg-white/10"
                        >
                            Verify a proof
                        </a>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}
