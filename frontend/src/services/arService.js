import { apiRequest } from "./api";
import { getAssetURL } from "@/config/apiConfig";
import { assembleAndExportPrinterGLB } from "./glbExportService";

const CLIENT_AR_PREFIX = "client~";

export function isClientARConfigurationId(configurationId) {
    if (typeof configurationId !== "string") {
        return false;
    }
    const decoded = decodeURIComponent(configurationId);
    return decoded.startsWith(CLIENT_AR_PREFIX);
}

export function buildClientARConfigurationId(productId, accessoryIds = []) {
    const safeProductId = encodeURIComponent(productId || "");
    const sortedIds = [...new Set(accessoryIds.filter(Boolean))].sort();

    if (sortedIds.length === 0) {
        return `${CLIENT_AR_PREFIX}${safeProductId}`;
    }

    return `${CLIENT_AR_PREFIX}${safeProductId}~${sortedIds.map(encodeURIComponent).join(".")}`;
}

export function parseClientARConfigurationId(configurationId) {
    if (!isClientARConfigurationId(configurationId)) {
        return null;
    }

    const decoded = decodeURIComponent(configurationId);
    const raw = decoded.slice(CLIENT_AR_PREFIX.length);
    const sepIndex = raw.indexOf("~");

    if (sepIndex === -1) {
        return {
            productId: raw,
            accessoryIds: [],
        };
    }

    const productId = raw.slice(0, sepIndex);
    const accPart = raw.slice(sepIndex + 1);
    const accessoryIds = accPart
        ? accPart.split(/[.,]/).filter(Boolean)
        : [];

    return { productId, accessoryIds };
}

export async function prepareClientAR({
    product,
    accessories = [],
    accessoryIds = [],
    signal,
} = {}) {
    if (!product?.id || !product?.modelURL) {
        throw new Error("Missing product configuration for client-side AR export.");
    }

    const exported = await assembleAndExportPrinterGLB({
        product,
        accessories,
        signal,
    });

    const sortedIds = [...new Set(accessoryIds.filter(Boolean))].sort();

    return {
        configurationId: buildClientARConfigurationId(product.id, sortedIds),
        productId: product.id,
        productName: product.name,
        accessoryIds: sortedIds,
        modelURL: exported.blobURL,
        iosURL: null,
        isClientExport: true,
        byteLength: exported.byteLength,
        durationMs: exported.durationMs,
        bounds: exported.bounds,
    };
}

export function normalizeARConfiguration(configuration) {
    if (!configuration?.modelURL) {
        return configuration;
    }

    if (configuration.modelURL.startsWith("blob:")) {
        return configuration;
    }

    return {
        ...configuration,
        modelURL: getAssetURL(configuration.modelURL),
        iosURL: configuration.iosURL ? getAssetURL(configuration.iosURL) : null,
    };
}

export async function prepareAR(productId, accessoryIds = [], { signal } = {}) {
    try {
        const response = await apiRequest("/ar/prepare", {
            method: "POST",
            signal,

            headers: {
                "Content-Type": "application/json",
            },

            body: JSON.stringify({
                productId,
                accessoryIds,
            }),
        });

        if (!response?.data?.configurationId) {
            throw new Error("Backend returned an invalid AR configuration.");
        }

        return response.data;
    } catch (error) {
        if (error?.name !== "AbortError") {
            console.error("[AR] Failed to prepare AR configuration:", {
                productId,
                accessoryIds,
                status: error?.status ?? null,
                message: error?.message ?? String(error),
            });
        }
        throw error;
    }
}

export async function getARConfiguration(
    configurationId,
    { signal } = {}
) {
    if (!configurationId) {
        throw new Error("Missing AR configuration ID.");
    }

    try {
        const response = await apiRequest(
            `/ar/${encodeURIComponent(configurationId)}`,
            { signal }
        );

        const configuration = response?.data;

        if (!configuration?.modelURL) {
            throw new Error("AR configuration is missing a 3D model URL.");
        }

        return normalizeARConfiguration(configuration);
    } catch (error) {
        if (error?.name !== "AbortError") {
            console.error("[AR] Failed to retrieve AR configuration:", {
                configurationId,
                status: error?.status ?? null,
                message: error?.message ?? String(error),
            });
        }
        throw error;
    }
}