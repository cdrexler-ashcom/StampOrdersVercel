"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Notice, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { invoices } from "@/lib/endpoints";

/**
 * Shows an invoice as the PDF that is attached to its email (GET /api/invoices/history/{no}/pdf),
 * in the browser's own PDF viewer. The PDF is fetched through the signed-in client and shown from an
 * object URL, because a plain address would not carry the sign-in. If the API cannot make the PDF
 * (for example no browser is installed on the server to render it) the reason is shown instead,
 * which is also what would stop that invoice's email from being sent.
 */
export function InvoicePdfViewer({ invoiceNo, height = "68vh" }: { invoiceNo: string; height?: string }) {
  const query = useQuery({
    queryKey: ["invoice-pdf", invoiceNo],
    queryFn: ({ signal }) => api.getBlob(invoices.pdfUrl(invoiceNo), signal),
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
  });

  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!query.data) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(query.data);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [query.data]);

  if (query.isLoading) return <Spinner label={`Preparing invoice ${invoiceNo}…`} />;

  if (query.isError) {
    return (
      <Notice tone="red" title={`Invoice ${invoiceNo} has no PDF`}>
        {(query.error as Error).message || "The invoice PDF could not be created."} This invoice would
        not be emailed until that is fixed.
      </Notice>
    );
  }

  return url ? (
    <iframe
      title={`Invoice ${invoiceNo}`}
      src={url}
      className="w-full rounded border border-slate-200 bg-white"
      style={{ height }}
    />
  ) : null;
}
