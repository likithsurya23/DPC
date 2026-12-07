"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { Box3 } from "three";
import gsap from "gsap";

import HotspotList from "@/features/hotspots/HotspotList";
import { useShowroomStore } from "@/stores/useShowroomStore";
import {
    PRODUCT_LAYER,
    prepareAssembly,
    setObjectLayer,
} from "@/utils/modelUtils";

const EMPTY_ACCESSORIES = [];
const DOCKING_DURATION = 0.85;
const DOCKING_EASE = gsap.parseEase("sine.inOut");
const ENTRY_YAW = Math.PI / 30;

const ATTACHMENT_OFFSETS = {
    "bp-tr12": [0.16, 0.03, 0],
    "bp-tr12-variant": [0.16, 0.03, 0],
    "finisher-fn15": [-0.24, 0, 0],
    "large-capacitor-lc10": [0.24, 0, 0],
    "tray-de12": [0, 0, 0.22],
};

export default function ProductAssembly({
    product,
    accessories = EMPTY_ACCESSORIES,
    isConfiguring = false,
    isReviewing = false,
}) {
    const attachmentStateRef = useRef(null);
    const setAssemblySize = useShowroomStore((state) => state.setAssemblySize);

    const parts = useMemo(
        () => [
            {
                id: product.id,
                modelURL: product.modelURL,
                position: [0, 0, 0],
                rotation: [0, 0, 0],
                scale: 1,
            },
            ...accessories,
        ],
        [product, accessories]
    );

    const modelURLs = useMemo(
        () => parts.map((part) => part.modelURL),
        [parts]
    );
    const loadedModels = useGLTF(modelURLs);

    const { model, partNodes, baseBounds, partBoundsById, size } = useMemo(() => {
        const scenes = loadedModels.map((gltf) => gltf.scene);

        const result = prepareAssembly(
            scenes,
            parts,
            product.rotation || [0, 0, 0],
            product.scale ?? 1
        );

        result.model.updateMatrixWorld(true);
        setObjectLayer(result.model, PRODUCT_LAYER);

        const nodes = result.model.children[0]?.children ?? [];
        const boundsById = Object.create(null);

        parts.forEach((part, index) => {
            const node = nodes[index];

            if (node) {
                boundsById[part.id] = new Box3().setFromObject(node, true);
            }
        });

        return {
            model: result.model,
            partNodes: nodes,
            baseBounds: boundsById[product.id] ?? null,
            partBoundsById: boundsById,
            size: result.size,
        };
    }, [loadedModels, parts, product]);

    useEffect(() => {
        setAssemblySize(size);
    }, [size, setAssemblySize]);

    // Signal real 3D scene readiness once the assembled model commits to the scene graph
    useEffect(() => {
        if (!model || typeof window === "undefined") return;
        const rafId = window.requestAnimationFrame(() => {
            window.dispatchEvent(new CustomEvent("dpc:showroom-ready"));
        });
        return () => window.cancelAnimationFrame(rafId);
    }, [model]);

    useLayoutEffect(() => {
        const accessoryParts = parts.slice(1);
        const selectedIds = new Set(accessoryParts.map((part) => part.id));
        const previous = attachmentStateRef.current;
        const startedAtById = new Map();

        attachmentStateRef.current = {
            productId: product.id,
            selectedIds,
            startedAtById,
        };

        if (
            !isConfiguring ||
            isReviewing ||
            !previous ||
            previous.productId !== product.id ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
            return;
        }

        const now = performance.now();
        const animations = [];

        accessoryParts.forEach((part, index) => {
            const node = partNodes[index + 1];
            if (!node) return;

            // Resume an active slide if the assembly rebuilds during docking.
            const startedAt = previous.selectedIds.has(part.id)
                ? previous.startedAtById.get(part.id)
                : now;

            if (startedAt === undefined) return;

            const elapsed = (now - startedAt) / 1000;
            if (elapsed >= DOCKING_DURATION) return;

            startedAtById.set(part.id, startedAt);

            const [offsetX, offsetY, offsetZ] =
                ATTACHMENT_OFFSETS[part.id] ?? [0, 0, 0.16];

            const isPaperFeed =
                part.id === "bp-tr12" || part.id === "bp-tr12-variant";

            const targetPosition = node.position.clone();
            const targetRotation = node.rotation.clone();
            const entryYaw = Math.sign(offsetX) * ENTRY_YAW;
            const arcHeight = isPaperFeed ? 0.025 : 0;
            const motion = { progress: elapsed / DOCKING_DURATION };

            function updateTransform() {
                const progress = DOCKING_EASE(motion.progress);
                const remaining = 1 - progress;
                const lift = Math.sin(Math.PI * progress) * arcHeight;

                node.position.set(
                    targetPosition.x + offsetX * remaining,
                    targetPosition.y + offsetY * remaining + lift,
                    targetPosition.z + offsetZ * remaining
                );
                node.rotation.y = targetRotation.y + entryYaw * remaining;
            }

            function restoreMount() {
                node.position.copy(targetPosition);
                node.rotation.copy(targetRotation);
            }

            updateTransform();

            const tween = gsap.to(motion, {
                progress: 1,
                duration: DOCKING_DURATION - elapsed,
                ease: "none",
                onUpdate: updateTransform,
                onComplete: () => {
                    restoreMount();
                    startedAtById.delete(part.id);
                },
            });

            animations.push({ tween, restoreMount });
        });

        return () => {
            for (const { tween, restoreMount } of animations) {
                tween.kill();
                restoreMount();
            }
        };
    }, [isConfiguring, isReviewing, partNodes, parts, product.id]);

    const selectedAccessoryIds = useMemo(
        () => accessories.map((part) => part.id),
        [accessories]
    );

    return (
        <group position={[0, 0, 0]}>
            <primitive object={model} dispose={null} />

            <HotspotList
                bounds={baseBounds}
                partBoundsById={partBoundsById}
                selectedAccessoryIds={selectedAccessoryIds}
                isConfiguring={isConfiguring}
                isReviewing={isReviewing}
                assemblyModel={model}
            />
        </group>
    );
}