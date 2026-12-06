"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import {
    AlertCircle,
    Clock,
    LoaderCircle,
    Lock,
    RotateCcw,
    Smartphone,
    WifiOff,
    X,
} from "lucide-react";

import Button, { getButtonClassName } from "@/components/ui/Button";
import { getMobileARSessionURL, isLoopbackURL } from "@/config/apiConfig";
import { useARSupport } from "@/hooks/useARSupport";
import { claimStandaloneARSession } from "@/services/arService";

import ModelViewer from "./ModelViewer";

const DynamicARShowroomBackground = dynamic(
    () => import("./ARShowroomCanvas").then((module) => module.ARShowroomBackground),
    { ssr: false }
);

const SESSION_EXPIRED_HEADING = "Session Expired";
const SESSION_EXPIRED_MESSAGE =
    "Please scan a newly generated QR code from your configured product to start another AR experience.";

const closeButtonClass = `
    fixed right-4 top-4 z-40
    inline-flex h-11 w-11 items-center justify-center
    rounded-full border border-slate-200 bg-white/95 text-slate-700
    shadow-sm backdrop-blur-sm transition-colors
    hover:border-[#d71920]/40 hover:bg-red-50 hover:text-[#b8131a]
    focus-visible:outline-2 focus-visible:outline-[#d71920]
`;

function isSessionExpiredError(error) {
    return (
        error?.status === 410 ||
        error?.code === "QR_EXPIRED" ||
        error?.code === "SESSION_EXPIRED"
    );
}

function getErrorMeta(error) {
    if (isSessionExpiredError(error)) {
        return {
            icon: Clock,
            title: SESSION_EXPIRED_HEADING,
            message: SESSION_EXPIRED_MESSAGE,
            retryable: false,
        };
    }

    if (error?.code === "DEVICE_STORAGE_REQUIRED") {
        return {
            icon: AlertCircle,
            title: "Browser Storage Required",
            message:
                error?.message ||
                "Enable browser session storage before launching this AR session.",
            retryable: false,
        };
    }

    if (error?.code === "DEVICE_LIMIT_REACHED") {
        return {
            icon: Smartphone,
            title: "Device Limit Reached",
            message:
                error?.message ||
                "This QR session has reached the maximum number of mobile devices.",
            retryable: false,
        };
    }

    if (error?.code === "HTTPS_REQUIRED") {
        return {
            icon: Lock,
            title: "HTTPS Required",
            message:
                "A secure HTTPS connection is required for this AR experience.",
            retryable: false,
        };
    }

    if (error?.code === "INVALID_AR_LINK" || error?.status === 404) {
        return {
            icon: AlertCircle,
            title: "Invalid AR Link",
            message:
                "This AR link is missing, altered, or no longer recognized.",
            retryable: false,
        };
    }

    if (!error?.status) {
        return {
            icon: WifiOff,
            title: "Connection Error",
            message:
                "Unable to reach the AR server. Check your internet connection and tap Retry.",
            retryable: true,
        };
    }

    return {
        icon: AlertCircle,
        title: "Unable to Open AR Session",
        message:
            error?.message ||
            "The AR service encountered a temporary error. Please try again.",
        retryable: error.status >= 500,
    };
}

