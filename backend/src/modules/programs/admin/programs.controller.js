import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    getProgramsOverview,
    listPrograms,
    getProgram,
    createProgram,
    updateProgram,
    updateProgramStatus,
    updateProgramFeatured,
    updateProgramRegistration,
} from './programs.service.js';

export const getProgramsOverviewController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getProgramsOverview(),
        );
    },
);

export const listProgramsController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await listPrograms(req.adminProgramQuery),
        );
    },
);

export const getProgramController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getProgram(req.adminProgramParams.programId),
        );
    },
);

export const createProgramController = asyncHandler(
    async (req, res) => {
        const program = await createProgram(
            req.adminProgramInput,
        );

        return sendCreated(
            res,
            program,
            { message: 'Program created successfully.' },
        );
    },
);

export const updateProgramController = asyncHandler(
    async (req, res) => {
        const program = await updateProgram(
            req.adminProgramParams.programId,
            req.adminProgramInput,
        );

        return sendOk(
            res,
            program,
            { message: 'Program updated successfully.' },
        );
    },
);

export const updateProgramStatusController = asyncHandler(
    async (req, res) => {
        const program = await updateProgramStatus(
            req.adminProgramParams.programId,
            req.adminProgramInput.status,
        );

        return sendOk(
            res,
            program,
            { message: 'Program status updated successfully.' },
        );
    },
);

export const updateProgramFeaturedController = asyncHandler(
    async (req, res) => {
        const program = await updateProgramFeatured(
            req.adminProgramParams.programId,
            req.adminProgramInput.isFeatured,
        );

        return sendOk(
            res,
            program,
            { message: 'Featured status updated successfully.' },
        );
    },
);

export const updateProgramRegistrationController = asyncHandler(
    async (req, res) => {
        const program = await updateProgramRegistration(
            req.adminProgramParams.programId,
            req.adminProgramInput.registrationOpen,
        );

        return sendOk(
            res,
            program,
            {
                message: req.adminProgramInput.registrationOpen
                    ? 'Program registrations opened.'
                    : 'Program registrations closed.',
            },
        );
    },
);
