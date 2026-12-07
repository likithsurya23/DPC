import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { envConfig } from "./config/env.js";
import { recoverGeneratedAssetIfMissing } from "./services/glbService.js";
import arRoutes from "./routes/arRoutes.js";
import configurationRoutes from "./routes/configurationRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import proposalRoutes from "./routes/proposalRoutes.js";

const app = express();

app.set("trust proxy", envConfig.trustProxy);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isOriginAllowed(origin) {
    if (!origin) return true;

    const normalized = origin.replace(/\/+$/, "");
    if (envConfig.allowedOrigins.includes(normalized)) {
        return true;
    }

    if (envConfig.allowLocalOrigins) {
        try {
            const { hostname } = new URL(normalized);
            if (
                hostname === "localhost" ||
                hostname === "127.0.0.1" ||
                hostname === "::1"
            ) {
                return true;
            }
        } catch {
            return false;
        }
    }

    return envConfig.allowedOrigins.length === 0;
}

app.use(
    cors({
        origin: (origin, callback) => {
            if (isOriginAllowed(origin)) {
                callback(null, true);
            } else {
                callback(new Error(`Origin not allowed by CORS: ${origin}`));
            }
        },
    })
);

app.use(express.json());

// Recover missing generated AR assets on-demand across ephemeral backend restarts
app.get(`${envConfig.assetsRoute}/models/generated/:kind/:filename`, async (req, res, next) => {
    try {
        await recoverGeneratedAssetIfMissing(req.params.kind, req.params.filename);
    } catch {
        // Fall through to static handler (404 if still absent)
    }
    next();
});

// Serve GLB/USDZ models and other assets with explicit AR MIME types and CDN/browser cache headers
app.use(
    envConfig.assetsRoute,
    express.static(path.join(__dirname, "../assets"), {
        etag: true,
        lastModified: true,
        acceptRanges: true,
        setHeaders(res, filePath) {
            const normalizedPath = filePath.replace(/\\/g, "/");
            if (normalizedPath.endsWith(".usdz")) {
                res.setHeader("Content-Type", "model/vnd.usdz+zip");
            } else if (normalizedPath.endsWith(".glb")) {
                res.setHeader("Content-Type", "model/gltf-binary");
            }

            if (normalizedPath.includes("/models/generated/")) {
                res.setHeader(
                    "Cache-Control",
                    "public, max-age=31536000, immutable"
                );
            } else {
                res.setHeader(
                    "Cache-Control",
                    "public, max-age=86400, stale-while-revalidate=604800"
                );
            }
            res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
        },
    })
);

// Health check
app.get(`${envConfig.apiPrefix}/health`, (req, res) => {
    res.json({
        success: true,
        message: "DPC Backend is running",
    });
});

// Product, configuration & AR routes
app.use(`${envConfig.apiPrefix}/products`, productRoutes);
app.use(`${envConfig.apiPrefix}/configurations`, configurationRoutes);
app.use(`${envConfig.apiPrefix}/proposals`, proposalRoutes);
app.use(`${envConfig.apiPrefix}/ar`, arRoutes);

export default app;
