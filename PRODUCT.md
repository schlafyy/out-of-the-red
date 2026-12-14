# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Static HTML/CSS/JS, no framework, no build step. `game.js` holds the rules (also run by `node test.js`), `app.js` draws the screen. A web app added to the phone's home screen; `sw.js` keeps an offline copy.

## Users
The developer, and later whoever they share the link with, on a phone held in one hand, in short sessions through the day and often late in the evening.

## Product Purpose
An idle game about getting out of debt: you start owing $1,000,000, tap to work shifts, buy businesses that earn while you are away, and repay the bank in ten instalments while juggling a loan shark, family loans and mortgages. Out of debt, you become the lender, then sell up for a bigger venture in a place and on terms you choose. Reputation from each sale builds a town of ten landmarks that last; finishing it is the end of the long game. The rules and every number are in `README.md`. Success: the first session is fun without instructions, and there is a reason to come back the next day.

## Operating Context
Portrait phone, one thumb. The Work button sits at the bottom where the thumb is; the number you owe is always in view at the top.

## Capabilities and Constraints
- Our own game: own name, text, art and look. The screenshot the idea came from is a reference for the genre only.
- Progress is saved on the device only (localStorage); earnings while closed count in full for 8 hours, then at a quarter.
- Debt is the thing you manage and use, not only a number to pay down: that is what sets it apart from a general business idle game.

## Product Principles
- The debt is the story: every screen shows how far out of the red you are.
- Tapping always matters, even late in the game.
- Plain words, no tutorial needed. The game states rules and figures, never advice on how to play.

## Visual World
A ledger: pale green eye-ease ledger paper and ink, red ink for what you owe, bank green-black once you are in the black, a PAID stamp for each repayment. Zilla Slab for figures and names, Public Sans for reading. Follows the phone's light or dark setting.
