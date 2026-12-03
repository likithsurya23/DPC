"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import gsap from "gsap";

import { SHOWROOM_CONFIG } from "@/config/showroomConfig";
import { useShowroomStore } from "@/stores/useShowroomStore";
import { useConfigurationStore } from "@/stores/useConfigurationStore";

const settings = SHOWROOM_CONFIG.camera;
const BASE_VIEW_DIR = new THREE.Vector3(1.05, 0.56, 2.42).normalize();
const MOBILE_SHOWROOM_VIEW_DIR = new THREE.Vector3(0, 0.54, 3.85).normalize();
const PRODUCT_VIEW_DIR = new THREE.Vector3(1.15, 0.72, 2.65).normalize();

function getViewportMetrics() {
    if (typeof window === "undefined") {
        return { vw: 1280, vh: 800 };
    }
    return { vw: window.innerWidth, vh: window.innerHeight };
}

function isFullBleedLayout(vw, vh) {
    return vw >= 1024 || (vw >= 768 && vw > vh);
}

function computeFittedDistance({
    boxSize,
    canvasW,
    canvasH,
    fovDeg,
    availFracW = 1,
    availFracH = 1,
    minDist = 2.1,
    margin = 1.36,
}) {
    const [w = 0.59, h = 0.81, d = 0.64] = boxSize || [];
    const safeW = Math.max(1, canvasW);
    const safeH = Math.max(1, canvasH);
    const aspect = safeW / safeH;

    const halfVFov = THREE.MathUtils.degToRad(fovDeg * 0.5);
    const tanHalfV = Math.tan(halfVFov);
    const tanHalfH = tanHalfV * aspect;

    // Include podium height below y=0 (~0.15) and generous rotation clearance
    const vertSpan = Math.max(0.85, h + 0.16);
    const horizSpan = Math.max(0.75, Math.hypot(w, d) * 0.92);

    const distV = (vertSpan * margin * 0.5) / (tanHalfV * Math.max(0.45, availFracH));
    const distH = (horizSpan * margin * 0.5) / (tanHalfH * Math.max(0.38, availFracW));

    return THREE.MathUtils.clamp(Math.max(minDist, distV, distH), settings.minDistance, 5.6);
}

export function getMobileShowroomFraming(
    canvasW,
    canvasH,
    fovDeg = settings.fov
) {
    const safeW = Math.max(1, canvasW);
    const safeH = Math.max(1, canvasH);
    const aspect = Math.max(0.5, safeW / safeH);
    const halfVFov = THREE.MathUtils.degToRad(fovDeg * 0.5);
    const tanHalfV = Math.tan(halfVFov);
    const tanHalfH = tanHalfV * aspect;

    const distH = 1.13 / tanHalfH;
    const distV = 1.06 / tanHalfV;
    const dist = THREE.MathUtils.clamp(
        Math.max(3.25, distH, distV),
        settings.minDistance,
        5.2
    );
    const target = [0, 0.34, 0];
    const pos = MOBILE_SHOWROOM_VIEW_DIR.clone().multiplyScalar(dist);
    return {
        position: [0, target[1] + pos.y, pos.z],
        target,
        viewOffset: [0, 0],
        distance: dist,
    };
}

function getShowroomPreset(canvasW, canvasH, vw, vh) {
    const fullBleed = isFullBleedLayout(vw, vh);

    if (!fullBleed) {
        return getMobileShowroomFraming(canvasW, canvasH, settings.fov);
    }

    const panelW =
        vw >= 1280
            ? Math.min(420, Math.max(320, vw * 0.32)) + 64
            : Math.min(410, Math.max(300, vw * 0.32)) + 40;
    const availFracW = Math.max(0.48, (canvasW - panelW) / Math.max(1, canvasW));
    const offsetX = -(0.5 - availFracW * 0.5);
    const dist = computeFittedDistance({
        boxSize: [0.62, 0.84, 0.66],
        canvasW,
        canvasH,
        fovDeg: settings.fov,
        availFracW,
        availFracH: 0.9,
        minDist: 2.6,
        margin: 1.42,
    });
    const target = [0, 0.4, 0];
    const pos = BASE_VIEW_DIR.clone().multiplyScalar(dist);

    return {
        position: [pos.x, target[1] + pos.y, pos.z],
        target,
        viewOffset: [offsetX, 0.01],
        distance: dist,
    };
}

