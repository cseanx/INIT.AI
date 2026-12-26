import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';

interface AccountMenuProps {
    collapsed: boolean;
}

const MENU_ITEM_CLASSES =
    'flex cursor-pointer items-center gap-[10px] rounded-[10px] border-none bg-transparent p-[10px_12px] text-left text-[13px] text-[#ddd] transition duration-200 hover:bg-white/6 hover:text-white';

function initialsOf(name: string): string {
    return name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('');
}

export default function AccountMenu({ collapsed }: AccountMenuProps) {
    const navigate = useNavigate();
    const { user, logout } = useAuth();
    const sectionRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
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
        if (next) positionMenu();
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
        }
        document.addEventListener('click', onDocumentClick);
        window.addEventListener('resize', onResize);
        return () => {
            document.removeEventListener('click', onDocumentClick);
            window.removeEventListener('resize', onResize);
        };
    }, []);

    async function handleLogout() {
        setOpen(false);
        await logout();
        navigate('/login', { replace: true });
    }

    return (
        <div
            className={`account-section relative ${open ? 'open' : ''}`}
            ref={sectionRef}
        >
            <button
                type="button"
                className="account-trigger flex w-full cursor-pointer items-center gap-3 rounded-[16px] border border-white/8 bg-white/[.04] p-[9px] text-white transition-all duration-[.35s] hover:bg-white/8"
                ref={triggerRef}
                onClick={toggleOpen}
                aria-haspopup="menu"
                aria-expanded={open}
                title={collapsed ? (user?.name ?? 'Account') : undefined}
            >
                <div className="account-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange to-primary text-[12.5px] font-bold">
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
                Account
            </div>

            {createPortal(
                <div
                    ref={menuRef}
                    className={`account-menu invisible fixed z-[999] flex translate-y-[6px] flex-col gap-0.5 rounded-[14px] border border-white/10 bg-[#101010] p-[6px] opacity-0 shadow-[0_16px_40px_rgba(0,0,0,.55)] transition duration-200 ${open ? 'open' : ''}`}
                    style={menuStyle}
                    role="menu"
                >
                    <button
                        type="button"
                        id="logoutBtn"
                        className={`${MENU_ITEM_CLASSES} danger`}
                        onClick={handleLogout}
                    >
                        <i className="fa-solid fa-right-from-bracket w-4 text-center text-[13px]"></i>
                        Log Out
                    </button>
                </div>,
                document.body,
            )}
        </div>
    );
}
