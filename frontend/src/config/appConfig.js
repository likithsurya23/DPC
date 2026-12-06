function trimEnv(value) {
    if (typeof value !== "string") {
        return "";
    }

    return value.trim().replace(/^['"]+|['"]+$/g, "");
}

function normalizeRoutePath(value, fallback, { allowRoot = false } = {}) {
    const trimmed = trimEnv(value);
    if (!trimmed) {
        return fallback;
    }

    const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    const normalized = withLeadingSlash.replace(/\/+$/, "");
    if (!normalized) {
        return allowRoot ? "/" : fallback;
    }

    return normalized;
}

const DEFAULT_API_PREFIX = normalizeRoutePath(
    process.env.NEXT_PUBLIC_API_PREFIX || process.env.API_PREFIX,
    "/api/v1"
);

const DEFAULT_ASSETS_ROUTE = normalizeRoutePath(
    process.env.NEXT_PUBLIC_ASSETS_ROUTE || process.env.ASSETS_ROUTE,
    "/assets"
);

export function isLoopbackUrl(url) {
    if (!url || typeof url !== "string") {
        return false;
    }

    if (url.startsWith("/")) {
        return false;
    }

    try {
        const { hostname } = new URL(url);
        return (
            hostname === "localhost" ||
            hostname === "127.0.0.1" ||
            hostname === "::1" ||
            hostname === "[::1]"
        );
    } catch {
        return false;
    }
}

function resolveBrowserOrigin() {
    if (typeof window === "undefined") {
        return "";
    }

    return window.location.origin;
}

function resolveProxyOrRemoteUrl(configuredUrl) {
    if (!configuredUrl) {
        return "";
    }

    // In the browser, prefer Next.js same-origin rewrites whenever the
    // configured URL is a loopback address so proxies and tunnels work
    // seamlessly across environments without CORS issues.
    if (typeof window !== "undefined" && isLoopbackUrl(configuredUrl)) {
        return "";
    }

    return configuredUrl;
}

function stripApiPrefixSuffix(url) {
    const escapedPrefix = DEFAULT_API_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return url
        .replace(new RegExp(`${escapedPrefix}/?$`, "i"), "")
        .replace(/\/+$/, "");
}

export function resolveApiBaseUrl() {
    const explicitBase = trimEnv(process.env.NEXT_PUBLIC_API_BASE_URL);
    if (explicitBase) {
        const resolved = resolveProxyOrRemoteUrl(explicitBase);
        if (resolved) {
            return resolved.replace(/\/+$/, "");
        }
    }

    const apiRoot = trimEnv(process.env.NEXT_PUBLIC_API_URL);
    if (apiRoot) {
        const resolved = resolveProxyOrRemoteUrl(apiRoot);
        if (resolved) {
            const cleanRoot = resolved.replace(/\/+$/, "");
            return cleanRoot.endsWith(DEFAULT_API_PREFIX)
                ? cleanRoot
                : `${cleanRoot}${DEFAULT_API_PREFIX}`;
        }
    }

    const browserOrigin = resolveBrowserOrigin();
    return browserOrigin
        ? `${browserOrigin}${DEFAULT_API_PREFIX}`
        : DEFAULT_API_PREFIX;
}

export function resolveAssetBaseUrl() {
    const explicitAsset = trimEnv(process.env.NEXT_PUBLIC_ASSET_BASE_URL);
    if (explicitAsset) {
        const resolved = resolveProxyOrRemoteUrl(explicitAsset);
        if (resolved) {
            return resolved.replace(/\/+$/, "");
        }
    }

    const apiRoot = trimEnv(process.env.NEXT_PUBLIC_API_URL);
    if (apiRoot) {
        const resolved = resolveProxyOrRemoteUrl(apiRoot);
        if (resolved) {
            return stripApiPrefixSuffix(resolved);
        }
    }

    const explicitBase = trimEnv(process.env.NEXT_PUBLIC_API_BASE_URL);
    if (explicitBase) {
        const resolved = resolveProxyOrRemoteUrl(explicitBase);
        if (resolved) {
            return stripApiPrefixSuffix(resolved);
        }
    }

    return resolveBrowserOrigin();
}

export function resolveAppUrl() {
    const configuredAppUrl = trimEnv(process.env.NEXT_PUBLIC_APP_URL);
    if (configuredAppUrl) {
        return configuredAppUrl.replace(/\/+$/, "");
    }

    return resolveBrowserOrigin();
}

export const APP_CONFIG = {
    name: "Digital Product Catalogue",

    brand: "SHARP",

    brandDisplay: {
        prefix: trimEnv(process.env.NEXT_PUBLIC_BRAND_PREFIX) || "asia",
        highlight: trimEnv(process.env.NEXT_PUBLIC_BRAND_HIGHLIGHT) || "business",
        suffix: trimEnv(process.env.NEXT_PUBLIC_BRAND_SUFFIX) || "solutions",
    },

    defaultProductId:
        trimEnv(process.env.NEXT_PUBLIC_DEFAULT_PRODUCT_ID) || "base-tu11",

    description:
        "An interactive 3D product exploration experience.",

    routes: {
        home: normalizeRoutePath(process.env.NEXT_PUBLIC_HOME_ROUTE, "/", {
            allowRoot: true,
        }),
        showroom: normalizeRoutePath(
            process.env.NEXT_PUBLIC_SHOWROOM_ROUTE,
            "/showroom"
        ),
        ar: normalizeRoutePath(process.env.NEXT_PUBLIC_AR_ROUTE, "/ar"),
        arLive: normalizeRoutePath(
            process.env.NEXT_PUBLIC_AR_LIVE_ROUTE || process.env.AR_LIVE_ROUTE,
            "/ar/live"
        ),
    },

    api: {
        prefix: DEFAULT_API_PREFIX,
        assetsRoute: DEFAULT_ASSETS_ROUTE,
        baseUrl: resolveApiBaseUrl(),
        assetUrl: resolveAssetBaseUrl(),
        appUrl: resolveAppUrl(),
        timeout: Number(process.env.NEXT_PUBLIC_API_TIMEOUT || 15000),
    },

    ar: {
        clientSideExport:
            trimEnv(process.env.NEXT_PUBLIC_CLIENT_AR_EXPORT).toLowerCase() ===
            "true",
    },
};
