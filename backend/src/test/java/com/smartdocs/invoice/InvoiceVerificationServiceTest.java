package com.smartdocs.invoice;

import com.smartdocs.invoice.model.Invoice;
import com.smartdocs.invoice.model.LineItem;
import com.smartdocs.invoice.model.ReviewStatus;
import com.smartdocs.invoice.repository.InvoiceRepository;
import com.smartdocs.invoice.service.InvoiceVerificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

class InvoiceVerificationServiceTest {

    private InvoiceRepository repository;
    private InvoiceVerificationService service;

    @BeforeEach
    void setUp() {
        repository = Mockito.mock(InvoiceRepository.class);
        when(repository.findByNormalizedVendorAndNormalizedInvoiceNumber(anyString(), anyString()))
                .thenReturn(Collections.emptyList());
        service = new InvoiceVerificationService(repository);
    }

    @Test
    void cleanInvoiceLooksSafe() {
        Invoice inv = buildBaseInvoice("ABC Suppliers", "INV-1025", "9440.00");
        service.verify(inv);
        assertEquals(ReviewStatus.LOOKS_SAFE, inv.getStatus());
        assertTrue(inv.getFlags().isEmpty());
    }

    @Test
    void duplicateInvoiceIsFlagged() {
        Invoice existing = buildBaseInvoice("ABC Suppliers", "INV-1025", "9440.00");
        existing.setId(1L);
        when(repository.findByNormalizedVendorAndNormalizedInvoiceNumber("abcsuppliers", "INV1025"))
                .thenReturn(List.of(existing));

        Invoice incoming = buildBaseInvoice("ABC Suppliers Pvt. Ltd.", "inv 1025", "9440.00");
        service.verify(incoming);

        assertEquals(ReviewStatus.NEEDS_REVIEW, incoming.getStatus());
        assertTrue(incoming.isPossibleDuplicate());
        assertEquals(1L, incoming.getDuplicateOfInvoiceId());
    }

    @Test
    void missingInvoiceNumberTriggersReview() {
        Invoice inv = buildBaseInvoice("Northstar Logistics", null, "9440.00");
        service.verify(inv);
        assertEquals(ReviewStatus.NEEDS_REVIEW, inv.getStatus());
        assertTrue(inv.getFlags().stream().anyMatch(f -> "MISSING_INVOICE_NUMBER".equals(f.getCode())));
    }

    @Test
    void totalMismatchTriggersReview() {
        Invoice inv = buildBaseInvoice("Vertex Office Supplies", "VTX-2048", "10440.00");
        service.verify(inv);
        assertEquals(ReviewStatus.NEEDS_REVIEW, inv.getStatus());
        assertTrue(inv.getFlags().stream().anyMatch(f -> "TOTAL_MISMATCH".equals(f.getCode())));
    }

    @Test
    void lowConfidenceTriggersReview() {
        Invoice inv = buildBaseInvoice("Metro Print Co", "MPR-109", "9440.00");
        inv.setExtractionConfidence(0.41);
        service.verify(inv);
        assertEquals(ReviewStatus.NEEDS_REVIEW, inv.getStatus());
        assertTrue(inv.getFlags().stream().anyMatch(f -> "LOW_CONFIDENCE".equals(f.getCode())));
    }

    private Invoice buildBaseInvoice(String vendor, String number, String grandTotal) {
        Invoice inv = new Invoice();
        inv.setVendorName(vendor);
        inv.setInvoiceNumber(number);
        inv.setInvoiceDate(LocalDate.of(2026, 12, 10));
        inv.addLineItem(new LineItem("Product A", BigDecimal.ONE, new BigDecimal("5000.00"), new BigDecimal("5000.00")));
        inv.addLineItem(new LineItem("Product B", BigDecimal.ONE, new BigDecimal("3000.00"), new BigDecimal("3000.00")));
        inv.setSubtotal(new BigDecimal("8000.00"));
        inv.setTaxAmount(new BigDecimal("1440.00"));
        inv.setGrandTotal(new BigDecimal(grandTotal));
        inv.setExtractionConfidence(0.95);
        return inv;
    }
}
