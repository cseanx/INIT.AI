import {
    REPORT_PAGE_SIZES,
    type ReportSort,
    type ReportSortDirection,
    type ReportSortField,
} from '../../utils/reportList';
import MenuSelect from '../settings/MenuSelect';

/** Page buttons shown around the current page. Always includes first and
 *  last; a 'gap' marker replaces the runs between them and the window. */
function pageItems(current: number, count: number): Array<number | 'gap'> {
    if (count <= 7) {
        return Array.from({ length: count }, (_, i) => i + 1);
    }
    const inner = Array.from(new Set([current - 1, current, current + 1]))
        .filter((p) => p > 1 && p < count)
        .sort((a, b) => a - b);
    const items: Array<number | 'gap'> = [1];
    let previous = 1;
    for (const p of inner) {
        if (p - previous > 1) items.push('gap');
        items.push(p);
        previous = p;
    }
    if (count - previous > 1) items.push('gap');
    items.push(count);
    return items;
}

const PAGE_BTN_CLASSES =
    'inline-flex h-10 min-h-10 min-w-10 cursor-pointer select-none items-center justify-center rounded-[10px] border text-[13px] font-semibold tabular-nums transition duration-200 disabled:cursor-not-allowed disabled:opacity-40';
const PAGE_ACTIVE_CLASSES =
    'border-[rgba(var(--accent-glow),.45)] bg-[rgba(var(--accent-glow),.18)] text-white';
const PAGE_IDLE_CLASSES =
    'border-white/10 bg-white/[.04] text-[#bbb] hover:bg-white/8 hover:text-white';

const RESULT_SELECT_CLASSES =
    'flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-left text-[12.5px] font-semibold tabular-nums text-[#ddd] outline-none transition duration-200 hover:bg-white/8 focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)]';

const SORT_OPTIONS: Array<{
    field: ReportSortField;
    direction: ReportSortDirection;
    label: string;
}> = [
    { field: 'created', direction: 'desc', label: 'Newest first' },
    { field: 'created', direction: 'asc', label: 'Oldest first' },
    { field: 'title', direction: 'asc', label: 'Title A–Z' },
    { field: 'title', direction: 'desc', label: 'Title Z–A' },
    { field: 'period', direction: 'desc', label: 'Period newest' },
    { field: 'period', direction: 'asc', label: 'Period oldest' },
    { field: 'status', direction: 'asc', label: 'Ready first' },
    { field: 'status', direction: 'desc', label: 'Processing first' },
    { field: 'verification', direction: 'asc', label: 'Verified first' },
    { field: 'verification', direction: 'desc', label: 'Other proof states first' },
];

export default function ReportsPagination({
    page,
    pageCount,
    total,
    pageSize,
    sort,
    zeroLabel = '0 reports',
    onPageChange,
    onPageSizeChange,
    onSortChange,
}: {
    /** 1-based current page. */
    page: number;
    pageCount: number;
    /** Total reports after filtering. */
    total: number;
    pageSize: number;
    sort: ReportSort;
    /** Announced when the filtered result set is empty. */
    zeroLabel?: string;
    onPageChange: (page: number) => void;
    onPageSizeChange: (pageSize: number) => void;
    onSortChange: (sort: ReportSort) => void;
}) {
    const from = (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);
    const sortValue = `${sort.field}:${sort.direction}`;

    return (
        <div className="mt-4 flex flex-col gap-3 border-y border-white/8 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <p
                className="text-[12px] tabular-nums text-[#999]"
                role="status"
                aria-live="polite"
                aria-atomic="true"
            >
                {total === 0
                    ? zeroLabel
                    : `Showing ${from}–${to} of ${total} ${
                          total === 1 ? 'report' : 'reports'
                      }`}
            </p>

            {total > 0 ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="flex items-center gap-1.5 text-[12px] text-[#999]">
                        <span>Sort</span>
                        <MenuSelect
                            ariaLabel="Sort reports"
                            value={sortValue}
                            onChange={(value) => {
                                const [field, direction] = value.split(':');
                                onSortChange({
                                    field: field as ReportSortField,
                                    direction: direction === 'asc' ? 'asc' : 'desc',
                                });
                            }}
                            triggerClassName={`${RESULT_SELECT_CLASSES} min-w-[132px] font-medium`}
                            options={SORT_OPTIONS.map((option) => ({
                                value: `${option.field}:${option.direction}`,
                                label: option.label,
                            }))}
                        />
                    </div>

                    <div className="flex items-center gap-1.5 text-[12px] text-[#999]">
                        <span>Rows</span>
                        <MenuSelect
                            ariaLabel="Reports per page"
                            value={String(pageSize)}
                            onChange={(value) => onPageSizeChange(Number(value))}
                            triggerClassName={`${RESULT_SELECT_CLASSES} min-w-[68px]`}
                            options={REPORT_PAGE_SIZES.map((size) => ({
                                value: String(size),
                                label: String(size),
                            }))}
                        />
                    </div>

                    {pageCount > 1 ? (
                        <nav aria-label="Reports pages" className="flex items-center gap-1.5">
                            <button
                                type="button"
                                className={`${PAGE_BTN_CLASSES} ${PAGE_IDLE_CLASSES} px-0`}
                                disabled={page <= 1}
                                onClick={() => onPageChange(page - 1)}
                                aria-label="Previous page"
                            >
                                <i
                                    className="fa-solid fa-chevron-left text-[12px]"
                                    aria-hidden="true"
                                ></i>
                            </button>
                            {pageItems(page, pageCount).map((item, index) =>
                                item === 'gap' ? (
                                    <span
                                        key={`gap-${index}`}
                                        aria-hidden="true"
                                        className="px-1 text-[13px] text-[#888]"
                                    >
                                        …
                                    </span>
                                ) : (
                                    <button
                                        key={item}
                                        type="button"
                                        onClick={() => onPageChange(item)}
                                        aria-current={item === page ? 'page' : undefined}
                                        aria-label={`Page ${item}`}
                                        className={`${PAGE_BTN_CLASSES} ${
                                            item === page
                                                ? PAGE_ACTIVE_CLASSES
                                                : PAGE_IDLE_CLASSES
                                        } px-2`}
                                    >
                                        {item}
                                    </button>
                                ),
                            )}
                            <button
                                type="button"
                                className={`${PAGE_BTN_CLASSES} ${PAGE_IDLE_CLASSES} px-0`}
                                disabled={page >= pageCount}
                                onClick={() => onPageChange(page + 1)}
                                aria-label="Next page"
                            >
                                <i
                                    className="fa-solid fa-chevron-right text-[12px]"
                                    aria-hidden="true"
                                ></i>
                            </button>
                        </nav>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}
