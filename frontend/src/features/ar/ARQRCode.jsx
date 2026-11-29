"use client";

import { QRCodeSVG } from "qrcode.react";
import { ExternalLink } from "lucide-react";

import { getButtonClassName } from "@/components/ui/Button";
import { isLoopbackURL } from "@/config/apiConfig";

export default function ARQRCode({ url }) {
    return (
        <div className="flex w-full flex-col items-center">
            <div className="relative w-full rounded-xl border border-[#4d4e53] bg-linear-to-b from-[#383940] to-[#141519] p-2.5 shadow-[0_10px_22px_-12px_#111827aa,inset_0_1px_2px_#ffffff70]">
                <span aria-hidden="true" className="absolute left-1/2 top-[3px] size-1 -translate-x-1/2 rounded-full bg-black" />
                <div className="flex aspect-[1.62] flex-col items-center justify-center gap-1 overflow-hidden bg-white px-4 py-3">
                    <QRCodeSVG
                        title="Open this printer configuration in AR"
                        value={url}
                        size={236}
                        level="M"
                        marginSize={4}
                        className="min-h-0 w-auto max-w-full"
                    />
                    <p className="shrink-0 text-center text-sm font-medium text-[#101c30]">
                        Scan with your phone
                    </p>
                </div>
            </div>
            <div aria-hidden="true" className="h-10 w-[14%] bg-linear-to-r from-[#646772] via-[#c5c7cf] to-[#797d87]" />
            <div aria-hidden="true" className="h-3 w-[53%] rounded-[50%_50%_24%_24%] border border-[#82848d] bg-linear-to-b from-[#c6c8d0] to-[#70747f] shadow-[0_8px_13px_#1b22394d]" />

            {isLoopbackURL(url) && (
                <p className="mt-4 max-w-sm rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-800">
                    Configure a mobile-accessible application URL before scanning this QR code.
                </p>
            )}

            <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className={getButtonClassName({
                    className: "mt-6 w-[90%] text-base",
                })}
            >
                <ExternalLink size={17} aria-hidden="true" />
                <span>Open AR Experience</span>
            </a>
        </div>
    );
}
