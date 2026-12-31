import type { CSSProperties, ReactNode } from 'react';

/* ==========================
   SKELETON PLACEHOLDERS
   Each one mirrors the layout it stands in for, so content replaces bars
   without the page jumping. Motion is one opacity animation per group (see
   `.skeleton-group` in input.css); individual bars never animate.

   Styled with shared utilities only: these render before any page chunk or
   page stylesheet has loaded.
========================== */

const PANEL =
    'skeleton-panel rounded-[20px] border border-white/8 p-[18px] sm:rounded-[24px] sm:p-[22px] lg:p-[26px]';

/** One placeholder bar. Size and radius come from `className`. */
export function Bone({
    className = '',
    style,
}: {
    className?: string;
    style?: CSSProperties;
}) {
    return (
        <span
            aria-hidden="true"
            style={style}
            className={`block max-w-full bg-white/[.08] ${
                className.includes('rounded') ? '' : 'rounded-full'
            } ${className}`}
        />
    );
}

/** Wrapper that announces what is loading once and drives the animation. */
export function SkeletonGroup({
    label,
    className = '',
    children,
}: {
    label: string;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div role="status" aria-busy="true" className={`skeleton-group ${className}`}>
            <span className="sr-only">{label}</span>
            {children}
        </div>
    );
}

/** Inline value placeholder for a single field inside loaded content. */
export function SkeletonText({
    label,
    className = 'h-[12px] w-[140px]',
}: {
    label: string;
    className?: string;
}) {
    return (
        <span role="status" className="skeleton-group mt-1 inline-block max-w-full align-middle">
            <span className="sr-only">{label}</span>
            <Bone className={className} />
        </span>
    );
}

function StatBones({ count = 4 }: { count?: number }) {
    return (
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-white/6 pb-5 sm:grid-cols-4">
            {Array.from({ length: count }, (_, index) => (
                <div key={index}>
                    <Bone className="h-[10px] w-[64%]" />
                    <Bone className="mt-2.5 h-[24px] w-[44%]" />
                </div>
            ))}
        </div>
    );
}

function RowBones({ count, media = true }: { count: number; media?: boolean }) {
    return (
        <div>
            {Array.from({ length: count }, (_, index) => (
                <div
                    key={index}
                    className="flex items-center gap-3 border-b border-white/5 py-4 last:border-b-0"
                >
                    {media ? (
                        <Bone className="h-9 w-9 shrink-0 rounded-[11px]" />
                    ) : null}
                    <div className="min-w-0 flex-1">
                        <Bone className="h-[13px] w-[46%]" />
                        <Bone className="mt-2 h-[10px] w-[68%]" />
                    </div>
                    <Bone className="h-[16px] w-[64px] shrink-0 sm:w-[84px]" />
                </div>
            ))}
        </div>
    );
}

/** Summary figures above a list of rows. */
export function SummaryListSkeleton({
    label,
    rows = 4,
}: {
    label: string;
    rows?: number;
}) {
    return (
        <SkeletonGroup label={label}>
            <StatBones />
            <RowBones count={rows} />
        </SkeletonGroup>
    );
}

/** Plain rows, e.g. linked wallets or public proofs. */
export function RowsSkeleton({
    label,
    rows = 3,
    media = true,
    className = '',
}: {
    label: string;
    rows?: number;
    media?: boolean;
    className?: string;
}) {
    return (
        <SkeletonGroup label={label} className={className}>
            <RowBones count={rows} media={media} />
        </SkeletonGroup>
    );
}

/** Boxed figures used by the wallet activity panel. */
export function StatBoxesSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label}>
            <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
                {[0, 1, 2, 3].map((index) => (
                    <div
                        key={index}
                        className="rounded-[14px] border border-white/7 bg-white/[.02] p-4"
                    >
                        <Bone className="h-[10px] w-[62%]" />
                        <Bone className="mt-3 h-[20px] w-[36%]" />
                    </div>
                ))}
            </div>
            <div className="mt-3.5">
                <RowBones count={3} />
            </div>
        </SkeletonGroup>
    );
}

