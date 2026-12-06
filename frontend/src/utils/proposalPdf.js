const encoder = new TextEncoder();

function escapePdfText(text) {
    return String(text ?? "")
        .replace(/[^\x20-\x7E]/g, " ")
        .replace(/\\/g, "\\\\")
        .replace(/\(/g, "\\(")
        .replace(/\)/g, "\\)");
}

function formatPdfCurrency(amount, currency = "INR") {
    if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
        return "Price on request";
    }
    const formatted = Number(amount).toLocaleString("en-IN", {
        maximumFractionDigits: Number.isInteger(Number(amount)) ? 0 : 2,
    });
    return `${currency || "INR"} ${formatted}`;
}

function wrapLines(text, maxChars) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines = [];
    let current = "";
    for (const word of words) {
        if (!current) {
            current = word;
        } else if (current.length + 1 + word.length <= maxChars) {
            current += ` ${word}`;
        } else {
            lines.push(current);
            current = word;
        }
    }
    if (current) lines.push(current);
    return lines;
}

function decodeJpegDataUrl(dataUrl) {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/jpeg;base64,")) {
        return null;
    }
    const base64 = dataUrl.slice("data:image/jpeg;base64,".length);
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }

    // Parse SOF0 / SOF2 markers for width and height
    let i = 2;
    while (i + 9 < bytes.length) {
        if (bytes[i] !== 0xff) break;
        const marker = bytes[i + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
            const height = (bytes[i + 5] << 8) | bytes[i + 6];
            const width = (bytes[i + 7] << 8) | bytes[i + 8];
            return { bytes, width, height };
        }
        const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
        if (segLen < 2) break;
        i += 2 + segLen;
    }
    return null;
}

function canvasToJpegDataUrl(canvas, background = "#ffffff") {
    if (!canvas) return "";
    try {
        const tmp = document.createElement("canvas");
        tmp.width = canvas.width;
        tmp.height = canvas.height;
        const ctx = tmp.getContext("2d");
        if (!ctx) return "";
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, tmp.width, tmp.height);
        ctx.drawImage(canvas, 0, 0);
        return tmp.toDataURL("image/jpeg", 0.94);
    } catch {
        return "";
    }
}

export function captureLiveShowroomPreview() {
    return new Promise((resolve) => {
        let settled = false;
        const timer = window.setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve("");
            }
        }, 600);

        window.dispatchEvent(
            new CustomEvent("dpc:capture-preview", {
                detail: {
                    resolve: (dataUrl) => {
                        if (settled) return;
                        settled = true;
                        window.clearTimeout(timer);
                        resolve(dataUrl || "");
                    },
                },
            })
        );
    });
}