function getProductPreset(canvasW, canvasH, vw, vh, assemblySize, isSummaryOpen = false) {
    const fullBleed = isFullBleedLayout(vw, vh);
    const [w = 0.59, h = 0.81, d = 0.64] = assemblySize || [];
    const targetY = Math.max(0.36, h * 0.44);

    if (!fullBleed) {
        const dist = computeFittedDistance({
            boxSize: [w, h, d],
            canvasW,
            canvasH,
            fovDeg: settings.fov,
            availFracW: 1,
            availFracH: 0.9,
            minDist: 2.45,
            margin: 1.38,
        });
        const pos = PRODUCT_VIEW_DIR.clone().multiplyScalar(dist);
        return {
            position: [pos.x, targetY + pos.y, pos.z],
            target: [0, targetY, 0],
            viewOffset: [0, 0],
            distance: dist,
        };
    }

    const panelW = vw >= 1280 ? 430 + 56 : 380 + 40;
    const availFracW = Math.max(0.45, (canvasW - panelW) / Math.max(1, canvasW));
    const offsetX = 0.5 - availFracW * 0.5;
    const dist = computeFittedDistance({
        boxSize: [w, h, d],
        canvasW,
        canvasH,
        fovDeg: settings.fov,
        availFracW,
        availFracH: isSummaryOpen ? 0.88 : 0.82,
        minDist: 2.75,
        margin: 1.38,
    });
    const pos = PRODUCT_VIEW_DIR.clone().multiplyScalar(dist);

    return {
        position: [pos.x, targetY + pos.y, pos.z],
        target: [0, targetY, 0],
        viewOffset: [offsetX, 0],
        distance: dist,
    };
}

