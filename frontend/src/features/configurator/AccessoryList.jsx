"use client";

import { useId } from "react";
import AccessoryItem from "./AccessoryItem";

const paperFeedIds = ["bp-tr12", "bp-tr12-variant"];

export default function AccessoryList({
    accessories = [],
    selectedIds = [],
    onToggle,
}) {
    const paperFeedName = useId();

    if (accessories.length === 0) {
        return (
            <p className="py-8 text-center text-sm text-gray-500">
                No accessories available.
            </p>
        );
    }

    const groups = [
        {
            title: "Paper Feed",
            description: "Select one",
            radioName: paperFeedName,
            items: paperFeedIds
                .map((id) => accessories.find((item) => item.id === id))
                .filter(Boolean),
        },
        {
            title: "Optional Accessories",
            items: accessories.filter((item) => !paperFeedIds.includes(item.id)),
        },
    ];

    return (
        <div className="space-y-4">
            {groups.filter((group) => group.items.length > 0).map((group) => (
                <fieldset key={group.title} className="min-w-0 space-y-2">
                    <legend className="text-sm font-bold text-slate-900">
                        {group.title}
                    </legend>

                    {group.description && (
                        <p className="text-xs text-slate-500">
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