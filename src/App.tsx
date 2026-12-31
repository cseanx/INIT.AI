import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SpeedInsights } from '@vercel/speed-insights/react';
import DashboardLayout from './components/layout/DashboardLayout';
import RequireAuth from './auth/RequireAuth';
import { AuthCardSkeleton, LandingSkeleton } from './components/common/Skeleton';

const Landing = lazy(() => import('./pages/Landing'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const VerifyEmailChange = lazy(() => import('./pages/VerifyEmailChange'));
const PublicVerify = lazy(() => import('./pages/PublicVerify'));

function PageLoader() {
    const { pathname } = useLocation();
    return pathname === '/' ? <LandingSkeleton /> : <AuthCardSkeleton />;
}

function ProtectedLayout() {
    return (
        <RequireAuth>
            <DashboardLayout />
        </RequireAuth>
    );
}

export default function App() {
    return (
        <Suspense fallback={<PageLoader />}>
            <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/verify-email" element={<VerifyEmail />} />
                <Route path="/verify-email-change" element={<VerifyEmailChange />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/verify" element={<PublicVerify />} />
                <Route path="/dashboard" element={<ProtectedLayout />} />
                <Route path="/heatmap" element={<ProtectedLayout />} />
                <Route path="/hotspots" element={<ProtectedLayout />} />
                <Route path="/province" element={<ProtectedLayout />} />
                <Route path="/canopy" element={<ProtectedLayout />} />
                <Route path="/mitigation" element={<ProtectedLayout />} />
                <Route path="/climate-intelligence" element={<ProtectedLayout />} />
                <Route
                    path="/mitigation/climate-intelligence"
                    element={<Navigate to="/climate-intelligence" replace />}
                />
                <Route path="/reports" element={<ProtectedLayout />} />
                <Route path="/transactions" element={<ProtectedLayout />} />
                <Route path="/reports/new" element={<ProtectedLayout />} />
                <Route path="/report/edit" element={<ProtectedLayout />} />
                <Route path="/settings" element={<ProtectedLayout />} />
                <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
            <SpeedInsights />
        </Suspense>
    );
}
