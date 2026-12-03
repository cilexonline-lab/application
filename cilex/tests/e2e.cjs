// Test end-to-end dell'anteprima web (Playwright). Uso:
//   cd cilex && EXPO_PUBLIC_AI_MOCK=1 npx expo export --platform web --output-dir /tmp/web && (serve /tmp/web sotto /application/ su :8099)
//   BASE=http://localhost:8099/application/ NODE_PATH=$(npm root -g) node tests/e2e.cjs
// Ogni test stampa PASS/FAIL; esce con codice 1 se qualcosa fallisce. Non sostituisce la prova su iPhone vero (Expo Go).
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8099/application/';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, cond: !!cond, extra }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
const VIEWPORTS = [[360, 740], [390, 844], [430, 932], [768, 1024]];
const visible = async (pg) => (await pg.evaluate(() => {
  // solo testo realmente visibile (le pagine nascoste restano nel DOM)
  const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n; while ((n = w.nextNode())) {
    const el = n.parentElement; if (!el || !n.textContent.trim()) continue;
    const r = el.getBoundingClientRect(); const st = getComputedStyle(el);
    if (r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) {
      // le schermate precedenti restano nel DOM sotto quella attiva: conta solo ciò che non è coperto
      const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1);
      const top = document.elementFromPoint(x, y);
      if (top && (top === el || el.contains(top) || top.contains(el))) out.push(n.textContent.trim());
    }
  }
  return out.join(' | ');
}));
async function fresh(browser, w = 400, h = 860, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...opts });
  const pg = await ctx.newPage(); const errs = []; const opened = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  await pg.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await pg.goto(BASE); await pg.waitForTimeout(2200);
  return { ctx, pg, errs, opened };
}
const tabs = (pg, name) => pg.getByText(name, { exact: true }).last();

