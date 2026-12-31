import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShellSkeleton } from '../components/common/Skeleton';
import { usePreferences } from '../preferences/PreferencesContext';
import { pageKey } from '../routes';
import { useAuth } from './AuthContext';

function AuthLoader() {
    const { pathname } = useLocation();
    const { preferences } = usePreferences();
    return (
        <ShellSkeleton
            page={pageKey(pathname)}
            collapsed={preferences.sidebar_collapsed}
        />
    );
}

/** Blocks the wrapped routes until an authenticated session is confirmed. */
export default function RequireAuth({ children }: { children: ReactNode }) {
    const { user, loading } = useAuth();

    if (loading) {
        return <AuthLoader />;
    }
    if (!user) {
        return <Navigate to="/login" replace />;
    }
    return children;
}
