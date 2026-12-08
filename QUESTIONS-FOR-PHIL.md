# Questions for Phil

Open questions that need a decision from Phil before we build or drop something. Each one says
what the old app did, what the new app does today, and why it matters. Status as at 26 Nov 2026.

## 1. "Set Test Email On" and "Set Debug On" (File > Control menu)

### What the old app did

Both are on the old File > Control menu (`menu.Frm`). Each only switches on; the only way to switch
one off is to restart the app.

| Switch | What it does |
| --- | --- |
| **Set Test Email On** (`gTstEmail`) | Sends every outgoing email to one address that is typed into the code (`phiscox@ashcom.com.au`) instead of the customer. The Statements screen also shows a "test" label while it is on. It is used by five email screens: Email Invoices, the invoice run (`PrtInvoice`), Reprint, Pro Forma and Statements. The code comment says it is there "to allow testing of statement emailing without changing the program". |
| **Set Debug On** (`gDebug`) | Shows a message box at checkpoints while invoicing and emailing, such as "before arch header", "before Email: account", "before Send" and "after Send". It is a step-through trace, not a log. It can also be switched on with `Debug=Y` in the INI file. |

### What the new app does today

Neither exists. The Reprint invoice tab can change the recipient for one invoice. The Send despatch
emails tab always sends to the address stored on the invoice, so a test run against real data would
email real customers. The API writes ordinary logs, and there is no on-screen trace. This is also
noted under M17 in `CUSTOMER-FEEDBACK.md`.

### Why it will not carry over as it was

1. **One address for everyone.** The test address is fixed in the code, so every tester's emails go
   to the same inbox and nobody can tell whose test is whose. Two people testing at once cannot be
   told apart.
2. **A shared switch would affect every user.** In the old app the switch lived in each person's own
   running copy, so it only affected that person. The new app is a web app with one API. If the
   switch were a setting on the API or in the database, one person turning it on would redirect
   everyone's emails, and one person turning it off could send another person's test to real
   customers. It has to be held per user (their own address, kept in their own browser and sent
   with each request), which means it is off by default for anyone on a new browser or PC.
3. **A test send used to mark invoices as sent.** On the Email Invoices screen the old app stamped
   `EmailSent` after each send, test or not, so invoices tested this way dropped out of the real
   send and the customers never received them. The new API does the same
   (`SendDespatchNotificationAsync` and `SendAllAwaitingAsync`). A test send in the new app must
   not stamp invoices, otherwise it has the same problem.

### Questions

1. **Is Test Email still needed?** Does anyone still use it, and how often? If the new app is only
   tested on a copy of the database with fake customer emails, it may not be.
2. **If yes, one shared test address or one per person?** I suggest one per person, typed on the
   screen, so testers do not mix up their mail.
3. **Should a test send mark the invoice as sent?** I suggest not (see point 3 above). Was the old
   behaviour deliberate?
4. **Which email screens need it?** The new app only emails the despatch notification, a posted
   invoice and a proof. Statement emailing and pro forma emailing are not built yet (the API has no
   endpoint for either). Do you still want those, and with a test switch?
5. **Is Debug still needed?** The new API's normal logs may be enough. If not, what should it show?
6. **Who should be able to switch these on?** Anyone, or admins only? Turning on a test redirect by
   mistake would hold back real customer emails.

### If it is still needed, what I would build

An optional test recipient on the despatch email requests: when it is present, the email goes there
with a "TEST" prefix on the subject and the invoice is not stamped as sent. The Send despatch emails
page gets a Test email box and a banner, held per browser. Nothing is stored on the server, so
users cannot affect each other.

## 2. Printing without a dialog: who chooses the printer?

### What the old app did

- **Despatch labels:** each Windows user on each PC had their own two printer names in the registry
  (`ReturnLabelPrinter` and `DeliveryLabelPrinter`), set from the Scan Tracking Settings menu. Each
  parcel's two labels printed to those printers as soon as it was accepted, with no dialog. If a
  named printer was not installed, the label went to the Windows default printer with no warning.
- **Other documents (invoices, dockets, job cards, reports):** not checked yet. The old
  `SelectPrinter.frm` and `PrinterSet.bas` are the places to look.

