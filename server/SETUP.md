# Activate automatic shared sync

This uses the Google account and spreadsheet you already have. No Cloudflare,
additional hosting account, service-account key, or per-user Google login is needed.
Normal use is subject to Google's Apps Script quotas. The app keeps working and
retains local saves when the service is temporarily unavailable.

## One-time owner setup

1. Open **Cupping Lab Data → Extensions → Apps Script**.
2. Run `node scripts/build-apps-script.mjs` in this repository. Replace the
   existing script with the entire generated `output/apps-script/Code.gs` and save.
   This combines the normal sync code with the shared cupping/Panel Report code.
3. Choose **Deploy → New deployment → Web app**.
   Set **Execute as: Me**, and **Who has access: Anyone**.
   Deploy and authorize the script to use the spreadsheet under your account.
4. Copy the deployed **Web app URL** ending in `/exec`. Give that URL to Codex
   so it can configure and publish the app. No key or client secret is required.

Some Workspace administrators restrict anonymous Apps Script deployment. If
“Anyone” is unavailable, this setup needs your administrator's approval.

## App configuration

The owner-provided public `/exec` URL is configured in `src/lib/sharedSync.js`.
The GitHub Actions variable **VITE_SYNC_API_URL** can optionally override it.
For local testing, use `.env` with `VITE_SYNC_API_URL=<web app URL>`.

Changing script source requires updating the existing deployment to a new
version; keep the same `/exec` URL.

## Automatic upload only

There are no sync indicators, Google login buttons, or manual sync controls in the app.
Each device retains its own local history. The service never downloads sessions from
other devices. Offline edits upload when the app is open online again.

Uploads contain only changed samples, batch up to 20 sessions, and occur at most
once every 30 seconds per app instance. Unchanged devices make no background
requests. Each upload requires a server receipt before it is acknowledged locally.
Failures retry with increasing delays up to five minutes. Local saves remain immediate.

## Data and public access

The endpoint is deliberately public, as requested. Anyone who uses or calls it
can submit cupping data. It can only read/write the
fixed cupping spreadsheet and tab in the script. This is not an authenticated
private workspace. Session IDs and Sample IDs identify updates; they are not
passwords. Do not use this endpoint for confidential information.

The script adds and hides **Session ID**, **Sample ID**, and **App Data** if needed.
App Data preserves the original sample data. The sheet's existing column
names, formatting, and unrelated cell values/formulas are retained. Submitted
text is treated as text rather than executable formulas.

One script lock serializes writers from all devices. Each upload reads the sheet
once and batches neighboring changed rows, using Apps Script's built-in Sheets
service. Replayed requests and interrupted responses update existing identifiers
rather than append duplicates. Simultaneous edits to the same session use the last
server write; separate sessions have separate IDs.

## Verification

Run `npm run build`, `node scripts/check-sheets-sync.mjs`,
`node scripts/check-shared-sync.mjs`, and `node scripts/check-session-growth-sync.mjs`.
These verify offline caching, data mapping, idempotent uploads, receipts, upload-only behavior, preservation of unrelated formulas, and that a coffee added to a session after its first sync lands next to that session's other rows rather than past some unrelated older session. They simulate Google's
runtime; successful deployment and a real upload must also be verified after
the owner supplies the deployed `/exec` URL.

## Shared cuppings and Panel Reports

After replacing the script, choose **Deploy → Manage deployments → Edit → New
version → Deploy**. Retain the existing web app URL. This update is required before
the new app screens can create invitations or retrieve Panel evaluations. Deploy
the script before publishing the updated app. No new account or paid service is used.

The primary data tab gains a visible **Cupper** column automatically on the next
normal upload from the updated app. Deploying the script or changing Settings alone
does not trigger an upload. Set your name, then create and save a new primary cupping
session to trigger this; the column is appended at the right of the existing columns.
You may also add the exact header **Cupper** manually; the sync will reuse it.
Settings stores the default name in browser local storage. Each
evaluation retains its saved name; changing Settings does not rename history.

The script creates four additional tabs as needed: **Shared Invitations**, **Shared
Coffees**, **Shared Contributions**, and **Osito Panel Reports**. They store invitation
metadata, frozen coffee/host snapshots, separate guest evaluations, and fixed Panel
editions. Guest contributions never overwrite primary sample rows. A selected-coffee
invitation exposes only that selection and has its own code, distinct from recall codes.

