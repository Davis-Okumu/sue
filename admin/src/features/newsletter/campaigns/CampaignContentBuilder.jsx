import {
    CAMPAIGN_CONTENT_LIMITS,
    createContentBlock,
    DEFAULT_CAMPAIGN_DESIGN,
} from './campaigns.validation.js';

import './CampaignContentBuilder.css';

const BLOCK_TYPES = [
    ['heading', 'Heading'],
    ['paragraph', 'Paragraph'],
    ['button', 'Button'],
    ['image', 'Image'],
    ['divider', 'Divider'],
    ['spacer', 'Spacer'],
];

function BlockFields({ block, onChange, disabled }) {
    const update = (key, value) =>
        onChange({ ...block, [key]: value });

    switch (block.type) {
        case 'heading':
        case 'paragraph':
            return (
                <>
                    {block.type === 'heading' && (
                        <label>
                            Heading level
                            <select
                                value={block.level}
                                disabled={disabled}
                                onChange={event =>
                                    update(
                                        'level',
                                        Number(event.target.value),
                                    )
                                }
                            >
                                <option value={1}>Heading 1</option>
                                <option value={2}>Heading 2</option>
                                <option value={3}>Heading 3</option>
                            </select>
                        </label>
                    )}

                    <label>
                        Text
                        <textarea
                            maxLength={CAMPAIGN_CONTENT_LIMITS.maximumTextLength}
                            rows={block.type === 'heading' ? 2 : 5}
                            value={block.text}
                            disabled={disabled}
                            onChange={event =>
                                update('text', event.target.value)
                            }
                        />
                    </label>
                </>
            );

        case 'button':
        case 'image':
            return (
                <>
                    <label>
                        {block.type === 'button'
                            ? 'Button label'
                            : 'Alternative text'}

                        <input
                            value={
                                block.type === 'button'
                                    ? block.label
                                    : block.alt
                            }
                            maxLength={
                                block.type === 'button'
                                    ? 150
                                    : 255
                            }
                            disabled={disabled}
                            onChange={event =>
                                update(
                                    block.type === 'button'
                                        ? 'label'
                                        : 'alt',
                                    event.target.value,
                                )
                            }
                        />
                    </label>

                    <label>
                        HTTPS URL
                        <input
                            type="url"
                            maxLength={CAMPAIGN_CONTENT_LIMITS.maximumUrlLength}
                            value={block.url}
                            placeholder="https://"
                            disabled={disabled}
                            onChange={event =>
                                update('url', event.target.value)
                            }
                        />
                    </label>
                </>
            );

        case 'spacer':
            return (
                <label>
                    Height in pixels
                    <input
                        type="number"
                        min={8}
                        max={80}
                        value={block.height}
                        disabled={disabled}
                        onChange={event =>
                            update('height', event.target.value)
                        }
                    />
                </label>
            );

        case 'divider':
            return <hr />;

        default:
            return <p>Unsupported content block.</p>;
    }
}

export default function CampaignContentBuilder({
    content,
    design,
    onContentChange,
    onDesignChange,
    disabled = false,
}) {
    const blocks = content?.blocks ?? [];
    const colours = {
        ...DEFAULT_CAMPAIGN_DESIGN,
        ...design,
    };

    function replaceBlocks(next) {
        onContentChange({
            schemaVersion: 1,
            blocks: next,
        });
    }

    function updateBlock(index, block) {
        replaceBlocks(
            blocks.map((current, position) =>
                position === index ? block : current,
            ),
        );
    }

    function moveBlock(index, direction) {
        const destination = index + direction;

        if (
            destination < 0
            || destination >= blocks.length
        ) {
            return;
        }

        const next = [...blocks];

        [next[index], next[destination]] =
            [next[destination], next[index]];

        replaceBlocks(next);
    }

    return (
        <section className="campaign-builder">
            <header className="campaign-builder__header">
                <div>
                    <h2>Newsletter content</h2>
                    <p>
                        Compose your newsletter using
                        reusable content blocks.
                    </p>
                </div>

                <span>{blocks.length} blocks</span>
            </header>

            <div className="campaign-builder__palette">
                {BLOCK_TYPES.map(([type, label]) => (
                    <button
                        key={type}
                        type="button"
                        disabled={
                            disabled
                            || blocks.length >=
                                CAMPAIGN_CONTENT_LIMITS.maximumBlocks
                        }
                        onClick={() =>
                            replaceBlocks([
                                ...blocks,
                                createContentBlock(type),
                            ])
                        }
                    >
                        + {label}
                    </button>
                ))}
            </div>

            {blocks.length === 0 && (
                <div className="campaign-builder__empty">
                    <h3>Start creating your newsletter</h3>
                    <p>
                        Select a content block above
                        to begin composing.
                    </p>
                </div>
            )}

            <div className="campaign-builder__blocks">
                {blocks.map((block, index) => (
                    <article
                        className="campaign-builder__block"
                        key={`${index}-${block.type}`}
                    >
                        <header>
                            <strong>
                                {index + 1}. {
                                    BLOCK_TYPES.find(
                                        ([type]) =>
                                            type === block.type,
                                    )?.[1] ?? block.type
                                }
                            </strong>

                            <div className="campaign-builder__actions">
                                <button
                                    type="button"
                                    aria-label="Move block up"
                                    disabled={
                                        disabled || index === 0
                                    }
                                    onClick={() =>
                                        moveBlock(index, -1)
                                    }
                                >
                                    Up
                                </button>

                                <button
                                    type="button"
                                    aria-label="Move block down"
                                    disabled={
                                        disabled
                                        || index === blocks.length - 1
                                    }
                                    onClick={() =>
                                        moveBlock(index, 1)
                                    }
                                >
                                    Down
                                </button>

                                <button
                                    type="button"
                                    className="campaign-builder__remove"
                                    disabled={disabled}
                                    onClick={() =>
                                        replaceBlocks(
                                            blocks.filter(
                                                (_, position) =>
                                                    position !== index,
                                            ),
                                        )
                                    }
                                >
                                    Remove
                                </button>
                            </div>
                        </header>

                        <BlockFields
                            block={block}
                            disabled={disabled}
                            onChange={value =>
                                updateBlock(index, value)
                            }
                        />
                    </article>
                ))}
            </div>

            <section className="campaign-builder__design">
                <h3>Newsletter appearance</h3>

                <div className="campaign-builder__colours">
                    {[
                        ['backgroundColor', 'Background'],
                        ['accentColor', 'Accent colour'],
                        ['textColor', 'Text colour'],
                    ].map(([key, label]) => (
                        <label key={key}>
                            {label}
                            <div>
                                <input
                                    type="color"
                                    value={colours[key]}
                                    disabled={disabled}
                                    onChange={event =>
                                        onDesignChange({
                                            ...colours,
                                            [key]: event.target.value,
                                        })
                                    }
                                />

                                <span>{colours[key]}</span>
                            </div>
                        </label>
                    ))}
                </div>
            </section>
        </section>
    );
}