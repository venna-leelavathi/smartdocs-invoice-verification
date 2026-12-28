package com.smartdocs.invoice.service;

import com.smartdocs.invoice.model.FlagSeverity;
import com.smartdocs.invoice.model.Invoice;
import com.smartdocs.invoice.model.LineItem;
import com.smartdocs.invoice.model.ReviewStatus;
import com.smartdocs.invoice.model.VerificationFlag;
import com.smartdocs.invoice.repository.InvoiceRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;

/**
 * Independent Java business-logic verification engine.
 * AI extraction confidence alone never marks an invoice as safe.
 */
@Service
public class InvoiceVerificationService {

    private static final BigDecimal TOLERANCE = new BigDecimal("0.05");
    private static final double MIN_CONFIDENCE = 0.75;

    private final InvoiceRepository invoiceRepository;

    public InvoiceVerificationService(InvoiceRepository invoiceRepository) {
        this.invoiceRepository = invoiceRepository;
    }

    public String normalizeVendor(String vendor) {
        if (vendor == null || vendor.isBlank()) {
            return "";
        }
        return vendor.toLowerCase(Locale.ROOT)
                .replaceAll("\\b(pvt|ltd|private|limited|llp|inc|corp|co)\\b", "")
                .replaceAll("[^a-z0-9]", "")
                .trim();
    }

    public String normalizeInvoiceNumber(String invoiceNumber) {
        if (invoiceNumber == null || invoiceNumber.isBlank()) {
            return "";
        }
        return invoiceNumber.toUpperCase(Locale.ROOT)
                .replaceAll("[^A-Z0-9]", "")
                .trim();
    }

    public Invoice verify(Invoice invoice) {
        invoice.clearFlags();
        invoice.setPossibleDuplicate(false);
        invoice.setDuplicateOfInvoiceId(null);

        invoice.setNormalizedVendor(normalizeVendor(invoice.getVendorName()));
        invoice.setNormalizedInvoiceNumber(normalizeInvoiceNumber(invoice.getInvoiceNumber()));

        checkMissingFields(invoice);
        checkConfidence(invoice);
        checkTotals(invoice);
        checkDuplicates(invoice);

        boolean hasCriticalOrWarning = invoice.getFlags().stream()
                .anyMatch(f -> f.getSeverity() == FlagSeverity.CRITICAL || f.getSeverity() == FlagSeverity.WARNING);

        // Preserve explicit clerk decisions unless re-editing triggers a fresh review
        if (invoice.getStatus() != ReviewStatus.APPROVED_BY_CLERK && invoice.getStatus() != ReviewStatus.REJECTED) {
            invoice.setStatus(hasCriticalOrWarning ? ReviewStatus.NEEDS_REVIEW : ReviewStatus.LOOKS_SAFE);
        }

        return invoice;
    }

    private void checkMissingFields(Invoice invoice) {
        if (isBlank(invoice.getVendorName())) {
            invoice.addFlag(new VerificationFlag(
                    "MISSING_VENDOR",
                    FlagSeverity.CRITICAL,
                    "Missing Vendor Name",
                    "Vendor name could not be extracted. Clerk must enter the vendor name before review."
            ));
        }
        if (isBlank(invoice.getInvoiceNumber())) {
            invoice.addFlag(new VerificationFlag(
                    "MISSING_INVOICE_NUMBER",
                    FlagSeverity.CRITICAL,
                    "Missing Invoice Number",
                    "Invoice number is missing or unreadable. Human review is required to prevent duplicate payments."
            ));
        }
        if (invoice.getInvoiceDate() == null) {
            invoice.addFlag(new VerificationFlag(
                    "MISSING_DATE",
                    FlagSeverity.WARNING,
                    "Missing Invoice Date",
                    "Invoice date was not found. Please verify the billing date manually."
            ));
        }
        if (invoice.getGrandTotal() == null || invoice.getGrandTotal().compareTo(BigDecimal.ZERO) <= 0) {
            invoice.addFlag(new VerificationFlag(
                    "MISSING_TOTAL",
                    FlagSeverity.CRITICAL,
                    "Missing Grand Total",
                    "Grand total is missing or zero. Verify the payable amount from the source document."
            ));
        }
    }

    private void checkConfidence(Invoice invoice) {
        Double confidence = invoice.getExtractionConfidence();
        if (confidence != null && confidence < MIN_CONFIDENCE) {
            int pct = (int) Math.round(confidence * 100);
            invoice.addFlag(new VerificationFlag(
                    "LOW_CONFIDENCE",
                    FlagSeverity.WARNING,
                    "Low Extraction Confidence (" + pct + "%)",
                    "The document appears to be a poor-quality scan or unusually formatted invoice. Manually verify every field."
            ));
        }
    }

