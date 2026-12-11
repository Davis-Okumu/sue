import {
    useState,
} from 'react';

import './CampaignPreview.css';

function safeHttpsUrl(value) {
    try {
        const url = new URL(value);

        return (
            url.protocol === 'https:'
            && !url.username
            && !url.password
        ) ? url.href : null;
    } catch {
        return null;
    }
}

function PreviewBlock({ block, accent }) {
    switch (block.type) {
        case 'heading': {
            const Tag = `h${
                [1, 2, 3].includes(block.level)
                    ? block.level
                    : 2
            }`;

            return <Tag>{block.text}</Tag>;
        }

        case 'paragraph':
            return <p>{block.text}</p>;

        case 'button':
            return (
                <span
                    className="campaign-preview__button"
                    style={{ backgroundColor: accent }}
                >
                    {block.label || 'Button label'}
                </span>
            );

        case 'image':
            return (
                <div className="campaign-preview__image">
                    <strong>
                        {block.alt || 'Newsletter image'}
                    </strong>

                    <small>
                        {safeHttpsUrl(block.url)
                            ? 'External image — not loaded'
                            : 'Image URL required'}
                    </small>
                </div>
            );

        case 'divider':
            return <hr />;

        case 'spacer':
            return (
                <div
                    aria-hidden="true"
                    style={{
                        height: Math.max(
                            8,
                            Math.min(
                                80,
                                Number(block.height) || 24,
                            ),
                        ),
                    }}
                />
            );

        default:
            return null;
    }
}

export default function CampaignPreview({
    subject = '',
    previewText = '',
    content,
    design,
    renderedText = null,
}) {
    const [device, setDevice] = useState('desktop');
    const [mode, setMode] = useState('visual');

    const blocks = content?.blocks ?? [];

    const background =
        design?.backgroundColor ?? '#f4f6f4';

    const accent =
        design?.accentColor ?? '#315c45';

    const textColour =
        design?.textColor ?? '#24332b';

    const localText = [
        'SUE',
        subject,
        ...blocks.map(block => {
            switch (block.type) {
                case 'heading':
                case 'paragraph':
                    return block.text;

                case 'button':
                    return `${block.label}: ${block.url}`;

                case 'image':
                    return `${block.alt}: ${block.url}`;

                case 'divider':
                    return '--------------------';

                default:
                    return '';
            }
        }),
        'SUE Newsletter',
    ].join('\n\n');

    return (
        <section className="campaign-preview">
            <header className="campaign-preview__header">
                <div>
                    <h2>Newsletter preview</h2>
                    <p>
                        Content preview only.
                        Final delivery formatting may differ.
                    </p>
                </div>

                <div className="campaign-preview__controls">
                    {[
                        ['visual', 'Visual'],
                        ['text', 'Plain text'],
                    ].map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={mode === value}
                            onClick={() => setMode(value)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </header>

            <div className="campaign-preview__envelope">
                <strong>{subject || 'No subject yet'}</strong>
                <span>{previewText || 'No preview text'}</span>
            </div>

            {mode === 'visual' ? (
                <>
                    <div className="campaign-preview__controls">
                        {[
                            ['desktop', 'Desktop'],
                            ['mobile', 'Mobile'],
                        ].map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={device === value}
                                onClick={() => setDevice(value)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <div
                        className="campaign-preview__viewport"
                        style={{ backgroundColor: background }}
                    >
                        <article
                            className={
                                `campaign-preview__email `
                                + `campaign-preview__email--${device}`
                            }
                            style={{ color: textColour }}
                        >
                            <strong
                                className="campaign-preview__brand"
                                style={{ color: accent }}
                            >
                                SUE
                            </strong>

                            {blocks.length === 0 && (
                                <p>Your newsletter is empty.</p>
                            )}

                            {blocks.map((block, index) => (
                                <PreviewBlock
                                    key={index}
                                    block={block}
                                    accent={accent}
                                />
                            ))}

                            <footer>
                                <hr />
                                SUE Newsletter
                                <p>
                                    Recipient-specific unsubscribe
                                    information is added during
                                    delivery preparation.
                                </p>
                            </footer>
                        </article>
                    </div>
                </>
            ) : (
                <pre className="campaign-preview__text">
                    {renderedText ?? localText}
                </pre>
            )}
        </section>
    );
}