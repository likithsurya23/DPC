import { readFileSync } from "node:fs";

import { connectDatabase, disconnectDatabase } from "../config/db.js";
import Accessory from "../models/Accessory.js";
import Configuration from "../models/Configuration.js";
import Product from "../models/Product.js";
import ProductAccessory from "../models/ProductAccessory.js";

const productsPath = new URL("../data/products.json", import.meta.url);
const accessoriesPath = new URL("../data/accessories.json", import.meta.url);
const hotspotsPath = new URL("../data/hotspots.json", import.meta.url);

const ACCESSORY_HOTSPOTS = {
    "bp-tr12": [
        {
            id: "bp-tr12",
            title: "BP TR12",
            description:
                "Extended upper output exit tray for high-volume document separation.",
            anchor: [0.58, 0.5, 0.5],
            videoURL: null,
        },
    ],
    "bp-tr12-variant": [
        {
            id: "bp-tr12-variant",
            title: "BP TR12 Variant",
            description:
                "Compact upper exit tray optimized for smaller office footprints.",
            anchor: [0.58, 0.5, 0.5],
            videoURL: null,
        },
    ],
    "finisher-fn15": [
        {
            id: "finisher-fn15",
            title: "Finisher FN15",
            description:
                "Multi-tray floor-standing finisher with stapling and sorting support.",
            anchor: [0.55, 0.62, 1],
            videoURL: null,
        },
    ],
    "large-capacitor-lc10": [
        {
            id: "large-capacitor-lc10",
            title: "Large Capacitor LC10",
            description:
                "Side high-capacity paper feed cabinet for continuous print runs.",
            anchor: [0.5, 0.54, 1],
            videoURL: null,
        },
    ],
    "tray-de12": [
        {
            id: "tray-de12",
            title: "Tray DE12",
            description:
                "Dual-drawer pedestal paper cassette unit supporting extra media sizes.",
            anchor: [0.5, 0.5, 1],
            videoURL: null,
        },
    ],
};

function inferSeries(product) {
    if (typeof product.series === "string" && product.series.trim()) {
        return product.series.trim();
    }
    const match = String(product.name || "").match(/\b([A-Z]{2}\d+)\b/);
    return match ? match[1] : "TU11";
}

function inferAccessoryType(accessory) {
    if (typeof accessory.type === "string" && accessory.type.trim()) {
        return accessory.type.trim();
    }
    if (accessory.exclusiveGroup) {
        return "output-tray";
    }
    if (accessory.id.includes("finisher")) {
        return "finisher";
    }
    if (accessory.id.includes("capacitor")) {
        return "paper-feed";
    }
    if (accessory.id.includes("tray")) {
        return "paper-tray";
    }
    return "accessory";
}

