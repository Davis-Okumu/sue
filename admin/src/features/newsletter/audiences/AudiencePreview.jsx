import { useState } from 'react';

import {
    marketingAudiencesApi as api,
} from '../marketing/marketing.api.js';

import {
    useCampaignMutation,
} from '../campaigns/useCampaigns.js';

import {
    formatMarketingStatus,
    formatMarketingCount,
} from '../marketing/marketing.utils.js';

import './AudiencePreview.css';

export default function AudiencePreview({
    segment = null,
    enabled = true,
}) {
    const [result, setResult] = useState(null);
    const mutation = useCampaignMutation();

    async function preview() {
        setResult(null);

        const response = await mutation.execute(() =>
            api.preview({
                audienceType: segment ? 'segment' : 'all_eligible',
                segmentId: segment?.id ?? null,
            }),
        );

        if (response.success) {
            setResult(response.data);
        }
    }

    const metrics = result
        ? Object.entries(result).filter(([, value]) =>
            typeof value === 'number'
            && Number.isSafeInteger(value)
            && value >= 0,
        )
        : [];

    return (
        <section className="marketing-workspace__panel audience-preview">
            <h3>Audience eligibility preview</h3>

            <p>
                {segment
                    ? `Saved segment: ${segment.name}`
                    : 'All newsletter subscribers'}
            </p>

            <button
                type="button"
                disabled={
                    !enabled
                    || mutation.busy
                    || segment?.status === 'archived'
                }
                onClick={preview}
            >
                {mutation.busy ? 'Calculating...' : 'Calculate audience'}
            </button>

            {mutation.error && (
                <p role="alert">{mutation.error}</p>
            )}

            {result && (
                <>
                    <div className="audience-preview__metrics">
                        {metrics.map(([key, value]) => (
                            <article key={key}>
                                <span>
                                    {formatMarketingStatus(
                                        key.replace(/([A-Z])/gu, ' $1'),
                                    )}
                                </span>

                                <strong>
                                    {formatMarketingCount(value)}
                                </strong>
                            </article>
                        ))}
                    </div>

                    {metrics.length === 0 && (
                        <p>No numeric audience counts returned.</p>
                    )}

                    <p>
                        Preview only. No recipient snapshot has been
                        created and no delivery has been authorized.
                    </p>
                </>
            )}
        </section>
    );
}