import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

import { prepareAssembly } from "@/utils/modelUtils";
import {
    disposeObject3DResources,
    optimizeSceneForMobileAR,
} from "@/utils/arOptimize";

const MAX_PART_SCENE_CACHE = 8;
const MAX_EXPORT_CACHE = 4;

const exportCache = new Map();
const inFlightExports = new Map();
const partSceneCache = new Map();
const inFlightPartLoads = new Map();
const activeBlobRefCounts = new Map();
const pendingRevokeBlobs = new Set();
const inUsePartUrlCounts = new Map();
const pendingDisposePartScenes = new Set();
const sharedPartLoader = new GLTFLoader();
let cacheGeneration = 0;

function isExportBlobURL(url) {
    return typeof url === "string" && url.startsWith("blob:");
}

function isUrlInExportCache(blobURL) {
    for (const entry of exportCache.values()) {
        if (entry?.blobURL === blobURL) return true;
    }
    return false;
}

export function retainExportedBlobURL(blobURL) {
    if (!isExportBlobURL(blobURL)) return;
    if (isUrlInExportCache(blobURL)) {
        pendingRevokeBlobs.delete(blobURL);
    }
    activeBlobRefCounts.set(blobURL, (activeBlobRefCounts.get(blobURL) || 0) + 1);
}

export function releaseExportedBlobURL(blobURL) {
    if (!isExportBlobURL(blobURL)) return;
    const nextCount = (activeBlobRefCounts.get(blobURL) || 0) - 1;
    if (nextCount > 0) {
        activeBlobRefCounts.set(blobURL, nextCount);
        return;
    }
    activeBlobRefCounts.delete(blobURL);
    if (pendingRevokeBlobs.has(blobURL)) {
        pendingRevokeBlobs.delete(blobURL);
        URL.revokeObjectURL(blobURL);
    }
}

function revokeOrDeferBlobURL(blobURL) {
    if (!isExportBlobURL(blobURL)) return;
    if ((activeBlobRefCounts.get(blobURL) || 0) > 0) {
        pendingRevokeBlobs.add(blobURL);
        return;
    }
    pendingRevokeBlobs.delete(blobURL);
    URL.revokeObjectURL(blobURL);
}

function acquirePartUrls(urls) {
    for (const url of urls) {
        if (!url) continue;
        inUsePartUrlCounts.set(url, (inUsePartUrlCounts.get(url) || 0) + 1);
    }
}

function releasePartUrls(urls) {
    for (const url of urls) {
        if (!url) continue;
        const nextCount = (inUsePartUrlCounts.get(url) || 0) - 1;
        if (nextCount > 0) {
            inUsePartUrlCounts.set(url, nextCount);
        } else {
            inUsePartUrlCounts.delete(url);
            for (const entry of pendingDisposePartScenes) {
                if (entry.url === url) {
                    pendingDisposePartScenes.delete(entry);
                    disposeObject3DResources(entry.scene);
                }
            }
        }
    }
    trimPartSceneCache();
}

function disposeOrDeferPartScene(url, scene) {
    if (!scene) return;
    if ((inUsePartUrlCounts.get(url) || 0) > 0) {
        pendingDisposePartScenes.add({ url, scene });
        return;
    }
    disposeObject3DResources(scene);
}

function trimPartSceneCache(protectedUrl = "") {
    if (partSceneCache.size <= MAX_PART_SCENE_CACHE) return;
    for (const [key, scene] of partSceneCache.entries()) {
        if (partSceneCache.size <= MAX_PART_SCENE_CACHE) break;
        if (key === protectedUrl || (inUsePartUrlCounts.get(key) || 0) > 0) {
            continue;
        }
        partSceneCache.delete(key);
        disposeObject3DResources(scene);
    }
}

function trimExportCache(protectedSignature = "") {
    if (exportCache.size <= MAX_EXPORT_CACHE) return;
    for (const [key, entry] of exportCache.entries()) {
        if (exportCache.size <= MAX_EXPORT_CACHE) break;
        if (key === protectedSignature) continue;
        exportCache.delete(key);
        revokeOrDeferBlobURL(entry?.blobURL);
    }
}

