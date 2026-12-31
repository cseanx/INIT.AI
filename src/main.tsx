import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { PreferencesProvider } from './preferences/PreferencesContext';
import { StellarNetworkProvider } from './services/stellar/NetworkContext';
import { StellarWalletProvider } from './services/stellar/WalletContext';
import { CityProvider } from './contexts/CityContext';
import ErrorBoundary from './components/common/ErrorBoundary';
import App from './App';
import { watchFrameRate } from './utils/perfTier';
import './input.css';

// If a deploy rotates hashed chunks while a tab is open, Vite emits
// `vite:preloadError`. Reload once to pick up the new index/chunks instead of
// landing in the ErrorBoundary; a second failure inside 5s is left visible so
// an actual outage cannot cause a reload loop.
const CHUNK_RELOAD_KEY = 'initai_chunk_reload';
window.addEventListener('vite:preloadError', (event) => {
    try {
        if (sessionStorage.getItem(CHUNK_RELOAD_KEY)) return;
        sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
    } catch {
        return;
    }
    event.preventDefault();
    window.location.reload();
});
window.addEventListener('load', () => {
    window.setTimeout(() => {
        try {
            sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch {
            /* storage unavailable */
        }
    }, 5000);
});

watchFrameRate();

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <BrowserRouter>
            <AuthProvider>
                <PreferencesProvider>
                    <StellarNetworkProvider>
                        <StellarWalletProvider>
                            <CityProvider>
                                <ErrorBoundary>
                                    <App />
                                </ErrorBoundary>
                            </CityProvider>
                        </StellarWalletProvider>
                    </StellarNetworkProvider>
                </PreferencesProvider>
            </AuthProvider>
        </BrowserRouter>
    </StrictMode>,
);
