'use strict';

/* ============================================================
   OZNÁMENÍ / AKTUALITY: proužek nahoře řízený Google tabulkou
   ============================================================

   Tabulka má sloupce:  zprava | zobrazit | barva
     - zprava   = text, který se ukáže nahoře
     - zobrazit = "ano" (ukázat) nebo "ne" (schovat)
     - barva    = cervena | hneda | zelena
                  (funguje i s diakritikou: červená / hnědá / zelená;
                   prázdné = cervena)

   DVA ZDROJE DAT (zkouší se v tomto pořadí):
   1) GVIZ  = načítá skoro OKAMŽITĚ. Vyžaduje, aby tabulka byla sdílená
      "Kdokoli, kdo má odkaz → Čtenář" (Sdílet → Obecný přístup).
   2) CSV   = publikované "Publikovat na web". Funguje vždy, ale Google
      ho aktualizuje s cache ~5 minut.

   Když GVIZ není dostupný (tabulka není sdílená), kód se sám vrátí k CSV.
   Když je vše prázdné, chybné nebo zobrazit=ne, proužek se neukáže a web
   funguje dál úplně stejně.
   ============================================================ */

// 1) Publikované CSV (Soubor → Sdílet → Publikovat na web → list → CSV):
const AKTUALITY_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTBexlwOA-vUHW_laMQufRS7ZjuwMjIBY7SC7zuuRFGfbFixd4QqADD9MiMk7fgr8oX-LmrQKWKzzqP/pub?gid=180310019&single=true&output=csv';

// 2) GVIZ (živé, near-instant): nech prázdné, pokud nechceš / tabulka není sdílená.
//    Formát: https://docs.google.com/spreadsheets/d/{ID_TABULKY}/gviz/tq?tqx=out:csv&gid={GID}
const AKTUALITY_GVIZ_URL = 'https://docs.google.com/spreadsheets/d/1QJFMDKv_EkArykYS5bOcNyhOSHIWaatndyEyHLLigVg/gviz/tq?tqx=out:csv&gid=180310019';

(function () {
  const SOURCES = [AKTUALITY_GVIZ_URL, AKTUALITY_CSV_URL].filter(Boolean);
  if (!SOURCES.length) return;

  tryNext(0);

  function tryNext(i) {
    if (i >= SOURCES.length) return;
    const sep = SOURCES[i].indexOf('?') >= 0 ? '&' : '?';
    fetch(SOURCES[i] + sep + '_=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.text() : Promise.reject(r.status); })
      .then(function (csv) {
        if (!render(csv)) { tryNext(i + 1); } // nevalidní zdroj → zkus další
      })
      .catch(function () { tryNext(i + 1); });
  }

  // Vrátí true, pokud je zdroj platná tabulka (i když se nemá nic zobrazit).
  // Vrátí false, pokud to není naše tabulka (např. HTML z nedostupného gviz) → fallback.
  function render(csv) {
    const rows = parseCSV(csv);
    if (rows.length < 2) return false;

    const header = rows[0].map(norm);
    const iZprava = header.indexOf('zprava');
    const iZobrazit = header.indexOf('zobrazit');
    const iBarva = header.indexOf('barva');
    if (iZprava < 0) return false;

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const zprava = (row[iZprava] || '').trim();
      const zobrazit = norm(iZobrazit >= 0 ? (row[iZobrazit] || '') : 'ano');
      const barva = norm(iBarva >= 0 ? (row[iBarva] || '') : '');
      if (jeDocasneSkryta(zprava)) continue;
      if (zprava && ['ano', 'yes', '1', 'true', 'x'].indexOf(zobrazit) !== -1) {
        showBanner(zprava, barva);
        return true;
      }
    }
    return true; // tabulka platná, jen se nic nezobrazuje (zobrazit=ne) → NEfallbackuj
  }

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

  // Dočasně skryto 1. 12. 2026 (Matěj): zpráva o zavření salonu 3.11. až 23.11. už neplatí,
  // v tabulce ale pořád svítí zobrazit=ano. Skrývá jen tuhle jednu zprávu, každá jiná se ukáže.
  // Až se zpráva v tabulce změní nebo dostane zobrazit=ne, tahle funkce se může smazat.
  function jeDocasneSkryta(text) {
    const t = norm(text).replace(/\s+/g, '');
    return t.indexOf('3.11.') !== -1 && t.indexOf('23.11.') !== -1 && t.indexOf('zavreno') !== -1;
  }

  // malá → bez diakritiky → oříznuté mezery (aby fungovalo "Červená", "ANO" apod.)
  function norm(s) {
    return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  /* Minimální, ale korektní CSV parser: zvládá uvozovky i čárky uvnitř textu */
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