export async function seedDatabase() {
    const productsData = JSON.parse(readFileSync(productsPath, "utf-8"));
    const accessoriesData = JSON.parse(readFileSync(accessoriesPath, "utf-8"));
    const hotspotsData = JSON.parse(readFileSync(hotspotsPath, "utf-8"));

    await connectDatabase();

    await Promise.all([
        Product.createCollection(),
        Accessory.createCollection(),
        ProductAccessory.createCollection(),
        Configuration.createCollection(),
    ]);

    await Promise.all([
        Product.syncIndexes(),
        Accessory.syncIndexes(),
        ProductAccessory.syncIndexes(),
        Configuration.syncIndexes(),
    ]);

    const productOps = productsData.map((product) => ({
        updateOne: {
            filter: { productId: product.id },
            update: {
                $set: {
                    productId: product.id,
                    name: product.name,
                    series: inferSeries(product),
                    description: product.description || "",
                    price:
                        typeof product.price === "number"
                            ? product.price
                            : null,
                    currency: product.currency || "USD",
                    modelURL:
                        product.modelPath || `/assets/models/${product.file}`,
                    specifications: {
                        category: product.category || "Multifunction Printer",
                        file: product.file,
                        rotation: product.rotation || [0, 0, 0],
                        scale: product.scale ?? 1,
                        supportsHotspots: Boolean(product.supportsHotspots),
                        samplePricing: Boolean(product.samplePricing),
                        maxAccessories: product.maxAccessories ?? 5,
                    },
                    dimensions: product.dimensions || {
                        width: 0,
                        height: 0,
                        depth: 0,
                        unit: "m",
                    },
                    hotspots: product.supportsHotspots ? hotspotsData : [],
                    modelVersion: product.modelVersion || "1.0.0",
                    isActive: true,
                },
            },
            upsert: true,
        },
    }));

    const accessoryOps = accessoriesData.map((accessory) => ({
        updateOne: {
            filter: { accessoryId: accessory.id },
            update: {
                $set: {
                    accessoryId: accessory.id,
                    name: accessory.name,
                    type: inferAccessoryType(accessory),
                    description: accessory.description || "",
                    price:
                        typeof accessory.price === "number"
                            ? accessory.price
                            : null,
                    modelURL:
                        accessory.modelPath ||
                        `/assets/models/${accessory.file}`,
                    specifications: {
                        file: accessory.file,
                        currency: accessory.currency || "USD",
                        samplePricing: Boolean(accessory.samplePricing),
                    },
                    hotspots: ACCESSORY_HOTSPOTS[accessory.id] || [],
                    modelVersion: accessory.modelVersion || "1.0.0",
                    isActive: true,
                },
            },
            upsert: true,
        },
    }));

    const accessoryById = new Map(
        accessoriesData.map((item) => [item.id, item])
    );

    const productAccessoryOps = [];
    for (const product of productsData) {
        for (const accessoryId of product.accessoryIds || []) {
            const accessory = accessoryById.get(accessoryId);
            if (!accessory) {
                continue;
            }

            productAccessoryOps.push({
                updateOne: {
                    filter: {
                        productId: product.id,
                        accessoryId,
                    },
                    update: {
                        $set: {
                            productId: product.id,
                            accessoryId,
                            attachment: {
                                position: accessory.position || [0, 0, 0],
                                rotation: accessory.rotation || [0, 0, 0],
                                scale: accessory.scale ?? 1,
                            },
                            exclusiveGroup: accessory.exclusiveGroup || null,
                            requires: Array.isArray(accessory.requires)
                                ? accessory.requires
                                : [],
                            excludes: Array.isArray(accessory.excludes)
                                ? accessory.excludes
                                : [],
                            isActive: true,
                        },
                    },
                    upsert: true,
                },
            });
        }
    }

    const [productResult, accessoryResult, ruleResult] = await Promise.all([
        productOps.length
            ? Product.bulkWrite(productOps, { ordered: false })
            : null,
        accessoryOps.length
            ? Accessory.bulkWrite(accessoryOps, { ordered: false })
            : null,
        productAccessoryOps.length
            ? ProductAccessory.bulkWrite(productAccessoryOps, {
                  ordered: false,
              })
            : null,
    ]);

    return {
        products: {
            matched: productResult?.matchedCount || 0,
            upserted: productResult?.upsertedCount || 0,
            modified: productResult?.modifiedCount || 0,
        },
        accessories: {
            matched: accessoryResult?.matchedCount || 0,
            upserted: accessoryResult?.upsertedCount || 0,
            modified: accessoryResult?.modifiedCount || 0,
        },
        product_accessories: {
            matched: ruleResult?.matchedCount || 0,
            upserted: ruleResult?.upsertedCount || 0,
            modified: ruleResult?.modifiedCount || 0,
        },
    };
}

const isMainModule =
    process.argv[1] &&
    import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"));

if (isMainModule) {
    seedDatabase()
        .then((summary) => {
            console.info("[Seed] Database seeded successfully:", summary);
        })
        .catch((error) => {
            console.error("[Seed] Database seed failed:", error?.message);
            process.exitCode = 1;
        })
        .finally(async () => {
            await disconnectDatabase();
        });
}
