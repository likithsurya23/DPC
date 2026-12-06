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

// Configure backend origin
function getBackendOrigin() {
  const rawUrl = (
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    ""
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
    NEXT_PUBLIC_API_PREFIX: apiPrefix,
    NEXT_PUBLIC_ASSETS_ROUTE: assetsRoute,
    NEXT_PUBLIC_AR_LIVE_ROUTE: arLiveRoute,
  },

  // Allow configured Cloudflare development origins
  allowedDevOrigins,

  // Backend API, asset proxy, and standalone mobile AR route aliases
  async rewrites() {
    const routes = [];

    if (arLiveRoute !== "/ar/live") {
      routes.push({
        source: `${arLiveRoute}/:token`,
        destination: "/ar/live/:token",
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