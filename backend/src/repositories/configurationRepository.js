import mongoose from "mongoose";

import { envConfig } from "../config/env.js";

const { MongoClient } = mongoose.mongo;

const SAFE_CONFIGURATION_ID = /^[a-zA-Z0-9_-]{8,128}$/;
const COLLECTION_NAME = "configurations";

let sharedClient = null;
let sharedClientPromise = null;
const ensuredIndexDatabases = new Set();

export function redactMongoCredentials(message) {
    return String(message || "").replace(
        /(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi,
        "$1***:***@"
    );
}

export function isValidSavedConfigurationId(id) {
    return typeof id === "string" && SAFE_CONFIGURATION_ID.test(id);
}

function resolveMongoConfig(dbNameOverride) {
    const uri = process.env.MONGODB_URI || envConfig.mongoUri;
    if (!uri) {
        throw new Error("Missing MONGODB_URI environment variable.");
    }

    const dbName =
        (typeof dbNameOverride === "string" && dbNameOverride.trim()) ||
        process.env.MONGODB_DB_NAME ||
        envConfig.mongoDbName ||
        "dpc";

    return { uri, dbName };
}

async function getSharedClient(uri) {
    if (sharedClient) {
        return sharedClient;
    }

    if (!sharedClientPromise) {
        const client = new MongoClient(uri, {
            serverSelectionTimeoutMS: 10000,
        });

        sharedClientPromise = client
            .connect()
            .then((connected) => {
                sharedClient = connected;
                return connected;
            })
            .catch((error) => {
                sharedClientPromise = null;
                sharedClient = null;
                throw error;
            });
    }

    return sharedClientPromise;
}

export async function getConfigurationsCollection({
    dbName: dbNameOverride,
    ensureIndex = true,
} = {}) {
    const { uri, dbName } = resolveMongoConfig(dbNameOverride);
    const client = await getSharedClient(uri);
    const collection = client.db(dbName).collection(COLLECTION_NAME);

    if (ensureIndex && !ensuredIndexDatabases.has(dbName)) {
        await collection.createIndex(
            { configurationId: 1 },
            { unique: true, name: "uniq_configuration_id" }
        );
        ensuredIndexDatabases.add(dbName);
    }

    return collection;
}

export async function closeConfigurationRepositoryClient() {
    ensuredIndexDatabases.clear();
    const client = sharedClient;
    sharedClient = null;
    sharedClientPromise = null;

    if (client) {
        await client.close();
    }
}

export async function saveConfigurationRecord(record, options = {}) {
    if (!isValidSavedConfigurationId(record?.configurationId)) {
        throw new Error("Invalid configuration ID.");
    }

    const documentToInsert = { ...record };

    try {
        const collection = await getConfigurationsCollection(options);
        await collection.insertOne({ ...documentToInsert });
        return documentToInsert;
    } catch (error) {
        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.code = error?.code;
        if (error?.code === 11000) {
            safeError.statusCode = 409;
            safeError.status = 409;
        }
        throw safeError;
    }
}

export async function findConfigurationRecordById(
    configurationId,
    options = {}
) {
    if (!isValidSavedConfigurationId(configurationId)) {
        return null;
    }

    try {
        const collection = await getConfigurationsCollection(options);
        const record = await collection.findOne(
            { configurationId },
            { projection: { _id: 0 } }
        );
        return record || null;
    } catch (error) {
        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.code = error?.code;
        throw safeError;
    }
}
