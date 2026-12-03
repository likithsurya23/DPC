import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

import { prepareAssembly } from "@/utils/modelUtils";

const exportCache = new Map();
const inFlightExports = new Map();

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
        return cached;
    }

    if (inFlightExports.has(signature)) {
        const pendingResult = await inFlightExports.get(signature);
        throwIfAborted(signal);
        return pendingResult;
    }

    const exportPromise = (async () => {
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

        const loader = new GLTFLoader();
        const loadedGltfs = await Promise.all(
            parts.map((part) => loader.loadAsync(part.modelURL))
        );

        throwIfAborted(signal);

        const scenes = loadedGltfs.map((gltf) => gltf.scene);
        // Assemble with neutral rotation and scale=1 to preserve real-world physical dimensions.
        const assembled = prepareAssembly(scenes, parts, [0, 0, 0], 1);

        try {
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

            exportCache.set(signature, entry);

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
            disposeObject3D(assembled.model);
            scenes.forEach(disposeObject3D);
        }
    })();

    inFlightExports.set(signature, exportPromise);

    try {
        return await exportPromise;
    } finally {
        inFlightExports.delete(signature);
    }
}

export function revokeExportedBlobURL(blobURL) {
    if (!blobURL || !blobURL.startsWith("blob:")) {
        return;
    }

    for (const [key, entry] of exportCache.entries()) {
        if (entry.blobURL === blobURL) {
            exportCache.delete(key);
            break;
        }
    }

    URL.revokeObjectURL(blobURL);
}

export function clearGLBExportCache() {
    for (const entry of exportCache.values()) {
        if (entry?.blobURL?.startsWith("blob:")) {
            URL.revokeObjectURL(entry.blobURL);
        }
    }
    exportCache.clear();
}
