package com.smartdocs.invoice.service;

import com.smartdocs.invoice.model.Invoice;
import com.smartdocs.invoice.model.LineItem;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Generates the 5 synthetic SmartDocs test invoices for repeatable verification testing.
 */
@Service
public class SampleInvoiceService {

    public Invoice createSample(int caseId) {
        Invoice inv = new Invoice();
        inv.setContentType("application/pdf");
        inv.setExtractionSource("LOCAL_TEMPLATE");
        inv.setCurrency("INR");

        switch (caseId) {
            case 1 -> {
                inv.setFileName("sample-01-clean-invoice.pdf");
                inv.setVendorName("ABC Suppliers");
                inv.setInvoiceNumber("INV-1025");
                inv.setInvoiceDate(LocalDate.of(2026, 12, 10));
                inv.setDueDate(LocalDate.of(2027, 1, 9));
                inv.addLineItem(new LineItem("Product A", BigDecimal.ONE, new BigDecimal("5000.00"), new BigDecimal("5000.00")));
                inv.addLineItem(new LineItem("Product B", BigDecimal.ONE, new BigDecimal("3000.00"), new BigDecimal("3000.00")));
                inv.setSubtotal(new BigDecimal("8000.00"));
                inv.setTaxAmount(new BigDecimal("1440.00"));
                inv.setGrandTotal(new BigDecimal("9440.00"));
                inv.setExtractionConfidence(0.97);
                inv.setRawExtractedText("Vendor: ABC Suppliers\nInvoice Number: INV-1025\nInvoice Date: 2026-12-10\nProduct A: 5000.00\nProduct B: 3000.00\nSubtotal: 8000.00\nTax (18%): 1440.00\nGrand Total: 9440.00");
            }
            case 2 -> {
                inv.setFileName("sample-02-duplicate-invoice.pdf");
                inv.setVendorName("ABC Suppliers Pvt. Ltd.");
                inv.setInvoiceNumber("inv 1025");
                inv.setInvoiceDate(LocalDate.of(2026, 12, 10));
                inv.setDueDate(LocalDate.of(2027, 1, 9));
                inv.addLineItem(new LineItem("Product A", BigDecimal.ONE, new BigDecimal("5000.00"), new BigDecimal("5000.00")));
                inv.addLineItem(new LineItem("Product B", BigDecimal.ONE, new BigDecimal("3000.00"), new BigDecimal("3000.00")));
                inv.setSubtotal(new BigDecimal("8000.00"));
                inv.setTaxAmount(new BigDecimal("1440.00"));
                inv.setGrandTotal(new BigDecimal("9440.00"));
                inv.setExtractionConfidence(0.95);
                inv.setRawExtractedText("Vendor: ABC Suppliers Pvt. Ltd.\nInvoice No: inv 1025\nInvoice Date: 2026-12-10\nSubtotal: 8000.00\nTax: 1440.00\nGrand Total: 9440.00");
            }
            case 3 -> {
                inv.setFileName("sample-03-missing-invoice-number.pdf");
                inv.setVendorName("Northstar Logistics");
                inv.setInvoiceNumber(null);
                inv.setInvoiceDate(LocalDate.of(2026, 12, 14));
                inv.setDueDate(LocalDate.of(2027, 1, 13));
                inv.addLineItem(new LineItem("Freight Delivery - Zone B", BigDecimal.ONE, new BigDecimal("4200.00"), new BigDecimal("4200.00")));
                inv.setSubtotal(new BigDecimal("4200.00"));
                inv.setTaxAmount(new BigDecimal("756.00"));
                inv.setGrandTotal(new BigDecimal("4956.00"));
                inv.setExtractionConfidence(0.89);
                inv.setRawExtractedText("Vendor: Northstar Logistics\nInvoice Number: [UNREADABLE]\nInvoice Date: 2026-12-14\nSubtotal: 4200.00\nTax: 756.00\nGrand Total: 4956.00");
            }
            case 4 -> {
                inv.setFileName("sample-04-total-mismatch.pdf");
                inv.setVendorName("Vertex Office Supplies");
                inv.setInvoiceNumber("VTX-2048");
                inv.setInvoiceDate(LocalDate.of(2026, 12, 18));
                inv.setDueDate(LocalDate.of(2027, 1, 17));
                inv.addLineItem(new LineItem("Product A", BigDecimal.ONE, new BigDecimal("5000.00"), new BigDecimal("5000.00")));
                inv.addLineItem(new LineItem("Product B", BigDecimal.ONE, new BigDecimal("3000.00"), new BigDecimal("3000.00")));
                inv.setSubtotal(new BigDecimal("8000.00"));
                inv.setTaxAmount(new BigDecimal("1440.00"));
                inv.setGrandTotal(new BigDecimal("10440.00"));
                inv.setExtractionConfidence(0.93);
                inv.setRawExtractedText("Vendor: Vertex Office Supplies\nInvoice Number: VTX-2048\nProduct A: 5000.00\nProduct B: 3000.00\nSubtotal: 8000.00\nTax: 1440.00\nGrand Total: 10440.00 (mismatch)");
            }
            case 5 -> {
                inv.setFileName("sample-05-low-quality-scan.png");
                inv.setContentType("image/png");
                inv.setVendorName("Metro Print Co");
                inv.setInvoiceNumber("MPR-??9");
                inv.setInvoiceDate(null);
                inv.addLineItem(new LineItem("Brochure printing (blurred)", BigDecimal.ONE, new BigDecimal("2500.00"), new BigDecimal("2500.00")));
                inv.setSubtotal(new BigDecimal("2500.00"));
                inv.setTaxAmount(new BigDecimal("450.00"));
                inv.setGrandTotal(new BigDecimal("2950.00"));
                inv.setExtractionConfidence(0.41);
                inv.setRawExtractedText("[LOW QUALITY SCAN] Ven?or: Metro Pr!nt Co | Inv: MPR-??9 | Date: unreadable | Total: ~2950");
            }
            default -> throw new IllegalArgumentException("Unknown sample case id: " + caseId + " (expected 1..5)");
        }
        return inv;
    }
}
