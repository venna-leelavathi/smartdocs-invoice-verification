# Questions to Ask SmartDocs & Documented Assumptions

## Questions Sent Before Implementation

> Hello SmartDocs Team,
>
> I have reviewed the invoice challenge and would like to clarify two things before starting:
> 1. Do you provide sample invoices, including scanned or poorly formatted invoices, for testing?
> 2. Is using an external AI API for invoice extraction acceptable, or should invoice data be processed locally due to privacy requirements?
>
> I will proceed with clearly stated assumptions if these details are not available.
>
> Thank you!

---

## Assumptions Made

1. **Synthetic Test Data Only**
   - No real customer or supplier invoices are stored, uploaded, or transmitted.
   - Five synthetic test cases cover clean, duplicate, missing invoice number, total mismatch, and low-quality scan scenarios.

2. **Privacy-First Local Extraction**
   - By default, PDF extraction runs **locally** using Apache PDFBox.
   - External AI extraction is wired behind the `AI_API_KEY` environment variable so credentials are never hardcoded and data does not leave the host unless explicitly authorized.

3. **Independent Verification**
   - AI extraction confidence **never** determines whether an invoice is safe.
   - All duplicate checks, subtotal/tax/grand total calculations, and missing-field rules are enforced in Java (`InvoiceVerificationService`).

4. **Human-in-the-Loop Payment Safety**
   - `"LOOKS_SAFE"` only means automated checks passed — **not** payment authorization.
   - Every invoice requires an explicit human clerk action (`APPROVE` or `REJECT`).