export default function CameraControls() {
    const controlsRef = useRef(null);
    const activeTweenRef = useRef(null);
    const hasMountedRef = useRef(false);
    const lastCommandTsRef = useRef(null);
    const lastFramedKeyRef = useRef("");
    const lastViewRef = useRef({ w: 0, h: 0, ox: 0, oy: 0 });

    const { size } = useThree();
    const [viewport, setViewport] = useState(getViewportMetrics);

    useEffect(() => {
        const updateViewport = () => {
            setViewport(getViewportMetrics());
        };
        updateViewport();
        window.addEventListener("resize", updateViewport);
        return () => window.removeEventListener("resize", updateViewport);
    }, []);

    const canvasW = size.width || viewport.vw;
    const canvasH = size.height || viewport.vh;
    const viewportRef = useRef({ canvasW, canvasH, vw: viewport.vw, vh: viewport.vh });

    useEffect(() => {
        viewportRef.current = { canvasW, canvasH, vw: viewport.vw, vh: viewport.vh };
    }, [canvasW, canvasH, viewport.vw, viewport.vh]);

    const initialPreset = useMemo(
        () => getShowroomPreset(canvasW, canvasH, viewport.vw, viewport.vh),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []
    );

    const camProxyRef = useRef({
        posX: initialPreset.position[0],
        posY: initialPreset.position[1],
        posZ: initialPreset.position[2],
        targetX: initialPreset.target[0],
        targetY: initialPreset.target[1],
        targetZ: initialPreset.target[2],
        offsetX: initialPreset.viewOffset?.[0] ?? 0,
        offsetY: initialPreset.viewOffset?.[1] ?? 0,
        idleX: 0,
        idleY: 0,
        active: false,
    });

    const mode = useShowroomStore((state) => state.mode);
    const autoRotate = useShowroomStore((state) => state.autoRotate);
    const isTransitioning = useShowroomStore((state) => state.isTransitioning);
    const cameraCommand = useShowroomStore((state) => state.cameraCommand);
    const assemblySize = useShowroomStore((state) => state.assemblySize);
    const setTransitioning = useShowroomStore((state) => state.setTransitioning);

    const isSummaryOpen = useConfigurationStore((state) => state.isSummaryOpen);

    const activeProductPreset = useMemo(
        () => getProductPreset(canvasW, canvasH, viewport.vw, viewport.vh, assemblySize, isSummaryOpen),
        [assemblySize, canvasH, canvasW, isSummaryOpen, viewport.vh, viewport.vw]
    );
    const dynamicMaxDistance = Math.max(
        settings.maxDistance,
        (activeProductPreset?.distance ?? settings.maxDistance) * 1.35
    );

    // Initial GSAP camera entrance glide when entering /showroom
    useEffect(() => {
        if (hasMountedRef.current) return;
        hasMountedRef.current = true;

        const { canvasW: cw, canvasH: ch, vw, vh } = viewportRef.current;
        const targetPreset = getShowroomPreset(cw, ch, vw, vh);
        const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const proxy = camProxyRef.current;

        if (reducedMotion) {
            proxy.posX = targetPreset.position[0];
            proxy.posY = targetPreset.position[1];
            proxy.posZ = targetPreset.position[2];
            proxy.targetX = targetPreset.target[0];
            proxy.targetY = targetPreset.target[1];
            proxy.targetZ = targetPreset.target[2];
            proxy.offsetX = targetPreset.viewOffset?.[0] ?? 0;
            proxy.offsetY = targetPreset.viewOffset?.[1] ?? 0;
            proxy.active = true;
            requestAnimationFrame(() => {
                proxy.active = false;
            });
            return;
        }

        const introStart = isFullBleedLayout(vw, vh)
            ? settings.presets.showroomIntroStart
            : {
                  position: [
                      0,
                      targetPreset.position[1] + 0.14,
                      targetPreset.position[2] + 0.75,
                  ],
                  target: targetPreset.target,
              };
        proxy.posX = introStart.position[0];
        proxy.posY = introStart.position[1];
        proxy.posZ = introStart.position[2];
        proxy.targetX = introStart.target[0];
        proxy.targetY = introStart.target[1];
        proxy.targetZ = introStart.target[2];
        proxy.offsetX = isFullBleedLayout(vw, vh) ? targetPreset.viewOffset?.[0] ?? 0 : 0;
        proxy.offsetY = targetPreset.viewOffset?.[1] ?? 0;
        proxy.active = true;

        activeTweenRef.current = gsap.to(proxy, {
            posX: targetPreset.position[0],
            posY: targetPreset.position[1],
            posZ: targetPreset.position[2],
            targetX: targetPreset.target[0],
            targetY: targetPreset.target[1],
            targetZ: targetPreset.target[2],
            offsetX: targetPreset.viewOffset?.[0] ?? 0,
            offsetY: targetPreset.viewOffset?.[1] ?? 0,
            duration: 1.35,
            ease: "power3.out",
            onComplete: () => {
                proxy.active = false;
                activeTweenRef.current = null;
            },
        });

        return () => {
            if (activeTweenRef.current) {
                activeTweenRef.current.kill();
                activeTweenRef.current = null;
            }
        };
    }, []);

    // Responsive framing update when resizing or rotating in showroom mode
    useEffect(() => {
        if (
            mode !== "showroom" ||
            isTransitioning ||
            activeTweenRef.current?.isActive()
        ) {
            return;
        }

        const preset = getShowroomPreset(canvasW, canvasH, viewport.vw, viewport.vh);
        const proxy = camProxyRef.current;

        proxy.active = true;
        const tween = gsap.to(proxy, {
            posX: preset.position[0],
            posY: preset.position[1],
            posZ: preset.position[2],
            targetX: preset.target[0],
            targetY: preset.target[1],
            targetZ: preset.target[2],
            offsetX: preset.viewOffset?.[0] ?? 0,
            offsetY: preset.viewOffset?.[1] ?? 0,
            duration: 0.45,
            ease: "power2.out",
            onComplete: () => {
                proxy.active = false;
            },
        });

        return () => {
            tween.kill();
        };
    }, [canvasH, canvasW, isTransitioning, mode, viewport.vh, viewport.vw]);

    // Handle showroom <-> product mode GSAP camera transitions
    useEffect(() => {
        if (!useShowroomStore.getState().isTransitioning) return;

        const controls = controlsRef.current;
        if (!controls) return;

        if (activeTweenRef.current) {
            activeTweenRef.current.kill();
        }

        const currentAssembly = useShowroomStore.getState().assemblySize;
        const currentSummaryOpen =
            useConfigurationStore.getState().isSummaryOpen;
        const { canvasW: cw, canvasH: ch, vw, vh } = viewportRef.current;

        lastFramedKeyRef.current = `${cw}x${ch}-${vw}x${vh}-${currentSummaryOpen}-${currentAssembly.join(",")}`;

        const preset =
            mode === "showroom"
                ? getShowroomPreset(cw, ch, vw, vh)
                : getProductPreset(cw, ch, vw, vh, currentAssembly, currentSummaryOpen);

        const proxy = camProxyRef.current;
        proxy.posX = controls.object.position.x;
        proxy.posY = controls.object.position.y;
        proxy.posZ = controls.object.position.z;
        proxy.targetX = controls.target.x;
        proxy.targetY = controls.target.y;
        proxy.targetZ = controls.target.z;
        proxy.active = true;

        const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        activeTweenRef.current = gsap.to(proxy, {
            posX: preset.position[0],
            posY: preset.position[1],
            posZ: preset.position[2],
            targetX: preset.target[0],
            targetY: preset.target[1],
            targetZ: preset.target[2],
            offsetX: preset.viewOffset?.[0] ?? 0,
            offsetY: preset.viewOffset?.[1] ?? 0,
            duration: reducedMotion ? 0.01 : settings.transitionDuration,
            ease: "power2.inOut",
            onComplete: () => {
                proxy.active = false;
                activeTweenRef.current = null;
                setTransitioning(false);
            },
        });
    }, [mode, setTransitioning]);

    // Automatically adjust product camera framing via GSAP when accessories, summary, or viewport change
    useEffect(() => {
        if (mode !== "product" || isTransitioning) return;

        const frameKey = `${canvasW}x${canvasH}-${viewport.vw}x${viewport.vh}-${isSummaryOpen}-${assemblySize.join(",")}`;
        if (lastFramedKeyRef.current === frameKey) return;
        lastFramedKeyRef.current = frameKey;

        const controls = controlsRef.current;
        if (!controls) return;

        const preset = activeProductPreset;
        const proxy = camProxyRef.current;

        if (activeTweenRef.current) {
            activeTweenRef.current.kill();
        }

        proxy.posX = controls.object.position.x;
        proxy.posY = controls.object.position.y;
        proxy.posZ = controls.object.position.z;
        proxy.targetX = controls.target.x;
        proxy.targetY = controls.target.y;
        proxy.targetZ = controls.target.z;
        proxy.active = true;

        const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        activeTweenRef.current = gsap.to(proxy, {
            posX: preset.position[0],
            posY: preset.position[1],
            posZ: preset.position[2],
            targetX: preset.target[0],
            targetY: preset.target[1],
            targetZ: preset.target[2],
            offsetX: preset.viewOffset?.[0] ?? 0,
            offsetY: preset.viewOffset?.[1] ?? 0,
            duration: reducedMotion ? 0.01 : 0.65,
            ease: "power2.out",
            onComplete: () => {
                proxy.active = false;
                activeTweenRef.current = null;
            },
        });
    }, [activeProductPreset, assemblySize, canvasH, canvasW, isSummaryOpen, isTransitioning, mode, viewport.vh, viewport.vw]);

    // Handle zoom and reset commands in product mode once per command timestamp
    useEffect(() => {
        const controls = controlsRef.current;
        if (!controls || !cameraCommand) return;
        if (useShowroomStore.getState().isTransitioning) return;

        const cmdKey = `${cameraCommand.type}-${cameraCommand.timestamp ?? ""}`;
        if (lastCommandTsRef.current === cmdKey) return;
        lastCommandTsRef.current = cmdKey;

        const proxy = camProxyRef.current;
        const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (cameraCommand.type === "reset") {
            const currentMode = useShowroomStore.getState().mode;
            const currentAssembly = useShowroomStore.getState().assemblySize;
            const currentSummaryOpen =
                useConfigurationStore.getState().isSummaryOpen;
            const { canvasW: cw, canvasH: ch, vw, vh } = viewportRef.current;

            const preset =
                currentMode === "showroom"
                    ? getShowroomPreset(cw, ch, vw, vh)
                    : getProductPreset(cw, ch, vw, vh, currentAssembly, currentSummaryOpen);

            if (activeTweenRef.current) {
                activeTweenRef.current.kill();
            }

            proxy.posX = controls.object.position.x;
            proxy.posY = controls.object.position.y;
            proxy.posZ = controls.object.position.z;
            proxy.targetX = controls.target.x;
            proxy.targetY = controls.target.y;
            proxy.targetZ = controls.target.z;
            proxy.active = true;

            activeTweenRef.current = gsap.to(proxy, {
                posX: preset.position[0],
                posY: preset.position[1],
                posZ: preset.position[2],
                targetX: preset.target[0],
                targetY: preset.target[1],
                targetZ: preset.target[2],
                offsetX: preset.viewOffset?.[0] ?? 0,
                offsetY: preset.viewOffset?.[1] ?? 0,
                duration: reducedMotion ? 0.01 : 0.75,
                ease: "power2.inOut",
                onComplete: () => {
                    proxy.active = false;
                    activeTweenRef.current = null;
                },
            });
            return;
        }

        if (useShowroomStore.getState().mode !== "product") return;

        const direction = controls.object.position
            .clone()
            .sub(controls.target);

        const factor = cameraCommand.type === "zoomIn" ? 0.8 : 1.25;
        const distance = THREE.MathUtils.clamp(
            direction.length() * factor,
            settings.minDistance,
            dynamicMaxDistance
        );

        direction.setLength(distance);
        const dest = controls.target.clone().add(direction);

        if (activeTweenRef.current) {
            activeTweenRef.current.kill();
        }

        proxy.posX = controls.object.position.x;
        proxy.posY = controls.object.position.y;
        proxy.posZ = controls.object.position.z;
        proxy.targetX = controls.target.x;
        proxy.targetY = controls.target.y;
        proxy.targetZ = controls.target.z;
        proxy.active = true;

        activeTweenRef.current = gsap.to(proxy, {
            posX: dest.x,
            posY: dest.y,
            posZ: dest.z,
            duration: reducedMotion ? 0.01 : 0.45,
            ease: "power2.out",
            onComplete: () => {
                proxy.active = false;
                activeTweenRef.current = null;
            },
        });
    }, [cameraCommand, dynamicMaxDistance]);

    // Subtle GSAP camera presentation drift in Showroom mode
    useEffect(() => {
        if (mode !== "showroom" || isTransitioning) {
            camProxyRef.current.idleX = 0;
            camProxyRef.current.idleY = 0;
            return;
        }

        const reducedMotion =
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (reducedMotion) return;

        const proxy = camProxyRef.current;
        const tween = gsap.fromTo(
            proxy,
            { idleX: -0.025, idleY: -0.01 },
            {
                idleX: 0.025,
                idleY: 0.01,
                duration: 4.5,
                ease: "sine.inOut",
                yoyo: true,
                repeat: -1,
            }
        );

        return () => {
            tween.kill();
            proxy.idleX = 0;
            proxy.idleY = 0;
        };
    }, [isTransitioning, mode]);

    // Sync GSAP-driven camera position, target, and horizontal/vertical lens shift
    useFrame((state) => {
        const proxy = camProxyRef.current;
        const controls = controlsRef.current;
        const { width, height } = state.size;

        let basePreset = null;

        if (!proxy.active && mode === "showroom" && !isTransitioning) {
            const { vw, vh } = viewportRef.current;
            basePreset = getShowroomPreset(width, height, vw, vh);
            proxy.offsetX = basePreset.viewOffset?.[0] ?? 0;
            proxy.offsetY = basePreset.viewOffset?.[1] ?? 0;
        }

        if (width > 0 && height > 0) {
            const ox = Math.round(proxy.offsetX * width);
            const oy = Math.round(proxy.offsetY * height);
            const prev = lastViewRef.current;
            const view = state.camera.view;

            const needsUpdate =
                prev.w !== width ||
                prev.h !== height ||
                prev.ox !== ox ||
                prev.oy !== oy ||
                ((ox !== 0 || oy !== 0) && (!view || !view.enabled || view.offsetX !== ox || view.offsetY !== oy));

            if (needsUpdate) {
                if (ox === 0 && oy === 0) {
                    state.camera.clearViewOffset();
                } else {
                    state.camera.setViewOffset(width, height, ox, oy, width, height);
                }
                lastViewRef.current = { w: width, h: height, ox, oy };
            }
        }

        if (proxy.active) {
            state.camera.position.set(
                proxy.posX + proxy.idleX,
                proxy.posY + proxy.idleY,
                proxy.posZ
            );

            if (controls) {
                controls.target.set(proxy.targetX, proxy.targetY, proxy.targetZ);
                controls.update();
            } else {
                state.camera.lookAt(proxy.targetX, proxy.targetY, proxy.targetZ);
            }
            return;
        }

        if (basePreset) {
            state.camera.position.set(
                basePreset.position[0] + proxy.idleX,
                basePreset.position[1] + proxy.idleY,
                basePreset.position[2]
            );
            if (controls) {
                controls.target.set(
                    basePreset.target[0],
                    basePreset.target[1],
                    basePreset.target[2]
                );
                controls.update();
            }
        }
    });

    return (
        <OrbitControls
            ref={controlsRef}
            makeDefault
            target={initialPreset.target}
            enabled={mode === "product" && !isTransitioning}
            enableRotate={mode === "product"}
            enableZoom={mode === "product"}
            enablePan={false}
            enableDamping
            dampingFactor={0.07}
            rotateSpeed={0.7}
            zoomSpeed={0.8}
            minDistance={settings.minDistance}
            maxDistance={
                mode === "showroom" || isTransitioning
                    ? 5.8
                    : dynamicMaxDistance
            }
            minPolarAngle={Math.PI / 4}
            maxPolarAngle={Math.PI / 2}
            autoRotate={mode === "product" && autoRotate && !isTransitioning}
            autoRotateSpeed={settings.autoRotateSpeed}
        />
    );
}
