# Rony Saad Studio

Bookings, deliveries and money for Rony Saad's freelance photography & film work.
A static web app (GitHub Pages) that reads and writes a private Google Sheet through a small Apps Script.

- **Today**: the next shoot (or what to deliver first), *Your move* (what only you can do now) and *Waiting on clients* (who has to approve, pay or answer, and for how many days, with a reminder button). Deliveries and the month calendar open with a tap. No money amounts here
- **Projects**: grouped by stage with one next step on each line, search and filters, or a board with a column per stage (drag cards, or tap the next step). Stages: Quotation → Booked → Editing → Delivered. Each project opens in tabs: Overview, Deliverables, Money, Invoices & quotes, Notes
- **Photos**: a project shows a drawing for its shoot type until you add your own photo (Overview tab)
- **Client link** (Deliverables tab): a private page per project where the client approves the work or asks for changes, with a limit on rounds. They see the project's name, photo, message and files link, never prices or other projects. Stop it any time
- **Dark, light, or like the phone**, and **Go back to the old look** (Settings)
- **Deliverables per shoot type**: each new booking gets the usual deliverables for its type, with due dates from the shoot date (edit the lists in Settings)
- **Clients**: built from your projects, with lifetime value, what they owe and WhatsApp
- **Money**: what's still to collect (balances, deposits, retainer fees, with WhatsApp reminders), revenue, spending and profit for the chosen period; sub-tabs for Charts, Invoices & quotes, Expenses and Team
- **Charts**: the whole business at a glance for the chosen period: money over time, collected vs owed, revenue by type, shoots over time, pipeline, quotations won, busiest weekdays, how far ahead clients book, shoot types, sources, new vs returning clients, deliverables, and what's been posted
- **Deposits**: pick each client's deposit and its due date when you make a quotation; Money → To collect reminds you until it comes in, with a WhatsApp reminder that includes your bank details from Settings
- **Quotations & discounts**: a new booking can be a Quotation (not counted as a booking until the client accepts); discounts as % or a fixed amount show on quotations and invoices
- **Packages**: ready-made offers (type, price, what's included) set up in Settings; pick one on a booking and it fills everything in
- **Send PDF**: every invoice and quotation can go straight to WhatsApp (or Mail) as a PDF from the phone; on a computer it downloads
- **Statement of account**: everything one client owes in one PDF or one WhatsApp message (Money → To collect, or the client's page)
- **Repeating expenses**: tick "Repeats every month" on an expense and it adds itself each month
- **Say hi again** (Today): past clients worth a message, with the WhatsApp text ready
- **Portfolio** (More): delivered shoots still to post on your page
- **Weekly backup**: once a week the Sheet copies itself to a "Studio backup" file in your Drive; the last 8 are kept
- **Search** (🔍 or `/`): projects, clients, deliverables, invoices & quotes, expenses and retainers, by name, phone, code or number
- **More (…)**: Portfolio, Retainers and Settings
- Invoices (print / Save as PDF), WhatsApp message templates, CSV and JSON export

## Setup

1. Create a Google Sheet (e.g. "Rony Studio Data").
2. In the Sheet: **Extensions → Apps Script**. Replace the code with `apps-script/Code.gs`, save.
3. Choose `setup` in the function menu and press **Run**. Approve access. Open **Execution log**: it shows your passcode.
4. **Deploy → New deployment → Web app**. Execute as: *Me*. Who has access: *Anyone*. Deploy and copy the URL ending in `/exec`.
5. Open the app, paste the URL and passcode.
6. Settings → **Import old data.json** to bring in the projects from the old dashboard.

The Sheet stays private. The web app only answers requests that carry the passcode. The one exception is a client's page: it answers to that project's long secret link, with that project's page only.

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | The app |
| `client.html` | The client's page |
| `covers.js` | The drawings used as covers |
| `old/` | The app as it was before the redesign, on the same data. Frozen: don't edit |
| `apps-script/Code.gs` | Google Sheet backend (paste into Apps Script) |
| `icon.svg` | App icon |

## Another studio on the same app (Alaa Shoot)

`alaa/` is a second studio with its own name, Google Sheet, passcode and colours:
**https://ronysaad007.github.io/rony-studio/alaa/**. It is **frozen**: it runs its own copy of the app
(`alaa/app.js`, `alaa/styles.css`, taken in November 2026), so changes to the main app don't reach it.
Its data never mixes with the main studio's, even on the same phone (separate saved data and offline cache).

Set up for Alaa (once, about 10 minutes, on a computer):
1. Create a new Google Sheet in Alaa's Google account (e.g. "Alaa Shoot Data").
2. **Extensions → Apps Script**, paste `apps-script/Code.gs`, Save.
3. Choose `setup` and press **Run**, approve access. The Execution log shows the passcode.
4. **Deploy → New deployment → Web app**: Execute as *Me*, access *Anyone*. Copy the `/exec` link.
5. Open the Alaa link above, paste the `/exec` link and the passcode.
6. Optional: put that `/exec` link in `alaa/config.js` (`sheetUrl`) so other devices only ask for the passcode.

Alaa's colours (gold on black) are in `alaa/theme.css`, and his gold icon in `alaa/icon.svg` and `alaa/icons/`.

To add another studio, copy `alaa/` to a new folder, change `id`, `title` and `defaults` in its `config.js`,
the colours in `theme.css`, the `name`/`id` in its `manifest.webmanifest`, and `self.APP` in its `sw.js`.

## Tests

`npm install`, then `npm test`: opens the app in a browser with made-up data (never the real Sheet) on a computer and a phone size, and runs `Code.gs` against stand-ins for Google's services. GitHub runs the same tests on every pull request.
