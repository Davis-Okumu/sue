import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateProgramId,
    validateListPrograms,
    validateCreateProgram,
    validateUpdateProgram,
    validateProgramStatus,
    validateProgramFeatured,
    validateProgramRegistration,
} from './programs.validation.js';

import {
    getProgramsOverviewController,
    listProgramsController,
    getProgramController,
    createProgramController,
    updateProgramController,
    updateProgramStatusController,
    updateProgramFeaturedController,
    updateProgramRegistrationController,
} from './programs.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
});

router.get(
    '/overview',
    getProgramsOverviewController,
);

router.get(
    '/',
    validateListPrograms,
    listProgramsController,
);

router.post(
    '/',
    validateCreateProgram,
    createProgramController,
);

router.get(
    '/:programId',
    validateProgramId,
    getProgramController,
);

router.patch(
    '/:programId',
    validateProgramId,
    validateUpdateProgram,
    updateProgramController,
);

router.patch(
    '/:programId/status',
    validateProgramId,
    validateProgramStatus,
    updateProgramStatusController,
);

router.patch(
    '/:programId/featured',
    validateProgramId,
    validateProgramFeatured,
    updateProgramFeaturedController,
);

router.patch(
    '/:programId/registration',
    validateProgramId,
    validateProgramRegistration,
    updateProgramRegistrationController,
);

export const adminProgramsRouter = router;

export default adminProgramsRouter;
