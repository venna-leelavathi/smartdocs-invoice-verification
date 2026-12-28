import { Platform } from 'react-native';
import type { DocumentPickerAsset } from 'expo-document-picker';
import type {
  AppMode,
  Invoice,
  InvoiceUpdatePayload,
  ReviewAction,
  ReviewStatus,
  SampleCase,
  VerificationFlag,
} from '../types';

const API_BASE =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android'
    ? 'http://10.0.2.2:8080/api'
    : 'http://localhost:8080/api');

let nextLocalId = 100;
let localInvoices: Invoice[] = [];

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 1,
    label: 'Test 1: Clean Invoice',
    shortDesc: 'ABC Suppliers · INV-1025 · ₹9,440',
    expected: 'Looks safe (ready for clerk review)',
    data: {
      fileName: 'sample-01-clean-invoice.pdf',
      contentType: 'application/pdf',
      extractionSource: 'LOCAL_TEMPLATE',
      vendorName: 'ABC Suppliers',
      invoiceNumber: 'INV-1025',
      invoiceDate: '2026-12-10',
      dueDate: '2027-01-09',
      currency: 'INR',
      subtotal: 8000,
      taxAmount: 1440,
      grandTotal: 9440,
      extractionConfidence: 0.97,
      lineItems: [
        { description: 'Product A', quantity: 1, unitPrice: 5000, amount: 5000 },
        { description: 'Product B', quantity: 1, unitPrice: 3000, amount: 3000 },
      ],
    },
  },
  {
    id: 2,
    label: 'Test 2: Duplicate Invoice',
    shortDesc: 'ABC Suppliers Pvt. Ltd. · inv 1025 · ₹9,440',
    expected: 'Duplicate warning',
    data: {
      fileName: 'sample-02-duplicate-invoice.pdf',
      contentType: 'application/pdf',
      extractionSource: 'LOCAL_TEMPLATE',
      vendorName: 'ABC Suppliers Pvt. Ltd.',
      invoiceNumber: 'inv 1025',
      invoiceDate: '2026-12-10',
      dueDate: '2027-01-09',
      currency: 'INR',
      subtotal: 8000,
      taxAmount: 1440,
      grandTotal: 9440,
      extractionConfidence: 0.95,
      lineItems: [
        { description: 'Product A', quantity: 1, unitPrice: 5000, amount: 5000 },
        { description: 'Product B', quantity: 1, unitPrice: 3000, amount: 3000 },
      ],
    },
  },
  {
    id: 3,
    label: 'Test 3: Missing Invoice #',
    shortDesc: 'Northstar Logistics · [Missing] · ₹4,956',
    expected: 'Human review required',
    data: {
      fileName: 'sample-03-missing-invoice-number.pdf',
      contentType: 'application/pdf',
      extractionSource: 'LOCAL_TEMPLATE',
      vendorName: 'Northstar Logistics',
      invoiceNumber: '',
      invoiceDate: '2026-12-14',
      dueDate: '2027-01-13',
      currency: 'INR',
      subtotal: 4200,
      taxAmount: 756,
      grandTotal: 4956,
      extractionConfidence: 0.89,
      lineItems: [
        {
          description: 'Freight Delivery - Zone B',
          quantity: 1,
          unitPrice: 4200,
          amount: 4200,
        },
      ],
    },
  },
  {
    id: 4,
    label: 'Test 4: Incorrect Total',
    shortDesc: 'Vertex Office Supplies · VTX-2048 · ₹10,440',
    expected: 'Calculation mismatch warning',
    data: {
      fileName: 'sample-04-total-mismatch.pdf',
      contentType: 'application/pdf',
      extractionSource: 'LOCAL_TEMPLATE',
      vendorName: 'Vertex Office Supplies',
      invoiceNumber: 'VTX-2048',
      invoiceDate: '2026-12-18',
      dueDate: '2027-01-17',
      currency: 'INR',
      subtotal: 8000,
      taxAmount: 1440,
      grandTotal: 10440,
      extractionConfidence: 0.93,
      lineItems: [
        { description: 'Product A', quantity: 1, unitPrice: 5000, amount: 5000 },
        { description: 'Product B', quantity: 1, unitPrice: 3000, amount: 3000 },
      ],
    },
  },
  {
    id: 5,
    label: 'Test 5: Poor-Quality Scan',
    shortDesc: 'Metro Print Co · MPR-??9 · 41% confidence',
    expected: 'Low confidence / human review',
    data: {
      fileName: 'sample-05-low-quality-scan.png',
      contentType: 'image/png',
      extractionSource: 'LOCAL_TEMPLATE',
      vendorName: 'Metro Print Co',
      invoiceNumber: 'MPR-??9',
      invoiceDate: '',
      dueDate: '',
      currency: 'INR',
      subtotal: 2500,
      taxAmount: 450,
      grandTotal: 2950,
      extractionConfidence: 0.41,
      lineItems: [
        {
          description: 'Brochure printing (blurred)',
          quantity: 1,
          unitPrice: 2500,
          amount: 2500,
        },
      ],
    },
  },
];

