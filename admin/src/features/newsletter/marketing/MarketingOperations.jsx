import {
    MARKETING_RESTRICTIONS,
    MARKETING_RESTRICTION_MESSAGE,
} from './marketing.constants.js';

import './MarketingOperations.css';

const FEATURES = [
    ['campaignApproval', 'Campaign approval'],
    ['campaignScheduling', 'Campaign scheduling'],
    ['campaignDelivery', 'Campaign email delivery'],
    ['testEmail', 'Test email delivery'],
    ['automationExecution', 'Automation execution'],
    ['webhookProcessing', 'Provider webhook processing'],
    ['engagementTracking', 'Engagement tracking'],
    ['readinessEndpointAvailable', 'Server readiness endpoint'],
];

const PREREQUISITES = [
    'Database migration compatibility and execution',
    'Campaign snapshot and recipient preparation',
    'Transactional consent and suppression verification',
    'Recipient-specific unsubscribe token resolution',
    'Provider credentials and verified sender configuration',
    'Delivery worker and scheduler integration',
    'Webhook signature verification and event processing',
    'Uncertain delivery reconciliation',
    'Integration and deployment testing',
];

export default function MarketingOperations({
    enabled = true,
}) {
    if (!enabled) return null;

    return (
        <section className="marketing-operations marketing-workspace">
            <header className="marketing-workspace__panel">
                <span className="marketing-operations__eyebrow">
                    Development configuration
                </span>

                <h2>Marketing system readiness</h2>

                <p>{MARKETING_RESTRICTION_MESSAGE}</p>

                <p>
                    This page reports local application restrictions.
                    It does not perform a live server health check or
                    verify provider connectivity.
                </p>
            </header>

            <div className="marketing-operations__summary">
                <article>
                    <span>Live sending</span>
                    <strong>Restricted</strong>
                </article>

                <article>
                    <span>Server readiness</span>
                    <strong>Unverified</strong>
                </article>

                <article>
                    <span>Database compatibility</span>
                    <strong>Unverified</strong>
                </article>
            </div>

            <section className="marketing-workspace__panel">
                <h3>Feature restrictions</h3>

                <div className="marketing-operations__features">
                    {FEATURES.map(([key, label]) => (
                        <article key={key}>
                            <span>{label}</span>

                            <strong>
                                {MARKETING_RESTRICTIONS[key] === false
                                    ? 'Restricted'
                                    : 'Requires verification'}
                            </strong>
                        </article>
                    ))}
                </div>
            </section>

            <section className="marketing-workspace__panel">
                <h3>Production activation prerequisites</h3>

                <div className="marketing-operations__features">
                    {PREREQUISITES.map(item => (
                        <article key={item}>
                            <span>{item}</span>
                            <strong>Verification required</strong>
                        </article>
                    ))}
                </div>
            </section>

            <section className="marketing-workspace__panel">
                <h3>Privacy and consent policy</h3>

                <p>
                    Customer accounts and segment membership do not
                    independently establish newsletter consent.
                    Unsubscribed or suppressed recipients must not
                    receive marketing campaigns.
                </p>

                <p>
                    Provider acceptance, recorded delivery events and
                    verified inbox delivery are different measurements.
                </p>

                <p>
                    Operational activation cannot be performed from
                    this interface.
                </p>
            </section>
        </section>
    );
}