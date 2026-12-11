import {
    getAdminSettingsOverview,
} from './settings.repository.js';

export async function getSettingsOverview() {
    const overview = await getAdminSettingsOverview();

    return {
        ...overview,

        currency: 'KES',

        capabilities: {
            pageMetadataEditing: true,

            seoEditing: true,

            structuralContentEditing: false,

            publicationEditing: false,

            legalVersionEditing: false,

            deliveryMethodManagement: true,

            deliveryPricingManagement: true,

            pickupMethodManagement: true,

            pickupLocationEditing: false,

            paymentCredentialEditing: false,

            environmentEditing: false,
        },

        sections: [
            {
                key: 'content',
                label: 'Website content',
                endpoint: '/api/v1/admin/content/pages',
            },

            {
                key: 'delivery',
                label: 'Delivery methods',
                endpoint: '/api/v1/admin/delivery/methods',
            },
        ],
    };
}
