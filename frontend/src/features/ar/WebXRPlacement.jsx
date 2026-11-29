"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { getButtonClassName } from "@/components/ui/Button";

const buttonClass = getButtonClassName({ size: "compact" });

function disposeScene(scene) {
    const resources = new Set();
    scene.traverse((object) => {
        if (object.geometry) resources.add(object.geometry);
        for (const material of [object.material].flat()) {
            if (!material) continue;
            resources.add(material);
            for (const value of Object.values(material)) {
                if (value?.isTexture) resources.add(value);
            }
        }
    });
    resources.forEach((resource) => resource.dispose());
}

export default function WebXRPlacement({ modelURL }) {
    const overlayRef = useRef(null);
    const sessionRef = useRef(null);
    const placementRef = useRef(null);
    const startingRef = useRef(false);
    const mountedRef = useRef(false);
    const [supported, setSupported] = useState(false);
    const [phase, setPhase] = useState("idle");
    const [error, setError] = useState("");

    useEffect(() => {
        mountedRef.current = true;
        let cancelled = false;

        if (window.isSecureContext && navigator.xr?.isSessionSupported) {
            navigator.xr.isSessionSupported("immersive-ar").then((result) => {
                if (!cancelled) setSupported(result);
            }).catch(() => { });
        }

        return () => {
            cancelled = true;
            mountedRef.current = false;
            sessionRef.current?.end().catch(() => { });
        };
    }, []);

    async function start() {
        if (startingRef.current || sessionRef.current) return;
        startingRef.current = true;
        setError("");
        setPhase("starting");

        const scene = new THREE.Scene();
        let session;
        let renderer;
        let hitSource;
        let ended = false;

        function cleanup() {
            if (ended) return;
            ended = true;
            hitSource?.cancel();
            renderer?.setAnimationLoop(null);
            renderer?.dispose();
            disposeScene(scene);
            sessionRef.current = null;
            placementRef.current = null;
            if (mountedRef.current) setPhase("idle");
        }

        try {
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

            const viewerSpace = await session.requestReferenceSpace("viewer");
            if (ended) return;
            hitSource = await session.requestHitTestSource({ space: viewerSpace });
            if (ended) {
                hitSource.cancel();
                return;
            }

            const { scene: model } = await new GLTFLoader().loadAsync(modelURL);
            if (ended) {
                disposeScene(model);
                return;
            }

            const bounds = new THREE.Box3().setFromObject(model);
            if (bounds.isEmpty()) {
                disposeScene(model);
                throw new Error("No renderable printer geometry.");
            }

            const center = bounds.getCenter(new THREE.Vector3());
            model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));

            const printer = new THREE.Group();
            printer.add(model);
            printer.visible = false;

            const guide = new THREE.Mesh(
                new THREE.RingGeometry(0.14, 0.16, 40),
                new THREE.MeshBasicMaterial({ color: 0xd71920 })
            );
            guide.rotation.x = -Math.PI / 2;
            guide.visible = false;
            scene.add(printer, guide, new THREE.HemisphereLight(0xffffff, 0x666666, 2));
            placementRef.current = { printer, guide };
            setPhase("scanning");

            const camera = new THREE.PerspectiveCamera();
            const orientation = new THREE.Quaternion();
            const up = new THREE.Vector3();
            let lastPhase = "scanning";

            renderer.setAnimationLoop((_time, frame) => {
                if (frame && !printer.visible) {
                    const space = renderer.xr.getReferenceSpace();
                    const pose = space
                        ? frame.getHitTestResults(hitSource)[0]?.getPose(space)
                        : null;

                    guide.visible = false;
                    if (pose) {
                        const { position, orientation: rotation } = pose.transform;
                        orientation.set(rotation.x, rotation.y, rotation.z, rotation.w);
                        up.set(0, 1, 0).applyQuaternion(orientation);

                        if (up.y > 0.9 && Math.abs(position.y) < 0.25) {
                            guide.position.set(position.x, position.y + 0.005, position.z);
                            guide.visible = true;
                        }
                    }

                    const nextPhase = guide.visible ? "ready" : "scanning";
                    if (nextPhase !== lastPhase) {
                        lastPhase = nextPhase;
                        setPhase(nextPhase);
                    }
                } else if (printer.visible) {
                    lastPhase = "placed";
                }
                renderer.render(scene, camera);
            });
        } catch {
            if (session && !ended) await session.end().catch(() => { });
            cleanup();
            if (mountedRef.current) {
                setError("In-browser AR couldn’t start. Try the standard AR option.");
            }
        } finally {
            startingRef.current = false;
        }
    }

    function place() {
        const placement = placementRef.current;
        if (!placement?.guide.visible) return;
        const { printer, guide } = placement;

        printer.position.copy(guide.position);
        printer.position.y -= 0.005;
        printer.visible = true;
        guide.visible = false;
        setPhase("placed");
    }

    function reposition() {
        const placement = placementRef.current;
        if (!placement) return;
        placement.printer.visible = false;
        setPhase("scanning");
    }

    function rotate() {
        placementRef.current?.printer.rotateY(Math.PI / 4);
    }

    if (!supported || !modelURL) return null;

    return (
        <>
            <button type="button" className={buttonClass} onClick={start} disabled={phase !== "idle"}>
                {phase === "starting" ? "Starting AR…" : "Place in AR"}
            </button>
            {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}

            <div
                ref={overlayRef}
                className="pointer-events-none fixed inset-0 z-50 bg-transparent"
                style={{ visibility: phase === "idle" ? "hidden" : "visible" }}
            >
                <div
                    className="pointer-events-auto fixed inset-x-0 bottom-6 flex flex-wrap justify-center gap-2 px-4"
                >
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
                                onClick={rotate}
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
                        className={buttonClass}
                        onClick={() => sessionRef.current?.end().catch(() => { })}
                    >
                        Exit AR
                    </button>
                </div>
            </div>
        </>
    );
}
