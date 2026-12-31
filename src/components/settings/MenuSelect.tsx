import {
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { filterOptions, type MenuSelectOption } from '../../utils/menuOptions';

export type { MenuSelectOption };

interface MenuSelectProps {
    value: string;
    options: MenuSelectOption[];
    onChange: (value: string) => void;
    ariaLabel?: string;
    id?: string;
    disabled?: boolean;
    placeholder?: string;
    /** Replaces the default trigger style so a form can match its inputs. */
    triggerClassName?: string;
    searchPlaceholder?: string;
    describedBy?: string;
    title?: string;
    /** Classes for the wrapper, when the trigger sits in a flex row. */
    className?: string;
    /** Extra classes for the popover, e.g. `keep-dark` over the map. */
    menuClassName?: string;
}

/** Lists longer than this get a search box. */
const SEARCH_THRESHOLD = 8;
const MENU_MAX_HEIGHT = 360;
const GAP = 6;
const EDGE = 12;
/** Compact triggers still get a readable menu. */
const MENU_MIN_WIDTH = 180;

const TRIGGER_CLASSES =
    'flex w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-white/10 bg-white/[.04] p-[13px_16px] text-left text-sm text-white outline-none transition duration-200 focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.15)] disabled:cursor-not-allowed disabled:opacity-50';

const OPTION_CLASSES =
    'flex min-h-11 w-full shrink-0 cursor-pointer items-center justify-between gap-3 rounded-[10px] border-none bg-transparent px-3 py-2 text-left text-[13px] text-[#ddd]';

/** Custom dropdown that matches the app's dark glass UI (native <select>
 *  popups are browser-styled and cannot be themed). The popover renders in
 *  a portal with fixed positioning so sibling cards — which form their own
 *  stacking contexts via backdrop-blur — can never paint over / clip it. */
export default function MenuSelect({
    value,
    options,
    onChange,
    ariaLabel,
    id,
    disabled,
    placeholder,
    triggerClassName,
    searchPlaceholder = 'Search',
    describedBy,
    title,
    className,
    menuClassName = '',
}: MenuSelectProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
    const listId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const searchable = options.length > SEARCH_THRESHOLD;
    const shown = filterOptions(options, query);
    const activeIndex = Math.min(active, shown.length - 1);
    const activeId = activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined;
    const matches = shown.filter((option) => !option.pinned).length;
    const selected = options.find((o) => o.value === value);
    const valueText = selected?.label ?? (value || placeholder || '');

    function positionMenu() {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const below = window.innerHeight - rect.bottom - GAP - EDGE;
        const above = rect.top - GAP - EDGE;
        const upward = below < Math.min(MENU_MAX_HEIGHT, 240) && above > below;
        // A narrow trigger's label would clip once the check mark sits beside it.
        const room = rect.width < 320 ? rect.width + 32 : rect.width;
        const width = Math.min(
            Math.max(room, MENU_MIN_WIDTH),
            window.innerWidth - EDGE * 2,
        );
        setMenuStyle({
            width: `${width}px`,
            left: `${Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE))}px`,
            maxHeight: `${Math.min(MENU_MAX_HEIGHT, upward ? above : below)}px`,
            ...(upward
                ? { bottom: `${window.innerHeight - rect.top + GAP}px` }
                : { top: `${rect.bottom + GAP}px` }),
        });
    }

    function openMenu() {
        setQuery('');
        setActive(Math.max(0, options.findIndex((o) => o.value === value)));
        positionMenu();
        setOpen(true);
    }

    function closeMenu() {
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
    }

    function choose(option: MenuSelectOption) {
        if (option.disabled) return;
        onChange(option.value);
        closeMenu();
    }

    useEffect(() => {
        if (!open) return;
        function onPointerDown(event: PointerEvent) {
            const target = event.target as Node;
            if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
            setOpen(false);
        }
        document.addEventListener('pointerdown', onPointerDown);
        // Follow the trigger rather than closing: a phone keyboard scrolls the
        // page as soon as the search box takes focus.
        window.addEventListener('scroll', positionMenu, true);
        window.addEventListener('resize', positionMenu);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('scroll', positionMenu, true);
            window.removeEventListener('resize', positionMenu);
        };
    }, [open]);

    useLayoutEffect(() => {
        if (open) (searchRef.current ?? listRef.current)?.focus({ preventScroll: true });
    }, [open]);

    useLayoutEffect(() => {
        const list = listRef.current;
        const row = activeId ? document.getElementById(activeId) : null;
        if (!open || !list || !row) return;
        // Scroll only the list, never the page behind it.
        if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
        else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
            list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
        }
    }, [open, activeId]);

    function onMenuKeyDown(event: ReactKeyboardEvent) {
        const last = shown.length - 1;
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
        } else if (event.key === 'Tab') {
            closeMenu();
        } else if (event.key === 'Enter' || (event.key === ' ' && !searchable)) {
            event.preventDefault();
            if (shown[activeIndex]) choose(shown[activeIndex]);
        } else if (last >= 0 && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            let next = activeIndex;
            for (let moved = 0; moved < shown.length; moved++) {
                next = (next + step + shown.length) % shown.length;
                if (!shown[next].disabled) break;
            }
            setActive(next);
        } else if (!searchable && (event.key === 'Home' || event.key === 'End')) {
            event.preventDefault();
            const enabled = shown.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
            setActive(enabled[event.key === 'Home' ? 0 : enabled.length - 1] ?? 0);
        }
    }

    return (
        <div className={`relative min-w-0 ${className ?? ''}`}>
            <button
                ref={triggerRef}
                id={id}
                type="button"
                disabled={disabled}
                className={triggerClassName ?? TRIGGER_CLASSES}
                onClick={() => (open ? setOpen(false) : openMenu())}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                        event.preventDefault();
                        openMenu();
                    }
                }}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-describedby={describedBy}
                title={title}
                aria-label={ariaLabel ? `${ariaLabel}: ${valueText}` : undefined}
            >
                <span className={`min-w-0 truncate ${selected || value ? '' : 'text-[#999]'}`}>
                    {valueText}
                </span>
                <i
                    className={`fa-solid fa-chevron-down shrink-0 text-[12px] text-[#888] transition-transform duration-200 ${
                        open ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                ></i>
            </button>
            {open
                ? createPortal(
                      <div
                          ref={menuRef}
                          onKeyDown={onMenuKeyDown}
                          className={`menu-select-menu fixed z-[999] flex flex-col gap-1 rounded-[14px] border border-white/10 bg-[#101010] p-[6px] shadow-[0_16px_40px_rgba(0,0,0,.55)] ${menuClassName}`}
                          style={menuStyle}
                      >
                          {searchable ? (
                              <input
                                  ref={searchRef}
                                  type="text"
                                  value={query}
                                  onChange={(event) => {
                                      const next = event.target.value;
                                      setQuery(next);
                                      // Land on the first real match, past any pinned row.
                                      const results = filterOptions(options, next);
                                      const first = results.findIndex((o) => !o.pinned);
                                      setActive(next.trim() ? Math.max(0, first) : 0);
                                  }}
                                  role="combobox"
                                  aria-expanded="true"
                                  aria-controls={listId}
                                  aria-autocomplete="list"
                                  aria-activedescendant={activeId}
                                  aria-label={searchPlaceholder}
                                  placeholder={searchPlaceholder}
                                  autoComplete="off"
                                  spellCheck={false}
                                  className="min-h-11 w-full shrink-0 rounded-[10px] border border-white/10 bg-white/[.04] px-3 text-[13px] text-white outline-none placeholder:text-[#999]"
                              />
                          ) : null}
                          <div
                              ref={listRef}
                              id={listId}
                              role="listbox"
                              aria-label={ariaLabel}
                              aria-activedescendant={searchable ? undefined : activeId}
                              tabIndex={-1}
                              className="relative flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain outline-none! [scrollbar-color:rgba(128,128,128,.45)_transparent] [scrollbar-width:thin]"
                          >
                              {shown.map((option, index) => {
                                  const isSelected = option.value === value;
                                  return (
                                      <button
                                          key={option.value}
                                          id={`${listId}-${index}`}
                                          type="button"
                                          role="option"
                                          tabIndex={-1}
                                          aria-selected={isSelected}
                                          aria-disabled={option.disabled}
                                          className={`${OPTION_CLASSES} ${option.disabled ? 'cursor-default! opacity-45' : isSelected ? 'is-chosen' : index === activeIndex ? 'bg-white/8' : ''}`}
                                          onPointerMove={() => setActive(index)}
                                          onClick={() => choose(option)}
                                      >
                                          <span className="flex min-w-0 flex-col">
                                              <span className="truncate">{option.label}</span>
                                              {option.description ? (
                                                  <span className="truncate text-[12px] text-[#999]">
                                                      {option.description}
                                                  </span>
                                              ) : null}
                                          </span>
                                          {isSelected ? (
                                              <i
                                                  className="fa-solid fa-check shrink-0 text-[12px] text-accent"
                                                  aria-hidden="true"
                                              ></i>
                                          ) : null}
                                      </button>
                                  );
                              })}
                          </div>
                          {searchable ? (
                              <p role="status" className="shrink-0 px-3 pb-0.5 text-[11px] text-[#999]">
                                  {query.trim()
                                      ? matches
                                          ? `${matches} ${matches === 1 ? 'match' : 'matches'}`
                                          : 'No matches. Try fewer letters.'
                                      : `${matches} to choose from`}
                              </p>
                          ) : null}
                      </div>,
                      // Only the fullscreen element paints while one is active.
                      document.fullscreenElement ?? document.body,
                  )
                : null}
        </div>
    );
}
