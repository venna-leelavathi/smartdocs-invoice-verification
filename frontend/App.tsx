import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import StatusBadge from './src/components/StatusBadge';
import { COLORS, getBreakpoint } from './src/theme';
import {
  SAMPLE_CASES,
  deleteInvoiceById,
  fetchInvoices,
  loadSampleInvoice,
  submitReviewDecision,
  updateInvoiceFields,
  uploadInvoiceFile,
} from './src/services/api';
import type {
  AppMode,
  Invoice,
  InvoiceUpdatePayload,
  NavTab,
  ReviewAction,
} from './src/types';

interface FormState {
  vendorName: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: string;
  taxAmount: string;
  grandTotal: string;
  clerkNotes: string;
}

type FilterOption =
  | 'ALL'
  | 'NEEDS_REVIEW'
  | 'LOOKS_SAFE'
  | 'DUPLICATES'
  | 'APPROVED_BY_CLERK';

function formatCurrency(val?: number | null): string {
  const num = Number(val ?? 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]/g, '');
  if (!cleaned) return null;
  return /^-?\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export default function App(): React.ReactElement {
  const { width } = useWindowDimensions();
  const bp = getBreakpoint(width);

  const [tab, setTab] = useState<NavTab>('dashboard');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mode, setMode] = useState<AppMode>('local');
  const [loading, setLoading] = useState<boolean>(false);
  const [filter, setFilter] = useState<FilterOption>('ALL');
  const [toast, setToast] = useState<string>('');

  const [form, setForm] = useState<FormState>({
    vendorName: '',
    invoiceNumber: '',
    invoiceDate: '',
    subtotal: '',
    taxAmount: '',
    grandTotal: '',
    clerkNotes: '',
  });

  const selectedInvoice = useMemo<Invoice | null>(
    () => invoices.find((i) => i.id === selectedId) || null,
    [invoices, selectedId]
  );

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    if (selectedInvoice) {
      setForm({
        vendorName: selectedInvoice.vendorName || '',
        invoiceNumber: selectedInvoice.invoiceNumber || '',
        invoiceDate: selectedInvoice.invoiceDate || '',
        subtotal:
          selectedInvoice.subtotal != null
            ? String(selectedInvoice.subtotal)
            : '',
        taxAmount:
          selectedInvoice.taxAmount != null
            ? String(selectedInvoice.taxAmount)
            : '',
        grandTotal:
          selectedInvoice.grandTotal != null
            ? String(selectedInvoice.grandTotal)
            : '',
        clerkNotes: selectedInvoice.clerkNotes || '',
      });
    }
  }, [
    selectedInvoice?.id,
    selectedInvoice?.status,
    selectedInvoice?.grandTotal,
    selectedInvoice?.invoiceNumber,
  ]);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const showNotice = (msg: string): void => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(''), 3200);
  };

  const showError = (title: string, e: unknown, fallback: string): void => {
    const msg = e instanceof Error ? e.message : fallback;
    if (Platform.OS === 'web') {
      showNotice(`${title}: ${msg}`);
    } else {
      Alert.alert(title, msg);
    }
  };

  async function refresh(): Promise<void> {
    setLoading(true);
    try {
      const res = await fetchInvoices();
      setInvoices(res.invoices);
      setMode(res.mode);
    } finally {
      setLoading(false);
    }
  }

  async function handlePickFile(): Promise<void> {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;
      setLoading(true);
      const asset = result.assets[0];
      const res = await uploadInvoiceFile(asset);
      setMode(res.mode);
      await refresh();
      setSelectedId(res.invoice.id);
      showNotice(`Processed ${asset.name}`);
    } catch (e) {
      showError('Upload failed', e, 'Unable to process file.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLoadSample(caseId: number): Promise<void> {
    setLoading(true);
    try {
      const res = await loadSampleInvoice(caseId);
      setMode(res.mode);
      await refresh();
      setSelectedId(res.invoice.id);
      if (bp.isMobile) {
        setTab('history');
      }
      showNotice(
        `Loaded Test Case ${caseId}: ${res.invoice.status.replace(/_/g, ' ')}`
      );
    } catch (e) {
      showError('Could not load sample', e, 'Unknown error.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveAndReverify(): Promise<void> {
    if (!selectedInvoice) return;
    const subtotal = parseAmount(form.subtotal);
    const taxAmount = parseAmount(form.taxAmount);
    const grandTotal = parseAmount(form.grandTotal);
    if (
      Number.isNaN(subtotal) ||
      Number.isNaN(taxAmount) ||
      Number.isNaN(grandTotal)
    ) {
      showNotice('Amounts must be numbers, e.g. 9440 or 9,440.50');
      return;
    }
    const invoiceDate = form.invoiceDate.trim();
    if (invoiceDate && !isValidIsoDate(invoiceDate)) {
      showNotice('Invoice date must be a real date in YYYY-MM-DD format');
      return;
    }
    setLoading(true);
    try {
      const payload: InvoiceUpdatePayload = {
        vendorName: form.vendorName.trim(),
        invoiceNumber: form.invoiceNumber.trim(),
        invoiceDate: invoiceDate || null,
        subtotal,
        taxAmount,
        grandTotal,
        clerkNotes: form.clerkNotes,
        lineItems: selectedInvoice.lineItems || [],
      };
      const res = await updateInvoiceFields(selectedInvoice.id, payload);
      setMode(res.mode);
      await refresh();
      setSelectedId(res.invoice.id);
      showNotice('Fields saved and re-verified');
    } catch (e) {
      showError('Save failed', e, 'Unable to save invoice.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDecision(action: ReviewAction): Promise<void> {
    if (!selectedInvoice) return;
    const hasCritical = (selectedInvoice.flags || []).some(
      (f) => f.severity === 'CRITICAL'
    );
    if (action === 'APPROVE' && hasCritical && !form.clerkNotes.trim()) {
      showNotice(
        'This invoice has critical flags. Add a clerk note explaining the approval first.'
      );
      return;
    }
    setLoading(true);
    try {
      const res = await submitReviewDecision(
        selectedInvoice.id,
        action,
        form.clerkNotes,
        'Clerk'
      );
      setMode(res.mode);
      await refresh();
      setSelectedId(res.invoice.id);
      const label =
        action === 'APPROVE'
          ? 'Approved by clerk'
          : action === 'REJECT'
          ? 'Rejected'
          : 'Flagged for review';
      showNotice(label);
    } catch (e) {
      showError('Review failed', e, 'Unable to submit decision.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: number): Promise<void> {
    setLoading(true);
    try {
      await deleteInvoiceById(id);
      if (selectedId === id) setSelectedId(null);
      await refresh();
      showNotice('Invoice removed');
    } catch (e) {
      showError('Delete failed', e, 'Unable to remove invoice.');
    } finally {
      setLoading(false);
    }
  }

  const stats = useMemo(() => {
    const total = invoices.length;
    const looksSafe = invoices.filter((i) => i.status === 'LOOKS_SAFE').length;
    const needsReview = invoices.filter(
      (i) => i.status === 'NEEDS_REVIEW'
    ).length;
    const approved = invoices.filter(
      (i) => i.status === 'APPROVED_BY_CLERK'
    ).length;
    const duplicates = invoices.filter((i) => i.possibleDuplicate).length;
    return { total, looksSafe, needsReview, approved, duplicates };
  }, [invoices]);

  const filteredInvoices = useMemo<Invoice[]>(() => {
    if (filter === 'ALL') return invoices;
    if (filter === 'DUPLICATES') return invoices.filter((i) => i.possibleDuplicate);
    return invoices.filter((i) => i.status === filter);
  }, [invoices, filter]);

  const kpiWidth =
    bp.kpiColumns === 1 ? '100%' : bp.kpiColumns === 2 ? '48.2%' : '23.8%';

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'upload', label: 'Upload' },
    { id: 'history', label: `History (${invoices.length})` },
  ];

  const renderSidebar = () => (
    <View style={styles.sidebar}>
      <View style={styles.sidebarTop}>
        <View style={styles.sidebarLogoWrap}>
          <Image
            source={require('./assets/smartdocs-logo.png')}
            style={styles.sidebarLogo}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.brandSub}>Invoice Guard</Text>

        <View style={styles.sidebarNav}>
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setTab(item.id)}
                style={[styles.sidebarItem, active && styles.sidebarItemActive]}
              >
                <Text
                  style={[
                    styles.sidebarItemText,
                    active && styles.sidebarItemTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.sidebarFooter}>
          <Text style={styles.modePillText}>
            {mode === 'backend' ? '● Spring Boot API' : '● Offline Demo Mode'}
          </Text>
          <Text style={styles.sidebarHint}>
            Viewport: {Math.round(width)}px
          </Text>
        </View>
      </View>
    </View>
  );

  const renderHeader = () => (
    <View
      style={[
        styles.header,
        {
          paddingHorizontal: bp.horizontalPadding,
          paddingVertical: bp.isTinyMobile ? 10 : 14,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        {bp.isMobile && (
          <Image
            source={require('./assets/smartdocs-logo.png')}
            style={[styles.headerLogo, { height: bp.isTinyMobile ? 22 : 26 }]}
            resizeMode="contain"
          />
        )}
        <Text
          style={[styles.pageTitle, { fontSize: bp.titleSize }]}
          numberOfLines={1}
        >
          {tab === 'dashboard'
            ? 'Invoice Verification'
            : tab === 'upload'
            ? 'Upload & Test'
            : 'Verification History'}
        </Text>
        <Text style={styles.pageSubtitle} numberOfLines={2}>
          AI extracts · Java verifies · Human approves payment
        </Text>
      </View>
      <View
        style={[
          styles.modeBadge,
          mode === 'backend' ? styles.modeOnline : styles.modeLocal,
        ]}
      >
        <Text style={styles.modeBadgeText}>
          {mode === 'backend' ? 'API Live' : 'Demo Mode'}
        </Text>
      </View>
    </View>
  );

  const renderKpis = () => {
    const cards = [
      { label: 'Total Processed', value: stats.total, accent: COLORS.primary },
      { label: 'Looks Safe', value: stats.looksSafe, accent: COLORS.safe },
      { label: 'Needs Review', value: stats.needsReview, accent: COLORS.warn },
      {
        label: 'Duplicates Flagged',
        value: stats.duplicates,
        accent: COLORS.danger,
      },
    ];
    return (
      <View style={[styles.kpiGrid, { gap: bp.isTinyMobile ? 8 : 10 }]}>
        {cards.map((c) => (
          <View
            key={c.label}
            style={[
              styles.kpiCard,
              {
                width: kpiWidth,
                padding: bp.isTinyMobile ? 12 : 14,
                borderTopColor: c.accent,
              },
            ]}
          >
            <Text style={styles.kpiValue}>{c.value}</Text>
            <Text style={styles.kpiLabel} numberOfLines={1}>
              {c.label}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const renderUploadPanel = () => (
    <View style={[styles.card, { padding: bp.cardPadding }]}>
      <Text style={styles.sectionTitle}>Upload Invoice</Text>
      <Text style={styles.sectionSub}>
        Accepts PDF, PNG, or JPG. Use synthetic test invoices only.
      </Text>

      <Pressable style={styles.uploadDropzone} onPress={() => void handlePickFile()}>
        <Text style={styles.uploadIcon}>📄</Text>
        <Text style={styles.uploadTitle}>Select PDF, PNG or JPG</Text>
        <Text style={styles.uploadHint}>
          Tap to browse device & extract fields
        </Text>
      </Pressable>

      <Text style={[styles.sectionTitle, { marginTop: 18, fontSize: 14 }]}>
        Quick-Load 5 Synthetic Test Cases
      </Text>
      <Text style={styles.sectionSub}>
        Run the required SmartDocs verification scenarios in one tap.
      </Text>

      <View style={{ gap: 8, marginTop: 10 }}>
        {SAMPLE_CASES.map((s) => (
          <Pressable
            key={s.id}
            style={styles.sampleBtn}
            onPress={() => void handleLoadSample(s.id)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.sampleTitle}>{s.label}</Text>
              <Text style={styles.sampleDesc} numberOfLines={2}>
                {s.shortDesc}
              </Text>
              <Text style={styles.sampleExpected}>Expected: {s.expected}</Text>
            </View>
            <Text style={styles.sampleArrow}>→</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  const renderInvoiceList = (list: Invoice[]) => (
    <View style={{ gap: 10 }}>
      {list.length === 0 ? (
        <View
          style={[
            styles.card,
            { padding: bp.cardPadding, alignItems: 'center' },
          ]}
        >
          <Text style={styles.emptyTitle}>No invoices yet</Text>
          <Text style={styles.emptySub}>
            Upload a file or run one of the 5 synthetic test cases to start
            verifying.
          </Text>
          <Pressable
            style={[styles.primaryBtn, { marginTop: 12 }]}
            onPress={() => void handleLoadSample(1)}
          >
            <Text style={styles.primaryBtnText}>Load Sample 1 (Clean)</Text>
          </Pressable>
        </View>
      ) : (
        list.map((inv) => {
          const active = inv.id === selectedId;
          return (
            <Pressable
              key={inv.id}
              onPress={() => setSelectedId(inv.id)}
              style={[
                styles.invoiceRow,
                { padding: bp.cardPadding },
                active && styles.invoiceRowActive,
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.invVendor} numberOfLines={1}>
                    {inv.vendorName || 'Unknown Vendor'}
                  </Text>
                  <Text style={styles.invMeta} numberOfLines={1}>
                    #{inv.invoiceNumber || 'MISSING'} ·{' '}
                    {inv.invoiceDate || 'No date'}
                  </Text>
                </View>
                <StatusBadge status={inv.status} compact={bp.isCompactMobile} />
              </View>

              <View style={[styles.rowBetween, { marginTop: 8 }]}>
                <Text style={styles.invAmount}>
                  {formatCurrency(inv.grandTotal)}
                </Text>
                <Text style={styles.invFlagsCount}>
                  {inv.flags?.length
                    ? `${inv.flags.length} flag(s)`
                    : 'Checks passed'}
                </Text>
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );

  const renderDetailPanel = () => {
    if (!selectedInvoice) {
      return (
        <View style={[styles.card, { padding: bp.cardPadding }]}>
          <Text style={styles.sectionTitle}>Invoice Review Panel</Text>
          <Text style={styles.sectionSub}>
            Select any invoice from the list to inspect verification flags, edit
            extracted fields, and record a human review decision.
          </Text>
        </View>
      );
    }

    const confidencePct = Math.round(
      (selectedInvoice.extractionConfidence ?? 0) * 100
    );

    return (
      <View style={[styles.card, { padding: bp.cardPadding }]}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.sectionTitle} numberOfLines={1}>
              {selectedInvoice.fileName || `Invoice #${selectedInvoice.id}`}
            </Text>
            <Text style={styles.sectionSub}>
              Confidence: {confidencePct}% · Source:{' '}
              {selectedInvoice.extractionSource || 'LOCAL'}
            </Text>
          </View>
          <StatusBadge status={selectedInvoice.status} />
        </View>

        <View style={styles.disclaimerBox}>
          <Text style={styles.disclaimerText}>
            “Looks Safe” means automated checks passed — it does NOT authorize
            payment. Human clerk approval is required.
          </Text>
        </View>

        <Text style={[styles.subHeading, { marginTop: 14 }]}>
          Verification Results
        </Text>
        {!selectedInvoice.flags || selectedInvoice.flags.length === 0 ? (
          <View style={styles.safeBox}>
            <Text style={styles.safeBoxText}>
              ✓ All automated checks passed (no missing fields, math matches, no
              duplicate found).
            </Text>
          </View>
        ) : (
          <View style={{ gap: 8, marginTop: 6 }}>
            {selectedInvoice.flags.map((flag, idx) => (
              <View
                key={`${flag.code}-${idx}`}
                style={[
                  styles.flagBox,
                  flag.severity === 'CRITICAL'
                    ? styles.flagCritical
                    : styles.flagWarning,
                ]}
              >
                <Text style={styles.flagTitle}>{flag.title}</Text>
                <Text style={styles.flagMessage}>{flag.message}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={[styles.subHeading, { marginTop: 16 }]}>
          Editable Extracted Fields
        </Text>
        <View style={{ gap: 10, marginTop: 8 }}>
          <View style={bp.isMobile ? undefined : styles.formRow}>
            <View style={bp.isMobile ? styles.fieldFull : styles.fieldHalf}>
              <Text style={styles.label}>Vendor Name</Text>
              <TextInput
                style={styles.input}
                value={form.vendorName}
                onChangeText={(t) => setForm((f) => ({ ...f, vendorName: t }))}
                placeholder="Vendor name"
              />
            </View>
            <View style={bp.isMobile ? styles.fieldFull : styles.fieldHalf}>
              <Text style={styles.label}>Invoice Number</Text>
              <TextInput
                style={styles.input}
                value={form.invoiceNumber}
                onChangeText={(t) =>
                  setForm((f) => ({ ...f, invoiceNumber: t }))
                }
                placeholder="e.g. INV-1025"
              />
            </View>
          </View>

          <View style={bp.isMobile ? undefined : styles.formRow}>
            <View style={bp.isMobile ? styles.fieldFull : styles.fieldHalf}>
              <Text style={styles.label}>Invoice Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={form.invoiceDate}
                onChangeText={(t) => setForm((f) => ({ ...f, invoiceDate: t }))}
                placeholder="2026-12-10"
              />
            </View>
            <View style={bp.isMobile ? styles.fieldFull : styles.fieldHalf}>
              <Text style={styles.label}>Subtotal (₹)</Text>
              <TextInput
                style={styles.input}
                value={form.subtotal}
                onChangeText={(t) => setForm((f) => ({ ...f, subtotal: t }))}
                keyboardType="numeric"
                placeholder="0.00"
              />
            </View>
          </View>

          <View style={bp.isMobile ? undefined : styles.formRow}>
            <View style={bp.isMobile ? styles.fieldFull : styles.fieldHalf}>
              <Text style={styles.label}>Tax (₹)</Text>
              <TextInput
                style={styles.input}
                value={form.taxAmount}
                onChangeText={(t) => setForm((f) => ({ ...f, taxAmount: t }))}
                keyboardType="numeric"
                placeholder="0.00"
              />
            </View>
            <View style={bp.isMobile ? styles.fieldFull : styles.fieldHalf}>
              <Text style={styles.label}>Grand Total (₹)</Text>
              <TextInput
                style={styles.input}
                value={form.grandTotal}
                onChangeText={(t) => setForm((f) => ({ ...f, grandTotal: t }))}
                keyboardType="numeric"
                placeholder="0.00"
              />
            </View>
          </View>

          <View>
            <Text style={styles.label}>Clerk Review Notes</Text>
            <TextInput
              style={[styles.input, { minHeight: 56, textAlignVertical: 'top' }]}
              value={form.clerkNotes}
              onChangeText={(t) => setForm((f) => ({ ...f, clerkNotes: t }))}
              placeholder="Document corrections or approval rationale..."
              multiline
            />
          </View>
        </View>

        {selectedInvoice.lineItems && selectedInvoice.lineItems.length > 0 && (
          <View style={{ marginTop: 14 }}>
            <Text style={styles.subHeading}>Line Items</Text>
            {selectedInvoice.lineItems.map((item, idx) => (
              <View key={idx} style={styles.lineItemRow}>
                <Text style={styles.lineItemDesc} numberOfLines={1}>
                  {item.description}
                </Text>
                <Text style={styles.lineItemAmt}>
                  {formatCurrency(item.amount)}
                </Text>
              </View>
            ))}
          </View>
        )}

        <View
          style={[
            styles.actionsWrap,
            { flexDirection: bp.isTinyMobile ? 'column' : 'row' },
          ]}
        >
          <Pressable
            style={[styles.primaryBtn, { flex: 1 }]}
            onPress={() => void handleSaveAndReverify()}
          >
            <Text style={styles.primaryBtnText}>Save & Re-Verify</Text>
          </Pressable>
          <Pressable
            style={[styles.approveBtn, { flex: 1 }]}
            onPress={() => void handleDecision('APPROVE')}
          >
            <Text style={styles.btnLightText}>Approve</Text>
          </Pressable>
          <Pressable
            style={[styles.rejectBtn, { flex: 1 }]}
            onPress={() => void handleDecision('REJECT')}
          >
            <Text style={styles.btnLightText}>Reject</Text>
          </Pressable>
        </View>

        <Pressable
          style={styles.deleteLink}
          onPress={() => void handleDelete(selectedInvoice.id)}
        >
          <Text style={styles.deleteLinkText}>Remove Invoice Record</Text>
        </Pressable>
      </View>
    );
  };

  const renderFilterChips = () => {
    const chips: Array<{ id: FilterOption; label: string }> = [
      { id: 'ALL', label: 'All' },
      { id: 'NEEDS_REVIEW', label: 'Needs Review' },
      { id: 'LOOKS_SAFE', label: 'Looks Safe' },
      { id: 'DUPLICATES', label: 'Duplicates' },
      { id: 'APPROVED_BY_CLERK', label: 'Approved' },
    ];
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
      >
        {chips.map((c) => {
          const active = filter === c.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => setFilter(c.id)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  };

  const renderContent = () => {
    if (tab === 'dashboard') {
      return (
        <View style={{ gap: 16 }}>
          {renderKpis()}
          <View style={bp.isDesktop ? styles.desktopSplit : { gap: 16 }}>
            <View style={bp.isDesktop ? { flex: 1.05 } : undefined}>
              {renderUploadPanel()}
            </View>
            <View style={bp.isDesktop ? { flex: 1.25 } : undefined}>
              {renderDetailPanel()}
            </View>
          </View>
          <View>
            <Text style={[styles.subHeading, { marginBottom: 8 }]}>
              Recent Processed Invoices
            </Text>
            {renderInvoiceList(invoices.slice(0, 6))}
          </View>
        </View>
      );
    }

    if (tab === 'upload') {
      return (
        <View style={bp.isDesktop ? styles.desktopSplit : { gap: 16 }}>
          <View style={bp.isDesktop ? { flex: 1 } : undefined}>
            {renderUploadPanel()}
          </View>
          <View style={bp.isDesktop ? { flex: 1.2 } : undefined}>
            {renderDetailPanel()}
          </View>
        </View>
      );
    }

    return (
      <View style={{ gap: 12 }}>
        {renderFilterChips()}
        <View style={bp.isDesktop ? styles.desktopSplit : { gap: 16 }}>
          <View style={bp.isDesktop ? { flex: 1 } : undefined}>
            {renderInvoiceList(filteredInvoices)}
          </View>
          <View style={bp.isDesktop ? { flex: 1.2 } : undefined}>
            {renderDetailPanel()}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.shell}>
        {bp.isDesktop && renderSidebar()}
        <View style={styles.mainArea}>
          {renderHeader()}

          {toast ? (
            <View style={styles.toast}>
              <Text style={styles.toastText}>{toast}</Text>
            </View>
          ) : null}

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: bp.horizontalPadding,
              paddingTop: 12,
              paddingBottom: bp.isMobile ? 90 : 32,
            }}
          >
            {renderContent()}
          </ScrollView>

          {loading && (
            <View style={styles.loadingPill}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.loadingText}>Processing...</Text>
            </View>
          )}

          {bp.isMobile && (
            <View style={styles.bottomNav}>
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setTab(item.id)}
                    style={[
                      styles.bottomNavItem,
                      active && styles.bottomNavItemActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bottomNavText,
                        active && styles.bottomNavTextActive,
                        bp.isTinyMobile && { fontSize: 11 },
                      ]}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  shell: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 224,
    backgroundColor: COLORS.sidebar,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  sidebarTop: {
    flexDirection: 'column',
  },
  sidebarNav: {
    marginTop: 12,
    gap: 4,
  },
  sidebarLogoWrap: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarLogo: {
    width: '100%',
    height: 30,
  },
  headerLogo: {
    width: 130,
    marginBottom: 4,
  },
  brandBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoMark: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 16,
  },
  brandSub: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 6,
    marginBottom: 2,
    paddingHorizontal: 4,
  },
  sidebarItem: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  sidebarItemActive: {
    backgroundColor: '#1E293B',
  },
  sidebarItemText: {
    color: COLORS.sidebarText,
    fontWeight: '600',
    fontSize: 14,
  },
  sidebarItemTextActive: {
    color: '#FFFFFF',
  },
  sidebarFooter: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  modePillText: {
    color: '#93C5FD',
    fontSize: 12,
    fontWeight: '600',
  },
  sidebarHint: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 4,
  },
  mainArea: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  pageTitle: {
    fontWeight: '800',
    color: COLORS.text,
  },
  pageSubtitle: {
    fontSize: 12,
    color: COLORS.textLight,
    marginTop: 2,
  },
  modeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  modeOnline: {
    backgroundColor: COLORS.safeSoft,
    borderColor: COLORS.safeBorder,
  },
  modeLocal: {
    backgroundColor: COLORS.primarySoft,
    borderColor: '#BFDBFE',
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  toast: {
    backgroundColor: COLORS.sidebar,
    paddingVertical: 9,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  kpiCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderTopWidth: 3,
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.text,
  },
  kpiLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    fontWeight: '600',
  },
  desktopSplit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
  },
  sectionSub: {
    fontSize: 12,
    color: COLORS.textLight,
    marginTop: 2,
  },
  subHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  uploadDropzone: {
    marginTop: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  uploadIcon: {
    fontSize: 26,
    marginBottom: 4,
  },
  uploadTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  uploadHint: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    textAlign: 'center',
  },
  sampleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  sampleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  sampleDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  sampleExpected: {
    fontSize: 11,
    color: COLORS.primaryDark,
    marginTop: 3,
    fontWeight: '600',
  },
  sampleArrow: {
    fontSize: 18,
    color: COLORS.primary,
    fontWeight: '700',
  },
  invoiceRow: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  invoiceRowActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#F8FBFF',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  invVendor: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  invMeta: {
    fontSize: 12,
    color: COLORS.textLight,
    marginTop: 2,
  },
  invAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.text,
  },
  invFlagsCount: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textLight,
    textAlign: 'center',
    marginTop: 4,
  },
  disclaimerBox: {
    marginTop: 12,
    backgroundColor: COLORS.primarySoft,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
    padding: 10,
    borderRadius: 6,
  },
  disclaimerText: {
    fontSize: 12,
    color: COLORS.primaryDark,
    fontWeight: '500',
  },
  safeBox: {
    marginTop: 6,
    backgroundColor: COLORS.safeSoft,
    borderColor: COLORS.safeBorder,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  safeBoxText: {
    fontSize: 12,
    color: COLORS.safe,
    fontWeight: '600',
  },
  flagBox: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
  },
  flagCritical: {
    backgroundColor: COLORS.dangerSoft,
    borderColor: COLORS.dangerBorder,
  },
  flagWarning: {
    backgroundColor: COLORS.warnSoft,
    borderColor: COLORS.warnBorder,
  },
  flagTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  flagMessage: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  formRow: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldHalf: {
    flex: 1,
  },
  fieldFull: {
    width: '100%',
    marginBottom: 8,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'web' ? 8 : 7,
    fontSize: 13,
    color: COLORS.text,
  },
  lineItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  lineItemDesc: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    paddingRight: 8,
  },
  lineItemAmt: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  actionsWrap: {
    gap: 8,
    marginTop: 16,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 9,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  approveBtn: {
    backgroundColor: COLORS.safe,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 9,
    alignItems: 'center',
  },
  rejectBtn: {
    backgroundColor: COLORS.danger,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 9,
    alignItems: 'center',
  },
  btnLightText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  deleteLink: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 6,
  },
  deleteLinkText: {
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '600',
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  loadingPill: {
    position: 'absolute',
    right: 16,
    bottom: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  bottomNav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 6,
    gap: 6,
  },
  bottomNavItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  bottomNavItemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  bottomNavText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  bottomNavTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '800',
  },
});
