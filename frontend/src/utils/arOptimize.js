import * as THREE from "three";

const DEFAULT_MAX_TEXTURE_SIZE = 512;

function getImageDimensions(image) {
    if (!image) return { width: 0, height: 0 };
    const width = image.naturalWidth || image.videoWidth || image.width || 0;
    const height = image.naturalHeight || image.videoHeight || image.height || 0;
    return { width, height };
}

function getTextureCacheKey(texture, maxTextureSize) {
    return `${texture.uuid}:${maxTextureSize}`;
}

function materialUsesSecondaryUV(material) {
    if (!material) return false;
    const texMaps = [
        material.map,
        material.roughnessMap,
        material.metalnessMap,
        material.normalMap,
        material.aoMap,
        material.lightMap,
        material.emissiveMap,
        material.alphaMap,
    ].filter(Boolean);

    return (
        Boolean(material.aoMap) ||
        texMaps.some((tex) => Number(tex.channel) > 0)
    );
}

/**
 * Downscales oversized textures for mobile GPU memory budgets while preserving
 * color space, wrapping, filtering, and flipY behavior.
 */
function downscaleTextureForMobile(
    texture,
    maxTextureSize,
    resizedCache,
    replacedSourceTextures
) {
    if (!texture?.image || typeof document === "undefined") {
        return texture;
    }

    const cacheKey = getTextureCacheKey(texture, maxTextureSize);
    if (resizedCache.has(cacheKey)) {
        return resizedCache.get(cacheKey);
    }

    const { width, height } = getImageDimensions(texture.image);
    if (!width || !height || (width <= maxTextureSize && height <= maxTextureSize)) {
        texture.anisotropy = 1;
        resizedCache.set(cacheKey, texture);
        return texture;
    }

    const scale = maxTextureSize / Math.max(width, height);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    try {
        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
            resizedCache.set(cacheKey, texture);
            return texture;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(texture.image, 0, 0, targetWidth, targetHeight);

        const nextTexture = new THREE.CanvasTexture(canvas);
        nextTexture.colorSpace = texture.colorSpace;
        nextTexture.flipY = texture.flipY;
        nextTexture.wrapS = texture.wrapS;
        nextTexture.wrapT = texture.wrapT;
        nextTexture.magFilter = texture.magFilter;
        nextTexture.minFilter = texture.minFilter;
        nextTexture.channel = texture.channel;
        if (texture.offset) nextTexture.offset.copy(texture.offset);
        if (texture.repeat) nextTexture.repeat.copy(texture.repeat);
        if (texture.center) nextTexture.center.copy(texture.center);
        nextTexture.rotation = texture.rotation ?? 0;
        nextTexture.matrixAutoUpdate = texture.matrixAutoUpdate ?? true;
        if (!nextTexture.matrixAutoUpdate && texture.matrix) {
            nextTexture.matrix.copy(texture.matrix);
        }
        nextTexture.anisotropy = 1;
        nextTexture.needsUpdate = true;

        replacedSourceTextures?.set(texture.uuid, texture);
        resizedCache.set(cacheKey, nextTexture);
        return nextTexture;
    } catch {
        texture.anisotropy = 1;
        resizedCache.set(cacheKey, texture);
        return texture;
    }
}

/**
 * Converts heavy MeshPhysicalMaterial instances into MeshStandardMaterial
 * to cut mobile WebXR GLSL shader size and fragment shading cost.
 */