/** Selectable chips, e.g. the barangay picker. */
export function ChipsSkeleton({ label }: { label: string }) {
    const widths = [96, 124, 82, 140, 104, 88, 132, 112, 90, 118];
    return (
        <SkeletonGroup label={label} className="flex flex-wrap gap-[8px]">
            {widths.map((width, index) => (
                <Bone key={index} className="h-[36px]" style={{ width }} />
            ))}
        </SkeletonGroup>
    );
}

/** Map block with a legend line. */
export function MapSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label}>
            <Bone className="aspect-[16/10] w-full rounded-[14px]" />
            <div className="mt-3 flex items-center justify-between gap-4">
                <Bone className="h-[10px] w-[180px]" />
                <Bone className="h-[10px] w-[90px]" />
            </div>
        </SkeletonGroup>
    );
}

/** Canopy page: figures, then the map beside the barangay detail. */
export function CanopySkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label}>
            <Bone className="mb-5 h-[18px] w-[190px]" />
            <StatBones />
            <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <Bone className="aspect-[16/10] w-full rounded-[14px]" />
                <div>
                    <Bone className="h-[18px] w-[150px]" />
                    <Bone className="mt-4 h-[40px] w-[110px] rounded-[10px]" />
                    <Bone className="mt-5 h-[110px] w-full rounded-[12px]" />
                    <Bone className="mt-4 h-[12px] w-[80%]" />
                    <Bone className="mt-2.5 h-[12px] w-[62%]" />
                </div>
            </div>
        </SkeletonGroup>
    );
}

/** Report header, body text, and figures. */
export function DocumentSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label}>
            <Bone className="h-[24px] w-[320px]" />
            <Bone className="mt-3 h-[12px] w-[220px]" />
            <div className="mt-6">
                <StatBones />
            </div>
            <Bone className="mt-6 h-[16px] w-[160px]" />
            {['w-full', 'w-[94%]', 'w-[88%]', 'w-[56%]'].map((width) => (
                <Bone key={width} className={`mt-3 h-[11px] ${width}`} />
            ))}
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Bone className="h-[220px] w-full rounded-[14px]" />
                <Bone className="h-[220px] w-full rounded-[14px]" />
            </div>
        </SkeletonGroup>
    );
}

/** Label + input pairs. */
export function FormSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label}>
            <Bone className="h-[18px] w-[150px]" />
            <Bone className="mt-3 h-[11px] w-[240px]" />
            <div className="mt-6 grid gap-5 lg:grid-cols-2">
                {[0, 1, 2, 3].map((index) => (
                    <div key={index}>
                        <Bone className="h-[11px] w-[96px]" />
                        <Bone className="mt-2.5 h-[46px] w-full rounded-[12px]" />
                    </div>
                ))}
            </div>
            <Bone className="mt-6 h-[44px] w-[148px] rounded-[12px]" />
        </SkeletonGroup>
    );
}

/** Two-message exchange for a saved conversation being reopened. */
export function ConversationSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label} className="mt-5">
            <Bone className="ml-auto h-[42px] w-[56%] rounded-[14px]" />
            <div className="mt-5">
                {['w-[92%]', 'w-[84%]', 'w-[88%]', 'w-[48%]'].map((width) => (
                    <Bone key={width} className={`mt-2.5 h-[12px] ${width}`} />
                ))}
            </div>
        </SkeletonGroup>
    );
}

/** Label/value lines for a proof lookup in progress. */
export function ProofSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup
            label={label}
            className="rounded-[14px] border border-white/8 bg-white/[.02] p-[16px]"
        >
            <div className="flex items-center gap-3">
                <Bone className="h-9 w-9 shrink-0 rounded-[11px]" />
                <div className="min-w-0 flex-1">
                    <Bone className="h-[14px] w-[52%]" />
                    <Bone className="mt-2 h-[10px] w-[74%]" />
                </div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {[0, 1, 2, 3].map((index) => (
                    <div key={index}>
                        <Bone className="h-[10px] w-[84px]" />
                        <Bone className="mt-2 h-[13px] w-[78%]" />
                    </div>
                ))}
            </div>
        </SkeletonGroup>
    );
}