### What the new app does today

Everything uses the browser's print dialog (`window.print()`), so the person picks the printer each
time. That is the only reason different people can print to different printers. Printing is not
built to skip the dialog yet (M25, M35 to M37 in `CUSTOMER-FEEDBACK.md`; design in
`DESIGN-NOTES.md`).

### Why it will not work if it is one setting for everyone

The customer wants batch printing without a dialog for each document. Once the dialog is gone,
something else has to decide the printer, and it cannot be one site-wide setting:

1. **A shared setting sends everyone to the same printer.** If one person changes it, everyone
   else's batch goes to the new printer. Two people in different rooms cannot each print to their
   own.
2. **The printer must be one the user's own session can reach.** The API runs as one service, so it
   prints as that service. It does not see each person's own or redirected printers. If staff use
   the app over remote desktop with their local printers redirected, those printers exist only
   inside that person's session, and the print has to start there.
3. **The choice has to follow the person.** A setting held in one browser is lost on another PC.
   Printer choices need to be stored against the login, per document type (for example return
   label, delivery label, invoice, docket, job card, report).

### Questions

1. **Does each user choose their own printers, or does each workstation or room have a fixed
   set?** (The old labels were per user per PC.)
2. **How do staff use the app: in a browser on their own PC, or in a remote desktop session on the
   server with their local printers redirected?** This decides whether the print can start from the
   server at all.
3. **Which documents need to print with no dialog?** Despatch labels, the invoice and docket run,
   job cards, reports? Single prints can keep the dialog.
4. **Which printers does each person need, per document type?** For example label printers for
   despatch, a laser printer for invoices and dockets.
5. **What should happen when a person's printer is not available?** I suggest an error that names
   the printer, and an offer to use the print dialog instead. The old app silently used the default
   printer, which is how labels end up on the wrong printer.
6. **Should a batch carry on past a failed document, or stop?** For example if one invoice in a run
   of 60 fails to print.

### If it is still needed, what I would build

A printer table kept per user and document type on the server, with a settings screen that lets each
person pick and test their own printers, and no way to change anyone else's. Printing would use the
person's own mapping, and fall back to the print dialog (naming the printer) when it cannot. The
design note would be updated so it no longer assumes one pair of printers for the whole site. How
the print reaches the printer depends on the answer to question 2.

## 3. Run 4: is it still used, and should the invoice run accept it?

### What the old app did

The old Print Invoices form (`PrtInvoice.frm`) refused any run number other than 1, 2, 3, 5, 6 or 7
("Run number must be 1, 2 , 3, 5, 6 or 7"). Runs 1, 2, 5 and 6 print delivery dockets and runs 3 and 7
print invoices. Nothing in the legacy code or documents mentions run 4, or says why it is left out.

### What the data shows (the local `Orders` database, 24 Nov 2026)

Anything dated 2026 on run 4 is test data and is ignored here: 3 archived invoices and the 14 live
orders currently on run 4.