function toMobileStandardMaterial(
    material,
    resizedCache,
    maxTextureSize,
    replacedSourceTextures
) {
    if (!material) return material;

    const mapKeys = [
        "map",
        "roughnessMap",
        "metalnessMap",
        "normalMap",
        "aoMap",
        "emissiveMap",
        "alphaMap",
    ];

    const resolvedMaps = {};
    for (const key of mapKeys) {
        const srcTex = material[key];
        if (!srcTex) continue;
        // Keep transparent branding decals sharp; downscale heavy opaque textures.
        const limit =
            material.transparent && key === "map"
                ? Math.max(maxTextureSize, 512)
                : maxTextureSize;
        resolvedMaps[key] = downscaleTextureForMobile(
            srcTex,
            limit,
            resizedCache,
            replacedSourceTextures
        );
    }

    if (material.isMeshPhysicalMaterial) {
        const std = new THREE.MeshStandardMaterial({
            name: material.name,
            color: material.color ? material.color.clone() : new THREE.Color(1, 1, 1),
            roughness: material.roughness ?? 1,
            metalness: material.metalness ?? 0,
            vertexColors: Boolean(material.vertexColors),
            map: resolvedMaps.map || null,
            roughnessMap: resolvedMaps.roughnessMap || null,
            metalnessMap: resolvedMaps.metalnessMap || null,
            normalMap: resolvedMaps.normalMap || null,
            normalScale: material.normalScale
                ? material.normalScale.clone()
                : new THREE.Vector2(1, 1),
            aoMap: resolvedMaps.aoMap || null,
            aoMapIntensity: material.aoMapIntensity ?? 1,
            emissive: material.emissive
                ? material.emissive.clone()
                : new THREE.Color(0, 0, 0),
            emissiveIntensity: material.emissiveIntensity ?? 1,
            emissiveMap: resolvedMaps.emissiveMap || null,
            alphaMap: resolvedMaps.alphaMap || null,
            alphaTest: material.alphaTest ?? 0,
            alphaHash: Boolean(material.alphaHash),
            transparent: Boolean(material.transparent),
            opacity: material.opacity ?? 1,
            side: material.side,
            depthWrite: material.depthWrite ?? true,
            depthTest: material.depthTest ?? true,
            flatShading: Boolean(material.flatShading),
            wireframe: Boolean(material.wireframe),
            envMapIntensity: material.envMapIntensity ?? 1,
        });
        return std;
    }

    for (const key of mapKeys) {
        if (resolvedMaps[key] && resolvedMaps[key] !== material[key]) {
            material[key] = resolvedMaps[key];
        }
    }
    return material;
}

function getMaterialDedupeKey(mat) {
    if (!mat || !mat.isMeshStandardMaterial) {
        return null;
    }

    return [
        mat.color?.getHexString() || "",
        mat.roughness ?? 1,
        mat.metalness ?? 0,
        mat.vertexColors ? 1 : 0,
        mat.transparent ? 1 : 0,
        mat.opacity ?? 1,
        mat.alphaTest ?? 0,
        mat.alphaHash ? 1 : 0,
        mat.side,
        mat.depthWrite ? 1 : 0,
        mat.depthTest ? 1 : 0,
        mat.flatShading ? 1 : 0,
        mat.wireframe ? 1 : 0,
        mat.normalScale?.x ?? 1,
        mat.normalScale?.y ?? 1,
        mat.aoMapIntensity ?? 1,
        mat.bumpScale ?? 1,
        mat.displacementScale ?? 1,
        mat.displacementBias ?? 0,
        mat.lightMapIntensity ?? 1,
        mat.envMapIntensity ?? 1,
        mat.emissive?.getHexString() || "",
        mat.emissiveIntensity ?? 1,
        mat.envMap?.uuid || "",
        mat.envMapRotation?.x ?? 0,
        mat.envMapRotation?.y ?? 0,
        mat.envMapRotation?.z ?? 0,
        mat.envMapRotation?.order || "XYZ",
        mat.map?.uuid || "",
        mat.roughnessMap?.uuid || "",
        mat.metalnessMap?.uuid || "",
        mat.normalMap?.uuid || "",
        mat.aoMap?.uuid || "",
        mat.emissiveMap?.uuid || "",
        mat.alphaMap?.uuid || "",
        mat.bumpMap?.uuid || "",
        mat.lightMap?.uuid || "",
        mat.displacementMap?.uuid || "",
    ].join("|");
}

/**
 * Optimizes a Three.js assembly scene for mobile WebXR performance:
 * - Converts MeshPhysicalMaterial to MeshStandardMaterial
 * - Downscales oversized textures to <= maxTextureSize
 * - Deduplicates identical material instances
 * - Strips unused uv1 / tangent vertex attributes
 * - Disables runtime shadow flags and locks static child matrices
 */
