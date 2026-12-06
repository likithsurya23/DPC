import { APP_CONFIG, isLoopbackUrl, resolveAppUrl } from "../config/appConfig.js";

/**
 * Normalizes an application base URL string by trimming whitespace,
 * stripping surrounding quotes and trailing slashes, and validating HTTP(S).
 */
export function normalizeAppBaseURL(rawUrl) {
    if (typeof rawUrl !== "string") {
        return "";
    }

    const cleaned = rawUrl
        .trim()
        .replace(/^['"]+|['"]+$/g, "")
        .replace(/\/+$/, "");

    if (!cleaned) {
        return "";
    }

    try {
        const parsed = new URL(cleaned);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            return "";
        }
        return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
    } catch {
        return "";
    }
}

/**
 * Resolves the active application origin for share/QR links.
 * Prioritizes configured NEXT_PUBLIC_APP_URL and falls back to window.location.origin
 * on the client only when the environment variable is unavailable.
 */
export function resolveARAppBaseURL(preferredAppUrl = "") {
    const serverOrOverride = normalizeAppBaseURL(preferredAppUrl);
    if (serverOrOverride) {
        return serverOrOverride;
    }

    const envConfigured = normalizeAppBaseURL(resolveAppUrl());
    if (envConfigured) {
        return envConfigured;
    }

    if (typeof window !== "undefined" && window.location?.origin) {
        return normalizeAppBaseURL(window.location.origin);
    }

    return "";
}

/**
 * Builds the canonical AR viewer URL preserving the configuration ID.
 */
export function buildARPageURL(configurationId, preferredAppUrl = "") {
    if (!configurationId) {
        return "";
    }

    const arPath = `${APP_CONFIG.routes.ar}/${encodeURIComponent(configurationId)}`;
    const base = resolveARAppBaseURL(preferredAppUrl);

    return base ? `${base}${arPath}` : arPath;
}

/**
 * Builds the dedicated standalone mobile AR URL encoded in QR codes.
 * Enforces HTTPS for all non-loopback origins.
 */
export function buildMobileARSessionURL(token, preferredAppUrl = "") {
    if (!token) {
        return "";
    }

    const livePath = `${APP_CONFIG.routes.arLive}/${encodeURIComponent(token)}`;
    const base = resolveARAppBaseURL(preferredAppUrl);
    if (!base) {
        return livePath;
    }

    try {
        const parsed = new URL(`${base}${livePath}`);
        if (parsed.protocol === "http:" && !isLoopbackUrl(parsed.toString())) {
            parsed.protocol = "https:";
        }
        return parsed.toString();
    } catch {
        return `${base}${livePath}`;
    }
}

/**
 * Builds a reloadable Showroom link pointing to a saved configuration ID.
 */
export function buildConfigurationPageURL(configurationId, preferredAppUrl = "") {
    if (!configurationId) {
        return "";
    }

    const configPath = `${APP_CONFIG.routes.showroom}?configuration=${encodeURIComponent(configurationId)}`;
    const base = resolveARAppBaseURL(preferredAppUrl);

    return base ? `${base}${configPath}` : configPath;
}

export { isLoopbackUrl };
