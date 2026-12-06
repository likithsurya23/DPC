"use client";

import {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { X } from "lucide-react";

import { getButtonClassName } from "@/components/ui/Button";
import {
    releaseExportedBlobURL,
    retainExportedBlobURL,
} from "@/services/glbExportService";
import {
    disposeObject3DResources,
    optimizeSceneForMobileAR,
} from "@/utils/arOptimize";

const buttonClass = getButtonClassName({ size: "compact" });

const MAX_PREPARED_CACHE_ENTRIES = 2;
const MAX_XR_PIXEL_RATIO = 1.5;
const xrLoader = new GLTFLoader();
const preparedModelCache = new Map();
const inFlightModelLoads = new Map();
const activeXRModelCounts = new Map();
const pendingDisposeXRModels = new Set();

function retainActiveXRModel(modelURL) {
    if (!modelURL) return;
    activeXRModelCounts.set(modelURL, (activeXRModelCounts.get(modelURL) || 0) + 1);
}

function releaseActiveXRModel(modelURL) {
    if (!modelURL) return;
    const nextCount = (activeXRModelCounts.get(modelURL) || 0) - 1;
    if (nextCount > 0) {
        activeXRModelCounts.set(modelURL, nextCount);
        return;
    }
    activeXRModelCounts.delete(modelURL);
    for (const entry of pendingDisposeXRModels) {
        if (entry.url === modelURL) {
            pendingDisposeXRModels.delete(entry);
            disposeObject3DResources(entry.model);
        }
    }
    trimPreparedCache();
}

function trimPreparedCache(activeUrl) {
    if (preparedModelCache.size <= MAX_PREPARED_CACHE_ENTRIES) return;
    for (const [key, model] of preparedModelCache.entries()) {
        if (preparedModelCache.size <= MAX_PREPARED_CACHE_ENTRIES) break;
        if (!key || key === activeUrl || (activeXRModelCounts.get(key) || 0) > 0) {
            continue;
        }
        preparedModelCache.delete(key);
        disposeObject3DResources(model);
    }
}

function groundModelToFloor(model) {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model, true);
    if (bounds.isEmpty()) {
        return null;
    }

    const center = bounds.getCenter(new THREE.Vector3());
    const groundedRoot = new THREE.Group();
    groundedRoot.name = "GroundedXRModel";
    model.position.set(
        model.position.x - center.x,
        model.position.y - bounds.min.y,
        model.position.z - center.z
    );
    groundedRoot.add(model);
    groundedRoot.updateMatrixWorld(true);
    return groundedRoot;
}

async function loadAndPrepareXRModel(modelURL) {
    if (!modelURL) {
        throw new Error("Missing AR model URL.");
    }

    if (preparedModelCache.has(modelURL)) {
        return preparedModelCache.get(modelURL);
    }

    if (inFlightModelLoads.has(modelURL)) {
        return inFlightModelLoads.get(modelURL);
    }

    const loadPromise = xrLoader
        .loadAsync(modelURL)
        .then(({ scene: model }) => {
            // Downscale heavy body textures & downgrade physical materials first,
            // then ground the complete assembled model at exact y = 0 bottom-center.
            optimizeSceneForMobileAR(model, {
                maxTextureSize: 512,
                freezeStaticMatrices: false,
            });

            const groundedModel = groundModelToFloor(model);
            if (!groundedModel) {
                disposeObject3DResources(model);
                throw new Error("No renderable printer geometry.");
            }

            groundedModel.traverse((node) => {
                if (node !== groundedModel) {
                    node.updateMatrix();
                    node.matrixAutoUpdate = false;
                }
            });

            preparedModelCache.set(modelURL, groundedModel);
            trimPreparedCache(modelURL);
            return groundedModel;
        })
        .finally(() => {
            inFlightModelLoads.delete(modelURL);
        });

    inFlightModelLoads.set(modelURL, loadPromise);
    return loadPromise;
}