export function optimizeSceneForMobileAR(
    root,
    { maxTextureSize = DEFAULT_MAX_TEXTURE_SIZE, freezeStaticMatrices = true } = {}
) {
    if (!root) return root;

    const resizedCache = new Map();
    const materialCache = new Map();
    const obsoleteMaterials = new Set();
    const replacedSourceTextures = new Map();
    const geometryRequirements = new Map();

    root.traverse((node) => {
        if (node !== root && freezeStaticMatrices) {
            node.updateMatrix();
            node.matrixAutoUpdate = false;
        }

        if (!node.isMesh) {
            return;
        }

        node.castShadow = false;
        node.receiveShadow = false;

        const srcMaterials = Array.isArray(node.material)
            ? node.material
            : [node.material];

        const nextMaterials = srcMaterials.map((srcMat) => {
            if (!srcMat) return srcMat;

            const converted = toMobileStandardMaterial(
                srcMat,
                resizedCache,
                maxTextureSize,
                replacedSourceTextures
            );
            if (converted !== srcMat) {
                obsoleteMaterials.add(srcMat);
            }

            const dedupeKey = getMaterialDedupeKey(converted);
            if (!dedupeKey) {
                return converted;
            }

            if (materialCache.has(dedupeKey)) {
                if (converted !== materialCache.get(dedupeKey)) {
                    obsoleteMaterials.add(converted);
                }
                return materialCache.get(dedupeKey);
            }

            materialCache.set(dedupeKey, converted);
            return converted;
        });

        node.material = Array.isArray(node.material)
            ? nextMaterials
            : nextMaterials[0];

        if (node.geometry) {
            const mats = nextMaterials.filter(Boolean);
            const existingReqs = geometryRequirements.get(node.geometry) || {
                needsUV1: false,
                needsTangent: false,
            };
            existingReqs.needsUV1 =
                existingReqs.needsUV1 || mats.some(materialUsesSecondaryUV);
            existingReqs.needsTangent =
                existingReqs.needsTangent ||
                mats.some((m) => Boolean(m.normalMap));
            geometryRequirements.set(node.geometry, existingReqs);
        }
    });

    for (const [geometry, reqs] of geometryRequirements.entries()) {
        if (!reqs.needsUV1 && geometry.attributes?.uv1) {
            geometry.deleteAttribute("uv1");
        }
        if (!reqs.needsTangent && geometry.attributes?.tangent) {
            geometry.deleteAttribute("tangent");
        }
    }

    for (const mat of obsoleteMaterials) {
        if (mat && typeof mat.dispose === "function") {
            mat.dispose();
        }
    }

    // Dispose original oversized source textures that are no longer referenced anywhere in root.
    if (replacedSourceTextures.size > 0) {
        const activeTextureIds = new Set();
        const activeBitmaps = new Set();
        root.traverse((node) => {
            if (!node.isMesh) return;
            for (const mat of [node.material].flat()) {
                if (!mat) continue;
                for (const val of Object.values(mat)) {
                    if (val?.isTexture) {
                        activeTextureIds.add(val.uuid);
                        if (
                            typeof ImageBitmap !== "undefined" &&
                            val.image instanceof ImageBitmap
                        ) {
                            activeBitmaps.add(val.image);
                        }
                    }
                }
            }
        });
        for (const [srcId, srcTexture] of replacedSourceTextures.entries()) {
            if (!activeTextureIds.has(srcId)) {
                const bitmap =
                    typeof ImageBitmap !== "undefined" &&
                    srcTexture.image instanceof ImageBitmap
                        ? srcTexture.image
                        : null;
                srcTexture.dispose();
                if (bitmap && !activeBitmaps.has(bitmap)) {
                    bitmap.close?.();
                }
            }
        }
    }

    return root;
}

export function disposeObject3DResources(root) {
    if (!root) return;

    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    root.traverse((object) => {
        if (object.geometry) {
            geometries.add(object.geometry);
        }
        for (const material of [object.material].flat()) {
            if (!material) continue;
            materials.add(material);
            for (const value of Object.values(material)) {
                if (value?.isTexture) {
                    textures.add(value);
                }
            }
        }
    });

    textures.forEach((tex) => tex.dispose());
    materials.forEach((mat) => mat.dispose());
    geometries.forEach((geo) => geo.dispose());
}
