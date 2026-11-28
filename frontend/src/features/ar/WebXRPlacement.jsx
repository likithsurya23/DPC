"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const buttonClass =
    "rounded-full bg-[#d71920] px-5 py-3 text-sm font-semibold text-white " +
    "disabled:opacity-50";

export default function WebXRPlacement({ modelURL }) {
    const overlayRef = useRef(null);
    const sessionRef = useRef(null);
    const printerRef = useRef(null);
    const guideRef = useRef(null);
    const startingRef = useRef(false);
    const mountedRef = useRef(false);

    const [supported, setSupported] = useState(false);
    const [phase, setPhase] = useState("idle");
    const [error, setError] = useState("");

    useEffect(() => {
        mountedRef.current = true;

        if (window.isSecureContext && navigator.xr?.isSessionSupported) {
            navigator.xr.isSessionSupported("immersive-ar")
                .then((result) => {
                    if (mountedRef.current) setSupported(result);
                })
                .catch(() => { });
        }

        return () => {
            mountedRef.current = false;
            sessionRef.current?.end().catch(() => { });
        };
    }, []);

    async function start() {
        if (startingRef.current || sessionRef.current) return;
        startingRef.current = true;
        setError("");
        setPhase("starting");

        let session;
        let renderer;
        let hitSource;
        let ended = false;
        const scene = new THREE.Scene();

        const cleanup = () => {
            ended = true;
            hitSource?.cancel();
            renderer?.setAnimationLoop(null);
            renderer?.dispose();

            const textures = new Set();
            const materials = new Set();
            const geometries = new Set();
            scene.traverse((object) => {
                if (object.geometry) geometries.add(object.geometry);
                for (const material of [object.material].flat()) {
                    if (!material) continue;
                    materials.add(material);
                    for (const value of Object.values(material)) {
                        if (value?.isTexture) textures.add(value);
                    }
                }
            });
            textures.forEach((texture) => texture.dispose());
            materials.forEach((material) => material.dispose());
            geometries.forEach((geometry) => geometry.dispose());

            sessionRef.current = null;
            printerRef.current = null;
            guideRef.current = null;
            if (mountedRef.current) setPhase("idle");
        };

        try {
            // Request directly from the button tap to preserve user activation.
            session = await navigator.xr.requestSession("immersive-ar", {
                requiredFeatures: ["local-floor", "hit-test", "dom-overlay"],
                domOverlay: { root: overlayRef.current },
            });
            sessionRef.current = session;
            session.addEventListener("end", cleanup, { once: true });

            if (!mountedRef.current) {
                await session.end();
                return;
            }

            renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
            renderer.xr.enabled = true;
            renderer.xr.setReferenceSpaceType("local-floor");
            await renderer.xr.setSession(session);
            if (ended) return;

            const camera = new THREE.PerspectiveCamera();
            const viewerSpace = await session.requestReferenceSpace("viewer");
            hitSource = await session.requestHitTestSource({
                space: viewerSpace,
            });

            const { scene: model } = await new GLTFLoader().loadAsync(modelURL);
            const bounds = new THREE.Box3().setFromObject(model);
            const center = bounds.getCenter(new THREE.Vector3());

            const printer = new THREE.Group();
            // Center the floor pivot and preserve the GLB's original scale.
            model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
            printer.add(model);
            printer.visible = false;
            if (ended) {
                scene.add(printer);
                cleanup();
                return;
            }

            const guide = new THREE.Mesh(
                new THREE.RingGeometry(0.14, 0.16, 40),
                new THREE.MeshBasicMaterial({ color: 0xd71920 })
            );
            guide.rotation.x = -Math.PI / 2;
            guide.visible = false;
            scene.add(printer, guide, new THREE.HemisphereLight(0xffffff, 0x666666, 2));
            printerRef.current = printer;
            guideRef.current = guide;
            setPhase("scanning");

            const orientation = new THREE.Quaternion();
            const surfaceUp = new THREE.Vector3();
            let lastPhase = "scanning";

            renderer.setAnimationLoop((_time, frame) => {
                if (frame && !printer.visible) {
                    const space = renderer.xr.getReferenceSpace();
                    const pose = space
                        ? frame.getHitTestResults(hitSource)[0]?.getPose(space)
                        : null;

                    guide.visible = false;
                    if (pose) {
                        const { position, orientation: poseRotation } = pose.transform;
                        orientation.set(
                            poseRotation.x, poseRotation.y, poseRotation.z, poseRotation.w
                        );
                        surfaceUp.set(0, 1, 0).applyQuaternion(orientation);

                        // Accept upward-facing hits near the reported floor level.
                        if (surfaceUp.y > 0.9 && Math.abs(position.y) < 0.25) {
                            guide.position.set(position.x, position.y + 0.005, position.z);
                            guide.visible = true;
                        }
                    }

                    const nextPhase = guide.visible ? "ready" : "scanning";
                    if (nextPhase !== lastPhase) {
                        lastPhase = nextPhase;
                        setPhase(nextPhase);
                    }
                } else {
                    lastPhase = "placed";
                }
                renderer.render(scene, camera);
            });
        } catch {
            if (session && !ended) await session.end().catch(cleanup);
            if (mountedRef.current) {
                setPhase("idle");
                setError("In-browser AR couldn’t start. Try the standard AR option.");
            }
        } finally {
            startingRef.current = false;
        }
    }

    function place() {
        const printer = printerRef.current;
        const guide = guideRef.current;
        if (!printer || !guide?.visible) return;

        printer.position.copy(guide.position);
        printer.position.y -= 0.005;
        printer.visible = true;
        guide.visible = false;
        setPhase("placed");
    }

    function reposition() {
        if (!printerRef.current) return;
        printerRef.current.visible = false;
        setPhase("scanning");
    }

    if (!supported || !modelURL) return null;

    return (
        <>
            <button
                type="button"
                className={buttonClass}
                onClick={start}
                disabled={phase !== "idle"}
            >
                {phase === "starting" ? "Starting AR…" : "Place in AR"}
            </button>
            {error && <p role="alert">{error}</p>}

            <div
                ref={overlayRef}
                className="pointer-events-none fixed inset-0 z-50 bg-transparent"
                style={{ visibility: phase === "idle" ? "hidden" : "visible" }}
            >
                <div className="pointer-events-auto fixed inset-x-0 bottom-6 flex flex-wrap justify-center gap-2 px-4">
                    {(phase === "starting" || phase === "scanning") && (
                        <p role="status" className="rounded-full bg-white px-4 py-3 text-sm">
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
                            <button
                                type="button"
                                className={buttonClass}
                                onClick={() => {
                                    printerRef.current.rotation.y += Math.PI / 4;
                                }}
                            >
                                Rotate 45°
                            </button>
                            <button type="button" className={buttonClass} onClick={reposition}>
                                Reposition
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        className="rounded-full bg-white px-4 py-3 text-sm"
                        onClick={() => sessionRef.current?.end().catch(() => { })}
                    >
                        Exit AR
                    </button>
                </div>
            </div>
        </>
    );
}
