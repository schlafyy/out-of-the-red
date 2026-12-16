# Out of the Red

An idle game for the phone about getting out of debt. Live at https://schlafyy.github.io/out-of-the-red/ ; add it to the home screen to play it as an app.

This file is the rules reference. Every number here lives in `game.js`; when a number changes there, change it here.

## How it is built

| File | What it holds |
|---|---|
| `game.js` | The rules only, no screen code. Loaded by the page and by `test.js`. |
| `town.js` | The town drawing: isometric SVG made from the save. No rules. |
| `app.js` | The screen: draws the state, turns taps into actions, sound, play log, self-update. |
| `index.html`, `style.css` | The page and the ledger look (see `PRODUCT.md`). |
| `sw.js`, `manifest.webmanifest` | Offline copy and home-screen app. |
| `test.js` | `node test.js` must run to the end without an error (it prints `game rules ok` and a line for each later group of tests). |
| `sim.js` | `node sim.js`: a bot plays the rules and reports how long each venture takes. Not loaded by the page. |
| `soak.js` | `node soak.js <minutes> <seed>`: random players for 150 days each, every step checked. Not loaded by the page. |
| `portal/` | The web-portal version (CrazyGames, itch.io): `node portal/build.mjs` makes the zips in `dist/`. Store pictures, videos and the submission steps are in `portal/SUBMIT.md`. Not loaded by the phone version. |

On a wide, short screen (a computer, a phone on its side) the figures and the Work key sit in a left column and the open tab scrolls on the right. Holding Space or Enter works shifts like a held finger.

No build step and no dependencies. Pushing to `main` publishes through GitHub Pages; an open home-screen app compares its files with the live ones each time it comes back to the front and reloads when they differ.

The save is one JSON object in `localStorage` (`outofthered.save`). `load()` checks every field, so a broken or edited save gives a working game. The browser and the home-screen app keep separate saves; Ledger → Move your game copies one to the other as a save code.

## The loop

1. **Work a shift** (tap, or hold for five shifts a second). A shift pays `2^training`, times your bonuses, plus 2% of a second's income.
2. **Buy businesses**, which earn every second, also while the game is closed: 8 hours in full, then at a quarter for as long as you are gone.
3. **Repay the debt** in ten instalments. Each one adds 10% to everything you earn.
4. **Clear the debt**: everything you earn doubles, and you can lend.
5. **Sell up**: start a bigger venture with a bigger debt, in a place and on terms you choose, keeping reputation.
6. **Build the town**: reputation buys ten landmarks that last. When all ten stand the town is finished.

Bonus on everything earned: `(1 + 10% × repayments) × (2 if out of debt) × (1 + 10% × reputation)`.

## Businesses

Each copy costs 15% more than the last. Owning 10, 25, 50, 100, 150, 200, 300 and 400 of one doubles it each time.

| Business | First copy | A second, each |
|---|---|---|
| Paper round | $15 | $0.20 |
| Car wash | $120 | $1 |
| Food cart | $1,300 | $8 |
| Laundrette | $14,000 | $50 |
| Corner shop | $160,000 | $300 |
| Repair garage | $2M | $1,800 |
| Block of flats | $26M | $11,000 |
| Software studio | $400M | $70,000 |
| Shipping line | $7B | $480,000 |
| Private bank | $130B | $3.6M |
| Chip plant | $2.5T | $28M |
| Launch company | $50T | $230M |

**Training** doubles what a shift pays; it costs $60, then four times more each level.

**Managers**: with ten of a business you can hire one for it, for 25 times its first-copy price. A Foreman doubles what it earns; a Buyer makes its copies 25% cheaper. One or the other, until you sell up.

## The debt: three creditors

The headline is the total owed to all three. Earnings double only when all three are paid.

