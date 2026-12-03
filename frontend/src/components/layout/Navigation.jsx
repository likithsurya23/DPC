"use client";

import { useShowroomEntry } from "./ShowroomEntry";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Box } from "lucide-react";

import { getButtonClassName } from "@/components/ui/Button";
import { APP_CONFIG } from "@/config/appConfig";
import { useConfigurationStore } from "@/stores/useConfigurationStore";
import { useProductStore } from "@/stores/useProductStore";
import { useShowroomStore } from "@/stores/useShowroomStore";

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
    const enterShowroom = useShowroomEntry();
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

                function handleCatalogueClick(event) {
                    if (!isCatalogueLink) return;

                    if (pathname === APP_CONFIG.routes.home) {
                        event.preventDefault();
                        resetToCatalogueState({ mountedInShowroom: false });
                        enterShowroom();
                        return;
                    }

                    if (pathname === APP_CONFIG.routes.showroom) {
                        event.preventDefault();
                        resetToCatalogueState({ mountedInShowroom: true });
                        return;
                    }

                    resetToCatalogueState({ mountedInShowroom: false });
                }

                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        onClick={isCatalogueLink ? handleCatalogueClick : undefined}
                        aria-current={isActive ? "page" : undefined}
                        className={getButtonClassName({
                            size: "compact",
                            active: isActive,
                            className: "min-h-10 px-2.5 text-xs sm:min-h-9 sm:px-4",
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
