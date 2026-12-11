import { Router } from 'express';

import {
    getPublicConfigurationController,
} from './configuration.controller.js';

const router = Router();

router.get(
    '/configuration',
    getPublicConfigurationController,
);

export const publicSettingsRouter = router;

export default publicSettingsRouter;
