# WordPress repair: a sample

This is what you get when I repair your WordPress site: a report in plain words, the repairs, tests before and after them, and a backup that has been restored once. To show it, I repaired a demo of mine, a small pottery shop on WordPress 7.2 with five faults in it.

[![The shop on a phone, before and after](report/1-cover.png)](report/wordpress-repair-sample.pdf)

**[Read the sample report (PDF, 5 pages)](report/wordpress-repair-sample.pdf)**

This is a demo, not client work. The shop and everybody in it are made up, and its pictures are drawn by a program. I used AI coding tools to build the shop, to repair and test it, and to write the report.

## Before and after

| # | What was wrong | Severity | Before | After |
|---|---|---|---|---|
| 1 | An old plugin lets strangers put their own code on every page | Critical | Any stranger can | Refused |
| 2 | The contact form says thank you and loses the message | High | 0 of 10 arrive | 10 of 10 arrive |
| 3 | There is no backup | High | None | Restored after a total loss, nothing missing |
| 4 | The shop doesn't fit on a phone, and the menu doesn't open | High | 1180 pixels wide | Fits, from 320 pixels up |
| 5 | The shop page weighs 20.6 MB | Medium | 17 seconds to load | Under a second, 0.3 MB |

On a computer the shop looks the same as before. Ten everyday tasks, such as changing a price or adding an item, worked in both versions.

## Run it
Made and tested on macOS. You need Node.js 24.18 or newer, and Python 3 with Pillow, numpy, PyMuPDF and Playwright (`playwright install chromium`). There is no PHP to install: it runs inside Node.js.

    npm run get          # WordPress and PHP for Node.js, about 70 MB, checked against their checksums
    npm run build        # builds the shop with its faults, then repairs a copy of it
    npm test             # about a minute
    npm run control      # puts 20 faults back in, one at a time, and checks that the tests find them
    npm run report

To click through it yourself: `npm run start:found` or `npm run start:repaired`. Don't put the first version online.

## Files
- site/found/: the theme and the plugins with the faults. site/repaired/: the same after the repair, and the backup tool
- site/shared/: the catalogue and the content, the same for both
- run/: builds, repairs and serves the shop. repair.mjs goes through the steps in the order I'd use on a live site
- tests/: everyday tasks, every fault, the update with its way back, and the check of the tests
- evidence/: what each test saw
- report/: the report and its two pictures

## What this doesn't show
The shop ran only on my computer: no host, no domain, no heavy traffic, and a stand-in for the mail program. I started the nightly backup by hand, because there was no host to do it. The database is SQLite, a single file. Hosts mostly use MySQL, where the backup needs another tool. There is no WooCommerce and no page builder. WordPress itself was up to date, so the update is practised with a plugin of my own, whose hole I planted.

The theme and the plugins are under the GPL, version 2 or later, like WordPress itself.
