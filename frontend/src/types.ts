export type ReviewStatus =
  | 'LOOKS_SAFE'
  | 'NEEDS_REVIEW'
  | 'APPROVED_BY_CLERK'
  | 'REJECTED';

export type FlagSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export type AppMode = 'backend' | 'local';

export type NavTab = 'dashboard' | 'upload' | 'history';

export type ReviewAction = 'APPROVE' | 'REJECT' | 'FLAG';

export interface LineItem {
  id?: number;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface VerificationFlag {
  id?: number;
  code: string;
  severity: FlagSeverity;
  title: string;
  message: string;
}

export interface Invoice {
  id: number;
  fileName: string;
  contentType?: string;
  extractionSource?: string;
  vendorName?: string | null;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  dueDate?: string | null;
  currency?: string;
  subtotal?: number | null;
  taxAmount?: number | null;
  grandTotal?: number | null;
  calculatedSubtotal?: number | null;
  calculatedTotal?: number | null;
  extractionConfidence?: number | null;
  status: ReviewStatus;
  possibleDuplicate?: boolean;
  duplicateOfInvoiceId?: number | null;
  clerkNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  uploadedAt?: string;
  rawExtractedText?: string | null;
  lineItems: LineItem[];
  flags: VerificationFlag[];
}

export interface InvoiceUpdatePayload {
  vendorName: string;
  invoiceNumber: string;
  invoiceDate: string | null;
  subtotal: number | null;
  taxAmount: number | null;
  grandTotal: number | null;
  clerkNotes: string;
  lineItems: LineItem[];
}

export interface SampleCase {
  id: number;
  label: string;
  shortDesc: string;
  expected: string;
  data: Omit<Invoice, 'id' | 'status' | 'flags' | 'uploadedAt'>;
}

export interface Breakpoint {
  width: number;
  isTinyMobile: boolean;
  isCompactMobile: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  horizontalPadding: number;
  kpiColumns: number;
  cardPadding: number;
  titleSize: number;
}
