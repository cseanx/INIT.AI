import { useCallback, useEffect, useState } from 'react';

export interface ApiResource<T> {
    data: T | null;
    error: Error | null;
    loading: boolean;
    reload: () => void;
}

/**
 * Fetch typed data through the API service layer and keep the error state.
 * Integrity-critical screens use this instead of `useApiData` so "still
 * loading" is never confused with "no real data is available".
 */
export function useApiResource<T>(fetcher: () => Promise<T>): ApiResource<T> {
    const [reloadKey, setReloadKey] = useState(0);
    const [state, setState] = useState<Omit<ApiResource<T>, 'reload'>>({
        data: null,
        error: null,
        loading: true,
    });

    const reload = useCallback(() => {
        setReloadKey((key) => key + 1);
    }, []);

    useEffect(() => {
        let active = true;
        setState({ data: null, error: null, loading: true });
        fetcher()
            .then((data) => {
                if (active) setState({ data, error: null, loading: false });
            })
            .catch((error: unknown) => {
                if (!active) return;
                setState({
                    data: null,
                    error: error instanceof Error ? error : new Error('Request failed'),
                    loading: false,
                });
            });
        return () => {
            active = false;
        };
    }, [fetcher, reloadKey]);

    return { ...state, reload };
}
