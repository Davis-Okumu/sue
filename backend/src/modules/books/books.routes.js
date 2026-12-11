import { Router } from 'express';

import {
    listBooksController,
    listBookCategoriesController,
    getBookBySlugController,
    getBookByIdController,
    getRelatedBooksController,
} from './books.controller.js';

/* =========================================================
   SUE — BOOKS ROUTES

   Base endpoint:
   /api/v1/books

   Responsibilities:
   - Public book catalogue endpoints
   - Book search and filtering
   - Book category retrieval
   - Individual book retrieval
   - Related book retrieval
   - Controller registration

   Request validation is handled by the controller
   and service layers.

   All endpoints in this module are public and
   read-only.
========================================================= */

const router = Router();

/* =========================================================
   BOOK COLLECTION

   GET /api/v1/books

   Supported query parameters:

   - page
   - limit
   - search
   - category
   - author
   - format
   - language
   - minPrice
   - maxPrice
   - featured
   - bestseller
   - newArrival
   - inStock
   - sort
========================================================= */

router.get(
    '/',
    listBooksController,
);

/* =========================================================
   BOOK CATEGORIES

   GET /api/v1/books/categories

   Returns public book categories.

   This static route must be registered before
   the dynamic /:slug route.
========================================================= */

router.get(
    '/categories',
    listBookCategoriesController,
);

/* =========================================================
   BOOK BY IDENTIFIER

   GET /api/v1/books/id/:id

   Supports validated numeric and public string
   identifiers.
========================================================= */

router.get(
    '/id/:id',
    getBookByIdController,
);

/* =========================================================
   RELATED BOOKS

   GET /api/v1/books/:slug/related

   Supported query parameters:

   - limit

   Returns related books while excluding the
   requested source book.
========================================================= */

router.get(
    '/:slug/related',
    getRelatedBooksController,
);

/* =========================================================
   BOOK BY SLUG

   GET /api/v1/books/:slug

   Returns detailed information about an
   individual public book.

   Register this general dynamic route after
   the more specific routes.
========================================================= */

router.get(
    '/:slug',
    getBookBySlugController,
);

/* =========================================================
   ROUTER EXPORTS
========================================================= */

export {
    router as booksRouter,
};

export default router;