| Creditor | Lends | Costs | If you leave it |
|---|---|---|---|
| The bank | The venture's debt: $1,000,000 for the first, in instalments of 1K, 2K, 5K, 10K, 20K, 50K, 100K, 200K, 250K, 362K; both grow with each venture (see Selling up) | 1% an hour, starting with the first repayment | It only grows |
| The loan shark | 5 minutes of income (at least $500), once every 10 minutes; you owe 130% | 10% an hour from the first second | 10 minutes after the first loan he takes a quarter of what the businesses earn, and half of that comes off the loan |
| Family | 2 minutes of income (at least $200), one loan at a time | Nothing | Past 30 minutes they lend no more in this venture |

- After the tenth instalment, any cash can go toward what the bank is still owed.
- **Bank buy-out**: the bank takes over what the shark is owed for 10% on top, once for each repayment made.
- **Family trust**: each loan paid back in time makes the next half again as big, up to triple.
- No deadline runs while the game is closed, and time away never charges more interest than the businesses earned.

## The collector

Every 2½ minutes he offers a wager: a task against the clock.

| Wager | Task | Time |
|---|---|---|
| Own | Own a set number of one business (sized to two minutes of earnings) | 2 minutes |
| Earn | Earn two minutes' worth in total | 2 minutes |
| Shifts | Earn one minute's worth from shifts alone, at three a second | 1 minute |

In debt the stake is 1% of the total owed: a win comes off the bank first, a loss is added to the bank. Out of debt the stake is a minute of income in cash, never more than you hold. A wager that runs out while the game is closed is called off.

## Mortgages

Any business you own can be mortgaged for ten minutes of its income in cash. It earns half until you pay off 120% of that. Left past fifteen minutes, half of that business (rounded up) is repossessed.

## Lending (out of debt)

Every 45 seconds someone asks for three minutes of your income. Up to three loans out at once. The odds are not shown to the player.

| Borrower | Promises | In | Does not pay |
|---|---|---|---|
| Baker, schoolteacher, dentist | 150% | 3 minutes | 5% |
| Café owner, cab driver, builder | 200% | 4 minutes | 25% |
| Gambler, club promoter, man with a sure thing | 350% | 5 minutes | 50% |

When a loan is not paid back, you send your own collector, who brings back a quarter to three quarters of what you lent. Only the profit on a loan counts as earned.

## Selling up

Out of debt, you can sell everything and start the next venture. You lose cash, businesses, managers, training and loans out; you keep reputation and landmarks.

**The next debt** is five times the last for the first four new ventures, then half again as much up to the thirtieth, then 30% more, and the same from the fortieth on (`scaleAt` in `game.js`). A place can change it (the ghost town halves it).

**Reputation gained** = `6 × log10(1 + earned in this venture ÷ the debt it began with) × terms`, rounded down: six points for every tenfold earned. Each point adds 10% to everything earned, for good, whether or not it is later spent on a landmark (`repAll` in the save is all reputation ever earned, `rep` what is left to spend).

**Firsts.** The first venture sold in each place other than home, and the first on each set of terms other than standard, pays 10 more reputation, once: 100 in all.

**The end.** When all ten landmarks stand the town is finished: the game says so once, takes nothing away, and the ventures go on.

**Terms** for the next venture, chosen when selling:

| Terms | What changes | Reputation |
|---|---|---|
| Standard | Nothing | × 1 |
| Hard money | Bank interest 50% an hour while the game is open (the usual 1% while it is closed); each repayment adds 15% | × 1.5 |
| No credit | No loan shark, family or mortgages; everything costs 10% less | × 1.25 |
| Hounded | The collector returns every 45 seconds and doubles his stakes | × 1.5 |
| Hands on | Shifts pay triple; businesses earn 40% less | × 1.5 |

**Place** for the next venture, chosen when selling from three on offer (`placesOffered`: the same three for everyone at the same venture number, so there is nothing to reroll). The first venture is in your home town, which has no rule.

