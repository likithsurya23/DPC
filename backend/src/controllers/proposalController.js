import { redactMongoCredentials } from "../repositories/configurationRepository.js";
import {
    createSalesProposal,
    getSalesProposal,
} from "../services/proposalService.js";

export async function createProposal(req, res) {
    try {
        const proposal = await createSalesProposal(req.body || {});

        console.info("[Proposal] Created sales proposal:", {
            proposalId: proposal.proposalId,
            configurationId: proposal.configurationId,
            productId: proposal.productId,
            quantity: proposal.quantity,
        });

        return res.status(201).json({
            success: true,
            data: proposal,
        });
    } catch (error) {
        const status = error.statusCode || error.status || 500;
        console.error("[Proposal] Creation failed:", {
            status,
            message: redactMongoCredentials(error.message),
        });

        return res.status(status).json({
            success: false,
            message:
                status === 400
                    ? error.message
                    : "Unable to create sales proposal.",
        });
    }
}

export async function getProposal(req, res) {
    const { proposalId } = req.params;
    const accessToken =
        req.get("x-proposal-token") ||
        (typeof req.query?.token === "string" ? req.query.token : "");

    if (!accessToken) {
        return res.status(401).json({
            success: false,
            message: "Proposal access token is required.",
        });
    }

    try {
        const proposal = await getSalesProposal(proposalId, accessToken);

        if (!proposal) {
            return res.status(404).json({
                success: false,
                message: "Sales proposal not found.",
            });
        }

        return res.json({
            success: true,
            data: proposal,
        });
    } catch (error) {
        console.error("[Proposal] Retrieval failed:", {
            proposalId,
            message: redactMongoCredentials(error.message),
        });

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve sales proposal.",
        });
    }
}
