"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    useTransition,
} from "react";
import { Montserrat } from "next/font/google";
import { useRouter } from "next/navigation";
import { useProgress } from "@react-three/drei";

import { APP_CONFIG } from "@/config/appConfig";

const montserrat = Montserrat({
    subsets: ["latin"],
    weight: ["500", "600", "700", "800", "900"],
    display: "swap",
});

const EntryContext = createContext(null);
const MINIMUM_LOADING_MS = 3000;
const FADE_OUT_MS = 450;

export function useShowroomEntry() {
    return useContext(EntryContext);
}

export default function ShowroomEntry({ children }) {
    const router = useRouter();
    const fadeTimerRef = useRef(null);
    const unmountTimerRef = useRef(null);
    const rafRef = useRef(null);

    const [pending, startTransition] = useTransition();
    const [entryActive, setEntryActive] = useState(false);
    const [displayProgress, setDisplayProgress] = useState(0);
    const [isFadingOut, setIsFadingOut] = useState(false);

    const liveThreeRef = useRef({ active: false, progress: 0, pending: false });

    const handleThreeProgress = useCallback(
        (threeActive, threeProgress) => {
            liveThreeRef.current = {
                active: threeActive,
                progress: threeProgress,
                pending,
            };
        },
        [pending]
    );

    useEffect(() => {
        liveThreeRef.current.pending = pending;
    }, [pending]);

    const clearTimers = useCallback(() => {
        window.cancelAnimationFrame(rafRef.current);
        window.clearTimeout(fadeTimerRef.current);
        window.clearTimeout(unmountTimerRef.current);
        rafRef.current = null;
        fadeTimerRef.current = null;
        unmountTimerRef.current = null;
    }, []);

    const finishEntry = useCallback(() => {
        clearTimers();
        setEntryActive(false);
        setDisplayProgress(0);
        setIsFadingOut(false);
    }, [clearTimers]);

    useEffect(() => {
        if (!entryActive || isFadingOut) return;

        const startTime = performance.now();
        let currentProgress = 0;
        let finishing = false;

        const tick = (now) => {
            const elapsed = now - startTime;
            const timeProgress = Math.min(
                100,
                (elapsed / MINIMUM_LOADING_MS) * 100
            );
            const {
                active: isThreeActive,
                progress: rawThreeProgress,
                pending: isPending,
            } = liveThreeRef.current;

            const minimumDone = elapsed >= MINIMUM_LOADING_MS;
            const assetsReady = minimumDone && !isPending && !isThreeActive;

            const rawTarget = isThreeActive
                ? Math.min(timeProgress, Math.max(0, rawThreeProgress))
                : timeProgress;

            const target = assetsReady ? 100 : Math.min(99, rawTarget);

            if (assetsReady && currentProgress >= 99.4) {
                currentProgress = 100;
            } else {
                const eased =
                    currentProgress + (target - currentProgress) * 0.16;
                currentProgress = Math.min(
                    100,
                    Math.max(currentProgress, eased)
                );
            }

            setDisplayProgress(currentProgress);

            if (assetsReady && currentProgress >= 100) {
                if (!finishing) {
                    finishing = true;
                    const reducedMotion = window.matchMedia(
                        "(prefers-reduced-motion: reduce)"
                    ).matches;

                    if (reducedMotion) {
                        fadeTimerRef.current = window.setTimeout(
                            finishEntry,
                            0
                        );
                    } else {
                        fadeTimerRef.current = window.setTimeout(() => {
                            setIsFadingOut(true);
                            unmountTimerRef.current = window.setTimeout(
                                finishEntry,
                                FADE_OUT_MS
                            );
                        }, 120);
                    }
                }
                return;
            }

            rafRef.current = window.requestAnimationFrame(tick);
        };

        rafRef.current = window.requestAnimationFrame(tick);

        return () => {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        };
    }, [entryActive, isFadingOut, finishEntry]);

    useEffect(() => {
        // Browser Back or Forward should dismiss an active loading screen.
        window.addEventListener("popstate", finishEntry);

        return () => {
            window.removeEventListener("popstate", finishEntry);
            clearTimers();
        };
    }, [finishEntry, clearTimers]);

    const enter = useCallback(() => {
        if (window.location.pathname !== APP_CONFIG.routes.home) return;
        if (entryActive) return;

        clearTimers();
        setIsFadingOut(false);
        setDisplayProgress(0);
        setEntryActive(true);

        startTransition(() => {
            router.push(APP_CONFIG.routes.showroom);
        });
    }, [clearTimers, entryActive, router]);

    return (
        <EntryContext.Provider value={enter}>
            <div
                className="catalogue-entry-content"
                inert={entryActive && !isFadingOut}
            >
                {children}
            </div>

            {entryActive && (
                <>
                    <ThreeProgressTracker onProgress={handleThreeProgress} />
                    <ShowroomLoadingScreen
                        progress={isFadingOut ? 100 : displayProgress}
                        isFadingOut={isFadingOut}
                    />
                </>
            )}
        </EntryContext.Provider>
    );
}

function ThreeProgressTracker({ onProgress }) {
    const { active, progress } = useProgress();

    useEffect(() => {
        onProgress(active, progress);
    }, [active, onProgress, progress]);

    return null;
}

function ShowroomLoadingScreen({ progress, isFadingOut }) {
    const clampedProgress = Math.min(100, Math.max(0, progress));
    const roundedProgress = Math.round(clampedProgress);

    return (
        <div
            role="status"
            aria-live="polite"
            aria-label="Loading virtual product catalogue"
            aria-hidden={isFadingOut}
            className={`
                fixed inset-0 z-50 flex items-center justify-center
                bg-[#ffffff] px-4 select-none sm:px-6
                transition-opacity duration-[450ms] ease-out
                motion-reduce:transition-none
                ${isFadingOut ? "pointer-events-none opacity-0" : "opacity-100"}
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
                        className="h-full bg-[#d71920]"
                        style={{ width: `${clampedProgress}%` }}
                    />
                </div>
            </div>
        </div>
    );
}