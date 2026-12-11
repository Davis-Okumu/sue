import {
    formatMarketingDate,
    formatMarketingStatus,
} from '../marketing/marketing.utils.js';

import './TemplateVersions.css';

export default function TemplateVersions({
    versions = [],
    onSelect,
}) {
    return (
        <section className="template-versions">
            <h3>Version history</h3>

            {versions.length === 0 && (
                <p>No saved versions.</p>
            )}

            {versions.map(version => (
                <article key={version.id}>
                    <div>
                        <strong>Version {version.versionNumber}</strong>
                        <span>
                            {formatMarketingStatus(version.status)}
                        </span>
                        <small>
                            {formatMarketingDate(version.updatedAt)}
                        </small>
                        {version.changeSummary && (
                            <p>{version.changeSummary}</p>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => onSelect(version)}
                    >
                        Preview
                    </button>
                </article>
            ))}
        </section>
    );
}