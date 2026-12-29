import { PageActions, useUnsavedChanges } from '../PageActions.js';
import { useEffect, useRef, useState } from 'react';
import {
  catalogPageSchema,
  customerPageSchema,
  indianStates,
  invoiceDraftSchema,
  invoicePageSchema,
  invoicePreviewSchema,
  invoiceRecordSchema,
} from '@gst/contracts';
import type {
  Address,
  CatalogView,
  CustomerView,
  InvoiceDraft,
  InvoiceDraftLine,
  InvoicePreview,
  InvoicePrintData,
  InvoiceRecord,
  InvoiceSummary,
  CalculationDiscount,
  DirectoryPage,
} from '@gst/contracts';
import { renderInvoice } from '@gst/invoice-renderer';
import { ApiError, securityRequest } from '../security-api.js';
import { validationMessage } from '../validation-message.js';
import { InvoiceTable } from './InvoiceTable.js';
import { Badge, Dialog, EmptyState, Icon } from '../ui.js';
import {
  AddressFields,
  DirectoryPagination,
  formatPrice,
  FormError,
  RecordLoading,
  useRecordPage,
  readAddress,
  useDirectory,
} from '../business/shared.js';
import type { BusinessScreenProps } from '../business/shared.js';
import { TaxOverrides } from './TaxOverrides.js';
import { CorrectionDialog, CancellationDialog } from './DocumentActions.js';

const today = () =>
  new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const stateLabel = (code: string) =>
  `${indianStates.find(([state]) => state === code)?.[1] ?? 'Unknown state'} (${code})`;