- **Archived invoices on run 4 before 2026:** 47, almost all from 2003 to 2010 (47 across 2003 to
  2010, plus one on 3 Aug 2023, which is the odd record noted in the tracker's database findings).
  So run 4 was a real run once, and has not been used for real invoicing since about 2010.
- **Other runs above 7:** the archive has runs up to 99 (8, 11, 13, 33, 99 and others, tens of thousands
  of invoices), the latest used in January 2021. The old form's six-run rule evidently came in
  after that.

### What the new app does about it

The Run list on the invoice run screen offers the six standard runs, plus any other run that has live
orders, labelled "invoices (not a standard run)". Any run that is not 1, 2, 5 or 6 is treated as an
invoice run, the same as the API does. This only matters while run 4 test orders exist; if run 4 is
retired, the list can go back to the six standard runs.

### Questions

1. **Is run 4 retired?** The data suggests it was used up to about 2010 and not since. If so, the
   invoice run only needs the six standard runs.
2. **If it is still used, what is it for?** The meeting summary says run 1 means ready to invoice and
   other runs hold orders. Is run 4 a hold run?
3. **Should it print invoices or delivery dockets?** I have assumed invoices, because only runs 1, 2,
   5 and 6 are dockets.
4. **Should any other runs be accepted or blocked?** Runs above 7 were used until January 2021, and
   none has live orders today.

## 4. The Toll consignment file: is it still used, and which format?

### What the old app did

When an invoice run for run 2 or run 6 was posted, `PrtInvoice.frm` also wrote a file for the carrier,
Toll, listing every invoice on the run. Each row has the receiver's name, address, phone and email, the
order number as the reference, the bin number as a special instruction, and the parcel's weight and
satchel size (under 500g, 1kg, 3kg or 5kg, worked out from each product's weight times its quantity).
Staff would have loaded it into Toll's booking system to create the consignments and labels in bulk.
It wrote two versions: a `.csv` with 27 columns, and an `.xls` with about 100 columns (Toll's other import
template, with fixed values such as the sender's name and address, a Toll account code and "Carton Kit"
as the description). Only runs 2 and 6 wrote it, two of the four delivery docket runs.

### What the new app does today

The invoice run downloads the `.csv` automatically after run 2 or run 6 posts, and has a "Carrier file"
card to download it again by run and date. The API docs call the `.csv` the production format. The `.xls`
is not built.

### Why I am asking

The despatch screen scans Australia Post barcodes (consignment numbers starting 01993) and the tracker
talks about Express Post numbers, so despatch may no longer use Toll at all. If nobody uses the file,
the automatic download is just noise, and the `.xls` need not be built.

There is also a known gap: if run 2 or run 6 is posted twice on the same day, the second file repeats the
first batch's invoices. That would only be fixed if the file is still wanted.

### Questions

1. **Is Toll still used for runs 2 and 6?** If not, the automatic download and the Carrier file card can
   be removed.
2. **If it is, which format does Toll accept now: the `.csv`, the `.xls`, or both?** Only the `.csv` is
   built.
3. **Should it download by itself after posting, or only when someone asks for it?**
4. **Do any other runs need a carrier file, or a different carrier (Australia Post)?**
5. **Can a run be posted twice in a day?** If so, the second file should only list the invoices from that
   second post.

## 5. Freight: should it work the same as the old invoice run?

### What the old app did

The freight charge was not stored on the order as a line. The old Print Invoices form
(`PrtInvoice.frm`) added it when the run was staged:

- **Which orders:** every order with "Freight applies" ticked.
- **The line:** a line called "Freight" for the freight product set on the Control record (product D at
  the moment), quantity 1, priced at the order's Freight amount (12.90 for the orders checked), no
  discount, printed after the product lines.
- **GST:** 10% of the freight price, unless the customer is GST exempt (so 12.90 carries 1.29).
- **After posting:** the archived invoice has that Freight line. The archived header's own Freight field is
  always 0.
- **Real data:** all 5,497 invoices since 2025 with freight applying have a Freight line. Of the freight
  lines since 2025, 20 carry no GST and the rest carry GST (2,671 of them 1.29 on 12.90).

### What the new app did, and what changed

The new invoice run only copied the order's own lines, so an order with "Freight applies" ticked would have
been invoiced with no freight charge (two such live orders, 255343 and 255408, were affected in the test
data). The invoice run now adds the same Freight line as the old form, charges GST the same way, and
archives 0 in the header's Freight field. This is committed on the API branch `feat/cf-invoice-run-improvements`
and not yet merged.

### Differences I chose on purpose

1. **No second freight line.** If an order already has a line for the freight product (someone keyed it by
   hand), I do not add another. The old form would have charged both.
2. **A missing freight amount** still gives a Freight line at 0.00, as before. It may be better to leave the
   line off.
3. **Soset down:** if the freight product's name cannot be read, the line says "Freight" and the run carries on.

### Questions

1. **Is this still how freight should work?** Every order with "Freight applies" gets a Freight line when it
   is invoiced, priced at the order's Freight amount.
2. **Is freight meant to carry GST?** The old code and nearly all the data say yes, unless the customer is
   GST exempt. An earlier note in our reconciliation docs said freight is GST-free; that was wrong for this data.
3. **What are the 20 freight lines since 2025 with no GST?** Were those GST-exempt customers, or a different
   rule?
4. **Who sets "Freight applies" and the amount?** The order screen only suggests freight (a banner when the
   total is under or over the customer's delivery threshold). Is that still the process, or should it be
   applied automatically?
5. **Should a $0.00 freight line print?** Or leave it off when the freight amount is zero or blank?
6. **Should a manual freight line (product D) on an order be allowed alongside "Freight applies"?** I stop
   the double charge, but the old form did not.

## 6. The stage-and-review step on the invoice run: is it still wanted?

### What the old app did

The old Print Invoices form (`PrtInvoice.frm`) had no separate staging step you could see. One press of
Print Invoices/Dockets did everything: it checked the run, asked "OK to print?", copied the run's orders
into the working tables (`InvHeader` and `InvLine`), printed the delivery dockets or invoices from them, asked
"have they printed correctly?", and then posted. The working tables were hidden on the form, so nobody
reviewed a staged list, and a No at the question simply left the run unposted (the next run cleared it).
The old app also had "Reprint Last Batch", which re-printed the last run from those working tables. That was
dropped at the customer's request in July 2026.

### What the new app does

The invoice run has two ways of working:

- **Run invoices:** the old one-click flow (confirm, stage, print, "printed correctly?", post).
- **Stage run only**, then a **review list** of the staged invoices (numbers, customers, dates, totals), then
  a separate **Post** step. The old app had nothing like this.

### Why I am asking

- The review path is an addition, not something the old form did, and it is a second way of doing the same job
  to keep working and testing.
- Staging allocates the invoice numbers up front. A run that is staged and then abandoned, or staged again,
  leaves a gap in the invoice sequence (the old form only advanced its counters when it posted). The tracker
  records this as a deferred decision.
- If nobody uses the review path, the screen could go back to the old single flow.

### Questions

1. **Is the stage-then-review-then-post path wanted at all?** Or should the screen only offer Run invoices, as
   the old form did?
2. **If it is wanted, what do staff check on the review list** before they post (totals, customers, the
   number of invoices)? Is there anything else it should show?
3. **When the answer to "have they printed correctly?" is No, should the staged invoices stay available to
   post later, or be thrown away as in the old form?** Keeping them is what holds on to the invoice numbers.
4. **Is "Reprint Last Batch" still wanted?** It was dropped in July 2026, but the old form kept the last run in
   its working tables so it could be re-printed. The new app empties them when a run posts.
5. **Are gaps in the invoice number sequence acceptable** when a staged run is abandoned, or must the numbers
   be reused?

## 7. Rush code on the job card: is it still used?

### What the old app did

Every stamp job in Soset has a one-digit `RUSHCODE`. The job card report prints the word "Rush" when it
equals 1 and nothing otherwise. Until January 2013 the order forms (`addLine.frm`, `UpdLine.Frm`) copied the
order's **run number** into the rush code when they created the stamp job, so a job on run 1 printed "Rush"
on its card. On 8 January 2013 both forms were changed to always write 0, with the note "Rushcode set to 0 -
No Rush as per Craig". The web order import has always written 0.

### What the new app does today

Nothing sets the rush code, so every new stamp job is written with 0 and no new card prints "Rush". The card
and the job card list still show a Rush flag, and they show it for any code above 0. The old report only did
so for exactly 1.

### What the data shows (`STAMP.dbf` on the local machine, 24 Nov 2026)

Of 41,266 stamp jobs, 40,970 have rush code 0. The other 296 are rush code 1 (57), 2 (23), 3 (44) and 8 (4),
which matches the old run numbers. They are dated 1999 to 2013, with one each in 2012, 2013 and 2025. So a
reprint of an old job on run 2, 3 or 8 would print "RUSH" in the new app, where the old card printed nothing.

### Why I am asking

If rush is no longer a thing, the flag should come off the card and the list rather than sit there unused. If
it is still wanted, it needs a real way to be set, because the run number no longer means "rush" (run 1 now
means ready to invoice).

### Questions

1. **Is rush still used at all?** Is there a rush job process today, and does anyone look for the word on
   the card?
2. **If yes, how should a job be marked as rush?** For example a tick box on the order line that sets the
   rush code on the stamp job, or a rush order type. The run number should not be used.
3. **What should the card show?** The old card printed "Rush" in bold, small, between Colour and Quantity.
   Should it be larger or in a box so it stands out?
4. **For old jobs, should the card flag only rush code 1, as the old report did,** or any code above 0 as
   the new app does now? I suggest exactly 1 unless there is a reason to flag the others.
5. **Should a rush job also be listed first on the Print job cards tab?**

## 8. Reprint invoice email: should the subject be remembered?

**Status: not done.** Waiting for confirmation before anything is built.

### What the old app did

On the Reprint Invoice screen (`Reprint.Frm`) the Subject box was filled from `Control.EmailSubject` when the
form opened ("Email from" if it was empty), and whatever was in the box was written back to
`Control.EmailSubject` when the form was closed. That is one row for the whole system, so the subject was the
same for everyone: the last person to close the form set it for the next person. It was not per user, per
company or per invoice, and it was only saved when the form closed, not when an email was sent. The column
holds 50 characters.

### What the new app does today

The Subject box starts as "Invoice N" (or "Delivery docket N" when Print Delivery Docket is ticked) each time
the invoice is looked up, and the person types over it if they want something else. Nothing is remembered.
`Control.EmailSubject` still exists but is not read.

### Why I am asking

Copying the old behaviour would have several people sharing one subject, the same problem as the test email
switch (item 1): someone typing a subject for one customer would change it for everyone. The old app had one
person at one workstation, so it hardly mattered there. I think the old behaviour mostly caused wrong
subjects, so I have not built it.

### Questions

1. **Does anyone rely on the remembered subject?** Or is "Invoice N" each time what staff want?
2. **If it is wanted, who should it be shared with?** Everyone, as before (the last subject typed becomes the
   default for all), or just the person who typed it (kept in their own browser)? I suggest per person.
3. **Should it apply to the delivery docket email as well,** or only to invoices?

## 9. Proofs: which jobs no longer need a proof?

### What the old app did

Nothing. The proof tool only checked that the job number exists in Soset and that its customer and product are
valid. It never looked at the job's status or whether it had already gone out, and it had no list of jobs to
proof: you typed a job number.

### What the new app does today

The new Proofs page has a "Recent jobs" list of the 25 newest rows in Soset's stamp table (newest first), to
click instead of typing. A job is left off the list once it has reached the invoice archive (`ArchLine`),
because the proof was approved and the job invoiced. Any job can still be opened by typing its number, so
reprints are not affected. The list is only a shortcut, but it would be more useful if it also left out jobs
that are finished but not yet invoiced.

### What the data shows (`STAMP.dbf` on the local machine, 2026 jobs, 26 Nov 2026)

Nothing in the Orders database says a proof was sent or is still needed: order lines have no proof or status
column, and the Proof and JobCard tables are scratch tables. The only sign there is that a job has reached
`ArchLine` (invoiced), which the list already uses. In the Soset stamp table:

| Status | DATE_OUT blank | DATE_OUT filled |
|---|---|---|
| 01 | 0 | 1 |
| 02 | 866 | 7 |
| 03 | 4 | 0 |
| 12 | 3,037 | 3,771 |
| 17 | 20 | 0 |
| 29 | 26 | 11 |

`CUT` is true on about 190 jobs, all at status 12. `EXPORTED` is false and `ARCHIVED` is blank or false on every
2026 job, so those say nothing.

### Why I am asking

I can limit the list to jobs that probably still need a proof, but I do not know what the status numbers and
`DATE_OUT` mean, and about half the status 12 jobs have no `DATE_OUT`. Guessing wrong would hide jobs that do
need a proof.

### Questions

1. **What do the statuses mean?** In particular 01, 02, 03, 12, 17 and 29. Which ones mean the proof is still
   to be done, and which mean it is too late?
2. **Is a filled DATE_OUT a reliable sign the job has gone out,** so a proof is no longer needed? Why would
   half the status 12 jobs have no DATE_OUT?
3. **Does CUT mean the stamp has been made?** And should a cut job drop off the list?
4. **Is reaching the invoice archive the right sign that a proof is finished with?** Is there anything else
   that says a job has been proofed or approved before it is invoiced? The only record today is the PDF
   saved in the proof folder when a proof is emailed.
5. **Should the list hide those jobs, or show them greyed out?** Typing the job number always works either way.
