"use client";

import { useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";

import { APP_CONFIG } from "@/config/appConfig";
import { getAssetURL } from "@/config/apiConfig";
import { PRODUCT_LAYER, setObjectLayer } from "@/utils/modelUtils";

import { LANDING_SCENE_CONFIG } from "./landingConfig";

const LANDING_SHOWCASE_URL = getAssetURL(
    `${APP_CONFIG.api.assetsRoute}/models/products/Landing-Showcase-TU11.glb`
);

export default function PrinterModel({
    position = [0, 0, 0],
    printerScale = 1,
    registerSceneNodes,
    onLoaded,
}) {
    const printerGroupRef = useRef(null);
    const gltf = useGLTF(LANDING_SHOWCASE_URL);

    const model = useMemo(() => {
        const cloned = gltf.scene.clone(true);
        cloned.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        setObjectLayer(cloned, PRODUCT_LAYER);
        return cloned;
    }, [gltf.scene]);

    useEffect(() => {
        if (registerSceneNodes) {
            registerSceneNodes({ printerGroup: printerGroupRef.current });
        }
        if (onLoaded) {
            onLoaded();
        }
        return () => {
            if (registerSceneNodes) {
                registerSceneNodes({ printerGroup: null });
            }
        };
    }, [registerSceneNodes, onLoaded]);

    return (
        <group position={position}>
            <group
                ref={printerGroupRef}
                position={[0, 0, 0]}
                rotation={[0, LANDING_SCENE_CONFIG.printer.baseRotationY, 0]}
                scale={printerScale}
            >
                <primitive object={model} dispose={null} />
            </group>
        </group>
    );
}
