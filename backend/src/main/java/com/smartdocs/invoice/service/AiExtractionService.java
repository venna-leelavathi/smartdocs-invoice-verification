package com.smartdocs.invoice.service;

import com.smartdocs.invoice.model.Invoice;
import com.smartdocs.invoice.model.LineItem;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts structured invoice fields from uploaded PDF or image files.
 * Uses local Apache PDFBox parsing by default so sensitive data never leaves the machine
 * unless an external AI_API_KEY is explicitly configured.
 */
@Service
public class AiExtractionService {

    @Value("${app.ai.api-key:}")
    private String aiApiKey;

    public Invoice extractFromFile(MultipartFile file) {
        Invoice invoice = new Invoice();
        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "uploaded-invoice";
        invoice.setFileName(fileName);
        invoice.setContentType(file.getContentType() != null ? file.getContentType() : "application/octet-stream");

        String rawText = "";
        boolean isPdf = fileName.toLowerCase().endsWith(".pdf")
                || (file.getContentType() != null && file.getContentType().toLowerCase().contains("pdf"));

        if (isPdf) {
            try (PDDocument doc = Loader.loadPDF(file.getBytes())) {
                PDFTextStripper stripper = new PDFTextStripper();
                rawText = stripper.getText(doc);
                invoice.setExtractionSource(hasAiKey() ? "EXTERNAL_AI_CONFIGURED_LOCAL_PARSE" : "LOCAL_PDFBOX");
            } catch (Exception e) {
                rawText = "";
                invoice.setExtractionSource("LOCAL_PDFBOX_ERROR");
                invoice.setExtractionConfidence(0.42);
            }
        } else {
            invoice.setExtractionSource(hasAiKey() ? "EXTERNAL_AI_CONFIGURED_OCR_PENDING" : "LOCAL_IMAGE_OCR_STUB");
            rawText = "Image uploaded: " + fileName + " (configure OCR/AI provider for pixel text extraction)";
            invoice.setExtractionConfidence(0.48);
        }

        invoice.setRawExtractedText(rawText.length() > 3800 ? rawText.substring(0, 3800) : rawText);

        if (isPdf && !rawText.isBlank()) {
            parseTextIntoInvoice(rawText, invoice);
            if (invoice.getExtractionConfidence() == null || invoice.getExtractionConfidence() == 1.0) {
                boolean hasCore = invoice.getVendorName() != null && invoice.getInvoiceNumber() != null && invoice.getGrandTotal() != null;
                invoice.setExtractionConfidence(hasCore ? 0.94 : 0.65);
            }
        } else if (invoice.getVendorName() == null) {
            invoice.setVendorName(null);
            invoice.setInvoiceNumber(null);
            invoice.setCurrency("INR");
        }

        return invoice;
    }

    private void parseTextIntoInvoice(String text, Invoice invoice) {
        String vendor = matchFirst(text, "(?i)Vendor\\s*[:\\-]\\s*(.+)");
        if (vendor == null) {
            vendor = matchFirst(text, "(?i)From\\s*[:\\-]\\s*(.+)");
        }
        if (vendor != null) invoice.setVendorName(vendor.trim());

        String invNo = matchFirst(text, "(?i)Invoice\\s*(?:Number|No\\.?|#)\\s*[:\\-]?\\s*([A-Z0-9\\-/]+)");
        if (invNo != null) invoice.setInvoiceNumber(invNo.trim());

        String dateStr = matchFirst(text, "(?i)Invoice\\s*Date\\s*[:\\-]?\\s*(\\d{4}-\\d{2}-\\d{2})");
        if (dateStr != null) {
            try { invoice.setInvoiceDate(LocalDate.parse(dateStr)); } catch (Exception ignored) {}
        }

        String subtotalStr = matchFirst(text, "(?i)Subtotal\\s*[:\\-]?\\s*(?:₹|INR|Rs\\.?|\\$)?\\s*([\\d,]+(?:\\.\\d{1,2})?)");
        if (subtotalStr != null) invoice.setSubtotal(parseAmount(subtotalStr));

        String taxStr = matchFirst(text, "(?i)(?:Tax|GST|VAT)\\s*[:\\-]?\\s*(?:₹|INR|Rs\\.?|\\$)?\\s*([\\d,]+(?:\\.\\d{1,2})?)");
        if (taxStr != null) invoice.setTaxAmount(parseAmount(taxStr));

        String totalStr = matchFirst(text, "(?i)(?:Grand\\s*Total|Total\\s*Due|Total)\\s*[:\\-]?\\s*(?:₹|INR|Rs\\.?|\\$)?\\s*([\\d,]+(?:\\.\\d{1,2})?)");
        if (totalStr != null) invoice.setGrandTotal(parseAmount(totalStr));

        if (invoice.getSubtotal() != null) {
            invoice.addLineItem(new LineItem("Extracted invoice items", BigDecimal.ONE, invoice.getSubtotal(), invoice.getSubtotal()));
        }
    }

    private String matchFirst(String text, String regex) {
        Matcher m = Pattern.compile(regex).matcher(text);
        if (m.find()) {
            return m.group(1);
        }
        return null;
    }

    private BigDecimal parseAmount(String raw) {
        try {
            return new BigDecimal(raw.replace(",", "").trim());
        } catch (Exception e) {
            return null;
        }
    }

    private boolean hasAiKey() {
        return aiApiKey != null && !aiApiKey.isBlank();
    }
}
