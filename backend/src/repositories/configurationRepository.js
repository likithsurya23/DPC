import mongoose from "mongoose";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

import { envConfig } from "../config/env.js";

const { MongoClient } = mongoose.mongo;

const SAFE_CONFIGURATION_ID = /^[a-zA-Z0-9_-]{8,128}$/;
const SAFE_AR_TOKEN = /^[a-zA-Z0-9_-]{16,128}$/;
const COLLECTION_NAME = "configurations";
const AR_SESSIONS_COLLECTION = "ar_sessions";
const LOCAL_SESSIONS_FILE = fileURLToPath(
    new URL("../../data/ar-sessions.json", import.meta.url)
);
const LEGACY_LOCAL_SESSIONS_FILE = fileURLToPath(
    new URL("../../assets/models/generated/ar-sessions.json", import.meta.url)
);

let sharedClient = null;
let sharedClientPromise = null;
const ensuredIndexDatabases = new Set();
let localSessionQueue = Promise.resolve();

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

function hasMongoUri() {
    return Boolean(process.env.MONGODB_URI || envConfig.mongoUri);
}

function parseLocalSessionsPayload(raw) {
    if (!raw.trim()) {
        return {};
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid AR session store format.");
    }
    return parsed;
}

async function migrateLegacyLocalSessions() {
    let raw;
    try {
        raw = await readFile(LEGACY_LOCAL_SESSIONS_FILE, "utf-8");
    } catch (error) {
        if (error?.code === "ENOENT") {
            return {};
        }
        throw error;
    }

    const migrated = parseLocalSessionsPayload(raw);
    await writeLocalSessions(migrated);
    await rm(LEGACY_LOCAL_SESSIONS_FILE, { force: true });
    return migrated;
}

async function readLocalSessions() {
    try {
        const raw = await readFile(LOCAL_SESSIONS_FILE, "utf-8");
        return parseLocalSessionsPayload(raw);
    } catch (error) {
        if (error?.code === "ENOENT") {
            return migrateLegacyLocalSessions();
        }
        throw error;
    }
}

function enqueueLocalSessionTask(task) {
    const run = localSessionQueue.then(task, task);
    localSessionQueue = run.catch(() => { });
    return run;
}

async function writeLocalSessions(sessions) {
    await mkdir(path.dirname(LOCAL_SESSIONS_FILE), { recursive: true });
    const tempPath = `${LOCAL_SESSIONS_FILE}.${randomUUID()}.tmp`;
    try {
        await writeFile(tempPath, JSON.stringify(sessions));
        await rename(tempPath, LOCAL_SESSIONS_FILE);
    } finally {
        await rm(tempPath, { force: true });
    }
}

export function isValidARToken(token) {
    return typeof token === "string" && SAFE_AR_TOKEN.test(token);
}

export async function getARSessionsCollection({
    dbName: dbNameOverride,
    ensureIndex = true,
} = {}) {
    const { uri, dbName } = resolveMongoConfig(dbNameOverride);
    const client = await getSharedClient(uri);
    const collection = client.db(dbName).collection(AR_SESSIONS_COLLECTION);

    if (ensureIndex && !ensuredIndexDatabases.has(`${dbName}:ar_sessions`)) {
        await collection.createIndex(
            { token: 1 },
            { unique: true, name: "uniq_ar_session_token" }
        );
        ensuredIndexDatabases.add(`${dbName}:ar_sessions`);
    }

    return collection;
}

export async function saveARSessionRecord(record, options = {}) {
    if (!isValidARToken(record?.token)) {
        throw new Error("Invalid AR session token.");
    }

    const sessionToInsert = { ...record };

    if (!hasMongoUri()) {
        return enqueueLocalSessionTask(async () => {
            const sessions = await readLocalSessions();
            sessions[sessionToInsert.token] = sessionToInsert;
            await writeLocalSessions(sessions);
            return sessionToInsert;
        });
    }

    try {
        const collection = await getARSessionsCollection(options);
        await collection.insertOne({ ...sessionToInsert });
        return sessionToInsert;
    } catch (error) {
        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.code = error?.code;
        throw safeError;
    }
}

export async function findARSessionByToken(token, options = {}) {
    if (!isValidARToken(token)) {
        return null;
    }

    if (!hasMongoUri()) {
        const sessions = await enqueueLocalSessionTask(() => readLocalSessions());
        return sessions[token] || null;
    }

    try {
        const collection = await getARSessionsCollection(options);
        const record = await collection.findOne(
            { token },
            { projection: { _id: 0 } }
        );
        return record || null;
    } catch (error) {
        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.code = error?.code;
        throw safeError;
    }
}
