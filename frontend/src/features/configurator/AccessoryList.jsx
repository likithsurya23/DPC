"use client";

import { useId } from "react";
import AccessoryItem from "./AccessoryItem";

const GROUP_TITLES = {
    "bp-tr12-group": "Paper Feed",
};

const DISPLAY_ORDER = {
    "bp-tr12-group": ["bp-tr12", "bp-tr12-variant"],
    optional: ["tray-de12", "finisher-fn15", "large-capacitor-lc10"],
};

function sortGroupAccessories(items, preferredOrder = []) {
    if (preferredOrder.length === 0) {
        return [...items];
    }

    const rankById = new Map(
        preferredOrder.map((id, index) => [id, index])
    );

    return [...items].sort((a, b) => {
        const rankA = rankById.get(a.id) ?? preferredOrder.length;
        const rankB = rankById.get(b.id) ?? preferredOrder.length;
        return rankA - rankB;
    });
}

function formatGroupTitle(groupKey) {
    if (GROUP_TITLES[groupKey]) {
        return GROUP_TITLES[groupKey];
    }

    return groupKey
        .replace(/-group$/i, "")
        .split("-")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
}

export default function AccessoryList({
    accessories = [],
    selectedIds = [],
    onToggle,
}) {
    const baseRadioId = useId();

    if (accessories.length === 0) {
        return (
            <p className="py-8 text-center text-sm text-gray-500">
                No accessories available.
            </p>
        );
    }

    const exclusiveGroupsMap = new Map();
    const optionalItems = [];

    for (const accessory of accessories) {
        if (accessory.exclusiveGroup) {
            if (!exclusiveGroupsMap.has(accessory.exclusiveGroup)) {
                exclusiveGroupsMap.set(accessory.exclusiveGroup, []);
            }
            exclusiveGroupsMap.get(accessory.exclusiveGroup).push(accessory);
        } else {
            optionalItems.push(accessory);
        }
    }

    const groups = [
        ...Array.from(exclusiveGroupsMap.entries()).map(([groupKey, items]) => ({
            title: formatGroupTitle(groupKey),
            description: "Select one",
            radioName: `${baseRadioId}-${groupKey}`,
            items: sortGroupAccessories(items, DISPLAY_ORDER[groupKey]),
        })),
        {
            title: "Optional Accessories",
            items: sortGroupAccessories(optionalItems, DISPLAY_ORDER.optional),
        },
    ];

    return (
        <div className="space-y-2.5 md:space-y-4">
            {groups.filter((group) => group.items.length > 0).map((group) => (
                <fieldset key={group.title} className="min-w-0 space-y-1.5 md:space-y-2">
                    <legend className="text-xs font-bold text-slate-900 md:text-sm">
                        {group.title}
                    </legend>

                    {group.description && (
                        <p className="text-[11px] text-slate-500 md:text-xs">
                            {group.description}
                        </p>
                    )}

                    {group.items.map((accessory) => (
                        <AccessoryItem
                            key={accessory.id}
                            accessory={accessory}
                            selected={selectedIds.includes(accessory.id)}
                            onToggle={onToggle}
                            radioName={group.radioName}
                        />
                    ))}
                </fieldset>
            ))}
        </div>
    );
}