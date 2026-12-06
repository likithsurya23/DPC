"use client";

import { Component, Suspense, useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { Html, useGLTF } from "@react-three/drei";

import Button from "@/components/ui/Button";
import ProductViewer from "@/features/product/ProductViewer";
import { useConfiguration } from "@/hooks/useConfiguration";
import { useProducts } from "@/hooks/useProducts";
import { useShowroomStore } from "@/stores/useShowroomStore";

import Lighting from "@/components/three/Lighting";
import ProductStudioLighting from "@/components/three/ProductStudioLighting";
import IsolatedLightingRenderer from "@/components/three/IsolatedLightingRenderer";
import CameraControls from "@/components/three/CameraControls";
import SceneLoader from "@/components/three/SceneLoader";

import ShowroomEnvironment from "./ShowroomEnvironment";

const MAX_AUTO_RETRIES = 2;
const RETRY_DELAYS_MS = [800, 1600];

class ModelErrorBoundary extends Component {
    state = {
        hasError: false,
        retryCount: 0,
        isAutoRetrying: false,
    };

    retryTimerId = null;

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error) {
        console.error("Product loading failed:", error?.message || error, {
            modelURLs: this.props.modelURLs,
            attempt: this.state.retryCount + 1,
        });

        if (this.state.retryCount < MAX_AUTO_RETRIES) {
            this.scheduleAutoRetry();
        }
    }

    componentDidUpdate(previousProps) {
        if (previousProps.modelSelectionKey !== this.props.modelSelectionKey) {
            this.clearRetryTimer();
            if (
                this.state.hasError ||
                this.state.retryCount > 0 ||
                this.state.isAutoRetrying
            ) {
                this.setState({
                    hasError: false,
                    retryCount: 0,
                    isAutoRetrying: false,
                });
            }
        }
    }

    componentWillUnmount() {
        this.clearRetryTimer();
    }

    clearRetryTimer() {
        if (this.retryTimerId !== null) {
            clearTimeout(this.retryTimerId);
            this.retryTimerId = null;
        }
    }

    scheduleAutoRetry() {
        this.clearRetryTimer();
        const delayMs =
            RETRY_DELAYS_MS[this.state.retryCount] ??
            RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];

        this.setState({ isAutoRetrying: true });

        this.retryTimerId = setTimeout(() => {
            this.retryTimerId = null;
            if (Array.isArray(this.props.modelURLs) && this.props.modelURLs.length) {
                useGLTF.clear(this.props.modelURLs);
            }
            this.setState((prev) => ({
                hasError: false,
                isAutoRetrying: false,
                retryCount: prev.retryCount + 1,
            }));
        }, delayMs);
    }

    retry = () => {
        this.clearRetryTimer();
        if (Array.isArray(this.props.modelURLs) && this.props.modelURLs.length) {
            useGLTF.clear(this.props.modelURLs);
        }
        this.setState({
            hasError: false,
            retryCount: 0,
            isAutoRetrying: false,
        });
    };

    render() {
        if (this.state.isAutoRetrying) {
            return null;
        }

        if (this.state.hasError) {
            return (
                <Html center>
                    <div className="w-64 rounded-xl bg-white p-5 text-center shadow-lg">
                        <p className="text-sm font-semibold">
                            Unable to load product
                        </p>

                        <p className="mt-2 text-xs text-gray-500">
                            Check the model availability and backend connection.
                        </p>

                        <Button
                            size="compact"
                            onClick={this.retry}
                            className="mt-4"
                        >
                            Retry Model
                        </Button>
                    </div>
                </Html>
            );
        }

        return this.props.children;
    }
}

function ProductStation({ product }) {
    const mode = useShowroomStore((state) => state.mode);
    const enterProduct = useShowroomStore((state) => state.enterProduct);
    const isTransitioning = useShowroomStore((state) => state.isTransitioning);

    const { selectedAccessoryModels } = useConfiguration(product.id);
    const configurationEnabled = mode === "product";

    const modelURLs = [
        product.modelURL,
        ...(configurationEnabled
            ? selectedAccessoryModels.map((part) => part.modelURL)
            : []),
    ];

    function selectProduct(event) {
        event.stopPropagation();

        if (mode === "showroom" && !isTransitioning) {
            enterProduct(product.id);
        }
    }

    return (
        <group position={[0, 0, 0]} onClick={selectProduct}>
            <ModelErrorBoundary
                modelURLs={modelURLs}
                modelSelectionKey={JSON.stringify(modelURLs)}
            >
                <ProductViewer
                    product={product}
                    configurationEnabled={configurationEnabled}
                />
            </ModelErrorBoundary>
        </group>
    );
}

function PreviewCaptureHandler() {
    const { gl, scene, camera } = useThree();

    useEffect(() => {
        const handleCapture = (event) => {
            const resolve = event?.detail?.resolve;
            if (typeof resolve !== "function") return;

            try {
                gl.render(scene, camera);
                const dataUrl = gl.domElement.toDataURL("image/jpeg", 0.92);
                resolve(dataUrl);
            } catch {
                resolve("");
            }
        };

        window.addEventListener("dpc:capture-preview", handleCapture);
        return () =>
            window.removeEventListener("dpc:capture-preview", handleCapture);
    }, [camera, gl, scene]);

    return null;
}

export default function ShowroomScene() {
    const { products, isLoading } = useProducts();

    const selectedProduct = useShowroomStore((state) => state.selectedProduct);
    const showBackdrop = useShowroomStore((state) => state.mode === "showroom");

    const activeProduct =
        products.find((product) => product.id === selectedProduct) || products[0];

    return (
        <>
            <Lighting />
            <ProductStudioLighting position={[0, 0, 0]} />
            <IsolatedLightingRenderer />
            <CameraControls />
            <PreviewCaptureHandler />

            <Suspense fallback={null}>
                <ShowroomEnvironment showBackdrop={showBackdrop} />
            </Suspense>

            {isLoading && <SceneLoader />}

            {activeProduct && (
                <ProductStation key={activeProduct.id} product={activeProduct} />
            )}

            {!isLoading && !activeProduct && (
                <Html center>
                    <div className="whitespace-nowrap rounded-xl bg-white px-5 py-4 text-sm text-gray-500 shadow-md">
                        No products available
                    </div>
                </Html>
            )}
        </>
    );
}