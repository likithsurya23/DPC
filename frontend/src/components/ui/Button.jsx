export function getButtonClassName({
    size = "default",
    iconOnly = false,
    active = false,
    className = "",
} = {}) {
    return [
        "dpc-btn",
        "pointer-events-auto",
        size === "compact" ? "dpc-btn--compact" : "",
        iconOnly ? "dpc-btn--icon" : "",
        active ? "dpc-btn--active" : "",
        className,
    ]
        .filter(Boolean)
        .join(" ");
}

export default function Button({
    children,
    icon: Icon = null,
    iconSize = 16,
    iconClassName = "",
    size = "default",
    iconOnly = false,
    active = false,
    type = "button",
    className = "",
    ...props
}) {
    return (
        <button
            {...props}
            type={type}
            className={getButtonClassName({ size, iconOnly, active, className })}
        >
            {Icon && (
                <Icon
                    size={iconSize}
                    strokeWidth={2.1}
                    className={iconClassName}
                    aria-hidden="true"
                />
            )}
            {children && (
                <span className="text-center leading-tight">
                    {children}
                </span>
            )}
        </button>
    );
}
