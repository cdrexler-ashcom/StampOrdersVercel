import { api } from "./api";
import type {
  AddOrderLineRequest,
  AddTrackingRequest,
  ArchiveHeader,
  ArchiveLine,
  EmailBatchResult,
  EmailSendResult,
  BankableReceipt,
  CreateOrderRequest,
  CreditCheckResult,
  OpenOrderCheckResult,
  Customer,
  DepositResult,
  DepositSummary,
  DespatchLabels,
  InvoiceHeader,
  InvoiceRunRequest,
  InvoiceRunResult,
  JobCard,
  JobCardReadyResult,
  OpenItem,
  OrderHeader,
  OrderLine,
  OrderListItem,
  OrderTotalsResult,
  PostDepositRequest,
  UpdateOrderLineRequest,
  UpdateOrderRequest,
  PriceResult,
  ProcessReceiptsResult,
  ProofJobResponse,
  ProofRecentJob,
  ProofPreviewRequest,
  ProofEmailRequest,
  Receipt,
  RecordReceiptRequest,
  SosetColour,
  SosetProduct,
  SosetStamp,
  SosetStatus,
  SosetTableInfo,
  BinStatus,
  Bin,
  CreateBinRequest,
  UpdateBinRequest,
  ControlSettings,
  StateInvoice,
  UpdateInvoiceStateRequest,
  CreateInvoiceStateRequest,
  UpdateStampLabelRequest,
  StampLabel,
  CreateStampLabelRequest,
  CustomerRequest,
  CurrentUser,
  LoginRequest,
  LoginResult,
  PricingRuleRequest,
  PricingRuleResult,
  PriceListImportResult,
  PriceListSeedResult,
  PriceListStatus,
  ProductPrice,
  ProductPriceRequest,
  ImportResult,
} from "@/types/api";

/**
 * One function per API endpoint, named after the route it calls.
 *
 * Nothing here invents behaviour. Where the UI needs something the API does not expose,
 * that gap is recorded in DESIGN-NOTES.md rather than faked at this layer.
 */

// --- Orders -----------------------------------------------------------------------------

export const orders = {
  /** GET /api/orders */
  list: (
    params: {
      custId?: number;
      runNo?: string;
      sortBy?: string;
      sortDir?: "asc" | "desc";
      custTitle?: string[];
      runNos?: string[];
      binNo?: string[];
      orderId?: string[];
    } = {},
  ) => api.get<OrderListItem[]>("/api/orders", params),

  /** GET /api/orders/{orderId} */
  get: (orderId: number) => api.get<OrderHeader>(`/api/orders/${orderId}`),

  /** POST /api/orders */
  create: (body: CreateOrderRequest) => api.post<OrderHeader>("/api/orders", body),

  /** PUT /api/orders/{orderId} */
  update: (orderId: number, body: UpdateOrderRequest) =>
    api.put<OrderHeader>(`/api/orders/${orderId}`, body),

  /** POST /api/orders/{orderId}/lines */
  addLine: (orderId: number, body: AddOrderLineRequest) =>
    api.post<OrderLine>(`/api/orders/${orderId}/lines`, body),

  /** PUT /api/orders/{orderId}/lines/{jobNo} */
  updateLine: (orderId: number, jobNo: string, body: UpdateOrderLineRequest) =>
    api.put<OrderLine>(
      `/api/orders/${orderId}/lines/${encodeURIComponent(jobNo)}`,
      body,
    ),

  /** DELETE /api/orders/{orderId}/lines/{jobNo} */
  removeLine: (orderId: number, jobNo: string) =>
    api.delete<void>(`/api/orders/${orderId}/lines/${encodeURIComponent(jobNo)}`),

  /** GET /api/orders/{orderId}/totals */
  totals: (orderId: number) =>
    api.get<OrderTotalsResult>(`/api/orders/${orderId}/totals`),

  /** DELETE /api/orders/{orderId} */
  remove: (orderId: number) => api.delete<void>(`/api/orders/${orderId}`),

  /** GET /api/orders/credit-check/{custId} */
  creditCheck: (custId: number) =>
    api.get<CreditCheckResult>(`/api/orders/credit-check/${custId}`),

  /** GET /api/orders/open-order-check/{custId} */
  openOrderCheck: (custId: number) =>
    api.get<OpenOrderCheckResult>(`/api/orders/open-order-check/${custId}`),

  /** GET /api/orders/{orderId}/job-card */
  jobCard: (orderId: number) =>
    api.get<JobCard[]>(`/api/orders/${orderId}/job-card`),
};

