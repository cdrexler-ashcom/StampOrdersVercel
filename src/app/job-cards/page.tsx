"use client";

import { useState } from "react";

import { JobCardPrintPanel } from "@/components/JobCardPrintPanel";
import { JobCardReprintPanel } from "@/components/JobCardReprintPanel";
import { Tabs, tabPanelId, type TabItem } from "@/components/Tabs";
import { PageHeader } from "@/components/ui";

type TabId = "print" | "reprint";

const TABS: TabItem<TabId>[] = [
  { id: "print", label: "Print job cards" },
  { id: "reprint", label: "Reprint job card" },
];

/**
 * Job cards. Two of the legacy main-menu screens live here as separate tabs, as on Email invoices,
 * so only one is in use at a time:
 *
 *  * Print job cards    PrtJobCard.frm: print every card that is ready (stamps with status
 *                       Corrected that have not been exported), in one go.
 *  * Reprint job card   ReprintJobCard.frm: reprint any job by its job number, or an order's cards.
 */
export default function JobCardsPage() {
  const [tab, setTab] = useState<TabId>("print");

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Job cards"
          description="Print the job cards that are ready, or reprint any job."
        />
        <Tabs tabs={TABS} active={tab} onChange={setTab} label="Job cards" />
      </div>

      <div role="tabpanel" id={tabPanelId(tab)} aria-labelledby={`tab-${tab}`}>
        {tab === "print" ? <JobCardPrintPanel /> : <JobCardReprintPanel />}
      </div>
    </>
  );
}
