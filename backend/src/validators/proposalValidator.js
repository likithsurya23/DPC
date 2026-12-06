import AppError from "../utils/appError.js";
import { validateAndResolveConfiguration } from "./configurationValidator.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_QUANTITY = 999;

function sanitizeText(value, maxLength) {
    if (typeof value !== "string") return "";
    return value.trim().slice(0, maxLength);
}

export async function validateAndResolveProposal({
    productId,
    accessoryIds = [],
    customerName,
    companyName,
    customerEmail = "",
    salesRepName,
    quantity = 1,
    remarks = "",
} = {}) {
    const cleanCustomerName = sanitizeText(customerName, 120);
    if (!cleanCustomerName) {
        throw new AppError("Customer name is required.", 400);
    }

    const cleanCompanyName = sanitizeText(companyName, 140);
    if (!cleanCompanyName) {
        throw new AppError("Company / Organization is required.", 400);
    }

    const cleanSalesRepName = sanitizeText(salesRepName, 120);
    if (!cleanSalesRepName) {
        throw new AppError("Sales representative name is required.", 400);
    }

    const cleanEmail = sanitizeText(customerEmail, 160);
    if (cleanEmail && !EMAIL_PATTERN.test(cleanEmail)) {
        throw new AppError("Please enter a valid customer email address.", 400);
    }

    const parsedQuantity = Number(quantity);
    if (
        !Number.isInteger(parsedQuantity) ||
        parsedQuantity < 1 ||
        parsedQuantity > MAX_QUANTITY
    ) {
        throw new AppError(
            `Printer quantity must be a whole number between 1 and ${MAX_QUANTITY}.`,
            400
        );
    }

    const cleanRemarks = sanitizeText(remarks, 1000);

    const resolvedConfig = await validateAndResolveConfiguration({
        productId,
        accessoryIds,
    });

    return {
        ...resolvedConfig,
        customerName: cleanCustomerName,
        companyName: cleanCompanyName,
        customerEmail: cleanEmail,
        salesRepName: cleanSalesRepName,
        quantity: parsedQuantity,
        remarks: cleanRemarks,
    };
}
