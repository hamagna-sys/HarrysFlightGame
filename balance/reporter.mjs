// Collects the pool results, prints the balance report and compares it with the saved baseline.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('.', import.meta.url);
const BASELINE = new URL('baseline.json', DIR);
const TARGETS = new URL('targets.json', DIR);
const REPORT = new URL('last-report.txt', DIR);

const pct = (n, d) => (d > 0 ? Math.round((100 * n) / d) : null);
/** 95% margin on a share, in points, from the number of decided duels behind it. */
const margin = (share, decided) => (decided > 0 ? Math.ceil(196 * Math.sqrt(((share / 100) * (1 - share / 100)) / decided)) : 0);
const show = (v) => (v === null ? '  -' : String(v).padStart(3) + '%');

export default class BalanceReporter {
  constructor(options = {}) {
    this.save = !!options.save;
    this.quick = !!options.quick;
  }

  onTestRunEnd(modules) {
    const pools = [];
    let failed = false;
    for (const m of modules) {
      for (const t of m.children.allTests()) {
        if (t.result().state !== 'passed') {
          failed = true;
          console.error(`\n${t.fullName} failed:`, t.result().errors?.[0]?.message ?? '');
        }
        for (const r of t.meta().balance ?? []) if (r.pairs.length) pools.push(r);
      }
    }
    pools.sort((x, y) => x.pool.localeCompare(y.pool));
    const targets = JSON.parse(readFileSync(TARGETS, 'utf8'));
    const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : null;
    const basePairs = new Map();
    const basePlanes = new Map();
    for (const p of baseline?.pools ?? []) {
      for (const pair of p.pairs) basePairs.set(`${p.pool}|${pair.a} v ${pair.b}`, pair);
      for (const [id, t] of Object.entries(p.planes)) basePlanes.set(`${p.pool}|${id}`, t);
    }

    const out = [];
    const flags = [];
    for (const p of pools) {
      const perPair = p.seeds * 8;
      out.push('', `${p.pool}  (${perPair} duels per pair)`);
      out.push('  ' + 'pair'.padEnd(38) + 'wins   draws  share       was   target');
      for (const pair of p.pairs) {
        const key = `${pair.a} v ${pair.b}`;
        const decided = pair.aWins + pair.bWins;
        const share = pct(pair.aWins, decided);
        const err = share === null ? 0 : margin(share, decided);
        const b = basePairs.get(`${p.pool}|${key}`);
        const was = b ? pct(b.aWins, b.aWins + b.bWins) : null;
        const override = targets.pairs[key];
        const band = override?.band ?? targets.band;
        const notes = [];
        if (share !== null && (share + err < band[0] || share - err > band[1])) notes.push('OUT OF BAND');
        if (!this.quick && share !== null && was !== null && Math.abs(share - was) >= Math.max(targets.changed, err)) notes.push('CHANGED');
        if (notes.length) flags.push(`${p.pool}: ${key}: ${notes.join(', ')} (${share}%, target ${band[0]}-${band[1]}%${was === null ? '' : `, was ${was}%`})`);
        out.push(
          '  ' + key.padEnd(38) + `${String(pair.aWins).padStart(3)}-${String(pair.bWins).padEnd(3)}` +
            String(pair.draws).padStart(5) + '  ' + show(share) + ` ±${err}`.padEnd(5) + '  ' + show(was) + `  ${band[0]}-${band[1]}` +
            (override ? '*' : '') + (notes.length ? '  <-- ' + notes.join(', ') : ''),
        );
      }
      out.push('  ' + 'plane'.padEnd(22) + 'won   shot down (was)   lost by own flying (was)');
      for (const [id, t] of Object.entries(p.planes)) {
        const b = basePlanes.get(`${p.pool}|${id}`);
        out.push(
          '  ' + id.padEnd(22) + show(pct(t.wins, t.duels)) + '  ' + show(pct(t.shot, t.duels)) +
            ` (${show(b ? pct(b.shot, b.duels) : null).trim()})`.padEnd(9) + '      ' +
            show(pct(t.accident, t.duels)) + ` (${show(b ? pct(b.accident, b.duels) : null).trim()})`,
        );
      }
    }
    out.push('', '"share" is the first plane\'s share of the duels that had a winner, with its 95% margin. A pair is',
      'flagged only when the whole margin is outside the target. * = target set for this pair in targets.json.');
    const known = [...new Set(pools.flatMap((p) => p.pairs.map((pair) => `${pair.a} v ${pair.b}`)))].filter((k) => targets.pairs[k]?.note);
    if (known.length) out.push('', 'Known exceptions (*):', ...known.map((k) => `  ${k}: ${targets.pairs[k].note}`), '');
    if (this.quick) out.push('Quick run: too few duels to compare with the baseline.');
    if (!baseline) out.push('No baseline saved yet: run `npm run balance:save`.');
    out.push('', flags.length ? `${flags.length} flagged:` : 'Nothing flagged.', ...flags.map((f) => '  ' + f), '');
    const text = out.join('\n');
    console.log(text);
    writeFileSync(REPORT, text);
    if (this.save && !failed) {
      writeFileSync(BASELINE, JSON.stringify({ pools }, null, 1) + '\n');
      console.log('Saved as the new baseline (balance/baseline.json).\n');
    } else if (failed || (flags.length && !this.quick)) {
      process.exitCode = 1;
    }
  }
}
