package com.smartdocs.invoice.model;

import com.fasterxml.jackson.annotation.JsonManagedReference;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "invoices")
public class Invoice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String fileName;
    private String contentType;
    private String extractionSource; // LOCAL_PDFBOX, LOCAL_TEMPLATE, EXTERNAL_AI

    private String vendorName;
    private String normalizedVendor;
    private String invoiceNumber;
    private String normalizedInvoiceNumber;
    private LocalDate invoiceDate;
    private LocalDate dueDate;
    private String currency = "INR";

    @Column(precision = 12, scale = 2)
    private BigDecimal subtotal;

    @Column(precision = 12, scale = 2)
    private BigDecimal taxAmount;

    @Column(precision = 12, scale = 2)
    private BigDecimal grandTotal;

    @Column(precision = 12, scale = 2)
    private BigDecimal calculatedSubtotal;

    @Column(precision = 12, scale = 2)
    private BigDecimal calculatedTotal;

    private Double extractionConfidence = 1.0;

    @Enumerated(EnumType.STRING)
    private ReviewStatus status = ReviewStatus.NEEDS_REVIEW;

    private boolean possibleDuplicate = false;
    private Long duplicateOfInvoiceId;

    @Column(length = 1000)
    private String clerkNotes;

    private String reviewedBy;
    private LocalDateTime reviewedAt;
    private LocalDateTime uploadedAt = LocalDateTime.now();

    @Column(length = 4000)
    private String rawExtractedText;

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @JsonManagedReference
    private List<LineItem> lineItems = new ArrayList<>();

    @OneToMany(mappedBy = "invoice", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @JsonManagedReference
    private List<VerificationFlag> flags = new ArrayList<>();

    public void addLineItem(LineItem item) {
        item.setInvoice(this);
        this.lineItems.add(item);
    }

    public void replaceLineItems(List<LineItem> items) {
        this.lineItems.clear();
        if (items != null) {
            for (LineItem item : items) {
                addLineItem(item);
            }
        }
    }

    public void addFlag(VerificationFlag flag) {
        flag.setInvoice(this);
        this.flags.add(flag);
    }

    public void clearFlags() {
        this.flags.clear();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getFileName() { return fileName; }
    public void setFileName(String fileName) { this.fileName = fileName; }

    public String getContentType() { return contentType; }
    public void setContentType(String contentType) { this.contentType = contentType; }

    public String getExtractionSource() { return extractionSource; }
    public void setExtractionSource(String extractionSource) { this.extractionSource = extractionSource; }

    public String getVendorName() { return vendorName; }
    public void setVendorName(String vendorName) { this.vendorName = vendorName; }

    public String getNormalizedVendor() { return normalizedVendor; }
    public void setNormalizedVendor(String normalizedVendor) { this.normalizedVendor = normalizedVendor; }

    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }

    public String getNormalizedInvoiceNumber() { return normalizedInvoiceNumber; }
    public void setNormalizedInvoiceNumber(String normalizedInvoiceNumber) { this.normalizedInvoiceNumber = normalizedInvoiceNumber; }

    public LocalDate getInvoiceDate() { return invoiceDate; }
    public void setInvoiceDate(LocalDate invoiceDate) { this.invoiceDate = invoiceDate; }

    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public BigDecimal getSubtotal() { return subtotal; }
    public void setSubtotal(BigDecimal subtotal) { this.subtotal = subtotal; }

    public BigDecimal getTaxAmount() { return taxAmount; }
    public void setTaxAmount(BigDecimal taxAmount) { this.taxAmount = taxAmount; }

    public BigDecimal getGrandTotal() { return grandTotal; }
    public void setGrandTotal(BigDecimal grandTotal) { this.grandTotal = grandTotal; }

    public BigDecimal getCalculatedSubtotal() { return calculatedSubtotal; }
    public void setCalculatedSubtotal(BigDecimal calculatedSubtotal) { this.calculatedSubtotal = calculatedSubtotal; }

    public BigDecimal getCalculatedTotal() { return calculatedTotal; }
    public void setCalculatedTotal(BigDecimal calculatedTotal) { this.calculatedTotal = calculatedTotal; }

    public Double getExtractionConfidence() { return extractionConfidence; }
    public void setExtractionConfidence(Double extractionConfidence) { this.extractionConfidence = extractionConfidence; }

    public ReviewStatus getStatus() { return status; }
    public void setStatus(ReviewStatus status) { this.status = status; }

    public boolean isPossibleDuplicate() { return possibleDuplicate; }
    public void setPossibleDuplicate(boolean possibleDuplicate) { this.possibleDuplicate = possibleDuplicate; }

    public Long getDuplicateOfInvoiceId() { return duplicateOfInvoiceId; }
    public void setDuplicateOfInvoiceId(Long duplicateOfInvoiceId) { this.duplicateOfInvoiceId = duplicateOfInvoiceId; }

    public String getClerkNotes() { return clerkNotes; }
    public void setClerkNotes(String clerkNotes) { this.clerkNotes = clerkNotes; }

    public String getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(String reviewedBy) { this.reviewedBy = reviewedBy; }

    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime reviewedAt) { this.reviewedAt = reviewedAt; }

    public LocalDateTime getUploadedAt() { return uploadedAt; }
    public void setUploadedAt(LocalDateTime uploadedAt) { this.uploadedAt = uploadedAt; }

    public String getRawExtractedText() { return rawExtractedText; }
    public void setRawExtractedText(String rawExtractedText) { this.rawExtractedText = rawExtractedText; }

    public List<LineItem> getLineItems() { return lineItems; }
    public void setLineItems(List<LineItem> lineItems) { this.lineItems = lineItems; }

    public List<VerificationFlag> getFlags() { return flags; }
    public void setFlags(List<VerificationFlag> flags) { this.flags = flags; }
}
