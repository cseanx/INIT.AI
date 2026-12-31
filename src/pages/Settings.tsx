import { useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Page from '../components/layout/Page';
import PanelHead from '../components/common/PanelHead';
import Card from '../components/common/Card';
import { FormSkeleton } from '../components/common/Skeleton';
import Switch from '../components/settings/Switch';
import ThemePicker from '../components/settings/ThemePicker';
import WalletLinkCard from '../components/wallets/WalletLinkCard';
import { usePreferences } from '../preferences/PreferencesContext';
import { useAuth } from '../auth/AuthContext';
import { USER_GUIDE_URL } from '../links';
import { ApiError, api } from '../services/api';
import {
    DATASET_OPTIONS,
    REQUIRED_SECTIONS,
    REPORT_TYPES,
    SECTION_OPTIONS,
    withRequiredSections,
} from '../reports/reportService';
import type {
    DefaultLanding,
    HeatmapCadencePreference,
    HeatmapLayerPreference,
    HeatmapPassPreference,
    ReportDatasetKey,
    ReportSectionKey,
    ReportType,
    VisualEffectsPreference,
} from '../types';

const API_DOCS_URL = 'https://api.initai.site/docs';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const LABEL_CLASSES = 'text-[13px] text-[#bbb]';
const HELPER_CLASSES = 'text-[12px] leading-relaxed text-[#888]';
const FIELD_CLASSES =
    'w-full rounded-[14px] border border-white/10 bg-white/[.04] px-4 py-[13px] text-[16px] text-white outline-none transition duration-200 focus:border-primary focus:shadow-[0_0_0_3px_rgba(var(--accent-glow),.16)] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm';
const PRIMARY_BTN_CLASSES =
    'primary-cta flex min-h-11 w-auto cursor-pointer items-center justify-center gap-2 rounded-[14px] border-none px-5 py-[11px] text-[13px] font-semibold text-white shadow-[0_10px_30px_rgba(var(--accent-glow),.3)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(var(--accent-glow),.42)] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0';
const SECONDARY_BTN_CLASSES =
    'inline-flex min-h-11 w-auto cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-white/12 bg-white/[.04] px-4 py-[11px] text-[13px] font-semibold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-55';
const CHIP_CLASSES =
    'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-[12.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60';
const CHIP_ACTIVE_CLASSES = 'is-chosen border-primary/40 text-white';
const CHIP_INACTIVE_CLASSES =
    'border-white/10 bg-white/[.03] text-[#ccc] hover:bg-white/8 hover:text-white';

const TABS = [
    { id: 'account', label: 'Account', icon: 'fa-user', group: 'Account' },
    {
        id: 'security',
        label: 'Sign-in & security',
        icon: 'fa-shield-halved',
        group: 'Account',
    },
    { id: 'wallet', label: 'Stellar Wallet', icon: 'fa-wallet', group: 'Account' },
    { id: 'workspace', label: 'Workspace', icon: 'fa-sliders', group: 'Workspace' },
    {
        id: 'appearance',
        label: 'Appearance & help',
        icon: 'fa-circle-half-stroke',
        group: 'Workspace',
    },
] as const;

const TAB_GROUPS = ['Account', 'Workspace'] as const;
type SettingsTab = (typeof TABS)[number]['id'];
const TAB_IDS = new Set<string>(TABS.map((tab) => tab.id));

const LANDING_OPTIONS: { value: DefaultLanding; label: string }[] = [
    { value: 'dashboard', label: 'Dashboard' },
    { value: 'heatmap', label: 'Heat Map' },
    { value: 'hotspots', label: 'Hotspots' },
    { value: 'canopy', label: 'Canopy Analysis' },
    { value: 'mitigation', label: 'Mitigation' },
    { value: 'reports', label: 'Reports' },
];

const HEATMAP_LAYER_OPTIONS: { value: HeatmapLayerPreference; label: string }[] = [
    { value: 'surface', label: 'Surface heat' },
    { value: 'lst-pass', label: 'Land-surface temperature pass' },
    { value: 'hotspots', label: 'Heat hotspots' },
    { value: 'canopy', label: 'Canopy cover' },
];

type StatusTone = 'success' | 'error';

interface StatusState {
    type: StatusTone;
    text: string;
}

interface PendingEmailInfo {
    new_email: string;
    expires_at: string | null;
}

interface EmailErrors {
    newEmail?: string;
    currentPassword?: string;
}

interface PasswordErrors {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
}

function focusById(id: string) {
    window.requestAnimationFrame(() => {
        document.getElementById(id)?.focus();
    });
}

function describeRequestError(err: unknown, fallback: string): string {
    if (err instanceof ApiError) {
        if (err.status >= 500) return `${fallback} Try again in a moment.`;
        if (err.status === 429) return 'Too many attempts. Wait a moment and try again.';
        return err.message || fallback;
    }
    if (err instanceof Error && err.message) return err.message;
    return fallback;
}

function formatExpiry(value: string | null): string | null {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

function FieldError({ id, message }: { id: string; message?: string }) {
    if (!message) return null;
    return (
        <p id={id} className="text-[12px] leading-relaxed text-accent">
            {message}
        </p>
    );
}

function StatusMessage({ status }: { status: StatusState | null }) {
    if (!status) return null;
    const success = status.type === 'success';
    return (
        <p
            role={success ? 'status' : 'alert'}
            className={`flex items-start gap-2 rounded-[12px] border px-3 py-2.5 text-[12.5px] leading-relaxed ${
                success
                    ? 'border-mint/25 bg-mint/[.07] text-mint'
                    : 'border-accent/30 bg-accent/[.08] text-accent'
            }`}
        >
            <i
                className={`fa-solid ${
                    success ? 'fa-circle-check' : 'fa-triangle-exclamation'
                } mt-[2px] text-[12px]`}
                aria-hidden="true"
            ></i>
            <span>{status.text}</span>
        </p>
    );
}

function PasswordField({
    id,
    label,
    name,
    value,
    onChange,
    autoComplete,
    placeholder,
    error,
    helper,
    disabled = false,
}: {
    id: string;
    label: string;
    name: string;
    value: string;
    onChange: (value: string) => void;
    autoComplete: string;
    placeholder?: string;
    error?: string;
    helper?: string;
    disabled?: boolean;
}) {
    const [visible, setVisible] = useState(false);
    const errorId = `${id}-error`;
    const helperId = `${id}-helper`;
    const describedBy =
        [error ? errorId : null, helper ? helperId : null].filter(Boolean).join(' ') ||
        undefined;

    return (
        <div className="flex min-w-0 flex-col gap-2">
            <label htmlFor={id} className={LABEL_CLASSES}>
                {label}
            </label>
            <div className="relative">
                <input
                    id={id}
                    name={name}
                    type={visible ? 'text' : 'password'}
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    autoComplete={autoComplete}
                    placeholder={placeholder}
                    disabled={disabled}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={describedBy}
                    className={`${FIELD_CLASSES} pr-12`}
                />
                <button
                    type="button"
                    onClick={() => setVisible((current) => !current)}
                    aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
                    aria-pressed={visible}
                    title={visible ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[12px] border-none bg-transparent text-[#999] transition hover:bg-white/6 hover:text-white"
                >
                    <i
                        className={`fa-solid ${visible ? 'fa-eye-slash' : 'fa-eye'} text-[13px]`}
                        aria-hidden="true"
                    ></i>
                </button>
            </div>
            {helper ? (
                <p id={helperId} className={HELPER_CLASSES}>
                    {helper}
                </p>
            ) : null}
            <FieldError id={errorId} message={error} />
        </div>
    );
}

function SettingsSection({
    id,
    title,
    description,
    children,
}: {
    id: string;
    title: string;
    description?: string;
    children: ReactNode;
}) {
    return (
        <section aria-labelledby={id} className="min-w-0">
            <Card>
                <PanelHead id={id} level={2} title={title} />
                {description ? (
                    <p className="-mt-1 mb-5 max-w-[78ch] text-[12.5px] leading-relaxed text-[#888]">
                        {description}
                    </p>
                ) : null}
                {children}
            </Card>
        </section>
    );
}

export default function Settings() {
    const { preferences, updatePreferences, setSidebarCollapsed } = usePreferences();
    const { user, setUser } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get('tab');
    const activeTab: SettingsTab =
        tabParam && TAB_IDS.has(tabParam) ? (tabParam as SettingsTab) : 'account';

    // Profile
    const [name, setName] = useState(user?.name ?? '');
    const [nameError, setNameError] = useState<string | undefined>();
    const [profileStatus, setProfileStatus] = useState<StatusState | null>(null);
    const [savingProfile, setSavingProfile] = useState(false);

    // Email change + verification
    const [newEmail, setNewEmail] = useState('');
    const [emailPassword, setEmailPassword] = useState('');
    const [emailErrors, setEmailErrors] = useState<EmailErrors>({});
    const [emailStatus, setEmailStatus] = useState<StatusState | null>(null);
    const [emailSubmitting, setEmailSubmitting] = useState(false);
    const [pendingEmail, setPendingEmail] = useState<PendingEmailInfo | null>(null);
    const [cancellingPending, setCancellingPending] = useState(false);
    const [resendingVerification, setResendingVerification] = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [verifyStatus, setVerifyStatus] = useState<StatusState | null>(null);

    // Password change
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [pwdErrors, setPwdErrors] = useState<PasswordErrors>({});
    const [pwdStatus, setPwdStatus] = useState<StatusState | null>(null);
    const [pwdSubmitting, setPwdSubmitting] = useState(false);

    const savedName = user?.name ?? '';
    const profileDirty = name.trim() !== savedName;
    const hasPasswordInput = Boolean(currentPassword || newPassword || confirmPassword);

    useEffect(() => {
        if (user) setName(user.name);
    }, [user?.name]);

    useEffect(() => {
        const main = document.querySelector('.main-content');
        main?.scrollTo({ top: 0 });
        const tablist = document.getElementById('settings-tablist');
        const tab = document.getElementById(`settings-tab-${activeTab}`);
        if (!tablist || !tab) return;
        const tabRect = tab.getBoundingClientRect();
        const listRect = tablist.getBoundingClientRect();
        if (tabRect.left < listRect.left) {
            tablist.scrollLeft -= listRect.left - tabRect.left;
        } else if (tabRect.right > listRect.right) {
            tablist.scrollLeft += tabRect.right - listRect.right;
        }
    }, [activeTab]);

    useEffect(() => {
        if (resendCooldown <= 0) return;
        const timer = window.setInterval(
            () => setResendCooldown((seconds) => Math.max(0, seconds - 1)),
            1000,
        );
        return () => window.clearInterval(timer);
    }, [resendCooldown > 0]);

    useEffect(() => {
        let active = true;
        api.account
            .pendingEmail()
            .then((result) => {
                if (active) {
                    setPendingEmail(
                        result.new_email
                            ? {
                                  new_email: result.new_email,
                                  expires_at: result.expires_at,
                              }
                            : null,
                    );
                }
            })
            .catch(() => {
                /* Keep the form usable if pending-state lookup is unavailable. */
            });
        return () => {
            active = false;
        };
    }, []);

    function selectTab(next: SettingsTab, focus = true) {
        const params = new URLSearchParams(searchParams);
        params.set('tab', next);
        setSearchParams(params, { replace: true });
        if (focus) {
            window.requestAnimationFrame(() => {
                document.getElementById(`settings-tab-${next}`)?.focus();
            });
        }
    }

    function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
        const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        let nextIndex = index;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            nextIndex = (index + 1) % TABS.length;
        }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            nextIndex = (index - 1 + TABS.length) % TABS.length;
        }
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = TABS.length - 1;
        selectTab(TABS[nextIndex].id);
    }

    async function handleSaveProfile(event: FormEvent) {
        event.preventDefault();
        setProfileStatus(null);
        const trimmed = name.trim();
        if (trimmed.length < 2) {
            setNameError('Enter your full name using at least 2 characters.');
            setProfileStatus({ type: 'error', text: 'Check the highlighted field.' });
            focusById('settings-name');
            return;
        }
        setNameError(undefined);
        setSavingProfile(true);
        try {
            const updated = await api.account.updateProfile(trimmed);
            setUser(updated);
            setName(updated.name);
            setProfileStatus({ type: 'success', text: 'Name updated successfully.' });
        } catch (err) {
            setProfileStatus({
                type: 'error',
                text: describeRequestError(err, "We couldn't update your name."),
            });
        } finally {
            setSavingProfile(false);
        }
    }

    async function refreshPendingEmail() {
        try {
            const result = await api.account.pendingEmail();
            setPendingEmail(
                result.new_email
                    ? { new_email: result.new_email, expires_at: result.expires_at }
                    : null,
            );
        } catch {
            /* The request itself succeeded; keep any known pending state. */
        }
    }

    async function submitEmailChange(targetEmail: string) {
        if (!user) return;
        setEmailStatus(null);
        const errors: EmailErrors = {};
        const trimmed = targetEmail.trim();
        if (!trimmed) {
            errors.newEmail = 'Enter a new email address.';
        } else if (!EMAIL_PATTERN.test(trimmed)) {
            errors.newEmail = 'Enter a valid email address.';
        } else if (trimmed.toLowerCase() === user.email.toLowerCase()) {
            errors.newEmail = 'New email must be different from your current email.';
        }
        if (!emailPassword) {
            errors.currentPassword = 'Enter your current password to confirm.';
        }
        setEmailErrors(errors);
        if (Object.keys(errors).length > 0) {
            setEmailStatus({ type: 'error', text: 'Check the highlighted fields before sending.' });
            focusById(errors.newEmail ? 'settings-new-email' : 'settings-email-password');
            return;
        }

        setEmailSubmitting(true);
        try {
            const result = await api.account.requestEmailChange(trimmed, emailPassword);
            setEmailStatus({ type: 'success', text: result.message });
            setNewEmail('');
            setEmailPassword('');
            await refreshPendingEmail();
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                setEmailErrors({ currentPassword: 'Current password is incorrect.' });
                setEmailStatus({ type: 'error', text: 'Check the highlighted field before sending.' });
                focusById('settings-email-password');
            } else {
                setEmailStatus({
                    type: 'error',
                    text: describeRequestError(err, "We couldn't send the verification link."),
                });
            }
        } finally {
            setEmailSubmitting(false);
        }
    }

    function handleEmailSubmit(event: FormEvent) {
        event.preventDefault();
        void submitEmailChange(newEmail);
    }

    async function handleCancelPendingEmail() {
        setEmailStatus(null);
        setCancellingPending(true);
        try {
            const result = await api.account.cancelPendingEmail();
            setPendingEmail(null);
            setEmailStatus({ type: 'success', text: result.message });
        } catch (err) {
            setEmailStatus({
                type: 'error',
                text: describeRequestError(err, "We couldn't cancel the pending email change."),
            });
        } finally {
            setCancellingPending(false);
        }
    }

    async function handleChangePassword(event: FormEvent) {
        event.preventDefault();
        setPwdStatus(null);
        const errors: PasswordErrors = {};
        if (!currentPassword) errors.currentPassword = 'Enter your current password.';
        if (!newPassword) {
            errors.newPassword = 'Enter a new password.';
        } else if (newPassword.length < 8) {
            errors.newPassword = 'New password must be at least 8 characters.';
        }
        if (!confirmPassword) {
            errors.confirmPassword = 'Confirm your new password.';
        } else if (newPassword && newPassword !== confirmPassword) {
            errors.confirmPassword = 'New passwords do not match.';
        }
        setPwdErrors(errors);
        if (Object.keys(errors).length > 0) {
            setPwdStatus({ type: 'error', text: 'Check the highlighted fields before updating.' });
            focusById(
                errors.currentPassword
                    ? 'settings-current-password'
                    : errors.newPassword
                      ? 'settings-new-password'
                      : 'settings-confirm-password',
            );
            return;
        }

        setPwdSubmitting(true);
        try {
            const result = await api.account.changePassword({
                current_password: currentPassword,
                new_password: newPassword,
                confirm_password: confirmPassword,
            });
            setPwdStatus({ type: 'success', text: result.message });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (err) {
            const message = describeRequestError(err, "We couldn't update your password.");
            const lower = message.toLowerCase();
            if (err instanceof ApiError && err.status === 401) {
                setPwdErrors({ currentPassword: 'Current password is incorrect.' });
                setPwdStatus({ type: 'error', text: 'Check the highlighted field before updating.' });
                focusById('settings-current-password');
            } else if (lower.includes('match')) {
                setPwdErrors({ confirmPassword: 'New passwords do not match.' });
                setPwdStatus({ type: 'error', text: 'Check the highlighted field before updating.' });
                focusById('settings-confirm-password');
            } else if (lower.includes('character')) {
                setPwdErrors({ newPassword: 'New password must be at least 8 characters.' });
                setPwdStatus({ type: 'error', text: 'Check the highlighted field before updating.' });
                focusById('settings-new-password');
            } else {
                setPwdStatus({ type: 'error', text: message });
            }
        } finally {
            setPwdSubmitting(false);
        }
    }

    async function handleResendVerification() {
        if (!user?.email) return;
        setVerifyStatus(null);
        setResendingVerification(true);
        try {
            const result = await api.auth.resendVerification(user.email);
            setVerifyStatus({ type: 'success', text: result.message });
            setResendCooldown(60);
        } catch (err) {
            setVerifyStatus({
                type: 'error',
                text: describeRequestError(err, "We couldn't resend the verification email."),
            });
        } finally {
            setResendingVerification(false);
        }
    }

    function toggleReportDataset(key: ReportDatasetKey) {
        const active = preferences.report_datasets.includes(key);
        if (active && preferences.report_datasets.length === 1) return;
        const next = active
            ? preferences.report_datasets.filter((item) => item !== key)
            : [...preferences.report_datasets, key];
        updatePreferences({ report_datasets: next });
    }

    function toggleReportSection(key: ReportSectionKey) {
        if (REQUIRED_SECTIONS.includes(key)) return;
        const active = preferences.report_sections.includes(key);
        const next = active
            ? preferences.report_sections.filter((item) => item !== key)
            : [...preferences.report_sections, key];
        updatePreferences({ report_sections: withRequiredSections(next) });
    }

    if (!user) {
        return (
            <Page>
                <Card>
                    <FormSkeleton label="Loading account" />
                </Card>
            </Page>
        );
    }

    const pendingExpiry = pendingEmail ? formatExpiry(pendingEmail.expires_at) : null;

    return (
        <Page>
            <div className="flex flex-col gap-4 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,1fr)_220px] min-[1100px]:items-start min-[1100px]:gap-5">
                <div className="order-1 min-w-0 min-[1100px]:sticky min-[1100px]:top-0 min-[1100px]:order-2">
                    <div
                        id="settings-tablist"
                        role="tablist"
                        aria-label="Settings sections"
                        className="no-scrollbar flex gap-1 overflow-x-auto rounded-[18px] border border-white/8 bg-white/[.035] p-1.5 backdrop-blur-2xl min-[1100px]:flex-col min-[1100px]:gap-4 min-[1100px]:overflow-visible min-[1100px]:rounded-none min-[1100px]:border-0 min-[1100px]:bg-transparent min-[1100px]:p-0 min-[1100px]:backdrop-blur-none"
                    >
                        {TAB_GROUPS.map((group) => (
                            <div
                                key={group}
                                role="presentation"
                                className="contents min-[1100px]:flex min-[1100px]:flex-col min-[1100px]:gap-1"
                            >
                                <p
                                    aria-hidden="true"
                                    className="hidden px-3 pb-1 text-[12px] font-semibold uppercase tracking-[.05em] text-[#888] min-[1100px]:block"
                                >
                                    {group}
                                </p>
                                {TABS.map((tab, index) => {
                                    if (tab.group !== group) return null;
                                    const selected = activeTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            id={`settings-tab-${tab.id}`}
                                            type="button"
                                            role="tab"
                                            aria-selected={selected}
                                            aria-controls={`settings-panel-${tab.id}`}
                                            tabIndex={selected ? 0 : -1}
                                            onClick={() => selectTab(tab.id, false)}
                                            onKeyDown={(event) => handleTabKeyDown(event, index)}
                                            className={`settings-tab inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[13px] border px-4 py-2.5 text-[13px] font-semibold transition ${
                                                selected
                                                    ? 'is-chosen border-primary/40 text-white'
                                                    : 'border-transparent text-[#999] hover:bg-white/5 hover:text-white'
                                            }`}
                                        >
                                            <i
                                                className={`fa-solid ${tab.icon} text-[13px]`}
                                                aria-hidden="true"
                                            ></i>
                                            {tab.label}
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>

                <div
                    role="tabpanel"
                    id={`settings-panel-${activeTab}`}
                    aria-labelledby={`settings-tab-${activeTab}`}
                    tabIndex={0}
                    className="order-2 min-w-0 min-[1100px]:order-1"
                >
                {activeTab === 'account' ? (
                    <>
                        <SettingsSection
                            id="settings-profile"
                            title="Profile"
                            description="This is how your name appears on reports you prepare."
                        >
                            <form onSubmit={handleSaveProfile} noValidate className="flex flex-col gap-4">
                                <div className="flex flex-col gap-2">
                                    <label htmlFor="settings-name" className={LABEL_CLASSES}>
                                        Full name
                                    </label>
                                    <input
                                        id="settings-name"
                                        type="text"
                                        value={name}
                                        onChange={(event) => {
                                            setName(event.target.value);
                                            setNameError(undefined);
                                            setProfileStatus(null);
                                        }}
                                        placeholder="Full name"
                                        autoComplete="name"
                                        aria-invalid={nameError ? true : undefined}
                                        aria-describedby={nameError ? 'settings-name-error' : undefined}
                                        className={FIELD_CLASSES}
                                    />
                                    <FieldError id="settings-name-error" message={nameError} />
                                </div>
                                <StatusMessage status={profileStatus} />
                                <div className="flex justify-end border-t border-white/6 pt-5">
                                    <button
                                        type="submit"
                                        disabled={!profileDirty || savingProfile}
                                        className={
                                            profileDirty ? PRIMARY_BTN_CLASSES : SECONDARY_BTN_CLASSES
                                        }
                                    >
                                        <i
                                            className={`fa-solid ${
                                                savingProfile ? 'fa-spinner fa-spin' : 'fa-check'
                                            } text-[12px]`}
                                            aria-hidden="true"
                                        ></i>
                                        {savingProfile ? 'Saving…' : 'Save name'}
                                    </button>
                                </div>
                            </form>
                        </SettingsSection>

                        <SettingsSection
                            id="settings-identity"
                            title="LGU identity"
                            description="Your organization and role are set when your account is registered or invited. Ask your LGU administrator or INIT.AI onboarding contact to change them."
                        >
                            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 max-[700px]:grid-cols-1">
                                <div className="min-w-0">
                                    <dt className="text-[12px] font-semibold uppercase tracking-[.05em] text-[#999]">
                                        Organization / LGU
                                    </dt>
                                    <dd className="mt-1.5 break-words text-[14px] font-semibold text-white">
                                        {user.organization?.trim() || 'Not set'}
                                    </dd>
                                </div>
                                <div className="min-w-0">
                                    <dt className="text-[12px] font-semibold uppercase tracking-[.05em] text-[#999]">
                                        Role
                                    </dt>
                                    <dd className="mt-1.5 break-words text-[14px] font-semibold text-white">
                                        {user.role}
                                    </dd>
                                </div>
                            </dl>
                        </SettingsSection>
                    </>
                ) : null}

                {activeTab === 'security' ? (
                    <>
                        <SettingsSection
                            id="settings-email"
                            title="Email"
                            description="Changing your email requires your current password. Your email only changes after you confirm the link sent to the new address."
                        >
                            <div className="flex flex-col gap-4">
                                <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/6 py-4">
                                    <div className="min-w-0">
                                        <span className="block text-[12px] font-semibold uppercase tracking-[.05em] text-[#999]">
                                            Current email
                                        </span>
                                        <strong className="mt-1 block break-all text-[14px] font-semibold text-white">
                                            {user.email}
                                        </strong>
                                    </div>
                                    <span
                                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-bold uppercase tracking-wide ${
                                            user.email_verified
                                                ? 'border-mint/25 bg-[rgba(0,255,132,.12)] text-mint'
                                                : 'border-accent/30 bg-accent/10 text-accent'
                                        }`}
                                    >
                                        <i
                                            className={`fa-solid ${
                                                user.email_verified
                                                    ? 'fa-circle-check'
                                                    : 'fa-circle-exclamation'
                                            } text-[12px]`}
                                            aria-hidden="true"
                                        ></i>
                                        {user.email_verified ? 'Verified' : 'Not verified'}
                                    </span>
                                </div>

                                {!user.email_verified ? (
                                    <div className="border-b border-white/6 pb-4">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <p className="max-w-[68ch] text-[12.5px] leading-relaxed text-[#ffb03a]">
                                                <i
                                                    className="fa-solid fa-triangle-exclamation mr-2 text-[12px]"
                                                    aria-hidden="true"
                                                ></i>
                                                Your email is not verified. Confirm your address to
                                                secure your account and receive account notices.
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => void handleResendVerification()}
                                                disabled={resendingVerification || resendCooldown > 0}
                                                className={SECONDARY_BTN_CLASSES}
                                            >
                                                <i
                                                    className={`fa-solid ${
                                                        resendingVerification
                                                            ? 'fa-spinner fa-spin'
                                                            : 'fa-envelope'
                                                    } text-[12px]`}
                                                    aria-hidden="true"
                                                ></i>
                                                {resendingVerification
                                                    ? 'Sending…'
                                                    : resendCooldown > 0
                                                      ? `Resend in ${resendCooldown}s`
                                                      : 'Resend email'}
                                            </button>
                                        </div>
                                        <div className="mt-3">
                                            <StatusMessage status={verifyStatus} />
                                        </div>
                                    </div>
                                ) : null}

                                {pendingEmail ? (
                                    <div
                                        role="group"
                                        aria-label="Pending email change"
                                        className="border-y border-white/6 py-4"
                                    >
                                        <span className="block text-[12px] font-semibold uppercase tracking-[.05em] text-[#999]">
                                            Pending confirmation
                                        </span>
                                        <strong className="mt-1 block break-all text-[14px] font-semibold text-white">
                                            {pendingEmail.new_email}
                                        </strong>
                                        <p className="mt-1.5 max-w-[72ch] text-[12.5px] leading-relaxed text-[#888]">
                                            We sent a confirmation link to this address
                                            {pendingExpiry ? ` · expires ${pendingExpiry}` : ''}. Your
                                            current email stays active until you confirm.
                                        </p>
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void submitEmailChange(pendingEmail.new_email)
                                                }
                                                disabled={emailSubmitting || cancellingPending}
                                                className={SECONDARY_BTN_CLASSES}
                                            >
                                                <i
                                                    className={`fa-solid ${
                                                        emailSubmitting
                                                            ? 'fa-spinner fa-spin'
                                                            : 'fa-paper-plane'
                                                    } text-[12px]`}
                                                    aria-hidden="true"
                                                ></i>
                                                {emailSubmitting ? 'Sending…' : 'Resend link'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void handleCancelPendingEmail()}
                                                disabled={cancellingPending || emailSubmitting}
                                                className={SECONDARY_BTN_CLASSES}
                                            >
                                                <i
                                                    className={`fa-solid ${
                                                        cancellingPending
                                                            ? 'fa-spinner fa-spin'
                                                            : 'fa-xmark'
                                                    } text-[12px]`}
                                                    aria-hidden="true"
                                                ></i>
                                                {cancellingPending
                                                    ? 'Cancelling…'
                                                    : 'Cancel request'}
                                            </button>
                                        </div>
                                    </div>
                                ) : null}

                                <form onSubmit={handleEmailSubmit} noValidate className="flex flex-col gap-4">
                                    <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
                                        <div className="flex min-w-0 flex-col gap-2">
                                            <label
                                                htmlFor="settings-new-email"
                                                className={LABEL_CLASSES}
                                            >
                                                New email address
                                            </label>
                                            <input
                                                id="settings-new-email"
                                                type="email"
                                                value={newEmail}
                                                onChange={(event) => {
                                                    setNewEmail(event.target.value);
                                                    setEmailErrors((prev) => ({
                                                        ...prev,
                                                        newEmail: undefined,
                                                    }));
                                                    setEmailStatus(null);
                                                }}
                                                placeholder="new@lgu.gov.ph"
                                                autoComplete="email"
                                                aria-invalid={emailErrors.newEmail ? true : undefined}
                                                aria-describedby={
                                                    emailErrors.newEmail
                                                        ? 'settings-new-email-error'
                                                        : undefined
                                                }
                                                className={FIELD_CLASSES}
                                            />
                                            <FieldError
                                                id="settings-new-email-error"
                                                message={emailErrors.newEmail}
                                            />
                                        </div>
                                        <PasswordField
                                            id="settings-email-password"
                                            label="Current password"
                                            name="current_password_email"
                                            value={emailPassword}
                                            onChange={(value) => {
                                                setEmailPassword(value);
                                                setEmailErrors((prev) => ({
                                                    ...prev,
                                                    currentPassword: undefined,
                                                }));
                                                setEmailStatus(null);
                                            }}
                                            autoComplete="current-password"
                                            placeholder="Enter your current password"
                                            helper="Used to authorize this change. Email and password changes are confirmed separately."
                                            error={emailErrors.currentPassword}
                                        />
                                    </div>
                                    <StatusMessage status={emailStatus} />
                                    <div className="flex justify-end border-t border-white/6 pt-5">
                                        <button
                                            type="submit"
                                            disabled={emailSubmitting}
                                            className={SECONDARY_BTN_CLASSES}
                                        >
                                            <i
                                                className={`fa-solid ${
                                                    emailSubmitting
                                                        ? 'fa-spinner fa-spin'
                                                        : 'fa-envelope'
                                                } text-[12px]`}
                                                aria-hidden="true"
                                            ></i>
                                            {emailSubmitting ? 'Sending…' : 'Send verification link'}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </SettingsSection>

                        <SettingsSection
                            id="settings-password"
                            title="Password"
                            description="Update the password used to sign in. You'll stay logged in on this device, while other sessions are signed out."
                        >
                            <form
                                onSubmit={handleChangePassword}
                                noValidate
                                className="flex flex-col gap-4"
                            >
                                <PasswordField
                                    id="settings-current-password"
                                    label="Current password"
                                    name="current_password_password"
                                    value={currentPassword}
                                    onChange={(value) => {
                                        setCurrentPassword(value);
                                        setPwdErrors((prev) => ({
                                            ...prev,
                                            currentPassword: undefined,
                                        }));
                                        setPwdStatus(null);
                                    }}
                                    autoComplete="current-password"
                                    placeholder="Enter your current password"
                                    helper="Used to authorize this change. Email and password changes are confirmed separately."
                                    error={pwdErrors.currentPassword}
                                />
                                <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
                                    <PasswordField
                                        id="settings-new-password"
                                        label="New password"
                                        name="new_password"
                                        value={newPassword}
                                        onChange={(value) => {
                                            setNewPassword(value);
                                            setPwdErrors((prev) => ({
                                                ...prev,
                                                newPassword: undefined,
                                                confirmPassword: undefined,
                                            }));
                                            setPwdStatus(null);
                                        }}
                                        autoComplete="new-password"
                                        placeholder="At least 8 characters"
                                        helper="At least 8 characters."
                                        error={pwdErrors.newPassword}
                                    />
                                    <PasswordField
                                        id="settings-confirm-password"
                                        label="Confirm new password"
                                        name="confirm_password"
                                        value={confirmPassword}
                                        onChange={(value) => {
                                            setConfirmPassword(value);
                                            setPwdErrors((prev) => ({
                                                ...prev,
                                                confirmPassword: undefined,
                                            }));
                                            setPwdStatus(null);
                                        }}
                                        autoComplete="new-password"
                                        placeholder="Repeat new password"
                                        error={pwdErrors.confirmPassword}
                                    />
                                </div>
                                <StatusMessage status={pwdStatus} />
                                <div className="flex justify-end border-t border-white/6 pt-5">
                                    <button
                                        type="submit"
                                        disabled={pwdSubmitting}
                                        className={
                                            hasPasswordInput
                                                ? PRIMARY_BTN_CLASSES
                                                : SECONDARY_BTN_CLASSES
                                        }
                                    >
                                        <i
                                            className={`fa-solid ${
                                                pwdSubmitting ? 'fa-spinner fa-spin' : 'fa-key'
                                            } text-[12px]`}
                                            aria-hidden="true"
                                        ></i>
                                        {pwdSubmitting ? 'Updating…' : 'Update password'}
                                    </button>
                                </div>
                            </form>
                        </SettingsSection>
                    </>
                ) : null}

                {activeTab === 'wallet' ? (
                    <SettingsSection
                        id="settings-wallet"
                        title="Stellar Wallet"
                        description="Link your Stellar wallet to track the reports you verify with it. A wallet also links automatically the first time you verify a report."
                    >
                        <WalletLinkCard showHistoryLink />
                    </SettingsSection>
                ) : null}

                {activeTab === 'workspace' ? (
                    <>
                        <SettingsSection
                            id="settings-default-view"
                            title="Default view"
                            description="Choose where INIT.AI opens after you sign in. These changes save automatically."
                        >
                            <div className="flex max-w-[560px] flex-col gap-2">
                                <label htmlFor="settings-default-landing" className={LABEL_CLASSES}>
                                    Open after sign-in
                                </label>
                                <select
                                    id="settings-default-landing"
                                    value={preferences.default_landing}
                                    onChange={(event) =>
                                        updatePreferences({
                                            default_landing: event.target.value as DefaultLanding,
                                        })
                                    }
                                    className={FIELD_CLASSES}
                                >
                                    {LANDING_OPTIONS.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                                <p className={HELPER_CLASSES}>
                                    You can still reach every module from the sidebar at any time.
                                </p>
                            </div>
                        </SettingsSection>

                        <SettingsSection
                            id="settings-heatmap-defaults"
                            title="Heat Map defaults"
                            description="Set how the Heat Map opens. Observation dates still follow the latest clear pass or your explicit date choice."
                        >
                            <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
                                <div className="flex flex-col gap-2">
                                    <label htmlFor="settings-heatmap-layer" className={LABEL_CLASSES}>
                                        Default layer
                                    </label>
                                    <select
                                        id="settings-heatmap-layer"
                                        value={preferences.heatmap_layer}
                                        onChange={(event) =>
                                            updatePreferences({
                                                heatmap_layer: event.target
                                                    .value as HeatmapLayerPreference,
                                            })
                                        }
                                        className={FIELD_CLASSES}
                                    >
                                        {HEATMAP_LAYER_OPTIONS.map((option) => (
                                            <option key={option.value} value={option.value}>
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <label htmlFor="settings-heatmap-cadence" className={LABEL_CLASSES}>
                                        Thermal pass cadence
                                    </label>
                                    <select
                                        id="settings-heatmap-cadence"
                                        value={preferences.heatmap_cadence}
                                        onChange={(event) =>
                                            updatePreferences({
                                                heatmap_cadence: event.target
                                                    .value as HeatmapCadencePreference,
                                            })
                                        }
                                        className={FIELD_CLASSES}
                                    >
                                        <option value="daily">Daily</option>
                                        <option value="weekly">8-day composite</option>
                                    </select>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <label htmlFor="settings-heatmap-pass" className={LABEL_CLASSES}>
                                        Thermal pass time
                                    </label>
                                    <select
                                        id="settings-heatmap-pass"
                                        value={preferences.heatmap_pass}
                                        onChange={(event) =>
                                            updatePreferences({
                                                heatmap_pass: event.target
                                                    .value as HeatmapPassPreference,
                                            })
                                        }
                                        className={FIELD_CLASSES}
                                    >
                                        <option value="day">Day</option>
                                        <option value="night">Night</option>
                                    </select>
                                </div>
                                <div className="flex items-start justify-between gap-5 self-end max-[700px]:self-stretch">
                                    <div>
                                        <strong
                                            id="settings-heatmap-borders-label"
                                            className="block text-[13px] font-semibold text-white"
                                        >
                                            Barangay borders
                                        </strong>
                                        <span
                                            id="settings-heatmap-borders-desc"
                                            className={HELPER_CLASSES}
                                        >
                                            Show boundary lines when the map opens.
                                        </span>
                                    </div>
                                    <Switch
                                        checked={preferences.heatmap_borders}
                                        onChange={(checked) =>
                                            updatePreferences({ heatmap_borders: checked })
                                        }
                                        labelledBy="settings-heatmap-borders-label"
                                        describedBy="settings-heatmap-borders-desc"
                                    />
                                </div>
                            </div>
                        </SettingsSection>

                        <SettingsSection
                            id="settings-report-defaults"
                            title="Report defaults"
                            description="Start new reports with the structure you use most. Methodology and data sources are always included so reports remain verifiable. These changes save automatically."
                        >
                            <div className="flex flex-col gap-6">
                                <div className="flex max-w-[560px] flex-col gap-2">
                                    <label htmlFor="settings-report-type" className={LABEL_CLASSES}>
                                        Default report type
                                    </label>
                                    <select
                                        id="settings-report-type"
                                        value={preferences.report_type}
                                        onChange={(event) =>
                                            updatePreferences({
                                                report_type: event.target.value as ReportType,
                                            })
                                        }
                                        className={FIELD_CLASSES}
                                    >
                                        {REPORT_TYPES.map((option) => (
                                            <option key={option.value} value={option.value}>
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <span className={LABEL_CLASSES}>Default datasets</span>
                                    <p className={`mt-1 ${HELPER_CLASSES}`}>
                                        At least one dataset is required.
                                    </p>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {DATASET_OPTIONS.map((option) => {
                                            const active = preferences.report_datasets.includes(
                                                option.key,
                                            );
                                            const onlyOne =
                                                active && preferences.report_datasets.length === 1;
                                            return (
                                                <button
                                                    key={option.key}
                                                    type="button"
                                                    aria-pressed={active}
                                                    aria-disabled={onlyOne || undefined}
                                                    title={
                                                        onlyOne
                                                            ? 'At least one dataset is required'
                                                            : undefined
                                                    }
                                                    onClick={() => toggleReportDataset(option.key)}
                                                    className={`${CHIP_CLASSES} ${
                                                        active
                                                            ? CHIP_ACTIVE_CLASSES
                                                            : CHIP_INACTIVE_CLASSES
                                                    }`}
                                                >
                                                    <i
                                                        className={`fa-solid ${option.icon} text-[12px]`}
                                                        aria-hidden="true"
                                                    ></i>
                                                    {option.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div>
                                    <span className={LABEL_CLASSES}>Default report sections</span>
                                    <p className={`mt-1 ${HELPER_CLASSES}`}>
                                        Methodology and data sources stay included in every report.
                                    </p>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {SECTION_OPTIONS.map((option) => {
                                            const required = REQUIRED_SECTIONS.includes(
                                                option.key,
                                            );
                                            const active =
                                                required ||
                                                preferences.report_sections.includes(option.key);
                                            return (
                                                <button
                                                    key={option.key}
                                                    type="button"
                                                    aria-pressed={active}
                                                    aria-disabled={required || undefined}
                                                    title={
                                                        required
                                                            ? 'Always included for verifiable reports'
                                                            : undefined
                                                    }
                                                    onClick={() => toggleReportSection(option.key)}
                                                    className={`${CHIP_CLASSES} ${
                                                        active
                                                            ? CHIP_ACTIVE_CLASSES
                                                            : CHIP_INACTIVE_CLASSES
                                                    }`}
                                                >
                                                    <i
                                                        className={`fa-solid ${
                                                            required ? 'fa-lock' : option.icon
                                                        } text-[12px]`}
                                                        aria-hidden="true"
                                                    ></i>
                                                    {option.label}
                                                    {required ? (
                                                        <span className="text-[12px] font-normal opacity-75">
                                                            Required
                                                        </span>
                                                    ) : null}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="flex items-start justify-between gap-5 border-t border-white/6 pt-5">
                                    <div>
                                        <strong
                                            id="settings-report-priority-label"
                                            className="block text-[13px] font-semibold text-white"
                                        >
                                            Auto-select priority areas
                                        </strong>
                                        <span
                                            id="settings-report-priority-desc"
                                            className={HELPER_CLASSES}
                                        >
                                            Preselect critical and high hotspot barangays in new
                                            reports.
                                        </span>
                                    </div>
                                    <Switch
                                        checked={preferences.report_auto_priority_areas}
                                        onChange={(checked) =>
                                            updatePreferences({
                                                report_auto_priority_areas: checked,
                                            })
                                        }
                                        labelledBy="settings-report-priority-label"
                                        describedBy="settings-report-priority-desc"
                                    />
                                </div>
                            </div>
                        </SettingsSection>
                    </>
                ) : null}

                {activeTab === 'appearance' ? (
                    <>
                        <SettingsSection id="settings-appearance" title="Appearance">
                            <div className="flex flex-col gap-6">
                                <div>
                                    <span className="mb-3 block text-[12px] font-semibold uppercase tracking-[.05em] text-[#999]">
                                        Theme
                                    </span>
                                    <ThemePicker />
                                </div>

                                <div className="flex max-w-[560px] flex-col gap-2 border-t border-white/6 pt-6">
                                    <label
                                        htmlFor="settings-visual-effects"
                                        className={LABEL_CLASSES}
                                    >
                                        Visual effects
                                    </label>
                                    <select
                                        id="settings-visual-effects"
                                        value={preferences.visual_effects}
                                        onChange={(event) =>
                                            updatePreferences({
                                                visual_effects: event.target
                                                    .value as VisualEffectsPreference,
                                            })
                                        }
                                        aria-describedby="settings-visual-effects-helper"
                                        className={FIELD_CLASSES}
                                    >
                                        <option value="auto">Auto</option>
                                        <option value="full">Full</option>
                                        <option value="lite">Lite</option>
                                    </select>
                                    <p id="settings-visual-effects-helper" className={HELPER_CLASSES}>
                                        Auto follows device capabilities and lowers visual effects when
                                        frames drop. Lite removes frosted glass and decorative motion for
                                        slower field devices.
                                    </p>
                                </div>

                                <div className="flex items-start justify-between gap-5 border-t border-white/6 pt-6">
                                    <div>
                                        <strong
                                            id="settings-reduce-motion-label"
                                            className="block text-[13px] font-semibold text-white"
                                        >
                                            Reduce motion
                                        </strong>
                                        <span
                                            id="settings-reduce-motion-desc"
                                            className={HELPER_CLASSES}
                                        >
                                            Stops decorative motion and shortens transitions in
                                            addition to your device setting.
                                        </span>
                                    </div>
                                    <Switch
                                        checked={preferences.reduce_motion}
                                        onChange={(checked) =>
                                            updatePreferences({ reduce_motion: checked })
                                        }
                                        labelledBy="settings-reduce-motion-label"
                                        describedBy="settings-reduce-motion-desc"
                                    />
                                </div>

                                <div className="hidden items-start justify-between gap-5 border-t border-white/6 pt-6 min-[900px]:flex">
                                    <div>
                                        <strong
                                            id="settings-sidebar-collapse-label"
                                            className="block text-[13px] font-semibold text-white"
                                        >
                                            Collapse sidebar
                                        </strong>
                                        <span
                                            id="settings-sidebar-collapse-desc"
                                            className={HELPER_CLASSES}
                                        >
                                            Collapse the desktop sidebar to icons. The mobile drawer
                                            always shows labels, and Heat Map keeps its own rail state.
                                        </span>
                                    </div>
                                    <Switch
                                        checked={preferences.sidebar_collapsed}
                                        onChange={setSidebarCollapsed}
                                        labelledBy="settings-sidebar-collapse-label"
                                        describedBy="settings-sidebar-collapse-desc"
                                    />
                                </div>
                                <p
                                    className={`${HELPER_CLASSES} border-t border-white/6 pt-6 min-[900px]:hidden`}
                                >
                                    Sidebar collapse is a desktop setting; the mobile navigation always
                                    shows full labels.
                                </p>
                            </div>
                        </SettingsSection>

                        <SettingsSection
                            id="settings-help"
                            title="Help & support"
                            description="Guides and verification tools for the parts of INIT.AI that leave this workspace."
                        >
                            <ul className="divide-y divide-white/6 border-y border-white/6">
                                <li>
                                    <a
                                        href={USER_GUIDE_URL}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex min-h-11 items-center justify-between gap-3 py-3 text-[13px] font-medium text-white transition hover:text-accent"
                                    >
                                        <span className="flex items-center gap-3">
                                            <i
                                                className="fa-solid fa-book-open w-4 text-center text-accent"
                                                aria-hidden="true"
                                            ></i>
                                            User guide
                                        </span>
                                        <i
                                            className="fa-solid fa-arrow-up-right-from-square text-[12px] text-[#999]"
                                            aria-hidden="true"
                                        ></i>
                                    </a>
                                </li>
                                <li>
                                    <a
                                        href={API_DOCS_URL}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex min-h-11 items-center justify-between gap-3 py-3 text-[13px] font-medium text-white transition hover:text-accent"
                                    >
                                        <span className="flex items-center gap-3">
                                            <i
                                                className="fa-solid fa-code w-4 text-center text-accent"
                                                aria-hidden="true"
                                            ></i>
                                            API documentation
                                        </span>
                                        <i
                                            className="fa-solid fa-arrow-up-right-from-square text-[12px] text-[#999]"
                                            aria-hidden="true"
                                        ></i>
                                    </a>
                                </li>
                                <li>
                                    <Link
                                        to="/verify"
                                        className="flex min-h-11 items-center justify-between gap-3 py-3 text-[13px] font-medium text-white transition hover:text-accent"
                                    >
                                        <span className="flex items-center gap-3">
                                            <i
                                                className="fa-solid fa-shield-halved w-4 text-center text-accent"
                                                aria-hidden="true"
                                            ></i>
                                            Verify a report proof
                                        </span>
                                        <i
                                            className="fa-solid fa-arrow-right text-[12px] text-[#999]"
                                            aria-hidden="true"
                                        ></i>
                                    </Link>
                                </li>
                            </ul>
                            <p className="mt-4 max-w-[52ch] text-[12.5px] leading-relaxed text-[#888]">
                                Didn&apos;t get a verification email? Check your spam folder, confirm the
                                address, then resend from Sign-in &amp; security. For role or organization
                                changes, contact your LGU administrator or INIT.AI onboarding contact.
                            </p>
                        </SettingsSection>

                        <section aria-labelledby="settings-about">
                            <Card className="about-card">
                                <div className="flex flex-wrap items-center gap-[18px]">
                                    <div className="logo-circle about-logo flex shrink-0 items-center justify-center">
                                        <img
                                            src="/assets/images/logo.svg"
                                            alt="INIT.AI logo"
                                            className="h-full w-full object-contain drop-shadow-[0_0_14px_rgba(var(--accent-glow),.35)]"
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h2 id="settings-about" className="text-[17px] font-semibold">
                                            About INIT.AI
                                        </h2>
                                        <p className="mt-1 text-[13px] leading-relaxed text-[#999]">
                                            Urban Intelligence Platform for climate-smart LGU decision
                                            making.
                                        </p>
                                    </div>
                                    <dl className="flex flex-wrap gap-x-8 gap-y-3">
                                        <div>
                                            <dt className="text-[12px] uppercase tracking-[.04em] text-[#888]">
                                                Version
                                            </dt>
                                            <dd className="mt-0.5 text-[13.5px] font-semibold text-white">
                                                v0.1 Prototype
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-[12px] uppercase tracking-[.04em] text-[#888]">
                                                Developed by
                                            </dt>
                                            <dd className="mt-0.5 text-[13.5px] font-semibold text-white">
                                                RA!N SYSTEMS
                                            </dd>
                                        </div>
                                    </dl>
                                </div>
                            </Card>
                        </section>
                    </>
                ) : null}
                </div>
            </div>
        </Page>
    );
}
