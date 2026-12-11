import CampaignPreview from '../campaigns/CampaignPreview.jsx';

import './TemplatePreview.css';

export default function TemplatePreview({ version }) {
    if (!version) {
        return <p>No template version selected.</p>;
    }

    return (
        <div className="template-preview">
            <CampaignPreview
                subject={version.subject}
                previewText={version.previewText}
                content={version.content}
                design={version.design}
                renderedText={version.textContent ?? null}
            />
        </div>
    );
}