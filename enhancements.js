'use strict';
/* ==========================================================================
   Mi Cartera iPhone 3.6.0 — Mejoras funcionales y experiencia de usuario
   - Tema configurable (Oscuro / Claro / Automático)
   - WhatsApp y compartir recibos / estado de cuenta nativo iOS
   - Simulador / Calculadora de créditos con precarga a "Nuevo crédito"
   - Filtros rápidos en Clientes y ordenamiento en Créditos
   - Exportación CSV (Excel / Numbers) de Créditos, Abonos y Caja
   - KPIs de salud de cartera en Gráficos y monitor de cuota en Ajustes
   No altera claves financieras de localStorage ni el formato de respaldos.
   ========================================================================== */
(function () {
  const THEME_KEY = 'micartera.ui.theme.v1';
  const VERSION_LABEL = '3.6.1';
  const SAFARI_QUOTA_BYTES = 5 * 1024 * 1024; // ~5 MB límite típico en Safari

  let clientFilter = 'all'; // all | active | late | clear
  let loanSort = 'recent';  // recent | balance | overdue | alpha

  /* ------------------------------------------------------------------------
     1. Gestión de Tema (Oscuro / Claro / Automático)
     ------------------------------------------------------------------------ */
  function getThemePref() {
    try {
      const v = localStorage.getItem(THEME_KEY);
      return v === 'light' || v === 'auto' || v === 'dark' ? v : 'dark';
    } catch (_) {
      return 'dark';
    }
  }

  function resolveTheme(pref) {
    if (pref === 'auto') {
      const prefersLight =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: light)').matches;
      return prefersLight ? 'light' : 'dark';
    }
    return pref === 'light' ? 'light' : 'dark';
  }

  function applyTheme(pref) {
    const mode = pref || getThemePref();
    const resolved = resolveTheme(mode);
    document.documentElement.dataset.theme = resolved;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'light' ? '#f3f6f4' : '#0b1220');
    }
  }

  function setTheme(pref) {
    try {
      localStorage.setItem(THEME_KEY, pref);
    } catch (_) {}
    applyTheme(pref);
    if (typeof renderSettings === 'function' && $('#settings')?.classList.contains('active')) {
      renderSettings();
    }
    const labels = { dark: 'Tema oscuro', light: 'Tema claro', auto: 'Tema automático' };
    notify(`${labels[pref] || 'Tema'} activado`);
  }

  applyTheme();
  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onMqChange = () => {
      if (getThemePref() === 'auto') applyTheme('auto');
    };
    if (mq.addEventListener) mq.addEventListener('change', onMqChange);
  }

  /* ------------------------------------------------------------------------
     2. Utilidades de teléfono, WhatsApp y compartir recibos
     ------------------------------------------------------------------------ */
  function cleanPhone(raw) {
    return String(raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  }

  function buildLoanSummaryText(l) {
    const c = client(l.clientId);
    const totalAmt = total(l);
    const paidAmt = paid(l.id);
    const balAmt = balance(l);
    const lateAmt = overdueAmount(l);
    const ps = data.payments
      .filter((p) => p.loanId === l.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const lastPay = ps[0];
    const lines = [
      `📋 *Estado de cuenta — Mi Cartera*`,
      `Cliente: ${c?.name || 'Cliente'}`,
      `Crédito: ${l.title || 'Crédito'}`,
      `Inicio: ${fmtDate(l.startDate)}`,
      `Total a pagar: ${money(totalAmt)}`,
      `Pagado: ${money(paidAmt)}`,
      `Saldo pendiente: *${money(balAmt)}*`,
    ];
    if (lateAmt > 0.005) {
      lines.push(`Atraso actual: ${money(lateAmt)}`);
    } else if (balAmt <= 0.005) {
      lines.push(`Estado: ✅ Pagado`);
    } else {
      lines.push(`Estado: Al día`);
    }
    if (lastPay) {
      lines.push(`Último abono: ${money(lastPay.amount)} (${fmtDate(lastPay.date)})`);
    }
    lines.push(`Fecha del resumen: ${fmtDate(today())}`);
    return lines.join('\n');
  }

  function buildLastPaymentReceiptText(l) {
    const c = client(l.clientId);
    const ps = data.payments
      .filter((p) => p.loanId === l.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const lastPay = ps[0];
    if (!lastPay) return buildLoanSummaryText(l);
    const lines = [
      `🧾 *Comprobante de abono — Mi Cartera*`,
      `Cliente: ${c?.name || 'Cliente'}`,
      `Crédito: ${l.title || 'Crédito'}`,
      `Fecha del abono: ${fmtDate(lastPay.date)}`,
      `Monto recibido: *${money(lastPay.amount)}*`,
      `Saldo restante: ${money(balance(l))}`,
    ];
    if (lastPay.notes) lines.push(`Nota: ${lastPay.notes}`);
    return lines.join('\n');
  }

  function openWhatsApp(phone, text) {
    const digits = cleanPhone(phone);
    const encoded = encodeURIComponent(text || '');
    const url = digits
      ? `https://wa.me/${digits}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function shareOrCopyText(title, text) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        notify('Resumen copiado al portapapeles');
        return;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      notify('Resumen copiado al portapapeles');
    } catch (_) {
      notify('No se pudo copiar automáticamente');
    } finally {
      ta.remove();
    }
  }

  /* ------------------------------------------------------------------------
     3. Exportación CSV compatible con Excel y Apple Numbers (UTF-8 BOM)
     ------------------------------------------------------------------------ */
  function csvCell(val) {
    const str = String(val ?? '');
    if (/[",\n\r;]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [
      headers.map(csvCell).join(','),
      ...rows.map((r) => r.map(csvCell).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 300);
    notify(`Archivo ${filename} generado`);
  }

  function exportCsv(kind) {
    const stamp = today();
    if (kind === 'loans') {
      const headers = [
        'Cliente',
        'Teléfono',
        'Crédito',
        'Fecha inicio',
        'Frecuencia',
        'Cuotas',
        'Capital',
        'Interés %',
        'Total a pagar',
        'Pagado',
        'Saldo',
        'Atraso',
        'Estado',
      ];
      const rows = data.loans.map((l) => {
        const c = client(l.clientId);
        const bal = balance(l);
        const late = overdueAmount(l);
        const status =
          typeof isClavo === 'function' && isClavo(l)
            ? 'Clavo'
            : bal <= 0.005
            ? 'Pagado'
            : late > 0.005
            ? 'En mora'
            : 'Al día';
        return [
          c?.name || '',
          c?.phone || '',
          l.title || 'Crédito',
          l.startDate || '',
          l.frequency || 'daily',
          l.count || 0,
          Number(l.principal || 0).toFixed(2),
          Number(l.interest || 0).toFixed(2),
          total(l).toFixed(2),
          paid(l.id).toFixed(2),
          bal.toFixed(2),
          late.toFixed(2),
          status,
        ];
      });
      downloadCsv(`micartera-creditos-${stamp}.csv`, headers, rows);
      return;
    }

    if (kind === 'payments') {
      const headers = ['Fecha', 'Cliente', 'Crédito', 'Monto', 'Nota'];
      const rows = [...data.payments]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((p) => {
          const l = loan(p.loanId);
          const c = l ? client(l.clientId) : null;
          return [
            p.date || '',
            c?.name || '',
            l?.title || '',
            Number(p.amount || 0).toFixed(2),
            p.notes || '',
          ];
        });
      downloadCsv(`micartera-abonos-${stamp}.csv`, headers, rows);
      return;
    }

    if (kind === 'cash') {
      const headers = ['Fecha', 'Tipo', 'Concepto', 'Monto', 'Nota'];
      const rows = [...(data.movements || [])]
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
        .map((m) => [
          m.date || '',
          m.type || '',
          m.title || m.category || '',
          Number(m.amount || 0).toFixed(2),
          m.notes || '',
        ]);
      downloadCsv(`micartera-caja-${stamp}.csv`, headers, rows);
    }
  }

  /* ------------------------------------------------------------------------
     4. Calculadora / Simulador interactivo de créditos
     ------------------------------------------------------------------------ */
  function estimateEndDate(startStr, count, freq) {
    const dt = parseDate(startStr || today());
    const n = Math.max(1, parseInt(count, 10) || 1);
    const step = Math.max(0, n - 1);
    if (freq === 'daily') dt.setDate(dt.getDate() + step);
    else if (freq === 'weekly') dt.setDate(dt.getDate() + step * 7);
    else if (freq === 'fortnightly') dt.setDate(dt.getDate() + step * 14);
    else if (freq === 'monthly') dt.setMonth(dt.getMonth() + step);
    else dt.setDate(dt.getDate() + step);
    return dateInput(dt);
  }

  function openLoanCalculator() {
    openModal(
      'Simulador de crédito',
      `<form id="mcCalcForm" class="form">
        <div class="field">
          <label for="calcPrincipal">Capital a prestar</label>
          <input id="calcPrincipal" type="number" inputmode="decimal" min="1" step="any" value="1000">
        </div>
        <div class="mc-calc-grid">
          <div class="field" style="margin:0">
            <label for="calcInterest">Interés fijo (%)</label>
            <input id="calcInterest" type="number" inputmode="decimal" min="0" step="any" value="20">
          </div>
          <div class="field" style="margin:0">
            <label for="calcCount">Cantidad de cuotas</label>
            <input id="calcCount" type="number" inputmode="numeric" min="1" max="365" step="1" value="20">
          </div>
        </div>
        <div class="mc-calc-grid">
          <div class="field" style="margin:0">
            <label for="calcFreq">Frecuencia</label>
            <select id="calcFreq">
              <option value="daily" selected>Diaria</option>
              <option value="weekly">Semanal</option>
              <option value="fortnightly">Quincenal</option>
              <option value="monthly">Mensual</option>
            </select>
          </div>
          <div class="field" style="margin:0">
            <label for="calcStart">Fecha inicio</label>
            <input id="calcStart" type="date" value="${today()}">
          </div>
        </div>
        <div class="mc-calc-grid" id="mcCalcPreview">
          <div class="mc-calc-card highlight"><small>Cuota estimada</small><div class="mc-calc-val" id="outInstallment">—</div></div>
          <div class="mc-calc-card highlight"><small>Total a pagar</small><div class="mc-calc-val" id="outTotal">—</div></div>
          <div class="mc-calc-card"><small>Ganancia (interés)</small><div class="mc-calc-val" id="outGain">—</div></div>
          <div class="mc-calc-card"><small>Fin estimado</small><div class="mc-calc-val" id="outEnd">—</div></div>
        </div>
        <div class="stickyactions">
          <button type="button" class="btn primary" id="mcCalcCreateBtn">Crear crédito con estos datos</button>
          <button type="button" class="btn secondary" id="mcCalcShareBtn">Compartir simulación</button>
        </div>
      </form>`,
      'Cerrar',
      null
    );

    const update = () => {
      const principal = Math.max(0, Number($('#calcPrincipal')?.value) || 0);
      const interest = Math.max(0, Number($('#calcInterest')?.value) || 0);
      const count = Math.max(1, parseInt($('#calcCount')?.value, 10) || 1);
      const freq = $('#calcFreq')?.value || 'daily';
      const startDate = $('#calcStart')?.value || today();
      const gain = round((principal * interest) / 100);
      const totalPay = round(principal + gain);
      const perQuota = round(totalPay / count);
      const endDate = estimateEndDate(startDate, count, freq);

      if ($('#outInstallment')) $('#outInstallment').textContent = money(perQuota);
      if ($('#outTotal')) $('#outTotal').textContent = money(totalPay);
      if ($('#outGain')) $('#outGain').textContent = money(gain);
      if ($('#outEnd')) $('#outEnd').textContent = fmtDate(endDate);
      return { principal, interest, count, freq, startDate, gain, totalPay, perQuota, endDate };
    };

    ['calcPrincipal', 'calcInterest', 'calcCount', 'calcFreq', 'calcStart'].forEach((fid) => {
      const el = $('#' + fid);
      if (el) {
        el.addEventListener('input', update);
        el.addEventListener('change', update);
      }
    });
    update();

    $('#mcCalcCreateBtn')?.addEventListener('click', () => {
      const vals = update();
      closeModal();
      if (!data.clients.length) {
        notify('Primero registra un cliente');
        addClient();
        return;
      }
      addLoan();
      // Rellenar el formulario del nuevo crédito recién abierto
      setTimeout(() => {
        const form = $('#activeForm');
        if (!form) return;
        const setVal = (name, value) => {
          const inp = form.querySelector(`[name="${name}"]`);
          if (inp) {
            inp.value = String(value);
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            inp.dispatchEvent(new Event('change', { bubbles: true }));
          }
        };
        setVal('principal', vals.principal);
        setVal('interest', vals.interest);
        setVal('count', vals.count);
        setVal('frequency', vals.freq);
        setVal('startDate', vals.startDate);
      }, 40);
    });

    $('#mcCalcShareBtn')?.addEventListener('click', () => {
      const v = update();
      const freqNames = {
        daily: 'Diaria',
        weekly: 'Semanal',
        fortnightly: 'Quincenal',
        monthly: 'Mensual',
      };
      const text = [
        '🧮 *Simulación de crédito — Mi Cartera*',
        `Capital: ${money(v.principal)}`,
        `Interés: ${v.interest}% (${money(v.gain)})`,
        `Cuotas: ${v.count} (${freqNames[v.freq] || v.freq})`,
        `Valor por cuota: *${money(v.perQuota)}*`,
        `Total a pagar: *${money(v.totalPay)}*`,
        `Inicio: ${fmtDate(v.startDate)} · Fin est.: ${fmtDate(v.endDate)}`,
      ].join('\n');
      shareOrCopyText('Simulación de crédito', text);
    });
  }

  /* ------------------------------------------------------------------------
     5. Monitor de almacenamiento local (cuota Safari)
     ------------------------------------------------------------------------ */
  function storageDiagnostics() {
    let totalBytes = 0;
    let keysCount = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('micartera')) continue;
        const v = localStorage.getItem(k) || '';
        totalBytes += (k.length + v.length) * 2; // UTF-16 aproximado en navegador
        keysCount += 1;
      }
    } catch (_) {}
    const kb = Math.round(totalBytes / 1024);
    const pct = Math.min(100, Math.round((totalBytes / SAFARI_QUOTA_BYTES) * 100));
    const level = pct >= 80 ? 'bad' : pct >= 55 ? 'warn' : 'good';
    return { totalBytes, kb, pct, level, keysCount };
  }

  /* ------------------------------------------------------------------------
     6. Hooks no invasivos sobre vistas y modales existentes
     ------------------------------------------------------------------------ */

  // 6a. Clientes: filtros rápidos (Todos / Con deuda / En mora / Sin deuda)
  const origRenderClients = renderClients;
  renderClients = function () {
    origRenderClients();
    const root = $('#clients');
    if (!root) return;

    const search = root.querySelector('#clientSearch');
    const q = (search?.value || '').trim().toLowerCase();

    // Calcular estado por cliente
    const clientStatus = new Map();
    for (const c of data.clients) {
      const ls = data.loans.filter((l) => l.clientId === c.id);
      const hasDebt = ls.some((l) => balance(l) > 0.005);
      const hasLate = ls.some((l) => overdueAmount(l) > 0.005);
      clientStatus.set(c.id, { hasDebt, hasLate });
    }

    const counts = { all: data.clients.length, active: 0, late: 0, clear: 0 };
    for (const st of clientStatus.values()) {
      if (st.hasDebt) counts.active++;
      else counts.clear++;
      if (st.hasLate) counts.late++;
    }

    const filterHtml = `<div class="mc-filter-bar" role="group" aria-label="Filtrar clientes">
      <button type="button" class="chip ${clientFilter === 'all' ? 'active' : ''}" data-action="mc-client-filter:all">Todos (${counts.all})</button>
      <button type="button" class="chip ${clientFilter === 'active' ? 'active' : ''}" data-action="mc-client-filter:active">Con deuda (${counts.active})</button>
      <button type="button" class="chip ${clientFilter === 'late' ? 'active' : ''}" data-action="mc-client-filter:late">En mora (${counts.late})</button>
      <button type="button" class="chip ${clientFilter === 'clear' ? 'active' : ''}" data-action="mc-client-filter:clear">Sin deuda (${counts.clear})</button>
    </div>`;

    if (search) {
      search.insertAdjacentHTML('afterend', filterHtml);
    }

    if (clientFilter !== 'all') {
      const filtered = data.clients
        .filter((c) => {
          const matchQ = `${c.name} ${c.phone || ''} ${c.document || ''}`
            .toLowerCase()
            .includes(q);
          if (!matchQ) return false;
          const st = clientStatus.get(c.id);
          if (clientFilter === 'active') return st.hasDebt;
          if (clientFilter === 'late') return st.hasLate;
          if (clientFilter === 'clear') return !st.hasDebt;
          return true;
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      // Reemplazar solo las tarjetas renderizadas después de la barra de filtros
      const bar = root.querySelector('.mc-filter-bar');
      if (bar) {
        let next = bar.nextSibling;
        while (next) {
          const toRemove = next;
          next = next.nextSibling;
          toRemove.remove();
        }
        bar.insertAdjacentHTML(
          'afterend',
          filtered.length
            ? filtered.map(cardClient).join('')
            : empty('Sin clientes en este filtro', 'Cambia el filtro o registra un nuevo cliente.')
        );
      }
    }
  };

  // 6b. Créditos: barra de ordenamiento rápido y acceso directo al Simulador
  const origRenderLoans = renderLoans;
  renderLoans = function () {
    origRenderLoans();
    const root = $('#loans');
    if (!root) return;

    const search = root.querySelector('#loanSearch');
    const sortBar = `<div class="mc-sort-row">
      <select id="mcLoanSort" class="mc-sort-select" aria-label="Ordenar créditos">
        <option value="recent" ${loanSort === 'recent' ? 'selected' : ''}>Orden: Más recientes</option>
        <option value="balance" ${loanSort === 'balance' ? 'selected' : ''}>Orden: Mayor saldo pendiente</option>
        <option value="overdue" ${loanSort === 'overdue' ? 'selected' : ''}>Orden: Mayor atraso</option>
        <option value="alpha" ${loanSort === 'alpha' ? 'selected' : ''}>Orden: Cliente (A–Z)</option>
      </select>
      <button type="button" class="btn secondary" data-action="mc-open-calc">🧮 Simular</button>
    </div>`;

    if (search) {
      search.insertAdjacentHTML('afterend', sortBar);
    }

    const selectEl = root.querySelector('#mcLoanSort');
    if (selectEl) {
      selectEl.addEventListener('change', (e) => {
        loanSort = e.target.value;
        renderLoans();
      });
    }

    if (loanSort !== 'recent') {
      const cards = Array.from(root.querySelectorAll('article.card'));
      if (cards.length > 1) {
        const parent = cards[0].parentNode;
        const getLoanId = (el) => {
          const btnEl = el.querySelector('[data-action^="loan-detail:"],[data-action^="pay:"]');
          if (!btnEl) return '';
          const act = btnEl.getAttribute('data-action') || '';
          return act.slice(act.indexOf(':') + 1);
        };
        const scored = cards.map((card) => {
          const l = loan(getLoanId(card));
          const c = l ? client(l.clientId) : null;
          return {
            card,
            bal: l ? balance(l) : 0,
            late: l ? overdueAmount(l) : 0,
            name: (c?.name || '').toLowerCase(),
          };
        });
        scored.sort((a, b) => {
          if (loanSort === 'balance') return b.bal - a.bal;
          if (loanSort === 'overdue') return b.late - a.late || b.bal - a.bal;
          if (loanSort === 'alpha') return a.name.localeCompare(b.name);
          return 0;
        });
        scored.forEach((item) => parent.appendChild(item.card));
      }
    }
  };

  // 6c. Detalle de cliente: botones rápidos de WhatsApp y Llamar
  const origDetailClient = detailClient;
  detailClient = function (cid) {
    origDetailClient(cid);
    const c = client(cid);
    const body = $('#modalRoot .modalbody') || $('#modalRoot .modal');
    if (!c || !body) return;
    const digits = cleanPhone(c.phone);
    if (!digits) return;
    const grid = body.querySelector('.detailgrid');
    if (!grid) return;
    grid.insertAdjacentHTML(
      'afterend',
      `<div class="mc-share-bar">
        <button type="button" class="btn mc-btn-wa" data-action="mc-wa-client:${esc(cid)}">💬 WhatsApp</button>
        <a class="btn mc-btn-call" href="tel:${esc(c.phone)}" style="text-align:center;text-decoration:none;display:inline-flex;align-items:center;justify-content:center">📞 Llamar</a>
      </div>`
    );
  };

  // 6d. Detalle de crédito: WhatsApp estado de cuenta, recibo último abono y compartir
  const origDetailLoan = detailLoan;
  detailLoan = function (lid) {
    origDetailLoan(lid);
    const l = loan(lid);
    const body = $('#modalRoot .modalbody') || $('#modalRoot .modal');
    if (!l || !body) return;
    const hasPayments = data.payments.some((p) => p.loanId === lid);
    const grid = body.querySelector('.detailgrid');
    if (!grid) return;
    grid.insertAdjacentHTML(
      'afterend',
      `<div class="mc-share-bar ${hasPayments ? 'three-col' : ''}">
        <button type="button" class="btn mc-btn-wa" data-action="mc-wa-loan:${esc(lid)}">💬 Estado WhatsApp</button>
        ${
          hasPayments
            ? `<button type="button" class="btn secondary" data-action="mc-wa-receipt:${esc(lid)}">🧾 Último abono</button>`
            : ''
        }
        <button type="button" class="btn secondary" data-action="mc-share-loan:${esc(lid)}">↥ Compartir</button>
      </div>`
    );
  };

  // 6e. Menú rápido (+): añadir Simulador y Exportar CSV
  const origOpenQuickMenu = openQuickMenu;
  openQuickMenu = function () {
    origOpenQuickMenu();
    const list = $('#modalRoot .menu-list');
    if (!list) return;
    list.insertAdjacentHTML(
      'beforeend',
      `${btn('🧮 Simular crédito', 'mc-open-calc', 'menu-choice')}
       ${btn('📊 Exportar créditos (CSV)', 'mc-csv:loans', 'menu-choice')}`
    );
  };

  // 6f. Gráficos: KPIs de salud de cartera + exportación rápida
  const origRenderCharts = renderCharts;
  renderCharts = function () {
    origRenderCharts();
    const root = $('#charts');
    if (!root) return;

    const allLoans = typeof normalLoans === 'function' ? normalLoans() : data.loans;
    const activeLoans = allLoans.filter((l) => balance(l) > 0.005);
    const totalIssued = allLoans.reduce((s, l) => s + total(l), 0);
    const totalCollected = allLoans.reduce((s, l) => s + paid(l.id), 0);
    const totalBalance = activeLoans.reduce((s, l) => s + balance(l), 0);
    const totalOverdue = activeLoans.reduce((s, l) => s + overdueAmount(l), 0);
    const projectedInterest = activeLoans.reduce(
      (s, l) => s + Math.max(0, total(l) - Number(l.principal || 0)),
      0
    );
    const recoveryPct = totalIssued > 0 ? Math.round((totalCollected / totalIssued) * 100) : 0;
    const overduePct = totalBalance > 0 ? Math.round((totalOverdue / totalBalance) * 100) : 0;
    const avgTicket = allLoans.length ? round(allLoans.reduce((s, l) => s + Number(l.principal || 0), 0) / allLoans.length) : 0;

    const overdueClass = overduePct >= 25 ? 'bad' : overduePct >= 10 ? 'warn' : 'good';
    const recoveryClass = recoveryPct >= 60 ? 'good' : recoveryPct >= 30 ? 'warn' : '';

    const kpiHtml = `<section class="mc-health-grid" aria-label="Salud de la cartera">
      <div class="mc-kpi-card"><small>Tasa de recuperación</small><div class="mc-kpi-val ${recoveryClass}">${recoveryPct}%</div></div>
      <div class="mc-kpi-card"><small>Índice de mora</small><div class="mc-kpi-val ${overdueClass}">${overduePct}%</div></div>
      <div class="mc-kpi-card"><small>Ticket promedio</small><div class="mc-kpi-val">${money(avgTicket)}</div></div>
      <div class="mc-kpi-card"><small>Interés proyectado activo</small><div class="mc-kpi-val good">${money(projectedInterest)}</div></div>
    </section>`;

    const summaryBar = root.querySelector('.compact-summary');
    if (summaryBar) {
      summaryBar.insertAdjacentHTML('afterend', kpiHtml);
    } else {
      root.insertAdjacentHTML('afterbegin', kpiHtml);
    }
  };

  // 6g. Ajustes: Selector de tema, Exportación CSV y Monitor de almacenamiento
  const origRenderSettings = renderSettings;
  renderSettings = function () {
    origRenderSettings();
    const root = $('#settings');
    if (!root) return;

    const pref = getThemePref();
    const diag = storageDiagnostics();

    const cardsHtml = `
      <div class="card">
        <div class="cardtitle">🎨 Apariencia en iPhone</div>
        <p class="sub">Elige el tema visual de la app. Tus datos y respaldos no se ven afectados.</p>
        <div class="mc-theme-group" role="group" aria-label="Seleccionar tema">
          <button type="button" class="mc-theme-btn ${pref === 'dark' ? 'active' : ''}" data-action="mc-theme:dark">🌙 Oscuro</button>
          <button type="button" class="mc-theme-btn ${pref === 'light' ? 'active' : ''}" data-action="mc-theme:light">☀️ Claro</button>
          <button type="button" class="mc-theme-btn ${pref === 'auto' ? 'active' : ''}" data-action="mc-theme:auto">⚙️ Auto</button>
        </div>
      </div>

      <div class="card">
        <div class="cardtitle">📊 Exportar reportes (Excel / Numbers)</div>
        <p class="sub">Descarga tablas en formato CSV listas para abrir en Excel, Google Sheets o Numbers.</p>
        <div class="mc-export-grid">
          <button type="button" class="btn secondary" data-action="mc-csv:loans">▤ Créditos CSV</button>
          <button type="button" class="btn secondary" data-action="mc-csv:payments">⇄ Abonos CSV</button>
          <button type="button" class="btn secondary" data-action="mc-csv:cash">▣ Caja CSV</button>
          <button type="button" class="btn secondary" data-action="mc-open-calc">🧮 Simulador</button>
        </div>
      </div>

      <div class="card">
        <div class="cardtitle">💾 Salud de almacenamiento · v${VERSION_LABEL}</div>
        <p class="sub">Safari reserva aproximadamente 5 MB para datos locales. Si superas el 70%, exporta un respaldo y reduce comprobantes grandes.</p>
        <div class="mc-storage-bar" role="progressbar" aria-valuenow="${diag.pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="mc-storage-fill ${diag.level}" style="width:${Math.max(2, diag.pct)}%"></div>
        </div>
        <div class="mc-storage-meta">
          <span>Uso actual: <b>${diag.kb} KB</b> (${diag.keysCount} claves)</span>
          <span>${diag.pct}% de ~5 MB</span>
        </div>
      </div>
    `;

    const firstCard = root.querySelector('.card');
    if (firstCard) {
      firstCard.insertAdjacentHTML('beforebegin', cardsHtml);
    } else {
      root.insertAdjacentHTML('beforeend', cardsHtml);
    }
  };

  // 6h. Delegación de acciones nuevas en handleAction
  const origHandleAction = handleAction;
  handleAction = function (action) {
    if (typeof action !== 'string') return origHandleAction(action);

    if (action === 'mc-open-calc') {
      closeModal();
      openLoanCalculator();
      return;
    }
    if (action.startsWith('mc-theme:')) {
      setTheme(action.slice('mc-theme:'.length));
      return;
    }
    if (action.startsWith('mc-client-filter:')) {
      clientFilter = action.slice('mc-client-filter:'.length);
      renderClients();
      return;
    }
    if (action.startsWith('mc-csv:')) {
      exportCsv(action.slice('mc-csv:'.length));
      return;
    }
    if (action.startsWith('mc-wa-client:')) {
      const c = client(action.slice('mc-wa-client:'.length));
      if (!c) return;
      openWhatsApp(c.phone, `Hola ${c.name}, te escribo respecto a tu cuenta en Mi Cartera.`);
      return;
    }
    if (action.startsWith('mc-wa-loan:')) {
      const l = loan(action.slice('mc-wa-loan:'.length));
      if (!l) return;
      const c = client(l.clientId);
      openWhatsApp(c?.phone, buildLoanSummaryText(l));
      return;
    }
    if (action.startsWith('mc-wa-receipt:')) {
      const l = loan(action.slice('mc-wa-receipt:'.length));
      if (!l) return;
      const c = client(l.clientId);
      openWhatsApp(c?.phone, buildLastPaymentReceiptText(l));
      return;
    }
    if (action.startsWith('mc-share-loan:')) {
      const l = loan(action.slice('mc-share-loan:'.length));
      if (!l) return;
      shareOrCopyText(`Estado de cuenta · ${l.title || 'Crédito'}`, buildLoanSummaryText(l));
      return;
    }
    return origHandleAction(action);
  };

  // Re-render inicial para aplicar las nuevas capas en la vista activa
  if (typeof render === 'function') {
    render();
  }

  window.MiCarteraEnhancements = {
    version: VERSION_LABEL,
    getThemePref,
    setTheme,
    openLoanCalculator,
    exportCsv,
    storageDiagnostics,
    buildLoanSummaryText,
    buildLastPaymentReceiptText,
  };
})();
