// A comment in the middle of a line swallows every statement after it, and nothing complains: a tint that was never set drew the whole town black, a tyre pulled its aircraft down.
// No line may end in a statement that stands inside its own comment.   node tests/lines.mjs   ("all passed")
import { readdirSync, readFileSync } from 'node:fs';

const swallowed = line => { const k = line.search(/(?<![:"'`\w])\/\//); return k >= 0 && /(?:[\w\])] ?[-+*/]?= [^;]*|\b[\w.]+\([^;]*\));\s*(?:\\n)?['"`]?[,);]*$/.test(line.slice(k + 2)); };
if (!swallowed('vK = aK;   // how often a picture repeats vT = vec4(aT.rgb, aT.a);') || swallowed('vK = aK; vT = aT;   // how often a picture repeats')) throw new Error('the test itself is wrong');
const root = new URL('..', import.meta.url), bad = [];
for (const f of readdirSync(root).filter(f => f.endsWith('.js'))) readFileSync(new URL(f, root), 'utf8').split('\n').forEach((l, i) => swallowed(l) && bad.push(`${f}:${i + 1} ...${l.slice(-120)}`));
console.log(bad.length ? 'a comment ends in a statement:\n' + bad.join('\n') : 'all passed'); process.exitCode = bad.length ? 1 : 0;
