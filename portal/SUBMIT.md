# Out of the Red on web game portals

The aim: the game earns from ads on CrazyGames with no further work. The phone version on GitHub Pages stays as it is, with no ads.

## What is ready

| File | What it is |
|---|---|
| `dist/out-of-the-red-crazygames.zip` | The upload for CrazyGames (about 110 KB). Make it again with `node portal/build.mjs` after any change to the game. `dist/` is not in git. |
| `dist/out-of-the-red-plain.zip` | The same game with no SDK and no ads, for sites such as itch.io. |
| `portal/store/cover-1920x1080-*.png`, `cover-800x1200-*.png`, `cover-800x800-*.png` | The three cover sizes CrazyGames asks for, each in the light and the dark look. Upload one set. The dark set matches the video. |
| `portal/store/cover-630x500-dark.png`, `screenshot-1280x720-*.png` | The cover size itch.io uses, and three screenshots (Businesses, Debt, Sell up) for any store page. |
| `portal/store/preview-1920x1080.mp4`, `preview-1080x1620.mp4` | The landscape (16:9) and portrait (2:3) preview videos: 19.5 seconds, no sound, opening on the dark cover. |
| `portal/crazygames.js` | Connects the game to CrazyGames: it starts their SDK, saves through their Data module (progress follows a logged-in player between devices), mutes during ads and when the site's mute is on, and hides the phone-only Ledger sections (play log, moving a save). |
| `portal/cover.html` | Draws the covers from a late-game town. Open `cover.html?w=1920&h=1080` and take a picture at that size. |

**The ads, all through the SDK, placed as CrazyGames' guide for clicker games recommends** (their benchmark: about 5.5 ads per play, half of them by choice):

- **By choice (rewarded), two offers.** Neither is shown when ads are switched off or blocked. If no ad can be shown, nothing is paid and the game says so.
  - *Welcome back:* coming back after five minutes or more away, the note reporting the away earnings has the button "Watch an ad: earn it again", which pays them a second time. Their guide calls this one of the best-converting places in idle games.
  - *An advance:* every quarter of an hour of play (the first after ten minutes), when no other note is showing, a note offers ten minutes of earnings now for an ad. It leaves after half a minute. This stands in for the guide's "boost" offer.
- **At natural breaks (midgame):** after a repayment, clearing the debt, building a landmark, or selling up. Never while Work is held, never in the first five minutes of a visit, one at a time. CrazyGames keeps three minutes between ads itself.

All of them were tried in CrazyGames' local test mode: the ad overlay appeared, the screen was blocked during the ad, rewards were paid once ($19.1M of away earnings took cash from $19.1M to $38.3M), and a second break during an ad started no second ad.

## CrazyGames, step by step

These steps need your own account. I did not create accounts or sign anything.

1. Make a developer account at <https://developer.crazygames.com>.
2. **Account → Billing:** set up payouts through Tipalti (wire transfer, PayPal and others, depending on the country). It is needed before submitting, or choose "Hold payments" for now. Payout is monthly once €100 is owed.
3. **Submit a game:** upload `dist/out-of-the-red-crazygames.zip`.
4. **Progress save:** choose "Yes, using the Data Module from the CrazyGames SDK". Without it saves stay in the player's browser only.
5. **Devices:** desktop and mobile. **Mobile orientation:** portrait. On a computer the game uses its two-column layout in their 16:9 window.
6. **Texts:** paste from the section below.
7. **Covers and video:** upload one cover set and both videos from `portal/store/`.
8. **Preview tool:** before sending it for review, open the game in their Preview and check:
   - progress survives a reload
   - come back after five minutes or more away: the "earn it again" button appears and pays
   - selling up shows an ad
   - their mute switch silences the game
9. **What happens next:** first a Basic Launch of 7 to 21 days. It ends once the game has been live 7 days and has 500 plays, or after 21 days. There are no ads and no earnings during it. CrazyGames then looks at playtime and retention and decides on a Full Launch, which is when ad revenue starts.

**What the terms say** (Developer Portal Terms and Conditions of 18.08.2025, read from the PDF linked in their FAQ):

- **Pay** is not a fixed percentage. CrazyGames works it out each month from how many people play the game and how its ads perform (article 5.4). Nothing is paid during the Basic Launch.
- **Conditions for being paid** (article 5.3): no branding of another game portal, their SDK built in and kept up to date, no ads other than theirs, and a game distinct from existing ones. The CrazyGames zip meets all four.
- **Not exclusive** (article 3.1): the game may be on other sites too.
- **Optional exclusivity** (article 5.5): +50% pay for two months if, for two months after Full Launch, the game is on no other browser-game website and CrazyGames hosts it. Steam and the app stores do not count as such sites. Whether the GitHub Pages phone version counts is not stated. Ask them before opting in.
- **Payment:** 30 days after invoice. Advertisers pay CrazyGames 30 to 90 days after the month, so the first money arrives about two to four months after Full Launch.

**What it will earn:** unknown until it runs. Earnings depend on how many people play and for how long. Idle games do well on playtime, which is what portals pay on, but most portal games earn little. The first number worth looking at is plays and average playtime after the Basic Launch.

## Texts to paste

**Title:** Out of the Red

**Short description:** Start a million dollars in debt and work your way out: businesses, loans, a loan shark, and a town that grows with every venture.

**Description:**

You start owing $1,000,000. Work shifts for your first dollars, buy a paper round, and keep buying: car washes, food carts, laundrettes, all the way up to a launch company. Your businesses keep earning while you are away.

Pay the bank back in ten instalments, or borrow to get there faster. The loan shark lends at once but charges by the hour, and family lends for free but only for so long. The collector offers wagers against the clock. Once you are out of the red everything you earn doubles, and you can become the lender yourself.

Then sell up: start a bigger venture in a new place, on terms you choose. Each sale earns reputation that adds to everything you earn, for good, and builds a town of ten landmarks that stay.

**Controls:**

- Click or tap **Work a shift**. Hold it, or hold Space, to keep working.
- Click a business, or its block in the town, to buy it.
- Tabs: Businesses, Debt, Sell up, Ledger.

**Category:** Clicker / Idle. **Tags:** idle, clicker, tycoon, business, money, incremental.

## Other sites

- **itch.io:** upload `dist/out-of-the-red-plain.zip` as an HTML game, viewport 960 × 600 or larger. There are no ads; itch lets players pay what they want. Small sums at most.
- **GameDistribution** pays a share of ad revenue too: 33% per their terms page, read by an agent and not checked by me. It needs its own SDK, which is not built. Ask if you want it after CrazyGames.

CrazyGames' terms allow other sites (see above). The one reason to wait is the optional two-month exclusivity bonus.

## Not checked

- Their real environment: only their local test mode was used, so no real ads and no cloud save across devices.
- Safari and a real phone inside their site.
- Their review itself. It checks for bugs, English, originality (the game, names and art are our own), PEGI 12 (the theme is debt and loans, and the collector's wagers are timed tasks, not casino games), and that the game is fun.