async function loadCachedPartScene(modelURL, signal) {
    throwIfAborted(signal);

    if (partSceneCache.has(modelURL)) {
        const cached = partSceneCache.get(modelURL);
        partSceneCache.delete(modelURL);
        partSceneCache.set(modelURL, cached);
        return cached.clone(true);
    }

    const activeGeneration = cacheGeneration;
    const existingLoad = inFlightPartLoads.get(modelURL);
    if (existingLoad && existingLoad.generation === activeGeneration) {
        const scene = await existingLoad.promise;
        throwIfAborted(signal);
        if (cacheGeneration !== activeGeneration) {
            return loadCachedPartScene(modelURL, signal);
        }
        return scene.clone(true);
    }

    const loadPromise = sharedPartLoader
        .loadAsync(modelURL)
        .then((gltf) => {
            if (cacheGeneration !== activeGeneration) {
                disposeObject3DResources(gltf.scene);
                throw createAbortError("GLB part cache cleared during load.");
            }
            optimizeSceneForMobileAR(gltf.scene, {
                maxTextureSize: 1024,
                freezeStaticMatrices: false,
            });
            partSceneCache.set(modelURL, gltf.scene);
            trimPartSceneCache(modelURL);
            return gltf.scene;
        })
        .finally(() => {
            const current = inFlightPartLoads.get(modelURL);
            if (current?.promise === loadPromise) {
                inFlightPartLoads.delete(modelURL);
            }
        });

    inFlightPartLoads.set(modelURL, {
        generation: activeGeneration,
        promise: loadPromise,
    });

    const scene = await loadPromise;
    throwIfAborted(signal);
    return scene.clone(true);
}

function createAbortError(message = "GLB export aborted.") {
    if (typeof DOMException !== "undefined") {
        return new DOMException(message, "AbortError");
    }
    const err = new Error(message);
    err.name = "AbortError";
    return err;
}

function throwIfAborted(signal) {
    if (signal?.aborted) {
        throw createAbortError();
    }
}

function buildConfigurationSignature(product, accessories = []) {
    const accessoryIds = accessories
        .map((item) => item?.id)
        .filter(Boolean)
        .sort();

    return JSON.stringify({
        productId: product?.id || "",
        modelURL: product?.modelURL || "",
        accessoryIds,
    });
}

function stripNonExportableNodes(root) {
    const toRemove = [];

    root.traverse((node) => {
        if (
            node !== root &&
            (node.isLight ||
                node.isCamera ||
                node.isAudio ||
                node.type === "BoxHelper" ||
                node.type === "AxesHelper" ||
                node.type === "GridHelper" ||
                node.userData?.excludeFromARExport)
        ) {
            toRemove.push(node);
        }
        // Ensure all exported nodes live on default layer 0 for external AR viewers.
        node.layers.set(0);
    });

    for (const node of toRemove) {
        node.parent?.remove(node);
    }
}

function normalizeBottomCenterOrigin(root) {
    const wrapper = new THREE.Group();
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
    wrapper.add(root);
    wrapper.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(wrapper, true);
    if (!bounds.isEmpty()) {
        const center = bounds.getCenter(new THREE.Vector3());
        root.position.set(-center.x, -bounds.min.y, -center.z);
        wrapper.updateMatrixWorld(true);
    }

    const finalBounds = new THREE.Box3().setFromObject(wrapper, true);
    return {
        exportRoot: wrapper,
        bounds: finalBounds.isEmpty()
            ? [0, 0, 0]
            : finalBounds.getSize(new THREE.Vector3()).toArray(),
    };
}

function disposeObject3D(root) {
    if (!root) return;

    root.traverse((node) => {
        if (node.geometry) {
            node.geometry.dispose();
        }
        const materials = Array.isArray(node.material)
            ? node.material
            : [node.material];

        for (const mat of materials) {
            if (!mat) continue;
            for (const value of Object.values(mat)) {
                if (value?.isTexture) {
                    value.dispose();
                }
            }
            mat.dispose();
        }
    });
}

/**
 * Exports an assembled Three.js Group (printer + accessories) into a binary GLB
 * ArrayBuffer and Blob URL entirely in browser memory.
 */
