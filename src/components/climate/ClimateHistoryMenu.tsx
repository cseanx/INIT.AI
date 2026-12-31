import {
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { ClimateThreadSummary } from '../../types/climate';

interface ClimateHistoryMenuProps {
    threads: ClimateThreadSummary[];
    activeThreadId: number | null;
    loading: boolean;
    error: string | null;
    busy: boolean;
    disabled?: boolean;
    onRetry: () => void;
    onSelect: (id: number) => void;
    onDelete: (id: number) => Promise<void>;
}

function formatThreadTime(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    try {
        return new Intl.DateTimeFormat(undefined, {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
        }).format(date);
    } catch {
        return date.toLocaleDateString();
    }
}

/**
 * Persisted Climate Intelligence conversation switcher. Rendered in a portal
 * so the glass card's overflow:hidden never clips the list.
 */
export default function ClimateHistoryMenu({
    threads,
    activeThreadId,
    loading,
    error,
    busy,
    disabled = false,
    onRetry,
    onSelect,
    onDelete,
}: ClimateHistoryMenuProps) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState<{ top: number; left: number } | null>(
        null,
    );
    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const focusedRef = useRef(false);
    const panelId = useId();

    function closeMenu(restoreFocus = false) {
        setOpen(false);
        setConfirmDeleteId(null);
        setActionError(null);
        if (restoreFocus) triggerRef.current?.focus();
    }

    useLayoutEffect(() => {
        if (!open) return;
        const update = () => {
            const trigger = triggerRef.current;
            if (!trigger) return;
            const rect = trigger.getBoundingClientRect();
            const panel = panelRef.current;
            const width = panel?.offsetWidth ?? 340;
            const height = panel?.offsetHeight ?? 320;
            let left = rect.right - width;
            left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
            let top = rect.bottom + 8;
            if (top + height > window.innerHeight - 8) {
                top = Math.max(8, rect.top - height - 8);
            }
            setPosition({ top, left });
        };
        update();
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        return () => {
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
        };
    }, [
        open,
        threads.length,
        loading,
        error,
        confirmDeleteId,
        actionError,
    ]);

    useEffect(() => {
        if (!open) {
            focusedRef.current = false;
            return;
        }
        if (position && !focusedRef.current) {
            focusedRef.current = true;
            panelRef.current?.focus({ preventScroll: true });
        }
    }, [open, position]);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (!target) return;
            if (
                triggerRef.current?.contains(target) ||
                panelRef.current?.contains(target)
            ) {
                return;
            }
            setOpen(false);
            setConfirmDeleteId(null);
            setActionError(null);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                setConfirmDeleteId(null);
                setActionError(null);
                triggerRef.current?.focus();
            }
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    async function handleDelete(threadId: number) {
        setDeletingId(threadId);
        setActionError(null);
        try {
            await onDelete(threadId);
            setConfirmDeleteId(null);
        } catch (err) {
            setActionError(
                err instanceof Error
                    ? err.message
                    : 'Could not delete the conversation.',
            );
        } finally {
            setDeletingId(null);
        }
    }

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                disabled={disabled}
                onClick={() => {
                    if (disabled) return;
                    setPosition(null);
                    setActionError(null);
                    setOpen((value) => !value);
                }}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                aria-label={`Chat history: ${threads.length} saved ${
                    threads.length === 1 ? 'conversation' : 'conversations'
                }`}
                aria-busy={busy}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[.04] px-2.5 py-1 text-[12px] font-semibold text-[#aaa] transition hover:bg-white/8 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50 min-[900px]:min-h-[28px]"
            >
                <i
                    className={`fa-solid ${
                        busy ? 'fa-spinner fa-spin' : 'fa-clock-rotate-left'
                    } text-[11px]`}
                    aria-hidden="true"
                ></i>
                History
                {threads.length > 0 ? (
                    <span className="tabular-nums text-[#888]">
                        {threads.length}
                    </span>
                ) : null}
            </button>
            {open
                ? createPortal(
                      <div
                          ref={panelRef}
                          id={panelId}
                          role="dialog"
                          aria-label="Chat history"
                          tabIndex={-1}
                          style={
                              position
                                  ? { top: position.top, left: position.left }
                                  : { top: 0, left: 0, visibility: 'hidden' }
                          }
                          className="info-popover fixed z-[120] flex max-h-[min(440px,calc(100vh-2rem))] w-[min(340px,calc(100vw-1.5rem))] flex-col rounded-[14px] border border-white/10 bg-[#101010]/98 p-2 shadow-[0_16px_40px_rgba(0,0,0,.55)] outline-none backdrop-blur-2xl"
                      >
                          <div className="flex items-start justify-between gap-3 px-2 pb-1.5 pt-1">
                              <div className="min-w-0">
                                  <p className="text-[13px] font-semibold text-white">
                                      Chat history
                                  </p>
                                  <p className="mt-0.5 text-[12px] leading-snug text-[#888]">
                                      Saved conversations for this city
                                  </p>
                              </div>
                              <button
                                  type="button"
                                  onClick={() => closeMenu(true)}
                                  aria-label="Close chat history"
                                  className="-m-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#999] transition hover:bg-white/8 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:m-0 min-[900px]:h-7 min-[900px]:w-7"
                              >
                                  <i
                                      className="fa-solid fa-xmark text-[12px]"
                                      aria-hidden="true"
                                  ></i>
                              </button>
                          </div>

                          {actionError || error ? (
                              <div
                                  role="alert"
                                  className="mb-1.5 flex flex-wrap items-center gap-2 rounded-[10px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] px-2.5 py-2 text-[12px] leading-snug text-[#ff7a94]"
                              >
                                  <span className="min-w-0 flex-1">
                                      {actionError ??
                                          error ??
                                          'Could not load chat history.'}
                                  </span>
                                  {actionError ? null : (
                                      <button
                                          type="button"
                                          onClick={onRetry}
                                          className="inline-flex min-h-11 cursor-pointer items-center rounded-[8px] border border-current bg-transparent px-2.5 text-[12px] font-semibold transition hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[32px]"
                                      >
                                          Try again
                                      </button>
                                  )}
                              </div>
                          ) : null}

                          {loading && threads.length === 0 ? (
                              <div
                                  role="status"
                                  aria-label="Loading saved conversations"
                                  className="flex flex-col gap-2 p-1 motion-safe:animate-pulse motion-reduce:animate-none"
                              >
                                  {[0, 1, 2].map((index) => (
                                      <div
                                          key={index}
                                          className="flex min-h-[52px] flex-col justify-center gap-2 rounded-[10px] bg-white/[.03] px-2.5"
                                      >
                                          <div className="h-[11px] w-[78%] rounded-full bg-white/[.08]" />
                                          <div className="h-[10px] w-[46%] rounded-full bg-white/[.05]" />
                                      </div>
                                  ))}
                              </div>
                          ) : threads.length === 0 ? (
                              error ? null : (
                                  <p className="px-2.5 py-4 text-[12.5px] leading-relaxed text-[#999]">
                                      No saved conversations for this city yet.
                                      Ask a question and it will appear here.
                                  </p>
                              )
                          ) : (
                              <ul className="inspector-scroll flex min-h-0 flex-col gap-1 overflow-y-auto p-0.5">
                                  {threads.map((thread) => {
                                      const isActive =
                                          thread.id === activeThreadId;
                                      return (
                                          <li
                                              key={thread.id}
                                              className={`rounded-[10px] ${
                                                  isActive
                                                      ? 'bg-white/[.07]'
                                                      : ''
                                              }`}
                                          >
                                              {confirmDeleteId === thread.id ? (
                                                  <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-[rgba(255,45,85,.3)] bg-[rgba(255,45,85,.08)] px-2.5 py-2">
                                                      <span className="min-w-0 flex-1 text-[12px] leading-snug text-[#ddd]">
                                                          Delete “{thread.title}”?
                                                      </span>
                                                      <div className="flex items-center gap-1">
                                                          <button
                                                              type="button"
                                                              onClick={() =>
                                                                  setConfirmDeleteId(
                                                                      null,
                                                                  )
                                                              }
                                                              disabled={
                                                                  deletingId ===
                                                                  thread.id
                                                              }
                                                              className="inline-flex min-h-11 cursor-pointer items-center rounded-[8px] px-2.5 text-[12px] font-medium text-[#ccc] transition hover:bg-white/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50 min-[900px]:min-h-[32px]"
                                                          >
                                                              Cancel
                                                          </button>
                                                          <button
                                                              type="button"
                                                              onClick={() =>
                                                                  void handleDelete(
                                                                      thread.id,
                                                                  )
                                                              }
                                                              disabled={
                                                                  deletingId ===
                                                                  thread.id
                                                              }
                                                              className="inline-flex min-h-11 cursor-pointer items-center rounded-[8px] bg-[rgba(255,45,85,.18)] px-2.5 text-[12px] font-semibold text-[#ff7a94] transition hover:bg-[rgba(255,45,85,.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50 min-[900px]:min-h-[32px]"
                                                          >
                                                              {deletingId ===
                                                              thread.id
                                                                  ? 'Deleting…'
                                                                  : 'Delete'}
                                                          </button>
                                                      </div>
                                                  </div>
                                              ) : (
                                                  <div className="flex items-stretch gap-1 rounded-[10px]">
                                                      <button
                                                          type="button"
                                                          onClick={() => {
                                                              setOpen(false);
                                                              setConfirmDeleteId(
                                                                  null,
                                                              );
                                                              setActionError(
                                                                  null,
                                                              );
                                                              onSelect(thread.id);
                                                          }}
                                                          aria-current={
                                                              isActive
                                                                  ? 'true'
                                                                  : undefined
                                                          }
                                                          className={`flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col justify-center rounded-[10px] px-2.5 py-2 text-left transition hover:bg-white/[.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[48px] ${isActive ? 'is-chosen' : ''}`}
                                                      >
                                                          <span className="truncate text-[12.5px] font-medium text-white">
                                                              {thread.title}
                                                          </span>
                                                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#888]">
                                                              <span>
                                                                  {
                                                                      thread.turnCount
                                                                  }{' '}
                                                                  {thread.turnCount ===
                                                                  1
                                                                      ? 'exchange'
                                                                      : 'exchanges'}
                                                              </span>
                                                              {formatThreadTime(
                                                                  thread.updatedAt,
                                                              ) ? (
                                                                  <>
                                                                      <span aria-hidden="true">
                                                                          ·
                                                                      </span>
                                                                      <span>
                                                                          {formatThreadTime(
                                                                              thread.updatedAt,
                                                                          )}
                                                                      </span>
                                                                  </>
                                                              ) : null}
                                                          </span>
                                                      </button>
                                                      <button
                                                          type="button"
                                                          onClick={() => {
                                                              setActionError(
                                                                  null,
                                                              );
                                                              setConfirmDeleteId(
                                                                  thread.id,
                                                              );
                                                          }}
                                                          aria-label={`Delete conversation: ${thread.title}`}
                                                          className="flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] text-[#888] transition hover:bg-white/[.06] hover:text-[#ff7a94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:w-9"
                                                      >
                                                          <i
                                                              className="fa-solid fa-trash-can text-[12px]"
                                                              aria-hidden="true"
                                                          ></i>
                                                      </button>
                                                  </div>
                                              )}
                                          </li>
                                      );
                                  })}
                              </ul>
                          )}
                      </div>,
                      document.body,
                  )
                : null}
        </>
    );
}
