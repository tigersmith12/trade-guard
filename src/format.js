// Terminal rendering for reports.
const C = process.stdout.isTTY && !process.env.NO_COLOR
  ? { r: '\x1b[31m', y: '\x1b[33m', g: '\x1b[32m', d: '\x1b[2m', b: '\x1b[1m', x: '\x1b[0m' }
  : { r: '', y: '', g: '', d: '', b: '', x: '' };
const ICON = { pass: `${C.g}✔${C.x}`, info: `${C.d}ℹ${C.x}`, warn: `${C.y}▲${C.x}`, block: `${C.r}✖${C.x}`, unavailable: `${C.d}–${C.x}` };
const VCOL = { ALLOW: C.g, WARN: C.y, BLOCK: C.r };

export function renderReport(r) {
  const t = r.trade;
  const lines = [];
  lines.push(`${C.b}${VCOL[r.verdict]}${r.verdict}${C.x}  ${t.from.amount} ${t.from.symbol || t.from.mint} → ${t.to.quoted.toPrecision(6)} ${t.to.symbol || t.to.mint}`);
  lines.push(`${r.summary}`);
  lines.push('');
  for (const c of r.checks) {
    lines.push(` ${ICON[c.status] || '?'} ${c.token ? `${C.d}[${c.token}]${C.x} ` : ''}${c.title}`);
    lines.push(`   ${C.d}${c.detail}${C.x}`);
    if (c.evidence) lines.push(`   ${C.d}↳ ${c.evidence}${C.x}`);
  }
  lines.push('');
  lines.push(`${C.d}CoinGecko mode: ${r.meta.coingeckoMode} · ${r.meta.ms} ms · ${r.meta.dataAttribution}${C.x}`);
  return lines.join('\n');
}

export function renderToken(t) {
  const lines = [`${C.b}${t.symbol || t.mint}${C.x} ${t.name ? `(${t.name})` : ''} ${t.price ? `· $${t.price.usd}` : ''} · ${t.program}`];
  for (const c of t.checks) {
    lines.push(` ${ICON[c.status] || '?'} ${c.title}`);
    lines.push(`   ${C.d}${c.detail}${C.x}`);
    if (c.evidence) lines.push(`   ${C.d}↳ ${c.evidence}${C.x}`);
  }
  return lines.join('\n');
}
