import {
    asyncHandler,
} from '../utils/async-handler.js';

import {
    getAdminToken,
    authenticateAdminToken,
} from '../modules/auth/admin/session.service.js';

export const authenticateAdmin = asyncHandler(
    async (req, _res, next) => {
        const token = getAdminToken(req);

        req.admin = await authenticateAdminToken(
            token,
        );

        return next();
    },
);

export default authenticateAdmin;
