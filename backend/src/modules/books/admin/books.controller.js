import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import * as service from './books.service.js';

export const listBooksController =
    asyncHandler(async (req, res) => {
        const result =
            await service.getAdminBooks(
                req.adminInput.query,
            );

        return sendOk(res, result);
    });

export const getBookController =
    asyncHandler(async (req, res) => {
        const book =
            await service.getAdminBook(
                req.adminInput.params.id,
            );

        return sendOk(res, { book });
    });

export const createBookController =
    asyncHandler(async (req, res) => {
        const book =
            await service.createBook(
                req.adminInput.body,
            );

        return sendCreated(
            res,
            { book },
            {
                message: 'Book created successfully.',
            },
        );
    });

export const updateBookController =
    asyncHandler(async (req, res) => {
        const book =
            await service.updateBook(
                req.adminInput.params.id,
                req.adminInput.body,
            );

        return sendOk(
            res,
            { book },
            {
                message: 'Book updated successfully.',
            },
        );
    });

export const updateBookStatusController =
    asyncHandler(async (req, res) => {
        const book =
            await service.changeBookStatus(
                req.adminInput.params.id,
                req.adminInput.body.status,
            );

        return sendOk(
            res,
            { book },
            {
                message: 'Book status updated.',
            },
        );
    });

export const updateBookFeaturedController =
    asyncHandler(async (req, res) => {
        const book =
            await service.changeBookFeatured(
                req.adminInput.params.id,
                req.adminInput.body.isFeatured,
            );

        return sendOk(
            res,
            { book },
            {
                message: 'Featured status updated.',
            },
        );
    });
