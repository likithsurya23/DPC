import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(
  fileURLToPath(import.meta.url)
);

// Configure allowed development origins
function getAllowedDevOrigins() {
  const origins = new Set();

  const envOrigins = process.env.ALLOWED_DEV_ORIGINS || "";

  envOrigins
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .forEach((entry) => {
      try {
        origins.add(
          new URL(
            entry.includes("://")
              ? entry
              : `https://${entry}`
          ).hostname
        );
      } catch {
        console.warn("Invalid development origin:", entry);
      }
    });

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL || ""
  ).trim();

  if (appUrl) {
    try {
      const { hostname } = new URL(appUrl);

      if (hostname) {
        origins.add(hostname);
      }
    } catch {
      console.warn("Invalid NEXT_PUBLIC_APP_URL");
    }
  }

  return [...origins];
}

function normalizeRoutePath(rawValue, fallback, { allowRoot = false } = {}) {
  const trimmed = (rawValue || "").trim().replace(/^['"]+|['"]+$/g, "");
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

const homeRoute = normalizeRoutePath(
  process.env.NEXT_PUBLIC_HOME_ROUTE,
  "/",
  { allowRoot: true }
);
const showroomRoute = normalizeRoutePath(
  process.env.NEXT_PUBLIC_SHOWROOM_ROUTE,
  "/showroom"
);
const arRoute = normalizeRoutePath(
  process.env.NEXT_PUBLIC_AR_ROUTE,
  "/ar"
);
const apiPrefix = normalizeRoutePath(
  process.env.NEXT_PUBLIC_API_PREFIX || process.env.API_PREFIX,
  "/api/v1"
);
const assetsRoute = normalizeRoutePath(
  process.env.NEXT_PUBLIC_ASSETS_ROUTE || process.env.ASSETS_ROUTE,
  "/assets"
);
const arLiveRoute = normalizeRoutePath(
  process.env.NEXT_PUBLIC_AR_LIVE_ROUTE || process.env.AR_LIVE_ROUTE,
  "/ar/live"
);

function parseOriginSafe(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    return new URL(rawUrl).origin;
  } catch {
    return "";
  }
}

// Configure backend origin
function getBackendOrigin() {
  const appOrigin = parseOriginSafe((process.env.NEXT_PUBLIC_APP_URL || "").trim());
  const apiBaseCandidate = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim();
  const apiBaseOrigin = parseOriginSafe(apiBaseCandidate);
  const safeApiBase =
    apiBaseCandidate &&
    !apiBaseCandidate.startsWith("/") &&
    (!appOrigin || apiBaseOrigin !== appOrigin)
      ? apiBaseCandidate
      : "";

  const rawUrl = (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    safeApiBase ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:5000" : "")
  )
    .trim()
    .replace(/\/+$/, "");

  if (!rawUrl) {
    return "";
  }

  const escapedPrefix = apiPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return rawUrl
    .replace(new RegExp(`${escapedPrefix}/?$`, "i"), "")
    .replace(/\/+$/, "");
}

const allowedDevOrigins = getAllowedDevOrigins();
const backendOrigin = getBackendOrigin();

// Development configuration logs
console.log("[Next.js] Allowed Dev Origins:", allowedDevOrigins);
console.log("[Next.js] Backend Origin:", backendOrigin || "(none - direct mode)");

const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

  env: {
    NEXT_PUBLIC_HOME_ROUTE: homeRoute,
    NEXT_PUBLIC_SHOWROOM_ROUTE: showroomRoute,
    NEXT_PUBLIC_AR_ROUTE: arRoute,
    NEXT_PUBLIC_API_PREFIX: apiPrefix,
    NEXT_PUBLIC_ASSETS_ROUTE: assetsRoute,
    NEXT_PUBLIC_AR_LIVE_ROUTE: arLiveRoute,
  },

  // Allow configured Cloudflare development origins
  allowedDevOrigins,

  // Backend API, asset proxy, and configurable page route aliases
  async rewrites() {
    const routes = [];

    if (homeRoute !== "/") {
      routes.push({
        source: homeRoute,
        destination: "/",
      });
    }

    if (showroomRoute !== "/showroom") {
      routes.push({
        source: showroomRoute,
        destination: "/showroom",
      });
    }

    if (arLiveRoute !== "/ar/live") {
      routes.push({
        source: `${arLiveRoute}/:token`,
        destination: "/ar/live/:token",
      });
    }

    if (arRoute !== "/ar") {
      routes.push({
        source: `${arRoute}/:configurationId`,
        destination: "/ar/:configurationId",
      });
    }

    if (backendOrigin) {
      routes.push(
        {
          source: `${apiPrefix}/:path*`,
          destination: `${backendOrigin}${apiPrefix}/:path*`,
        },
        {
          source: `${assetsRoute}/:path*`,
          destination: `${backendOrigin}${assetsRoute}/:path*`,
        }
      );
    }

    return routes;
  },

  // Prevent incorrect workspace root detection
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;