import { readFileSync } from "node:fs";

const productsPath = new URL("../data/products.json", import.meta.url);
const accessoriesPath = new URL("../data/accessories.json", import.meta.url);

export function normalizePrice(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0
        ? value
        : null;
}

function normalizePricingFields(item) {
    return {
        ...item,
        price: normalizePrice(item.price),
        currency:
            typeof item.currency === "string" && item.currency.trim()
                ? item.currency.trim()
                : "USD",
        samplePricing: Boolean(item.samplePricing),
    };
}

export function loadCatalog() {
    const productsData = JSON.parse(readFileSync(productsPath, "utf-8")).map(
        normalizePricingFields
    );

    const accessoriesData = JSON.parse(
        readFileSync(accessoriesPath, "utf-8")
    ).map(normalizePricingFields);

    const catalogProducts = productsData.map((product) => ({
        ...product,
        accessories: (product.accessoryIds || [])
            .map((accId) => accessoriesData.find((acc) => acc.id === accId))
            .filter(Boolean),
    }));

    const arProducts = Object.fromEntries(
        productsData.map((product) => [
            product.id,
            {
                id: product.id,
                name: product.name,
                file: product.file,
                rotation: product.rotation || [0, 0, 0],
                scale: product.scale ?? 1,
                accessories: product.accessoryIds || [],
            },
        ])
    );

    const arAccessories = Object.fromEntries(
        accessoriesData.map((accessory) => [
            accessory.id,
            {
                file: accessory.file,
                exclusiveGroup: accessory.exclusiveGroup,
                position: accessory.position || [0, 0, 0],
                rotation: accessory.rotation || [0, 0, 0],
                scale: accessory.scale ?? 1,
            },
        ])
    );

    return {
        catalogProducts,
        arProducts,
        arAccessories,
    };
}

const initialCatalog = loadCatalog();

export const CATALOG_PRODUCTS = initialCatalog.catalogProducts;
export const AR_PRODUCTS = initialCatalog.arProducts;
export const AR_ACCESSORIES = initialCatalog.arAccessories;
