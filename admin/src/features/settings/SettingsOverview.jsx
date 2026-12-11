import StatCard from '../../components/common/StatCard.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import Button from '../../components/common/Button.jsx'

import { SETTINGS_LABELS } from './settings.constants.js'
import { formatSettingsDate } from './settings.validation.js'
import { useSettingsOverview } from './useSettings.js'

import './SettingsOverview.css'

export default function SettingsOverview({
    configuration,
    onNavigate,
}) {
    const overview = useSettingsOverview()

    const sections = configuration.sections

    const persisted = sections.filter(
        (section) => section.persisted,
    ).length

    const integrated =
        configuration.capabilities.publicConfigurationIntegrated === true

    return (
        <div className="settings-overview">
            <div className="settings-overview-metrics">
                <StatCard
                    label="Editable sections"
                    value={sections.length}
                    description="Website configuration categories"
                />

                <StatCard
                    label="Saved sections"
                    value={persisted}
                    description="Persisted configuration records"
                />

                <StatCard
                    label="Transaction currency"
                    value={configuration.fixedCurrency}
                    description="Managed by commerce policy"
                />

                <StatCard
                    label="Storefront integration"
                    value={integrated ? 'Connected' : 'Pending'}
                    description="Reported configuration capability"
                />
            </div>

            <section className="settings-panel">
                <h2>Configuration sections</h2>

                <div className="settings-overview-sections">
                    {sections.map((section) => (
                        <article key={section.section}>
                            <div>
                                <h3>
                                    {SETTINGS_LABELS[section.section]}
                                </h3>

                                <p>
                                    {section.persisted
                                        ? `Revision ${section.revision}`
                                        : 'Default configuration'}
                                </p>

                                <small>
                                    {formatSettingsDate(section.updatedAt)}
                                </small>
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onNavigate(section.section)}
                            >
                                Manage
                            </Button>
                        </article>
                    ))}
                </div>
            </section>

            <section className="settings-panel">
                <h2>Existing business capabilities</h2>

                {overview.loading ? (
                    <FeedbackState type="loading" compact />
                ) : overview.error ? (
                    <FeedbackState
                        type="error"
                        compact
                        description={overview.error.message}
                        onRetry={overview.reload}
                    />
                ) : (
                    <div className="settings-capability-list">
                        {Object.entries(
                            overview.data?.capabilities ?? {},
                        ).map(([key, value]) => (
                            <div key={key}>
                                <span>
                                    {key.replace(/([A-Z])/g, ' $1')}
                                </span>

                                <strong>
                                    {value === true
                                        ? 'Supported'
                                        : 'Restricted'}
                                </strong>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <section className="settings-notice">
                <strong>Configuration and operations</strong>

                <p>
                    Saving configuration does not automatically activate
                    payment providers, change checkout rules, enable
                    newsletter delivery or translate website content.
                </p>
            </section>
        </div>
    )
}
