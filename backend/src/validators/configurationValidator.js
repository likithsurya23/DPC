import { normalizePrice } from "../config/arConfig.js";
import { getCatalogProductById } from "../repositories/catalogRepository.js";

function validationError(message) {
    const error = new Error(message);
    error.status = 400;
    error.statusCode = 400;
    return error;
}

export function calculateAuthoritativePricing(
    catalogProduct,
    selectedAccessories = []
) {
    const basePrice = normalizePrice(catalogProduct?.price);
    const accessoryPrices = selectedAccessories.map((item) =>
        normalizePrice(item?.price)
    );
    const hasAllAccessoryPrices = accessoryPrices.every(
        (price) => price !== null
    );

    const accessorySubtotal = hasAllAccessoryPrices
        ? accessoryPrices.reduce((sum, price) => sum + price, 0)
        : null;

    const total =
        basePrice !== null && accessorySubtotal !== null
            ? basePrice + accessorySubtotal
            : null;

    const samplePricing =
        Boolean(catalogProduct?.samplePricing) ||
        selectedAccessories.some((item) => Boolean(item?.samplePricing));

    return {
        basePrice,
        accessorySubtotal,
        total,
        currency:
            typeof catalogProduct?.currency === "string" &&
            catalogProduct.currency.trim()
                ? catalogProduct.currency.trim()
                : "USD",
        samplePricing,
        pricingPending: total === null,
    };
}

export async function validateAndResolveConfiguration({
    productId,
    accessoryIds = [],
} = {}) {
    if (typeof productId !== "string" || !productId.trim()) {
        throw validationError("Invalid product.");
    }

    const catalogProduct = await getCatalogProductById(productId.trim());
    if (!catalogProduct) {
        throw validationError("Invalid product.");
    }

    const maxAccessories =
        typeof catalogProduct.maxAccessories === "number" &&
        catalogProduct.maxAccessories > 0
            ? catalogProduct.maxAccessories
            : 5;

    if (
        !Array.isArray(accessoryIds) ||
        accessoryIds.length > maxAccessories ||
        !accessoryIds.every((id) => typeof id === "string")
    ) {
        throw validationError("Invalid accessories.");
    }

    const catalogAccessoryById = new Map(
        (catalogProduct.accessories || []).map((item) => [item.id, item])
    );

    const uniqueIds = [...new Set(accessoryIds)];
    const uniqueSet = new Set(uniqueIds);
    const exclusiveGroups = new Set();

    for (const id of uniqueIds) {
        if (!catalogAccessoryById.has(id)) {
            throw validationError(`Unsupported accessory: ${id}`);
        }

        const accessory = catalogAccessoryById.get(id);

        if (accessory.exclusiveGroup) {
            if (exclusiveGroups.has(accessory.exclusiveGroup)) {
                throw validationError("Conflicting accessory selection.");
            }
            exclusiveGroups.add(accessory.exclusiveGroup);
        }

        for (const requiredId of accessory.requires || []) {
            if (!uniqueSet.has(requiredId)) {
                throw validationError(
                    `Accessory ${id} requires ${requiredId}.`
                );
            }
        }

        for (const excludedId of accessory.excludes || []) {
            if (uniqueSet.has(excludedId)) {
                throw validationError(
                    `Accessory ${id} is incompatible with ${excludedId}.`
                );
            }
        }
    }

    const accessories = [];
    const catalogAccessories = [];
    const orderedAccessoryIds = [];
    const accessoryAssetVersions = {};

    // Preserve a consistent part order matching product definition.
    for (const item of catalogProduct.accessories || []) {
        if (uniqueSet.has(item.id)) {
            accessories.push({
                file: item.file,
                exclusiveGroup: item.exclusiveGroup,
                position: item.position || [0, 0, 0],
                rotation: item.rotation || [0, 0, 0],
                scale: item.scale ?? 1,
                modelVersion: item.modelVersion || "1.0.0",
            });
            catalogAccessories.push(item);
            orderedAccessoryIds.push(item.id);
            accessoryAssetVersions[item.id] = item.modelVersion || "1.0.0";
        }
    }

    const arProduct = {
        id: catalogProduct.id,
        name: catalogProduct.name,
        file: catalogProduct.file,
        rotation: catalogProduct.rotation || [0, 0, 0],
        scale: catalogProduct.scale ?? 1,
        accessories: catalogProduct.accessoryIds || [],
        modelVersion: catalogProduct.modelVersion || "1.0.0",
    };

    const pricing = calculateAuthoritativePricing(
        catalogProduct,
        catalogAccessories
    );

    return {
        product: arProduct,
        catalogProduct,
        accessories,
        catalogAccessories,
        orderedAccessoryIds,
        productAssetVersion: catalogProduct.modelVersion || "1.0.0",
        accessoryAssetVersions,
        pricing,
    };
}
