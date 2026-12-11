import { Link } from 'react-router-dom'

import Button from '../../components/common/Button.jsx'

import {
    NAVIGATION_ITEMS,
} from '../../config/navigation.config.js'

import './SettingsDirectory.css'

const DESCRIPTIONS = {
    commerce: 'Currency and transaction policies.',
    books: 'Catalogue, pricing and inventory management.',
    programs: 'Program publication and registration availability.',
    checkout: 'Checkout validation and purchasing rules.',
    orders: 'Order management and fulfilment.',
    payments: 'Payment records and server-managed provider configuration.',
    delivery: 'Delivery methods, pickup and shipping prices.',
    communications: 'Transactional email and notification infrastructure.',
    newsletter: 'Subscribers, campaigns, templates and marketing audiences.',
    seo: 'Page metadata and search engine configuration.',
    legal: 'Legal pages, privacy and consent policies.',
    maintenance: 'Deployment-managed maintenance configuration.',
    integrations: 'Server-managed external service connections.',
    system: 'Application infrastructure and operational readiness.',
}

export default function SettingsDirectory({
    configuration,
    onNavigate,
}) {
    const availablePaths = new Set(
        NAVIGATION_ITEMS.map((item) => item.path),
    )

    return (
        <div className="settings-directory">
            <section className="settings-panel">
                <h2>Business configuration</h2>

                <p className="settings-muted">
                    Each configuration category retains its authoritative
                    business module. Credentials and infrastructure
                    settings are not editable here.
                </p>
            </section>

            <div className="settings-directory-grid">
                {configuration.directory.map((item) => {
                    const editable = item.editable === true

                    const linked =
                        !editable &&
                        availablePaths.has(item.adminPath)

                    return (
                        <article
                            className="settings-directory-card"
                            key={item.key}
                        >
                            <div className="settings-directory-top">
                                <h3>{item.label}</h3>

                                <span>
                                    {editable
                                        ? 'Editable'
                                        : 'Managed separately'}
                                </span>
                            </div>

                            <p>
                                {item.description ||
                                    DESCRIPTIONS[item.key] ||
                                    'Managed by the responsible module.'}
                            </p>

                            <small>
                                Owner: {item.owner}
                            </small>

                            <div className="settings-directory-action">
                                {editable ? (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            onNavigate(item.key)
                                        }
                                    >
                                        Configure
                                    </Button>
                                ) : linked ? (
                                    <Link to={item.adminPath}>
                                        Open management module
                                    </Link>
                                ) : (
                                    <span>
                                        No dedicated settings interface
                                    </span>
                                )}
                            </div>
                        </article>
                    )
                })}
            </div>

            <section className="settings-panel">
                <h2>Operational restrictions</h2>

                <div className="settings-directory-capabilities">
                    {Object.entries(
                        configuration.capabilities,
                    ).map(([key, value]) => (
                        <div key={key}>
                            <span>
                                {key.replace(/([A-Z])/g, ' $1')}
                            </span>

                            <strong>
                                {value === true
                                    ? 'Supported'
                                    : 'Unavailable'}
                            </strong>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    )
}