const blankAddress: Address = {
  line1: '',
  line2: '',
  city: '',
  stateCode: '27',
  postalCode: '',
};
function Discount({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CalculationDiscount;
  onChange: (v: CalculationDiscount) => void;
}) {
  return (
    <div className="invoice-discount">
      <label>
        {label}
        <select
          aria-label={label}
          value={value.kind}
          onChange={(e) =>
            onChange(
              e.target.value === 'none'
                ? { kind: 'none' }
                : { kind: e.target.value as 'amount' | 'percent', value: '0' },
            )
          }
        >
          <option value="none">No discount</option>
          <option value="percent">Percent (%)</option>
          <option value="amount">Amount (₹)</option>
        </select>
      </label>
      {value.kind !== 'none' && (
        <label>
          {value.kind === 'percent' ? 'Value (%)' : 'Value (₹)'}
          <input
            aria-label={`${label} value`}
            inputMode="decimal"
            required
            value={value.value}
            onChange={(e) => onChange({ ...value, value: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}
function Picker({
  kind,
  basePath,
  onCustomer,
  onItem,
  onClose,
}: {
  kind: 'customers' | 'catalog';
  basePath: string;
  onCustomer: (v: CustomerView) => void;
  onItem: (v: CatalogView) => void;
  onClose: () => void;
}) {
  const schema = kind === 'customers' ? customerPageSchema : catalogPageSchema;
  const directory = useDirectory<CustomerView | CatalogView>(
    `${basePath}/${kind}`,
    schema,
    true,
  );
  return (
    <Dialog
      title={kind === 'customers' ? 'Choose customer' : 'Add invoice item'}
      onClose={onClose}
    >
      <form
        role="search"
        className="invoice-picker-search"
        onSubmit={(e) => {
          e.preventDefault();
          directory.search(
            String(new FormData(e.currentTarget).get('q') ?? ''),
          );
        }}
      >
        <label>
          Search {kind}
          <input name="q" maxLength={80} placeholder="Name or code" />
        </label>
        <button className="button button-secondary">Search</button>
      </form>
      <FormError message={directory.loadError} />
      {directory.loading ? (
        <p role="status">Loading…</p>
      ) : directory.items.length === 0 ? (
        <p>
          No active records found. Add them in{' '}
          {kind === 'catalog' ? 'Catalog' : 'Customers'} first.
        </p>
      ) : (
        <ul className="invoice-picker-list">
          {directory.items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.name}</strong>
                <small>
                  {item.code}
                  {'price' in item
                    ? ` · ${formatPrice(item.price)} · ${item.priceIncludesGst ? 'incl.' : 'excl.'} GST`
                    : ''}
                </small>
              </div>
              <button
                className="button button-secondary"
                onClick={() => {
                  if ('price' in item) onItem(item);
                  else onCustomer(item);
                  onClose();
                }}
              >
                Select<span className="sr-only"> {item.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <DirectoryPagination
        offset={directory.offset}
        count={directory.items.length}
        hasMore={directory.hasMore}
        loading={directory.loading}
        onChange={directory.setOffset}
      />
    </Dialog>
  );
}
function PrintPreview({ data }: { data: InvoicePrintData }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const html = renderInvoice(data);
  useEffect(() => setReady(false), [html]);
  return (
    <section className="card invoice-print" id="invoice-copy" tabIndex={-1}>
      <div className="section-heading">
        <div>
          <h2>{data.number ? 'Document copy' : 'Draft print preview'}</h2>
          <p>A4 layout · browser Print / Save as PDF</p>
        </div>
        <button
          className="button button-secondary"
          disabled={!ready}
          onClick={() => frame.current?.contentWindow?.print()}
        >
          Print {data.number ? 'document' : 'draft'}
        </button>
      </div>
      <iframe
        ref={frame}
        title="Invoice A4 preview"
        sandbox="allow-same-origin allow-modals"
        srcDoc={html}
        onLoad={() => setReady(true)}
      />
    </section>
  );
}
export function InvoicesScreen(props: BusinessScreenProps) {
  const {
    recordId,
    onRecordNavigate,
    basePath,
    permissions,
    run,
    mutate,
    busy,
    error,
    onClearError,
    readOnly = false,
  } = props;
  const canManage = !readOnly && permissions.includes('invoices.manage');
  const [documentAction, setDocumentAction] = useState<
    'correction' | 'cancel' | null
  >(null);
  const [page, setPage] = useState<DirectoryPage<InvoiceSummary>>({
    items: [],
    hasMore: false,
  });
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('');
  const query = search.trim().toLowerCase();
  const matches = page.items.filter(
    (row) =>
      (!status || row.status === status) &&
      (!query ||
        row.customerName.toLowerCase().includes(query) ||
        row.number?.toLowerCase().includes(query)),
  );
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editor, setEditor] = useState<InvoiceRecord | null | undefined>(
    undefined,
  );
  const [customer, setCustomer] = useState<CustomerView | null>(null);
  const customerRegistrationError =
    customer?.gstin && customer.gstin.slice(0, 2) !== customer.address.stateCode
      ? `Check this customer's billing details: the GSTIN is for ${stateLabel(customer.gstin.slice(0, 2))}, but the saved billing address is in ${stateLabel(customer.address.stateCode)}. Open Customers, edit this customer, and correct the GSTIN or billing-address state to match their registration. Then select the customer again. Changing the delivery address below will not fix this mismatch.`
      : '';
  const [itemNames, setItemNames] = useState<Record<string, string>>({});
  const [picker, setPicker] = useState<'customers' | 'catalog' | null>(null);
  const [lines, setLines] = useState<InvoiceDraftLine[]>([]);
  const [discount, setDiscount] = useState<CalculationDiscount>({
    kind: 'none',
  });
  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [recordPrint, setRecordPrint] = useState<InvoicePrintData | null>(null);
  const [stale, setStale] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  const [createKey, setCreateKey] = useState(() => crypto.randomUUID());
  const [finalizeKey, setFinalizeKey] = useState(() => crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDialogElement>(null);
  const [compact, setCompact] = useState(
    () => matchMedia('(max-width: 650px)').matches,
  );
  useEffect(() => {
    const media = matchMedia('(max-width: 650px)');
    const sync = () => {
      if (!media.matches) summary.current?.close();
      setCompact(media.matches);
    };
    media.addEventListener('change', sync);
    sync();
    return () => media.removeEventListener('change', sync);
  }, []);
  const openSummary = () => {
    if (summary.current && !summary.current.open) summary.current.showModal();
    else document.getElementById('invoice-summary')?.focus();
  };
  const SummaryContainer = compact ? 'dialog' : 'aside';
  useEffect(() => {
    if (readOnly) setDocumentAction(null);
  }, [readOnly]);
  const reload = () => setAttempt((v) => v + 1);
  useEffect(() => {
    let active = true;
    if (recordId) return;
    setLoading(true);
    setLoadError('');
    void securityRequest<DirectoryPage<InvoiceSummary>>(
      `${basePath}/invoices?offset=${offset}`,
      undefined,
    )
      .then((data) => {
        if (active) setPage(invoicePageSchema.parse(data));
      })
      .catch(() => {
        if (active)
          setLoadError(
            'Could not load invoices. Refresh your workspace access and try again.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [basePath, offset, attempt, recordId]);
  const changed = () => {
    if (preview) setStale(true);
    setDirty(true);
    setPreview(null);
    setRecordPrint(null);
  };
  function open(record: InvoiceRecord | null | undefined) {
    setStale(false);
    if (record) record = invoiceRecordSchema.parse(record);
    onClearError();
    setEditor(record);
    setCustomer(null);
    setLines(record?.draft.lines ?? []);
    setDiscount(record?.draft.invoiceDiscount ?? { kind: 'none' });
    setPreview(null);
    setRecordPrint(record?.snapshot ?? null);
    setDirty(false);
    setCreateKey(crypto.randomUUID());
    setFinalizeKey(crypto.randomUUID());
    setItemNames(record?.lineDescriptions ?? {});
  }
  const detail = useRecordPage(
    `${basePath}/invoices`,
    recordId,
    invoiceRecordSchema,
    open,
  );
  function read(): InvoiceDraft {
    if (customerRegistrationError)
      throw new ApiError(
        400,
        'CUSTOMER_REGISTRATION_MISMATCH',
        customerRegistrationError,
      );
    const data = new FormData(form.current!);
    if (!customer && !editor)
      throw new ApiError(
        400,
        'INVALID_INPUT',
        'Choose a customer before calculating or saving.',
      );
    const result = invoiceDraftSchema.safeParse({
      version: editor?.version ?? 0,
      customerId: customer?.id ?? editor?.draft.customerId,
      issueDate: data.get('issueDate'),
      supplyDate: data.get('supplyDate'),
      deliveryAddress: readAddress(data),
      goodsTreatment: data.get('goodsTreatment'),
      ordinarySupplyConfirmed: data.get('ordinarySupplyConfirmed') === 'on',
      lines,
      invoiceDiscount: discount,
      notes: data.get('notes'),
      terms: data.get('terms'),
    });
    if (!result.success)
      throw new ApiError(400, 'INVALID_INPUT', validationMessage(result.error));
    return result.data;
  }
  const updateLine = (index: number, value: Partial<InvoiceDraftLine>) => {
    setLines((old) =>
      old.map((line, i) => (i === index ? { ...line, ...value } : line)),
    );
    changed();
  };
  async function calculate() {
    const response =
      editor && readonly
        ? await mutate<InvoicePreview>(
            `${basePath}/invoices/${editor.id}/preview`,
          )
        : await mutate<InvoicePreview>(`${basePath}/invoices/preview`, read());
    setStale(false);
    setPreview(invoicePreviewSchema.parse(response));
    setFinalizeKey(crypto.randomUUID());
  }
  const readonly =
    Boolean(editor && editor.status !== 'draft') ||
    Boolean(editor?.originalId) ||
    !canManage;
  const print = preview?.print ?? recordPrint;
  const printedLines = new Map(print?.lines.map((line) => [line.id, line]));
  const isDraft = !editor || editor.status === 'draft';
  const canFinalize =
    editor && isDraft && !readOnly && permissions.includes('invoices.finalize');
  const ready = Boolean(
    canFinalize && !dirty && preview && !preview.issuanceBlockers.length,
  );
  if (recordId && (detail.loading || detail.error))
    return (
      <RecordLoading
        {...detail}
        onBack={() => onRecordNavigate?.()}
        onRetry={detail.retry}
      />
    );
  if (editor === undefined)
    return (
      <section className="surface directory business-directory">
        <PageActions>
          {canManage && (
            <button
              className="button button-primary"
              onClick={() => onRecordNavigate?.('new')}
            >
              <Icon name="plus" size={16} />
              New invoice
            </button>
          )}
        </PageActions>
        <FormError message={error || loadError} />
        <div className="directory-tools">
          <label className="search-field">
            <Icon name="search" size={17} />
            <input
              type="search"
              aria-label="Search invoices on this page"
              placeholder="Customer or number on this page"
              maxLength={200}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <div className="directory-filters">
            <select
              aria-label="Document status on this page"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="finalized">Finalized</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <button
              className="icon-button"
              aria-label="Refresh invoices"
              onClick={reload}
              disabled={loading}
            >
              <Icon name="refresh" size={17} />
            </button>
          </div>
        </div>
        {(query || status) && (
          <p className="invoice-filter-summary" role="status">
            {matches.length} of {page.items.length} on this page ·{' '}
            <button
              className="button-quiet"
              onClick={() => {
                setSearch('');
                setStatus('');
              }}
            >
              Clear filters
            </button>
          </p>
        )}
        {loading ? (
          <p role="status" className="directory-loading">
            Loading invoices…
          </p>
        ) : loadError ? (
          <div className="recent-error">
            Invoices unavailable.<button onClick={reload}>Try again</button>
          </div>
        ) : matches.length ? (
          <InvoiceTable
            rows={matches}
            onOpen={(id) => onRecordNavigate?.(id)}
          />
        ) : (
          <EmptyState
            icon="invoice"
            title={
              query || status || offset
                ? 'No matches on this page'
                : 'No invoices yet'
            }
          >
            {query || status || offset
              ? 'Try another page or clear your filters.'
              : canManage
                ? 'Choose New invoice to start a draft. Only finalized invoices get an official number.'
                : 'Saved documents will appear here.'}
          </EmptyState>
        )}
        <DirectoryPagination
          offset={offset}
          count={page.items.length}
          hasMore={page.hasMore}
          loading={loading}
          onChange={setOffset}
        />
      </section>
    );
  return (
    <div
      className={
        compact ? 'invoice-workspace invoice-compact' : 'invoice-workspace'
      }
    >
      <PageActions>
        <button
          className="button button-quiet"
          onClick={() => onRecordNavigate?.()}
        >
          ← All invoices
        </button>
        <Badge
          tone={
            editor?.status === 'finalized'
              ? 'green'
              : isDraft
                ? 'amber'
                : 'neutral'
          }
        >
          {editor?.number ??
            (editor?.originalId
              ? editor.documentType === 'debit_note'
                ? 'Debit note draft'
                : 'Credit note draft'
              : editor
                ? 'Invoice draft'
                : 'New invoice draft')}
        </Badge>
      </PageActions>
      <FormError message={error} />
      <form
        ref={form}
        key={editor?.id ?? 'new'}
        onChange={changed}
        onInvalidCapture={(event) => {
          if (
            summary.current?.open &&
            event.target instanceof Element &&
            !summary.current.contains(event.target)
          )
            summary.current.close();
          let parent =
            event.target instanceof Element
              ? event.target.closest('details')
              : null;
          while (parent) {
            parent.open = true;
            parent = parent.parentElement?.closest('details') ?? null;
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (busy || !isDraft) return;
          const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
            'value',
          );
          void run(
            async () => {
              if (action === 'save') {
                const draft = read();
                const record = await mutate<InvoiceRecord>(
                  `${basePath}/invoices${editor ? `/${editor.id}` : ''}`,
                  editor ? draft : { ...draft, requestKey: createKey },
                  editor ? 'PUT' : 'POST',
                );
                setEditor(invoiceRecordSchema.parse(record));
                setStale(false);
                if (recordId !== record.id) onRecordNavigate?.(record.id, true);
                setCustomer(null);
                setDirty(false);
                setPreview(null);
                reload();
              } else await calculate();
            },
            action === 'save'
              ? 'Invoice draft saved.'
              : 'Invoice preview updated.',
          );
        }}
      >
        <nav
          className="form-outline invoice-jumps"
          aria-label="Invoice sections"
        >
          {[
            ['invoice-details', 'Customer & supply'],
            [
              'invoice-items',
              editor?.originalId ? 'Adjustment' : 'Items & pricing',
            ],
            ['invoice-notes', 'Notes & terms'],
            ['invoice-summary', 'Review & save'],
          ].map(([id, label], index) => (
            <button
              type="button"
              key={id}
              data-section={id}
              onClick={
                id === 'invoice-summary'
                  ? openSummary
                  : () => document.getElementById(id!)?.focus()
              }
            >
              <span>{index + 1}</span>
              {label}
            </button>
          ))}
          {print && (
            <button
              type="button"
              onClick={() => document.getElementById('invoice-copy')?.focus()}
            >
              A4 preview
              <Icon name="arrow" size={14} />
            </button>
          )}
        </nav>
        <div className="invoice-builder-grid">
          <div className="invoice-main">
            <section
              id="invoice-details"
              tabIndex={-1}
              className="card invoice-section"
            >
              <div className="section-heading">
                <div>
                  <h2>
                    {editor?.documentType === 'credit_note'
                      ? 'Credit note'
                      : editor?.documentType === 'debit_note'
                        ? 'Debit note'
                        : 'Invoice details'}
                  </h2>
                  <p>
                    {editor?.number
                      ? 'Issued document · editing is locked.'
                      : 'Drafts do not receive an official invoice number.'}
                  </p>
                </div>
                <Badge
                  tone={
                    isDraft
                      ? 'amber'
                      : editor?.status === 'finalized'
                        ? 'green'
                        : 'neutral'
                  }
                >
                  {editor?.status === 'cancelled'
                    ? 'Cancelled'
                    : editor?.status === 'finalized'
                      ? 'Finalized'
                      : 'Draft'}
                </Badge>
              </div>
              <fieldset
                disabled={readonly || busy}
                className="invoice-fields invoice-facts"
              >
                <div className="invoice-customer">
                  <div>
                    <small>Bill to</small>
                    <h3>
                      {customer?.name ??
                        editor?.customerName ??
                        'Choose a customer'}
                    </h3>
                    <p>
                      {customer?.gstin ||
                        (customer
                          ? 'Unregistered recipient'
                          : editor
                            ? 'Saved customer'
                            : 'Select an active customer to fill the delivery address.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={!permissions.includes('customers.read')}
                    onClick={() => setPicker('customers')}
                  >
                    {customer || editor ? 'Change customer' : 'Choose customer'}
                  </button>
                </div>
                <FormError message={customerRegistrationError} />
                <div className="form-grid">
                  <label>
                    Issue date
                    <input
                      name="issueDate"
                      type="date"
                      required
                      max={today()}
                      defaultValue={editor?.draft.issueDate ?? today()}
                    />
                  </label>
                  <label>
                    Supply date
                    <input
                      name="supplyDate"
                      type="date"
                      required
                      max={today()}
                      min="2026-10-29"
                      defaultValue={editor?.draft.supplyDate ?? today()}
                    />
                  </label>
                </div>
                <details
                  className="delivery-details"
                  open={!editor?.draft.ordinarySupplyConfirmed}
                >
                  <summary>Delivery &amp; tax details</summary>
                  <AddressFields
                    title="Delivery address"
                    key={customer?.id ?? editor?.id ?? 'address'}
                    address={
                      customer?.address ??
                      editor?.draft.deliveryAddress ??
                      blankAddress
                    }
                  />
                  <label className="goods-treatment">
                    Goods supply treatment
                    <select
                      name="goodsTreatment"
                      defaultValue={editor?.draft.goodsTreatment ?? 'movement'}
                    >
                      <option value="movement">
                        Goods move to delivery address
                      </option>
                      <option value="no_movement">
                        Goods stay at the specified address
                      </option>
                    </select>
                  </label>
                  <label className="check invoice-scope">
                    <input
                      type="checkbox"
                      name="ordinarySupplyConfirmed"
                      required
                      defaultChecked={
                        editor?.draft.ordinarySupplyConfirmed ?? false
                      }
                    />
                    I confirm ordinary domestic forward-charge supplies,
                    unrelated parties, sole monetary consideration and
                    independent items. Services follow the general rule, with no
                    special rules or e-commerce supplies.
                  </label>
                </details>
              </fieldset>
            </section>
            {!editor?.originalId ? (
              <section
                id="invoice-items"
                tabIndex={-1}
                className="card invoice-section"
              >
                <div className="section-heading">
                  <div>
                    <h2>
                      Items{' '}
                      {lines.length > 0 && (
                        <small>({lines.length} / 100)</small>
                      )}
                    </h2>
                    <p>Uses catalog prices and reviewed tax classifications.</p>
                  </div>
                  {!readonly && (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={
                        busy ||
                        lines.length >= 100 ||
                        !permissions.includes('catalog.read')
                      }
                      onClick={() => setPicker('catalog')}
                    >
                      <Icon name="plus" size={15} />
                      Add item
                    </button>
                  )}
                </div>
                {!readonly && !permissions.includes('catalog.read') && (
                  <p className="warning">
                    Ask your owner for catalog viewing access to add items.
                  </p>
                )}
                {lines.length === 0 ? (
                  <div className="invoice-items-empty">
                    <Icon name="roles" size={28} />
                    <h3>Add your products or services</h3>
                    <p>Select an item to set its quantity and discount.</p>
                  </div>
                ) : (
                  <div className="invoice-lines">
                    {lines.map((line, index) => {
                      const result = printedLines.get(line.id);
                      return (
                        <fieldset
                          key={line.id}
                          disabled={readonly || busy}
                          aria-label={'Item ' + (index + 1)}
                          className="invoice-line"
                        >
                          <div className="invoice-line-title">
                            <strong>
                              {index + 1}.{' '}
                              {itemNames[line.id] ??
                                result?.description ??
                                `Catalog item ${line.catalogItemId.slice(0, 8)}`}
                            </strong>
                            {result && (
                              <small>
                                {formatPrice(result.unitPrice)} / {result.unit}{' '}
                                · {result.priceIncludesGst ? 'incl.' : 'excl.'}{' '}
                                GST · {result.gstPercent}% GST
                              </small>
                            )}
                            {result && (
                              <strong className="line-total">
                                {formatPrice(result.total)}
                              </strong>
                            )}
                            {!readonly && (
                              <button
                                type="button"
                                className="icon-button"
                                aria-label={`Remove item ${index + 1}`}
                                onClick={() => {
                                  setLines((old) =>
                                    old.filter((l) => l.id !== line.id),
                                  );
                                  changed();
                                }}
                              >
                                <Icon name="close" size={16} />
                              </button>
                            )}
                          </div>
                          <div className="invoice-line-controls">
                            <label>
                              Quantity
                              <input
                                aria-label={`Quantity ${index + 1}`}
                                inputMode="decimal"
                                required
                                value={line.quantity}
                                onChange={(e) =>
                                  updateLine(index, {
                                    quantity: e.target.value,
                                  })
                                }
                              />
                            </label>
                            <Discount
                              label={`Line ${index + 1} discount`}
                              value={line.discount}
                              onChange={(v) =>
                                updateLine(index, { discount: v })
                              }
                            />
                            <label className="check">
                              <input
                                type="checkbox"
                                checked={line.invoiceDiscountEligible}
                                onChange={(e) =>
                                  updateLine(index, {
                                    invoiceDiscountEligible: e.target.checked,
                                  })
                                }
                              />
                              Invoice discount eligible
                            </label>
                          </div>
                          {(permissions.includes('price.override') ||
                            permissions.includes('tax.override') ||
                            permissions.includes(
                              'place_of_supply.override',
                            )) && (
                            <details className="line-options">
                              <summary>
                                {line.priceOverride ||
                                line.taxOverride ||
                                line.placeOfSupplyOverride
                                  ? 'Overrides applied · review details'
                                  : 'Price, tax & supply overrides'}
                              </summary>
                              {permissions.includes('price.override') && (
                                <details>
                                  <summary>Price override</summary>
                                  <div className="form-grid">
                                    <label>
                                      Override unit price (INR)
                                      <input
                                        inputMode="decimal"
                                        value={
                                          line.priceOverride?.unitPrice ?? ''
                                        }
                                        onChange={(e) =>
                                          updateLine(index, {
                                            priceOverride: e.target.value
                                              ? {
                                                  unitPrice: e.target.value,
                                                  reason:
                                                    line.priceOverride
                                                      ?.reason ?? '',
                                                }
                                              : undefined,
                                          })
                                        }
                                      />
                                    </label>
                                    {line.priceOverride && (
                                      <label>
                                        Price override reason
                                        <input
                                          required
                                          minLength={5}
                                          maxLength={300}
                                          value={line.priceOverride.reason}
                                          onChange={(e) =>
                                            updateLine(index, {
                                              priceOverride: {
                                                ...line.priceOverride!,
                                                reason: e.target.value,
                                              },
                                            })
                                          }
                                        />
                                      </label>
                                    )}
                                  </div>
                                </details>
                              )}
                              <TaxOverrides
                                line={line}
                                permissions={permissions}
                                onChange={(value) => updateLine(index, value)}
                              />
                            </details>
                          )}
                        </fieldset>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : (
              <section
                id="invoice-items"
                tabIndex={-1}
                className="card invoice-section"
              >
                <div className="section-heading">
                  <div>
                    <h2>Value adjustment</h2>
                    <p>
                      Uses the original invoice classification. Physical
                      quantities and new discounts are not changed.
                    </p>
                  </div>
                </div>
                <div className="invoice-fields">
                  <p>
                    <strong>Reason:</strong> {editor.correctionReason}
                  </p>
                  {editor.correction?.lines.map((line) => (
                    <p key={line.lineId}>
                      {editor.lineDescriptions[line.lineId]}:{' '}
                      <strong>{formatPrice(line.supplyValue)}</strong> before
                      tax
                    </p>
                  ))}
                </div>
              </section>
            )}
            <section
              id="invoice-notes"
              tabIndex={-1}
              className="card invoice-section"
            >
              <div className="section-heading">
                <div>
                  <h2>Notes & terms</h2>
                  <p>Included in the saved document and print layout.</p>
                </div>
              </div>
              <fieldset
                disabled={readonly || busy}
                className="invoice-fields form-grid"
              >
                <label>
                  Notes
                  <textarea
                    aria-label="Notes"
                    name="notes"
                    maxLength={1000}
                    defaultValue={editor?.draft.notes ?? ''}
                  />
                </label>
                <label>
                  Terms
                  <textarea
                    aria-label="Terms"
                    name="terms"
                    maxLength={2000}
                    defaultValue={editor?.draft.terms ?? ''}
                  />
                </label>
              </fieldset>
            </section>
          </div>
          <SummaryContainer
            className="invoice-sidebar"
            ref={compact ? summary : undefined}
            aria-labelledby="invoice-summary-title"
            onCancel={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            <section
              id="invoice-summary"
              tabIndex={-1}
              className="card invoice-section"
            >
              <div className="section-heading">
                <h2 id="invoice-summary-title">Summary</h2>
                {compact ? (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Close invoice summary"
                    disabled={busy}
                    onClick={() => summary.current?.close()}
                  >
                    <Icon name="close" />
                  </button>
                ) : (
                  <small>INR</small>
                )}
              </div>
              {!editor?.originalId && (
                <fieldset
                  className="invoice-fields"
                  disabled={readonly || busy}
                >
                  <Discount
                    label="Invoice discount"
                    value={discount}
                    onChange={(v) => {
                      setDiscount(v);
                      changed();
                    }}
                  />
                  <small>Allocated across eligible values before tax.</small>
                </fieldset>
              )}
              {print ? (
                <div className="invoice-totals" aria-live="polite">
                  {Object.entries({
                    'Supply value': print.totals.supplyValue,
                    CGST: print.totals.cgst,
                    SGST: print.totals.sgst,
                    UTGST: print.totals.utgst,
                    IGST: print.totals.igst,
                    'Grand total': print.totals.total,
                  }).map(([key, value]) => (
                    <div
                      key={key}
                      className={
                        key === 'Grand total' ? 'invoice-grand-total' : ''
                      }
                    >
                      <span>{key}</span>
                      <strong>{formatPrice(value)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="invoice-padding">
                  {stale
                    ? 'Your edits changed the preview. Calculate again for updated GST and totals.'
                    : isDraft
                      ? 'Calculate to see discounts, GST and the total.'
                      : 'No saved print copy for this document.'}
                </p>
              )}
              <div className="invoice-actions">
                {isDraft && (
                  <p role="status" className="draft-progress">
                    {dirty ? (
                      <strong>Unsaved changes</strong>
                    ) : editor ? (
                      'Draft saved'
                    ) : (
                      'New draft'
                    )}
                    {preview &&
                      (preview.issuanceBlockers.length
                        ? ' · Issuance blocked'
                        : ready
                          ? ' · Ready to finalize'
                          : ' · Preview calculated')}
                  </p>
                )}
                {isDraft && (
                  <>
                    <button
                      className={
                        editor && !dirty && !preview
                          ? 'button button-primary'
                          : 'button button-secondary'
                      }
                      value="calculate"
                      disabled={
                        busy ||
                        (readOnly && !editor) ||
                        (!readonly && lines.length === 0)
                      }
                    >
                      Calculate & preview
                    </button>
                    {!readonly && (
                      <button
                        className={
                          editor && !dirty
                            ? 'button button-secondary'
                            : 'button button-primary'
                        }
                        value="save"
                        disabled={busy || lines.length === 0}
                      >
                        Save draft
                      </button>
                    )}
                    {canFinalize && (
                      <button
                        type="button"
                        className={
                          ready
                            ? 'button button-primary'
                            : 'button button-secondary'
                        }
                        disabled={busy || !ready}
                        onClick={() => {
                          if (
                            !preview ||
                            !window.confirm(
                              'Finalize this document? Issued records cannot be edited.',
                            )
                          )
                            return;
                          void run(async () => {
                            open(
                              await mutate<InvoiceRecord>(
                                `${basePath}/invoices/${editor.id}/finalize`,
                                {
                                  version: editor.version,
                                  requestKey: finalizeKey,
                                  previewDigest: preview.digest,
                                },
                              ),
                            );
                            reload();
                          }, 'Document finalized.');
                        }}
                      >
                        Finalize{' '}
                        {editor.documentType === 'credit_note'
                          ? 'credit note'
                          : editor.documentType === 'debit_note'
                            ? 'debit note'
                            : 'invoice'}
                      </button>
                    )}
                  </>
                )}
                {editor?.status === 'finalized' &&
                  editor.documentType === 'invoice' &&
                  !readOnly &&
                  permissions.includes('invoices.correct') && (
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busy}
                      onClick={() => {
                        const reason = window.prompt(
                          'Reason for a full credit reversal (at least 5 characters):',
                        );
                        if (!reason) return;
                        void run(async () => {
                          const credit = await mutate<InvoiceRecord>(
                            `${basePath}/invoices/${editor.id}/full-credit`,
                            {
                              requestKey: crypto.randomUUID(),
                              issueDate: today(),
                              reason,
                            },
                          );
                          open(credit);
                          onRecordNavigate?.(credit.id, true);
                          reload();
                        }, 'Credit draft created.');
                      }}
                    >
                      Create full credit reversal
                    </button>
                  )}
                {isDraft &&
                  !readOnly &&
                  !ready &&
                  !preview?.issuanceBlockers.length && (
                    <small>
                      {!readonly && !lines.length
                        ? 'Add at least one item to save or calculate.'
                        : !readonly && (!editor || dirty)
                          ? 'Save your draft, then calculate a fresh preview before issuing.'
                          : canFinalize
                            ? 'Calculate and review the saved draft before finalizing.'
                            : 'Only an authorized issuer can finalize a saved draft.'}
                    </small>
                  )}
                {preview?.issuanceBlockers.map((message) => (
                  <p className="invoice-gate" key={message}>
                    {message}
                  </p>
                ))}
                {editor?.status === 'finalized' &&
                  editor.documentType === 'invoice' &&
                  !readOnly &&
                  permissions.includes('invoices.correct') && (
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => {
                        onClearError();
                        summary.current?.close();
                        setDocumentAction('correction');
                      }}
                    >
                      Create credit / debit note
                    </button>
                  )}
                {editor?.status === 'draft' &&
                  editor.correction &&
                  !readOnly &&
                  permissions.includes('invoices.correct') && (
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => {
                        onClearError();
                        summary.current?.close();
                        setDocumentAction('correction');
                      }}
                    >
                      Edit correction draft
                    </button>
                  )}
                {editor &&
                  editor.status !== 'cancelled' &&
                  !readOnly &&
                  permissions.includes('invoices.cancel') && (
                    <button
                      type="button"
                      className="button button-quiet"
                      onClick={() => {
                        onClearError();
                        summary.current?.close();
                        setDocumentAction('cancel');
                      }}
                    >
                      {editor.number ? 'Cancel document' : 'Discard draft'}
                    </button>
                  )}
                {editor?.cancellation && (
                  <p role="status" className="invoice-gate">
                    Cancelled: {editor.cancellation.reason}. The original record
                    is retained.
                  </p>
                )}
                {print && (
                  <button
                    type="button"
                    className="button-quiet"
                    onClick={() => {
                      summary.current?.close();
                      document.getElementById('invoice-copy')?.focus();
                    }}
                  >
                    View print layout
                  </button>
                )}
              </div>
            </section>
          </SummaryContainer>
        </div>
        {compact && (
          <div className="mobile-invoice-review">
            <span>
              {print ? 'Total' : 'Invoice summary'}
              {print && <strong>{formatPrice(print.totals.total)}</strong>}
            </span>
            <button
              className="button-primary"
              type="button"
              onClick={openSummary}
            >
              Review invoice
            </button>
          </div>
        )}
      </form>
      {print && <PrintPreview data={print} />}
      {editor && documentAction === 'correction' && (
        <CorrectionDialog
          record={editor}
          basePath={basePath}
          busy={busy}
          error={error}
          mutate={mutate}
          run={run}
          onClose={() => setDocumentAction(null)}
          onSaved={(record) => {
            open(record);
            if (recordId !== record.id) onRecordNavigate?.(record.id, true);
            setDocumentAction(null);
            reload();
          }}
        />
      )}
      {editor && documentAction === 'cancel' && (
        <CancellationDialog
          record={editor}
          basePath={basePath}
          busy={busy}
          error={error}
          mutate={mutate}
          run={run}
          onClose={() => setDocumentAction(null)}
          onSaved={(record) => {
            open(record);
            if (recordId !== record.id) onRecordNavigate?.(record.id, true);
            setDocumentAction(null);
            reload();
          }}
        />
      )}
      {picker && (
        <Picker
          kind={picker}
          basePath={basePath}
          onClose={() => setPicker(null)}
          onCustomer={(value) => {
            setCustomer(value);
            changed();
          }}
          onItem={(item) => {
            const id = crypto.randomUUID();
            setLines((old) => [
              ...old,
              {
                id,
                catalogItemId: item.id,
                quantity: '1',
                discount: { kind: 'none' },
                invoiceDiscountEligible: true,
              },
            ]);
            setItemNames((old) => ({ ...old, [id]: item.name }));
            changed();
          }}
        />
      )}
    </div>
  );
}
