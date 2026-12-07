import { apiRequest } from "./api";
import { getAssetURL } from "@/config/apiConfig";
import { assembleAndExportPrinterGLB } from "./glbExportService";

const CLIENT_AR_PREFIX = "client~";
const DEVICE_STORAGE_KEY = "dpc:ar-device-id";
const AR_PREPARE_TIMEOUT_MS = 45000;
const inFlightPrepares = new Map();
const inFlightSessions = new Map();
let fallbackDeviceId = "";

function isTransientARError(error, callerSignal) {
    if (callerSignal?.aborted) return false;
    const status = error?.status;
    if (status === 400 || status === 401 || status === 403 || status === 404 || status === 410) {
        return false;
    }
    if (status === 408 || status === 429 || status === 502 || status === 503 || status === 504) {
        return true;
    }
    // Network error or request timeout abort
    return error?.name === "AbortError" || status === undefined || status === null;
}

function sleepWithSignal(ms, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(signal.reason || new DOMException("Aborted", "AbortError"));
            return;
        }
        const timer = setTimeout(() => {
            if (signal) signal.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            reject(signal.reason || new DOMException("Aborted", "AbortError"));
        };
        if (signal) {
            signal.addEventListener("abort", onAbort, { once: true });
        }
    });
}

async function withARRetry(fn, { maxRetries = 2, baseDelayMs = 900, signal } = {}) {
    let attempt = 0;
    while (true) {
        try {
            return await fn();
        } catch (error) {
            if (attempt >= maxRetries || !isTransientARError(error, signal)) {
                throw error;
            }
            const delay = baseDelayMs * 2 ** attempt + Math.round(Math.random() * 250);
            attempt += 1;
            await sleepWithSignal(delay, signal);
        }
    }
}

async function verifyModelAssetReady(modelURL, { signal } = {}) {
    if (!modelURL || modelURL.startsWith("blob:")) return;

    for (let attempt = 0; attempt < 2; attempt++) {
        if (signal?.aborted) return;
        const attemptController = new AbortController();
        const timeoutId = setTimeout(() => {
            attemptController.abort(new Error("Asset HEAD check timed out"));
        }, 8000);
        const onCallerAbort = () => attemptController.abort(signal?.reason);
        if (signal) {
            signal.addEventListener("abort", onCallerAbort, { once: true });
        }

        try {
            const res = await fetch(modelURL, {
                method: "HEAD",
                signal: attemptController.signal,
                cache: "no-store",
            });
            if (res.ok) return;
        } catch {
            // Retry briefly if Render disk flush or edge cache is warming
        } finally {
            clearTimeout(timeoutId);
            if (signal) {
                signal.removeEventListener("abort", onCallerAbort);
            }
        }
        if (attempt === 0) {
            await sleepWithSignal(350, signal).catch(() => {});
        }
    }
}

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
    const key = JSON.stringify([productId, [...accessoryIds].sort()]);
    if (!signal && inFlightPrepares.has(key)) {
        return inFlightPrepares.get(key);
    }

    const requestPromise = (async () => {
        try {
            const initial = await withARRetry(
                () =>
                    apiRequest("/ar/prepare/async", {
                        method: "POST",
                        signal,
                        timeoutMs: AR_PREPARE_TIMEOUT_MS,
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                            productId,
                            accessoryIds,
                        }),
                    }),
                { maxRetries: 2, baseDelayMs: 900, signal }
            );

            if (initial?.status === "ready" && initial?.data?.configurationId && initial?.data?.modelURL) {
                return initial.data;
            }

            if (initial?.jobId) {
                const deadline = Date.now() + AR_PREPARE_TIMEOUT_MS;
                while (Date.now() < deadline) {
                    await sleepWithSignal(850, signal);
                    const statusRes = await withARRetry(
                        () =>
                            apiRequest(`/ar/prepare/${encodeURIComponent(initial.jobId)}`, {
                                method: "GET",
                                signal,
                                timeoutMs: 15000,
                                cache: "no-store",
                            }),
                        { maxRetries: 1, baseDelayMs: 600, signal }
                    );

                    if (
                        statusRes?.status === "ready" &&
                        statusRes?.data?.configurationId &&
                        statusRes?.data?.modelURL
                    ) {
                        return statusRes.data;
                    }
                }
                throw new Error("AR preparation timed out. Please try again.");
            }

            throw new Error("Backend returned an invalid AR configuration.");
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
    })();

    if (!signal) {
        inFlightPrepares.set(key, requestPromise);
    }
    try {
        return await requestPromise;
    } finally {
        if (!signal && inFlightPrepares.get(key) === requestPromise) {
            inFlightPrepares.delete(key);
        }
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
    const key = JSON.stringify([configurationId || "", productId || "", [...accessoryIds].sort()]);
    if (!signal && inFlightSessions.has(key)) {
        return inFlightSessions.get(key);
    }

    const sessionPromise = withARRetry(
        async () => {
            const response = await apiRequest("/ar/session", {
                method: "POST",
                signal,
                timeoutMs: AR_PREPARE_TIMEOUT_MS,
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

            const syncedExpiresAt = computeSyncedExpiresAt(
                session.expiresAt,
                session.serverTime
            );
            const normalized = normalizeARConfiguration(session);
            await verifyModelAssetReady(normalized.modelURL, { signal });

            return {
                ...normalized,
                syncedExpiresAt,
            };
        },
        { maxRetries: 2, baseDelayMs: 900, signal }
    );

    if (!signal) {
        inFlightSessions.set(key, sessionPromise);
    }
    try {
        return await sessionPromise;
    } finally {
        if (!signal && inFlightSessions.get(key) === sessionPromise) {
            inFlightSessions.delete(key);
        }
    }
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