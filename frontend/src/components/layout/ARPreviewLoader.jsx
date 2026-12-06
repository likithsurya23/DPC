"use client";

import { Suspense, useEffect } from "react";
import { Montserrat } from "next/font/google";
import { usePathname } from "next/navigation";

import { APP_CONFIG } from "@/config/appConfig";
import { useARLoaderStore } from "@/stores/useARLoaderStore";

const montserrat = Montserrat({
    subsets: ["latin"],
    weight: ["500", "600", "700"],
    display: "swap",
});

function ARLoaderRouteWatcher() {
    const pathname = usePathname();
    const active = useARLoaderStore((state) => state.active);
    const status = useARLoaderStore((state) => state.status);
    const targetConfigurationId = useARLoaderStore(
        (state) => state.targetConfigurationId
    );
    const dismiss = useARLoaderStore((state) => state.dismiss);

    useEffect(() => {
        if (!active) return;

        const targetArPath = targetConfigurationId
            ? `${APP_CONFIG.routes.ar}/${encodeURIComponent(targetConfigurationId)}`
            : null;
        const targetRawArPath = targetConfigurationId
            ? `${APP_CONFIG.routes.ar}/${targetConfigurationId}`
            : null;

        const isExpectedRoute =
            pathname === APP_CONFIG.routes.showroom ||
            (status === "loading-preview" &&
                (pathname === targetArPath ||
                    pathname === targetRawArPath ||
                    pathname.startsWith(`${APP_CONFIG.routes.ar}/`)));

        if (!isExpectedRoute) {
            dismiss();
        }
    }, [active, dismiss, pathname, status, targetConfigurationId]);

    useEffect(() => {
        if (!active) return;

        const handlePopState = () => {
            dismiss();
        };

        window.addEventListener("popstate", handlePopState);
        return () => window.removeEventListener("popstate", handlePopState);
    }, [active, dismiss]);

    return null;
}

export default function ARPreviewLoader() {
    const active = useARLoaderStore((state) => state.active);

    if (!active) {
        return null;
    }

    return (
        <>
            <Suspense fallback={null}>
                <ARLoaderRouteWatcher />
            </Suspense>

            <div
                role="status"
                aria-live="polite"
                aria-label="Preparing AR preview"
                className={`
                    fixed inset-0 z-50 flex items-center justify-center
                    bg-slate-950/35 px-4 backdrop-blur-[2px] select-none
                    ${montserrat.className}
                `}
            >
                <div
                    className="
                        w-full max-w-[260px] rounded-2xl border border-slate-100
                        bg-white px-6 py-5 text-center
                        shadow-[0_20px_44px_-16px_rgba(15,23,42,0.28)]
                    "
                >
                    <span
                        aria-hidden="true"
                        className="
                            mx-auto mb-3 block size-8 rounded-full
                            border-[3px] border-[#e5e7eb] border-t-[#d71920]
                            animate-spin motion-reduce:animate-none
                        "
                    />
                    <p className="text-sm font-semibold tracking-tight text-[#152336]">
                        Preparing AR preview…
                    </p>
                </div>
            </div>
        </>
    );
}
