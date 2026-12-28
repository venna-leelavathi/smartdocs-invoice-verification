package com.smartdocs.invoice.repository;

import com.smartdocs.invoice.model.Invoice;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {
    List<Invoice> findAllByOrderByUploadedAtDesc();
    List<Invoice> findByNormalizedVendorAndNormalizedInvoiceNumber(String normalizedVendor, String normalizedInvoiceNumber);
}
