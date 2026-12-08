"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { useRef, useState } from "react";

import { ProofDialog } from "@/components/ProofDialog";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Spinner,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { proofs } from "@/lib/endpoints";
import { date, qty, text } from "@/lib/format";
import { useGridState } from "@/lib/useGridState";

/**
 * Proofs — the web equivalent of ProofSQL's frmSelect (task E4).
 *
 * The legacy form had exactly one entry point: type a job number into txJobNo and tab or
 * click off it (txJobNo_Validate looks the job up in Soset and populates the rest of the
 * screen, or shows a message box if it can't). This page is that same entry point — a job
 * number field, submitted here rather than driven by a Validate event — handed straight to
 * ProofDialog, which already does the lookup, editing and preview/print (see its doc comment).
 *
 * This is a second way in to the exact same dialog the order line's Proof button opens
 * (OrderDetailPage) — neither depends on the other, both just supply a job number.
 */
export default function ProofsPage() {
  const [jobNoInput, setJobNoInput] = useState("");
  const [searchedJobNo, setSearchedJobNo] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const search = () => {
    const jobNo = jobNoInput.trim();
    if (!jobNo) return;
    setSearchedJobNo(jobNo);
  };

  // NOTE: the Recent jobs list is not part of the legacy proof tool, which only had the job number
  // box. It was added to make testing during development, and finding valid jobs to proof,
  // easier. It is collapsed by default for that reason; remove it if it is not wanted in production.
  //
  // The recent jobs list starts closed, and stays open or closed as people move between screens.
  const [recentOpen, setRecentOpen] = useGridState("proofs:recentOpen", false);

  // The 25 newest jobs in Soset. Only existence is checked there; clicking a row does exactly what
  // typing its number and pressing View proof does, so a job with no customer or product reports
  // its error in the same place.
  const recent = useQuery({
    queryKey: ["proofs", "recent"],
    queryFn: () => proofs.recent(),
    staleTime: 0,
    // Nothing is read from Soset while the list is closed.
    enabled: recentOpen,
  });

  const openRecent = (jobNo: string) => {
    setJobNoInput(jobNo);
    setSearchedJobNo(jobNo);
  };

  return (
    <>
      <PageHeader
        title="Proofs"
        description="Look up a job by number to view, edit and print its proof."
      />

      <Card className="max-w-md">
        <CardBody>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              search();
            }}
          >
            <Field label="Job number" className="flex-1">
              <Input
                ref={inputRef}
                value={jobNoInput}
                onChange={(e) => setJobNoInput(e.target.value)}
                onFocus={(e) => e.target.select()}
                placeholder="e.g. 100757"
                autoFocus
              />
            </Field>
            <Button type="submit" variant="primary" disabled={!jobNoInput.trim()}>
              <Search className="size-3.5" />
              View proof
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card className="mt-4 max-w-3xl">
        <CardHeader
          title="Recent jobs"
          description="The 25 newest jobs in Soset that have not been invoiced yet. Click one to open its proof. Any job can still be opened by typing its number."
          actions={
            <Button
              type="button"
              onClick={() => setRecentOpen(!recentOpen)}
              aria-expanded={recentOpen}
            >
              {recentOpen ? (
                <ChevronDown className="size-3.5" />
              ) : (
                <ChevronRight className="size-3.5" />
              )}
              {recentOpen ? "Hide" : "Show"}
            </Button>
          }
        />
        {!recentOpen ? null : recent.isLoading ? (
          <Spinner label="Loading recent jobs…" />
        ) : recent.isError ? (
          <ErrorState error={recent.error} />
        ) : !recent.data?.length ? (
          <EmptyState title="No jobs found" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Job</Th>
                <Th>Date</Th>
                <Th>Customer</Th>
                <Th>Product</Th>
                <Th align="right">Qty</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recent.data.map((job) => (
                <tr
                  key={job.jobNo}
                  onClick={() => openRecent(job.jobNo)}
                  className="cursor-pointer hover:bg-slate-50"
                >
                  <Td className="font-medium">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openRecent(job.jobNo);
                      }}
                      className="text-sky-700 hover:underline focus-visible:underline"
                    >
                      {job.jobNo}
                    </button>
                  </Td>
                  <Td>{date(job.date)}</Td>
                  <Td>{text(job.customerInfo)}</Td>
                  <Td>{text(job.productId)}</Td>
                  <Td align="right">{qty(job.quantity)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <ProofDialog
        jobNo={searchedJobNo}
        onClose={() => {
          setSearchedJobNo(null);
          // Legacy behaviour: the field keeps the job number after Validate, ready to be
          // re-entered or corrected. Refocus it so the next lookup doesn't need a click.
          inputRef.current?.focus();
        }}
      />
    </>
  );
}
