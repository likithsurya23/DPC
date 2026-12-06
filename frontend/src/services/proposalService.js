import { apiRequest } from "./api";
import { getConfigurationPageURL } from "@/config/apiConfig";

export async function createProposal({
    productId,
    accessoryIds = [],
    customerName,
    companyName,
    customerEmail = "",
    salesRepName,
    quantity = 1,
    remarks = "",
}) {
    const response = await apiRequest("/proposals", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            productId,
            accessoryIds,
            customerName,
            companyName,
            customerEmail,
            salesRepName,
            quantity,
            remarks,
        }),
    });

    const proposal = response?.data;

    if (!proposal?.proposalId || !proposal?.configurationId) {
        throw new Error("Unable to save sales proposal.");
    }

    return {
        ...proposal,
        shareURL: getConfigurationPageURL(proposal.configurationId),
    };
}
