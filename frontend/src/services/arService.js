import { apiRequest } from "./api";
import { getAssetURL } from "@/config/apiConfig";

export function normalizeARConfiguration(configuration) {
    if (!configuration?.modelURL) {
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

    return normalizeARConfiguration(session);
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

        return normalizeARConfiguration(configuration);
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