export async function exportAssemblyToGLB(
    assemblyGroup,
    { normalizeOrigin = true, signal } = {}
) {
    if (!assemblyGroup) {
        throw new Error("Missing Three.js assembly group for GLB export.");
    }

    throwIfAborted(signal);
    const startTime = performance.now();

    const clonedGroup = assemblyGroup.clone(true);
    stripNonExportableNodes(clonedGroup);

    let exportRoot = clonedGroup;
    let bounds;

    if (normalizeOrigin) {
        const normalized = normalizeBottomCenterOrigin(clonedGroup);
        exportRoot = normalized.exportRoot;
        bounds = normalized.bounds;
    } else {
        exportRoot.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(exportRoot, true);
        bounds = box.isEmpty()
            ? [0, 0, 0]
            : box.getSize(new THREE.Vector3()).toArray();
    }

    const exporter = new GLTFExporter();
    const result = await exporter.parseAsync(exportRoot, {
        binary: true,
        onlyVisible: true,
    });

    throwIfAborted(signal);

    if (!(result instanceof ArrayBuffer) || result.byteLength === 0) {
        throw new Error("GLTFExporter did not produce a valid binary GLB.");
    }

    const blob = new Blob([result], { type: "model/gltf-binary" });
    const blobURL = URL.createObjectURL(blob);
    const durationMs = Math.round(performance.now() - startTime);

    return {
        arrayBuffer: result,
        blob,
        blobURL,
        byteLength: result.byteLength,
        durationMs,
        bounds,
    };
}

/**
 * Loads the base printer and selected accessory GLBs, assembles them via the
 * shared `prepareAssembly` helper at bottom-center origin with real-world
 * physical dimensions, and caches the exported binary GLB Blob URL.
 */
export async function assembleAndExportPrinterGLB({
    product,
    accessories = [],
    signal,
} = {}) {
    if (!product?.modelURL) {
        throw new Error("Product is missing a base GLB model URL.");
    }

    throwIfAborted(signal);

    const signature = buildConfigurationSignature(product, accessories);
    const cached = exportCache.get(signature);
    if (cached?.blobURL) {
        exportCache.delete(signature);
        exportCache.set(signature, cached);
        pendingRevokeBlobs.delete(cached.blobURL);
        return cached;
    }

    if (inFlightExports.has(signature)) {
        const pendingResult = await inFlightExports.get(signature);
        throwIfAborted(signal);
        return pendingResult;
    }

    const exportPromise = (async () => {
        const generationAtStart = cacheGeneration;
        const parts = [
            {
                id: product.id,
                modelURL: product.modelURL,
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: 1,
            },
            ...accessories.filter((item) => Boolean(item?.modelURL)),
        ];
        const partUrls = parts.map((part) => part.modelURL);
        acquirePartUrls(partUrls);

        let assembled = null;
        try {
            const scenes = await Promise.all(
                parts.map((part) => loadCachedPartScene(part.modelURL, signal))
            );

            throwIfAborted(signal);

            // Assemble with neutral rotation and scale=1 to preserve real-world physical dimensions.
            assembled = prepareAssembly(scenes, parts, [0, 0, 0], 1);

            const exported = await exportAssemblyToGLB(assembled.model, {
                normalizeOrigin: false,
                signal,
            });

            const entry = {
                signature,
                blobURL: exported.blobURL,
                byteLength: exported.byteLength,
                durationMs: exported.durationMs,
                bounds: assembled.size,
            };

            if (cacheGeneration !== generationAtStart) {
                URL.revokeObjectURL(exported.blobURL);
                throw createAbortError("GLB export cache cleared during export.");
            }

            exportCache.set(signature, entry);
            trimExportCache(signature);

            if (process.env.NODE_ENV !== "production") {
                console.info("[AR-GLB-Export] Client-side GLB ready:", {
                    productId: product.id,
                    accessoryCount: parts.length - 1,
                    byteLength: entry.byteLength,
                    durationMs: entry.durationMs,
                    bounds: entry.bounds,
                });
            }

            return entry;
        } finally {
            // Release temporary assembly hierarchy while protecting templates still used elsewhere.
            assembled?.model?.clear();
            releasePartUrls(partUrls);
        }
    })();

    inFlightExports.set(signature, exportPromise);

    try {
        return await exportPromise;
    } finally {
        if (inFlightExports.get(signature) === exportPromise) {
            inFlightExports.delete(signature);
        }
    }
}

export function revokeExportedBlobURL(blobURL) {
    if (!isExportBlobURL(blobURL)) {
        return;
    }

    for (const [key, entry] of exportCache.entries()) {
        if (entry.blobURL === blobURL) {
            exportCache.delete(key);
            break;
        }
    }

    revokeOrDeferBlobURL(blobURL);
}

export function clearGLBExportCache() {
    cacheGeneration += 1;
    inFlightPartLoads.clear();
    inFlightExports.clear();
    for (const entry of exportCache.values()) {
        revokeOrDeferBlobURL(entry?.blobURL);
    }
    exportCache.clear();
    for (const [url, scene] of partSceneCache.entries()) {
        disposeOrDeferPartScene(url, scene);
    }
    partSceneCache.clear();
}
