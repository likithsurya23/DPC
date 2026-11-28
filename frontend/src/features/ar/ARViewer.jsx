"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import WebXRPlacement from "./WebXRPlacement";

import Navigation from "@/components/layout/Navigation";
import BrandLogo from "@/components/layout/BrandLogo";
import ModelViewer from "./ModelViewer";
import ARQRCode from "./ARQRCode";

import { APP_CONFIG } from "@/config/appConfig";
import { getARPageURL } from "@/config/apiConfig";
import { getARConfiguration } from "@/services/arService";
import { useARSupport } from "@/hooks/useARSupport";
import { useShowroomStore } from "@/stores/useShowroomStore";
import { useConfigurationStore } from "@/stores/useConfigurationStore";

gsap.registerPlugin(useGSAP);

const DesktopShowroomPreview = dynamic(() => import("./ARShowroomCanvas"), {
    ssr: false,
});

function DesktopPhoneModel({ modelURL }) {
    const [status, setStatus] = useState("loading");

    const handleLoaded = useCallback(() => setStatus("ready"), []);
    const handleError = useCallback(() => setStatus("error"), []);

    return (
        <div className="absolute inset-0 bg-[#f3f4f6]">
            {status !== "error" && (
                <div className="absolute inset-0">
                    <DesktopShowroomPreview
                        modelURL={modelURL}
                        onModelLoaded={handleLoaded}
                        onModelError={handleError}
                    />
                </div>
            )}

            {status !== "ready" && (
                <div
                    role={status === "error" ? "alert" : "status"}
                    className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-gray-600"
                >
                    {status === "error"
                        ? "Unable to load the configured printer."
                        : "Loading 3D preview…"}
                </div>
            )}
        </div>
    );
}

