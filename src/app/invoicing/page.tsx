"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Modal,
  Notice,
  PageHeader,
  Spinner,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { carrierFileName, saveBlob } from "@/lib/download";
import { exportsApi, invoices, orders } from "@/lib/endpoints";
import { date, dateInput, documentTotals, money, text } from "@/lib/format";
import { printReportHtml } from "@/lib/print";
import { fetchReportHtml } from "@/lib/reports";
import type { InvoiceHeader, InvoiceRunRequest, InvoiceRunResult } from "@/types/api";

/**
 * Invoice run.
 *
 * Replaces PrtInvoice.frm, EmailInvoices.frm and the run-number boxes that were scattered
 * across them. (ReprintBatch.frm — "Reprint last batch" — was dropped at the customer's
 * request.) The API separates staging from posting deliberately
 * ("Stages orders and allocates invoice numbers. Does not post."), so the screen is built
 * around that: select, stage, review, then commit.
 *
 * The legacy application allocated numbers and printed in one irreversible action. Here
 * the review step sits between the two.
 */
/**
 * The runs the legacy form accepted (StartRun_LostFocus: "Run number must be 1, 2, 3, 5, 6 or 7").
 * Other runs can still hold orders (run 4 does in the test data; its real use ended around 2010),
 * so any run that has live orders is offered too, as an invoice run. Whether run 4 is retired is a
 * question for Phil (QUESTIONS-FOR-PHIL.md).
 */
const STANDARD_RUNS = ["1", "2", "3", "5", "6", "7"];

/** The runs that print delivery dockets; every other run prints invoices (see the API's IsDocketRun). */
const DOCKET_RUNS = ["1", "2", "5", "6"];

/** The runs that wrote a Toll consignment file in the legacy invoice run. */
const CARRIER_RUNS = ["2", "6"];

/** The carrier runs present in a posted batch (credits never ship, so they don't count). */
function carrierRunsFor(batch: InvoiceHeader[]): string[] {
  const runs = new Set(
    batch.filter((header) => !header.credit).map((header) => header.runNo?.trim() ?? ""),
  );
  return CARRIER_RUNS.filter((run) => runs.has(run));
}

