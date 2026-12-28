package com.smartdocs.invoice.controller;

import com.smartdocs.invoice.model.Invoice;
import com.smartdocs.invoice.model.LineItem;
import com.smartdocs.invoice.model.ReviewStatus;
import com.smartdocs.invoice.repository.InvoiceRepository;
import com.smartdocs.invoice.service.AiExtractionService;
import com.smartdocs.invoice.service.InvoiceVerificationService;
import com.smartdocs.invoice.service.SampleInvoiceService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class InvoiceController {

    private final InvoiceRepository invoiceRepository;
    private final AiExtractionService aiExtractionService;
    private final InvoiceVerificationService verificationService;
    private final SampleInvoiceService sampleInvoiceService;

    public InvoiceController(InvoiceRepository invoiceRepository,
                             AiExtractionService aiExtractionService,
                             InvoiceVerificationService verificationService,
                             SampleInvoiceService sampleInvoiceService) {
        this.invoiceRepository = invoiceRepository;
        this.aiExtractionService = aiExtractionService;
        this.verificationService = verificationService;
        this.sampleInvoiceService = sampleInvoiceService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> res = new HashMap<>();
        res.put("status", "UP");
        res.put("service", "SmartDocs Invoice Verification API");
        res.put("timestamp", LocalDateTime.now().toString());
        return res;
    }

    @GetMapping("/invoices")
    public List<Invoice> getAllInvoices() {
        return invoiceRepository.findAllByOrderByUploadedAtDesc();
    }

    @GetMapping("/invoices/{id}")
    public ResponseEntity<Invoice> getInvoice(@PathVariable Long id) {
        return invoiceRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/invoices/stats")
    public Map<String, Object> getStats() {
        List<Invoice> all = invoiceRepository.findAll();
        long total = all.size();
        long looksSafe = all.stream().filter(i -> i.getStatus() == ReviewStatus.LOOKS_SAFE).count();
        long needsReview = all.stream().filter(i -> i.getStatus() == ReviewStatus.NEEDS_REVIEW).count();
        long approved = all.stream().filter(i -> i.getStatus() == ReviewStatus.APPROVED_BY_CLERK).count();
        long rejected = all.stream().filter(i -> i.getStatus() == ReviewStatus.REJECTED).count();
        long duplicates = all.stream().filter(Invoice::isPossibleDuplicate).count();

        Map<String, Object> stats = new HashMap<>();
        stats.put("total", total);
        stats.put("looksSafe", looksSafe);
        stats.put("needsReview", needsReview);
        stats.put("approved", approved);
        stats.put("rejected", rejected);
        stats.put("duplicates", duplicates);
        return stats;
    }

    @PostMapping("/invoices/upload")
    public ResponseEntity<?> uploadInvoice(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please select a PDF, PNG, or JPG invoice file."));
        }
        Invoice extracted = aiExtractionService.extractFromFile(file);
        Invoice verified = verificationService.verify(extracted);
        Invoice saved = invoiceRepository.save(verified);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PostMapping("/invoices/sample/{caseId}")
    public ResponseEntity<?> loadSample(@PathVariable int caseId) {
        try {
            Invoice sample = sampleInvoiceService.createSample(caseId);
            Invoice verified = verificationService.verify(sample);
            Invoice saved = invoiceRepository.save(verified);
            return ResponseEntity.status(HttpStatus.CREATED).body(saved);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PutMapping("/invoices/{id}")
    public ResponseEntity<Invoice> updateInvoice(@PathVariable Long id, @RequestBody InvoiceUpdateRequest request) {
        return invoiceRepository.findById(id).map(existing -> {
            existing.setVendorName(request.vendorName);
            existing.setInvoiceNumber(request.invoiceNumber);
            existing.setInvoiceDate(request.invoiceDate);
            existing.setDueDate(request.dueDate);
            existing.setSubtotal(request.subtotal);
            existing.setTaxAmount(request.taxAmount);
            existing.setGrandTotal(request.grandTotal);
            existing.setClerkNotes(request.clerkNotes);

            if (request.lineItems != null) {
                List<LineItem> updatedItems = new ArrayList<>();
                for (LineItemDto dto : request.lineItems) {
                    updatedItems.add(new LineItem(
                            dto.description,
                            dto.quantity != null ? dto.quantity : BigDecimal.ONE,
                            dto.unitPrice != null ? dto.unitPrice : BigDecimal.ZERO,
                            dto.amount != null ? dto.amount : BigDecimal.ZERO
                    ));
                }
                existing.replaceLineItems(updatedItems);
            }

            // Re-run independent verification after clerk edits
            if (existing.getStatus() == ReviewStatus.APPROVED_BY_CLERK || existing.getStatus() == ReviewStatus.REJECTED) {
                existing.setStatus(ReviewStatus.NEEDS_REVIEW);
            }
            verificationService.verify(existing);
            return ResponseEntity.ok(invoiceRepository.save(existing));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/invoices/{id}/review")
    public ResponseEntity<Invoice> reviewInvoice(@PathVariable Long id, @RequestBody ReviewDecisionRequest request) {
        return invoiceRepository.findById(id).map(existing -> {
            String action = request.action != null ? request.action.toUpperCase() : "";
            if ("APPROVE".equals(action)) {
                existing.setStatus(ReviewStatus.APPROVED_BY_CLERK);
            } else if ("REJECT".equals(action)) {
                existing.setStatus(ReviewStatus.REJECTED);
            } else {
                existing.setStatus(ReviewStatus.NEEDS_REVIEW);
            }
            existing.setReviewedBy(request.reviewedBy != null && !request.reviewedBy.isBlank() ? request.reviewedBy : "Clerk");
            existing.setReviewedAt(LocalDateTime.now());
            if (request.notes != null) {
                existing.setClerkNotes(request.notes);
            }
            return ResponseEntity.ok(invoiceRepository.save(existing));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/invoices/{id}")
    public ResponseEntity<Void> deleteInvoice(@PathVariable Long id) {
        if (!invoiceRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        invoiceRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    public static class InvoiceUpdateRequest {
        public String vendorName;
        public String invoiceNumber;
        public LocalDate invoiceDate;
        public LocalDate dueDate;
        public BigDecimal subtotal;
        public BigDecimal taxAmount;
        public BigDecimal grandTotal;
        public String clerkNotes;
        public List<LineItemDto> lineItems;
    }

    public static class LineItemDto {
        public String description;
        public BigDecimal quantity;
        public BigDecimal unitPrice;
        public BigDecimal amount;
    }

    public static class ReviewDecisionRequest {
        public String action; // APPROVE, REJECT, FLAG
        public String reviewedBy;
        public String notes;
    }
}
