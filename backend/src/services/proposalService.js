import { randomBytes } from "node:crypto";

import { normalizePrice } from "../config/arConfig.js";
import { getCatalogProductById } from "../repositories/catalogRepository.js";
import {
    findProposalByIdAndToken,
    saveProposalRecord,
} from "../repositories/proposalRepository.js";
import { createSavedConfiguration } from "./configurationService.js";
import { validateAndResolveProposal } from "../validators/proposalValidator.js";

function generateProposalReferenceId(now = new Date()) {
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, "0");
    const day = String(now.getUTCDate()).padStart(2, "0");
    const suffix = randomBytes(3).toString("hex").toUpperCase();
    return `SHP-${year}${month}${day}-${suffix}`;
}

export async function createSalesProposal(payload = {}) {
    const {
        catalogProduct,
        catalogAccessories,
        orderedAccessoryIds,
        pricing,
        customerName,
        companyName,
        customerEmail,
        salesRepName,
        quantity,
        remarks,
    } = await validateAndResolveProposal(payload);

    // Reuse deterministic configuration storage without duplicating printer config records
    const savedConfig = await createSavedConfiguration({
        productId: catalogProduct.id,
        accessoryIds: orderedAccessoryIds,
    });

    const preparedAt = new Date();
    const proposalId = generateProposalReferenceId(preparedAt);
    const accessToken = randomBytes(24).toString("hex");

    const unitBasePrice = normalizePrice(pricing.basePrice);
    const unitAccessorySubtotal = normalizePrice(pricing.accessorySubtotal);
    const unitPrice = normalizePrice(pricing.total);
    const estimatedTotal =
        unitPrice !== null ? Math.round(unitPrice * quantity * 100) / 100 : null;

    const savedProposal = await saveProposalRecord({
        proposalId,
        accessToken,
        configurationId: savedConfig.configurationId,
        productId: catalogProduct.id,
        accessoryIds: orderedAccessoryIds,
        customerName,
        companyName,
        customerEmail,
        salesRepName,
        quantity,
        remarks,
        unitBasePrice,
        unitAccessorySubtotal,
        unitPrice,
        estimatedTotal,
        currency: pricing.currency,
        usesSamplePricing: Boolean(pricing.usesSamplePricing),
        preparedAt,
    });

    return {
        ...savedProposal,
        productName: catalogProduct.name,
        accessories: catalogAccessories.map((acc) => ({
            id: acc.id,
            name: acc.name,
            price: normalizePrice(acc.price),
            currency: acc.currency || pricing.currency,
        })),
    };
}

export async function getSalesProposal(proposalId, accessToken) {
    const proposal = await findProposalByIdAndToken(proposalId, accessToken);
    if (!proposal) {
        return null;
    }

    const catalogProduct = await getCatalogProductById(proposal.productId, {
        includeInactive: true,
    });

    const accessoryById = new Map(
        (catalogProduct?.accessories || []).map((item) => [item.id, item])
    );

    const accessories = (proposal.accessoryIds || [])
        .map((id) => accessoryById.get(id))
        .filter(Boolean)
        .map((acc) => ({
            id: acc.id,
            name: acc.name,
            price: normalizePrice(acc.price),
            currency: acc.currency || proposal.currency,
        }));

    return {
        ...proposal,
        productName: catalogProduct?.name || proposal.productId,
        accessories,
    };
}