// --- Job cards --------------------------------------------------------------------------

export const jobCards = {
  /**
   * GET /api/job-cards/corrected — the cards ready to print, as the old Print Job Cards form chose
   * them: Soset stamps with status Corrected that are not yet exported. No run.
   */
  corrected: () => api.get<JobCardReadyResult>("/api/job-cards/corrected"),

  /**
   * GET /api/job-cards/{jobNo} — one job's card straight from Soset, as the old Reprint Job Card
   * form did, so it also works for a job on an invoice that has been posted. Answers 404 when
   * Soset has no stamp for the job number.
   */
  forJob: (jobNo: string) => api.get<JobCard>(`/api/job-cards/${encodeURIComponent(jobNo)}`),

  /** GET /api/job-cards/{jobNo}/image — the stamp artwork printed on the card, or 404 if none. */
  imageUrl: (jobNo: string) => `/api/job-cards/${encodeURIComponent(jobNo)}/image`,
};

// --- Invoicing --------------------------------------------------------------------------

export const invoices = {
  /** POST /api/invoices/runs/stage — returns the staged invoice headers, with their lines. */
  stageRun: (body: InvoiceRunRequest) =>
    api.post<InvoiceHeader[]>("/api/invoices/runs/stage", body),

  /** POST /api/invoices/runs/post */
  postStaged: () => api.post<InvoiceRunResult>("/api/invoices/runs/post"),

  /** GET /api/invoices/staged */
  staged: () => api.get<InvoiceHeader[]>("/api/invoices/staged"),

  /** GET /api/invoices/history */
  history: (
    params: {
      custId?: number;
      invoiceNo?: string;
      sortBy?: string;
      sortDir?: "asc" | "desc";
      custTitle?: string[];
      custCode?: string[];
      runNo?: string[];
      invoiceNos?: string[];
      orderId?: string[];
      email?: string[];
      phoneNo?: string[];
      recipient?: string[];
      /** Part of the recipient's name (the search box), as opposed to `recipient`'s exact names. */
      recipientName?: string;
      /** Part of the invoice email address (the search box), not the exact `email` column filter. */
      emailSearch?: string;
      /** Part of the invoice phone number; the API ignores spaces, hyphens and brackets. */
      phoneSearch?: string;
      /** Invoice date range, yyyy-MM-dd, both days included. */
      dateFrom?: string;
      dateTo?: string;
      jobNo?: string;
      custOrderNo?: string;
    } = {},
  ) => api.get<ArchiveHeader[]>("/api/invoices/history", params),

  /**
   * GET /api/invoices/history/{invoiceNo}/pdf — the PDF that is attached to the invoice's emails
   * (with `docket`, its delivery docket). A path for `api.getBlob`, not a link to open directly.
   */
  pdfUrl: (invoiceNo: string, docket = false) =>
    `/api/invoices/history/${encodeURIComponent(invoiceNo)}/pdf${docket ? "?docket=true" : ""}`,

  /** GET /api/invoices/history/{invoiceNo} */
  historyDetail: (invoiceNo: string) =>
    api.get<{ invoice: ArchiveHeader; lines: ArchiveLine[] }>(
      `/api/invoices/history/${encodeURIComponent(invoiceNo)}`,
    ),

  /**
   * POST /api/invoices/history/{invoiceNo}/email — sends the invoice to the customer (E1).
   * `subject` and `message` are optional: blank uses the standard subject and greeting. The invoice
   * is attached as a PDF; with `deliveryDocket` the delivery docket (no prices) is sent instead.
   */
  email: (
    invoiceNo: string,
    toOverride?: string,
    extra?: { subject?: string; message?: string; deliveryDocket?: boolean },
  ) =>
    api.post<EmailSendResult>(`/api/invoices/history/${encodeURIComponent(invoiceNo)}/email`, {
      ...(toOverride ? { toOverride } : {}),
      ...(extra?.subject ? { subject: extra.subject } : {}),
      ...(extra?.message ? { message: extra.message } : {}),
      ...(extra?.deliveryDocket ? { deliveryDocket: true } : {}),
    }),
};

// --- Receipts ---------------------------------------------------------------------------

export const receipts = {
  /** POST /api/receipts */
  record: (body: RecordReceiptRequest) => api.post<Receipt>("/api/receipts", body),

  /** POST /api/receipts/process */
  process: () => api.post<ProcessReceiptsResult>("/api/receipts/process"),

  /** GET /api/receipts/outstanding/{custId} */
  outstanding: (custId: number) =>
    api.get<OpenItem[]>(`/api/receipts/outstanding/${custId}`),
};