/** Barangay dossier: heading, headline reading, metrics, and a series. */
export function InspectorSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label}>
            <Bone className="h-[18px] w-[62%]" />
            <Bone className="mt-2.5 h-[10px] w-[78%]" />
            <Bone className="mt-5 h-[42px] w-[44%] rounded-[10px]" />
            <div className="mt-5 grid grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((index) => (
                    <Bone key={index} className="h-[58px] w-full rounded-[12px]" />
                ))}
            </div>
            <Bone className="mt-5 h-[92px] w-full rounded-[12px]" />
            <Bone className="mt-5 h-[11px] w-[88%]" />
            <Bone className="mt-2.5 h-[11px] w-[70%]" />
        </SkeletonGroup>
    );
}

/** Dashboard briefing, shared by the route and data loading states. */
export function DashboardSkeleton({ label }: { label: string }) {
    return (
        <SkeletonGroup label={label}>
            <div className="skeleton-panel mb-4 flex w-full flex-col gap-6 rounded-[24px] border border-white/8 p-[22px] sm:mb-5 sm:rounded-[28px] sm:p-[26px] lg:flex-row lg:items-center lg:gap-8 lg:p-[28px_34px]">
                <div className="min-w-0 flex-1">
                    <Bone className="h-[30px] w-[280px]" />
                    <Bone className="mt-3 h-[12px] w-[420px]" />
                    <Bone className="mt-5 h-[30px] w-[380px]" />
                    <div className="mt-5 flex flex-wrap gap-2.5">
                        <Bone className="h-11 w-[142px] rounded-[14px]" />
                        <Bone className="h-11 w-[136px] rounded-[14px]" />
                    </div>
                </div>
                <div className="w-full max-w-[420px] lg:w-[44%]">
                    <Bone className="h-[12px] w-[190px]" />
                    <Bone className="mt-4 h-[48px] w-[116px]" />
                    <Bone className="mt-4 h-[10px] w-full" />
                    <Bone className="mt-4 h-[12px] w-[250px]" />
                </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((index) => (
                    <div
                        key={index}
                        className="skeleton-panel flex min-h-[148px] flex-col rounded-[20px] border border-white/8 p-[18px] sm:rounded-[22px] sm:p-[22px]"
                    >
                        <div className="flex items-center gap-3">
                            <Bone className="h-11 w-11 shrink-0 rounded-[14px]" />
                            <Bone className="h-[12px] w-[132px]" />
                        </div>
                        <Bone className="mb-3 mt-4 h-[24px] w-[108px]" />
                        <Bone className="mt-auto h-[12px] w-[178px]" />
                    </div>
                ))}
            </div>
            <div className={`${PANEL} mt-4 grid gap-5 lg:grid-cols-2`}>
                <div>
                    <Bone className="h-[18px] w-[170px]" />
                    <div className="mt-5 flex flex-col gap-3">
                        {[0, 1, 2, 3].map((row) => (
                            <Bone key={row} className="h-[52px] w-full rounded-[12px]" />
                        ))}
                    </div>
                </div>
                <div>
                    <Bone className="h-[18px] w-[140px]" />
                    <Bone className="mt-5 h-[240px] w-full rounded-[12px]" />
                </div>
            </div>
        </SkeletonGroup>
    );
}

