import { Router } from 'express';

import {
    listArticlesController,
    listBlogCategoriesController,
    listBlogAuthorsController,
    listBlogTagsController,
    getArticleBySlugController,
    getArticleByIdController,
    getRelatedArticlesController,
} from './blog.controller.js';

/* =========================================================
   SUE — BLOG ROUTES

   File:
   src/modules/blog/blog.routes.js

   Base path:
   /api/v1/blog

   Responsibilities:
   - Register public blog endpoints
   - Connect endpoints to blog controllers
   - Maintain correct route ordering
   - Support article discovery
   - Support article search and filtering
   - Support blog categories, authors and tags
   - Support individual article retrieval
   - Support related articles

   All endpoints are public and read-only.

   Validation:
   blog.controller.js
   blog.service.js
   blog.validation.js

   Database access:
   blog.repository.js
========================================================= */

const router = Router();

/* =========================================================
   ARTICLE COLLECTION

   GET /api/v1/blog/articles

   Supported query parameters:
   - page
   - limit
   - search
   - category
   - author
   - tag
   - featured
   - sort
   - publicationPeriod
   - publishedFrom
   - publishedTo
   - minReadingTime
   - maxReadingTime

   Supported aliases are defined in blog.validation.js.

   Returns:
   {
       success: true,
       data: {
           items: [],
           pagination: {}
       },
       requestId: "..."
   }
========================================================= */

router.get(
    '/articles',

    listArticlesController,
);

/* =========================================================
   BLOG CATEGORIES

   GET /api/v1/blog/categories

   Returns public blog categories available
   for article discovery and filtering.
========================================================= */

router.get(
    '/categories',

    listBlogCategoriesController,
);

/* =========================================================
   BLOG AUTHORS

   GET /api/v1/blog/authors

   Returns normalized public author profiles.
========================================================= */

router.get(
    '/authors',

    listBlogAuthorsController,
);

/* =========================================================
   BLOG TAGS

   GET /api/v1/blog/tags

   Returns available public article tags.
========================================================= */

router.get(
    '/tags',

    listBlogTagsController,
);

/* =========================================================
   ARTICLE BY ID

   GET /api/v1/blog/articles/id/:id

   Parameters:
   - id: MySQL BIGINT UNSIGNED identifier

   The controller and service preserve the
   identifier as a string to avoid precision loss.

   Register specific article routes before
   the generic article slug route.
========================================================= */

router.get(
    '/articles/id/:id',

    getArticleByIdController,
);

/* =========================================================
   RELATED ARTICLES

   GET /api/v1/blog/articles/:slug/related

   Parameters:
   - slug: Source article slug

   Optional query:
   - limit

   Default limit: 4
   Maximum limit: 24

   The service excludes the source article,
   unpublished articles and duplicate results.
========================================================= */

router.get(
    '/articles/:slug/related',

    getRelatedArticlesController,
);

/* =========================================================
   ARTICLE BY SLUG

   GET /api/v1/blog/articles/:slug

   Parameters:
   - slug: Article URL identifier

   Returns:
   - Article metadata
   - Article content
   - Category information
   - Author information
   - Article tags
   - Publication dates
   - Reading duration
   - Featured status
   - SEO information

   Only publicly published articles are returned.

   Keep the generic slug route after the
   more specific article routes.
========================================================= */

router.get(
    '/articles/:slug',

    getArticleBySlugController,
);

/* =========================================================
   EXPORT BLOG ROUTER
========================================================= */

export default router;