export default function ARViewer({
    configurationId,
    configuredAppUrl = "",
    fontClassName = "",
}) {
    const router = useRouter();
    const containerRef = useRef(null);
    const device = useARSupport();

    const {
        data: configuration,
        isPending,
        isError,
        error,
        refetch,
    } = useQuery({
        queryKey: ["ar-configuration", configurationId],
        queryFn: ({ signal }) => getARConfiguration(configurationId, { signal }),
        retry: 1,
    });

    const pageURL = getARPageURL(configurationId, configuredAppUrl);

    const handleBackToReview = useCallback(() => {
        const targetProductId =
            configuration?.productId || APP_CONFIG.defaultProductId;
        const currentConfigState = useConfigurationStore.getState();

        useShowroomStore.setState({
            mode: "product",
            selectedProduct: targetProductId,
            isTransitioning: false,
            autoRotate: false,
            cameraCommand: null,
        });

        useConfigurationStore.setState({
            productId: currentConfigState.productId || targetProductId,
            isConfiguratorOpen: false,
            isSummaryOpen: true,
        });

        router.push(APP_CONFIG.routes.showroom);
    }, [configuration?.productId, router]);

    useGSAP(
        () => {
            const root = containerRef.current;

            if (
                !root ||
                window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ) {
                return;
            }

            const elements = root.querySelectorAll("[data-ar-anim]");

            if (elements.length === 0) return;

            gsap.fromTo(
                elements,
                { autoAlpha: 0, y: 10 },
                {
                    autoAlpha: 1,
                    y: 0,
                    duration: 0.45,
                    stagger: 0.06,
                    ease: "power2.out",
                    clearProps: "opacity,visibility,transform",
                }
            );
        },
        {
            scope: containerRef,
            dependencies: [isPending, isError, device.isReady, device.isMobile],
            revertOnUpdate: true,
        }
    );
    return (
        <main
            ref={containerRef}
            className={`
                relative h-dvh w-full overflow-hidden
                bg-[#f3f4f6]
                ${fontClassName}
            `}
        >
            {device.isReady && !device.isMobile && (
                <div aria-hidden="true" className="ar-preview-background">
                    <div className="ar-preview-glow" />
                </div>
            )}
            {/* Common Showroom Header */}
            <header
                data-ar-anim="header"
                className="
                    pointer-events-auto absolute inset-x-0 top-0 z-30
                    flex items-center justify-between gap-4
                    px-5 py-5 md:px-12 md:py-6
                "
            >
                <Link
                    href={APP_CONFIG.routes.home}
                    className="
                        select-none text-base font-bold
                        tracking-[-0.03em] text-[#24282e]
                        sm:text-lg md:text-[1.35rem]
                    "
                >
                    <BrandLogo />
                </Link>

                <Navigation />
            </header>

            {/* Back to Review Pill */}
            <button
                data-ar-anim="back"
                type="button"
                onClick={handleBackToReview}
                className="
                    pointer-events-auto absolute
                    left-5 top-20 z-20
                    flex items-center gap-2
                    rounded-full border border-gray-100
                    bg-white/95 px-4 py-2
                    text-xs font-medium text-gray-700
                    shadow-[0_6px_18px_rgba(15,23,42,0.08)]
                    transition-colors hover:bg-gray-50
                    md:left-12
                "
            >
                <ArrowLeft size={14} strokeWidth={2} />
                <span>Back to Review</span>
            </button>

            {isPending ? (
                <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4">
                    <LoaderCircle size={36} className="animate-spin text-[#d71920]" />
                    <p className="text-sm font-medium text-gray-600">
                        Preparing AR experience...
                    </p>
                </div>
            ) : isError ? (
                <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
                    <h2 className="text-xl font-bold text-[#152336]">
                        Unable to load configuration
                    </h2>
                    <p className="max-w-sm text-sm text-gray-500">
                        Check your backend connection or verify that the AR configuration exists.
                    </p>
                    {error?.message ? (
                        <p className="max-w-md rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                            {error.message}
                        </p>
                    ) : null}
                    <button
                        type="button"
                        onClick={() => refetch()}
                        className="rounded-full bg-[#e01920] px-6 py-3 text-sm font-medium text-white shadow-[0_10px_24px_-6px_rgba(224,25,32,0.5)] hover:bg-[#c81218]"
                    >
                        Try Again
                    </button>
                </div>
            ) : (
                <>
                    {/* Left AR Title Block matching reference */}
                    <section
                        className="
                            pointer-events-none absolute
                            left-5 top-32 z-20
                            max-w-md md:left-12 md:top-32
                        "
                    >
                        <p
                            data-ar-anim="eyebrow"
                            className="text-xs font-bold uppercase tracking-[0.12em] text-[#d71920]"
                        >
                            AUGMENTED REALITY
                        </p>

                        <h1
                            data-ar-anim="title"
                            className="mt-2 text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl md:text-[2.1rem]"
                        >
                            {configuration.productName}
                        </h1>

                        <p
                            data-ar-anim="subtitle"
                            className="mt-1.5 text-sm text-gray-500"
                        >
                            Experience the printer in your own space.
                        </p>
                    </section>

                    {/* Mobile View: Native ModelViewer with AR launch button */}
                    {device.isReady && device.isMobile && (
                        <div className="relative z-10 flex h-full flex-col px-5 pb-6 pt-56">
                            <div className="min-h-0 flex-1 overflow-hidden rounded-[22px] border border-gray-100 bg-white/95 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
                                <ModelViewer
                                    key={configuration.modelURL}
                                    modelURL={configuration.modelURL}
                                    iosURL={configuration.iosURL}
                                    productName={configuration.productName}
                                />
                            </div>
                            <div className="mt-3 text-center">
                                <WebXRPlacement
                                    key={configuration.modelURL}
                                    modelURL={configuration.modelURL}
                                />
                            </div>

                            {!device.isSecureContext && (
                                <p className="mt-3 rounded-xl bg-amber-50 p-3 text-center text-xs text-amber-700">
                                    A secure HTTPS connection is required for browser-based WebXR AR.
                                </p>
                            )}
                        </div>
                    )}

                    {/* Desktop/Tablet View: Model loading state & fallback notice + Right QR Panel */}
                    {device.isReady && !device.isMobile && (
                        <section className="absolute inset-x-0 bottom-0 top-32 overflow-y-auto px-5 pb-8 md:px-12">
                            <div className="mx-auto grid min-h-full max-w-6xl items-center gap-8 md:grid-cols-[1fr_1fr] xl:grid-cols-[0.85fr_1fr_1fr]">
                                <div className="md:col-span-2 xl:col-span-1">
                                </div>

                                <aside
                                    data-ar-anim="qr"
                                    aria-label="Mobile AR QR code"
                                    className="w-full max-w-sm justify-self-center rounded-[22px] border border-gray-200 bg-white p-6 shadow-lg"
                                >
                                    <ARQRCode url={pageURL} />
                                </aside>

                                <figure className="w-full max-w-[284px] justify-self-center">
                                    <div className="relative aspect-[9/17] overflow-hidden rounded-[32px] border-[7px] border-[#252a32] bg-white shadow-xl">
                                        <div className="pointer-events-none absolute left-1/2 top-2 z-10 h-3 w-20 -translate-x-1/2 rounded-full bg-[#252a32]" />

                                        <DesktopPhoneModel
                                            key={configuration.modelURL}
                                            modelURL={configuration.modelURL}
                                        />
                                    </div>
                                    <figcaption className="mt-3 text-center text-xs text-gray-500">
                                        Configured printer preview
                                    </figcaption>
                                </figure>
                            </div>
                        </section>
                    )}

                </>
            )}
        </main>
    );
}
