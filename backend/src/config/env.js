import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
    path: fileURLToPath(new URL("../../.env", import.meta.url)),
    quiet: true,
});

const rawOrigins = [
    process.env.FRONTEND_URL || "",
    process.env.ALLOWED_ORIGINS || "",
]
    .filter(Boolean)
    .join(",");

export const envConfig = {
    port: Number(process.env.PORT || 5000),
    host: process.env.HOST || "0.0.0.0",
    allowedOrigins: [
        ...new Set(
            rawOrigins
                .split(",")
                .map((origin) => origin.trim().replace(/\/+$/, ""))
                .filter(Boolean)
        ),
    ],
    allowLocalOrigins: process.env.ALLOW_LOCAL_ORIGINS !== "false",
    apiPrefix: process.env.API_PREFIX || "/api/v1",
    assetsRoute: process.env.ASSETS_ROUTE || "/assets",
    mongoUri: process.env.MONGODB_URI || "",
    mongoDbName: process.env.MONGODB_DB_NAME || "dpc",
    assemblyVersion: process.env.ASSEMBLY_VERSION || "1.0.0",
};

