import { Router } from "express";

import {
    createProposal,
    getProposal,
} from "../controllers/proposalController.js";

const router = Router();

router.post("/", createProposal);
router.get("/:proposalId", getProposal);

export default router;