const WebXRPlacement = forwardRef(function WebXRPlacement(
    {
        modelURL,
        standalone = false,
        headless = false,
        onSessionStarted,
        onSessionEnded,
        onSupportDetected,
        onPhaseChange,
        onError,
        launchLabel = "Place in AR",
        launchButtonClassName = "",
    },
    ref
) {
    const overlayRef = useRef(null);
    const sessionRef = useRef(null);
    const placementRef = useRef(null);
    const startingRef = useRef(false);
    const cancelStartupRef = useRef(false);
    const mountedRef = useRef(false);
    const userExitedRef = useRef(false);
    const touchRotateStartXRef = useRef(null);
    const onSessionStartedRef = useRef(onSessionStarted);
    const onSessionEndedRef = useRef(onSessionEnded);
    const onSupportDetectedRef = useRef(onSupportDetected);
    const onPhaseChangeRef = useRef(onPhaseChange);
    const onErrorRef = useRef(onError);
    const [supported, setSupported] = useState(false);
    const [phase, setPhase] = useState("idle");
    const [error, setError] = useState("");
    const [repositionError, setRepositionError] = useState("");
    const [isRepositioning, setIsRepositioning] = useState(false);

    useEffect(() => {
        onSessionStartedRef.current = onSessionStarted;
    }, [onSessionStarted]);

    useEffect(() => {
        onSessionEndedRef.current = onSessionEnded;
    }, [onSessionEnded]);

    useEffect(() => {
        onSupportDetectedRef.current = onSupportDetected;
    }, [onSupportDetected]);

    useEffect(() => {
        onPhaseChangeRef.current = onPhaseChange;
        onPhaseChange?.(phase);
    }, [onPhaseChange, phase]);

    useEffect(() => {
        onErrorRef.current = onError;
    }, [onError]);

    useEffect(() => {
        mountedRef.current = true;
        let cancelled = false;

        if (window.isSecureContext && navigator.xr?.isSessionSupported) {
            navigator.xr
                .isSessionSupported("immersive-ar")
                .then((result) => {
                    if (!cancelled) {
                        setSupported(result);
                        onSupportDetectedRef.current?.(result);
                    }
                })
                .catch(() => {
                    if (!cancelled) onSupportDetectedRef.current?.(false);
                });
        } else {
            onSupportDetectedRef.current?.(false);
        }

        return () => {
            cancelled = true;
            mountedRef.current = false;
            sessionRef.current?.end().catch(() => { });
        };
    }, []);

    // Preload and optimize configured GLB before user taps Launch AR Experience.
    useEffect(() => {
        if (!modelURL) return;
        const isBlob = modelURL.startsWith("blob:");
        if (isBlob) {
            retainExportedBlobURL(modelURL);
        }
        if (supported) {
            void loadAndPrepareXRModel(modelURL).catch(() => { });
        }
        return () => {
            if (isBlob) {
                releaseExportedBlobURL(modelURL);
            }
        };
    }, [supported, modelURL]);

    const start = useCallback(async () => {
        if (startingRef.current || sessionRef.current) return false;
        startingRef.current = true;
        cancelStartupRef.current = false;
        setError("");
        setRepositionError("");
        setPhase("starting");

        const activeSessionModelURL = modelURL;
        retainActiveXRModel(activeSessionModelURL);
        const scene = new THREE.Scene();
        let session;
        let renderer;
        let viewerSpace = null;
        let hitSource = null;
        let guide = null;
        let light = null;
        let printer = null;
        let ended = false;
        let sessionStartedEmitted = false;
        let sessionEndedEmitted = false;

        function cancelHitSource() {
            if (hitSource) {
                try {
                    hitSource.cancel();
                } catch {
                    // Ignore already-canceled hitSource
                }
                hitSource = null;
            }
        }

        function cleanup() {
            if (ended) return;
            ended = true;
            cancelHitSource();
            renderer?.setAnimationLoop(null);
            if (printer) {
                scene.remove(printer);
                printer.clear();
                printer = null;
            }
            if (guide) {
                scene.remove(guide);
                guide.geometry?.dispose();
                guide.material?.dispose();
                guide = null;
            }
            if (light) {
                scene.remove(light);
                light.dispose?.();
                light = null;
            }
            renderer?.renderLists?.dispose?.();
            renderer?.dispose();
            sessionRef.current = null;
            placementRef.current = null;
            touchRotateStartXRef.current = null;
            userExitedRef.current = false;
            releaseActiveXRModel(activeSessionModelURL);
            if (mountedRef.current) {
                setRepositionError("");
                setPhase("idle");
            }
            if (sessionStartedEmitted && !sessionEndedEmitted) {
                sessionEndedEmitted = true;
                onSessionEndedRef.current?.();
            }
        }

        const sessionPromise = navigator.xr.requestSession("immersive-ar", {
            requiredFeatures: ["local-floor", "hit-test", "dom-overlay"],
            domOverlay: { root: overlayRef.current },
        });
        const modelPromise = loadAndPrepareXRModel(modelURL);
        modelPromise.catch(() => {});

        try {
            session = await sessionPromise;
            sessionRef.current = session;
            session.addEventListener("end", cleanup, { once: true });

            if (!mountedRef.current || cancelStartupRef.current) {
                await session.end().catch(() => {});
                cleanup();
                return false;
            }

            const preparedTemplate = await modelPromise;
            if (ended || !mountedRef.current || cancelStartupRef.current) {
                await session.end().catch(() => {});
                cleanup();
                return false;
            }

            renderer = new THREE.WebGLRenderer({
                alpha: true,
                antialias: false,
                powerPreference: "high-performance",
                depth: true,
                stencil: false,
            });
            renderer.setPixelRatio(
                Math.min(window.devicePixelRatio || 1, MAX_XR_PIXEL_RATIO)
            );
            renderer.shadowMap.enabled = false;
            renderer.xr.enabled = true;
            renderer.xr.setReferenceSpaceType("local-floor");
            await renderer.xr.setSession(session);
            if (ended || !mountedRef.current || cancelStartupRef.current) {
                await session.end().catch(() => {});
                cleanup();
                return false;
            }

            viewerSpace = await session.requestReferenceSpace("viewer");
            if (ended || !mountedRef.current || cancelStartupRef.current) {
                await session.end().catch(() => {});
                cleanup();
                return false;
            }

            hitSource = await session.requestHitTestSource({ space: viewerSpace });
            if (ended || !mountedRef.current || cancelStartupRef.current) {
                cancelHitSource();
                await session.end().catch(() => {});
                cleanup();
                return false;
            }

            const modelInstance = preparedTemplate.clone(true);
            printer = new THREE.Group();
            printer.add(modelInstance);
            printer.visible = false;

            guide = new THREE.Mesh(
                new THREE.RingGeometry(0.14, 0.16, 24),
                new THREE.MeshBasicMaterial({ color: 0xd71920, depthWrite: false })
            );
            guide.rotation.x = -Math.PI / 2;
            guide.visible = false;

            light = new THREE.HemisphereLight(0xffffff, 0x666666, 2);
            scene.add(printer, guide, light);

            const ensureHitSource = async () => {
                if (ended || !session || !viewerSpace) return false;
                if (hitSource) return true;
                try {
                    hitSource = await session.requestHitTestSource({
                        space: viewerSpace,
                    });
                    return Boolean(hitSource);
                } catch {
                    return false;
                }
            };

            if (!sessionStartedEmitted) {
                sessionStartedEmitted = true;
                onSessionStartedRef.current?.();
            }
            setPhase("scanning");

            const camera = new THREE.PerspectiveCamera();
            const hitOrientation = new THREE.Quaternion();
            const hitUp = new THREE.Vector3();
            const targetGuidePos = new THREE.Vector3();
            const targetFloorPos = new THREE.Vector3();
            let lastPhase = "scanning";
            let lastValidHit = false;

            placementRef.current = {
                printer,
                guide,
                targetFloorPos,
                resetScan: () => {
                    lastValidHit = false;
                    lastPhase = "scanning";
                    guide.visible = false;
                },
                onPlaced: cancelHitSource,
                onReposition: ensureHitSource,
            };

            renderer.setAnimationLoop((_time, frame) => {
                if (frame && !printer.visible && hitSource) {
                    const space = renderer.xr.getReferenceSpace();
                    const hitResults = space ? frame.getHitTestResults(hitSource) : null;

                    let nextValidHit = false;
                    if (hitResults && space) {
                        for (const hit of hitResults) {
                            const pose = hit.getPose(space);
                            if (!pose) continue;
                            const { position, orientation: rotation } = pose.transform;
                            hitOrientation.set(rotation.x, rotation.y, rotation.z, rotation.w);
                            hitUp.set(0, 1, 0).applyQuaternion(hitOrientation);

                            // Require nearly horizontal upward floor surface near local-floor y = 0.
                            if (
                                hitUp.y > 0.92 &&
                                position.y >= -0.4 &&
                                position.y <= 0.25
                            ) {
                                targetFloorPos.set(position.x, position.y, position.z);
                                targetGuidePos.set(position.x, position.y + 0.003, position.z);
                                if (lastValidHit) {
                                    guide.position.x = THREE.MathUtils.lerp(
                                        guide.position.x,
                                        targetGuidePos.x,
                                        0.45
                                    );
                                    guide.position.z = THREE.MathUtils.lerp(
                                        guide.position.z,
                                        targetGuidePos.z,
                                        0.45
                                    );
                                    guide.position.y = targetGuidePos.y;
                                } else {
                                    guide.position.copy(targetGuidePos);
                                }
                                nextValidHit = true;
                                break;
                            }
                        }
                    }

                    guide.visible = nextValidHit;
                    lastValidHit = nextValidHit;

                    const nextPhase = nextValidHit ? "ready" : "scanning";
                    if (nextPhase !== lastPhase) {
                        lastPhase = nextPhase;
                        setPhase(nextPhase);
                    }
                } else if (printer.visible) {
                    lastPhase = "placed";
                    lastValidHit = false;
                }

                renderer.render(scene, camera);
            });
            return true;
        } catch {
            if (session && !ended) await session.end().catch(() => { });
            const wasCanceled = cancelStartupRef.current;
            cleanup();
            if (mountedRef.current && !wasCanceled) {
                const message = "In-browser AR couldn’t start on this device.";
                setError(message);
                onErrorRef.current?.(message);
            }
            return false;
        } finally {
            startingRef.current = false;
        }
    }, [modelURL]);

    function place() {
        const placement = placementRef.current;
        if (!placement?.guide.visible) return;
        const { printer, guide, targetFloorPos, onPlaced } = placement;

        printer.position.set(
            guide.position.x,
            targetFloorPos ? targetFloorPos.y : guide.position.y - 0.003,
            guide.position.z
        );
        printer.visible = true;
        guide.visible = false;
        setRepositionError("");
        onPlaced?.();
        setPhase("placed");
    }

    async function reposition() {
        const placement = placementRef.current;
        if (!placement || isRepositioning) return;
        setRepositionError("");
        setIsRepositioning(true);
        try {
            const ready = await placement.onReposition?.();
            if (!ready || placementRef.current !== placement) {
                if (mountedRef.current && placementRef.current === placement) {
                    placement.printer.visible = true;
                    setPhase("placed");
                    setRepositionError("Unable to restart floor scanning.");
                }
                return;
            }
            placement.printer.visible = false;
            placement.resetScan?.();
            setPhase("scanning");
        } finally {
            if (mountedRef.current) {
                setIsRepositioning(false);
            }
        }
    }

    function rotate() {
        placementRef.current?.printer.rotateY(Math.PI / 4);
    }

    function handleEndSession({ explicitExit = false } = {}) {
        userExitedRef.current = explicitExit;
        if (startingRef.current) {
            cancelStartupRef.current = true;
            if (!sessionRef.current && mountedRef.current) {
                setPhase("idle");
            }
        }
        sessionRef.current?.end().catch(() => { });
    }

    useImperativeHandle(
        ref,
        () => ({
            start: () => {
                userExitedRef.current = false;
                return start();
            },
            preload: () =>
                supported && modelURL
                    ? loadAndPrepareXRModel(modelURL).catch(() => null)
                    : Promise.resolve(null),
            end: () => handleEndSession({ explicitExit: standalone }),
            isSupported: supported,
            phase,
        }),
        [modelURL, phase, standalone, start, supported]
    );

    function handleOverlayTouchStart(event) {
        if (
            !standalone ||
            phase !== "placed" ||
            event.touches.length !== 1 ||
            event.target?.closest?.("button")
        ) {
            return;
        }
        touchRotateStartXRef.current = event.touches[0].clientX;
    }

    function handleOverlayTouchMove(event) {
        if (
            !standalone ||
            phase !== "placed" ||
            touchRotateStartXRef.current === null ||
            event.touches.length !== 1
        ) {
            return;
        }
        const currentX = event.touches[0].clientX;
        const deltaX = currentX - touchRotateStartXRef.current;
        touchRotateStartXRef.current = currentX;
        if (placementRef.current?.printer) {
            placementRef.current.printer.rotation.y += deltaX * 0.012;
        }
    }

    function handleOverlayTouchEnd() {
        touchRotateStartXRef.current = null;
    }

    if (!supported || !modelURL) return null;

    return (
        <>
            {!headless && (
                <>
                    <button
                        type="button"
                        className={launchButtonClassName || buttonClass}
                        onClick={() => {
                            userExitedRef.current = false;
                            void start();
                        }}
                        disabled={phase !== "idle"}
                    >
                        {phase === "starting" ? "Starting AR…" : launchLabel}
                    </button>
                    {error && (
                        <p role="alert" className="mt-2 text-sm text-red-700">
                            {error}
                        </p>
                    )}
                </>
            )}

            <div
                ref={overlayRef}
                onTouchStart={handleOverlayTouchStart}
                onTouchMove={handleOverlayTouchMove}
                onTouchEnd={handleOverlayTouchEnd}
                className={`fixed inset-0 z-50 bg-transparent ${
                    standalone && phase === "placed"
                        ? "pointer-events-auto"
                        : "pointer-events-none"
                }`}
                style={{ visibility: phase === "idle" ? "hidden" : "visible" }}
            >
                {standalone && (
                    <button
                        type="button"
                        aria-label="End AR session"
                        onClick={() => handleEndSession({ explicitExit: true })}
                        className="
                            pointer-events-auto fixed right-4 top-4 z-50
                            inline-flex h-11 w-11 items-center justify-center
                            rounded-full border border-white/25 bg-black/55 text-white
                            shadow-lg backdrop-blur-md transition-colors hover:bg-black/75
                            focus-visible:outline-2 focus-visible:outline-white
                        "
                    >
                        <X size={20} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                )}

                <div
                    className="pointer-events-auto fixed inset-x-0 bottom-6 flex flex-wrap justify-center gap-2 px-4"
                >
                    {(phase === "starting" || phase === "scanning") && (
                        <p role="status" className="rounded-full bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-md">
                            {phase === "starting"
                                ? "Loading configured printer…"
                                : "Point your camera at the floor and move slowly."}
                        </p>
                    )}
                    {phase === "ready" && (
                        <button type="button" className={buttonClass} onClick={place}>
                            Place printer
                        </button>
                    )}
                    {phase === "placed" && (
                        <>
                            {repositionError && (
                                <p
                                    role="alert"
                                    className="w-full text-center text-xs font-medium text-red-700"
                                >
                                    {repositionError}
                                </p>
                            )}
                            <button
                                type="button"
                                className={buttonClass}
                                onClick={rotate}
                            >
                                Rotate 45°
                            </button>
                            <button
                                type="button"
                                className={buttonClass}
                                disabled={isRepositioning}
                                onClick={() => void reposition()}
                            >
                                {isRepositioning
                                    ? "Starting scan…"
                                    : repositionError
                                      ? "Retry Reposition"
                                      : "Reposition"}
                            </button>
                        </>
                    )}
                    {!standalone && (
                        <button
                            type="button"
                            className={buttonClass}
                            onClick={() => handleEndSession({ explicitExit: false })}
                        >
                            Exit AR
                        </button>
                    )}
                </div>
            </div>
        </>
    );
});

export default WebXRPlacement;
