"use client";

import { useMutation } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useState } from "react";

import { useDocumentPreview } from "@/components/HtmlPreviewModal";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ErrorState,
  Field,
  Input,
} from "@/components/ui";
import { ApiError } from "@/lib/api";
import { jobCards, orders } from "@/lib/endpoints";
import { loadStampImages } from "@/lib/jobCardImages";
import { buildJobCardBatchPrintHtml, buildJobCardPrintHtml } from "@/lib/jobCardPrint";

/**
 * Reprint a job card: ReprintJobCard.frm. By job number (read straight from Soset, so any job can
 * be reprinted, including one on an invoice that has already been posted) or by order number.
 */
export function JobCardReprintPanel() {
  const output = useDocumentPreview();

  // --- Reprint one job ---------------------------------------------------------------------
  const [jobPreview, setJobPreview] = useState(false);
  const [jobInput, setJobInput] = useState("");
  const jobNo = jobInput.trim();

  const reprintJob = useMutation({
    mutationFn: async (job: string) => {
      try {
        return { job, card: await jobCards.forJob(job) };
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return { job, card: null };
        throw error;
      }
    },
    onSuccess: async ({ job, card }) => {
      if (!card) return;
      const images = await loadStampImages([card.jobNo]);
      await output.show(
        `Job card — ${job}`,
        buildJobCardBatchPrintHtml(`Job card — ${job}`, [card], images),
        jobPreview,
      );
    },
  });

  // --- Reprint one order -------------------------------------------------------------------
  const [orderPreview, setOrderPreview] = useState(false);
  const [orderInput, setOrderInput] = useState("");
  const orderId = /^\d+$/.test(orderInput.trim()) ? Number(orderInput.trim()) : null;

  const reprintOrder = useMutation({
    mutationFn: async (id: number) => {
      const found = await orders.jobCard(id);
      return { id, found };
    },
    onSuccess: async ({ id, found }) => {
      if (found.length === 0) return;
      const images = await loadStampImages(found.map((c) => c.jobNo));
      await output.show(
        `Job card — order ${id}`,
        buildJobCardPrintHtml(id, found, images),
        orderPreview,
      );
    },
  });

  return (
    <>
      {output.modal}
      <Card className="mb-4 max-w-xl">
        <CardHeader title="Reprint one job" />
        <CardBody>
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (jobNo) reprintJob.mutate(jobNo);
            }}
          >
            <Field label="Job number" className="flex-1">
              <Input
                value={jobInput}
                placeholder="Job number"
                autoFocus
                onFocus={(event) => event.target.select()}
                onChange={(event) => {
                  setJobInput(event.target.value);
                  reprintJob.reset();
                }}
              />
            </Field>
            <Button type="submit" disabled={!jobNo} loading={reprintJob.isPending}>
              <Printer className="size-3.5" />
              Reprint
            </Button>
          </form>
          <Checkbox
            className="mt-3"
            label="Preview"
            checked={jobPreview}
            onChange={(event) => setJobPreview(event.target.checked)}
          />

          {reprintJob.isError && (
            <div className="mt-3">
              <ErrorState error={reprintJob.error} />
            </div>
          )}
          {reprintJob.isSuccess && reprintJob.data.card === null && (
            <p className="mt-3 text-sm text-slate-600">
              No job card found for job {reprintJob.data.job}. Soset has no stamp with that job
              number.
            </p>
          )}
        </CardBody>
      </Card>

      <Card className="max-w-xl">
        <CardHeader title="Reprint one order" />
        <CardBody>
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (orderId !== null) reprintOrder.mutate(orderId);
            }}
          >
            <Field label="Order number" className="flex-1">
              <Input
                value={orderInput}
                inputMode="numeric"
                placeholder="e.g. 255425"
                onFocus={(event) => event.target.select()}
                onChange={(event) => {
                  setOrderInput(event.target.value);
                  reprintOrder.reset();
                }}
              />
            </Field>
            <Button type="submit" disabled={orderId === null} loading={reprintOrder.isPending}>
              <Printer className="size-3.5" />
              Reprint
            </Button>
          </form>
          <Checkbox
            className="mt-3"
            label="Preview"
            checked={orderPreview}
            onChange={(event) => setOrderPreview(event.target.checked)}
          />

          {reprintOrder.isError && (
            <div className="mt-3">
              <ErrorState error={reprintOrder.error} />
            </div>
          )}
          {reprintOrder.isSuccess && reprintOrder.data.found.length === 0 && (
            <p className="mt-3 text-sm text-slate-600">
              Order {reprintOrder.data.id} has no job cards to print (it may not exist, or none of
              its lines has a stamp job).
            </p>
          )}
        </CardBody>
      </Card>
    </>
  );
}