/** Heat Map controls and inspector at their real positions over a dark field. */
export function AtlasSkeleton({ label }: { label: string }) {
    const panel =
        'absolute rounded-[20px] border border-white/8 bg-[rgb(18,16,17)] p-[16px]';
    return (
        <div
            data-atlas-skeleton=""
            className="keep-dark absolute inset-0 z-[100] overflow-hidden bg-[#050608]"
        >
            <SkeletonGroup label={label} className="h-full">
                <div className="absolute inset-x-[10px] top-[10px] flex flex-wrap items-center justify-between gap-[7px] min-[900px]:inset-x-[18px] min-[900px]:top-[18px] min-[900px]:flex-nowrap">
                    <Bone className="h-[42px] min-w-0 flex-1 rounded-[14px] min-[900px]:h-[46px] min-[900px]:max-w-[190px]" />
                    <Bone className="order-3 h-[42px] w-full rounded-[14px] min-[900px]:order-none min-[900px]:h-[46px] min-[900px]:max-w-[390px]" />
                    <Bone className="h-[42px] w-[90px] rounded-[14px] min-[900px]:h-[46px] min-[900px]:w-[190px]" />
                </div>
                <div className={`${panel} left-[18px] top-[72px] hidden w-[252px] min-[900px]:block`}>
                    <Bone className="h-[14px] w-[104px]" />
                    {[0, 1, 2, 3].map((index) => (
                        <div key={index} className="mt-4 flex items-center gap-3">
                            <Bone className="h-[30px] w-[30px] shrink-0 rounded-[10px]" />
                            <div className="min-w-0 flex-1">
                                <Bone className="h-[11px] w-[70%]" />
                                <Bone className="mt-1.5 h-[9px] w-[52%]" />
                            </div>
                        </div>
                    ))}
                    <Bone className="mt-6 h-[10px] w-full" />
                </div>
                <div
                    className={`${panel} inset-x-[8px] bottom-[8px] h-[34dvh] overflow-hidden min-[900px]:inset-x-auto min-[900px]:bottom-auto min-[900px]:right-[18px] min-[900px]:top-[84px] min-[900px]:h-auto min-[900px]:w-[342px]`}
                >
                    <Bone className="h-[10px] w-[96px]" />
                    <Bone className="mt-4 h-[24px] w-[72%]" />
                    <div className="mt-5 grid grid-cols-2 gap-3">
                        {[0, 1, 2, 3].map((index) => (
                            <Bone key={index} className="h-[60px] w-full rounded-[12px]" />
                        ))}
                    </div>
                    <Bone className="mt-5 h-[96px] w-full rounded-[12px]" />
                    <Bone className="mt-5 h-[11px] w-[84%]" />
                    <Bone className="mt-2.5 h-[11px] w-[62%]" />
                </div>
            </SkeletonGroup>
        </div>
    );
}

/** Placeholder for a workspace page whose code is still downloading. */
export function PageSkeleton({ page }: { page: string }) {
    const label = 'Loading page';
    if (page === 'dashboard') return <DashboardSkeleton label={label} />;
    if (page === 'heatmap') return <AtlasSkeleton label={label} />;
    return (
        <div className={PANEL}>
            {page === 'canopy' ? (
                <CanopySkeleton label={label} />
            ) : page === 'settings' || page === 'reports-new' ? (
                <FormSkeleton label={label} />
            ) : page === 'report-edit' ? (
                <DocumentSkeleton label={label} />
            ) : (
                <SummaryListSkeleton label={label} rows={6} />
            )}
        </div>
    );
}

