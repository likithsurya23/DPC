import { timingSafeEqual } from "node:crypto";

import Proposal from "../models/Proposal.js";
import { redactMongoCredentials } from "./configurationRepository.js";

const SAFE_PROPOSAL_ID = /^SHP-\d{8}-[A-Z0-9]{6}$/;

export function isValidProposalId(id) {
    return typeof id === "string" && SAFE_PROPOSAL_ID.test(id);
}

function serializeProposalDoc(doc, { includeAccessToken = false } = {}) {
    if (!doc) return null;

    const base = {
        proposalId: doc.proposalId,
        configurationId: doc.configurationId,
        productId: doc.productId,
        accessoryIds: Array.isArray(doc.accessoryIds) ? doc.accessoryIds : [],
        customerName: doc.customerName,
        companyName: doc.companyName,
        customerEmail: doc.customerEmail || "",
        salesRepName: doc.salesRepName,
        quantity: doc.quantity,
        remarks: doc.remarks || "",
        unitBasePrice: doc.unitBasePrice ?? null,
        unitAccessorySubtotal: doc.unitAccessorySubtotal ?? null,
        unitPrice: doc.unitPrice ?? null,
        estimatedTotal: doc.estimatedTotal ?? null,
        currency: doc.currency || "INR",
        usesSamplePricing: Boolean(doc.usesSamplePricing),
        preparedAt:
            doc.preparedAt instanceof Date
                ? doc.preparedAt.toISOString()
                : doc.preparedAt,
    };

    if (includeAccessToken && doc.accessToken) {
        base.accessToken = doc.accessToken;
    }

    return base;
}

export async function saveProposalRecord(record) {
    if (!isValidProposalId(record?.proposalId)) {
        throw new Error("Invalid proposal reference ID.");
    }

    try {
        const created = await Proposal.create({
            proposalId: record.proposalId,
            accessToken: record.accessToken,
            configurationId: record.configurationId,
            productId: record.productId,
            accessoryIds: Array.isArray(record.accessoryIds)
                ? [...record.accessoryIds]
                : [],
            customerName: record.customerName,
            companyName: record.companyName,
            customerEmail: record.customerEmail || "",
            salesRepName: record.salesRepName,
            quantity: record.quantity,
            remarks: record.remarks || "",
            unitBasePrice: record.unitBasePrice ?? null,
            unitAccessorySubtotal: record.unitAccessorySubtotal ?? null,
            unitPrice: record.unitPrice ?? null,
            estimatedTotal: record.estimatedTotal ?? null,
            currency: record.currency || "INR",
            usesSamplePricing: Boolean(record.usesSamplePricing),
            preparedAt: record.preparedAt ? new Date(record.preparedAt) : new Date(),
        });

        return serializeProposalDoc(created.toObject(), {
            includeAccessToken: true,
        });
    } catch (error) {
        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.statusCode = 500;
        throw safeError;
    }
}

export async function findProposalByIdAndToken(proposalId, accessToken) {
    if (!isValidProposalId(proposalId) || typeof accessToken !== "string" || !accessToken) {
        return null;
    }

    try {
        const doc = await Proposal.findOne({ proposalId })
            .select("+accessToken")
            .lean();

        if (!doc || !doc.accessToken) {
            return null;
        }

        const expectedBuf = Buffer.from(doc.accessToken, "utf8");
        const providedBuf = Buffer.from(accessToken, "utf8");
        if (
            expectedBuf.length !== providedBuf.length ||
            !timingSafeEqual(expectedBuf, providedBuf)
        ) {
            return null;
        }

        return serializeProposalDoc(doc, { includeAccessToken: false });
    } catch (error) {
        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.statusCode = 500;
        throw safeError;
    }
}
