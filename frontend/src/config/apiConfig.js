import {
    APP_CONFIG,
    isLoopbackUrl,
    resolveApiBaseUrl,
    resolveAppUrl,
    resolveAssetBaseUrl,
} from "./appConfig";
import {
    buildARPageURL,
    buildMobileARSessionURL,
    buildConfigurationPageURL,
} from "@/utils/arUrl";

export const API_CONFIG = {
    get baseURL() {
        return resolveApiBaseUrl();
    },
    get assetURL() {
        return resolveAssetBaseUrl();
    },
    get appURL() {
        return resolveAppUrl();
    },
    timeout: APP_CONFIG.api.timeout,
};

function getRuntimeOrigin() {
    if (typeof window !== "undefined") {
        return window.location.origin;
    }
    return "";
}

export function getAssetURL(path) {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) {
        return path;
    }
    const base = API_CONFIG.assetURL || getRuntimeOrigin();
    return base ? new URL(path, base).toString() : path;
}

export function getARPageURL(configurationId, preferredAppUrl = "") {
    return buildARPageURL(configurationId, preferredAppUrl);
}

export function getMobileARSessionURL(token, preferredAppUrl = "") {
    return buildMobileARSessionURL(token, preferredAppUrl);
}

export function getConfigurationPageURL(configurationId, preferredAppUrl = "") {
    return buildConfigurationPageURL(configurationId, preferredAppUrl);
}

export function isLoopbackURL(url) {
    return isLoopbackUrl(url);
}
