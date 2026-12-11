import { ApiError } from '../../../utils/api-error.js';

import {
    listAdminPrograms,
    getAdminProgram,
    getAdminProgramsOverview,
    createAdminProgram,
    updateAdminProgram,
    changeAdminProgramStatus,
    changeAdminProgramFeatured,
    changeAdminProgramRegistration,
} from './programs.repository.js';

async function perform(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }

        if (
            error.code === 'DATABASE_DUPLICATE_ENTRY' ||
            error.code === 'ER_DUP_ENTRY'
        ) {
            throw ApiError.conflict(
                'A program with this unique identifier already exists.',
                'PROGRAM_DUPLICATE_ENTRY',
            );
        }

        throw error;
    }
}

export function getProgramsOverview() {
    return perform(() => getAdminProgramsOverview());
}

export function listPrograms(filters) {
    return perform(() => listAdminPrograms(filters));
}

export async function getProgram(programId) {
    return perform(async () => {
        const program = await getAdminProgram(programId);

        if (!program) {
            throw ApiError.notFound(
                'Program not found.',
                'PROGRAM_NOT_FOUND',
            );
        }

        return program;
    });
}

export function createProgram(input) {
    return perform(() => createAdminProgram(input));
}

export function updateProgram(programId, input) {
    return perform(() => updateAdminProgram(programId, input));
}

export function updateProgramStatus(programId, status) {
    return perform(
        () => changeAdminProgramStatus(programId, status),
    );
}

export function updateProgramFeatured(programId, isFeatured) {
    return perform(
        () => changeAdminProgramFeatured(programId, isFeatured),
    );
}

export function updateProgramRegistration(
    programId,
    registrationOpen,
) {
    return perform(
        () => changeAdminProgramRegistration(
            programId,
            registrationOpen,
        ),
    );
}
