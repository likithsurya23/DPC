import { envConfig } from "../config/env.js";
import Accessory from "../models/Accessory.js";
import Product from "../models/Product.js";
import ProductAccessory from "../models/ProductAccessory.js";

function normalizePrice(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0
        ? value
        : null;
}

function extractModelURLPathname(modelURL = "") {
    if (typeof modelURL !== "string") return "";
    const trimmed = modelURL.trim();
    if (!trimmed) return "";

    if (/^https?:\/\//i.test(trimmed)) {
        try {
            return new URL(trimmed).pathname;
        } catch {
            return trimmed;
        }
    }
    return trimmed;
}

function deriveFileFromModelURL(modelURL = "", fallbackFile = "") {
    if (typeof fallbackFile === "string" && fallbackFile.trim()) {
        return fallbackFile.trim();
    }

    const pathname = extractModelURLPathname(modelURL);
    if (!pathname) return "";

    const configuredPrefix = `${envConfig.assetsRoute}/models/`;
    if (pathname.startsWith(configuredPrefix)) {
        return decodeURIComponent(pathname.slice(configuredPrefix.length));
    }

    const legacyPrefix = "/assets/models/";
    if (pathname.startsWith(legacyPrefix)) {
        return decodeURIComponent(pathname.slice(legacyPrefix.length));
    }

    return pathname.replace(/^\/+/, "");
}

function normalizeCatalogModelURL(modelURL = "") {
    if (typeof modelURL !== "string") return "";
    const trimmed = modelURL.trim();
    if (!trimmed) return "";

    if (
        envConfig.assetsRoute !== "/assets" &&
        trimmed.startsWith("/assets/models/")
    ) {
        return `${envConfig.assetsRoute}/models/${trimmed.slice("/assets/models/".length)}`;
    }

    return trimmed;
}

export function mapAccessoryToCatalogDto(accessoryDoc, ruleDoc = null) {
    const specs = accessoryDoc.specifications || {};
    const attachment = ruleDoc?.attachment || {};
    const currency =
        typeof specs.currency === "string" && specs.currency.trim()
            ? specs.currency.trim()
            : "USD";

    const resolvedModelURL = normalizeCatalogModelURL(accessoryDoc.modelURL);

    return {
        id: accessoryDoc.accessoryId,
        name: accessoryDoc.name,
        type: accessoryDoc.type || "accessory",
        description: accessoryDoc.description || "",
        file: deriveFileFromModelURL(resolvedModelURL, specs.file),
        modelPath: resolvedModelURL,
        modelURL: resolvedModelURL,
        exclusiveGroup: ruleDoc?.exclusiveGroup ?? null,
        requires: Array.isArray(ruleDoc?.requires) ? ruleDoc.requires : [],
        excludes: Array.isArray(ruleDoc?.excludes) ? ruleDoc.excludes : [],
        price: normalizePrice(accessoryDoc.price),
        currency,
        samplePricing: Boolean(specs.samplePricing),
        position: Array.isArray(attachment.position)
            ? attachment.position
            : [0, 0, 0],
        rotation: Array.isArray(attachment.rotation)
            ? attachment.rotation
            : [0, 0, 0],
        scale:
            typeof attachment.scale === "number" &&
            Number.isFinite(attachment.scale)
                ? attachment.scale
                : 1,
        hotspots: Array.isArray(accessoryDoc.hotspots)
            ? accessoryDoc.hotspots
            : [],
        specifications: specs,
        modelVersion: accessoryDoc.modelVersion || "1.0.0",
    };
}