export function generateProposalPdfBlob({
    proposal,
    productName,
    accessories = [],
    previewDataUrl = "",
    qrCanvas = null,
    shareURL = "",
}) {
    const pageW = 595.28; // A4 pt
    const pageH = 841.89;
    const margin = 40;
    const contentW = pageW - margin * 2;

    const previewJpeg = decodeJpegDataUrl(previewDataUrl);
    const qrDataUrl = canvasToJpegDataUrl(qrCanvas, "#ffffff");
    const qrJpeg = decodeJpegDataUrl(qrDataUrl);

    const cmds = [];
    const text = (x, y, str, { font = "F1", size = 10, color = "0.09 0.13 0.21" } = {}) => {
        cmds.push(`BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfText(str)}) Tj ET`);
    };
    const rectFill = (x, y, w, h, rgb) => {
        cmds.push(`${rgb} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
    };
    const rectStroke = (x, y, w, h, rgb, lineW = 0.75) => {
        cmds.push(`${lineW} w ${rgb} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
    };

    // Top SHARP red accent bar & header background
    rectFill(0, pageH - 8, pageW, 8, "0.84 0.10 0.13");
    rectFill(0, pageH - 86, pageW, 78, "0.97 0.97 0.98");
    text(margin, pageH - 42, "SHARP", { font: "F2", size: 24, color: "0.84 0.10 0.13" });
    text(margin, pageH - 58, "DIGITAL PRODUCT CATALOGUE  |  CUSTOMER SALES PROPOSAL", {
        font: "F2",
        size: 8.5,
        color: "0.28 0.32 0.38",
    });

    const preparedDate = proposal?.preparedAt
        ? new Date(proposal.preparedAt).toLocaleDateString("en-IN", {
              year: "numeric",
              month: "short",
              day: "2-digit",
          })
        : new Date().toLocaleDateString("en-IN", {
              year: "numeric",
              month: "short",
              day: "2-digit",
          });

    text(pageW - margin - 175, pageH - 40, `Ref: ${proposal?.proposalId || "-"}`, {
        font: "F2",
        size: 9.5,
        color: "0.09 0.13 0.21",
    });
    text(pageW - margin - 175, pageH - 55, `Date: ${preparedDate}`, {
        font: "F1",
        size: 9,
        color: "0.35 0.39 0.46",
    });

    // Customer & Sales Rep cards
    let cursorY = pageH - 104;
    const cardH = 74;
    const halfW = (contentW - 12) / 2;
    rectFill(margin, cursorY - cardH, halfW, cardH, "0.98 0.98 0.99");
    rectStroke(margin, cursorY - cardH, halfW, cardH, "0.85 0.87 0.90");
    text(margin + 10, cursorY - 16, "PREPARED FOR", { font: "F2", size: 8, color: "0.84 0.10 0.13" });
    text(margin + 10, cursorY - 31, proposal?.customerName || "-", { font: "F2", size: 10.5 });
    text(margin + 10, cursorY - 45, proposal?.companyName || "-", { font: "F1", size: 9.5, color: "0.25 0.30 0.38" });
    if (proposal?.customerEmail) {
        text(margin + 10, cursorY - 59, proposal.customerEmail, { font: "F1", size: 8.5, color: "0.40 0.45 0.52" });
    }

    const rightX = margin + halfW + 12;
    rectFill(rightX, cursorY - cardH, halfW, cardH, "0.98 0.98 0.99");
    rectStroke(rightX, cursorY - cardH, halfW, cardH, "0.85 0.87 0.90");
    text(rightX + 10, cursorY - 16, "SALES REPRESENTATIVE", { font: "F2", size: 8, color: "0.84 0.10 0.13" });
    text(rightX + 10, cursorY - 31, proposal?.salesRepName || "-", { font: "F2", size: 10.5 });
    text(rightX + 10, cursorY - 45, `Quantity: ${proposal?.quantity || 1} unit(s)`, {
        font: "F1",
        size: 9.5,
        color: "0.25 0.30 0.38",
    });
    text(rightX + 10, cursorY - 59, `Config ID: ${(proposal?.configurationId || "").slice(0, 14)}...`, {
        font: "F1",
        size: 8.5,
        color: "0.40 0.45 0.52",
    });

    // Configured 3D preview & product title section
    cursorY -= cardH + 16;
    const previewBoxH = 165;
    rectFill(margin, cursorY - previewBoxH, contentW, previewBoxH, "0.96 0.97 0.98");
    rectStroke(margin, cursorY - previewBoxH, contentW, previewBoxH, "0.85 0.87 0.90");

    if (previewJpeg) {
        const maxImgW = 220;
        const maxImgH = previewBoxH - 16;
        const scale = Math.min(maxImgW / previewJpeg.width, maxImgH / previewJpeg.height);
        const drawW = previewJpeg.width * scale;
        const drawH = previewJpeg.height * scale;
        const imgX = margin + 10;
        const imgY = cursorY - previewBoxH + (previewBoxH - drawH) / 2;
        cmds.push(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${imgX.toFixed(2)} ${imgY.toFixed(2)} cm /Im1 Do Q`);
    }

    const infoX = margin + 244;
    text(infoX, cursorY - 22, "CONFIGURED PRINTER", { font: "F2", size: 8, color: "0.84 0.10 0.13" });
    text(infoX, cursorY - 40, productName || proposal?.productId || "Configured Printer", {
        font: "F2",
        size: 13,
    });
    text(infoX, cursorY - 58, `Selected Accessories: ${accessories.length}`, {
        font: "F1",
        size: 9.5,
        color: "0.30 0.35 0.42",
    });
    text(infoX, cursorY - 82, `Unit Price: ${formatPdfCurrency(proposal?.unitPrice, proposal?.currency)}`, {
        font: "F2",
        size: 10,
    });
    text(infoX, cursorY - 98, `Quantity: ${proposal?.quantity || 1}`, {
        font: "F1",
        size: 9.5,
        color: "0.25 0.30 0.38",
    });
    rectFill(infoX, cursorY - 142, 3, 28, "0.84 0.10 0.13");
    text(infoX + 10, cursorY - 124, "ESTIMATED TOTAL", { font: "F2", size: 8, color: "0.35 0.39 0.46" });
    text(infoX + 10, cursorY - 139, formatPdfCurrency(proposal?.estimatedTotal, proposal?.currency), {
        font: "F2",
        size: 13.5,
        color: "0.72 0.07 0.10",
    });

    // Itemized pricing table
    cursorY -= previewBoxH + 18;
    text(margin, cursorY, "ITEMIZED CONFIGURATION & PRICING", { font: "F2", size: 9, color: "0.84 0.10 0.13" });
    cursorY -= 8;
    rectFill(margin, cursorY - 20, contentW, 20, "0.93 0.94 0.96");
    text(margin + 8, cursorY - 13, "Item", { font: "F2", size: 8.5 });
    text(pageW - margin - 105, cursorY - 13, "Unit Price", { font: "F2", size: 8.5 });
    cursorY -= 20;

    const rows = [
        {
            name: `${productName || proposal?.productId} (Base Unit)`,
            price: formatPdfCurrency(proposal?.unitBasePrice, proposal?.currency),
        },
        ...accessories.map((acc) => ({
            name: acc.name,
            price: formatPdfCurrency(acc.price, acc.currency || proposal?.currency),
        })),
    ];

    rows.slice(0, 7).forEach((row, index) => {
        const rowY = cursorY - 18;
        if (index % 2 === 1) {
            rectFill(margin, rowY, contentW, 18, "0.98 0.98 0.99");
        }
        rectStroke(margin, rowY, contentW, 18, "0.89 0.90 0.93", 0.4);
        text(margin + 8, rowY + 5.5, row.name.slice(0, 62), { font: "F1", size: 8.8 });
        text(pageW - margin - 105, rowY + 5.5, row.price, { font: "F1", size: 8.8, color: "0.72 0.07 0.10" });
        cursorY = rowY;
    });

    // Remarks section if present
    if (proposal?.remarks) {
        cursorY -= 16;
        text(margin, cursorY, "CUSTOMER REQUIREMENTS & REMARKS", { font: "F2", size: 8.5, color: "0.84 0.10 0.13" });
        cursorY -= 14;
        const remarkLines = wrapLines(proposal.remarks, 86).slice(0, 3);
        remarkLines.forEach((line) => {
            text(margin, cursorY, line, { font: "F1", size: 8.8, color: "0.25 0.30 0.38" });
            cursorY -= 12;
        });
    }

    // Bottom interactive configuration link + QR code + disclaimer
    const bottomBoxY = 58;
    const bottomBoxH = 92;
    rectFill(margin, bottomBoxY, contentW, bottomBoxH, "0.97 0.97 0.98");
    rectStroke(margin, bottomBoxY, contentW, bottomBoxH, "0.85 0.87 0.90");

    if (qrJpeg) {
        const qrSize = 74;
        const qrX = pageW - margin - qrSize - 9;
        const qrY = bottomBoxY + 9;
        cmds.push(`q ${qrSize} 0 0 ${qrSize} ${qrX.toFixed(2)} ${qrY.toFixed(2)} cm /Im2 Do Q`);
    }

    text(margin + 12, bottomBoxY + 72, "INTERACTIVE 3D CONFIGURATION LINK", {
        font: "F2",
        size: 8.5,
        color: "0.84 0.10 0.13",
    });
    text(margin + 12, bottomBoxY + 56, "Scan the QR code or click below to open this configuration in 3D:", {
        font: "F1",
        size: 8.5,
        color: "0.30 0.35 0.42",
    });
    const linkY = bottomBoxY + 38;
    const displayUrl = (shareURL || "").slice(0, 74);
    text(margin + 12, linkY, displayUrl, {
        font: "F2",
        size: 8,
        color: "0.10 0.32 0.65",
    });
    text(
        margin + 12,
        bottomBoxY + 14,
        "Disclaimer: Indicative pricing for demonstration purposes. Final commercial terms may vary.",
        { font: "F1", size: 7.5, color: "0.45 0.49 0.56" }
    );

    const contentStream = encoder.encode(cmds.join("\n"));

    // Assemble PDF objects
    const objects = [];
    const addObj = (bodyParts) => {
        objects.push(bodyParts);
        return objects.length;
    };

    const catalogId = addObj([encoder.encode("<< /Type /Catalog /Pages 2 0 R >>")]);
    const pagesId = addObj([encoder.encode("<< /Type /Pages /Kids [3 0 R] /Count 1 >>")]);

    const xObjectEntries = [];
    let im1Id = null;
    let im2Id = null;

    // Reserve object IDs after page(3), font1(4), font2(5), content(6), linkAnnot(7)
    const pageId = addObj([]);
    const font1Id = addObj([encoder.encode("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")]);
    const font2Id = addObj([encoder.encode("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")]);
    const contentId = addObj([
        encoder.encode(`<< /Length ${contentStream.length} >>\nstream\n`),
        contentStream,
        encoder.encode("\nendstream"),
    ]);

    const linkAnnotId = addObj([
        encoder.encode(
            `<< /Type /Annot /Subtype /Link /Rect [${(margin + 10).toFixed(2)} ${(linkY - 4).toFixed(2)} ${(pageW - margin - 95).toFixed(2)} ${(linkY + 12).toFixed(2)}] /Border [0 0 0] /A << /Type /Action /S /URI /URI (${escapePdfText(shareURL)}) >> >>`
        ),
    ]);

    if (previewJpeg) {
        im1Id = addObj([
            encoder.encode(
                `<< /Type /XObject /Subtype /Image /Width ${previewJpeg.width} /Height ${previewJpeg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${previewJpeg.bytes.length} >>\nstream\n`
            ),
            previewJpeg.bytes,
            encoder.encode("\nendstream"),
        ]);
        xObjectEntries.push(`/Im1 ${im1Id} 0 R`);
    }

    if (qrJpeg) {
        im2Id = addObj([
            encoder.encode(
                `<< /Type /XObject /Subtype /Image /Width ${qrJpeg.width} /Height ${qrJpeg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${qrJpeg.bytes.length} >>\nstream\n`
            ),
            qrJpeg.bytes,
            encoder.encode("\nendstream"),
        ]);
        xObjectEntries.push(`/Im2 ${im2Id} 0 R`);
    }

    const xObjDict = xObjectEntries.length ? `/XObject << ${xObjectEntries.join(" ")} >>` : "";
    objects[pageId - 1] = [
        encoder.encode(
            `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${font1Id} 0 R /F2 ${font2Id} 0 R >> ${xObjDict} >> /Contents ${contentId} 0 R /Annots [${linkAnnotId} 0 R] >>`
        ),
    ];

    void catalogId;

    const chunks = [encoder.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
    let byteOffset = chunks[0].length;
    const offsets = [0];

    objects.forEach((parts, index) => {
        offsets.push(byteOffset);
        const head = encoder.encode(`${index + 1} 0 obj\n`);
        const tail = encoder.encode("\nendobj\n");
        chunks.push(head, ...parts, tail);
        byteOffset += head.length + parts.reduce((acc, p) => acc + p.length, 0) + tail.length;
    });

    const xrefStart = byteOffset;
    const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
    for (let i = 1; i < offsets.length; i++) {
        xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    }
    xrefLines.push(
        `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
    );
    chunks.push(encoder.encode(xrefLines.join("")));

    return new Blob(chunks, { type: "application/pdf" });
}
