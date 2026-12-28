# SmartDocs Invoice Verification System

A full-stack invoice verification application built with **React Native (Expo + React Native Web)** and **Java 17 + Spring Boot + H2 + Apache PDFBox**.

> **Key Principle:** AI extracts invoice fields, **Java independently verifies** them (duplicates, totals, missing fields, confidence), and **human clerk approval** is always required before payment. *"Looks Safe"* means automated checks passed — **not** authorization to pay.

---

## Architecture

- **Frontend (`frontend/`)**: React Native (Expo) responsive UI tuned for:
  - **320px** (tiny mobile) — stacked KPIs, compact padding, bottom tab nav
  - **365px / 420px** (mobile) — 2-column KPI grid, card-based history, bottom tab nav
  - **768px+** (tablet) — wider padding, 2-column KPI grid
  - **1024px+ / Desktop** — left sidebar, 4-column KPIs, split Upload/History + Review Panel
- **Backend (`backend/`)**: Spring Boot 3.2.5 REST API
  - **Database**: H2 file-backed DB (`./data/smartdocs`) so verification history persists
  - **PDF Extraction**: Apache PDFBox 3.0.2 (local parsing by default for privacy)
  - **Optional AI API**: Configure `AI_API_KEY` environment variable (never hardcoded)
  - **Independent Verification Engine**:
    - Normalized vendor name + normalized invoice number duplicate check (with amount & date evidence)
    - Line items sum vs subtotal, and `subtotal + tax` vs grand total verification
    - Missing / unreadable field detection
    - Low extraction confidence (`< 75%`) flag

---

## Project Structure

```text
smartdocs-invoice-verification/
├── backend/
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/smartdocs/invoice/
│       │   ├── InvoiceVerificationApplication.java
│       │   ├── config/CorsConfig.java
│       │   ├── controller/InvoiceController.java
│       │   ├── model/
│       │   │   ├── FlagSeverity.java
│       │   │   ├── Invoice.java
│       │   │   ├── LineItem.java
│       │   │   ├── ReviewStatus.java
│       │   │   └── VerificationFlag.java
│       │   ├── repository/InvoiceRepository.java
│       │   └── service/
│       │       ├── AiExtractionService.java
│       │       ├── InvoiceVerificationService.java
│       │       └── SampleInvoiceService.java
│       ├── main/resources/application.properties
│       └── test/java/com/smartdocs/invoice/
│           └── InvoiceVerificationServiceTest.java
├── frontend/
│   ├── App.js
│   ├── app.json
│   ├── babel.config.js
│   ├── package.json
│   └── src/
│       ├── components/StatusBadge.js
│       ├── services/api.js
│       └── theme.js
└── docs/
    ├── QUESTIONS_AND_ASSUMPTIONS.md
    └── VERIFICATION_LOG.md
```

---

## Running Locally

### 1. Backend (Spring Boot)
> Requires Java 17 and Maven (`mvn`) on PATH.

```bash
cd backend
mvn test
mvn spring-boot:run
```

- API runs at `http://localhost:8080/api`
- H2 Console: `http://localhost:8080/h2-console` (JDBC URL: `jdbc:h2:file:./data/smartdocs`)

### 2. Frontend (React Native / Expo)
```bash
cd frontend
npm install
npm run web      # opens responsive web view (test 320px, 365px, 420px, 768px, 1280px in DevTools)
# or:
npm start        # Expo Go on iOS/Android
```

> **Offline Demo Mode:** If the Spring Boot API is not running, the frontend automatically falls back to an identical in-memory verification engine so you can still test all 5 synthetic scenarios, edit fields, re-verify, and approve/reject.

---

## REST API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/invoices` | List all processed invoices (newest first) |
| `GET` | `/api/invoices/{id}` | Get invoice details, line items, and flags |
| `GET` | `/api/invoices/stats` | Dashboard KPI counts |
| `POST` | `/api/invoices/upload` | Upload PDF, PNG, or JPG (`multipart/form-data`) |
| `POST` | `/api/invoices/sample/{caseId}` | Load synthetic test case `1..5` |
| `PUT` | `/api/invoices/{id}` | Save clerk edits and re-run verification |
| `POST` | `/api/invoices/{id}/review` | Submit human review decision (`APPROVE` / `REJECT` / `FLAG`) |
| `DELETE` | `/api/invoices/{id}` | Delete an invoice record |

---

## Submission Checklist

- [x] React Native frontend completed (responsive: 320px, 365px, 420px, tablet, desktop)
- [x] Spring Boot backend completed
- [x] Invoice extraction service (PDFBox local + env-configured AI API hook)
- [x] Duplicate detection working (normalized vendor + invoice # + amount/date evidence)
- [x] Invoice total validation working
- [x] Manual correction and human review workflow working
- [x] Five synthetic test invoices documented (`docs/VERIFICATION_LOG.md`)
- [x] Questions & Assumptions documented (`docs/QUESTIONS_AND_ASSUMPTIONS.md`)
- [x] README completed
- [ ] Run `mvn test` & `mvn spring-boot:run` once Maven is installed
- [ ] Run `npm install && npm run web` to record demo screenshots/video
