function trimEnv(value) {
    if (typeof value !== "string") {
        return "";
    }

    return value.trim().replace(/^['"]+|['"]+$/g, "");
}

export function isLoopbackUrl(url) {
    if (!url) {
        return false;
    }

    try {
        const fallbackOrigin =
            typeof window !== "undefined"
                ? window.location.origin
                : "http://localhost";
        const { hostname } = new URL(url, fallbackOrigin);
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

    // In the browser, prefer Next.js same-origin rewrites (/api/v1 and /assets)
    // whenever the configured URL is a loopback address so localhost,
    // Cloudflare Tunnel, Vercel, and Render proxies all work without CORS issues.
    if (typeof window !== "undefined" && isLoopbackUrl(configuredUrl)) {
        return "";
    }

    return configuredUrl;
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
            return cleanRoot.endsWith("/api/v1")
                ? cleanRoot
                : `${cleanRoot}/api/v1`;
        }
    }

    const browserOrigin = resolveBrowserOrigin();
    return browserOrigin ? `${browserOrigin}/api/v1` : "/api/v1";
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
            return resolved
                .replace(/\/api\/v1\/?$/i, "")
                .replace(/\/+$/, "");
        }
    }

    const explicitBase = trimEnv(process.env.NEXT_PUBLIC_API_BASE_URL);
    if (explicitBase) {
        const resolved = resolveProxyOrRemoteUrl(explicitBase);
        if (resolved) {
            return resolved
                .replace(/\/api\/v1\/?$/i, "")
                .replace(/\/+$/, "");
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
        home: "/",
        showroom: "/showroom",
        ar: "/ar",
    },

    api: {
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
