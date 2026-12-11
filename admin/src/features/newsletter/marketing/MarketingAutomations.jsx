import './MarketingAutomations.css';

const AUTOMATION_TYPES = [
    {
        id: 'welcome',
        name: 'Subscriber welcome series',
        description:
            'A future sequence for newly confirmed newsletter subscribers.',
    },
    {
        id: 'educational',
        name: 'Educational newsletter series',
        description:
            'A future sequence of educational and wellness content.',
    },
    {
        id: 'books',
        name: 'Book discovery series',
        description:
            'A future consent-based introduction to available books.',
    },
    {
        id: 'programs',
        name: 'Program announcements',
        description:
            'Future announcements for eligible newsletter audiences.',
    },
    {
        id: 'scheduled',
        name: 'Recurring newsletter',
        description:
            'A future recurring publication schedule with consent checks.',
    },
];

export default function MarketingAutomations({
    enabled = true,
}) {
    if (!enabled) return null;

    return (
        <section className="marketing-automations marketing-workspace">
            <header className="marketing-workspace__panel">
                <h2>Marketing automations</h2>

                <p>
                    Automation execution is not available in the current
                    development configuration.
                </p>

                <p>
                    The following workflow types are planned capabilities,
                    not saved or active automation records.
                </p>
            </header>

            <div className="marketing-automations__grid">
                {AUTOMATION_TYPES.map(item => (
                    <article
                        className="marketing-automations__card"
                        key={item.id}
                    >
                        <span className="marketing-automations__status">
                            Not available
                        </span>

                        <h3>{item.name}</h3>
                        <p>{item.description}</p>

                        <button type="button" disabled>
                            Configure automation
                        </button>
                    </article>
                ))}
            </div>

            <section className="marketing-workspace__panel">
                <h3>Required safeguards</h3>

                <ul>
                    <li>Verified newsletter consent before delivery.</li>
                    <li>Recipient-specific unsubscribe links.</li>
                    <li>Current suppression and eligibility checks.</li>
                    <li>Duplicate execution prevention.</li>
                    <li>Durable scheduling and execution history.</li>
                    <li>Explicit recipient scope for each workflow.</li>
                </ul>

                <p>
                    Existing transactional welcome email functionality
                    remains separate from these future marketing workflows.
                </p>
            </section>
        </section>
    );
}