// --- Deposits ---------------------------------------------------------------------------

export const deposits = {
  /** GET /api/deposits/bankable */
  bankable: () => api.get<BankableReceipt[]>("/api/deposits/bankable"),

  /** POST /api/deposits */
  post: (body: PostDepositRequest) => api.post<DepositResult>("/api/deposits/", body),

  /** GET /api/deposits */
  list: () => api.get<DepositSummary[]>("/api/deposits/"),
};

// --- Tracking ---------------------------------------------------------------------------

export const tracking = {
  /** GET /api/tracking/pending */
  pending: () => api.get<ArchiveHeader[]>("/api/tracking/pending"),

  /** POST /api/tracking */
  add: (body: AddTrackingRequest) => api.post<void>("/api/tracking/", body),

  /** GET /api/tracking/parse-barcode — the consignment number inside a scanned carrier barcode */
  parseBarcode: (barcode: string) =>
    api.get<{ trackingNo: string }>("/api/tracking/parse-barcode", { barcode }),

  /** GET /api/tracking/labels/{invoiceNo} — return and delivery label lines */
  labels: (invoiceNo: string) =>
    api.get<DespatchLabels>(`/api/tracking/labels/${encodeURIComponent(invoiceNo)}`),

  /** PUT /api/tracking/{archiveId}/tracking-no — free-text edit, pending invoices only */
  setTrackingNo: (archiveId: number, trackingNo: string) =>
    api.put<void>(`/api/tracking/${archiveId}/tracking-no`, { trackingNo }),

  /** PUT /api/tracking/{archiveId}/required — pending invoices only */
  setRequired: (archiveId: number, required: boolean) =>
    api.put<void>(`/api/tracking/${archiveId}/required`, { required }),

  /** POST /api/tracking/advance */
  advance: () => api.post<{ updated: number }>("/api/tracking/advance"),

  /** GET /api/tracking/awaiting-notification */
  awaitingNotification: () =>
    api.get<ArchiveHeader[]>("/api/tracking/awaiting-notification"),

  /** POST /api/tracking/{archiveId}/notified */
  markNotified: (archiveId: number) =>
    api.post<void>(`/api/tracking/${archiveId}/notified`),

  /** POST /api/tracking/{archiveId}/send-notification — real SMTP send (E1) */
  sendNotification: (archiveId: number) =>
    api.post<EmailSendResult>(`/api/tracking/${archiveId}/send-notification`),

  /** POST /api/tracking/send-notifications — send every awaiting notification (E1) */
  sendAllNotifications: () =>
    api.post<EmailBatchResult>("/api/tracking/send-notifications"),
};

// --- Reference --------------------------------------------------------------------------

export const customers = {
  /** GET /api/customers */
  search: (
    params: {
      search?: string;
      sortBy?: string;
      sortDir?: "asc" | "desc";
      title?: string[];
      address3?: string[];
      priceCode?: string[];
      discPct?: string[];
    } = {},
  ) => api.get<Customer[]>("/api/customers", params),

  /** GET /api/customers/{custId} */
  get: (custId: number) => api.get<Customer>(`/api/customers/${custId}`),
  /** POST /api/customers */
  create: (body: CustomerRequest) => api.post<Customer>("/api/customers", body),
  /** PUT /api/customers/{custId} */
  update: (custId: number, body: CustomerRequest) => api.put<Customer>(`/api/customers/${custId}`, body),
};

export const bins = {
  /** GET /api/bins */
  list: (params: { status?: BinStatus } = {}) => api.get<Bin[]>("/api/bins", params),

  /** GET /api/bins/{binNo} */
  get: (binNo: number) => api.get<Bin>(`/api/bins/${binNo}`),

  /** POST /api/bins */
  create: (body: CreateBinRequest) => api.post<Bin>("/api/bins", body),

  /** PUT /api/bins/{binNo} */
  update: (binNo: number, body: UpdateBinRequest) =>
    api.put<Bin>(`/api/bins/${binNo}`, body),

  /** DELETE /api/bins/{binNo} */
  remove: (binNo: number) => api.delete<void>(`/api/bins/${binNo}`),
};

