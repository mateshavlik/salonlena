'use strict';

/* ============================================================
   OZNÁMENÍ / AKTUALITY — proužek nahoře řízený Google tabulkou
   ============================================================

   JAK NAPOJIT TABULKU (jednorázově):
   1) V Google tabulce: Soubor → Sdílet → Publikovat na web
   2) Vlevo vyber list "salon-lena-aktuality", vpravo formát "Hodnoty
      oddělené čárkami (.csv)" → Publikovat
   3) Zkopíruj vygenerovanou adresu (končí na ...output=csv)
   4) Vlož ji níže do AKTUALITY_CSV_URL (mezi uvozovky)

   Tabulka má sloupce:  zprava | zobrazit | barva
     - zprava   = text, který se ukáže nahoře
     - zobrazit = "ano" (ukázat) nebo "ne" (schovat)
     - barva    = cervena | hneda | zelena  (prázdné = cervena)

   Když je URL prázdné, chybné nebo zobrazit=ne, proužek se prostě
   neukáže a web funguje dál úplně stejně.
   ============================================================ */

const AKTUALITY_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTBexlwOA-vUHW_laMQufRS7ZjuwMjIBY7SC7zuuRFGfbFixd4QqADD9MiMk7fgr8oX-LmrQKWKzzqP/pub?gid=180310019&single=true&output=csv';

(function () {
  if (!AKTUALITY_CSV_URL) return;

  fetch(AKTUALITY_CSV_URL, { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.text() : Promise.reject(r.status); })
    .then(function (csv) {
      const rows = parseCSV(csv);
      if (rows.length < 2) return;

      const header = rows[0].map(function (h) { return h.trim().toLowerCase(); });
      const iZprava = header.indexOf('zprava');
      const iZobrazit = header.indexOf('zobrazit');
      const iBarva = header.indexOf('barva');
      if (iZprava < 0) return;

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        const zprava = (row[iZprava] || '').trim();
        const zobrazit = (iZobrazit >= 0 ? (row[iZobrazit] || '') : 'ano').trim().toLowerCase();
        const barva = (iBarva >= 0 ? (row[iBarva] || '') : '').trim().toLowerCase();
        const zobrazitOK = ['ano', 'yes', '1', 'true', 'x'].indexOf(zobrazit) !== -1;
        if (zprava && zobrazitOK) {
          showBanner(zprava, barva);
          return;
        }
      }
    })
    .catch(function () { /* tiše — web běží dál bez proužku */ });

  function showBanner(text, barva) {
    const barvaOK = ['cervena', 'hneda', 'zelena'].indexOf(barva) !== -1 ? barva : 'cervena';

    const bar = document.createElement('div');
    bar.className = 'site-banner site-banner--' + barvaOK;
    bar.setAttribute('role', 'status');

    const inner = document.createElement('div');
    inner.className = 'site-banner__inner container';

    const span = document.createElement('span');
    span.className = 'site-banner__text';
    span.textContent = text; // textContent = bezpečné, žádné vkládání HTML

    inner.appendChild(span);
    bar.appendChild(inner);
    document.body.prepend(bar);
    document.documentElement.classList.add('has-banner');

    const setH = function () {
      document.documentElement.style.setProperty('--banner-h', bar.offsetHeight + 'px');
    };
    // Měř až po ustálení layoutu i webfontů, jinak by výška mohla být špatná
    requestAnimationFrame(setH);
    window.addEventListener('resize', setH, { passive: true });
    window.addEventListener('load', setH);
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(setH); }
  }

  /* Minimální, ale korektní CSV parser — zvládá uvozovky i čárky uvnitř textu */
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else { inQuotes = false; }
        } else { field += c; }
      } else {
        if (c === '"') { inQuotes = true; }
        else if (c === ',') { row.push(field); field = ''; }
        else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
        else if (c === '\r') { /* ignoruj */ }
        else { field += c; }
      }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x !== ''; }); });
  }
})();
