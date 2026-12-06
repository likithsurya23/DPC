import { apiRequest } from "./api";
import { getAssetURL } from "@/config/apiConfig";
import { assembleAndExportPrinterGLB } from "./glbExportService";

const CLIENT_AR_PREFIX = "client~";
const DEVICE_STORAGE_KEY = "dpc:ar-device-id";
let fallbackDeviceId = "";

function createDeviceId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `ar_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

// Session-scoped browser device identifier so reloads, exits, and relaunches
// within the tab count as one device toward the shared session limit.
export function getStandaloneARClientId() {
    if (typeof window !== "undefined") {
        try {
            const storage = window.sessionStorage;
            const existing = storage?.getItem(DEVICE_STORAGE_KEY);
            if (existing) {
                fallbackDeviceId = existing;
                return existing;
            }
        } catch {
            // Checked below during persistence verification
        }

        if (!fallbackDeviceId) {
            fallbackDeviceId = createDeviceId();
        }

        let persisted = false;
        try {
            const storage = window.sessionStorage;
            if (storage) {
                storage.setItem(DEVICE_STORAGE_KEY, fallbackDeviceId);
                persisted = storage.getItem(DEVICE_STORAGE_KEY) === fallbackDeviceId;
            }
        } catch {
            persisted = false;
        }

        if (!persisted) {
            const err = new Error(
                "Browser session storage must be enabled so reloading does not consume extra AR device slots."
            );
            err.status = 400;
            err.code = "DEVICE_STORAGE_REQUIRED";
            throw err;
        }

        return fallbackDeviceId;
    }

    if (!fallbackDeviceId) {
        fallbackDeviceId = createDeviceId();
    }
    return fallbackDeviceId;
}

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

        if (!response?.data?.configurationId || !response?.data?.modelURL) {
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

function computeSyncedExpiresAt(expiresAt, serverTime) {
    if (!expiresAt) return expiresAt;
    const receivedAtMs = Date.now();
    const expiresAtMs = new Date(expiresAt).getTime();
    const serverNowMs = serverTime
        ? new Date(serverTime).getTime()
        : receivedAtMs;

    if (!Number.isFinite(expiresAtMs) || !Number.isFinite(serverNowMs)) {
        return expiresAt;
    }

    const syncedRemainingMs = Math.max(0, expiresAtMs - serverNowMs);
    return new Date(receivedAtMs + syncedRemainingMs).toISOString();
}

export async function createARSession(
    configurationId,
    { productId, accessoryIds = [], signal } = {}
) {
    const response = await apiRequest("/ar/session", {
        method: "POST",
        signal,
        cache: "no-store",
        headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-cache",
        },
        body: JSON.stringify({
            configurationId,
            productId,
            accessoryIds,
        }),
    });

    const session = response?.data;
    if (!session?.token || !session?.expiresAt || !session?.modelURL) {
        throw new Error("Backend returned an invalid AR QR session.");
    }

    return {
        ...normalizeARConfiguration(session),
        syncedExpiresAt: computeSyncedExpiresAt(
            session.expiresAt,
            session.serverTime
        ),
    };
}

export async function getARConfiguration(
    configurationId,
    { signal } = {}
) {
    if (!configurationId) {
        const error = new Error("Invalid AR link");
        error.status = 404;
        error.code = "INVALID_AR_LINK";
        throw error;
    }

    try {
        const response = await apiRequest(
            `/ar/${encodeURIComponent(configurationId)}`,
            {
                signal,
                cache: "no-store",
                expectedStatuses: [404, 410],
                headers: {
                    "Cache-Control": "no-cache",
                },
            }
        );

        const configuration = response?.data;

        if (!configuration?.modelURL) {
            throw new Error("AR configuration is missing a 3D model URL.");
        }

        return {
            ...normalizeARConfiguration(configuration),
            syncedExpiresAt: computeSyncedExpiresAt(
                configuration.expiresAt,
                configuration.serverTime
            ),
        };
    } catch (error) {
        const isExpectedARState =
            error?.name === "AbortError" ||
            error?.status === 404 ||
            error?.status === 410 ||
            error?.code === "INVALID_AR_LINK" ||
            error?.code === "QR_EXPIRED";

        if (!isExpectedARState) {
            console.error(
                `[AR] Failed to retrieve AR configuration (${error?.status ?? "network"}): ${error?.message ?? String(error)}`,
                {
                    configurationId,
                    status: error?.status ?? null,
                }
            );
        }
        throw error;
    }
}

export async function claimStandaloneARSession(token, { signal } = {}) {
    if (!token) {
        const error = new Error("Invalid AR link");
        error.status = 404;
        error.code = "INVALID_AR_LINK";
        throw error;
    }

    const clientId = getStandaloneARClientId();
    const response = await apiRequest(
        `/ar/${encodeURIComponent(token)}/claim`,
        {
            method: "POST",
            signal,
            cache: "no-store",
            expectedStatuses: [400, 403, 404, 410],
            headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-cache",
            },
            body: JSON.stringify({ clientId }),
        }
    );

    const configuration = response?.data;
    if (!configuration?.modelURL) {
        throw new Error("AR configuration is missing a 3D model URL.");
    }

    return {
        ...normalizeARConfiguration(configuration),
        syncedExpiresAt: computeSyncedExpiresAt(
            configuration.expiresAt,
            configuration.serverTime
        ),
    };
}