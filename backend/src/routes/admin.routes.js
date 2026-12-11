import adminAccountRouter from '../modules/account/account.routes.js';
import adminSettingsRouter from '../modules/settings/admin/settings.routes.js';
import adminContentRouter from '../modules/content/admin/content.routes.js';
import adminDeliveryRouter from '../modules/delivery/admin/delivery.routes.js';
import adminNewsletterRouter from '../modules/newsletter/admin/newsletter.routes.js';
import { adminSupportRouter } from '../modules/support/admin/support.routes.js';

import { adminCouponsRouter } from '../modules/coupons/admin/coupons.routes.js';

import { adminBlogRouter } from '../modules/blog/admin/blog.routes.js';
import { adminBlogCategoriesRouter } from '../modules/blog/admin/categories.routes.js';

import { adminRegistrationsRouter } from '../modules/programs/admin/registrations.routes.js';

import {
    adminProgramsRouter,
} from '../modules/programs/admin/programs.routes.js';

import {
    adminCustomersRouter,
} from '../modules/customers/admin/customers.routes.js';

import {
    adminPaymentsRouter,
} from '../modules/payments/admin/payments.routes.js';

import {
    adminOrdersRouter,
} from '../modules/orders/admin/orders.routes.js';

import {
    adminInventoryRouter,
} from '../modules/inventory/admin/inventory.routes.js';

import {
    adminBooksRouter,
} from '../modules/books/admin/books.routes.js';

import {
    adminCategoriesRouter,
} from '../modules/books/admin/categories.routes.js';

import {
    adminDashboardRouter,
} from '../modules/dashboard/admin/dashboard.routes.js';

import {
    Router,
} from 'express';

import {
    adminAuthRouter,
} from '../modules/auth/admin/auth.routes.js';

import {
    authenticateAdmin,
} from '../middleware/authenticate-admin.js';

export function createAdminRouter() {
    const router = Router();

    router.use('/auth', adminAuthRouter);

    // All business management routes registered
    // below this middleware require admin authentication.

    router.use(authenticateAdmin);

    router.use('/dashboard', adminDashboardRouter);
    router.use('/books', adminBooksRouter);
    router.use('/categories', adminCategoriesRouter);
    router.use('/inventory', adminInventoryRouter);
    router.use('/orders', adminOrdersRouter);
    router.use('/payments', adminPaymentsRouter);
    router.use('/customers', adminCustomersRouter);
    router.use('/programs', adminProgramsRouter);
    router.use('/program-registrations', adminRegistrationsRouter);
    router.use('/blog', adminBlogRouter);
    router.use('/blog-categories', adminBlogCategoriesRouter);
    router.use('/coupons', adminCouponsRouter);
    router.use('/support', adminSupportRouter);
    router.use('/newsletter', adminNewsletterRouter);
    router.use('/settings', adminSettingsRouter);
    router.use('/account', adminAccountRouter);
    router.use('/content', adminContentRouter);
    router.use('/delivery', adminDeliveryRouter);

    return router;
}

export const adminRouter = createAdminRouter();

export default adminRouter;