function normalizeVendor(v?: string | null): string {
  if (!v) return '';
  return v
    .toLowerCase()
    .replace(/\b(pvt|ltd|private|limited|llp|inc|corp|co)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function normalizeInvNo(n?: string | null): string {
  if (!n) return '';
  return n.toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
}

function verifyLocally(inv: Invoice, existingList: Invoice[]): Invoice {
  const flags: VerificationFlag[] = [];
  const normVendor = normalizeVendor(inv.vendorName);
  const normNo = normalizeInvNo(inv.invoiceNumber);

  if (!inv.vendorName || !inv.vendorName.trim()) {
    flags.push({
      code: 'MISSING_VENDOR',
      severity: 'CRITICAL',
      title: 'Missing Vendor Name',
      message: 'Vendor name could not be extracted. Clerk must enter the vendor name.',
    });
  }
  if (!inv.invoiceNumber || !inv.invoiceNumber.trim()) {
    flags.push({
      code: 'MISSING_INVOICE_NUMBER',
      severity: 'CRITICAL',
      title: 'Missing Invoice Number',
      message: 'Invoice number is missing or unreadable. Human review is required.',
    });
  }
  if (!inv.invoiceDate) {
    flags.push({
      code: 'MISSING_DATE',
      severity: 'WARNING',
      title: 'Missing Invoice Date',
      message: 'Invoice date was not found. Please verify manually.',
    });
  }
  if (!inv.grandTotal || Number(inv.grandTotal) <= 0) {
    flags.push({
      code: 'MISSING_TOTAL',
      severity: 'CRITICAL',
      title: 'Missing Grand Total',
      message: 'Grand total is missing or zero.',
    });
  }
  if (inv.extractionConfidence != null && inv.extractionConfidence < 0.75) {
    flags.push({
      code: 'LOW_CONFIDENCE',
      severity: 'WARNING',
      title: `Low Extraction Confidence (${Math.round(inv.extractionConfidence * 100)}%)`,
      message: 'Poor-quality scan detected. Manually verify every extracted field.',
    });
  }

  const itemsSum = (inv.lineItems || []).reduce(
    (acc, i) => acc + Number(i.amount || 0),
    0
  );
  const sub = Number(inv.subtotal ?? itemsSum);
  const tax = Number(inv.taxAmount ?? 0);
  const expectedTotal = Number((sub + tax).toFixed(2));
  const actualTotal = Number(inv.grandTotal ?? 0);

  if (
    inv.lineItems?.length &&
    inv.subtotal != null &&
    Math.abs(itemsSum - Number(inv.subtotal)) > 0.05
  ) {
    flags.push({
      code: 'SUBTOTAL_MISMATCH',
      severity: 'CRITICAL',
      title: 'Line Items & Subtotal Mismatch',
      message: `Sum of line items (₹${itemsSum.toFixed(2)}) does not match subtotal (₹${Number(
        inv.subtotal
      ).toFixed(2)}).`,
    });
  }
  if (
    actualTotal > 0 &&
    expectedTotal > 0 &&
    Math.abs(actualTotal - expectedTotal) > 0.05
  ) {
    flags.push({
      code: 'TOTAL_MISMATCH',
      severity: 'CRITICAL',
      title: 'Calculation Mismatch',
      message: `Expected grand total ₹${expectedTotal.toFixed(
        2
      )} (Subtotal ₹${sub.toFixed(2)} + Tax ₹${tax.toFixed(
        2
      )}), but extracted total is ₹${actualTotal.toFixed(2)} (diff: ₹${Math.abs(
        actualTotal - expectedTotal
      ).toFixed(2)}).`,
    });
  }

  let possibleDuplicate = false;
  let duplicateOfInvoiceId: number | null = null;
  if (normVendor && normNo) {
    const match = existingList.find(
      (x) =>
        x.id !== inv.id &&
        normalizeVendor(x.vendorName) === normVendor &&
        normalizeInvNo(x.invoiceNumber) === normNo
    );
    if (match) {
      possibleDuplicate = true;
      duplicateOfInvoiceId = match.id;
      const parts = [
        `Matches Invoice #${match.id} from ${match.vendorName} (${match.invoiceNumber}).`,
      ];
      if (Math.abs(Number(match.grandTotal) - actualTotal) <= 0.05) {
        parts.push(`Amount also matches (₹${Number(match.grandTotal).toFixed(2)}).`);
      }
      if (inv.invoiceDate && match.invoiceDate === inv.invoiceDate) {
        parts.push(`Invoice date also matches (${match.invoiceDate}).`);
      }
      flags.push({
        code: 'POSSIBLE_DUPLICATE',
        severity: 'CRITICAL',
        title: 'Possible Duplicate Invoice',
        message: parts.join(' '),
      });
    }
  }

  const hasIssue = flags.some(
    (f) => f.severity === 'CRITICAL' || f.severity === 'WARNING'
  );
  const preserveStatus: ReviewStatus | null =
    inv.status === 'APPROVED_BY_CLERK' || inv.status === 'REJECTED'
      ? inv.status
      : null;

  return {
    ...inv,
    calculatedSubtotal: itemsSum,
    calculatedTotal: expectedTotal,
    possibleDuplicate,
    duplicateOfInvoiceId,
    flags,
    status: preserveStatus || (hasIssue ? 'NEEDS_REVIEW' : 'LOOKS_SAFE'),
  };
}

export async function fetchInvoices(): Promise<{
  invoices: Invoice[];
  mode: AppMode;
}> {
  try {
    const res = await fetch(`${API_BASE}/invoices`);
    if (!res.ok) throw new Error('API error');
    const data = (await res.json()) as Invoice[];
    return { invoices: data, mode: 'backend' };
  } catch {
    return { invoices: [...localInvoices], mode: 'local' };
  }
}

export async function loadSampleInvoice(
  caseId: number
): Promise<{ invoice: Invoice; mode: AppMode }> {
  try {
    const res = await fetch(`${API_BASE}/invoices/sample/${caseId}`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('API error');
    const invoice = (await res.json()) as Invoice;
    return { invoice, mode: 'backend' };
  } catch {
    const sample = SAMPLE_CASES.find((s) => s.id === caseId);
    if (!sample) throw new Error(`Unknown sample case: ${caseId}`);
    const created = verifyLocally(
      {
        id: nextLocalId++,
        ...sample.data,
        status: 'NEEDS_REVIEW',
        flags: [],
        uploadedAt: new Date().toISOString(),
        clerkNotes: '',
      },
      localInvoices
    );
    localInvoices = [created, ...localInvoices];
    return { invoice: created, mode: 'local' };
  }
}

export async function uploadInvoiceFile(
  fileAsset: DocumentPickerAsset
): Promise<{ invoice: Invoice; mode: AppMode }> {
  try {
    const formData = new FormData();
    if (Platform.OS === 'web' && fileAsset.file) {
      formData.append('file', fileAsset.file);
    } else {
      formData.append('file', {
        uri: fileAsset.uri,
        name: fileAsset.name || 'invoice.pdf',
        type: fileAsset.mimeType || 'application/pdf',
      } as unknown as Blob);
    }
    const res = await fetch(`${API_BASE}/invoices/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error('API error');
    const invoice = (await res.json()) as Invoice;
    return { invoice, mode: 'backend' };
  } catch {
    const created = verifyLocally(
      {
        id: nextLocalId++,
        fileName: fileAsset.name || 'uploaded-invoice.pdf',
        contentType: fileAsset.mimeType || 'application/pdf',
        extractionSource: 'LOCAL_BROWSER_FALLBACK',
        vendorName: '',
        invoiceNumber: '',
        invoiceDate: '',
        dueDate: '',
        currency: 'INR',
        subtotal: 0,
        taxAmount: 0,
        grandTotal: 0,
        extractionConfidence: 0.45,
        lineItems: [],
        flags: [],
        status: 'NEEDS_REVIEW',
        uploadedAt: new Date().toISOString(),
        clerkNotes:
          'Uploaded in offline preview mode — enter extracted values manually and re-verify.',
      },
      localInvoices
    );
    localInvoices = [created, ...localInvoices];
    return { invoice: created, mode: 'local' };
  }
}

export async function updateInvoiceFields(
  id: number,
  payload: InvoiceUpdatePayload
): Promise<{ invoice: Invoice; mode: AppMode }> {
  try {
    const res = await fetch(`${API_BASE}/invoices/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('API error');
    const invoice = (await res.json()) as Invoice;
    return { invoice, mode: 'backend' };
  } catch {
    const idx = localInvoices.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Invoice not found');
    const merged: Invoice = {
      ...localInvoices[idx],
      ...payload,
      status: 'NEEDS_REVIEW',
    };
    const verified = verifyLocally(merged, localInvoices);
    localInvoices[idx] = verified;
    return { invoice: verified, mode: 'local' };
  }
}

export async function submitReviewDecision(
  id: number,
  action: ReviewAction,
  notes: string,
  reviewedBy = 'Clerk'
): Promise<{ invoice: Invoice; mode: AppMode }> {
  try {
    const res = await fetch(`${API_BASE}/invoices/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, notes, reviewedBy }),
    });
    if (!res.ok) throw new Error('API error');
    const invoice = (await res.json()) as Invoice;
    return { invoice, mode: 'backend' };
  } catch {
    const idx = localInvoices.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Invoice not found');
    const statusMap: Record<ReviewAction, ReviewStatus> = {
      APPROVE: 'APPROVED_BY_CLERK',
      REJECT: 'REJECTED',
      FLAG: 'NEEDS_REVIEW',
    };
    localInvoices[idx] = {
      ...localInvoices[idx],
      status: statusMap[action] || 'NEEDS_REVIEW',
      clerkNotes: notes,
      reviewedBy,
      reviewedAt: new Date().toISOString(),
    };
    return { invoice: localInvoices[idx], mode: 'local' };
  }
}

export async function deleteInvoiceById(id: number): Promise<{ mode: AppMode }> {
  try {
    const res = await fetch(`${API_BASE}/invoices/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('API error');
    return { mode: 'backend' };
  } catch {
    localInvoices = localInvoices.filter((i) => i.id !== id);
    return { mode: 'local' };
  }
}
