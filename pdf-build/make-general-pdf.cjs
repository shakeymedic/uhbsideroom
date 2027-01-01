// Builds generic/side-room-prioritisation-full-guide.pdf from generic/index.html,
// so the PDF always carries the same wording as the web page.
// Page 1 = the one-page guide; the pages after it = the full detail.
// Usage: node pdf-build/make-general-pdf.cjs   (needs Playwright + Chromium)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

// Impact questions, read from app.js so they cannot drift
const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const impact = [...appJs.matchAll(/(severe|wider|service|controls): \{\s*text: '([^']+)'/g)].map(m => m[2]);

(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://localhost:${port}/generic/index.html`, { waitUntil: 'load' });
  await page.evaluate(({ impact }) => {
    const $ = s => document.querySelector(s);
    const clone = s => { const n = $(s); return n ? n.cloneNode(true) : document.createElement('div'); };
    const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const doc = h('div', 'printdoc');

    // ---------- Page 1: one-page guide ----------
    const p1 = h('section', 'page page1');
    p1.append(h('div', 'p-banner', $('.draft-banner').innerHTML));
    const head = h('header', 'p-head');
    head.append(h('h1', null, 'ED side-room prioritisation: one-page guide'));
    head.append(h('p', 'p-sub', $('.site-header .sub').innerHTML));
    p1.append(head);
    p1.append(clone('#ladder .key-boxes'));
    p1.append(h('p', 'p-lede', $('#ladder .lede').innerHTML));
    const ladder = h('div', 'p-ladder');
    document.querySelectorAll('#ladder details.prio').forEach(d => {
      const row = h('div', 'p-prio ' + [...d.classList].filter(c => c.startsWith('prio-')).join(' '));
      row.append(d.querySelector('.prio-num').cloneNode(true));
      row.append(d.querySelector('.prio-head').cloneNode(true));
      row.append(d.querySelector('.prio-points').cloneNode(true));
      ladder.append(row);
    });
    p1.append(ladder);
    const bridge = [...document.querySelectorAll('#ladder section.panel')].find(s => /Bridge the gap/.test(s.textContent));
    p1.append(bridge.cloneNode(true));
    p1.append(clone('#ladder .callout'));
    p1.append(clone('#ladder .footnote'));
    doc.append(p1);

    // ---------- Full detail ----------
    const full = h('section', 'page full');
    full.append(h('h1', null, 'Full detail'));
    full.append(h('p', 'p-sub', 'The same content as the tabs of the web page. Priorities in full, then the decision rules, the NHS tool, official triggers, de-isolation and the evidence.'));
    full.append(h('h2', null, 'Priorities in full'));
    const tbl = h('table', 'p-full');
    tbl.innerHTML = '<thead><tr><th>Priority</th><th>Who</th><th>Room, PPE and notes</th></tr></thead>';
    const tb = h('tbody');
    document.querySelectorAll('#ladder details.prio').forEach(d => {
      const tr = h('tr');
      const num = d.querySelector('.prio-num').textContent.trim();
      const title = d.querySelector('.prio-title').textContent.trim();
      tr.append(h('th', null, `${num} · ${title}`));
      const cols = d.querySelectorAll('.prio-detail > div');
      tr.append(h('td', null, cols[0] ? cols[0].innerHTML.replace(/<h3>.*?<\/h3>/, '') : ''));
      tr.append(h('td', null, cols[1] ? cols[1].innerHTML.replace(/<h3>.*?<\/h3>/, '') : ''));
      tb.append(tr);
    });
    tbl.append(tb); full.append(tbl);
    full.append(clone('#ladder .footnote'));
    const triage = [...document.querySelectorAll('#ladder section.panel')].find(s => /Triage screen/.test(s.textContent));
    full.append(triage.cloneNode(true));

    const two = clone('#two'); two.hidden = false; full.append(two);

    // NHS tool, as static text
    const nhs = clone('#nhs'); nhs.hidden = false;
    nhs.querySelectorAll('.yn, .result-line, #reset, #imp-qs').forEach(e => e.remove());
    nhs.querySelectorAll('.disabled').forEach(e => e.classList.remove('disabled'));
    nhs.querySelectorAll('#prob-qs > li').forEach(li => { const sp = li.querySelector('span'); sp.append(' ' + '(No = ' + li.dataset.no + (li.dataset.yes ? '; Yes = ' + li.dataset.yes : '') + ')'); });
    nhs.querySelectorAll('details').forEach(d => d.open = true);
    const impH = [...nhs.querySelectorAll('h3')].find(x => /Impact/.test(x.textContent));
    const il = h('ol', 'p-imp');
    impact.forEach(q => il.append(h('li', null, q)));
    impH.after(h('p', 'small', 'Severe disease? No: ask about service impact, then controls. Yes: ask about the wider population; if No, ask about controls; if Yes, ask about service impact, then controls.'));
    impH.after(il);
    nhs.querySelectorAll('a.tab-link').forEach(a => a.replaceWith(document.createTextNode(a.textContent)));
    full.append(nhs);

    ['#thresholds', '#deisolate', '#evidence'].forEach(sel => {
      const s = clone(sel); s.hidden = false;
      s.querySelectorAll('details').forEach(d => d.open = true);
      full.append(s);
    });
    full.querySelectorAll('a.tab-link').forEach(a => a.replaceWith(document.createTextNode(a.textContent)));
    full.append(h('div', 'p-foot', $('.site-footer').innerHTML));
    doc.append(full);

    document.body.innerHTML = '';
    document.body.append(doc);
    document.body.className = 'print-mode';
  }, { impact });
  await page.addStyleTag({ path: path.join(__dirname, 'print.css') });
  const out = path.join(root, 'generic', 'side-room-prioritisation-full-guide.pdf');
  await page.pdf({
    path: out, format: 'A4', printBackground: true,
    margin: { top: '10mm', bottom: '12mm', left: '10mm', right: '10mm' },
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:7px;width:100%;padding:0 10mm;display:flex;justify-content:space-between;color:#555"><span>ED side-room prioritisation · Educational aid, not official guidance · Your Trust&#39;s IPC policy overrides it · emevidence.org</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>'
  });
  if (process.argv.includes('--png')) {
    await page.setViewportSize({ width: 794, height: 1123 });
    await page.emulateMedia({ media: 'print' });
  }
  await browser.close();
  server.close();
  console.log('Wrote', out, fs.statSync(out).size, 'bytes');
})();
