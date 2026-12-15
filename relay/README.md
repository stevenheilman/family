# Family calendar relay

A tiny Cloudflare Worker (free plan) that lets **every** family member's hub show the
linked iCal calendars (Scouts, teams, schools), read fresh from the source every few minutes.

* Only people signed in to the hub with one of the family's Google accounts get anything back.
* The feed links live only in Cloudflare as a secret, never in this public repo.
* Calendars keep the labels, categories, hidden events and per-kid settings from `CONFIG.calendars`.

## One-time setup (about 10 minutes)

1. Sign up for a free account at <https://dash.cloudflare.com/sign-up>.
2. Go to **Workers & Pages → Create → Create Worker**. Name it `fam-calendar-relay` and click **Deploy**.
3. Click **Edit code**, replace everything with the contents of [`worker.js`](worker.js), and click **Deploy**.
4. Open the Worker's **Settings → Variables and secrets** and add:

   | Name | Type | Value |
   | --- | --- | --- |
   | `ALLOWED_ORIGIN` | Text | `https://stevenheilman.github.io` |
   | `GOOGLE_CLIENT_ID` | Text | the `googleClientId` from `index.html` |
   | `ALLOWED_EMAILS` | Text | the family's Google accounts, comma-separated (same as `allowedAccounts`) |
   | `FEEDS` | **Secret** | see below |

   `FEEDS` lists each linked calendar by the Google calendar id used in `CONFIG.calendars`:

   ```json
   {
     "nvm1mgdbh0d8t6dkv8e0udu3okh2bhd9@import.calendar.google.com": { "name": "Scout Troop", "url": "webcal://www.troopwebhost.org/iCalendar.aspx?..." },
     "u8iu9eblt3vcrh66b3qs9rs636cbi310@import.calendar.google.com": { "name": "Club Team",  "url": "https://..." }
   }
   ```

5. Copy the Worker's address (it looks like `https://fam-calendar-relay.<name>.workers.dev`)
   and put it in `CONFIG.feedRelay` in `index.html`.

To add another calendar later, add a line to `FEEDS` (and, if you like, a label in
`CONFIG.calendars`). No change to the site is needed.