/** Workspace frame shown while the session is being confirmed. */
export function ShellSkeleton({
    page,
    collapsed,
}: {
    page: string;
    collapsed: boolean;
}) {
    const atlas = page === 'heatmap';
    return (
        <div
            className={`app isolate relative flex h-[100dvh] w-full overflow-hidden bg-[#0a0a0c] ${
                atlas ? '' : 'gap-2 p-2 sm:gap-3 sm:p-3'
            }`}
        >
            {atlas ? (
                <div
                    aria-hidden="true"
                    className="skeleton-panel hidden w-[64px] shrink-0 flex-col items-center gap-4 pt-4 min-[900px]:flex"
                >
                    {Array.from({ length: 9 }, (_, index) => (
                        <Bone key={index} className="h-[32px] w-[32px] rounded-[10px]" />
                    ))}
                </div>
            ) : (
                <div
                    aria-hidden="true"
                    className={`skeleton-panel hidden shrink-0 flex-col rounded-[30px] border border-white/8 min-[900px]:flex ${
                        collapsed ? 'w-[72px] p-3' : 'w-[230px] p-[18px]'
                    }`}
                >
                    <Bone className="h-[48px] w-[48px] rounded-[14px]" />
                    <div className="mt-8 flex flex-col gap-3">
                        {Array.from({ length: 8 }, (_, index) => (
                            <Bone key={index} className="h-[38px] w-full rounded-[12px]" />
                        ))}
                    </div>
                </div>
            )}
            <div className="relative min-w-0 flex-1 overflow-hidden">
                {atlas ? null : (
                    <div
                        aria-hidden="true"
                        className="skeleton-panel mb-4 flex items-center justify-between gap-4 rounded-[20px] border border-white/8 p-[14px_16px] sm:mb-5 sm:rounded-[24px] sm:p-[18px_22px] lg:p-[22px_28px]"
                    >
                        <div className="min-w-0 flex-1">
                            <Bone className="h-[30px] w-[200px]" />
                            <Bone className="mt-2.5 h-[11px] w-[260px]" />
                        </div>
                        <Bone className="h-[44px] w-[120px] shrink-0 rounded-[14px] sm:w-[220px]" />
                    </div>
                )}
                <PageSkeleton page={page} />
            </div>
        </div>
    );
}

/** Centered card used by sign-in, registration, and email flows. */
export function AuthCardSkeleton() {
    return (
        <div className="background fixed inset-0 flex items-center justify-center p-4 sm:p-6">
            <div className="skeleton-panel w-full max-w-[480px] rounded-[24px] border border-white/8 p-6 sm:rounded-[28px] sm:p-[40px]">
                <SkeletonGroup label="Loading page">
                    <Bone className="h-[52px] w-[52px] rounded-[16px]" />
                    <Bone className="mt-6 h-[28px] w-[62%]" />
                    <Bone className="mt-3 h-[12px] w-[82%]" />
                    {[0, 1].map((index) => (
                        <div key={index} className="mt-6">
                            <Bone className="h-[11px] w-[92px]" />
                            <Bone className="mt-2.5 h-[54px] w-full rounded-[14px]" />
                        </div>
                    ))}
                    <Bone className="mt-6 h-[52px] w-full rounded-[14px]" />
                </SkeletonGroup>
            </div>
        </div>
    );
}

/** Public landing page: header, hero copy, and the heat-field panel. */
export function LandingSkeleton() {
    return (
        <div className="keep-dark fixed inset-0 overflow-hidden bg-[#070607]">
            <SkeletonGroup
                label="Loading page"
                className="mx-auto w-full max-w-[1240px] px-5 sm:px-7"
            >
                <div className="flex h-[72px] items-center justify-between gap-4">
                    <Bone className="h-[42px] w-[150px] rounded-[12px]" />
                    <Bone className="h-[44px] w-[110px] rounded-[14px]" />
                </div>
                <div className="grid items-center gap-10 pt-[6vh] min-[1000px]:min-h-[calc(100dvh-72px)] min-[1000px]:grid-cols-[0.92fr_1.08fr] min-[1000px]:gap-16 min-[1000px]:pt-0">
                    <div>
                        <Bone className="h-[54px] w-[88%] rounded-[14px]" />
                        <Bone className="mt-4 h-[54px] w-[68%] rounded-[14px]" />
                        <Bone className="mt-8 h-[13px] w-[92%]" />
                        <Bone className="mt-3 h-[13px] w-[78%]" />
                        <div className="mt-8 flex flex-wrap gap-3">
                            <Bone className="h-[48px] w-[170px] rounded-[14px]" />
                            <Bone className="h-[48px] w-[150px] rounded-[14px]" />
                        </div>
                    </div>
                    <div className="rounded-[24px] border border-white/8 p-[18px]">
                        <Bone className="h-[14px] w-[56%]" />
                        <Bone className="mt-5 h-[min(52vh,460px)] w-full rounded-[16px]" />
                    </div>
                </div>
            </SkeletonGroup>
        </div>
    );
}