export const stampLabels = {
  /** GET /api/stamp-labels */
  list: (params: { search?: string } = {}) => api.get<StampLabel[]>("/api/stamp-labels", params),
  /** GET /api/stamp-labels/{labelCode} */
  get: (labelCode: string) =>
    api.get<StampLabel>(`/api/stamp-labels/${encodeURIComponent(labelCode)}`),
  /** POST /api/stamp-labels */
  create: (body: CreateStampLabelRequest) => api.post<StampLabel>("/api/stamp-labels", body),
  /** PUT /api/stamp-labels/{labelCode} */
  update: (labelCode: string, body: UpdateStampLabelRequest) =>
    api.put<StampLabel>(`/api/stamp-labels/${encodeURIComponent(labelCode)}`, body),
  /** DELETE /api/stamp-labels/{labelCode} */
  remove: (labelCode: string) =>
    api.delete<void>(`/api/stamp-labels/${encodeURIComponent(labelCode)}`),
};

export const invoiceStates = {
  /** GET /api/invoice-states */
  list: () => api.get<StateInvoice[]>("/api/invoice-states"),
  /** GET /api/invoice-states/{state} */
  get: (state: string) =>
    api.get<StateInvoice>(`/api/invoice-states/${encodeURIComponent(state)}`),
  /**
   * GET /api/invoice-states/{state}/letterhead - the company logo as an image (404 when the
   * company has none). Fetched with the bearer token because a bare <img src> would get a 401.
   */
  letterhead: (state: string, signal?: AbortSignal) =>
    api.getBlob(`/api/invoice-states/${encodeURIComponent(state)}/letterhead`, signal),
  /** POST /api/invoice-states */
  create: (body: CreateInvoiceStateRequest) =>
    api.post<StateInvoice>("/api/invoice-states", body),
  /** PUT /api/invoice-states/{state} */
  update: (state: string, body: UpdateInvoiceStateRequest) =>
    api.put<StateInvoice>(`/api/invoice-states/${encodeURIComponent(state)}`, body),
  /** DELETE /api/invoice-states/{state} */
  remove: (state: string) =>
    api.delete<void>(`/api/invoice-states/${encodeURIComponent(state)}`),
};

export const settings = {
  /** GET /api/settings/control */
  control: () => api.get<ControlSettings>("/api/settings/control"),
  /** PUT /api/settings/control */
  updateControl: (body: ControlSettings) =>
    api.put<ControlSettings>("/api/settings/control", body),
};

export const reference = {
  /** GET /api/reference/products */
    products: (
    params: {
      search?: string;
      sortBy?: string;
      sortDir?: "asc" | "desc";
      prodName?: string[];
      cut?: string[];
    } = {},
  ) => api.get<SosetProduct[]>("/api/reference/products", params),

  /** GET /api/reference/products/{prodId} */
  product: (prodId: string) =>
    api.get<SosetProduct>(`/api/reference/products/${encodeURIComponent(prodId)}`),

  /** GET /api/reference/colours */
  colours: () => api.get<SosetColour[]>("/api/reference/colours"),

  /** GET /api/reference/price */
  price: (prodId: string, custId: number) =>
    api.get<PriceResult>("/api/reference/price", { prodId, custId }),
};

// --- Soset diagnostics ------------------------------------------------------------------

export const soset = {
  /** GET /api/soset/status */
  status: () => api.get<SosetStatus>("/api/soset/status"),

  /** GET /api/soset/tables */
  tables: () => api.get<SosetTableInfo[]>("/api/soset/tables"),

  /** GET /api/soset/stamps/{jobNo} */
  stamp: (jobNo: string) =>
    api.get<SosetStamp>(`/api/soset/stamps/${encodeURIComponent(jobNo)}`),

  /** GET /api/soset/next-order-number */
  nextOrderNumber: () =>
    api.get<{ parameter: string; value: string }>("/api/soset/next-order-number"),
};

// --- Proofs -----------------------------------------------------------------------------

export const proofs = {
  /** GET /api/proofs/recent — the 25 newest jobs in Soset, newest first. */
  recent: () => api.get<ProofRecentJob[]>("/api/proofs/recent"),

  /** GET /api/proofs/{jobNo} — the proof screen's defaults, from txJobNo_Validate. */
  job: (jobNo: string, signal?: AbortSignal) =>
    api.get<ProofJobResponse>(`/api/proofs/${encodeURIComponent(jobNo)}`, undefined, signal),

  /** GET /api/proofs/{jobNo}/image — the scanned stamp design, or 404 if none was scanned. */
  imageUrl: (jobNo: string) => `/api/proofs/${encodeURIComponent(jobNo)}/image`,

  /** POST /api/proofs/preview — renders the proof as a self-contained HTML document. */
  preview: (body: ProofPreviewRequest) => api.postText("/api/proofs/preview", body),

  /** POST /api/proofs/email — emails the proof to the customer as a PDF (ProofSQL btAccept). */
  email: (body: ProofEmailRequest) =>
    api.post<EmailSendResult>("/api/proofs/email", body),

  /**
   * PUT /api/proofs/default-message — saves the email text as the default for every future proof
   * (ProofSQL's Set as Default button). One setting for the whole system.
   */
  setDefaultMessage: (messageText: string) =>
    api.put<void>("/api/proofs/default-message", { messageText }),
};

