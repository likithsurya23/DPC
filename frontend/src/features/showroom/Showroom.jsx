"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

import { useRouteTransition } from "@/components/layout/ShowroomEntry";

import ShowroomCanvas from "./ShowroomCanvas";
import ShowroomOverlay from "./ShowroomOverlay";

gsap.registerPlugin(useGSAP);

export default function Showroom({ fontClassName = "" }) {
    const containerRef = useRef(null);
    const routeTransition = useRouteTransition();
    const isRouteTransitioningRef = useRef(
        Boolean(routeTransition?.isTransitioning)
    );

    useGSAP(
        () => {
            const reducedMotion =
                typeof window !== "undefined" &&
                window.matchMedia("(prefers-reduced-motion: reduce)").matches;

            if (reducedMotion || isRouteTransitioningRef.current) {
                gsap.set("[data-showroom-veil]", { autoAlpha: 0 });
                return;
            }

            gsap.fromTo(
                "[data-showroom-veil]",
                { autoAlpha: 1 },
                {
                    autoAlpha: 0,
                    duration: 0.36,
                    ease: "power3.out",
                }
            );
        },
        { scope: containerRef }
    );

    return (
        <main
            ref={containerRef}
            className={`
                relative h-dvh w-full overflow-hidden
                bg-[#f3f4f6] md:h-auto md:min-h-dvh md:overflow-visible md:overflow-x-clip
                ${fontClassName}
            `}
        >
            <ShowroomOverlay canvas={<ShowroomCanvas />} />

            <div
                data-showroom-veil
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-40 bg-[#f3f4f6]"
            />
        </main>
    );
}
