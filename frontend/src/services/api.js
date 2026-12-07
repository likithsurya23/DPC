import { API_CONFIG } from "@/config/apiConfig";

export function buildApiURL(endpoint) {
    const baseURL = (API_CONFIG.baseURL || "").replace(
        /\/+$/,
        ""
    );

    const path = String(endpoint || "").replace(/^\/+/, "");

    return baseURL ? `${baseURL}/${path}` : `/${path}`;
}

let lastWarmupAt = 0;
let inFlightWarmup = null;

/**
 * Triggers a lightweight, non-blocking /health ping (throttled once per 60s)
 * so cold-sleeping Render backends start booting before interactive AR/config requests.
 */
export function warmBackend() {
    if (typeof window === "undefined") return;
    const now = Date.now();
    if (inFlightWarmup || now - lastWarmupAt < 60_000) {
        return;
    }
    lastWarmupAt = now;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 25_000);
    inFlightWarmup = fetch(buildApiURL("/health"), {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
    })
        .catch(() => {})
        .finally(() => {
            window.clearTimeout(timer);
            inFlightWarmup = null;
        });
}

export async function apiRequest(
    endpoint,
    options = {}
) {
    const {
        signal,
        headers,
        expectedStatuses = [],
        timeoutMs: customTimeoutMs,
        ...requestOptions
    } = options;

    const url = buildApiURL(endpoint);

    const controller = new AbortController();
    const timeoutMs =
        typeof customTimeoutMs === "number" && customTimeoutMs > 0
            ? customTimeoutMs
            : API_CONFIG.timeout || 15000;
    const timeoutId = setTimeout(() => {
        controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    const onExternalAbort = () => {
        controller.abort(signal?.reason);
    };

    if (signal) {
        if (signal.aborted) {
            clearTimeout(timeoutId);
            controller.abort(signal.reason);
        } else {
            signal.addEventListener("abort", onExternalAbort, { once: true });
        }
    }

    try {
        const response = await fetch(url, {
            ...requestOptions,
            signal: controller.signal,

            headers: {
                Accept: "application/json",
                ...headers,
            },
        });

        if (!response.ok) {
            let serverMessage = "";
            let serverCode = null;
            try {
                const payload = await response.json();
                if (typeof payload?.message === "string") {
                    serverMessage = payload.message;
                }
                if (typeof payload?.code === "string") {
                    serverCode = payload.code;
                }
            } catch {
                // Non-JSON error response
            }

            const error = new Error(
                serverMessage || `API request failed (${response.status})`
            );
            error.status = response.status;
            error.code = serverCode;
            error.url = url;
            throw error;
        }

        return response.json();
    } catch (error) {
        const isExpected =
            error?.name === "AbortError" ||
            expectedStatuses.includes(error?.status);
        if (!isExpected) {
            const statusLabel = error?.status ?? "NETWORK";
            const message = error?.message ?? String(error);
            console.error(
                `[API] Request failed [${statusLabel}] ${url}: ${message}`,
                {
                    url,
                    status: error?.status ?? null,
                }
            );
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
        if (signal) {
            signal.removeEventListener("abort", onExternalAbort);
        }
    }
}