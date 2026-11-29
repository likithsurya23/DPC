import { loadCatalog, normalizePrice } from "../config/arConfig.js";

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

export function validateAndResolveConfiguration({
    productId,
    accessoryIds = [],
} = {}) {
    const { catalogProducts, arProducts, arAccessories } = loadCatalog();

    if (
        typeof productId !== "string" ||
        !Object.hasOwn(arProducts, productId)
    ) {
        throw validationError("Invalid product.");
    }

    const arProduct = arProducts[productId];
    const catalogProduct = catalogProducts.find(
        (item) => item.id === productId
    );
    const maxAccessories =
        typeof catalogProduct?.maxAccessories === "number" &&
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
        (catalogProduct?.accessories || []).map((item) => [item.id, item])
    );

    const uniqueIds = [...new Set(accessoryIds)];
    const exclusiveGroups = new Set();

    for (const id of uniqueIds) {
        if (
            !arProduct.accessories.includes(id) ||
            !Object.hasOwn(arAccessories, id)
        ) {
            throw validationError(`Unsupported accessory: ${id}`);
        }

        const accessory = arAccessories[id];
        if (accessory.exclusiveGroup) {
            if (exclusiveGroups.has(accessory.exclusiveGroup)) {
                throw validationError("Conflicting accessory selection.");
            }
            exclusiveGroups.add(accessory.exclusiveGroup);
        }
    }

    const accessories = [];
    const catalogAccessories = [];
    const orderedAccessoryIds = [];

    // Preserve a consistent part order matching product definition.
    for (const id of arProduct.accessories) {
        if (uniqueIds.includes(id)) {
            accessories.push(arAccessories[id]);
            catalogAccessories.push(catalogAccessoryById.get(id));
            orderedAccessoryIds.push(id);
        }
    }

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
        pricing,
    };
}
