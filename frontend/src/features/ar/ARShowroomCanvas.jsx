"use client";

import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";

import Lighting from "@/components/three/Lighting";
import ProductStudioLighting from "@/components/three/ProductStudioLighting";
import IsolatedLightingRenderer from "@/components/three/IsolatedLightingRenderer";
import ShowroomEnvironment from "@/features/showroom/ShowroomEnvironment";
import { SHOWROOM_CONFIG } from "@/config/showroomConfig";
import { PRODUCT_LAYER, prepareModel, setObjectLayer } from "@/utils/modelUtils";

class PreviewErrorBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidCatch(error) {
        console.error("AR 3D preview error:", error);
        this.props.onError?.();
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

function Printer({ modelURL, onMeasure, onLoaded }) {
    const { scene } = useGLTF(modelURL);

    const { assembly, size } = useMemo(() => {
        const { model } = prepareModel(scene);
        const bounds = new THREE.Box3().setFromObject(model, true);

        if (bounds.isEmpty()) {
            throw new Error("The configured printer has no renderable geometry.");
        }

        const center = bounds.getCenter(new THREE.Vector3());
        const assembly = new THREE.Group();

        // The shared showroom podium's top surface is at world y = 0.
        assembly.position.set(-center.x, -bounds.min.y, -center.z);
        assembly.add(model);
        setObjectLayer(assembly, PRODUCT_LAYER);

        return { assembly, size: bounds.getSize(new THREE.Vector3()) };
    }, [scene]);

    useLayoutEffect(() => {
        onMeasure(size);
    }, [onMeasure, size]);

    useEffect(() => {
        onLoaded?.();
    }, [onLoaded]);

    return (
        <group rotation={[0, Math.PI, 0]}>
            <primitive object={assembly} dispose={null} />
        </group>
    );
}

function PreviewCamera({ modelSize, phonePreview }) {
    const controlsRef = useRef(null);
    const { camera, size } = useThree();
    const { width, height } = size;

    const framing = useMemo(() => {
        if (!modelSize || width <= 0 || height <= 0) return null;

        const target = new THREE.Vector3(0, modelSize.y * 0.42, 0);
        const halfVerticalFov = THREE.MathUtils.degToRad(camera.fov / 2);
        const halfHorizontalFov = Math.atan(Math.tan(halfVerticalFov) * width / height);
        const halfFov = Math.min(halfVerticalFov, halfHorizontalFov);

        const distance = (modelSize.length() * 0.68) / Math.sin(halfFov);
        const position = new THREE.Vector3(1.15, 0.85, 2.72)
            .normalize()
            .multiplyScalar(distance)
            .add(target);

        return { distance, position, target };
    }, [camera.fov, height, modelSize, width]);

    useLayoutEffect(() => {
        if (!framing) return;

        camera.position.copy(framing.position);
        camera.lookAt(framing.target);

        const controls = controlsRef.current;
        if (controls) {
            controls.target.copy(framing.target);
            controls.update();
        }
    }, [camera, framing]);

    return (
        <OrbitControls
            ref={controlsRef}
            makeDefault
            target={framing?.target}
            enabled={Boolean(framing)}
            enablePan={false}
            enableZoom={!phonePreview}
            enableDamping
            minDistance={SHOWROOM_CONFIG.camera.minDistance}
            maxDistance={Math.max(
                SHOWROOM_CONFIG.camera.maxDistance,
                (framing?.distance ?? 0) * 1.5
            )}
            minPolarAngle={phonePreview ? Math.PI / 4 : SHOWROOM_CONFIG.camera.minPolarAngle}
            maxPolarAngle={phonePreview ? Math.PI / 2 : SHOWROOM_CONFIG.camera.maxPolarAngle}
        />
    );
}

function PreviewUnavailable({ onError }) {
    useEffect(() => {
        onError?.();
    }, [onError]);

    return null;
}

export default function ARShowroomCanvas({ modelURL, onModelLoaded, onModelError, phonePreview = false }) {
    const [modelSize, setModelSize] = useState(null);
    const { camera } = SHOWROOM_CONFIG;

    return (
        <PreviewErrorBoundary onError={onModelError}>
            <Canvas
                dpr={[1, 1.5]}
                shadows="percentage"
                camera={{
                    position: [1.45, 1.38, 3.45],
                    fov: camera.fov,
                    near: camera.near,
                    far: camera.far,
                }}
                gl={{
                    antialias: true,
                    alpha: false,
                    toneMapping: THREE.ACESFilmicToneMapping,
                    toneMappingExposure: 1,
                }}
                fallback={<PreviewUnavailable onError={onModelError} />}
            >
                <Lighting />
                <ProductStudioLighting position={[0, 0, 0]} />
                <IsolatedLightingRenderer />
                <PreviewCamera modelSize={modelSize} phonePreview={phonePreview} />

                <Suspense fallback={null}>
                    <ShowroomEnvironment
                        isExpandedPlatform={(modelSize?.x ?? 0) > 0.85}
                        studioPreview={phonePreview}
                    />
                </Suspense>

                {modelURL && (
                    <Suspense fallback={null}>
                        <Printer
                            modelURL={modelURL}
                            onMeasure={setModelSize}
                            onLoaded={onModelLoaded}
                        />
                    </Suspense>
                )}
            </Canvas>
        </PreviewErrorBoundary>
    );
}

export function ARShowroomBackground() {
    const { fov, near, far, presets } = SHOWROOM_CONFIG.camera;
    const { position, target } = presets.showroom;

    return (
        <PreviewErrorBoundary>
            <Canvas
                frameloop="demand"
                dpr={1}
                camera={{ position, fov, near, far }}
                onCreated={({ camera }) => camera.lookAt(...target)}
                fallback={null}
            >
                <Lighting />
                <ShowroomEnvironment showPlatform={false} showBackdrop={false} />
            </Canvas>
        </PreviewErrorBoundary>
    );
}