    private void checkTotals(Invoice invoice) {
        BigDecimal itemsSum = BigDecimal.ZERO;
        if (invoice.getLineItems() != null && !invoice.getLineItems().isEmpty()) {
            for (LineItem item : invoice.getLineItems()) {
                BigDecimal amount = item.getAmount() != null ? item.getAmount() : BigDecimal.ZERO;
                itemsSum = itemsSum.add(amount);
            }
            itemsSum = itemsSum.setScale(2, RoundingMode.HALF_UP);
            invoice.setCalculatedSubtotal(itemsSum);

            if (invoice.getSubtotal() != null && itemsSum.subtract(invoice.getSubtotal()).abs().compareTo(TOLERANCE) > 0) {
                invoice.addFlag(new VerificationFlag(
                        "SUBTOTAL_MISMATCH",
                        FlagSeverity.CRITICAL,
                        "Line Items & Subtotal Mismatch",
                        String.format("Sum of line items (₹%s) does not match extracted subtotal (₹%s).",
                                itemsSum.toPlainString(), invoice.getSubtotal().setScale(2, RoundingMode.HALF_UP).toPlainString())
                ));
            }
        }

        BigDecimal baseSubtotal = invoice.getSubtotal() != null ? invoice.getSubtotal() : itemsSum;
        BigDecimal tax = invoice.getTaxAmount() != null ? invoice.getTaxAmount() : BigDecimal.ZERO;
        BigDecimal expectedTotal = baseSubtotal.add(tax).setScale(2, RoundingMode.HALF_UP);
        invoice.setCalculatedTotal(expectedTotal);

        if (invoice.getGrandTotal() != null && expectedTotal.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal diff = invoice.getGrandTotal().subtract(expectedTotal).abs();
            if (diff.compareTo(TOLERANCE) > 0) {
                invoice.addFlag(new VerificationFlag(
                        "TOTAL_MISMATCH",
                        FlagSeverity.CRITICAL,
                        "Calculation Mismatch",
                        String.format("Expected grand total ₹%s (Subtotal ₹%s + Tax ₹%s), but extracted total is ₹%s (difference: ₹%s).",
                                expectedTotal.toPlainString(),
                                baseSubtotal.setScale(2, RoundingMode.HALF_UP).toPlainString(),
                                tax.setScale(2, RoundingMode.HALF_UP).toPlainString(),
                                invoice.getGrandTotal().setScale(2, RoundingMode.HALF_UP).toPlainString(),
                                diff.setScale(2, RoundingMode.HALF_UP).toPlainString())
                ));
            }
        }
    }

    private void checkDuplicates(Invoice invoice) {
        if (isBlank(invoice.getNormalizedVendor()) || isBlank(invoice.getNormalizedInvoiceNumber())) {
            return;
        }
        List<Invoice> matches = invoiceRepository.findByNormalizedVendorAndNormalizedInvoiceNumber(
                invoice.getNormalizedVendor(),
                invoice.getNormalizedInvoiceNumber()
        );
        for (Invoice existing : matches) {
            if (invoice.getId() != null && invoice.getId().equals(existing.getId())) {
                continue;
            }
            invoice.setPossibleDuplicate(true);
            invoice.setDuplicateOfInvoiceId(existing.getId());

            StringBuilder evidence = new StringBuilder();
            evidence.append(String.format("Matches Invoice #%d from %s (%s).",
                    existing.getId(), existing.getVendorName(), existing.getInvoiceNumber()));
            if (invoice.getGrandTotal() != null && existing.getGrandTotal() != null
                    && invoice.getGrandTotal().subtract(existing.getGrandTotal()).abs().compareTo(TOLERANCE) <= 0) {
                evidence.append(" Amount also matches (₹")
                        .append(existing.getGrandTotal().setScale(2, RoundingMode.HALF_UP).toPlainString())
                        .append(").");
            }
            if (invoice.getInvoiceDate() != null && invoice.getInvoiceDate().equals(existing.getInvoiceDate())) {
                evidence.append(" Invoice date also matches (")
                        .append(existing.getInvoiceDate())
                        .append(").");
            }

            invoice.addFlag(new VerificationFlag(
                    "POSSIBLE_DUPLICATE",
                    FlagSeverity.CRITICAL,
                    "Possible Duplicate Invoice",
                    evidence.toString()
            ));
            break;
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }
}
