import { Router } from "express";

import {
    getConfiguration,
    saveConfiguration,
} from "../controllers/configurationController.js";

const router = Router();

router.post("/", saveConfiguration);
router.get("/:configurationId", getConfiguration);

export default router;
