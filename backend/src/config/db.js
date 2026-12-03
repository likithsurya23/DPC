import mongoose from "mongoose";

import { envConfig } from "./env.js";

let listenersRegistered = false;

function redactMongoCredentials(message) {
    return String(message || "").replace(
        /(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi,
        "$1***:***@"
    );
}

function registerConnectionListeners() {
    if (listenersRegistered) {
        return;
    }

    listenersRegistered = true;

    mongoose.connection.on("connected", () => {
        console.info(
            `[DB] Connected to MongoDB database "${envConfig.mongoDbName}".`
        );
    });

    mongoose.connection.on("error", (error) => {
        console.error(
            "[DB] MongoDB connection error:",
            redactMongoCredentials(error?.message)
        );
    });

    mongoose.connection.on("disconnected", () => {
        console.warn("[DB] MongoDB disconnected.");
    });
}

export async function connectDatabase({
    uri = envConfig.mongoUri,
    dbName = envConfig.mongoDbName || "dpc",
} = {}) {
    if (!uri) {
        throw new Error(
            "Missing MONGODB_URI environment variable. Set it in backend/.env before starting the server."
        );
    }

    registerConnectionListeners();

    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    try {
        await mongoose.connect(uri, {
            dbName,
            serverSelectionTimeoutMS: 10000,
        });

        return mongoose.connection;
    } catch (error) {
        const safeError = new Error(
            `MongoDB connection failed: ${redactMongoCredentials(error?.message)}`
        );
        safeError.cause = error;
        throw safeError;
    }
}

export async function disconnectDatabase() {
    if (mongoose.connection.readyState === 0) {
        return;
    }

    await mongoose.disconnect();
}