Each of the four tabs has readable summary columns alongside **ID** and the hidden
**Data** column (the full JSON snapshot; nothing is read back from the summary columns,
so they're safe to resize or reorder). **Shared Invitations** shows Session Name,
Cupping Date, Mode, Blind?, Status, Results Shared?, and Created. **Shared Coffees**
shows Invitation Code, Lot Name, Osito ID, Country, Host Cupper, and Position. **Shared
Contributions** shows Invitation Code, Coffee, Osito ID, Mode, Revision, and Updated
(Coffee and its Osito ID are looked up from Shared Coffees by invitation code + sample
ID); its **Cupper** column holds the guest's name as before. **Osito Panel Reports**
keeps its existing Cuppers/Date of Report/Report Title/Lots-Coffees/Osito IDs/Coffee
Count columns. New rows populate these directly; existing rows are backfilled the next
time their tab is read or written, or immediately via **organizePanelReports** in the
Apps Script function dropdown (despite the name, it now organizes all four tabs).

Invitees may switch between Quick and Full forms. The quick final score and full
attribute scores are retained independently; the active form determines the submitted
score. Drafts are saved on the guest's device. A confirmed server receipt is required
before showing a successful submission. Each guest can update only the row associated
with their private browser credential. Concurrent stale edits are rejected. Closing
submissions rejects both new entries and updates on the server. Reports remain readable.

The browser that created an invitation retains a separate host credential under
Settings → Your shared cuppings. Keep that browser's site data to retain host control.
Guests also need their original browser/site data to edit previous entries. No login
is needed. A code/link grants participation, not host control or other guests' editing.

Panel Reports exist only in Osito Mode: the home screen shows a **Panel Reports** button, and the Panel composer is opened with **+ New report** on that screen. Settings has no Panel Reports entry. Opening it shows a modal

Large Panel Reports: a spreadsheet cell holds about 50,000 characters, so a saved report over 45,000 is split across the hidden Data cell and four hidden overflow cells (**Data 2 – Data 5**) on the same row. The app also saves reports in a trimmed form (only what the report and PDF use). Reports up to about 220,000 characters fit; beyond that the app asks you to split the report. Older single-cell rows are unchanged.
password prompt. An immediate local SHA-256 comparison opens the composer without a
Google round trip; every evaluation lookup and edition save/load still checks the
password independently in Apps Script. The local check is a convenience gate, not
the authorization for spreadsheet access. The initial password is `C0ff33`. If changing
the server's `OSITO_PANEL_PASSWORD` Script Property, also configure the matching
`VITE_PANEL_PASSWORD_SHA256` build variable and rebuild the frontend. The password
is held in component memory only, never in browser persistence or a GET URL.

**Group specific coffees** accepts one coffee group per line, with that coffee's
Sample IDs separated by commas. Two cuppers tasting five coffees means five lines,
each with the two evaluations for the same coffee. Input order sets report order;
missing or repeated IDs must be corrected before groups are built. Existing
summaries are retained when the same evaluation group is rebuilt.
Rebuilding with already-loaded Sample IDs uses the local evaluations. To retrieve
updated source records, use **Advanced options → Refresh evaluations**. Those
optional menus move individual evaluations to another coffee or leave them out;
the combined evaluation count appears beside each coffee heading. The menus are
collapsed by default and read **Exclude this evaluation**, **Keep as a separate
coffee**, or **Combine under [coffee name]**.

**Group complete sessions** accepts session/invitation codes, separated by commas
or new lines. Matching lot IDs are suggested as groups for review. Table positions
and names alone never cause grouping; evaluations without a lot ID remain separate.
The author must confirm roast/preparation suitability, inclusion, and grouping.
Identifiers can be primary **Sample IDs**, individual shared contribution IDs, primary
session codes, or invitation codes. A primary session-code lookup includes guest
contributions from its invitations. Choose which evaluations represent the same coffee;
the author reviews all group suggestions. Cross-session matching and roast/preparation suitability
are the report author's decision. Empty scores are excluded from averages, descriptor
aliases count once per cupper, and an Attribute Map is shown only when all included
evaluations contain scored full forms. Notes are edited as a panel summary.

Use **Save Panel Report** to save a fixed snapshot and obtain its **Report ID**.
The **Recall Panel Report** button beside the composer heading opens a pop-up where
you paste that ID to reopen the saved report (use this to share a report with a
colleague). Back to app exits the composer.

In Osito Mode, the home screen has a **Panel Reports** button: a searchable list of
saved reports (name, date, coffee count; search matches name, coffee, Osito ID, cupper)
with **Rename** and **Remove**. Remove only sets `hiddenInApp` in the report's JSON and
shows **Yes** in the **Hidden in App** column; the row and data stay in the sheet, and a
hidden report still opens by its Report ID. To bring one back, clear that cell's JSON flag
(or ask Claude). The list uses the `listPanels`, `renamePanel` and `hidePanel` actions, so
redeploy the Apps Script after updating.

The list and opened reports are cached on the device in IndexedDB (not localStorage), so they
open instantly and refresh in the background; the cache is cleared when Osito Mode is turned
off. A small corner pill shows when the app is waiting on Google (it appears only after about
0.6 s) and turns amber if a background spreadsheet save fails.
The **Osito Panel Reports** tab shows **ID**, **Cuppers**, **Date of Report**,
**Report Title**, **Lots / Coffees**, **Osito IDs**, **Coffee Count**, and **Hidden in App**. Full JSON
snapshots remain in the hidden **Data** column. The date is the edition's saved time,
displayed in the spreadsheet's timezone. Rows use a compact height and clipped text,
with a frozen header and wider summary columns. Existing reports are backfilled
without changing their saved JSON or unrelated cells; a missing legacy date stays blank.

After installing this script update, select **organizePanelReports** in the Apps
Script function dropdown and click **Run** to organize existing reports immediately.
Then update the existing web app deployment to a new version, keeping its URL.
Saving or reopening a Panel edition also triggers the migration automatically
if it has not yet run. New saves populate the summary columns directly.

Shared reports and Panel Reports use the same landscape vector PDF renderer, score
block, fonts, logo/footer, and chart layout as primary reports. Their identification
blocks contain only Osito ID, Lot/Coffee Name, and Processing. Country, sample type,
roast ID, water activity, moisture, and Lab Sample ID are omitted from previews and all aggregate
PDF exports, including saved editions. Cupper attribution stays in its existing
location. Primary reports and source data retain their metadata. The flavor wheel retains external descriptor
labels, connecting lines, and the color-group key. Full-form Panels include the
Attribute Map; other aggregate reports show individual scores in that area. Blank
Panel observations read **None.** Fonts/logo are preloaded; a combined export embeds
fonts once and paints all coffees directly into one document.
Group descriptors are a union; tag counts show agreement rather than wheel segment size.
Shared coffee navigation uses numbered buttons. Select **Blind cupping** when
creating an invitation to withhold coffee identities from guests. Until the host
chooses **Reveal coffee identities**, guest responses contain only coffee numbers
and opaque sample IDs; names, Osito IDs, origins, processing, and other metadata
are withheld on the server. The host retains access to the originals. Revealing
results and revealing identities are independent controls. A blind invitation
requires this Apps Script version; the frontend rejects older deployments that
cannot confirm blind mode. Existing non-blind invitations continue unchanged.

For local primary sessions, lot editing provides **Start Session**, **Start Blind
Session**, and **View Report**. Blind mode masks identities in the scoring header;
lot editing and report viewing remain deliberate ways to see the original data.
This is a local scoring display mode, not an access restriction on the owner's data.
Visible reports refresh every 30 seconds while online, or via Refresh. PDF exports
capture the currently loaded results; a saved Panel edition remains fixed.

**Export PDF** opens a dialog with **Open / Print PDF**, **Download PDF**, and
**Download PDF set**. The first two use the combined report. The PDF set is a ZIP
with a separate complete PDF per included coffee, named after the coffee heading
(with safe filenames and numeric suffixes for duplicate names). Export options
capture a snapshot when the dialog opens so all three actions use the same content.

Verification: `node --test tests/*.test.js`, `node scripts/check-shared-sync.mjs`,
`node scripts/check-sheets-sync.mjs`, and `node scripts/check-collaboration-ui.mjs`
(the last requires Playwright/Chrome and the local Vite server). Browser checks mock
the Google service. A live Apps Script deployment must still be verified using a real
invitation, separate guest browser, submission, close/reopen, and Panel lookup.


## Shared cupping autosave and offline use

Deploy the generated Apps Script as a **new version of the existing deployment**
when updating the frontend for autosave. The `saveContributions` action batches
changed coffees, checks revisions and host closure, and returns compact save
acknowledgments. Retries reuse request IDs, including after receipt expiry.

Each participant chooses Quick/Full once for the invitation. Name, form choice,
observations, and pending requests are stored on that browser. Edits upload after
a short pause without locking the form. Once the invitation and production app
have loaded online, participants can continue and reload offline. Reconnect or
reopen the app on that same browser to upload pending changes. A closed invitation
or revision conflict retains local edits and displays an error rather than
silently replacing another evaluation. Clearing browser site data removes pending
changes and participant/host credentials.

Verification: `node --test tests/*.test.js`, `npm run build`, and browser scripts
`check-collaboration-ui.mjs` and `check-shared-offline-ui.mjs` (the latter uses
`npm run preview -- --host 127.0.0.1 --port 4173` for service-worker testing).
