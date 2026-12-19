# Balance tool

Flies AI-against-AI duels between the fighters of each tier and reports who wins.

| Command | What it does | Time |
|---|---|---|
| `npm run balance` | Full run (240 duels per pair at each start height), compared with the saved baseline. Exits with an error if anything is flagged. | about 2 minutes |
| `npm run balance:quick` | 40 duels per pair. A rough look while tuning; not compared with the baseline. | about 30 seconds |
| `npm run balance:save` | Full run, then saves it as the new baseline. Do this once a balance change is accepted, and commit `baseline.json`. | about 2 minutes |

The report is printed and also written to `balance/last-report.txt` (not committed).

## Reading the report

- **share**: the first plane's share of the duels that had a winner, with its 95% margin. Many duels end as draws when the time limit runs out, so the margin can be wide.
- **was**: the same share in the baseline.
- **OUT OF BAND**: the share, margin included, is outside the pair's target.
- **CHANGED**: the share moved by 10 points or more since the baseline.
- **shot down** and **lost by own flying**: how often each plane was lost to gunfire, and how often it flew into the ground or broke up in a dive. A plane that is rarely shot down is hard to kill even if it rarely wins.

## Targets

`targets.json` holds the default target (35 to 65%) and per-pair targets for matchups that are meant to be, or are known to be, lopsided. Each of those carries a note saying why.

## How a duel works

Every pool is flown twice: from a low start (1,200 m), where a dive soon meets the ground, and from a high one (2,500 m for WW1, 4,000 m for WW2), where there is room to dive away and the engines have faded differently. Two AI pilots of equal skill start level with each other from one of four positions (head-on, side by side, crossing, back to back). Each position is flown both ways round so neither plane gets the better start. A duel ends when a plane goes down or after 150 seconds. Runs are seeded, so the same code always gives the same numbers.

Pools come from each plane's `era`, `tier` and `planeType` in its spec. Bombers are left out.