export default function InvoicingPage() {
  const queryClient = useQueryClient();

  // One run at a time, as the legacy Print Invoices form (PrtInvoice.frm) worked since 30/09/20: it
  // only used its Start Run box and fetched that single run (its End Run box was hidden). The API
  // still accepts a start/end range (startRun/endRun), but this screen sends the same number for
  // both so exactly one run is staged. See DESIGN-NOTES.md, "Invoice run".
  const [mode, setMode] = useState<"runRange" | "selected">("runRange");
  // F2 jumps to the Run box. Switching from "selected orders" has to wait for the box to render,
  // so the key bumps a counter and an effect does the focusing.
  const runInputRef = useRef<HTMLInputElement>(null);
  const [focusRunRequest, setFocusRunRequest] = useState(0);
  const [run, setRun] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(dateInput(new Date()));
  const [selected, setSelected] = useState<Set<number>>(new Set());
  // POST /api/invoices/runs/stage returns the staged headers, not a run summary — the
  // net/GST figures are derived from their lines the same way the review table below is.
  const [stageResult, setStageResult] = useState<InvoiceHeader[] | null>(null);
  const [postResult, setPostResult] = useState<InvoiceRunResult | null>(null);
  const [printDockets, setPrintDockets] = useState(true);
  // Set once the dockets have been sent to the printer; holds how many, and drives the
  // "did they print correctly?" confirmation that gates posting.
  const [docketCheck, setDocketCheck] = useState<number | null>(null);
  // Runs 3 and 7 print invoices (stinvoice) instead of dockets. When a run has both, the invoices
  // wait until the docket check is answered, as in PrtInvoice.frm, so one print does not replace
  // the other.
  const [invoicesPending, setInvoicesPending] = useState(0);
  const [invoiceCheck, setInvoiceCheck] = useState<number | null>(null);
  // The one-action run: asks "OK to print?" first, as PrtInvoice.frm did.
  const [confirmRun, setConfirmRun] = useState(false);
  const [emptyRun, setEmptyRun] = useState(false);

  const liveOrders = useQuery({ queryKey: ["orders", {}], queryFn: () => orders.list() });
  const staged = useQuery({
    queryKey: ["invoices", "staged"],
    queryFn: () => invoices.staged(),
  });

  const stageMutation = useMutation({
    mutationFn: (body: InvoiceRunRequest) => invoices.stageRun(body),
    onSuccess: (result) => {
      setStageResult(result);
      setPostResult(null);
      setDocketCheck(null);
      setInvoiceCheck(null);
      setInvoicesPending(0);
      queryClient.invalidateQueries({ queryKey: ["invoices", "staged"] });
    },
  });

  // Legacy PrtInvoice.frm printed the delivery dockets between staging and posting, then asked
  // "N delivery docket(s) should have been printed. Have they printed correctly?" and only
  // posted on Yes. The DelDocket report reads the staging tables, which posting empties, so
  // this order is required, not just a courtesy. Dockets are the staged invoices flagged
  // DirectDel — the API sets that from the run number (runs 1, 2, 5, 6).
  const docketMutation = useMutation({
    mutationFn: async () => {
      const html = await fetchReportHtml("DelDocket", "html", { directDel: true });
      // Wait for the print dialog to close before asking whether they printed.
      await printReportHtml(html);
    },
    onSuccess: () => {
      setDocketCheck(docketCount);
      setInvoicesPending(stagedCount - docketCount);
    },
  });

  const printInvoices = async () => {
    const html = await fetchReportHtml("STINVOICE", "html", { directDel: false });
    await printReportHtml(html);
  };

  const invoiceMutation = useMutation({
    mutationFn: printInvoices,
    onSuccess: () => {
      setInvoiceCheck(invoicesPending);
      setInvoicesPending(0);
    },
  });

  // Runs 2 and 6 also wrote a Toll consignment file in PrtInvoice.frm. The batch being posted is
  // remembered here so the file can be fetched for exactly its run and invoice date afterwards.
  const [carrierNote, setCarrierNote] = useState<{ ok: boolean; message: string } | null>(null);

  const downloadCarrierFile = async (filters: { from?: string; to?: string; runNo?: string }) => {
    const blob = await exportsApi.consignmentsCsv(filters);
    saveBlob(blob, carrierFileName());
  };

  const postMutation = useMutation({
    mutationFn: async () => {
      const batch = staged.data ?? [];
      const result = await invoices.postStaged();
      return { result, batch };
    },
    onSuccess: ({ result, batch }) => {
      setCarrierNote(null);
      for (const runNo of carrierRunsFor(batch)) {
        const dates = batch
          .filter((header) => !header.credit && header.runNo?.trim() === runNo)
          .map((header) => header.invoiceDate)
          .filter((value): value is string => !!value)
          .sort();
        downloadCarrierFile({ runNo, from: dates[0], to: dates[dates.length - 1] })
          .then(() =>
            setCarrierNote({ ok: true, message: `Toll consignment file for run ${runNo} downloaded.` }),
          )
          .catch((error: unknown) =>
            setCarrierNote({
              ok: false,
              message: `The invoices posted, but the Toll consignment file for run ${runNo} could not be made: ${
                error instanceof Error ? error.message : "unknown error"
              }. Use Carrier file below to try again.`,
            }),
          );
      }
      setPostResult(result);
      setStageResult(null);
      setSelected(new Set());
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["tracking"] });
    },
  });

  // M13: select a run and go, with no review list in between. Stages the run, prints the
  // delivery dockets (runs 1, 2, 5, 6) or the invoices (runs 3, 7) while the staging tables still
  // hold them, then hands over to the "did they print correctly?" check, which posts on Yes.
  // The step-by-step cards below stay for anyone who wants to review the staged invoices first.
  const runMutation = useMutation({
    mutationFn: async (body: InvoiceRunRequest) => {
      const result = await invoices.stageRun(body);
      const dockets = result.filter((header) => header.directDel).length;
      const invoiceTotal = result.length - dockets;
      if (printDockets && dockets > 0) {
        const html = await fetchReportHtml("DelDocket", "html", { directDel: true });
        await printReportHtml(html);
      } else if (printDockets && invoiceTotal > 0) {
        await printInvoices();
      }
      return { result, dockets, invoices: invoiceTotal };
    },
    onSuccess: ({ result, dockets, invoices: invoiceTotal }) => {
      setPostResult(null);
      setDocketCheck(null);
      queryClient.invalidateQueries({ queryKey: ["invoices", "staged"] });
      setEmptyRun(result.length === 0);
      if (result.length === 0) return;
      setStageResult(result);
      if (printDockets && dockets > 0) {
        setDocketCheck(dockets);
        setInvoicesPending(invoiceTotal);
      } else if (printDockets && invoiceTotal > 0) setInvoiceCheck(invoiceTotal);
      else postMutation.mutate();
    },
  });

  // Manual download of the Toll file, for a run that posted earlier (or a failed automatic one).
  const [carrierRun, setCarrierRun] = useState("2");
  const [carrierFrom, setCarrierFrom] = useState(dateInput(new Date()));
  const [carrierTo, setCarrierTo] = useState(dateInput(new Date()));
  const carrierMutation = useMutation({
    mutationFn: () =>
      downloadCarrierFile({
        runNo: carrierRun.trim() || undefined,
        from: carrierFrom || undefined,
        to: carrierTo ? `${carrierTo}T23:59:59` : undefined,
      }),
  });

  const toggle = (orderId: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  const buildRunBody = (): InvoiceRunRequest => {
    const body: InvoiceRunRequest = {
      invoiceDate: invoiceDate ? new Date(invoiceDate).toISOString() : null,
    };

    if (mode === "selected") {
      body.orderIds = Array.from(selected);
    } else {
      body.startRun = Number(run);
      body.endRun = Number(run);
    }

    return body;
  };

  const stage = () => stageMutation.mutate(buildRunBody());

  // Legacy wording: runs 3 and 7 printed invoices, every other run printed delivery dockets.
  // The standard runs, then any other run that has live orders (run 4 today).
  const otherRuns = Array.from(
    new Set(
      (liveOrders.data ?? [])
        .map((order) => order.runNo?.trim() ?? "")
        .filter((value) => value !== "" && !STANDARD_RUNS.includes(value)),
    ),
  ).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  const runOptions = [...STANDARD_RUNS, ...otherRuns].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  const runLabel = (value: string) =>
    `Run ${value} — ${
      DOCKET_RUNS.includes(value)
        ? "delivery dockets"
        : STANDARD_RUNS.includes(value)
          ? "invoices"
          : "invoices (not a standard run)"
    }`;

  const runIsInvoices = mode === "runRange" && run !== "" && !DOCKET_RUNS.includes(run);
  const runTitle =
    mode === "runRange" ? `Invoices for Run: ${run}` : "Invoices for the selected orders";
  const runQuestion =
    mode === "selected"
      ? `OK to invoice the ${selected.size} selected order(s)?`
      : runIsInvoices
        ? "OK to print invoices?"
        : "OK to print delivery dockets?";

  // How many the run will produce, for the confirmation. Orders with no lines are never staged
  // (the legacy form skipped them, and so does the API), so they are counted apart.
  const ordersInScope = (liveOrders.data ?? []).filter((order) =>
    mode === "selected" ? selected.has(order.orderId) : order.runNo?.trim() === run,
  );
  const runDocumentCount = ordersInScope.filter((order) => order.lineCount > 0).length;
  const runSkippedCount = ordersInScope.length - runDocumentCount;
  const runDocumentNoun = mode === "runRange" && !runIsInvoices ? "delivery docket" : "invoice";
  const runCountText =
    runDocumentCount === 0
      ? "There are no orders with lines to invoice."
      : `${runDocumentCount} ${runDocumentNoun}(s) will be printed.` +
        (runSkippedCount > 0 ? ` ${runSkippedCount} order(s) with no lines will be skipped.` : "");

  const stagedCount = staged.data?.length ?? 0;
  const docketCount = staged.data?.filter((header) => header.directDel).length ?? 0;
  const stagedTotals = stageResult?.reduce(
    (acc, header) => {
      const totals = documentTotals(header.lines ?? []);
      return { net: acc.net + totals.net, gst: acc.gst + totals.gst };
    },
    { net: 0, gst: 0 },
  );
  const canStage =
    mode === "selected" ? selected.size > 0 : runOptions.includes(run);

  // The Run invoices button, also reachable with Alt+P as the legacy "&Print Invoices/Dockets"
  // button was. Refreshes the order list so the count in the confirmation is current.
  const runBlocked =
    !canStage || stageMutation.isPending || runMutation.isPending || docketCheck !== null || invoiceCheck !== null;
  const openRunConfirmation = () => {
    void liveOrders.refetch();
    setConfirmRun(true);
  };

  // "Have they printed correctly?" — the legacy message boxes took Y and N, so the buttons do too.
  const answerDocketCheck = (yes: boolean) => {
    setDocketCheck(null);
    if (!yes) {
      setInvoicesPending(0);
    } else if (invoicesPending > 0) {
      invoiceMutation.mutate();
    } else {
      postMutation.mutate();
    }
  };
  const answerInvoiceCheck = (yes: boolean) => {
    setInvoiceCheck(null);
    if (yes) postMutation.mutate();
  };
  const printCheckBusy = postMutation.isPending || invoiceMutation.isPending;

  useEffect(() => {
    if (focusRunRequest === 0) return;
    runInputRef.current?.focus();
    runInputRef.current?.select();
  }, [focusRunRequest]);

  // Held in a ref so the one window listener always calls the latest render's handlers.
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandlerRef.current = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;

      // F2: go to the Run box (switching back from "selected orders" if needed).
      if (event.key === "F2" && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        if (mode !== "runRange") setMode("runRange");
        setFocusRunRequest((count) => count + 1);
        return;
      }

      // Alt+P: run the invoices.
      if (event.altKey && !event.shiftKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (!runBlocked && !confirmRun) openRunConfirmation();
        return;
      }

      // Y / N answer the printed-correctly question, unless the person is typing in a field.
      if (event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key !== "y" && key !== "n") return;
      const target = event.target as HTMLElement | null;
      if (target && /^(input|textarea|select)$/i.test(target.tagName)) return;
      if (target?.isContentEditable) return;
      if (printCheckBusy) return;

      if (docketCheck !== null) {
        event.preventDefault();
        answerDocketCheck(key === "y");
      } else if (invoiceCheck !== null) {
        event.preventDefault();
        answerInvoiceCheck(key === "y");
      }
    };
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <>
      <PageHeader
        title="Invoice run"
        description="Run invoices in one action, or stage a run, review it, then post."
      />

      <Modal
        open={confirmRun}
        onClose={() => setConfirmRun(false)}
        title={runTitle}
        description={
          printDockets
            ? "This stages the run, prints the delivery dockets or invoices, then posts once you confirm they printed correctly."
            : "This stages the run and posts it."
        }
        footer={
          <>
            <Button onClick={() => setConfirmRun(false)}>No</Button>
            <Button
              variant="primary"
              autoFocus
              onClick={() => {
                setConfirmRun(false);
                runMutation.mutate(buildRunBody());
              }}
            >
              Yes
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">{runQuestion}</p>
        <p className="mt-2 text-sm font-medium text-slate-900">{runCountText}</p>
      </Modal>

      {postResult && (
        <div className="mb-4">
          <Notice tone="green" title={`Posted ${postResult.invoiceCount} invoice(s)`}>
            Net {money(postResult.totalNet)} · GST {money(postResult.totalGst)}
          </Notice>
        </div>
      )}

      {carrierNote && (
        <div className="mb-4">
          <Notice tone={carrierNote.ok ? "green" : "red"} title="Carrier file">
            {carrierNote.message}
          </Notice>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader
              title="1. Select orders"
              description="By run number (one run at a time), or by picking individual orders."
            />
            <CardBody className="space-y-4">
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="radio"
                    checked={mode === "runRange"}
                    onChange={() => setMode("runRange")}
                    className="size-4 border-slate-300 text-sky-700 focus:ring-sky-600"
                  />
                  Run number
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="radio"
                    checked={mode === "selected"}
                    onChange={() => setMode("selected")}
                    className="size-4 border-slate-300 text-sky-700 focus:ring-sky-600"
                  />
                  Selected orders ({selected.size})
                </label>
              </div>

              {mode === "runRange" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field
                    label="Run"
                    error={
                      run.trim() !== "" && !runOptions.includes(run.trim())
                        ? `Run ${run.trim()} is not one of the runs this screen invoices (${runOptions.join(", ")}).`
                        : undefined
                    }
                    hint={
                      runOptions.includes(run.trim())
                        ? runLabel(run.trim())
                        : "Type a run number, or pick one from the list. F2 jumps here. Runs 1, 2, 5 and 6 print delivery dockets; every other run prints invoices."
                    }
                  >
                    {/* Typing is the main way in; the datalist offers the same runs as a dropdown. */}
                    <Input
                      ref={runInputRef}
                      value={run}
                      list="invoice-run-options"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="e.g. 1"
                      title="Run number (F2)"
                      onChange={(e) => setRun(e.target.value.trim())}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <datalist id="invoice-run-options">
                      {runOptions.map((value) => (
                        <option key={value} value={value} label={runLabel(value)} />
                      ))}
                    </datalist>
                  </Field>
                  <Field label="Invoice date">
                    <Input
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                    />
                  </Field>
                </div>
              )}

              {mode === "selected" && (
                <>
                  <Field label="Invoice date" className="max-w-52">
                    <Input
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                    />
                  </Field>

                  {liveOrders.isLoading ? (
                    <Spinner />
                  ) : (liveOrders.data?.length ?? 0) === 0 ? (
                    <EmptyState title="No live orders to invoice" />
                  ) : (
                    <div className="max-h-80 overflow-y-auto rounded-md border border-slate-200">
                      <Table>
                        <thead className="sticky top-0 bg-slate-50">
                          <tr>
                            <Th />
                            <Th>Order</Th>
                            <Th>Customer</Th>
                            <Th>Date</Th>
                            <Th>Run</Th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {liveOrders.data?.map((order) => (
                            <tr key={order.orderId} className="hover:bg-slate-50">
                              <Td>
                                <input
                                  type="checkbox"
                                  checked={selected.has(order.orderId)}
                                  onChange={() => toggle(order.orderId)}
                                  className="size-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                                />
                              </Td>
                              <Td>{order.orderId}</Td>
                              <Td>{text(order.custTitle)}</Td>
                              <Td>{date(order.date)}</Td>
                              <Td>{text(order.runNo)}</Td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    </div>
                  )}
                </>
              )}

              {runMutation.isError && (
                <Notice tone="red" title="Run failed">
                  {(runMutation.error as Error).message} Any invoices already staged are listed under 2; you can finish from there.
                </Notice>
              )}

              {emptyRun && (
                <Notice tone="amber" title="No orders to invoice">
                  There are no orders to invoice for this selection.
                </Notice>
              )}

              {stageMutation.isError && (
                <Notice tone="red" title="Staging failed">
                  {(stageMutation.error as Error).message}
                </Notice>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  onClick={stage}
                  loading={stageMutation.isPending}
                  disabled={!canStage || runMutation.isPending}
                  title="Allocate invoice numbers and stop, so you can review before posting"
                >
                  Stage run only
                </Button>
                <Button
                  variant="primary"
                  onClick={openRunConfirmation}
                  loading={runMutation.isPending}
                  disabled={!canStage || stageMutation.isPending || docketCheck !== null || invoiceCheck !== null}
                  title="Stage, print the delivery dockets, confirm, and post (Alt+P)"
                >
                  Run invoices
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="2. Review staged invoices"
              description="Invoice numbers are allocated. Nothing is committed until you post."
              actions={
                stagedCount > 0 ? (
                  <Badge tone="amber">{stagedCount} staged</Badge>
                ) : undefined
              }
            />

            {staged.isLoading ? (
              <Spinner />
            ) : staged.isError ? (
              <ErrorState error={staged.error} />
            ) : stagedCount === 0 ? (
              <EmptyState
                title="Nothing staged"
                description="Stage a run above to see it here."
              />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Invoice</Th>
                    <Th>Order</Th>
                    <Th>Customer</Th>
                    <Th>Date</Th>
                    <Th align="right">Lines</Th>
                    <Th align="right">Total</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staged.data?.map((invoice) => (
                    <tr key={invoice.invoiceNo ?? invoice.orderId}>
                      <Td>
                        <span className="font-medium text-slate-900">
                          {text(invoice.invoiceNo)}
                        </span>
                        {invoice.credit && (
                          <Badge tone="violet" className="ml-2">
                            Credit
                          </Badge>
                        )}
                      </Td>
                      <Td>
                        <Link
                          href={`/orders/${invoice.orderId}`}
                          className="text-sky-700 hover:text-sky-900"
                        >
                          {invoice.orderId}
                        </Link>
                      </Td>
                      <Td>{text(invoice.custTitle)}</Td>
                      <Td>{date(invoice.invoiceDate)}</Td>
                      <Td align="right">{invoice.lines?.length ?? 0}</Td>
                      <Td align="right">
                        {money(documentTotals(invoice.lines ?? []).gross)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="3. Post" />
            <CardBody className="space-y-3">
              <p className="text-sm text-slate-600">
                Posting writes the ledger and archive, releases bins, and removes the
                orders from the live list.
              </p>

              {stageResult && stagedTotals && (
                <Notice tone="amber" title="Staged and ready">
                  {stageResult.length} invoice(s) · Net {money(stagedTotals.net)} · GST{" "}
                  {money(stagedTotals.gst)}
                </Notice>
              )}

              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={printDockets}
                  disabled={docketCheck !== null || invoiceCheck !== null}
                  onChange={(e) => setPrintDockets(e.target.checked)}
                  className="mt-0.5 size-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                />
                <span>
                  Print the delivery dockets and invoices before posting
                  <span className="block text-xs text-slate-500">
                    {stagedCount === 0
                      ? "Printed before posting; you confirm they printed before it posts."
                      : `${docketCount} delivery docket(s) (runs 1, 2, 5, 6) and ${stagedCount - docketCount} invoice(s) (runs 3, 7) staged.`}
                  </span>
                </span>
              </label>

              {docketMutation.isError && (
                <Notice tone="red" title="Delivery dockets failed">
                  {(docketMutation.error as Error).message}
                </Notice>
              )}

              {invoiceMutation.isError && (
                <Notice tone="red" title="Invoices failed to print">
                  {(invoiceMutation.error as Error).message}
                </Notice>
              )}

              {postMutation.isError && (
                <Notice tone="red" title="Posting failed">
                  {(postMutation.error as Error).message}
                </Notice>
              )}

              {docketCheck !== null ? (
                <Notice tone="amber" title="Delivery dockets">
                  <p>
                    {docketCheck} delivery docket(s) should have been printed. Have they
                    printed correctly?
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={printCheckBusy}
                      autoFocus
                      title="Y"
                      onClick={() => answerDocketCheck(true)}
                    >
                      {invoicesPending > 0 ? "Yes, print invoices" : "Yes, post"}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={postMutation.isPending}
                      title="N"
                      onClick={() => answerDocketCheck(false)}
                    >
                      No, don&apos;t post
                    </Button>
                  </div>
                </Notice>
              ) : invoiceCheck !== null ? (
                <Notice tone="amber" title="Invoices">
                  <p>
                    {invoiceCheck} invoice(s) should have been printed. Have they printed
                    correctly?
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={postMutation.isPending}
                      autoFocus
                      title="Y"
                      onClick={() => answerInvoiceCheck(true)}
                    >
                      Yes, post
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={postMutation.isPending}
                      title="N"
                      onClick={() => answerInvoiceCheck(false)}
                    >
                      No, don&apos;t post
                    </Button>
                  </div>
                </Notice>
              ) : (
                <Button
                  variant="primary"
                  className="w-full"
                  loading={postMutation.isPending || docketMutation.isPending || invoiceMutation.isPending}
                  disabled={stagedCount === 0}
                  onClick={() => {
                    if (printDockets && docketCount > 0) docketMutation.mutate();
                    else if (printDockets && stagedCount > 0) {
                      setInvoicesPending(stagedCount);
                      invoiceMutation.mutate();
                    } else postMutation.mutate();
                  }}
                >
                  <CheckCircle2 className="size-3.5" />
                  {printDockets && docketCount > 0
                    ? `Print dockets, then post ${stagedCount} invoice(s)`
                    : printDockets && stagedCount > 0
                      ? `Print invoices, then post ${stagedCount} invoice(s)`
                      : `Post ${stagedCount > 0 ? `${stagedCount} invoice(s)` : "staged run"}`}
                </Button>
              )}
            </CardBody>
          </Card>

          {postResult && postResult.invoices.length > 0 && (
            <Card>
              <CardHeader
                title="Posted"
                description="Open an invoice to print or send it."
              />
              <CardBody className="space-y-1.5">
                {postResult.invoices.map((invoice) => (
                  <Link
                    key={invoice.archiveId}
                    href={`/invoices/${encodeURIComponent(invoice.invoiceNo ?? "")}`}
                    className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-sm hover:bg-slate-100"
                  >
                    <span className="min-w-0 truncate">
                      <FileText className="mr-1.5 inline size-3.5 text-slate-400" />
                      <span className="font-medium text-slate-900">
                        {text(invoice.invoiceNo)}
                      </span>
                      <span className="text-slate-500">
                        {" "}
                        — {text(invoice.customerTitle)}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-600">
                      {money(invoice.grossAmount)}
                    </span>
                  </Link>
                ))}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Carrier file"
              description="The Toll consignment file for runs 2 and 6. It downloads by itself when those runs post; use this to get it again."
            />
            <CardBody className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <Field label="Run">
                  <Input
                    value={carrierRun}
                    inputMode="numeric"
                    onChange={(event) => setCarrierRun(event.target.value)}
                  />
                </Field>
                <Field label="From">
                  <Input
                    type="date"
                    value={carrierFrom}
                    onChange={(event) => setCarrierFrom(event.target.value)}
                  />
                </Field>
                <Field label="To">
                  <Input
                    type="date"
                    value={carrierTo}
                    onChange={(event) => setCarrierTo(event.target.value)}
                  />
                </Field>
              </div>
              {carrierMutation.isError && (
                <Notice tone="red" title="Carrier file failed">
                  {(carrierMutation.error as Error).message}
                </Notice>
              )}
              <Button loading={carrierMutation.isPending} onClick={() => carrierMutation.mutate()}>
                Download carrier file
              </Button>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
