"use client";

import Button from "@/components/ui/Button";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ArrowLeft, LoaderCircle } from "lucide-react";

import Navigation from "@/components/layout/Navigation";
import BrandLogo from "@/components/layout/BrandLogo";
import ModelViewer from "./ModelViewer";
import ARQRCode from "./ARQRCode";
import WebXRPlacement from "./WebXRPlacement";

import { APP_CONFIG } from "@/config/appConfig";
import { getARPageURL } from "@/config/apiConfig";
import { getARConfiguration } from "@/services/arService";
import { useARSupport } from "@/hooks/useARSupport";
import { useShowroomStore } from "@/stores/useShowroomStore";
import { useConfigurationStore } from "@/stores/useConfigurationStore";

gsap.registerPlugin(useGSAP);

const DynamicARShowroomCanvas = dynamic(
    () => import("./ARShowroomCanvas"),
    { ssr: false }
);

const DynamicARShowroomBackground = dynamic(
    () => import("./ARShowroomCanvas").then((module) => module.ARShowroomBackground),
    { ssr: false }
);

function PhonePreview({ configuration }) {
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const onLoaded = useCallback(() => setReady(true), []);
    const onError = useCallback(() => setFailed(true), []);

    return (
        <section
            aria-label="Configured printer preview"
            className="relative isolate mx-auto aspect-[0.52] w-full max-w-[340px] overflow-hidden rounded-[3rem] border-[8px] border-[#151619] bg-[#e4e6eb] shadow-[0_0_0_2px_#777982,0_0_0_4px_#27282b,0_26px_30px_-18px_#252c43aa]"
        >
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-3 z-20 h-5 w-26 -translate-x-1/2 rounded-full bg-[#151619]" />
            <div className="absolute inset-0">
                {failed ? (
                    <ModelViewer
                        modelURL={configuration.modelURL}
                        iosURL={configuration.iosURL}
                        productName={configuration.productName}
                    />
                ) : (
                    <DynamicARShowroomCanvas
                        modelURL={configuration.modelURL}
                        onModelLoaded={onLoaded}
                        onModelError={onError}
                        phonePreview
                    />
                )}
            </div>
            {!ready && !failed && (
                <div role="status" className="pointer-events-none absolute inset-0 grid place-content-center gap-2 text-center text-sm text-slate-700">
                    <LoaderCircle className="mx-auto animate-spin text-red-600 motion-reduce:animate-none" size={24} />
                    Loading 3D preview…
                </div>
            )}
        </section>
    );
}

export default function ARViewer({ configurationId, configuredAppUrl = "", fontClassName = "" }) {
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
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
            const items = containerRef.current?.querySelectorAll("[data-ar-anim]");
            if (!items?.length) return;

            gsap.from(items, {
                opacity: 0,
                y: 12,
                duration: 0.45,
                stagger: 0.06,
                ease: "power2.out",
                clearProps: "opacity,transform",
            });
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
            className={`relative min-h-dvh w-full overflow-hidden bg-[#f3f4f6] ${fontClassName}`}
        >
            {device.isReady && !device.isMobile && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-linear-to-b from-[#dedfe2] via-[#e4e4e6] to-[#efeff1]"
                >
                    <DynamicARShowroomBackground />
                </div>
            )}

            {/* Common Showroom Header */}
            <header
                data-ar-anim="header"
                className="
                    pointer-events-none absolute inset-x-0 top-0 z-30
                    flex items-center justify-between gap-4
                    px-5 py-5 md:px-12 md:py-6
                "
            >
                <Link
                    href={APP_CONFIG.routes.home}
                    className="
                        pointer-events-auto select-none text-base font-bold
                        tracking-[-0.03em] text-[#24282e]
                        sm:text-lg md:text-[1.35rem]
                    "
                >
                    <BrandLogo />
                </Link>

                <div className="pointer-events-auto">
                    <Navigation />
                </div>
            </header>

            <Button
                data-ar-anim="back"
                icon={ArrowLeft}
                size="compact"
                onClick={handleBackToReview}
                className="absolute left-5 top-20 z-30 md:left-12"
            >
                Back
            </Button>

            {isPending ? (
                <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center gap-4">
                    <LoaderCircle size={36} className="animate-spin text-[#d71920]" />
                    <p className="text-sm font-medium text-gray-600">
                        Preparing AR experience...
                    </p>
                </div>
            ) : isError ? (
                <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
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
                    <Button onClick={() => refetch()}>
                        Try Again
                    </Button>
                </div>
            ) : device.isReady && device.isMobile ? (
                <section className="relative z-10 flex min-h-dvh flex-col px-5 pb-6 pt-32">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#d71920]">
                        Augmented Reality
                    </p>
                    <h1 className="mb-4 mt-2 text-2xl font-bold text-[#111827]">
                        {configuration.productName}
                    </h1>
                    <div className="relative min-h-[52dvh] flex-1 overflow-hidden rounded-[22px] border border-gray-100 bg-white shadow-lg">
                        <div className="absolute inset-0">
                            <ModelViewer
                                key={configuration.modelURL}
                                modelURL={configuration.modelURL}
                                iosURL={configuration.iosURL}
                                productName={configuration.productName}
                            />
                        </div>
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
                </section>
            ) : device.isReady ? (
                <div className="relative mx-auto grid min-h-dvh max-w-[1080px] items-center justify-center gap-12 px-6 pb-10 pt-36 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:gap-[clamp(2.5rem,7vw,8rem)] lg:px-8">
                    <section data-ar-anim aria-labelledby="ar-title" className="w-full max-w-[510px]">
                        <div className="mb-6 md:px-8">
                            <p className="text-sm font-bold uppercase tracking-[0.15em] text-[#d71920]">
                                Augmented Reality
                            </p>
                            <h1 id="ar-title" className="mt-3 text-[clamp(2.7rem,4.2vw,4.25rem)] font-extrabold leading-none tracking-tight text-[#101c30]">
                                View in AR
                            </h1>
                            <p className="mt-3 text-lg font-semibold text-[#555f73] md:text-xl">
                                {configuration.productId === APP_CONFIG.defaultProductId
                                    ? "Sharp BP-51C · BP-TU11"
                                    : configuration.productName}
                            </p>
                        </div>
                        <ARQRCode url={pageURL} />
                    </section>
                    <div data-ar-anim className="w-full">
                        <PhonePreview key={configuration.modelURL} configuration={configuration} />
                    </div>
                </div>
            ) : null}
        </main>
    );
}
