"use client";

import { useEffect, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

const DESKTOP_BREAKPOINT_PX = 768;
const SWIPE_THRESHOLD_PX = 28;
const SWIPE_CLICK_GUARD_MS = 350;

/**
 * Coordinates mobile-only two-state bottom-sheet expansion (collapsed <-> full),
 * chevron rotation, and vertical swipe gestures for floating configurator/summary panels.
 */
export function useMobileBottomSheet({
    scopeRef,
    isExpanded,
    paddingTop = 0,
    paddingBottom = 16,
    onToggleExpanded,
    onSetExpanded,
}) {
    const bodyRef = useRef(null);
    const chevronRef = useRef(null);
    const [isMobileViewport, setIsMobileViewport] = useState(false);
    const prevExpandedRef = useRef(isExpanded);
    const prevMobileRef = useRef(isMobileViewport);
    const hasInitializedRef = useRef(false);
    const expandedHeightRef = useRef(0);
    const touchStartYRef = useRef(null);
    const swipeHandledAtRef = useRef(0);

    useEffect(() => {
        const handleResize = () => {
            const nextMobile = window.innerWidth < DESKTOP_BREAKPOINT_PX;
            setIsMobileViewport(nextMobile);
            if (!nextMobile && bodyRef.current) {
                gsap.killTweensOf([bodyRef.current, chevronRef.current].filter(Boolean));
                gsap.set(bodyRef.current, { clearProps: "all" });
                if (chevronRef.current) {
                    gsap.set(chevronRef.current, { clearProps: "transform" });
                }
            }
        };

        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    useGSAP(
        () => {
            const body = bodyRef.current;
            const chevron = chevronRef.current;
            if (!body) return;

            if (!isMobileViewport) {
                prevMobileRef.current = false;
                prevExpandedRef.current = isExpanded;
                gsap.killTweensOf([body, chevron].filter(Boolean));
                gsap.set(body, { clearProps: "all" });
                if (chevron) gsap.set(chevron, { clearProps: "transform" });
                return;
            }

            const enteredMobile = !prevMobileRef.current && isMobileViewport;
            prevMobileRef.current = true;

            const reducedMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;
            const targetRotation = isExpanded ? 0 : 180;

            if (!hasInitializedRef.current || enteredMobile) {
                hasInitializedRef.current = true;
                prevExpandedRef.current = isExpanded;
                if (!isExpanded) {
                    gsap.set(body, {
                        height: 0,
                        autoAlpha: 0,
                        paddingTop: 0,
                        paddingBottom: 0,
                        overflow: "hidden",
                    });
                } else {
                    gsap.set(body, { clearProps: "all" });
                    expandedHeightRef.current = body.clientHeight || body.scrollHeight;
                }
                if (chevron) gsap.set(chevron, { rotation: targetRotation });
                return;
            }

            const wasExpanded = prevExpandedRef.current;
            prevExpandedRef.current = isExpanded;

            if (reducedMotion) {
                if (!isExpanded) {
                    gsap.set(body, {
                        height: 0,
                        autoAlpha: 0,
                        paddingTop: 0,
                        paddingBottom: 0,
                        overflow: "hidden",
                    });
                } else {
                    gsap.set(body, { clearProps: "all" });
                    expandedHeightRef.current = body.clientHeight || body.scrollHeight;
                }
                if (chevron) gsap.set(chevron, { rotation: targetRotation });
                return;
            }

            if (chevron) {
                gsap.to(chevron, {
                    rotation: targetRotation,
                    duration: 0.28,
                    ease: "power2.out",
                    overwrite: "auto",
                });
            }

            if (!isExpanded && wasExpanded) {
                const startHeight =
                    expandedHeightRef.current || body.offsetHeight || body.scrollHeight;

                gsap.fromTo(
                    body,
                    {
                        height: startHeight,
                        autoAlpha: 1,
                        paddingTop,
                        paddingBottom,
                        flex: "none",
                        overflow: "hidden",
                    },
                    {
                        height: 0,
                        autoAlpha: 0,
                        paddingTop: 0,
                        paddingBottom: 0,
                        flex: "none",
                        overflow: "hidden",
                        duration: 0.34,
                        ease: "power2.inOut",
                        overwrite: "auto",
                    }
                );
            } else if (isExpanded && !wasExpanded) {
                gsap.set(body, {
                    clearProps:
                        "height,flex,paddingTop,paddingBottom,opacity,visibility,overflow",
                });
                const targetHeight = body.clientHeight || body.scrollHeight;
                expandedHeightRef.current = targetHeight;

                gsap.fromTo(
                    body,
                    {
                        height: 0,
                        autoAlpha: 0,
                        paddingTop: 0,
                        paddingBottom: 0,
                        flex: "none",
                        overflow: "hidden",
                    },
                    {
                        height: targetHeight,
                        autoAlpha: 1,
                        paddingTop,
                        paddingBottom,
                        flex: "none",
                        overflow: "hidden",
                        duration: 0.36,
                        ease: "power2.out",
                        overwrite: "auto",
                        clearProps:
                            "height,flex,paddingTop,paddingBottom,opacity,visibility,overflow",
                    }
                );
            }
        },
        {
            scope: scopeRef,
            dependencies: [isExpanded, isMobileViewport, paddingTop, paddingBottom],
        }
    );

    function handleTouchStart(event) {
        if (event.touches.length !== 1) {
            touchStartYRef.current = null;
            return;
        }
        touchStartYRef.current = event.touches[0].clientY;
    }

    function handleTouchEnd(event) {
        const startY = touchStartYRef.current;
        touchStartYRef.current = null;
        if (startY === null || event.changedTouches.length === 0) return;

        const deltaY = event.changedTouches[0].clientY - startY;
        if (Math.abs(deltaY) < SWIPE_THRESHOLD_PX) return;

        swipeHandledAtRef.current = Date.now();
        onSetExpanded?.(deltaY < 0);
    }

    function handleHeaderClick(event) {
        if (
            event?.detail !== 0 &&
            Date.now() - swipeHandledAtRef.current < SWIPE_CLICK_GUARD_MS
        ) {
            return;
        }
        onToggleExpanded?.();
    }

    return {
        bodyRef,
        chevronRef,
        isMobileViewport,
        headerTouchProps: {
            onTouchStart: handleTouchStart,
            onTouchEnd: handleTouchEnd,
            onClick: handleHeaderClick,
        },
    };
}

