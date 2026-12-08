"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Printer, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useDocumentPreview } from "@/components/HtmlPreviewModal";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  EmptyState,
  ErrorState,
  Spinner,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { jobCards } from "@/lib/endpoints";
import { qty as formatQty, text } from "@/lib/format";
import { loadStampImages } from "@/lib/jobCardImages";
import { buildJobCardBatchPrintHtml } from "@/lib/jobCardPrint";

/**
 * Print job cards: PrtJobCard.frm. A card is printed for every stamp in Soset whose status is
 * Corrected and that has not yet been exported. There is no run to pick, so the panel says how
 * many are ready and prints them. As in the old form, printing does not mark the stamps; Soset
 * marks them exported when it exports its stamp file, so a card stays in the list until then.
 */
export function JobCardPrintPanel() {
  const query = useQuery({
    queryKey: ["job-cards", "corrected"],
    queryFn: () => jobCards.corrected(),
    // A print screen should show what is true now, not a cached list from a minute ago.
    staleTime: 0,
  });

  const [preview, setPreview] = useState(false);
  const output = useDocumentPreview();

  const cards = query.data?.cards ?? [];
  const count = query.data?.count ?? 0;

  // The stamp artwork is fetched first, so each card prints with its picture.
  const printBatch = useMutation({
    mutationFn: async () => {
      const images = await loadStampImages(cards.map((c) => c.jobNo));
      await output.show("Job cards", buildJobCardBatchPrintHtml("Job cards", cards, images), preview);
    },
  });

  const printBlocked = cards.length === 0 || query.isFetching || printBatch.isPending;

  // Alt+P prints, as the legacy "&Print Job Cards" button did. Held in a ref so the one window
  // listener always calls the latest render's handler; it lives only while this tab is showing.
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandlerRef.current = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
      if (event.altKey && !event.shiftKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        if (!printBlocked) printBatch.mutate();
      }
    };
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <Card>
      {output.modal}
      <CardHeader
        title="Ready to print"
        description="Stamps with status Corrected that have not been exported yet."
        actions={
          <div className="flex items-center gap-3">
            <Checkbox
              label="Preview"
              checked={preview}
              onChange={(event) => setPreview(event.target.checked)}
            />
            <Button onClick={() => query.refetch()} loading={query.isFetching && !query.isLoading}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button
              variant="primary"
              disabled={cards.length === 0 || query.isFetching}
              loading={printBatch.isPending}
              onClick={() => printBatch.mutate()}
              title="Print the job cards that are ready (Alt+P)"
            >
              <Printer className="size-3.5" />
              Print {cards.length > 0 ? `${cards.length} job card${cards.length === 1 ? "" : "s"}` : ""}
            </Button>
          </div>
        }
      />

      {query.isLoading ? (
        <Spinner label="Loading job cards…" />
      ) : query.isError ? (
        <CardBody>
          <ErrorState error={query.error} />
        </CardBody>
      ) : (
        <>
          <CardBody>
            <p className="text-sm text-slate-600" aria-live="polite">
              <span className="text-base font-semibold text-slate-900">{count}</span> job card
              {count === 1 ? " is" : "s are"} ready to print.
            </p>
          </CardBody>

          {cards.length === 0 ? (
            <EmptyState
              title="No job cards to print"
              description="No stamp has the Corrected status and is waiting to be exported."
            />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Job no.</Th>
                  <Th>Order</Th>
                  <Th>Customer</Th>
                  <Th>Product</Th>
                  <Th>Colour</Th>
                  <Th align="right">Qty</Th>
                  <Th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cards.map((card) => (
                  <tr key={card.jobNo}>
                    <Td>{card.jobNo}</Td>
                    <Td>
                      {card.orderId === null ? (
                        "—"
                      ) : (
                        <Link
                          href={`/orders/${card.orderId}`}
                          className="text-sky-700 hover:text-sky-900"
                        >
                          {card.orderId}
                        </Link>
                      )}
                    </Td>
                    <Td>{text(card.custInfo?.split("\n")[0])}</Td>
                    <Td>{text(card.prodName ?? card.prodId)}</Td>
                    <Td>{text(card.colour)}</Td>
                    <Td align="right">{formatQty(card.quantity)}</Td>
                    <Td>{card.rush && <Badge tone="amber">Rush</Badge>}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </>
      )}
    </Card>
  );
}
