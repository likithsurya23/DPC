import { randomUUID } from "node:crypto";

import { normalizePrice } from "../config/arConfig.js";
import {
    findConfigurationRecordById,
    saveConfigurationRecord,
} from "../repositories/configurationRepository.js";
import { validateAndResolveConfiguration } from "../validators/configurationValidator.js";

export async function createSavedConfiguration({
    productId,
    accessoryIds = [],
} = {}) {
    const {
        catalogProduct,
        catalogAccessories,
        orderedAccessoryIds,
        pricing,
    } = validateAndResolveConfiguration({ productId, accessoryIds });

    const configurationId = randomUUID();

    const record = {
        configurationId,
        productId: catalogProduct.id,
        productName: catalogProduct.name,
        accessoryIds: orderedAccessoryIds,
        accessories: catalogAccessories.map((accessory) => ({
            id: accessory.id,
            name: accessory.name,
            price: normalizePrice(accessory.price),
            currency: accessory.currency || pricing.currency,
            samplePricing: Boolean(accessory.samplePricing),
        })),
        ...pricing,
        createdAt: new Date().toISOString(),
    };

    return saveConfigurationRecord(record);
}

export async function getSavedConfiguration(configurationId) {
    return findConfigurationRecordById(configurationId);
}
