"use client";

import { ArrowRight } from "lucide-react";

import BrandLogo from "@/components/layout/BrandLogo";
import { getButtonClassName } from "@/components/ui/Button";

export default function HeroContent({
    viewportMode = "desktop",
    onCtaMouseEnter,
    onCtaMouseLeave,
    onCtaClick,
}) {
    const isSideBySide =
        viewportMode === "desktop" ||
        viewportMode === "tablet" ||
        viewportMode === "mobileLandscape";
    const isShortLandscape = viewportMode === "mobileLandscape";
    const isPortraitMobile = viewportMode === "mobile";

    return (
        <div
            data-anim="content"
            className={`
                pointer-events-none relative z-20
                flex h-full w-full flex-col
                ${isSideBySide
                    ? isShortLandscape
                        ? "items-start justify-center px-6 py-4 text-left"
                        : "items-start justify-center px-0 py-0 pl-[7.5%] text-left lg:pl-[9.5%] xl:pl-[10.5%]"
                    : isPortraitMobile
                        ? "justify-between px-4 pt-[clamp(3.75rem,12dvh,6.75rem)] pb-[clamp(1.25rem,5dvh,3rem)] text-center"
                        : "justify-between px-4 py-6 text-center sm:px-8 sm:py-9"
                }
            `}
        >
            <div
                className={`
                    flex flex-col
                    ${isSideBySide
                        ? isShortLandscape
                            ? "max-w-[54%] items-start"
                            : "max-w-[46%] items-start"
                        : isPortraitMobile
                            ? "mx-auto w-full max-w-[340px] items-center"
                            : "mx-auto max-w-md items-center"
                    }
                `}
            >
                {/* Brand: asiabusiness solutions */}
                <p
                    data-anim="brand"
                    className={`
                        select-none font-bold tracking-[-0.03em] text-[#3d4147]
                        ${isShortLandscape
                            ? "text-base"
                            : isPortraitMobile
                                ? "text-[clamp(1rem,4.3vw,1.25rem)]"
                                : "text-base sm:text-xl md:text-[1.45rem] lg:text-[1.65rem]"
                        }
                    `}
                >
                    <BrandLogo highlightClassName="text-[#d4141b]" />
                </p>

                {/* Main heading: SHARP SMART / SOLUTIONS */}
                <h1
                    className={`
                        select-none uppercase leading-none
                        ${isShortLandscape
                            ? "mt-2"
                            : isPortraitMobile
                                ? "mt-[clamp(0.45rem,1.4dvh,0.9rem)]"
                                : "mt-3 sm:mt-5 md:mt-9 lg:mt-11"
                        }
                    `}
                >
                    <span
                        data-anim="heading-top"
                        className={`
                            block font-bold tracking-[-0.015em] text-[#3c4045]
                            ${isShortLandscape
                                ? "text-[clamp(1.15rem,3.4vw,1.8rem)]"
                                : isPortraitMobile
                                    ? "text-[clamp(1.3rem,6.2vw,1.95rem)]"
                                    : "text-[clamp(1.35rem,4.6vw,3.15rem)] md:text-[clamp(1.75rem,3.15vw,3.15rem)]"
                            }
                        `}
                    >
                        SHARP SMART
                    </span>

                    <span
                        data-anim="heading-main"
                        className={`
                            mt-0.5 block font-black leading-[0.95] tracking-[-0.025em] text-[#c90d14]
                            ${isShortLandscape
                                ? "text-[clamp(1.65rem,4.8vw,2.5rem)]"
                                : isPortraitMobile
                                    ? "text-[clamp(1.95rem,9.5vw,3rem)]"
                                    : "text-[clamp(1.95rem,6.8vw,4.55rem)] md:text-[clamp(2.4rem,4.55vw,4.55rem)]"
                            }
                        `}
                    >
                        SOLUTIONS
                    </span>
                </h1>

                {/* Tagline */}
                <p
                    data-anim="tagline"
                    className={`
                        select-none font-medium tracking-[-0.01em] text-[#4b5058]
                        ${isShortLandscape
                            ? "mt-2 text-xs sm:text-sm"
                            : isPortraitMobile
                                ? "mt-[clamp(0.4rem,1.3dvh,0.8rem)] text-[clamp(0.78rem,3.4vw,1rem)]"
                                : "mt-2.5 text-[clamp(0.85rem,1.25vw,1.25rem)] sm:mt-3 md:mt-5"
                        }
                    `}
                >
                    The{" "}
                    <span className="font-bold text-[#c90d14]">MFP</span>{" "}
                    for tomorrow&rsquo;s business world
                </p>
            </div>

            {/* Single responsive CTA button */}
            <div
                className={`
                    flex pb-1
                    ${isSideBySide
                        ? isShortLandscape
                            ? "mt-4 justify-start"
                            : "mt-7 justify-start lg:mt-8"
                        : isPortraitMobile
                            ? "justify-center pb-0"
                            : "justify-center pb-2"
                    }
                `}
            >
                <button
                    data-anim="cta"
                    type="button"
                    onClick={onCtaClick}
                    onMouseEnter={onCtaMouseEnter}
                    onMouseLeave={onCtaMouseLeave}
                    className={getButtonClassName({
                        className: isShortLandscape
                            ? "pointer-events-auto gap-1.5 px-3.5 py-1.5 text-xs sm:text-sm"
                            : isPortraitMobile
                                ? "pointer-events-auto gap-1.5 rounded-lg px-4 py-2 text-xs font-bold shadow-[0_10px_24px_rgba(201,13,20,0.3)]"
                                : "pointer-events-auto gap-3 px-6 py-3.5 text-sm lg:px-7 lg:py-4 lg:text-[15px]",
                    })}
                >
                    <span
                        data-anim="cta-arrow"
                        aria-hidden="true"
                        className="inline-flex items-center"
                    >
                        <ArrowRight size={18} strokeWidth={2.3} />
                    </span>
                    <span>Explore Catalogue</span>
                </button>
            </div>
        </div>
    );
}
