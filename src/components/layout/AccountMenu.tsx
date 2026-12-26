import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { USER_GUIDE_URL } from '../../links';

interface AccountMenuProps {
    collapsed: boolean;
    drawerOpen?: boolean;
}

const MENU_ITEM_CLASSES =
    'flex min-h-11 cursor-pointer items-center gap-[10px] rounded-[10px] border-none bg-transparent p-[10px_12px] text-left text-[13px] text-[#ddd] transition duration-200 hover:bg-white/6 hover:text-white disabled:cursor-wait disabled:opacity-65';

function initialsOf(name: string): string {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}

export default function AccountMenu({
    collapsed,
    drawerOpen = false,
}: AccountMenuProps) {
    const navigate = useNavigate();
    const { user, logout } = useAuth();
    const sectionRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const drawerWasOpenRef = useRef(false);
    const [open, setOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [logoutError, setLogoutError] = useState<string | null>(null);
    const [menuStyle, setMenuStyle] = useState<CSSProperties>({});

    function positionMenu() {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const compactRail =
            collapsed && window.matchMedia('(min-width: 900px)').matches;
        const maxAvailable = Math.max(160, window.innerWidth - 16);
        const menuWidth = Math.min(Math.max(rect.width, 210), maxAvailable);
        const style: CSSProperties = {
            width: `${menuWidth}px`,
        };
        if (compactRail) {
            style.left = `${rect.right + 12}px`;
            style.bottom = `${Math.max(8, window.innerHeight - rect.bottom)}px`;
        } else {
            const preferredLeft = rect.left;
            const maxLeft = Math.max(8, window.innerWidth - menuWidth - 8);
            style.left = `${Math.min(Math.max(8, preferredLeft), maxLeft)}px`;
            style.bottom = `${Math.max(8, window.innerHeight - rect.top + 8)}px`;
        }
        setMenuStyle(style);
    }

    function toggleOpen() {
        const next = !open;
        if (next) {
            setLogoutError(null);
            positionMenu();
        }
        setOpen(next);
    }

    useEffect(() => {
        function onDocumentClick(e: MouseEvent) {
            const target = e.target as Node;
            if (
                sectionRef.current?.contains(target) ||
                menuRef.current?.contains(target)
            ) {
                return;
            }
            setOpen(false);
        }
        function onResize() {
            setOpen(false);
            setLogoutError(null);
        }
        document.addEventListener('click', onDocumentClick);
        window.addEventListener('resize', onResize);
        return () => {
            document.removeEventListener('click', onDocumentClick);
            window.removeEventListener('resize', onResize);
        };
    }, []);

    // Escape closes the account menu first (capture phase) so an open mobile
    // drawer stays open instead of losing its menu as an orphaned portal.
    useEffect(() => {
        if (!open) return;
        const onKeyDownCapture = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            setOpen(false);
            triggerRef.current?.focus();
        };
        document.addEventListener('keydown', onKeyDownCapture, true);
        return () => document.removeEventListener('keydown', onKeyDownCapture, true);
    }, [open]);

    // Closing the mobile drawer must always close its portaled account menu.
    useEffect(() => {
        if (drawerOpen) {
            drawerWasOpenRef.current = true;
            return;
        }
        if (!drawerWasOpenRef.current) return;
        drawerWasOpenRef.current = false;
        setOpen(false);
        setLogoutError(null);
    }, [drawerOpen]);

    // Move focus into the menu when it opens, and back to Log Out after a
    // failed attempt so retry is immediately available.
    useEffect(() => {
        if (!open || loggingOut) return;
        const frame = window.requestAnimationFrame(() => {
            const target = logoutError
                ? menuRef.current?.querySelector<HTMLElement>('#logoutBtn')
                : menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
            target?.focus();
        });
        return () => window.cancelAnimationFrame(frame);
    }, [open, loggingOut, logoutError]);

    async function handleLogout() {
        if (loggingOut) return;
        setLoggingOut(true);
        setLogoutError(null);
        try {
            await logout();
            setOpen(false);
            navigate('/login', { replace: true });
        } catch {
            setLogoutError('Could not log out. Check your connection and try again.');
        } finally {
            setLoggingOut(false);
        }
    }

    return (
        <div
            className={`account-section relative ${open ? 'open' : ''}`}
            ref={sectionRef}
        >
            <button
                type="button"
                id="accountMenuTrigger"
                className="account-trigger flex w-full cursor-pointer items-center gap-3 rounded-[16px] border border-white/8 bg-white/[.04] p-[9px] text-white transition-all duration-[.35s] hover:bg-white/8"
                ref={triggerRef}
                onClick={toggleOpen}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? 'account-menu' : undefined}
                aria-label={
                    collapsed
                        ? `Account: ${user?.name ?? 'Guest'}`
                        : undefined
                }
            >
                <div className="account-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange to-primary text-[12.5px] font-bold text-[#181a20]">
                    {user ? initialsOf(user.name) : '?'}
                </div>
                <div className="account-info min-w-0 flex-1 text-left">
                    <strong className="block truncate text-[13px] font-semibold">
                        {user?.name ?? 'Guest'}
                    </strong>
                    <span className="block truncate text-[12px] text-[#888]">
                        {user?.role ?? 'Not signed in'}
                    </span>
                </div>
                <i className="fa-solid fa-chevron-up account-chevron shrink-0 text-[12px] text-[#888] transition duration-200 ease-in-out"></i>
            </button>

            <div className="nav-tooltip" role="tooltip">
                {user?.name ? `Account: ${user.name}` : 'Account'}
            </div>

            {createPortal(
                <div
                    ref={menuRef}
                    id="account-menu"
                    className={`account-menu invisible fixed z-[999] flex flex-col gap-0.5 rounded-[14px] border border-white/10 bg-[#101010] p-[6px] opacity-0 shadow-[0_16px_40px_rgba(0,0,0,.55)] transition duration-200 ${open ? 'open' : ''}`}
                    style={menuStyle}
                    role="menu"
                    aria-labelledby="accountMenuTrigger"
                    aria-busy={loggingOut || undefined}
                    onKeyDown={(event) => {
                        if (event.key === 'Tab') {
                            event.preventDefault();
                            event.stopPropagation();
                            setOpen(false);
                            triggerRef.current?.focus();
                            return;
                        }
                        if (
                            event.key === 'ArrowDown' ||
                            event.key === 'ArrowUp' ||
                            event.key === 'Home' ||
                            event.key === 'End'
                        ) {
                            event.preventDefault();
                            const items = Array.from(
                                menuRef.current?.querySelectorAll<HTMLElement>(
                                    '[role="menuitem"]:not([disabled])',
                                ) ?? [],
                            );
                            if (items.length === 0) return;
                            const current = items.indexOf(
                                document.activeElement as HTMLElement,
                            );
                            let next = 0;
                            if (event.key === 'ArrowDown') {
                                next = (current + 1 + items.length) % items.length;
                            } else if (event.key === 'ArrowUp') {
                                next =
                                    (current - 1 + items.length) % items.length;
                            } else if (event.key === 'End') {
                                next = items.length - 1;
                            }
                            items[next]?.focus();
                        }
                    }}
                >
                    <a
                        href={USER_GUIDE_URL}
                        target="_blank"
                        rel="noreferrer"
                        role="menuitem"
                        aria-label="User Guide (opens in a new tab)"
                        title="User Guide (opens in a new tab)"
                        className={`${MENU_ITEM_CLASSES} w-full no-underline`}
                    >
                        <i
                            className="fa-solid fa-book-open w-4 text-center text-[13px]"
                            aria-hidden="true"
                        ></i>
                        <span className="flex-1">User Guide</span>
                        <i
                            className="fa-solid fa-arrow-up-right-from-square text-[11px] opacity-70"
                            aria-hidden="true"
                        ></i>
                    </a>
                    <div
                        role="separator"
                        className="my-0.5 border-t border-white/8"
                    />
                    {logoutError ? (
                        <p
                            role="alert"
                            className="mx-1 mb-1 rounded-[8px] border border-[rgba(255,45,85,.25)] bg-[rgba(255,45,85,.08)] px-2 py-1.5 text-[12px] leading-snug text-[#ff7a94]"
                        >
                            {logoutError}
                        </p>
                    ) : null}
                    <button
                        type="button"
                        id="logoutBtn"
                        role="menuitem"
                        className={`${MENU_ITEM_CLASSES} account-menu-item danger`}
                        onClick={handleLogout}
                        disabled={loggingOut}
                    >
                        <i
                            className={`fa-solid ${
                                loggingOut
                                    ? 'fa-spinner fa-spin'
                                    : 'fa-right-from-bracket'
                            } w-4 text-center text-[13px]`}
                            aria-hidden="true"
                        ></i>
                        {loggingOut
                            ? 'Logging Out…'
                            : logoutError
                              ? 'Try Log Out Again'
                              : 'Log Out'}
                    </button>
                </div>,
                document.body,
            )}
        </div>
    );
}