| Place | Rule |
|---|---|
| A port town | Shipping lines earn ×4, food carts ×2, everything else 30% less |
| A mill town | Repair garages and chip plants cost half, everything else a quarter more |
| A seaside resort | Car washes, food carts and laundrettes earn ×2, everything else 40% less |
| A boom town | Businesses earn double; each copy costs 20% more than the last, not 15% |
| The capital | Every doubling is a tripling; everything costs half again as much |
| A ghost town | The debt is halved; businesses earn 30% less |

**Landmarks** are the long game: built with reputation, kept for good, drawn in the town. Ten of them, 1,505 reputation in all. They replaced perks (saves from before get the reputation spent on perks back).

| Landmark | Cost | Effect |
|---|---|---|
| Railway station | 10 | Each venture starts with cash: 1% of its debt |
| Lighthouse | 25 | 8 more hours at the full rate while away |
| Credit union | 40 | The shark adds 10% on a loan, not 30% |
| Town hall | 60 | The bank charges half the interest |
| Racecourse | 80 | The collector's stakes double |
| University | 120 | Managers from five of a business, at half price |
| Covered market | 170 | Everything costs 10% less |
| Stock exchange | 230 | A fourth loan out at once |
| Harbour | 320 | Businesses earn half again as much |
| Observatory | 450 | Selling up pays half again the reputation |

## The town

The top of the Businesses tab is an isometric ink drawing of what you own, made by `town.js` from the save (no images). How it is drawn is written down in the `isometric-line-town` skill.

- Twelve blocks of six lots, one block per business. Every five copies fills another lot; flats and offices grow taller every 50.
- Tap a block to pick that business: a card under the town shows what it earns and buys another copy, the same as its line in the list.
- It reacts to the game: a new building rises and the town slides to it; the collector's car is parked by a business while his wager on it runs (at the town gate for other wagers); the shark's man, in red, stands by your best earner while he takes his cut; a mortgaged business has a red board.
- The back row has ten plots, one for each landmark: a dashed outline until it is built.
- A mortgage that ran out leaves boarded-up lots where the business stood, until you own as many as before (`shut` in the save). People you lent to have a house past the right edge of town, with a red cross on the door if they have not paid. Each venture sold leaves a monument on the front edge, shaped by the terms it was run on (`past` in the save, the last twelve).
- Two fingers make the town bigger or smaller (0.5 to 2 times); the size is remembered.
- It moves a little: a delivery van once you own ten of anything, factory smoke, ships bobbing, lamps in windows in dark mode. None of it with reduced motion.

## Play log

Ledger → Copy play log. One `s` line per minute played and one `e` line per decision; the header in the copied text names the columns. It stays on the device until copied and holds the last 1,500 lines. It is how the game is balanced.

## Design rules

- The player works out what is best on their own: the game states rules and figures, never advice.
- Nothing needs fast tapping; holding the button is always enough.
- Being away is never punished.
- Questions are asked in the game's own window, not the browser's.

## Balance notes