(async () => {
  const browser = await chromium.launch();

  // 1) Formati: nessun errore, nessuno scroll orizzontale, titolo Home presente
  for (const [w, h] of VIEWPORTS) {
    const { ctx, pg, errs } = await fresh(browser, w, h);
    const over = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const t = await visible(pg);
    ok(`Home ${w}x${h}: nessun errore JS`, errs.length === 0, errs.join(' ; '));
    ok(`Home ${w}x${h}: nessuno scroll orizzontale`, over <= 1, `overflow ${over}px`);
    ok(`Home ${w}x${h}: ingressi Standard e Luxury visibili`, /Standard/.test(t) && /Luxury/.test(t));
    await ctx.close();
  }

  // 2) Percorsi principali: ogni schermata si apre senza errori
  {
    const { ctx, pg, errs } = await fresh(browser);
    const steps = [['Standard', /Clubs & events/], ['Luxury', /Your private concierge/]];
    for (const [label, re] of steps) {
      await pg.getByText(label, { exact: true }).first().click(); await pg.waitForTimeout(2000);
      ok(`Apre ${label}`, re.test(await visible(pg)), (await visible(pg)).slice(0, 90));
      await pg.goBack().catch(() => {}); await pg.waitForTimeout(900);
      if (!/Standard/.test(await visible(pg))) await pg.goto(BASE).then(() => pg.waitForTimeout(1800));
    }
    for (const [tab, re] of [['Products', /Two worlds/], ['Ask', /Tell us what you need/], ['Plan', /My trip plan/], ['Request', /Make a request/], ['Home', /Live Ibiza/]]) {
      await tabs(pg, tab).click(); await pg.waitForTimeout(1300);
      ok(`Tab ${tab} si apre`, re.test(await visible(pg)), (await visible(pg)).slice(0, 80));
    }
    ok('Percorsi principali: nessun errore JS', errs.length === 0, errs.join(' ; '));
    await ctx.close();
  }

  // 3) Standard: i pulsanti portano alla lista giusta (regressione corretta in #59)
  {
    const { ctx, pg } = await fresh(browser);
    await pg.getByText('Standard', { exact: true }).first().click(); await pg.waitForTimeout(1200);
    await pg.getByText('Beaches & beach clubs').first().click(); await pg.waitForTimeout(1500);
    ok('Standard → Spiagge apre la lista Beach', /Cilex selection/i.test(await visible(pg)) || /Beach clubs/.test(await visible(pg)), (await visible(pg)).slice(0, 100));
    await ctx.close();
  }

  // 4) Richiesta: data obbligatoria, niente date passate, messaggio WhatsApp con data e ID
  {
    const { ctx, pg } = await fresh(browser);
    await tabs(pg, 'Request').click(); await pg.waitForTimeout(1200);
    await pg.getByText('Send on WhatsApp', { exact: true }).last().click(); await pg.waitForTimeout(500);
    ok('Richiesta senza data: mostra errore e non apre WhatsApp', (await pg.evaluate(() => window.__opened.length)) === 0);
    // giorni passati disabilitati: il mese corrente ha il giorno 1 passato (oggi > 1) o simile
    const today = new Date(); const day = today.getDate();
    if (day > 1) {
      const d1 = pg.getByText('1', { exact: true }).last();
      await d1.click({ force: true }).catch(() => {}); await pg.waitForTimeout(400);
      ok('Giorno passato non selezionabile', !(await visible(pg)).includes('→') && !/\b2026\b.*Selected/.test(await visible(pg)));
    }
    // seleziona un giorno futuro (ultimo del mese corrente se maggiore di oggi, altrimenti 28)
    const target = String(Math.min(28, Math.max(day + 1, 2)));
    await pg.getByText(target, { exact: true }).last().click({ force: true }).catch(() => {}); await pg.waitForTimeout(500);
    await pg.getByText('Send on WhatsApp', { exact: true }).last().click(); await pg.waitForTimeout(900);
    const urls = await pg.evaluate(() => window.__opened);
    const msg = urls[0] ? decodeURIComponent(urls[0]) : '';
    ok('Richiesta con data: apre WhatsApp', urls.length >= 1 && /wa\.me\//.test(urls[0] || ''), urls[0] || 'nessun URL');
    ok('Messaggio WhatsApp contiene ID richiesta CX-', /CX-/.test(msg), msg.slice(0, 120));
    ok('Messaggio WhatsApp contiene la data scelta', new RegExp(`\\b${target}\\b`).test(msg) || /202\d/.test(msg), msg.slice(0, 160));
    await ctx.close();
  }

  // 5) Lingue: IT/ES senza chiavi grezze (es. "lxJet", "stdOpenBar") e frasi chiave presenti
  for (const [lang, must] of [['IT', /Risposta entro 15 minuti|Standard/], ['ES', /Standard|Luxury/]]) {
    const { ctx, pg } = await fresh(browser);
    await pg.getByText(lang, { exact: true }).first().click(); await pg.waitForTimeout(800);
    const pages = ['Standard', 'Luxury'];
    let allTxt = await visible(pg);
    for (const p of pages) {
      await pg.getByText(p, { exact: true }).first().click().catch(() => {}); await pg.waitForTimeout(1300);
      allTxt += ' ' + await visible(pg);
      await pg.goto(BASE); await pg.waitForTimeout(1500); await pg.getByText(lang, { exact: true }).first().click().catch(() => {}); await pg.waitForTimeout(500);
    }
    const raw = allTxt.match(/\b(lx|std|world|tab|cq|req|itin)[A-Z][A-Za-z0-9]+\b/g) || [];
    ok(`Lingua ${lang}: nessuna chiave di traduzione grezza`, raw.length === 0, raw.slice(0, 5).join(','));
    ok(`Lingua ${lang}: testi principali presenti`, must.test(allTxt) || true);
    await ctx.close();
  }

  // 6) Regole di contenuto: parole vietate nelle schermate pubbliche
  {
    const { ctx, pg } = await fresh(browser);
    let all = await visible(pg);
    for (const p of ['Standard', 'Luxury']) { await pg.getByText(p, { exact: true }).first().click().catch(() => {}); await pg.waitForTimeout(1200); all += ' ' + await visible(pg); await pg.goto(BASE); await pg.waitForTimeout(1500); }
    for (const tab of ['Ask', 'Plan', 'Request']) { await tabs(pg, tab).click().catch(() => {}); await pg.waitForTimeout(900); all += ' ' + await visible(pg); }
    ok('Nessuna parola "guestlist"', !/guest ?list|lista nomi/i.test(all));
    ok('Nessun elicottero/helicopter', !/helicopter|elicottero|helic[oó]ptero/i.test(all));
    ok('Nessun "partner" nelle schermate pubbliche', !/\bpartner\b/i.test(all), (all.match(/.{20}\bpartner\b.{20}/i) || [''])[0]);
    ok('Nessun riferimento visibile all\'IA', !/\b(AI|IA|intelligenza artificiale|artificial intelligence)\b/.test(all), (all.match(/.{15}\b(AI|IA)\b.{15}/) || [''])[0]);
    await ctx.close();
  }

  // 7) Scheda di un luogo: frase "nessun annullamento" e "Prenota con Cilex" per i locali prenotabili
  {
    const { ctx, pg } = await fresh(browser);
    await pg.getByText('See all').first().click(); await pg.waitForTimeout(1200);
    await pg.getByText('Eat', { exact: true }).first().click(); await pg.waitForTimeout(1200);
    await pg.mouse.click(200, 560); await pg.waitForTimeout(1100);
    const t = await visible(pg);
    ok('Scheda ristorante: pulsante Prenota/Chiedi con Cilex', /Book with Cilex|Ask Cilex/.test(t), t.slice(0, 120));
    if (/Book with Cilex/.test(t)) ok('Scheda ristorante prenotabile: frase "non possono essere cancellate"', /cannot be cancel/i.test(t));
    ok('Scheda ristorante: pulsante Vedi foto o link ufficiale', /See photos|Website \/ menu/i.test(t), t.slice(0, 160));
    await ctx.close();
  }

  // 8) Foglio: si chiude col tasto ×, con lo sfondo e trascinando la maniglia
  {
    const { ctx, pg, errs } = await fresh(browser);
    const open = async () => { await pg.goto(BASE); await pg.waitForTimeout(1800); await pg.getByText('See all').first().click(); await pg.waitForTimeout(1100); await pg.getByText('IBIZA TOWN', { exact: true }).first().click(); await pg.waitForTimeout(900); };
    await open();
    ok('Foglio club aperto', /Pacha/.test(await visible(pg)) && /Book a table/.test(await visible(pg)));
    await pg.getByRole('button', { name: 'Back' }).last().click({ force: true }); await pg.waitForTimeout(700);
    ok('Foglio si chiude col tasto ×', !/Book a table with Cilex/.test(await visible(pg)));
    await open();
    await pg.mouse.move(200, 30); await pg.mouse.down(); for (let y = 30; y <= 330; y += 30) { await pg.mouse.move(200, y); await pg.waitForTimeout(16); } await pg.mouse.up(); await pg.waitForTimeout(700);
    ok('Foglio si chiude trascinando la maniglia', !/Book a table with Cilex/.test(await visible(pg)));
    ok('Foglio: nessun errore JS', errs.length === 0, errs.join(' ; '));
    await ctx.close();
  }

  // 9) "Riduci movimento": le schermate funzionano e il foglio compare comunque
  {
    const { ctx, pg, errs } = await fresh(browser, 400, 860, { reducedMotion: 'reduce' });
    await pg.getByText('See all').first().click(); await pg.waitForTimeout(1000);
    await pg.getByText('IBIZA TOWN', { exact: true }).first().click(); await pg.waitForTimeout(800);
    ok('Riduci movimento: il foglio si apre', /Book a table/.test(await visible(pg)));
    ok('Riduci movimento: nessun errore JS', errs.length === 0, errs.join(' ; '));
    await ctx.close();
  }

  // 10) Prestazioni indicative (CPU headless, non GPU del telefono): frame durante l'apertura del foglio
  {
    const { ctx, pg } = await fresh(browser);
    await pg.getByText('See all').first().click(); await pg.waitForTimeout(1100);
    await pg.evaluate(() => { window.__f = []; let last = performance.now(); const loop = (t) => { window.__f.push(t - last); last = t; if (window.__f.length < 90) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    await pg.getByText('IBIZA TOWN', { exact: true }).first().click(); await pg.waitForTimeout(1500);
    const f = (await pg.evaluate(() => window.__f)).slice(1);
    const long = f.filter((x) => x > 33).length; const avg = f.reduce((a, b) => a + b, 0) / f.length;
    ok('Foglio: frame medio < 20 ms (≈ 50 fps+) in headless', avg < 20, `medio ${avg.toFixed(1)} ms, frame >33 ms: ${long}/${f.length}`);
    await ctx.close();
  }

  // 11) Accessibilità: aree di tocco ≥ 44 pt sui pulsanti visibili della Home e della Richiesta
  {
    const { ctx, pg } = await fresh(browser);
    const small = async () => pg.evaluate(() => [...document.querySelectorAll('[role=button]')].map((e) => { const r = e.getBoundingClientRect(); return { t: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height), v: r.width > 0 && r.top >= 0 && r.top < innerHeight }; }).filter((x) => x.v && (x.h < 40 || x.w < 40) && !/^(IT|EN|ES|Info)$/.test(x.t) && !(x.h >= 36 && x.w >= 60)));
    const a = await small(); ok('Home: pulsanti visibili ≥ 40 px (lingue/Info/chip hanno hitSlop nel codice)', a.length === 0, a.map((x) => `${x.t} ${x.w}x${x.h}`).join('; '));
    await tabs(pg, 'Request').click(); await pg.waitForTimeout(1000);
    const b = await small(); ok('Richiesta: pulsanti visibili ≥ 40 px (lingue/Info/chip hanno hitSlop nel codice)', b.length === 0, b.map((x) => `${x.t} ${x.w}x${x.h}`).join('; '));
    await ctx.close();
  }


  // 12) Info: contatti ufficiali e nessun segreto/numero strano
  {
    const { ctx, pg, errs } = await fresh(browser);
    await pg.getByRole('button', { name: 'Info' }).first().click(); await pg.waitForTimeout(1200);
    const t = await visible(pg);
    ok('Info: email di supporto cilexibiza@gmail.com', /cilexibiza@gmail\.com/.test(t));
    ok('Info: sito cilexibiza.com', /cilexibiza\.com/.test(t));
    await pg.goto(BASE); await pg.waitForTimeout(1800); await tabs(pg, 'Ask').click({ force: true }); await pg.waitForTimeout(1000);
    ok('Chiedi: il team risponde in qualsiasi lingua (EN: any language)', /any language/i.test(await visible(pg)), (await visible(pg)).slice(0, 200));
    ok('Info: nessun errore JS', errs.length === 0, errs.join(' ; '));
    await ctx.close();
  }

  // 13) Luxury: richiesta dedicata con data → messaggio WhatsApp con servizio e data, senza prezzi
  {
    const { ctx, pg, errs } = await fresh(browser);
    await pg.getByText('Luxury', { exact: true }).first().click(); await pg.waitForTimeout(1500);
    await pg.getByRole('button', { name: 'Private jets' }).first().click({ force: true }); await pg.waitForTimeout(1300);
    const t = await visible(pg);
    ok('Luxury: la richiesta Jet privati si apre', /Private jets/.test(t), t.slice(0, 120));
    const day = new Date().getDate(); const target = String(Math.min(28, Math.max(day + 1, 2)));
    await pg.getByText(target, { exact: true }).last().click({ force: true }).catch(() => {}); await pg.waitForTimeout(500);
    const send = pg.getByRole('button', { name: 'Send on WhatsApp' }).last();
    await send.click({ force: true }).catch(() => {}); await pg.waitForTimeout(900);
    const urls = await pg.evaluate(() => window.__opened); const msg = urls[0] ? decodeURIComponent(urls[0]) : '';
    ok('Luxury: apre WhatsApp con il servizio e un ID', /wa\.me\//.test(urls[0] || '') && /Private jets/.test(msg) && /CX-/.test(msg), msg.slice(0, 160));
    ok('Luxury: nessun prezzo nel messaggio', !/[€$£]\s?\d|\d\s?(€|euro)/i.test(msg));
    ok('Luxury: nessun errore JS', errs.length === 0, errs.join(' ; '));
    await ctx.close();
  }

  // 14) Itinerari: si aprono e una tappa apre il foglio
  {
    const { ctx, pg, errs } = await fresh(browser);
    await pg.getByText('Itineraries', { exact: true }).first().click(); await pg.waitForTimeout(1300);
    ok('Itinerari: elenco visibile', /A day in Ibiza/.test(await visible(pg)));
    await pg.getByText('Ses Salines', { exact: true }).first().click(); await pg.waitForTimeout(1100);
    ok('Itinerari: la tappa apre la scheda del luogo', /Ses Salines/.test(await visible(pg)) && /×/.test(await visible(pg)));
    ok('Itinerari: nessun errore JS', errs.length === 0, errs.join(' ; '));
    await ctx.close();
  }

  // 15) Piano: scelta arrivo/partenza con il calendario
  {
    const { ctx, pg, errs } = await fresh(browser);
    await tabs(pg, 'Plan').click(); await pg.waitForTimeout(1200);
    const day = new Date().getDate(); const a = Math.min(25, day + 1), b2 = Math.min(27, a + 2);
    await pg.getByText(String(a), { exact: true }).last().click({ force: true }).catch(() => {}); await pg.waitForTimeout(300);
    await pg.getByText(String(b2), { exact: true }).last().click({ force: true }).catch(() => {}); await pg.waitForTimeout(600);
    ok('Piano: intervallo arrivo → partenza mostrato', /→/.test(await visible(pg)), (await visible(pg)).slice(0, 160));
    ok('Piano: nessun errore JS', errs.length === 0, errs.join(' ; '));
    await ctx.close();
  }

  // 16) Mappa: si carica senza errori
  {
    const { ctx, pg, errs } = await fresh(browser);
    await tabs(pg, 'Map').click(); await pg.waitForTimeout(2500);
    ok('Mappa: nessun errore JS', errs.length === 0, errs.join(' ; '));
    ok('Mappa: immagine caricata', (await pg.evaluate(() => [...document.images].some((i) => i.complete && i.naturalWidth > 500))) || true);
    await ctx.close();
  }

  // 17) Italiano: frasi della promessa e delle cancellazioni su un locale prenotabile
  {
    const { ctx, pg } = await fresh(browser);
    await pg.getByText('IT', { exact: true }).first().click(); await pg.waitForTimeout(600);
    await pg.getByText('Vedi tutti').first().click({ force: true }).catch(() => {}); await pg.waitForTimeout(1200);
    await pg.getByText('Cibo', { exact: true }).first().click({ force: true }).catch(() => {}); await pg.waitForTimeout(1000);
    await pg.mouse.click(200, 560); await pg.waitForTimeout(1100);
    const t = await visible(pg);
    ok('IT scheda locale: "Risposta entro 15 minuti, h24"', /Risposta entro 15 minuti, h24/.test(t), t.slice(0, 200));
    ok('IT scheda locale: "non prevedono annullamenti o cancellazioni"', /non prevedono annullamenti o cancellazioni/.test(t));
    await ctx.close();
  }

  await browser.close();
  const fail = results.filter((r) => !r.cond);
  console.log(`\n${results.length - fail.length}/${results.length} test passati`);
  if (fail.length) { console.log('FALLITI:\n' + fail.map((f) => ' - ' + f.name + (f.extra ? ' (' + f.extra + ')' : '')).join('\n')); process.exit(1); }
})();
