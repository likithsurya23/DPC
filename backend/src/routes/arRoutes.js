import { Router } from "express";

import {
    prepareAR,
    createSession,
    claimSession,
    getAR,
} from "../controllers/arController.js";

const router = Router();

router.post("/prepare", prepareAR);
router.post("/session", createSession);
router.post("/:configurationId/claim", claimSession);

router.get("/", (req, res) => {
    res.set({
        "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        Pragma: "no-cache",
        Expires: "0",
    });
    return res.status(404).json({
        success: false,
        code: "INVALID_AR_LINK",
        message: "Invalid AR link",
    });
});

router.get("/:configurationId", getAR);

export default router;