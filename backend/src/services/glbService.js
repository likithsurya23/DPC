import path from "node:path";
import { fileURLToPath } from "node:url";
import { access, mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";

import { Document, NodeIO } from "@gltf-transform/core";

import {
    center,
    dedup,
    mergeDocuments,
    prune,
    unpartition,
} from "@gltf-transform/functions";

import {
    KHRONOS_EXTENSIONS,
} from "@gltf-transform/extensions";

import { Euler, Quaternion } from "three";
import { envConfig } from "../config/env.js";
import { findConfigurationRecordById } from "../repositories/configurationRepository.js";
import { validateAndResolveConfiguration } from "../validators/configurationValidator.js";
import {
    convertGLTFDocumentToUSDZ,
    writeUSDZFile,
} from "./usdzService.js";

const inFlightGenerations = new Map();
const inFlightRecoveries = new Map();
const failedRecoveries = new Map();
const NEGATIVE_RECOVERY_TTL_MS = 60 * 1000;

function buildGeneratedAssetURL(kind, filename) {
    return `${envConfig.assetsRoute}/models/generated/${kind}/${filename}`;
}

const modelDirectory = fileURLToPath(
    new URL("../../assets/models/", import.meta.url)
);

const generatedDirectory = path.join(
    modelDirectory,
    "generated",
    "glb"
);

const generatedUsdzDirectory = path.join(
    modelDirectory,
    "generated",
    "usdz"
);

async function ensureUsdzExists(configurationId, glbPath, document = null) {
    const usdzPath = path.join(
        generatedUsdzDirectory,
        `${configurationId}.usdz`
    );

    try {
        await access(usdzPath);
        return buildGeneratedAssetURL("usdz", `${configurationId}.usdz`);
    } catch {
        // Generate Quick Look-compatible USDZ from the configured GLB.
    }

    await mkdir(generatedUsdzDirectory, { recursive: true });

    let sourceDoc = document;
    if (!sourceDoc) {
        const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
        sourceDoc = await io.read(glbPath);
    }

    const usdzBytes = convertGLTFDocumentToUSDZ(sourceDoc);
    await writeUSDZFile(usdzPath, usdzBytes);

    return buildGeneratedAssetURL("usdz", `${configurationId}.usdz`);
}

function applyTransform(node, part) {
    const rotation = new Quaternion().setFromEuler(
        new Euler(...(part.rotation || [0, 0, 0]))
    );

    node.setTranslation(part.position || [0, 0, 0]);
    node.setRotation(rotation.toArray());

    const scale = part.scale ?? 1;

    node.setScale([scale, scale, scale]);
}

export async function generateGLB(product, accessories, accessoryIds = []) {
    const io = new NodeIO().registerExtensions(
        KHRONOS_EXTENSIONS
    );

    const parts = [
        {
            file: product.file,
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: 1,
        },
        ...accessories,
    ];

    const sourceFiles = await Promise.all(
        parts.map((part) =>
            readFile(path.join(modelDirectory, part.file))
        )
    );

    // Create a deterministic configuration ID.
    const hash = createHash("sha256");

    hash.update(JSON.stringify({
        version: 1,
        product,
        parts,
    }));

    sourceFiles.forEach((file) => hash.update(file));

    const configurationId = hash.digest("hex");

    await mkdir(generatedDirectory, {
        recursive: true,
    });

    await mkdir(generatedUsdzDirectory, {
        recursive: true,
    });

    const outputPath = path.join(
        generatedDirectory,
        `${configurationId}.glb`
    );

    const metadataPath = path.join(
        generatedDirectory,
        `${configurationId}.json`
    );

    const result = {
        configurationId,
        productId: product.id,
        productName: product.name,
        accessoryIds,
        createdAt: new Date().toISOString(),

        modelURL: buildGeneratedAssetURL("glb", `${configurationId}.glb`),
        iosURL: buildGeneratedAssetURL("usdz", `${configurationId}.usdz`),
    };

    // Deduplicate concurrent generation requests for identical configurations
    if (inFlightGenerations.has(configurationId)) {
        return inFlightGenerations.get(configurationId);
    }

    const generationPromise = (async () => {
        // Reuse a previously generated configuration.
        try {
            const existingContent = await readFile(metadataPath, "utf-8");
            await access(outputPath);

            const iosURL = await ensureUsdzExists(configurationId, outputPath);
            const existingMetadata = JSON.parse(existingContent);
            const merged = {
                ...existingMetadata,
                configurationId: existingMetadata.configurationId || configurationId,
                productId: existingMetadata.productId || product.id,
                productName: existingMetadata.productName || product.name,
                accessoryIds: Array.isArray(existingMetadata.accessoryIds)
                    ? existingMetadata.accessoryIds
                    : [...accessoryIds],
                modelURL: buildGeneratedAssetURL("glb", `${configurationId}.glb`),
                iosURL: iosURL || existingMetadata.iosURL,
            };

            if (
                !existingMetadata.iosURL ||
                !existingMetadata.productId ||
                !Array.isArray(existingMetadata.accessoryIds)
            ) {
                await writeFile(metadataPath, JSON.stringify(merged));
            }

            return merged;
        } catch {
            // Generate the GLB if it does not exist or metadata is incomplete.
        }

        const document = new Document();

        const targetScene = document.createScene(
            "Configured Printer"
        );

        document.getRoot().setDefaultScene(targetScene);

        const assembly = document.createNode("Printer Assembly");

        targetScene.addChild(assembly);

        applyTransform(assembly, {
            rotation: product.rotation,
            scale: product.scale,
        });

        for (let index = 0; index < parts.length; index++) {
            const source = await io.readBinary(
                sourceFiles[index]
            );

            const sourceScene =
                source.getRoot().getDefaultScene() ||
                source.getRoot().listScenes()[0];

            if (!sourceScene) {
                throw new Error("Source model has no scene.");
            }

            const map = mergeDocuments(document, source);

            const importedScene = map.get(sourceScene);

            const partNode = document.createNode(
                `Part ${index + 1}`
            );

            applyTransform(partNode, parts[index]);

            for (const child of importedScene.listChildren()) {
                partNode.addChild(child);
            }

            assembly.addChild(partNode);

            // Keep only the configured printer scene.
            for (const scene of document.getRoot().listScenes()) {
                if (scene !== targetScene) {
                    scene.dispose();
                }
            }
        }

        await document.transform(
            unpartition(),
            dedup(),
            prune(),

            // Center horizontally and ground the assembly.
            center({ pivot: "below" })
        );

        const usdzBytes = convertGLTFDocumentToUSDZ(document);
        const binary = await io.writeBinary(document);

        const temporaryPath =
            `${outputPath}.${randomUUID()}.tmp`;
        const usdzPath = path.join(
            generatedUsdzDirectory,
            `${configurationId}.usdz`
        );

        try {
            await writeFile(temporaryPath, binary);

            await rename(temporaryPath, outputPath);

            await writeUSDZFile(usdzPath, usdzBytes);

            await writeFile(
                metadataPath,
                JSON.stringify(result)
            );
        } finally {
            await rm(temporaryPath, { force: true });
        }

        return result;
    })();

    inFlightGenerations.set(configurationId, generationPromise);
    try {
        return await generationPromise;
    } finally {
        if (inFlightGenerations.get(configurationId) === generationPromise) {
            inFlightGenerations.delete(configurationId);
        }
    }
}

/**
 * Regenerates a missing generated GLB/USDZ file on-demand from MongoDB
 * when an ephemeral backend filesystem (e.g. Render) restarts.
 */
export async function recoverGeneratedAssetIfMissing(kind, filename) {
    if (kind !== "glb" && kind !== "usdz") return null;

    const match = /^([a-f0-9]{64})\.(glb|usdz)$/i.exec(String(filename || ""));
    if (!match || match[2].toLowerCase() !== kind) {
        return null;
    }

    const configurationId = match[1].toLowerCase();
    const targetPath = path.join(
        kind === "glb" ? generatedDirectory : generatedUsdzDirectory,
        `${configurationId}.${kind}`
    );

    try {
        await access(targetPath);
        return targetPath;
    } catch {
        // File missing on disk — attempt recovery from persisted Configuration
    }

    const lockKey = `${kind}:${configurationId}`;
    const failedUntil = failedRecoveries.get(lockKey);
    if (failedUntil && Date.now() < failedUntil) {
        return null;
    }
    if (failedUntil) {
        failedRecoveries.delete(lockKey);
    }

    if (inFlightRecoveries.has(lockKey)) {
        return inFlightRecoveries.get(lockKey);
    }

    const recoveryPromise = (async () => {
        try {
            const record = await findConfigurationRecordById(configurationId);
            if (!record?.productId) {
                failedRecoveries.set(lockKey, Date.now() + NEGATIVE_RECOVERY_TTL_MS);
                return null;
            }

            const { product, accessories, orderedAccessoryIds } =
                await validateAndResolveConfiguration({
                    productId: record.productId,
                    accessoryIds: record.accessoryIds || [],
                });

            const generated = await generateGLB(product, accessories, orderedAccessoryIds);
            if (generated?.configurationId && generated.configurationId !== configurationId) {
                console.warn("[GLB] Recovery generated mismatched configurationId:", {
                    requested: configurationId,
                    generated: generated.configurationId,
                });
            }
            await access(targetPath);
            failedRecoveries.delete(lockKey);
            return targetPath;
        } catch (err) {
            failedRecoveries.set(lockKey, Date.now() + NEGATIVE_RECOVERY_TTL_MS);
            console.warn("[GLB] Generated asset recovery failed:", {
                configurationId,
                kind,
                message: err?.message || String(err),
            });
            return null;
        }
    })();

    inFlightRecoveries.set(lockKey, recoveryPromise);
    try {
        return await recoveryPromise;
    } finally {
        if (inFlightRecoveries.get(lockKey) === recoveryPromise) {
            inFlightRecoveries.delete(lockKey);
        }
    }
}

export async function getGeneratedConfiguration(id) {
    if (!/^[a-f0-9]{64}$/.test(id)) {
        console.warn("[GLB] Rejected malformed configuration ID:", { id });
        return null;
    }

    const metadataPath = path.join(generatedDirectory, `${id}.json`);
    const glbPath = path.join(generatedDirectory, `${id}.glb`);

    try {
        const content = await readFile(metadataPath, "utf-8");
        await access(glbPath);

        const metadata = JSON.parse(content);
        const iosURL = await ensureUsdzExists(id, glbPath);

        const hasStoredProductId = Boolean(metadata.productId);
        const hasStoredAccessoryIds = Array.isArray(metadata.accessoryIds);
        let fallbackRecord = null;
        let lookupSucceeded = false;

        if (!hasStoredProductId || !hasStoredAccessoryIds) {
            try {
                fallbackRecord = await findConfigurationRecordById(id);
                lookupSucceeded = Boolean(fallbackRecord);
            } catch {
                fallbackRecord = null;
                lookupSucceeded = false;
            }
        }

        const resolvedProductId = hasStoredProductId
            ? metadata.productId
            : lookupSucceeded
              ? fallbackRecord.productId || ""
              : undefined;

        const resolvedAccessoryIds = hasStoredAccessoryIds
            ? [...metadata.accessoryIds]
            : lookupSucceeded && Array.isArray(fallbackRecord?.accessoryIds)
              ? [...fallbackRecord.accessoryIds]
              : undefined;

        const normalized = {
            ...metadata,
            configurationId: metadata.configurationId || id,
            modelURL: buildGeneratedAssetURL("glb", `${id}.glb`),
            iosURL: iosURL || metadata.iosURL,
        };
        if (resolvedProductId !== undefined) {
            normalized.productId = resolvedProductId;
        }
        if (resolvedAccessoryIds !== undefined) {
            normalized.accessoryIds = resolvedAccessoryIds;
        }

        if (
            !metadata.iosURL ||
            (lookupSucceeded && (!hasStoredProductId || !hasStoredAccessoryIds))
        ) {
            await writeFile(metadataPath, JSON.stringify(normalized));
        }

        return normalized;
    } catch (error) {
        if (error.code === "ENOENT") {
            console.warn("[GLB] Persisted AR asset missing on disk:", {
                id,
                missingPath: error.path,
            });
            return null;
        }

        throw error;
    }
}