function StandaloneStatusScreen({
    icon: Icon,
    title,
    message,
    fontClassName = "",
    action = null,
}) {
    return (
        <main
            className={`fixed inset-0 flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-[#f3f4f6] px-6 text-center text-[#152336] ${fontClassName}`}
        >
            <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 bg-linear-to-b from-[#dedfe2] via-[#e4e4e6] to-[#efeff1]"
            >
                <DynamicARShowroomBackground />
            </div>

            <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-slate-100 bg-white/95 px-6 py-7 shadow-[0_20px_44px_-16px_rgba(15,23,42,0.18)] backdrop-blur-sm">
                <span className="inline-flex h-13 w-13 items-center justify-center rounded-full border border-red-100 bg-red-50 text-[#d71920]">
                    <Icon size={24} aria-hidden="true" />
                </span>
                <div className="space-y-2">
                    <h1 className="text-xl font-bold tracking-tight text-[#152336]">
                        {title}
                    </h1>
                    <p className="text-sm leading-relaxed text-gray-500">
                        {message}
                    </p>
                </div>
                {action}
            </div>
        </main>
    );
}

export default function StandaloneARViewer({
    token,
    configuredAppUrl = "",
    fontClassName = "",
}) {
    const device = useARSupport();
    const [viewerClosed, setViewerClosed] = useState(false);
    const [isTimedOut, setIsTimedOut] = useState(false);
    const [previewError, setPreviewError] = useState("");

    const normalizedToken = typeof token === "string" ? token.trim() : "";
    const isMobileDevice = device.isReady && device.isMobile;

    const isHttpsAllowed =
        !device.isReady ||
        (typeof window !== "undefined" &&
            device.isSecureContext &&
            (window.location.protocol === "https:" ||
                isLoopbackURL(window.location.href)));

    const httpsUpgradeUrl = (() => {
        if (!device.isReady || typeof window === "undefined" || isHttpsAllowed) {
            return "";
        }
        const envMobileUrl = getMobileARSessionURL(
            normalizedToken,
            configuredAppUrl
        );
        if (envMobileUrl.startsWith("https://")) {
            return envMobileUrl;
        }
        try {
            const parsed = new URL(window.location.href);
            parsed.protocol = "https:";
            return parsed.toString();
        } catch {
            return "";
        }
    })();

    const {
        data: configuration,
        isPending,
        isError,
        error,
        refetch,
    } = useQuery({
        queryKey: ["standalone-ar-session", normalizedToken],
        queryFn: ({ signal }) =>
            claimStandaloneARSession(normalizedToken, { signal }),
        enabled:
            Boolean(normalizedToken) &&
            isMobileDevice &&
            isHttpsAllowed &&
            !isTimedOut,
        retry: false,
        staleTime: Infinity,
        gcTime: Infinity,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });

    const targetExpiresAt =
        configuration?.syncedExpiresAt || configuration?.expiresAt || "";

    // Synchronize expiration across all connected devices at the shared 3-minute mark.
    useEffect(() => {
        if (!targetExpiresAt || isTimedOut) return;

        const targetEndMs = new Date(targetExpiresAt).getTime();
        if (!Number.isFinite(targetEndMs)) return;

        const checkExpiration = () => {
            if (Date.now() >= targetEndMs) {
                setIsTimedOut(true);
            }
        };

        const remainingMs = Math.max(0, targetEndMs - Date.now());
        const timeoutId = window.setTimeout(checkExpiration, remainingMs);

        const handleWake = () => {
            if (!document.visibilityState || document.visibilityState === "visible") {
                checkExpiration();
            }
        };

        window.addEventListener("focus", handleWake);
        document.addEventListener("visibilitychange", handleWake);

        return () => {
            window.clearTimeout(timeoutId);
            window.removeEventListener("focus", handleWake);
            document.removeEventListener("visibilitychange", handleWake);
        };
    }, [isTimedOut, targetExpiresAt]);

    const handleCloseViewer = useCallback(() => {
        setViewerClosed(true);
    }, []);

    const handleRelaunchViewer = useCallback(() => {
        if (targetExpiresAt) {
            const targetEndMs = new Date(targetExpiresAt).getTime();
            if (Number.isFinite(targetEndMs) && Date.now() >= targetEndMs) {
                setIsTimedOut(true);
                return;
            }
        }
        setPreviewError("");
        setViewerClosed(false);
    }, [targetExpiresAt]);

    const handleModelError = useCallback((message) => {
        setPreviewError(
            message || "Unable to load the configured 3D printer model."
        );
    }, []);

    if (isTimedOut || isSessionExpiredError(error)) {
        return (
            <StandaloneStatusScreen
                icon={Clock}
                title={SESSION_EXPIRED_HEADING}
                message={SESSION_EXPIRED_MESSAGE}
                fontClassName={fontClassName}
            />
        );
    }

    if (device.isReady && !device.isMobile) {
        return (
            <StandaloneStatusScreen
                icon={Smartphone}
                title="Mobile Device Required"
                message="This standalone AR experience is only available on mobile devices. Scan the QR code with your phone to launch AR."
                fontClassName={fontClassName}
            />
        );
    }

    if (!isHttpsAllowed) {
        return (
            <StandaloneStatusScreen
                icon={Lock}
                title="HTTPS Required"
                message="A secure HTTPS connection is required to run this mobile AR experience."
                fontClassName={fontClassName}
                action={
                    httpsUpgradeUrl ? (
                        <a
                            href={httpsUpgradeUrl}
                            className={getButtonClassName({
                                className: "mt-1 px-5 py-2.5 text-sm",
                            })}
                        >
                            Open over HTTPS
                        </a>
                    ) : null
                }
            />
        );
    }

    if (!device.isReady || isPending) {
        return (
            <main
                className={`fixed inset-0 flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-[#f3f4f6] px-6 text-center text-[#152336] ${fontClassName}`}
            >
                <div
                    aria-hidden="true"
                    className="pointer-events-none fixed inset-0 bg-linear-to-b from-[#dedfe2] via-[#e4e4e6] to-[#efeff1]"
                >
                    <DynamicARShowroomBackground />
                </div>

                <div className="relative z-10 w-full max-w-[260px] rounded-2xl border border-slate-100 bg-white px-6 py-5 text-center shadow-[0_20px_44px_-16px_rgba(15,23,42,0.18)]">
                    <LoaderCircle
                        size={32}
                        className="mx-auto mb-3 animate-spin text-[#d71920]"
                        aria-hidden="true"
                    />
                    <p className="text-sm font-semibold tracking-tight text-[#152336]">
                        Preparing your AR session…
                    </p>
                </div>
            </main>
        );
    }

    if (isError || !configuration) {
        const meta = getErrorMeta(error);
        return (
            <StandaloneStatusScreen
                icon={meta.icon}
                title={meta.title}
                message={meta.message}
                fontClassName={fontClassName}
                action={
                    meta.retryable ? (
                        <Button
                            icon={RotateCcw}
                            size="compact"
                            onClick={() => refetch()}
                        >
                            Retry
                        </Button>
                    ) : null
                }
            />
        );
    }

    if (viewerClosed) {
        return (
            <StandaloneStatusScreen
                icon={Smartphone}
                title="AR View Closed"
                message="Your QR session is still active. Tap below to relaunch the AR experience."
                fontClassName={fontClassName}
                action={
                    <Button
                        icon={RotateCcw}
                        size="compact"
                        onClick={handleRelaunchViewer}
                    >
                        Relaunch AR Experience
                    </Button>
                }
            />
        );
    }

    return (
        <main
            className={`fixed inset-0 h-dvh w-screen overflow-hidden bg-[#f3f4f6] text-[#152336] ${fontClassName}`}
        >
            <button
                type="button"
                aria-label="Close AR experience"
                onClick={handleCloseViewer}
                className={closeButtonClass}
            >
                <X size={20} strokeWidth={2.2} aria-hidden="true" />
            </button>

            <div className="pointer-events-none fixed left-4 top-4 z-30 max-w-[calc(100vw-5.5rem)] rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 shadow-sm backdrop-blur-sm">
                <p className="truncate text-xs font-semibold text-[#152336]">
                    {configuration.productName}
                    {configuration.accessoryIds?.length > 0
                        ? ` · ${configuration.accessoryIds.length} ${
                              configuration.accessoryIds.length === 1
                                  ? "accessory"
                                  : "accessories"
                          }`
                        : ""}
                </p>
            </div>

            <div className="absolute inset-0">
                <ModelViewer
                    modelURL={configuration.modelURL}
                    iosURL={configuration.iosURL}
                    productName={configuration.productName}
                    standalone
                    onModelError={handleModelError}
                />
            </div>

            {previewError && (
                <div
                    role="alert"
                    className="fixed inset-x-4 top-20 z-30 mx-auto max-w-sm rounded-xl border border-red-200 bg-red-50/95 px-4 py-3 text-center text-xs font-medium text-red-700 shadow-xs"
                >
                    {previewError}
                </div>
            )}
        </main>
    );
}
