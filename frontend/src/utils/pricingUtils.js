const formatterCache = new Map();

export function parseValidPrice(value) {
    return typeof value === "number" && Number.isFinite(value) && value >= 0
        ? value
        : null;
}

export function formatPrice(price, currency = "USD", options = {}) {
    const validPrice = parseValidPrice(price);
    if (validPrice === null) {
        return "Pricing pending";
    }

    const code =
        typeof currency === "string" && currency.trim()
            ? currency.trim()
            : "USD";
    const key = `${code}:${JSON.stringify(options)}`;

    let formatter = formatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: code,
            ...options,
        });
        formatterCache.set(key, formatter);
    }

    return formatter.format(validPrice);
}

export function calculateConfigurationEstimate(
    product,
    selectedAccessories = []
) {
    const basePrice = parseValidPrice(product?.price);
    const accessoryPrices = selectedAccessories.map((item) =>
        parseValidPrice(item?.price)
    );
    const hasAllAccessoryPrices = accessoryPrices.every(
        (price) => price !== null
    );

    const accessorySubtotal = hasAllAccessoryPrices
        ? accessoryPrices.reduce((sum, price) => sum + price, 0)
        : null;

    const total =
        basePrice !== null && accessorySubtotal !== null
            ? basePrice + accessorySubtotal
            : null;

    const usesSamplePricing =
        Boolean(product?.samplePricing) ||
        selectedAccessories.some((item) => Boolean(item?.samplePricing));

    const currency =
        typeof product?.currency === "string" && product.currency.trim()
            ? product.currency.trim()
            : "USD";

    return {
        basePrice,
        accessorySubtotal,
        total,
        currency,
        usesSamplePricing,
        pricingPending: total === null,
    };
}
