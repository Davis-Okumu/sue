import { z } from 'zod';

import {
    escapeHtml,
    hashContent,
    isSafeHttpsUrl,
} from './newsletter.security.js';

import {
    CONTENT_SCHEMA_VERSION,
    RENDERER_VERSION,
    NEWSLETTER_LIMITS,
} from './newsletter.constants.js';

const urlSchema = z.string()
    .max(NEWSLETTER_LIMITS.maximumUrlLength)
    .refine(isSafeHttpsUrl, 'A valid HTTPS URL is required.');

const textSchema = z.string()
    .trim()
    .min(1)
    .max(NEWSLETTER_LIMITS.maximumTextLength);

export const contentBlockSchema = z.discriminatedUnion(
    'type',
    [
        z.object({
            type: z.literal('heading'),
            text: textSchema,
            level: z.number().int().min(1).max(3).default(2),
        }).strict(),

        z.object({
            type: z.literal('paragraph'),
            text: textSchema,
        }).strict(),

        z.object({
            type: z.literal('button'),
            label: z.string().trim().min(1).max(150),
            url: urlSchema,
        }).strict(),

        z.object({
            type: z.literal('image'),
            url: urlSchema,
            alt: z.string().trim().min(1).max(255),
        }).strict(),

        z.object({
            type: z.literal('divider'),
        }).strict(),

        z.object({
            type: z.literal('spacer'),
            height: z.number().int().min(8).max(80),
        }).strict(),
    ],
);

export const newsletterContentSchema = z.object({
    schemaVersion: z.literal(CONTENT_SCHEMA_VERSION),
    blocks: z.array(contentBlockSchema)
        .max(NEWSLETTER_LIMITS.maximumBlocks),
}).strict().refine(
    (value) => Buffer.byteLength(
        JSON.stringify(value),
        'utf8',
    ) <= NEWSLETTER_LIMITS.maximumContentBytes,
    'Newsletter content exceeds the permitted size.',
);

export const newsletterDesignSchema = z.object({
    backgroundColor: z.string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .default('#f4f6f4'),

    accentColor: z.string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .default('#315c45'),

    textColor: z.string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .default('#24332b'),
}).strict();

function renderBlock(block, design) {
    switch (block.type) {
        case 'heading':
            return `<h${block.level} style="margin:0 0 18px;">${escapeHtml(block.text)}</h${block.level}>`;

        case 'paragraph':
            return `<p style="line-height:1.65;margin:0 0 18px;">${escapeHtml(block.text).replaceAll('\n', '<br>')}</p>`;

        case 'button':
            return `<p style="margin:24px 0;"><a href="${escapeHtml(block.url)}" style="display:inline-block;padding:14px 24px;background:${design.accentColor};color:#ffffff;text-decoration:none;border-radius:6px;">${escapeHtml(block.label)}</a></p>`;

        case 'image':
            return `<p style="margin:18px 0;"><img src="${escapeHtml(block.url)}" alt="${escapeHtml(block.alt)}" width="552" style="display:block;max-width:100%;height:auto;border:0;"></p>`;

        case 'divider':
            return '<hr style="border:0;border-top:1px solid #dddddd;margin:24px 0;">';

        case 'spacer':
            return `<div style="height:${block.height}px;line-height:${block.height}px;">&nbsp;</div>`;

        default:
            throw new Error('Unsupported newsletter block.');
    }
}

function renderTextBlock(block) {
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

        case 'spacer':
            return '';

        default:
            throw new Error('Unsupported newsletter block.');
    }
}

export function renderNewsletter({
    subject = '',
    previewText = null,
    content,
    design = null,
}) {
    const validatedContent =
        newsletterContentSchema.parse(content);

    const validatedDesign =
        newsletterDesignSchema.parse(design ?? {});

    const body = validatedContent.blocks
        .map((block) => renderBlock(block, validatedDesign))
        .join('\n');

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${validatedDesign.backgroundColor};font-family:Arial,sans-serif;color:${validatedDesign.textColor};">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(previewText)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;">
<tr><td style="padding:24px;">
<p style="font-weight:bold;color:${validatedDesign.accentColor};">SUE</p>
${body}
<hr style="border:0;border-top:1px solid #dddddd;">
<p style="font-size:12px;color:#666666;">SUE Newsletter</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

    const text = [
        'SUE',
        subject,
        ...validatedContent.blocks.map(renderTextBlock),
        'SUE Newsletter',
    ].join('\n\n');

    return {
        subject,
        previewText,
        content: validatedContent,
        design: validatedDesign,
        html,
        text,
        rendererVersion: RENDERER_VERSION,
        contentSchemaVersion: CONTENT_SCHEMA_VERSION,
        contentHash: hashContent({
            subject,
            previewText,
            content: validatedContent,
            design: validatedDesign,
            rendererVersion: RENDERER_VERSION,
        }),

        // Recipient-specific unsubscribe content must be
        // appended by the future delivery renderer.
        deliveryReady: false,
    };
}