// --- Health -----------------------------------------------------------------------------

export const health = {
  /** GET /health/ready */
  ready: async (): Promise<boolean> => {
    try {
      const response = await fetch("/health/ready", { cache: "no-store" });
      return response.ok;
    } catch {
      return false;
    }
  },
};

// --- Imports -----------------------------------------------------------------------------
export const imports = {
  /** POST /api/imports/web-orders (D2). Multipart CSV upload. */
  webOrders: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.postForm<ImportResult>("/api/imports/web-orders", formData);
  },
};
// --- Price list (Orders database prices, M31-M33) ----------------------------------------
export const priceList = {
  /** GET /api/pricing/products/status */
  status: () => api.get<PriceListStatus>("/api/pricing/products/status"),

  /** GET /api/pricing/products */
  list: () => api.get<ProductPrice[]>("/api/pricing/products"),

  /** PUT /api/pricing/products/{prodId}. Adds the product or replaces its prices. */
  save: (prodId: string, body: ProductPriceRequest) =>
    api.put<ProductPrice>(`/api/pricing/products/${encodeURIComponent(prodId)}`, body),

  /** DELETE /api/pricing/products/{prodId} */
  remove: (prodId: string) =>
    api.delete<void>(`/api/pricing/products/${encodeURIComponent(prodId)}`),

  /** GET /api/pricing/products/export. The whole list as CSV, for Excel. */
  exportCsv: () => api.getBlob("/api/pricing/products/export"),

  /** POST /api/pricing/products/import. A dry run unless told otherwise; the file is read again to apply. */
  importCsv: (file: File, apply: boolean) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.postForm<PriceListImportResult>(
      `/api/pricing/products/import?dryRun=${apply ? "false" : "true"}`,
      formData,
    );
  },

  /** POST /api/pricing/products/seed-from-soset. A dry run unless told otherwise. */
  seedFromSoset: (apply: boolean) =>
    api.post<PriceListSeedResult>(
      `/api/pricing/products/seed-from-soset?dryRun=${apply ? "false" : "true"}`,
    ),
};

// --- Pricing ----------------------------------------------------------------------------
export const pricing = {
  /** GET /api/pricing */
  list: (params: { prodId?: string } = {}) =>
    api.get<PricingRuleResult[]>("/api/pricing", params),

  /** GET /api/pricing/{id} */
  get: (id: number) => api.get<PricingRuleResult>(`/api/pricing/${id}`),

  /** POST /api/pricing */
  create: (body: PricingRuleRequest) => api.post<PricingRuleResult>("/api/pricing", body),

  /** PUT /api/pricing/{id} */
  update: (id: number, body: PricingRuleRequest) =>
    api.put<PricingRuleResult>(`/api/pricing/${id}`, body),

  /** DELETE /api/pricing/{id} */
  remove: (id: number) => api.delete<void>(`/api/pricing/${id}`),
};
// --- Auth (H2) --------------------------------------------------------------------------
export const auth = {
  /** POST /api/auth/login — public. Returns a bearer token on success, 401 otherwise. */
  login: (body: LoginRequest) => api.post<LoginResult>("/api/auth/login", body),

  /** GET /api/auth/me — validates the current token and returns the identity. */
  me: () => api.get<CurrentUser>("/api/auth/me"),
};

// --- Exports ----------------------------------------------------------------------------

export const exportsApi = {
  /**
   * GET /api/exports/consignments.csv — the Toll consignment file PrtInvoice.frm wrote for runs 2
   * and 6, one row per despatched invoice (credits left out). Filters are optional; `runNo` is the
   * run the invoice was raised on and `from`/`to` bound the invoice date.
   */
  consignmentsCsv: (filters: { from?: string; to?: string; runNo?: string }) => {
    const query = new URLSearchParams();
    if (filters.from) query.set("from", filters.from);
    if (filters.to) query.set("to", filters.to);
    if (filters.runNo) query.set("runNo", filters.runNo);
    const suffix = query.toString();
    return api.getBlob(`/api/exports/consignments.csv${suffix ? `?${suffix}` : ""}`);
  },
};
