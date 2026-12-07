"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Box } from "lucide-react";

import { getButtonClassName } from "@/components/ui/Button";
import { APP_CONFIG } from "@/config/appConfig";
import { useConfigurationStore } from "@/stores/useConfigurationStore";
import { useProductStore } from "@/stores/useProductStore";
import { useShowroomStore } from "@/stores/useShowroomStore";

import { useRouteTransition } from "./ShowroomEntry";

const navigationItems = [
    {
        label: "Home",
        href: APP_CONFIG.routes.home,
        icon: Home,
    },
    {
        label: "Catalogue",
        href: APP_CONFIG.routes.showroom,
        icon: Box,
    },
];

function resetToCatalogueState({ mountedInShowroom }) {
    const configState = useConfigurationStore.getState();
    const productState = useProductStore.getState();
    const showroomState = useShowroomStore.getState();

    configState.closeConfigurator();
    configState.closeSummary();
    productState.closeCatalogue();
    showroomState.resetHotspots();

    if (mountedInShowroom) {
        showroomState.returnToShowroom();
    } else {
        useShowroomStore.setState({
            mode: "showroom",
            isTransitioning: false,
            autoRotate: false,
            cameraCommand: null,
        });
    }
}

export default function Navigation() {
    const routeTransition = useRouteTransition();
    const pathname = usePathname();

    return (
        <nav
            aria-label="Main navigation"
            className="inline-flex shrink-0 items-center gap-1.5 sm:gap-2"
        >
            {navigationItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                const isCatalogueLink = item.href === APP_CONFIG.routes.showroom;

                function handleNavClick(event) {
                    if (isCatalogueLink) {
                        if (pathname === APP_CONFIG.routes.home) {
                            event.preventDefault();
                            resetToCatalogueState({ mountedInShowroom: false });
                            routeTransition?.navigate?.(item.href, {
                                waitForThree: true,
                            });
                            return;
                        }

                        if (pathname === APP_CONFIG.routes.showroom) {
                            event.preventDefault();
                            resetToCatalogueState({ mountedInShowroom: true });
                            return;
                        }

                        resetToCatalogueState({ mountedInShowroom: false });
                        if (routeTransition?.navigate) {
                            event.preventDefault();
                            routeTransition.navigate(item.href, {
                                waitForThree: true,
                            });
                        }
                        return;
                    }

                    if (pathname !== item.href && routeTransition?.navigate) {
                        event.preventDefault();
                        routeTransition.navigate(item.href);
                    }
                }

                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        onClick={handleNavClick}
                        onMouseEnter={() => routeTransition?.prefetch?.(item.href)}
                        aria-current={isActive ? "page" : undefined}
                        className={getButtonClassName({
                            size: "compact",
                            active: isActive,
                            className:
                                "min-h-[30px] whitespace-nowrap px-2 py-1 text-[10.5px] min-[375px]:px-2.5 md:min-h-9 md:px-4 md:text-xs",
                        })}
                    >
                        <Icon aria-hidden="true" size={14} strokeWidth={2.1} />
                        <span>{item.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
}
