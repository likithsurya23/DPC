import Configuration from "../models/Configuration.js";

const SAFE_CONFIGURATION_ID = /^[a-zA-Z0-9_-]{8,128}$/;

export function redactMongoCredentials(message) {
    return String(message || "").replace(
        /(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi,
        "$1***:***@"
    );
}

export function isValidSavedConfigurationId(id) {
    return typeof id === "string" && SAFE_CONFIGURATION_ID.test(id);
}

function serializeConfigurationDoc(doc) {
    if (!doc) {
        return null;
    }

    const accessoryAssetVersions =
        doc.accessoryAssetVersions instanceof Map
            ? Object.fromEntries(doc.accessoryAssetVersions.entries())
            : { ...(doc.accessoryAssetVersions || {}) };

    return {
        configurationId: doc.configurationId,
        productId: doc.productId,
        accessoryIds: Array.isArray(doc.accessoryIds) ? doc.accessoryIds : [],
        productAssetVersion: doc.productAssetVersion,
        accessoryAssetVersions,
        assemblyVersion: doc.assemblyVersion,
        createdAt:
            doc.createdAt instanceof Date
                ? doc.createdAt.toISOString()
                : doc.createdAt,
    };
}

export async function saveConfigurationRecord(record) {
    if (!isValidSavedConfigurationId(record?.configurationId)) {
        throw new Error("Invalid configuration ID.");
    }

    const insertDocument = {
        configurationId: record.configurationId,
        productId: record.productId,
        accessoryIds: Array.isArray(record.accessoryIds)
            ? [...record.accessoryIds]
            : [],
        productAssetVersion: record.productAssetVersion,
        accessoryAssetVersions: record.accessoryAssetVersions || {},
        assemblyVersion: record.assemblyVersion,
        createdAt: record.createdAt ? new Date(record.createdAt) : new Date(),
    };

    try {
        const doc = await Configuration.findOneAndUpdate(
            { configurationId: insertDocument.configurationId },
            { $setOnInsert: insertDocument },
            {
                upsert: true,
                returnDocument: "after",
                lean: true,
            }
        );

        return serializeConfigurationDoc(doc);
    } catch (error) {
        if (error?.code === 11000) {
            const existing = await Configuration.findOne(
                { configurationId: insertDocument.configurationId },
                { _id: 0 }
            ).lean();
            if (existing) {
                return serializeConfigurationDoc(existing);
            }
        }

        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.code = error?.code;
        throw safeError;
    }
}

export async function findConfigurationRecordById(configurationId) {
    if (!isValidSavedConfigurationId(configurationId)) {
        return null;
    }

    try {
        const record = await Configuration.findOne(
            { configurationId },
            { _id: 0 }
        ).lean();
        return serializeConfigurationDoc(record);
    } catch (error) {
        const safeError = new Error(redactMongoCredentials(error?.message));
        safeError.code = error?.code;
        throw safeError;
    }
}