- First venture, steady play: about 37 minutes to clear (play log, December 2026).
- Reputation was `sqrt(earned ÷ 250,000)` (a night in the black gave 369 points), then twice the cube root (two hours in the black gave 92, and the next venture cleared in 4 minutes). Saves are recounted once on load for each change; `v: 3` marks a save on the present rule (337 became 61, then 26).
- `node sim.js` plays the rules with a bot (game open the whole time; wagers declined except in its wager rows) and prints how long each venture takes. Results of 14 December 2026, after the changes it led to:
  - Selling the moment the debt is cleared: 29, 32, 36, 44 minutes for ventures 1 to 4, 4 reputation each. With every kind of borrowing: 24, 24, 26, 29.
  - Staying two hours in the black gives 29 reputation in venture 1 and about 36 in each later one; later ventures still take 8 minutes or more to clear.
  - Hard money was 5% an hour and 20% a repayment, quicker than standard terms as well as better paid. At 50% and 15% it takes the same time as standard for a quick player and is worse for a slow one.
  - No credit was only the shark refusing, with 15% off. It now shuts out family and mortgages too, with 10% off: 30 minutes against 24 for a player who borrows.
  - Lending paid 120%, 160% and 250% and earned less than buying businesses. At 150%, 200% and 350%, an hour of lending to everyone earns about three quarters more than not lending.
  - Shifts hardly matter: 27 minutes working all the time against 37 with 30 seconds of work. Not changed.
  - Wagers are close to free and close to worthless. Holding Work (5 shifts a second) won all 39 over four ventures; at exactly 3 a second, 35 of 38. Taking every wager did not clear the debt sooner (27, 33, 32, 49 minutes against 29, 32, 36, 44 declining them): each win takes 1% off the debt, and a wager to own more of one business spends cash where it earns least. Not changed.
  - Hounded pays its extra reputation to a player who declines every wager. Not changed.
  - Its last section plays as a person would for ninety days (sessions through the day with the game closed in between, every wager, every creditor, lending, the first place on offer, each landmark as soon as it can be afforded).
  - The debt grew five times every venture until the bot showed it outrunning the twelve businesses at about venture 17 (a day or more of play to clear one). It was then five times for the first four new ventures and half again as much after; the soak test below led to the present rule.
  - Before the soak test's changes, a player who stayed a day in the black before each sale built all ten landmarks in six to seven and a half weeks (regular: day 42, casual: day 52), and one who sold the moment the debt was cleared had 6 landmarks after 120 days and needed hours of play per venture by venture 50. The figures as they stand are under the soak test below.
  - Places, ventures 2 to 4 without borrowing, against 32, 36, 44 minutes at home: port 26, 34, 46; mill 39, 43, 44; resort 15, 21, 39; boom 22, 24, 29; capital 28, 31, 36; ghost 38, 41, 53. The resort and the boom town are the quick ones; none pays extra reputation.
  - Perks made every kind of player slower once reputation was reined in (a level cost 2 to 8, a venture paid 4 to 15). Landmarks replaced them, and reputation spent on a landmark keeps adding its 10%.
- Not measured: a player who makes mistakes (the bot buys what pays back soonest).
- `node soak.js <minutes> <seed>` plays random players (habits, terms, places, creditors) for up to 150 days each and checks every step for broken numbers, a save that changes when loaded, and time away costing more than it earned. Over 13,000 ventures it found nothing broken, and two balance problems:
  - Hard money trapped players who are away a lot (50% an hour took everything earned with the game closed). It now charges the usual 1% while the game is closed.
  - Debt growing by half each venture outran reputation between ventures 40 and 62: 30% of players ended in a venture they could not clear in 30 days. Growth is now 30% a venture after the thirtieth, which moved the wall to ventures 56 to 75 and cut that share to 20%. From the fortieth venture on the debt now stays the same size: over 19,000 ventures nobody got stuck, late ventures take a median of 13 to 22 minutes of play, and 80% of players who build landmarks finished the town within 150 days (the rest play half an hour a week or less).
  - After the cap, 600 ventures each for five kinds of player: a regular player who stays a day in the black and rotates through the terms finishes the town on day 25, one who sells at once on standard terms on day 79. Ventures become trivial only long after the town is done: two minutes of play around day 110 to 190 and under a minute around day 200 to 375 for players who stay in the black; still 4 to 8 minutes at venture 600 for players who sell at once. Reputation then piles up with nothing to spend it on (44,337 against the town's 1,505). Not changed: what is missing is something to aim for after the ending.
  - Standard terms paid about half the reputation of the other four for about the same time in the soak test. The comparison is rough (the players differ, and only the other four collect the firsts bonus), and standard is meant as the baseline. Not changed.
- Softer time away and the firsts bonus (14 December 2026) moved a regular player who stays a day from day 42 to day 39 for the whole town, and a casual one from day 52 to day 47, before the soak test's changes.
