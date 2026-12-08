"use client";

import { Printer } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button, Modal } from "@/components/ui";
import { printReportHtml } from "@/lib/print";

/**
 * Preview before printing, as the legacy "Preview:" tick box on the print forms did: the finished
 * document is shown in a window, and printing is a button there. `show` is what a caller does with
 * a built document: with `preview` on it opens this window, otherwise it prints straight away.
 */
export function useDocumentPreview(): {
  show: (title: string, html: string, preview: boolean) => Promise<void>;
  modal: ReactNode;
} {
  const [current, setCurrent] = useState<{ title: string; html: string } | null>(null);

  const show = async (title: string, html: string, preview: boolean) => {
    if (preview) setCurrent({ title, html });
    else await printReportHtml(html);
  };

  const modal = (
    <Modal
      open={current !== null}
      onClose={() => setCurrent(null)}
      title={current?.title ?? ""}
      description="Preview"
      width="xl"
      footer={
        <>
          <Button onClick={() => setCurrent(null)}>Close</Button>
          <Button variant="primary" onClick={() => current && void printReportHtml(current.html)}>
            <Printer className="size-3.5" />
            Print
          </Button>
        </>
      }
    >
      {current && (
        <iframe
          title={current.title}
          srcDoc={current.html}
          className="h-[70vh] w-full rounded border border-slate-200 bg-white"
        />
      )}
    </Modal>
  );

  return { show, modal };
}
