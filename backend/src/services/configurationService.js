import { createHash } from "node:crypto";

import { normalizePrice } from "../config/arConfig.js";
import { envConfig } from "../config/env.js";
import { getCatalogProductById } from "../repositories/catalogRepository.js";
import {
    findConfigurationRecordById,
    saveConfigurationRecord,
} from "../repositories/configurationRepository.js";
import {
    calculateAuthoritativePricing,
    validateAndResolveConfiguration,
} from "../validators/configurationValidator.js";

export function buildDeterministicConfigurationId({
    productId,
    accessoryIds = [],
    productAssetVersion = "1.0.0",
    accessoryAssetVersions = {},
    assemblyVersion = envConfig.assemblyVersion || "1.0.0",
}) {
    const sortedAccessoryIds = [...accessoryIds].sort();
    const sortedAccessoryVersions = Object.fromEntries(
        Object.keys(accessoryAssetVersions)
            .sort()
            .map((key) => [key, accessoryAssetVersions[key]])
    );

    const payload = JSON.stringify({
        productId,
        accessoryIds: sortedAccessoryIds,
        productAssetVersion,
        accessoryAssetVersions: sortedAccessoryVersions,
        assemblyVersion,
    });

    return createHash("sha256").update(payload).digest("hex");
}

function buildAccessorySummary(accessory, fallbackCurrency) {
    return {
        id: accessory.id,
        name: accessory.name,
        description: accessory.description || "",
        modelURL: accessory.modelURL,
        position: accessory.position || [0, 0, 0],
        rotation: accessory.rotation || [0, 0, 0],
        scale: accessory.scale ?? 1,
        exclusiveGroup: accessory.exclusiveGroup ?? null,
        requires: accessory.requires || [],
        excludes: accessory.excludes || [],
        modelVersion: accessory.modelVersion || "1.0.0",
        price: normalizePrice(accessory.price),
        currency: accessory.currency || fallbackCurrency,
        samplePricing: Boolean(accessory.samplePricing),
    };
}

export async function createSavedConfiguration({
    productId,
    accessoryIds = [],
} = {}) {
    const {
        catalogProduct,
        catalogAccessories,
        orderedAccessoryIds,
        productAssetVersion,
        accessoryAssetVersions,
        pricing,
    } = await validateAndResolveConfiguration({ productId, accessoryIds });

    const assemblyVersion = envConfig.assemblyVersion || "1.0.0";
    const configurationId = buildDeterministicConfigurationId({
        productId: catalogProduct.id,
        accessoryIds: orderedAccessoryIds,
        productAssetVersion,
        accessoryAssetVersions,
        assemblyVersion,
    });

    const saved = await saveConfigurationRecord({
        configurationId,
        productId: catalogProduct.id,
        accessoryIds: orderedAccessoryIds,
        productAssetVersion,
        accessoryAssetVersions,
        assemblyVersion,
        createdAt: new Date(),
    });

    return {
        ...saved,
        productName: catalogProduct.name,
        modelURL: catalogProduct.modelURL,
        accessories: catalogAccessories.map((accessory) =>
            buildAccessorySummary(accessory, pricing.currency)
        ),
        ...pricing,
    };
}

export async function getSavedConfiguration(configurationId) {
    const saved = await findConfigurationRecordById(configurationId);
    if (!saved) {
        return null;
    }

    const catalogProduct = await getCatalogProductById(saved.productId, {
        includeInactive: true,
    });

    if (!catalogProduct) {
        return saved;
    }

    const catalogAccessoryById = new Map(
        (catalogProduct.accessories || []).map((item) => [item.id, item])
    );

    const resolvedAccessories = (saved.accessoryIds || [])
        .map((id) => catalogAccessoryById.get(id))
        .filter(Boolean);

    const pricing = calculateAuthoritativePricing(
        catalogProduct,
        resolvedAccessories
    );

    return {
        ...saved,
        productName: catalogProduct.name,
        modelURL: catalogProduct.modelURL,
        dimensions: catalogProduct.dimensions,
        hotspots: catalogProduct.hotspots || [],
        accessories: resolvedAccessories.map((accessory) =>
            buildAccessorySummary(accessory, pricing.currency)
        ),
        ...pricing,
    };
}
