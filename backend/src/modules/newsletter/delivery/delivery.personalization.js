import {
    createHash,
    timingSafeEqual,
} from 'node:crypto';

import {
    escapeHtml,
} from '../shared/newsletter.security.js';

import {
    validateCampaignProviderMessage,
} from './delivery.provider.js';

export function verifyUnsubscribeToken(
    token,
    expectedHash,
) {
    if (
        typeof token !== 'string'
        || !token
        || token.length > 512
        || typeof expectedHash !== 'string'
        || !/^[a-f0-9]{64}$/u.test(expectedHash)
    ) {
        return false;
    }

    const actual = createHash('sha256')
        .update(token)
        .digest();

    const expected = Buffer.from(expectedHash, 'hex');

    return timingSafeEqual(actual, expected);
}

export function buildCampaignUnsubscribeUrl({
    publicOrigin,
    token,
    expectedHash,
}) {
    if (!verifyUnsubscribeToken(token, expectedHash)) {
        throw new Error('UNSUBSCRIBE_TOKEN_MISMATCH');
    }

    const origin = new URL(publicOrigin);

    if (
        origin.protocol !== 'https:'
        || origin.username
        || origin.password
        || origin.pathname !== '/'
        || origin.search
        || origin.hash
    ) {
        throw new TypeError('Invalid public origin.');
    }

    const url = new URL(
        '/newsletter/unsubscribe',
        origin,
    );

    url.searchParams.set('token', token);

    return url.href;
}

export function personalizeCampaignMessage({
    rendered,
    subscriber,
    unsubscribeToken,
    configuration,
}) {
    if (
        !rendered
        || typeof rendered.html !== 'string'
        || typeof rendered.text !== 'string'
        || !subscriber
        || !configuration?.configured
    ) {
        throw new TypeError(
            'Campaign personalization inputs are incomplete.',
        );
    }

    const unsubscribeUrl = buildCampaignUnsubscribeUrl({
        publicOrigin: configuration.publicOrigin,
        token: unsubscribeToken,
        expectedHash: subscriber.unsubscribe_token_hash,
    });

    const name = String(subscriber.name ?? '')
        .replace(/[\r\n]/gu, ' ')
        .trim()
        .slice(0, 150);

    const greeting = name
        ? `Hello ${name},`
        : 'Hello,';

    const footer = [
        '<hr>',
        `<p>${escapeHtml(configuration.postalAddress)}</p>`,
        '<p>You received this newsletter because you subscribed to SUE.</p>',
        `<p><a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a></p>`,
    ].join('\n');

    if (
        !/<\/body>\s*<\/html>\s*$/iu.test(rendered.html)
    ) {
        throw new Error('INVALID_RENDERED_DOCUMENT');
    }

    const html = rendered.html.replace(
        /<\/body>\s*<\/html>\s*$/iu,
        () => `${footer}\n</body>\n</html>`,
    );

    const text = [
        greeting,
        rendered.text,
        configuration.postalAddress,
        'You received this newsletter because you subscribed to SUE.',
        `Unsubscribe: ${unsubscribeUrl}`,
    ].join('\n\n');

    const message = {
        to: subscriber.email,
        senderName: configuration.senderName,
        senderEmail: configuration.senderEmail,
        replyToEmail: configuration.replyToEmail,
        subject: rendered.subject,
        html,
        text,
        unsubscribeUrl,
    };

    validateCampaignProviderMessage(message);

    // This object contains personal information and a token.
    // Never persist it in attempt logs or campaign snapshots.
    return Object.freeze(message);
}
