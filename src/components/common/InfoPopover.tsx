import {
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

interface InfoPopoverProps {
    /** Accessible name for the trigger; must include visible text when present. */
    label: string;
    title?: string;
    children: ReactNode;
    /** Optional visible trigger text; otherwise renders an info icon button. */
    triggerText?: string;
    triggerClassName?: string;
    /** Semantic tone for text triggers; ignored for icon-only triggers. */
    tone?: 'default' | 'success' | 'warning';
    align?: 'start' | 'end';
}

/**
 * Accessible info disclosure used at first use for definitions and caveats.
 * Renders its panel in a portal so glass cards with overflow:hidden never clip it.
 */
export default function InfoPopover({
    label,
    title,
    children,
    triggerText,
    triggerClassName = '',
    tone = 'default',
    align = 'start',
}: InfoPopoverProps) {
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState<{ top: number; left: number } | null>(
        null,
    );
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const focusedRef = useRef(false);
    const panelId = useId();

    useLayoutEffect(() => {
        if (!open) return;
        const update = () => {
            const trigger = triggerRef.current;
            if (!trigger) return;
            const rect = trigger.getBoundingClientRect();
            const panel = panelRef.current;
            const width = panel?.offsetWidth ?? 300;
            const height = panel?.offsetHeight ?? 140;
            let left = align === 'end' ? rect.right - width : rect.left;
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
    }, [open, align]);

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
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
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

    const toneClasses =
        tone === 'success'
            ? 'border-mint/30 bg-mint/10 text-mint hover:bg-mint/20'
            : tone === 'warning'
              ? 'border-[#ffb03a]/30 bg-[#ffb03a]/10 text-[#ffb03a] hover:bg-[#ffb03a]/20'
              : 'border-white/10 bg-white/[.04] text-[#aaa] hover:bg-white/8 hover:text-white';
    const baseTrigger = triggerText
        ? `inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:min-h-[28px] ${toneClasses}`
        : 'inline-flex -m-[10px] h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#888] transition duration-150 hover:bg-white/8 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 min-[900px]:m-0 min-[900px]:h-6 min-[900px]:w-6';

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                aria-label={label}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                onClick={() => setOpen((value) => !value)}
                className={`${baseTrigger} ${triggerClassName}`}
            >
                {triggerText ? <span>{triggerText}</span> : null}
                <i
                    className="fa-solid fa-circle-info text-[11px]"
                    aria-hidden="true"
                ></i>
            </button>
            {open
                ? createPortal(
                      <div
                          ref={panelRef}
                          id={panelId}
                          role="dialog"
                          aria-label={title ?? label}
                          tabIndex={-1}
                          style={
                              position
                                  ? { top: position.top, left: position.left }
                                  : { top: 0, left: 0, visibility: 'hidden' }
                          }
                          className="info-popover fixed z-[120] w-[min(300px,calc(100vw-1.5rem))] rounded-[14px] border border-white/10 bg-[#101010]/98 p-3 shadow-[0_16px_40px_rgba(0,0,0,.55)] outline-none backdrop-blur-2xl"
                      >
                          {title ? (
                              <p className="mb-1.5 text-[12.5px] font-semibold text-white">
                                  {title}
                              </p>
                          ) : null}
                          <div className="text-[12.5px] leading-relaxed text-[#ccc]">
                              {children}
                          </div>
                      </div>,
                      document.body,
                  )
                : null}
        </>
    );
}
