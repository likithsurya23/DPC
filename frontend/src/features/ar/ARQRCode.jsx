"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Clock, ExternalLink } from "lucide-react";

import { getButtonClassName } from "@/components/ui/Button";
import { isLoopbackURL } from "@/config/apiConfig";

function getRemainingSeconds(expiresAt) {
    if (!expiresAt) return 0;
    const ms = new Date(expiresAt).getTime() - Date.now();
    return Math.max(0, Math.ceil(ms / 1000));
}

function formatCountdown(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function ARQRCode({ url, expiresAt, onExpire, compact = false }) {
    const [remainingSeconds, setRemainingSeconds] = useState(() =>
        getRemainingSeconds(expiresAt)
    );
    const expiredCalledRef = useRef(false);
    const onExpireRef = useRef(onExpire);

    useEffect(() => {
        onExpireRef.current = onExpire;
    }, [onExpire]);

    useEffect(() => {
        expiredCalledRef.current = false;

        const tick = () => {
            const next = getRemainingSeconds(expiresAt);
            setRemainingSeconds(next);

            if (next <= 0 && !expiredCalledRef.current) {
                expiredCalledRef.current = true;
                onExpireRef.current?.();
            }
        };

        const frame = requestAnimationFrame(tick);
        const intervalId = window.setInterval(tick, 1000);

        return () => {
            cancelAnimationFrame(frame);
            window.clearInterval(intervalId);
        };
    }, [expiresAt]);

    if (remainingSeconds <= 0) {
        return null;
    }

    return (
        <div
            className={`flex w-full flex-col items-center ${
                compact ? "gap-3" : "md:gap-[clamp(16px,1.8dvh,22px)]"
            }`}
        >
            <div
                className={`flex w-full flex-col items-center ${
                    compact
                        ? ""
                        : "md:max-w-[min(100%,max(220px,calc((100dvh-28rem)*1.55)))]"
                }`}
            >
                <div
                    className={`relative w-full rounded-xl border border-[#4d4e53] bg-linear-to-b from-[#383940] to-[#141519] shadow-[0_10px_22px_-12px_#111827aa,inset_0_1px_2px_#ffffff70] ${
                        compact
                            ? "p-2.5"
                            : "p-2 md:p-[clamp(6px,0.9dvh,10px)]"
                    }`}
                >
                    <span aria-hidden="true" className="absolute left-1/2 top-[3px] size-1 -translate-x-1/2 rounded-full bg-black" />
                    <div
                        className={`flex flex-col items-center justify-center overflow-hidden bg-white px-4 ${
                            compact
                                ? "min-h-[175px] gap-2 py-3"
                                : "min-h-[205px] gap-1.5 py-2.5 sm:aspect-[1.62] sm:min-h-0 md:py-[clamp(6px,1.1dvh,12px)]"
                        }`}
                    >
                        <div className="flex min-h-0 w-full flex-1 items-center justify-center">
                            <QRCodeSVG
                                title="Open this printer configuration in AR"
                                value={url}
                                size={236}
                                level="M"
                                marginSize={4}
                                className={`h-auto w-auto max-w-full ${compact ? "max-h-[148px]" : "max-h-full"
                                    }`}
                            />
                        </div>
                        <p className="shrink-0 text-center text-sm font-medium text-[#101c30]">
                            Scan with your phone
                        </p>
                    </div>
                </div>
                {!compact && (
                    <>
                        <div aria-hidden="true" className="h-[clamp(18px,3dvh,36px)] w-[14%] bg-linear-to-r from-[#646772] via-[#c5c7cf] to-[#797d87]" />
                        <div aria-hidden="true" className="h-[clamp(8px,1.2dvh,12px)] w-[53%] rounded-[50%_50%_24%_24%] border border-[#82848d] bg-linear-to-b from-[#c6c8d0] to-[#70747f] shadow-[0_8px_13px_#1b22394d]" />
                    </>
                )}
            </div>

            <p
                role="timer"
                aria-live="off"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3.5 py-1 text-xs font-semibold tabular-nums text-[#152336] shadow-xs"
            >
                <Clock size={13} className="text-[#d71920]" aria-hidden="true" />
                <span>Expires in {formatCountdown(remainingSeconds)}</span>
            </p>

            {isLoopbackURL(url) && (
                <p className="max-w-sm shrink-0 rounded-lg bg-amber-50 px-3 py-1.5 text-center text-[11px] leading-snug text-amber-800 sm:text-xs">
                    Configure a mobile-accessible application URL before scanning this QR code.
                </p>
            )}

            <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={getButtonClassName({
                    className: compact
                        ? "w-full max-w-[300px] text-sm"
                        : "w-full max-w-[320px] shrink-0 text-sm sm:w-[90%] sm:max-w-none sm:text-base",
                })}
            >
                <ExternalLink size={17} aria-hidden="true" />
                <span>Open AR Experience</span>
            </a>
        </div>
    );
}