export function mapProductToCatalogDto(
    productDoc,
    accessoriesById = new Map(),
    ruleDocs = []
) {
    const specs = productDoc.specifications || {};
    const activeRules = ruleDocs.filter((rule) =>
        accessoriesById.has(rule.accessoryId)
    );
    const accessories = activeRules.map((rule) =>
        mapAccessoryToCatalogDto(accessoriesById.get(rule.accessoryId), rule)
    );

    const resolvedModelURL = normalizeCatalogModelURL(productDoc.modelURL);

    return {
        id: productDoc.productId,
        name: productDoc.name,
        series: productDoc.series || "",
        category: specs.category || productDoc.series || "Multifunction Printer",
        description: productDoc.description || "",
        file: deriveFileFromModelURL(resolvedModelURL, specs.file),
        modelPath: resolvedModelURL,
        modelURL: resolvedModelURL,
        rotation: Array.isArray(specs.rotation) ? specs.rotation : [0, 0, 0],
        scale:
            typeof specs.scale === "number" && Number.isFinite(specs.scale)
                ? specs.scale
                : 1,
        supportsHotspots: Boolean(specs.supportsHotspots),
        price: normalizePrice(productDoc.price),
        currency:
            typeof productDoc.currency === "string" &&
            productDoc.currency.trim()
                ? productDoc.currency.trim()
                : "USD",
        samplePricing: Boolean(specs.samplePricing),
        maxAccessories:
            typeof specs.maxAccessories === "number" &&
            specs.maxAccessories > 0
                ? specs.maxAccessories
                : 5,
        dimensions: productDoc.dimensions || {
            width: 0,
            height: 0,
            depth: 0,
            unit: "m",
        },
        hotspots: Array.isArray(productDoc.hotspots)
            ? productDoc.hotspots
            : [],
        specifications: specs,
        modelVersion: productDoc.modelVersion || "1.0.0",
        accessoryIds: accessories.map((item) => item.id),
        accessories,
    };
}

export async function getAllActiveCatalogProducts() {
    const [products, accessories, rules] = await Promise.all([
        Product.find({ isActive: true }).sort({ productId: 1 }).lean(),
        Accessory.find({ isActive: true }).sort({ accessoryId: 1 }).lean(),
        ProductAccessory.find({ isActive: true }).sort({ _id: 1 }).lean(),
    ]);

    const accessoriesById = new Map(
        accessories.map((item) => [item.accessoryId, item])
    );

    const rulesByProductId = new Map();
    for (const rule of rules) {
        if (!rulesByProductId.has(rule.productId)) {
            rulesByProductId.set(rule.productId, []);
        }
        rulesByProductId.get(rule.productId).push(rule);
    }

    return products.map((product) =>
        mapProductToCatalogDto(
            product,
            accessoriesById,
            rulesByProductId.get(product.productId) || []
        )
    );
}

export async function getCatalogProductById(
    productId,
    { includeInactive = false } = {}
) {
    const productFilter = includeInactive
        ? { productId }
        : { productId, isActive: true };
    const product = await Product.findOne(productFilter).lean();
    if (!product) {
        return null;
    }

    const ruleFilter = includeInactive
        ? { productId }
        : { productId, isActive: true };
    const rules = await ProductAccessory.find(ruleFilter)
        .sort({ _id: 1 })
        .lean();

    const accessoryIds = rules.map((rule) => rule.accessoryId);
    const accessoryFilter = includeInactive
        ? { accessoryId: { $in: accessoryIds } }
        : { accessoryId: { $in: accessoryIds }, isActive: true };
    const accessories = accessoryIds.length
        ? await Accessory.find(accessoryFilter).lean()
        : [];

    const accessoriesById = new Map(
        accessories.map((item) => [item.accessoryId, item])
    );

    return mapProductToCatalogDto(product, accessoriesById, rules);
}

export async function loadCatalogFromDatabase() {
    const catalogProducts = await getAllActiveCatalogProducts();

    const arProducts = Object.fromEntries(
        catalogProducts.map((product) => [
            product.id,
            {
                id: product.id,
                name: product.name,
                file: product.file,
                rotation: product.rotation || [0, 0, 0],
                scale: product.scale ?? 1,
                accessories: product.accessoryIds || [],
                modelVersion: product.modelVersion || "1.0.0",
            },
        ])
    );

    const arAccessories = {};
    for (const product of catalogProducts) {
        for (const accessory of product.accessories || []) {
            if (!Object.hasOwn(arAccessories, accessory.id)) {
                arAccessories[accessory.id] = {
                    file: accessory.file,
                    exclusiveGroup: accessory.exclusiveGroup,
                    requires: accessory.requires || [],
                    excludes: accessory.excludes || [],
                    position: accessory.position || [0, 0, 0],
                    rotation: accessory.rotation || [0, 0, 0],
                    scale: accessory.scale ?? 1,
                    modelVersion: accessory.modelVersion || "1.0.0",
                };
            }
        }
    }

    return {
        catalogProducts,
        arProducts,
        arAccessories,
    };
}
