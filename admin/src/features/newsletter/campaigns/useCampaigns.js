import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';

import {
    marketingCampaignsApi,
} from '../marketing/marketing.api.js';

import {
    getMarketingErrorMessage,
} from '../marketing/marketing.utils.js';

import {
    buildCampaignListQuery,
    normalizeCampaignCollection,
    normalizeCampaignRecord,
} from './campaigns.utils.js';

export function useCampaignRequest(
    loader,
    requestKey,
    enabled = true,
) {
    const loaderRef = useRef(loader);
    const [revision, setRevision] = useState(0);

    const [state, setState] = useState({
        key: null,
        data: null,
        error: null,
        loading: false,
    });

    useEffect(() => {
        loaderRef.current = loader;
    }, [loader]);

    useEffect(() => {
        if (!enabled) return undefined;

        const controller = new AbortController();
        let active = true;

        setState({
            key: requestKey,
            data: null,
            error: null,
            loading: true,
        });

        Promise.resolve()
            .then(() =>
                loaderRef.current(controller.signal),
            )
            .then(data => {
                if (!active) return;

                setState({
                    key: requestKey,
                    data,
                    error: null,
                    loading: false,
                });
            })
            .catch(error => {
                if (
                    !active
                    || controller.signal.aborted
                ) {
                    return;
                }

                setState({
                    key: requestKey,
                    data: null,
                    error:
                        getMarketingErrorMessage(error),
                    loading: false,
                });
            });

        return () => {
            active = false;
            controller.abort();
        };
    }, [enabled, requestKey, revision]);

    const reload = useCallback(() => {
        setRevision(value => value + 1);
    }, []);

    const current =
        enabled && state.key === requestKey;

    return {
        data: current ? state.data : null,
        error: current ? state.error : null,
        loading: enabled && (
            !current || state.loading
        ),
        reload,
    };
}

export function useCampaigns(filters, enabled = true) {
    const query = buildCampaignListQuery(filters);

    return useCampaignRequest(
        async signal =>
            normalizeCampaignCollection(
                await marketingCampaignsApi.list(
                    query,
                    signal,
                ),
            ),
        JSON.stringify(query),
        enabled,
    );
}

export function useCampaign(id, enabled = true) {
    return useCampaignRequest(
        async signal =>
            normalizeCampaignRecord(
                await marketingCampaignsApi.get(
                    id,
                    signal,
                ),
            ),
        `campaign:${id}`,
        enabled && Boolean(id),
    );
}

export function useCampaignRecipients(
    id,
    page,
    enabled = true,
) {
    return useCampaignRequest(
        async signal =>
            normalizeCampaignCollection(
                await marketingCampaignsApi.recipients(
                    id,
                    { page, limit: 25 },
                    signal,
                ),
            ),
        `recipients:${id}:${page}`,
        enabled && Boolean(id),
    );
}

export function useCampaignAnalytics(
    id,
    enabled = true,
) {
    return useCampaignRequest(
        signal =>
            marketingCampaignsApi.analytics(
                id,
                signal,
            ),
        `analytics:${id}`,
        enabled && Boolean(id),
    );
}

export function useCampaignMutation() {
    const pending = useRef(false);
    const mounted = useRef(true);

    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        mounted.current = true;

        return () => {
            mounted.current = false;
        };
    }, []);

    const execute = useCallback(async operation => {
        if (pending.current) {
            return {
                success: false,
                duplicate: true,
            };
        }

        pending.current = true;

        setBusy(true);
        setError(null);

        try {
            const data = await operation();

            return {
                success: true,
                data,
            };
        } catch (failure) {
            const message =
                getMarketingErrorMessage(failure);

            if (mounted.current) {
                setError(message);
            }

            return {
                success: false,
                error: message,
            };
        } finally {
            pending.current = false;

            if (mounted.current) {
                setBusy(false);
            }
        }
    }, []);

    return {
        busy,
        error,
        execute,
        clearError: () => setError(null),
    };
}