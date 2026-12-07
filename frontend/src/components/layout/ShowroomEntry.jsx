"use client";

import {
    createContext,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    useTransition,
} from "react";
import { Montserrat } from "next/font/google";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";

import { APP_CONFIG } from "@/config/appConfig";
import { useThreeLoadingProgress } from "@/hooks/useThreeLoadingProgress";

const montserrat = Montserrat({
    subsets: ["latin"],
    weight: ["500", "600", "700", "800", "900"],
    display: "swap",
});

const EntryContext = createContext(null);
const RouteTransitionContext = createContext(null);

const EXIT_DURATION_S = 0.28;
const ENTER_DURATION_S = 0.42;
const ENTRANCE_MIN_MS = 1400;
const ASSET_WAIT_FALLBACK_MS = 8000;

function prefersReducedMotion() {
    return (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
}

export function useShowroomEntry() {
    return useContext(EntryContext);
}

export function useRouteTransition() {
    return useContext(RouteTransitionContext);
}

function RoutePathWatcher({ onPathChange }) {
    const pathname = usePathname();

    useEffect(() => {
        onPathChange(pathname);
    }, [onPathChange, pathname]);

    return null;
}

export default function ShowroomEntry({ children }) {
    const router = useRouter();

    const veilRef = useRef(null);
    const contentRef = useRef(null);
    const loaderRef = useRef(null);
    const loaderDelayTimerRef = useRef(null);
    const safetyTimerRef = useRef(null);
    const rafRef = useRef(null);
    const transitionPhaseRef = useRef("idle");
    const targetPathRef = useRef("");
    const showEntranceRef = useRef(false);
    const showroomSceneReadyRef = useRef(false);
    const prevPathnameRef = useRef(null);

    const [pending, startTransition] = useTransition();
    const [isTransitioning, setIsTransitioning] = useState(false);
    const [showLoader, setShowLoader] = useState(false);
    const [displayProgress, setDisplayProgress] = useState(0);

    const { active: threeActive, progress: threeProgress } =
        useThreeLoadingProgress({ enabled: isTransitioning });
    const liveThreeRef = useRef({ active: false, progress: 0, pending: false });

    useEffect(() => {
        liveThreeRef.current = {
            active: threeActive,
            progress: threeProgress,
            pending,
        };
    }, [pending, threeActive, threeProgress]);

    const clearAllTimers = useCallback(() => {
        window.cancelAnimationFrame(rafRef.current);
        window.clearTimeout(loaderDelayTimerRef.current);
        window.clearTimeout(safetyTimerRef.current);
        rafRef.current = null;
        loaderDelayTimerRef.current = null;
        safetyTimerRef.current = null;
    }, []);

    const killActiveTweens = useCallback(() => {
        if (veilRef.current) gsap.killTweensOf(veilRef.current);
        if (contentRef.current) gsap.killTweensOf(contentRef.current);
        if (loaderRef.current) gsap.killTweensOf(loaderRef.current);
    }, []);

    const finishTransition = useCallback(() => {
        clearAllTimers();
        if (veilRef.current) gsap.set(veilRef.current, { clearProps: "willChange" });
        if (contentRef.current) gsap.set(contentRef.current, { clearProps: "opacity,transform,willChange" });
        transitionPhaseRef.current = "idle";
        targetPathRef.current = "";
        showEntranceRef.current = false;
        setShowLoader(false);
        setDisplayProgress(0);
        setIsTransitioning(false);
    }, [clearAllTimers]);

    const revealDestination = useCallback(() => {
        clearAllTimers();
        killActiveTweens();
        transitionPhaseRef.current = "entering";

        const veil = veilRef.current;
        const content = contentRef.current;
        const loader = loaderRef.current;

        if (prefersReducedMotion() || !veil || !content) {
            if (veil) gsap.set(veil, { autoAlpha: 0 });
            if (content) gsap.set(content, { clearProps: "opacity,transform,willChange" });
            finishTransition();
            return;
        }

        gsap.set([veil, content], { willChange: "opacity, transform" });

        if (loader) {
            gsap.to(loader, {
                autoAlpha: 0,
                duration: 0.24,
                ease: "power2.out",
                onComplete: () => {
                    gsap.to(veil, {
                        autoAlpha: 0,
                        duration: ENTER_DURATION_S,
                        ease: "power3.out",
                    });

                    gsap.fromTo(
                        content,
                        { opacity: 0.94, y: 6 },
                        {
                            opacity: 1,
                            y: 0,
                            duration: ENTER_DURATION_S,
                            ease: "power3.out",
                            clearProps: "opacity,transform,willChange",
                            onComplete: finishTransition,
                        }
                    );
                },
            });
            return;
        }

        gsap.to(veil, {
            autoAlpha: 0,
            duration: ENTER_DURATION_S,
            ease: "power3.out",
        });

        gsap.fromTo(
            content,
            { opacity: 0.94, y: 6 },
            {
                opacity: 1,
                y: 0,
                duration: ENTER_DURATION_S,
                ease: "power3.out",
                clearProps: "opacity,transform,willChange",
                onComplete: finishTransition,
            }
        );
    }, [clearAllTimers, finishTransition, killActiveTweens]);

    useEffect(() => {
        const handleShowroomReady = () => {
            showroomSceneReadyRef.current = true;
        };
        window.addEventListener("dpc:showroom-ready", handleShowroomReady);
        return () =>
            window.removeEventListener("dpc:showroom-ready", handleShowroomReady);
    }, []);

    // Watch Three.js asset & scene readiness (and optional Showroom entrance animation)
    const beginThreeReadinessWait = useCallback(() => {
        clearAllTimers();

        const startTime = performance.now();
        const showEntrance = showEntranceRef.current;
        const minDurationMs = showEntrance ? ENTRANCE_MIN_MS : 0;
        let currentProgress = showEntrance ? 0 : 12;

        if (showEntrance) {
            setShowLoader(true);
        }

        // Bounded fallback so slow/failed GLB fetches never block navigation
        safetyTimerRef.current = window.setTimeout(() => {
            if (transitionPhaseRef.current === "waiting-three") {
                revealDestination();
            }
        }, ASSET_WAIT_FALLBACK_MS);

        const tick = () => {
            if (transitionPhaseRef.current !== "waiting-three") return;

            const {
                active: isThreeActive,
                progress: rawThreeProgress,
                pending: isPending,
            } = liveThreeRef.current;

            const elapsed = performance.now() - startTime;
            const minDone = elapsed >= minDurationMs;
            const sceneReady = showroomSceneReadyRef.current;
            const ready = minDone && !isPending && !isThreeActive && sceneReady;

            if (ready && (!showEntrance || currentProgress >= 99)) {
                setDisplayProgress(100);
                if (showEntrance) {
                    // Let the 150ms CSS progress bar fill to 100% before revealing the showroom
                    loaderDelayTimerRef.current = window.setTimeout(() => {
                        if (transitionPhaseRef.current === "waiting-three") {
                            revealDestination();
                        }
                    }, 160);
                } else {
                    revealDestination();
                }
                return;
            }

            const timeProgress = showEntrance
                ? Math.min(100, (elapsed / Math.max(1, minDurationMs)) * 100)
                : 95;
            const rawTarget = isThreeActive
                ? Math.min(timeProgress, Math.max(0, rawThreeProgress))
                : timeProgress;
            const target = ready ? 100 : Math.min(99, rawTarget);

            currentProgress =
                ready && currentProgress >= 98
                    ? 100
                    : Math.min(
                          100,
                          Math.max(
                              currentProgress,
                              currentProgress + (target - currentProgress) * 0.22
                          )
                      );
            setDisplayProgress(currentProgress);

            rafRef.current = window.requestAnimationFrame(tick);
        };

        rafRef.current = window.requestAnimationFrame(tick);
    }, [clearAllTimers, revealDestination]);

    // Trigger destination reveal when pathname changes
    const handlePathChange = useCallback(
        (nextPathname) => {
            if (prevPathnameRef.current === null) {
                prevPathnameRef.current = nextPathname;
                return;
            }
            if (prevPathnameRef.current === nextPathname) return;
            prevPathnameRef.current = nextPathname;

            const phase = transitionPhaseRef.current;
            if (phase === "waiting-route" || phase === "popstate-reveal") {
                revealDestination();
            } else if (phase === "waiting-three") {
                beginThreeReadinessWait();
            }
        },
        [beginThreeReadinessWait, revealDestination]
    );

    // Handle browser Back / Forward navigation smoothly
    useEffect(() => {
        const handlePopState = () => {
            clearAllTimers();
            killActiveTweens();
            setShowLoader(false);
            setDisplayProgress(0);
            transitionPhaseRef.current = "popstate-reveal";
            setIsTransitioning(true);

            // Reset cleanly if popstate only changed query/hash without pathname change
            safetyTimerRef.current = window.setTimeout(() => {
                if (transitionPhaseRef.current === "popstate-reveal") {
                    revealDestination();
                }
            }, 250);
        };

        window.addEventListener("popstate", handlePopState);
        return () => {
            window.removeEventListener("popstate", handlePopState);
            clearAllTimers();
            killActiveTweens();
        };
    }, [clearAllTimers, killActiveTweens, revealDestination]);

    const prefetch = useCallback(
        (href) => {
            if (!href) return;
            try {
                router.prefetch(href);
            } catch {
                // Ignore prefetch errors
            }
        },
        [router]
    );

    const navigate = useCallback(
        (href, { replace = false, waitForThree = false, showEntrance = false } = {}) => {
            if (!href) return;

            const currentPath =
                typeof window !== "undefined"
                    ? window.location.pathname
                    : prevPathnameRef.current;
            const targetBasePath = href.split("?")[0];
            if (
                targetBasePath === currentPath &&
                !href.includes("?") &&
                transitionPhaseRef.current === "idle"
            ) {
                return;
            }

            const shouldPlayEntrance =
                Boolean(showEntrance) &&
                currentPath === APP_CONFIG.routes.home &&
                targetBasePath === APP_CONFIG.routes.showroom;

            clearAllTimers();
            killActiveTweens();
            prefetch(href);

            const executePush = () => {
                startTransition(() => {
                    if (replace) {
                        router.replace(href);
                    } else {
                        router.push(href);
                    }
                });
            };

            if (prefersReducedMotion() || !veilRef.current || !contentRef.current) {
                executePush();
                return;
            }

            targetPathRef.current = targetBasePath;
            showEntranceRef.current = shouldPlayEntrance;
            if (waitForThree) {
                showroomSceneReadyRef.current = false;
            }
            transitionPhaseRef.current = "exiting";
            setShowLoader(shouldPlayEntrance);
            if (shouldPlayEntrance && loaderRef.current) {
                gsap.set(loaderRef.current, { autoAlpha: 1 });
            }
            setDisplayProgress(0);
            setIsTransitioning(true);

            gsap.set([veilRef.current, contentRef.current], {
                willChange: "opacity, transform",
            });

            gsap.to(veilRef.current, {
                autoAlpha: 1,
                duration: EXIT_DURATION_S,
                ease: "power2.inOut",
            });

            gsap.to(contentRef.current, {
                opacity: 0.92,
                y: -6,
                duration: EXIT_DURATION_S,
                ease: "power2.inOut",
                onComplete: () => {
                    transitionPhaseRef.current = waitForThree
                        ? "waiting-three"
                        : "waiting-route";
                    executePush();

                    // Fallback in case pathname does not change (e.g. query-only or same path)
                    safetyTimerRef.current = window.setTimeout(() => {
                        if (
                            transitionPhaseRef.current === "waiting-route" ||
                            transitionPhaseRef.current === "waiting-three"
                        ) {
                            revealDestination();
                        }
                    }, shouldPlayEntrance ? ASSET_WAIT_FALLBACK_MS : 1200);
                },
            });
        },
        [clearAllTimers, killActiveTweens, prefetch, revealDestination, router]
    );

    const enterShowroom = useCallback(() => {
        if (window.location.pathname !== APP_CONFIG.routes.home) return;
        navigate(APP_CONFIG.routes.showroom, {
            waitForThree: true,
            showEntrance: true,
        });
    }, [navigate]);

    const routeTransitionValue = useMemo(
        () => ({
            navigate,
            prefetch,
            isTransitioning,
        }),
        [isTransitioning, navigate, prefetch]
    );

    return (
        <RouteTransitionContext.Provider value={routeTransitionValue}>
            <EntryContext.Provider value={enterShowroom}>
                <Suspense fallback={null}>
                    <RoutePathWatcher onPathChange={handlePathChange} />
                </Suspense>

                <div
                    ref={contentRef}
                    className="dpc-route-content"
                    inert={isTransitioning && showLoader}
                >
                    {children}
                </div>

                <div
                    ref={veilRef}
                    aria-hidden="true"
                    className="dpc-route-veil pointer-events-none fixed inset-0 z-[45] bg-[#f4f5f7] opacity-0 invisible"
                />

                {showLoader && (
                    <ShowroomLoadingScreen
                        loaderRef={loaderRef}
                        progress={displayProgress}
                    />
                )}
            </EntryContext.Provider>
        </RouteTransitionContext.Provider>
    );
}

function ShowroomLoadingScreen({ loaderRef, progress }) {
    const clampedProgress = Math.min(100, Math.max(0, progress));
    const roundedProgress = Math.round(clampedProgress);

    useEffect(() => {
        const el = loaderRef?.current;
        if (!el || prefersReducedMotion()) return;
        gsap.fromTo(
            el,
            { autoAlpha: 0 },
            { autoAlpha: 1, duration: 0.2, ease: "power2.out" }
        );
    }, [loaderRef]);

    return (
        <div
            ref={loaderRef}
            role="status"
            aria-live="polite"
            aria-label="Loading virtual product catalogue"
            className={`
                fixed inset-0 z-50 flex items-center justify-center
                bg-[#f4f5f7]/95 px-4 backdrop-blur-xs select-none sm:px-6
                ${montserrat.className}
            `}
        >
            <div className="w-full max-w-[260px] sm:max-w-[440px]">
                <div className="flex flex-row items-center justify-between gap-1.5 text-left sm:gap-3">
                    <div className="min-w-0 shrink">
                        <div className="text-[clamp(14px,3.9vw,17px)] font-black leading-none tracking-[0.01em] text-[#d71920] sm:text-[28px]">
                            {APP_CONFIG.brand}
                        </div>
                        <p className="mt-0.5 whitespace-nowrap text-[clamp(6px,1.65vw,7px)] font-medium text-[#171717] sm:mt-1 sm:text-[10.5px]">
                            Software Development India Pvt Ltd
                        </p>
                    </div>

                    <div
                        aria-hidden="true"
                        className="h-5 w-[1px] shrink-0 bg-[#9ca3af] sm:h-9"
                    />

                    <div className="min-w-0 shrink">
                        <p className="whitespace-nowrap text-[clamp(9.5px,2.7vw,12px)] font-extrabold leading-tight text-[#171717] sm:text-[19px]">
                            How we move you.
                        </p>
                        <p className="mt-0.5 flex flex-nowrap items-center justify-start gap-1 whitespace-nowrap text-[clamp(5px,1.4vw,6px)] font-semibold uppercase tracking-[0.05em] text-[#24282e] sm:mt-1 sm:gap-1.5 sm:text-[8.5px] sm:tracking-[0.12em]">
                            <span>CREATE</span>
                            <svg
                                width="6"
                                height="7"
                                viewBox="0 0 7 8"
                                aria-hidden="true"
                                className="h-[4px] w-[4px] shrink-0 fill-[#171717] sm:h-[7px] sm:w-[6px]"
                            >
                                <path d="M0 0.5L7 4L0 7.5V0.5Z" />
                            </svg>
                            <span>TRANSCEND, AUGMENT</span>
                        </p>
                    </div>
                </div>

                <div
                    role="progressbar"
                    aria-label="Loading progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={roundedProgress}
                    className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#171717] sm:mt-4 sm:h-[6px] sm:rounded-[2px]"
                >
                    <div
                        className="h-full bg-[#d71920] transition-[width] duration-150 ease-out"
                        style={{ width: `${clampedProgress}%` }}
                    />
                </div>
            </div>
        </div>
    );
}
