'use strict';
/* ==========================================================================
   Mi Cartera iPhone 3.7.0 — Mejoras integrales de productividad y UX
   - Modo Privacidad (ocultar montos en la calle con 1 toque)
   - Buscador Global instantáneo (clientes, teléfonos y créditos)
   - Recordatorio de respaldo suave en Inicio si pasaron >3 días
   - Botón rápido de recordatorio por WhatsApp en cada cobro pendiente
   - Resumen diario de Caja compartible por WhatsApp / texto
   - Tema configurable (Oscuro / Claro / Automático)
   - WhatsApp y compartir recibos / estado de cuenta nativo iOS
   - Simulador / Calculadora de créditos con precarga a "Nuevo crédito"
   - Filtros rápidos en Clientes y ordenamiento en Créditos
   - Exportación CSV (Excel / Numbers) + KPIs de salud + monitor de cuota
   ========================================================================== */
(function () {
  const THEME_KEY = 'micartera.ui.theme.v1';
  const PRIVACY_KEY = 'micartera.ui.privacy.v1';
  const UI_LANG_KEY = 'micartera.ui.lang.v1';
  const MSG_LANG_KEY = 'micartera.ui.msgLang.v1';
  const PIX_CFG_KEY = 'micartera.pix.config.v1';
  const VERSION_LABEL = '3.9.3';
  const SAFARI_QUOTA_BYTES = 5 * 1024 * 1024;

  let clientFilter = 'all'; // all | active | late | clear
  let loanSort = 'recent';  // recent | balance | overdue | alpha

  /* ------------------------------------------------------------------------
     1. Tema (Oscuro / Claro / Automático) y Modo Privacidad (ocultar saldos)
     ------------------------------------------------------------------------ */
  function getThemePref() {
    try {
      const v = localStorage.getItem(THEME_KEY);
      return v === 'light' || v === 'auto' || v === 'dark' ? v : 'dark';
    } catch (_) { return 'dark'; }
  }

  function resolveTheme(pref) {
    if (pref === 'auto') {
      const prefersLight = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
      return prefersLight ? 'light' : 'dark';
    }
    return pref === 'light' ? 'light' : 'dark';
  }

  function applyTheme(pref) {
    const resolved = resolveTheme(pref || getThemePref());
    document.documentElement.dataset.theme = resolved;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', resolved === 'light' ? '#f3f6f4' : '#0b1220');
  }

  function setTheme(pref) {
    try { localStorage.setItem(THEME_KEY, pref); } catch (_) {}
    applyTheme(pref);
    if (typeof renderSettings === 'function' && $('#settings')?.classList.contains('active')) renderSettings();
    const labels = { dark: 'Tema oscuro', light: 'Tema claro', auto: 'Tema automático' };
    notify(`${labels[pref] || 'Tema'} activado`);
  }

  function isPrivacyOn() {
    try { return localStorage.getItem(PRIVACY_KEY) === '1'; } catch (_) { return false; }
  }

  function applyPrivacy(on) {
    document.documentElement.dataset.privacy = on ? '1' : '0';
    const btnEl = document.getElementById('mcPrivacyBtn');
    if (btnEl) {
      btnEl.textContent = on ? '🙈' : '👁';
      btnEl.setAttribute('aria-pressed', on ? 'true' : 'false');
      btnEl.title = on ? 'Mostrar montos' : 'Ocultar montos (Modo privacidad)';
    }
  }

  function togglePrivacy() {
    const next = !isPrivacyOn();
    try { localStorage.setItem(PRIVACY_KEY, next ? '1' : '0'); } catch (_) {}
    applyPrivacy(next);
    notify(next ? 'Modo privacidad activado (montos ocultos)' : 'Montos visibles');
  }


  /* ------------------------------------------------------------------------
     1b. Idioma de la app y de mensajes WhatsApp (Español / Português / English)
     ------------------------------------------------------------------------ */
  function getUiLang() {
    try {
      const v = localStorage.getItem(UI_LANG_KEY);
      return v === 'pt' || v === 'en' || v === 'es' ? v : 'es';
    } catch (_) { return 'es'; }
  }

  function getMsgLang() {
    try {
      const v = localStorage.getItem(MSG_LANG_KEY);
      return v === 'pt' || v === 'en' || v === 'es' ? v : 'pt'; // Português por defecto para mensajes
    } catch (_) { return 'pt'; }
  }

  const I18N = {
    es: {
      tabs: { dashboard: 'Inicio', clients: 'Clientes', loans: 'Créditos', collections: 'Cobros', cash: 'Caja', charts: 'Gráficos', settings: 'Ajustes' },
      heroEyebrow: 'RESUMEN GENERAL',
      heroTitle: 'Tu cartera, siempre bajo control.',
      brandSub: 'Tus datos en este iPhone',
      langSaved: 'Idioma cambiado a Español',
      msgLangSaved: 'Mensajes WhatsApp en Español',
      uiLangTitle: '🌐 Idioma / Language',
      uiLangDesc: 'Elige el idioma de la app y el idioma de los mensajes enviados por WhatsApp.',
      appLangLabel: 'Idioma de la aplicación',
      msgLangLabel: 'Idioma de los mensajes WhatsApp',
      shortcuts: ['Cobrar', 'Cliente', 'Crédito', 'Simular'],
      goalTitle: '🎯 Meta de cobros de hoy',
      goCollections: 'Cobros →',
      queueTitle: '📲 Recordatorios WhatsApp',
      openQueue: 'Abrir cola',
      reopenBtn: '🔓 Abrir Caja',
      reopenFull: '🔓 Reabrir Caja de hoy (para ingresar pagos o movimientos)',
      shareCash: '📤 Compartir resumen de Caja',
    },
    pt: {
      tabs: { dashboard: 'Início', clients: 'Clientes', loans: 'Créditos', collections: 'Cobranças', cash: 'Caixa', charts: 'Gráficos', settings: 'Ajustes' },
      heroEyebrow: 'RESUMO GERAL',
      heroTitle: 'Sua carteira, sempre sob controle.',
      brandSub: 'Seus dados neste iPhone',
      langSaved: 'Idioma alterado para Português',
      msgLangSaved: 'Mensagens do WhatsApp em Português',
      uiLangTitle: '🌐 Idioma / Language',
      uiLangDesc: 'Escolha o idioma do aplicativo e o idioma das mensagens enviadas no WhatsApp.',
      appLangLabel: 'Idioma do aplicativo',
      msgLangLabel: 'Idioma das mensagens WhatsApp',
      shortcuts: ['Cobrar', 'Cliente', 'Crédito', 'Simular'],
      goalTitle: '🎯 Meta de cobranças de hoje',
      goCollections: 'Cobranças →',
      queueTitle: '📲 Lembretes WhatsApp',
      openQueue: 'Abrir fila',
      reopenBtn: '🔓 Abrir Caixa',
      reopenFull: '🔓 Reabrir Caixa de hoje (para lançar pagamentos ou movimentos)',
      shareCash: '📤 Compartilhar resumo do Caixa',
    },
    en: {
      tabs: { dashboard: 'Home', clients: 'Clients', loans: 'Loans', collections: 'Collections', cash: 'Cash', charts: 'Charts', settings: 'Settings' },
      heroEyebrow: 'OVERVIEW',
      heroTitle: 'Your portfolio, always under control.',
      brandSub: 'Your data on this iPhone',
      langSaved: 'Language changed to English',
      msgLangSaved: 'WhatsApp messages set to English',
      uiLangTitle: '🌐 Language / Idioma',
      uiLangDesc: 'Choose the app interface language and the language for WhatsApp client messages.',
      appLangLabel: 'App language',
      msgLangLabel: 'WhatsApp message language',
      shortcuts: ['Collect', 'Client', 'Loan', 'Simulate'],
      goalTitle: '🎯 Today\'s collection goal',
      goCollections: 'Collect →',
      queueTitle: '📲 WhatsApp Reminders',
      openQueue: 'Open queue',
      reopenBtn: '🔓 Reopen Cash',
      reopenFull: '🔓 Reopen today\'s Cash (to add payments or movements)',
      shareCash: '📤 Share Cash summary',
    },
  };

  function tr() { return I18N[getUiLang()] || I18N.es; }

  const CORE_PHRASES = {
    pt: [
      ['EFECTIVO DISPONIBLE EN CAJA', 'DINHEIRO DISPONÍVEL NO CAIXA'],
      ['Caja abierta · movimientos locales', 'Caixa aberto · movimentos locais'],
      ['Caja cerrada por hoy', 'Caixa fechado por hoje'],
      ['TU JORNADA', 'SUA JORNADA'],
      ['Copias en Google Drive, iCloud o Archivos', 'Backups no Google Drive, iCloud ou Arquivos'],
      ['Guardar en Google Drive / iCloud', 'Salvar no Google Drive / iCloud'],
      ['Restaurar copia aquí', 'Restaurar backup aqui'],
      ['Pasar a otro celular', 'Transferir para outro celular'],
      ['Descargar archivo JSON', 'Baixar arquivo JSON'],
      ['Apariencia en iPhone', 'Aparência no iPhone'],
      ['Exportar reportes (Excel / Numbers)', 'Exportar relatórios (Excel / Numbers)'],
      ['Salud de almacenamiento', 'Saúde do armazenamento'],
      ['Rutas de cobranza', 'Rotas de cobrança'],
      ['Administrar rutas', 'Gerenciar rotas'],
      ['Cobros de los últimos 7 días', 'Cobranças dos últimos 7 dias'],
      ['Salud de la cartera activa', 'Saúde da carteira ativa'],
      ['Proyección próximos 7 días', 'Projeção próximos 7 dias'],
      ['Top 5 clientes con mayor exposición', 'Top 5 clientes com maior saldo'],
      ['Tasa de recuperación', 'Taxa de recuperação'],
      ['Índice de mora', 'Índice de atraso'],
      ['Ticket promedio', 'Ticket médio'],
      ['Interés proyectado activo', 'Juros projetados ativos'],
      ['Sin clientes en este filtro', 'Nenhum cliente neste filtro'],
    ],
    en: [
      ['EFECTIVO DISPONIBLE EN CAJA', 'AVAILABLE CASH ON HAND'],
      ['Caja abierta · movimientos locales', 'Cash open · local records'],
      ['Caja cerrada por hoy', 'Cash closed for today'],
      ['TU JORNADA', 'YOUR DAY'],
      ['Copias en Google Drive, iCloud o Archivos', 'Backups on Google Drive, iCloud or Files'],
      ['Guardar en Google Drive / iCloud', 'Save to Google Drive / iCloud'],
      ['Restaurar copia aquí', 'Restore backup here'],
      ['Pasar a otro celular', 'Transfer to another phone'],
      ['Descargar archivo JSON', 'Download JSON file'],
      ['Apariencia en iPhone', 'Appearance on iPhone'],
      ['Exportar reportes (Excel / Numbers)', 'Export reports (Excel / Numbers)'],
      ['Salud de almacenamiento', 'Storage health'],
      ['Rutas de cobranza', 'Collection routes'],
      ['Administrar rutas', 'Manage routes'],
      ['Cobros de los últimos 7 días', 'Collections — Last 7 Days'],
      ['Salud de la cartera activa', 'Active Portfolio Health'],
      ['Proyección próximos 7 días', 'Next 7-Day Projection'],
      ['Top 5 clientes con mayor exposición', 'Top 5 Clients by Exposure'],
      ['Tasa de recuperación', 'Recovery rate'],
      ['Índice de mora', 'Overdue rate'],
      ['Ticket promedio', 'Average loan'],
      ['Interés proyectado activo', 'Projected active interest'],
      ['Sin clientes en este filtro', 'No clients in this filter'],
    ],
  };

  function applyUiLanguageChrome() {
    const lang = getUiLang();
    const dict = tr();
    document.documentElement.lang = lang;
    document.querySelectorAll('.tabbar .tab').forEach((tab) => {
      const key = tab.getAttribute('data-tab');
      const sm = tab.querySelector('small');
      if (sm && dict.tabs[key]) sm.textContent = dict.tabs[key];
    });
    const ey = document.querySelector('.welcome .eyebrow');
    if (ey) ey.textContent = dict.heroEyebrow;
    const h1 = document.querySelector('.welcome h1');
    if (h1) h1.textContent = dict.heroTitle;
    const bSub = document.querySelector('.brand small');
    if (bSub) bSub.textContent = dict.brandSub;
  }

  function translateRenderedView(root) {
    const lang = getUiLang();
    if (!root || lang === 'es' || !CORE_PHRASES[lang]) return;
    const pairs = CORE_PHRASES[lang];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      let text = node.nodeValue;
      if (!text || !text.trim()) continue;
      let changed = false;
      for (const [esStr, targetStr] of pairs) {
        if (text.includes(esStr)) {
          text = text.replaceAll(esStr, targetStr);
          changed = true;
        }
      }
      if (changed) node.nodeValue = text;
    }
  }

  function setUiLang(lang) {
    if (!['es', 'pt', 'en'].includes(lang)) return;
    try { localStorage.setItem(UI_LANG_KEY, lang); } catch (_) {}
    applyUiLanguageChrome();
    if (typeof render === 'function') render();
    if (window.MiCarteraI18n) window.MiCarteraI18n.translateSubtree(document.body);
    notify(I18N[lang].langSaved);
  }

  function setMsgLang(lang) {
    if (!['es', 'pt', 'en'].includes(lang)) return;
    try { localStorage.setItem(MSG_LANG_KEY, lang); } catch (_) {}
    if (typeof renderSettings === 'function' && $('#settings')?.classList.contains('active')) renderSettings();
    notify(I18N[lang].msgLangSaved);
  }

  applyTheme();
  applyPrivacy(isPrivacyOn());
  applyUiLanguageChrome();

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (getThemePref() === 'auto') applyTheme('auto'); });
  }

  /* ------------------------------------------------------------------------
     2. Teléfono, WhatsApp, Recibos y Resumen de Caja
     ------------------------------------------------------------------------ */
  function cleanPhone(raw) {
    return String(raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
  }

  /* ------------------------------------------------------------------------
     1c. Gestión de Llave Pix por cliente, Llave Pix global y Exclusiones
     ------------------------------------------------------------------------ */
  function getPixConfig() {
    try {
      const raw = JSON.parse(localStorage.getItem(PIX_CFG_KEY) || '{}');
      return {
        globalKey: String(raw.globalKey || '').trim().slice(0, 140),
        excludedIds: Array.isArray(raw.excludedIds) ? raw.excludedIds.map(String) : [],
      };
    } catch (_) {
      return { globalKey: '', excludedIds: [] };
    }
  }

  function savePixConfig(cfg) {
    const clean = {
      globalKey: String(cfg.globalKey || '').trim().slice(0, 140),
      excludedIds: [...new Set((cfg.excludedIds || []).map(String))],
    };
    try { localStorage.setItem(PIX_CFG_KEY, JSON.stringify(clean)); } catch (_) {}
    return clean;
  }

  function resolveClientPixKey(c) {
    if (!c) return '';
    const own = String(c.pixKey || '').trim();
    if (own) return own;
    const cfg = getPixConfig();
    if (cfg.globalKey && !cfg.excludedIds.includes(String(c.id))) {
      return cfg.globalKey;
    }
    return '';
  }

  function applyPixKeyToAllClients(pixKey, skipConfirm = false) {
    const cleanKey = String(pixKey || '').trim().slice(0, 140);
    if (!cleanKey) {
      notify('Escribe una llave Pix válida primero.');
      return false;
    }
    const cfg = getPixConfig();
    const excludedSet = new Set(cfg.excludedIds);
    const eligible = data.clients.filter((c) => !excludedSet.has(String(c.id)));
    const excludedCount = data.clients.length - eligible.length;

    const msg =
      `CONFIRMAR LLAVE PIX PARA TODOS\n\n` +
      `Llave Pix: ${cleanKey}\n` +
      `• Se aplicará a ${eligible.length} cliente(s).\n` +
      `• ${excludedCount} cliente(s) excluido(s) conservarán su propia configuración.\n\n` +
      `¿Deseas aplicar esta llave Pix ahora?`;
    if (!skipConfirm && !confirm(msg)) {
      notify('Aplicación global de llave Pix cancelada.');
      return false;
    }

    savePixConfig({ globalKey: cleanKey, excludedIds: cfg.excludedIds });
    for (const c of eligible) {
      c.pixKey = cleanKey;
    }
    try {
      save();
    } catch (_) {}
    if (typeof render === 'function') render();
    notify(`Llave Pix aplicada a ${eligible.length} cliente(s)${excludedCount ? ` (${excludedCount} excluidos)` : ''}.`);
    return true;
  }

  function openPixExclusionsModal(returnToSettings = false) {
    const cfg = getPixConfig();
    const excludedSet = new Set(cfg.excludedIds);
    const sorted = [...data.clients].sort((a, b) => a.name.localeCompare(b.name));

    const listHtml = sorted.length
      ? sorted.map((c) => {
          const isEx = excludedSet.has(String(c.id));
          const curPix = String(c.pixKey || '').trim();
          return `<label class="mc-queue-row" style="cursor:pointer">
            <div>
              <b>${esc(c.name)}</b>
              <div class="sub">${curPix ? 'Pix actual: ' + esc(curPix) : 'Sin llave Pix propia'}</div>
            </div>
            <input type="checkbox" name="pixExclude" value="${esc(c.id)}" ${isEx ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--green)">
          </label>`;
        }).join('')
      : `<div class="note">Todavía no hay clientes registrados.</div>`;

    openModal(
      '🚫 Clientes excluidos de Pix global',
      `<div class="note">Marca los clientes que <b>NO</b> deben recibir la llave Pix global cuando la apliques a todos. Mantendrán su propia llave Pix (o ninguna).</div>
       <div style="max-height:52dvh;overflow-y:auto">${listHtml}</div>`,
      'Guardar exclusiones',
      (f, form) => {
        const checked = Array.from((form || $('#activeForm'))?.querySelectorAll('input[name="pixExclude"]:checked') || []).map((el) => el.value);
        savePixConfig({ globalKey: cfg.globalKey, excludedIds: checked });
        closeModal();
        if (returnToSettings && typeof renderSettings === 'function') renderSettings();
        notify(`Exclusiones guardadas (${checked.length} cliente(s) excluidos).`);
      }
    );
  }

  function openPixGlobalManager() {
    const cfg = getPixConfig();
    const excludedCount = data.clients.filter((c) => cfg.excludedIds.includes(String(c.id))).length;
    openModal(
      '❖ Configurar llave Pix global',
      `<div class="note">Define una llave Pix principal (CPF, CNPJ, teléfono, correo o clave aleatoria) para incluirla en los mensajes de cobro.</div>
       <div class="field">
         <label for="mcGlobalPixInput">Llave Pix global</label>
         <input id="mcGlobalPixInput" name="globalPix" type="text" maxlength="140" value="${esc(cfg.globalKey)}" placeholder="Ej.: +5511999999999 o correo@ejemplo.com">
       </div>
       <div class="sub" style="margin:8px 0 12px">Clientes excluidos actualmente: <b>${excludedCount}</b></div>
       <div class="drive-actions">
         <button type="button" class="btn secondary" data-action="mc-pix-exclusions">🚫 Elegir clientes excluidos (${excludedCount})</button>
       </div>`,
      'Aplicar a todos los clientes',
      (f) => {
        const val = String(f.get('globalPix') || '').trim();
        if (!val) {
          savePixConfig({ globalKey: '', excludedIds: cfg.excludedIds });
          closeModal();
          if (typeof renderSettings === 'function') renderSettings();
          notify('Llave Pix global borrada.');
          return;
        }
        if (applyPixKeyToAllClients(val, false)) {
          closeModal();
        }
      }
    );
  }

  function buildLoanSummaryText(l, langOverride) {
    const lang = langOverride || getMsgLang();
    const c = client(l.clientId);
    const totalAmt = total(l), paidAmt = paid(l.id), balAmt = balance(l), lateAmt = overdueAmount(l);
    const ps = data.payments.filter((p) => p.loanId === l.id).sort((a, b) => b.date.localeCompare(a.date));
    const lastPay = ps[0];
    if (lang === 'pt') {
      const lines = [
        `📋 *Extrato da conta — Mi Cartera*`,
        `Cliente: ${c?.name || 'Cliente'}`,
        `Crédito: ${l.title || 'Crédito'}`,
        `Início: ${fmtDate(l.startDate)}`,
        `Total a pagar: ${money(totalAmt)}`,
        `Pago: ${money(paidAmt)}`,
        `Saldo devedor: *${money(balAmt)}*`,
      ];
      if (lateAmt > 0.005) lines.push(`Valor em atraso: ${money(lateAmt)}`);
      else if (balAmt <= 0.005) lines.push(`Status: ✅ Quitado`);
      else lines.push(`Status: Em dia`);
      if (lastPay) lines.push(`Último pagamento: ${money(lastPay.amount)} (${fmtDate(lastPay.date)})`);
      const pix = resolveClientPixKey(c);
      if (pix && balAmt > 0.005) lines.push(`❖ Chave Pix para pagamento: *${pix}*`);
      lines.push(`Data: ${fmtDate(today())}`);
      return lines.join('\n');
    }
    if (lang === 'en') {
      const lines = [
        `📋 *Account Statement — Mi Cartera*`,
        `Client: ${c?.name || 'Client'}`,
        `Loan: ${l.title || 'Loan'}`,
        `Start date: ${fmtDate(l.startDate)}`,
        `Total due: ${money(totalAmt)}`,
        `Paid: ${money(paidAmt)}`,
        `Remaining balance: *${money(balAmt)}*`,
      ];
      if (lateAmt > 0.005) lines.push(`Overdue amount: ${money(lateAmt)}`);
      else if (balAmt <= 0.005) lines.push(`Status: ✅ Paid off`);
      else lines.push(`Status: On time`);
      if (lastPay) lines.push(`Last payment: ${money(lastPay.amount)} (${fmtDate(lastPay.date)})`);
      const pix = resolveClientPixKey(c);
      if (pix && balAmt > 0.005) lines.push(`❖ Pix key for payment: *${pix}*`);
      lines.push(`Date: ${fmtDate(today())}`);
      return lines.join('\n');
    }
    const lines = [
      `📋 *Estado de cuenta — Mi Cartera*`,
      `Cliente: ${c?.name || 'Cliente'}`,
      `Crédito: ${l.title || 'Crédito'}`,
      `Inicio: ${fmtDate(l.startDate)}`,
      `Total a pagar: ${money(totalAmt)}`,
      `Pagado: ${money(paidAmt)}`,
      `Saldo pendiente: *${money(balAmt)}*`,
    ];
    if (lateAmt > 0.005) lines.push(`Atraso actual: ${money(lateAmt)}`);
    else if (balAmt <= 0.005) lines.push(`Estado: ✅ Pagado`);
    else lines.push(`Estado: Al día`);
    if (lastPay) lines.push(`Último abono: ${money(lastPay.amount)} (${fmtDate(lastPay.date)})`);
    const pix = resolveClientPixKey(c);
    if (pix && balAmt > 0.005) lines.push(`❖ Llave Pix para pago: *${pix}*`);
    lines.push(`Fecha: ${fmtDate(today())}`);
    return lines.join('\n');
  }

  function buildLastPaymentReceiptText(l, langOverride) {
    const lang = langOverride || getMsgLang();
    const c = client(l.clientId);
    const ps = data.payments.filter((p) => p.loanId === l.id).sort((a, b) => b.date.localeCompare(a.date));
    const lastPay = ps[0];
    if (!lastPay) return buildLoanSummaryText(l, lang);
    if (lang === 'pt') {
      const lines = [
        `🧾 *Comprovante de pagamento — Mi Cartera*`,
        `Cliente: ${c?.name || 'Cliente'}`,
        `Crédito: ${l.title || 'Crédito'}`,
        `Data do pagamento: ${fmtDate(lastPay.date)}`,
        `Valor recebido: *${money(lastPay.amount)}*`,
        `Saldo restante: ${money(balance(l))}`,
      ];
      if (lastPay.notes) lines.push(`Obs.: ${lastPay.notes}`);
      return lines.join('\n');
    }
    if (lang === 'en') {
      const lines = [
        `🧾 *Payment Receipt — Mi Cartera*`,
        `Client: ${c?.name || 'Client'}`,
        `Loan: ${l.title || 'Loan'}`,
        `Payment date: ${fmtDate(lastPay.date)}`,
        `Amount received: *${money(lastPay.amount)}*`,
        `Remaining balance: ${money(balance(l))}`,
      ];
      if (lastPay.notes) lines.push(`Note: ${lastPay.notes}`);
      return lines.join('\n');
    }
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

  function buildCollectionReminderText(l, langOverride) {
    const lang = langOverride || getMsgLang();
    const c = client(l.clientId);
    const bal = balance(l);
    const late = overdueAmount(l);
    const suggested = typeof suggestedPayment === 'function' ? suggestedPayment(l) : Math.min(bal, total(l) / Math.max(1, l.count || 1));
    if (lang === 'pt') {
      return [
        `Olá ${c?.name || ''}, tudo bem? Passando para lembrar da sua parcela de *${l.title || 'seu crédito'}*.`,
        late > 0.005
          ? `Valor em atraso: *${money(late)}* · Parcela sugerida: ${money(suggested)}`
          : `Parcela de hoje: *${money(suggested)}*`,
        `Saldo devedor total: ${money(bal)}.`,
        ...(resolveClientPixKey(c) ? [`❖ Chave Pix para pagamento: *${resolveClientPixKey(c)}*`] : []),
        `Muito obrigado!`,
      ].join('\n');
    }
    if (lang === 'en') {
      return [
        `Hi ${c?.name || ''}, just a friendly reminder about your installment for *${l.title || 'your loan'}*.`,
        late > 0.005
          ? `Overdue amount: *${money(late)}* · Suggested payment: ${money(suggested)}`
          : `Today's installment: *${money(suggested)}*`,
        `Total remaining balance: ${money(bal)}.`,
        ...(resolveClientPixKey(c) ? [`❖ Pix key for payment: *${resolveClientPixKey(c)}*`] : []),
        `Thank you!`,
      ].join('\n');
    }
    return [
      `Hola ${c?.name || ''}, te saluda Mi Cartera.`,
      `Te recordamos tu cuota de *${l.title || 'tu crédito'}*.`,
      late > 0.005
        ? `Atraso acumulado: *${money(late)}* · Cuota sugerida: ${money(suggested)}`
        : `Cuota de hoy: *${money(suggested)}*`,
      `Saldo pendiente total: ${money(bal)}.`,
      ...(resolveClientPixKey(c) ? [`❖ Llave Pix para pago: *${resolveClientPixKey(c)}*`] : []),
      `¡Muchas gracias!`,
    ].join('\n');
  }

  function buildClientGreetingText(c, langOverride) {
    const lang = langOverride || getMsgLang();
    if (lang === 'pt') return `Olá ${c?.name || ''}, tudo bem? Entrando em contato sobre sua conta na Mi Cartera.`;
    if (lang === 'en') return `Hi ${c?.name || ''}, reaching out regarding your account in Mi Cartera.`;
    return `Hola ${c?.name || ''}, te escribo respecto a tu cuenta en Mi Cartera.`;
  }

  function buildCashShareText(langOverride) {
    const lang = langOverride || getMsgLang();
    const routeName = window.miCarteraRoutes?.getRegistry?.()?.routes?.find((r) => r.id === window.miCarteraRoutes.getActiveId())?.name || 'Ruta principal';
    const s = typeof cashSummary === 'function' ? cashSummary() : { base: Number(data.cashBase) || 0, collected: 0, income: 0, expenses: 0, balance: Number(data.cashBase) || 0 };
    if (lang === 'pt') {
      return [
        `💼 *Resumo do Caixa — ${routeName}*`,
        `Data: ${fmtDate(today())}`,
        `Base inicial: ${money(s.base ?? data.cashBase ?? 0)}`,
        `Recebido no período: ${money(s.collected ?? 0)}`,
        `Outras entradas: ${money(s.income ?? 0)}`,
        `Saídas / desembolsos: ${money(s.expenses ?? 0)}`,
        `Saldo atual em Caixa: *${money(s.balance ?? s.available ?? 0)}*`,
      ].join('\n');
    }
    if (lang === 'en') {
      return [
        `💼 *Cash Summary — ${routeName}*`,
        `Date: ${fmtDate(today())}`,
        `Opening base: ${money(s.base ?? data.cashBase ?? 0)}`,
        `Collected in period: ${money(s.collected ?? 0)}`,
        `Other income: ${money(s.income ?? 0)}`,
        `Expenses / disbursements: ${money(s.expenses ?? 0)}`,
        `Current Cash balance: *${money(s.balance ?? s.available ?? 0)}*`,
      ].join('\n');
    }
    return [
      `💼 *Resumen de Caja — ${routeName}*`,
      `Fecha: ${fmtDate(today())}`,
      `Base inicial: ${money(s.base ?? data.cashBase ?? 0)}`,
      `Cobrado en el periodo: ${money(s.collected ?? 0)}`,
      `Otros ingresos: ${money(s.income ?? 0)}`,
      `Egresos / desembolsos: ${money(s.expenses ?? 0)}`,
      `Saldo actual en Caja: *${money(s.balance ?? s.available ?? 0)}*`,
    ].join('\n');
  }

  function openWhatsApp(phone, text) {
    const digits = cleanPhone(phone);
    const encoded = encodeURIComponent(text || '');
    const url = digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function shareOrCopyText(title, text) {
    if (navigator.share) {
      try { await navigator.share({ title, text }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        notify('Texto copiado al portapapeles');
        return;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); notify('Texto copiado al portapapeles'); }
    catch (_) { notify('No se pudo copiar automáticamente'); }
    finally { ta.remove(); }
  }

  /* ------------------------------------------------------------------------
     3. Buscador Global Instantáneo (Clientes + Créditos desde cualquier vista)
     ------------------------------------------------------------------------ */
  function openGlobalSearch() {
    openModal(
      '🔍 Buscar en tu cartera',
      `<input id="mcGlobalSearchInput" class="search" type="search" placeholder="Nombre, teléfono, documento o crédito…" autocomplete="off" style="margin-bottom:12px">
       <div id="mcGlobalSearchResults" class="mc-global-results">
         <p class="sub">Escribe al menos 1 carácter para buscar clientes o créditos al instante.</p>
       </div>`,
      'Cerrar',
      null
    );

    const input = $('#mcGlobalSearchInput');
    const resultsBox = $('#mcGlobalSearchResults');
    if (!input || !resultsBox) return;

    const renderMatches = (term) => {
      const q = term.trim().toLowerCase();
      if (!q) {
        resultsBox.innerHTML = `<p class="sub">Escribe un nombre, teléfono o título de crédito. Tienes <b>${data.clients.length}</b> cliente(s) y <b>${data.loans.length}</b> crédito(s) en esta ruta.</p>`;
        return;
      }
      const matchedClients = data.clients
        .filter((c) => `${c.name} ${c.phone || ''} ${c.document || ''}`.toLowerCase().includes(q))
        .slice(0, 8);
      const matchedLoans = data.loans
        .filter((l) => `${l.title || ''} ${client(l.clientId)?.name || ''}`.toLowerCase().includes(q))
        .slice(0, 8);

      if (!matchedClients.length && !matchedLoans.length) {
        resultsBox.innerHTML = `<div class="empty"><b>Sin resultados</b><p class="sub">No hay coincidencias para «${esc(term)}».</p></div>`;
        return;
      }

      const clientRows = matchedClients.map((c) => {
        const activeDebt = data.loans.filter((l) => l.clientId === c.id).reduce((s, l) => s + balance(l), 0);
        return `<div class="mc-search-row">
          <div><b>${esc(c.name)}</b><div class="sub">${esc(c.phone || 'Sin teléfono')} · Saldo: <span class="mc-sensitive">${money(activeDebt)}</span></div></div>
          <div class="mc-search-btns">
            <button type="button" class="btn secondary small" data-action="client-detail:${esc(c.id)}">Abrir</button>
            ${cleanPhone(c.phone) ? `<button type="button" class="btn mc-btn-wa small" data-action="mc-wa-client:${esc(c.id)}">💬</button>` : ''}
          </div>
        </div>`;
      }).join('');

      const loanRows = matchedLoans.map((l) => {
        const c = client(l.clientId);
        const bal = balance(l);
        return `<div class="mc-search-row">
          <div><b>${esc(l.title || 'Crédito')}</b><div class="sub">${esc(c?.name || 'Cliente')} · Saldo: <span class="mc-sensitive">${money(bal)}</span></div></div>
          <div class="mc-search-btns">
            <button type="button" class="btn secondary small" data-action="loan-detail:${esc(l.id)}">Ver</button>
            ${bal > 0.005 ? `<button type="button" class="btn primary small" data-action="pay:${esc(l.id)}">Cobrar</button>` : ''}
          </div>
        </div>`;
      }).join('');

      resultsBox.innerHTML =
        (clientRows ? `<div class="mc-search-group">Clientes</div>${clientRows}` : '') +
        (loanRows ? `<div class="mc-search-group">Créditos</div>${loanRows}` : '');
    };

    input.addEventListener('input', (e) => renderMatches(e.target.value));
    renderMatches('');
    setTimeout(() => input.focus(), 60);
  }

  /* ------------------------------------------------------------------------
     4. Exportación CSV compatible con Excel y Apple Numbers (UTF-8 BOM)
     ------------------------------------------------------------------------ */
  function csvCell(val) {
    const str = String(val ?? '');
    return /[",\n\r;]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 300);
    notify(`Archivo ${filename} generado`);
  }

  function exportCsv(kind) {
    const stamp = today();
    if (kind === 'loans') {
      const headers = ['Cliente', 'Teléfono', 'Crédito', 'Fecha inicio', 'Frecuencia', 'Cuotas', 'Capital', 'Interés %', 'Total a pagar', 'Pagado', 'Saldo', 'Atraso', 'Estado'];
      const rows = data.loans.map((l) => {
        const c = client(l.clientId);
        const bal = balance(l);
        const late = overdueAmount(l);
        const status = typeof isClavo === 'function' && isClavo(l) ? 'Clavo' : bal <= 0.005 ? 'Pagado' : late > 0.005 ? 'En mora' : 'Al día';
        return [c?.name || '', c?.phone || '', l.title || 'Crédito', l.startDate || '', l.frequency || 'daily', l.count || 0, Number(l.principal || 0).toFixed(2), Number(l.interest || 0).toFixed(2), total(l).toFixed(2), paid(l.id).toFixed(2), bal.toFixed(2), late.toFixed(2), status];
      });
      downloadCsv(`micartera-creditos-${stamp}.csv`, headers, rows);
      return;
    }
    if (kind === 'payments') {
      const headers = ['Fecha', 'Cliente', 'Crédito', 'Monto', 'Nota'];
      const rows = [...data.payments].sort((a, b) => b.date.localeCompare(a.date)).map((p) => {
        const l = loan(p.loanId);
        const c = l ? client(l.clientId) : null;
        return [p.date || '', c?.name || '', l?.title || '', Number(p.amount || 0).toFixed(2), p.notes || ''];
      });
      downloadCsv(`micartera-abonos-${stamp}.csv`, headers, rows);
      return;
    }
    if (kind === 'cash') {
      const headers = ['Fecha', 'Tipo', 'Concepto', 'Monto', 'Nota'];
      const rows = [...(data.movements || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((m) => [m.date || '', m.kind || m.type || '', m.title || m.category || '', Number(m.amount || 0).toFixed(2), m.notes || '']);
      downloadCsv(`micartera-caja-${stamp}.csv`, headers, rows);
    }
  }

  /* ------------------------------------------------------------------------
     5. Calculadora / Simulador interactivo de créditos
     ------------------------------------------------------------------------ */
  function estimateEndDate(startStr, count, freq) {
    const dt = parseDate(startStr || today());
    const step = Math.max(0, (parseInt(count, 10) || 1) - 1);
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
        <div class="field"><label for="calcPrincipal">Capital a prestar</label><input id="calcPrincipal" type="number" inputmode="decimal" min="1" step="any" value="1000"></div>
        <div class="mc-calc-grid">
          <div class="field" style="margin:0"><label for="calcInterest">Interés fijo (%)</label><input id="calcInterest" type="number" inputmode="decimal" min="0" step="any" value="20"></div>
          <div class="field" style="margin:0"><label for="calcCount">Cantidad de cuotas</label><input id="calcCount" type="number" inputmode="numeric" min="1" max="365" step="1" value="20"></div>
        </div>
        <div class="mc-calc-grid">
          <div class="field" style="margin:0"><label for="calcFreq">Frecuencia</label>
            <select id="calcFreq">
              <option value="daily" selected>Diaria</option>
              <option value="weekly">Semanal</option>
              <option value="fortnightly">Quincenal</option>
              <option value="monthly">Mensual</option>
            </select>
          </div>
          <div class="field" style="margin:0"><label for="calcStart">Fecha inicio</label><input id="calcStart" type="date" value="${today()}"></div>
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
      if (el) { el.addEventListener('input', update); el.addEventListener('change', update); }
    });
    update();

    $('#mcCalcCreateBtn')?.addEventListener('click', () => {
      const vals = update();
      closeModal();
      if (!data.clients.length) { notify('Primero registra un cliente'); addClient(); return; }
      addLoan();
      setTimeout(() => {
        const form = $('#activeForm');
        if (!form) return;
        const setVal = (name, value) => {
          const inp = form.querySelector(`[name="${name}"]`);
          if (inp) { inp.value = String(value); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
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
      const freqNames = { daily: 'Diaria', weekly: 'Semanal', fortnightly: 'Quincenal', monthly: 'Mensual' };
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
     6. Monitor de almacenamiento Safari
     ------------------------------------------------------------------------ */
  function storageDiagnostics() {
    let totalBytes = 0, keysCount = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('micartera')) continue;
        totalBytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
        keysCount += 1;
      }
    } catch (_) {}
    const kb = Math.round(totalBytes / 1024);
    const pct = Math.min(100, Math.round((totalBytes / SAFARI_QUOTA_BYTES) * 100));
    return { totalBytes, kb, pct, level: pct >= 80 ? 'bad' : pct >= 55 ? 'warn' : 'good', keysCount };
  }

  /* ------------------------------------------------------------------------
     6b. Reabrir Caja de hoy (si se cerró antes de terminar la jornada)
     ------------------------------------------------------------------------ */
  function reopenCashToday() {
    if (typeof isDayClosed !== 'function' || !isDayClosed()) {
      notify('La Caja ya está abierta.');
      return;
    }
    const day = today();
    const todayCloses = (data.closes || []).filter((c) =>
      typeof closeBusinessDate === 'function' ? closeBusinessDate(c) === day : c.date === day
    );
    if (!todayCloses.length) {
      notify('No se encontró un cierre de hoy para reabrir.');
      return;
    }
    const closedTime = todayCloses[todayCloses.length - 1]?.closedAt
      ? new Date(todayCloses[todayCloses.length - 1].closedAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
      : '';
    openModal(
      '🔓 Reabrir Caja de hoy',
      `<div class="note">Cerraste la Caja hoy${closedTime ? ' a las ' + esc(closedTime) : ''}.</div>
       <p class="sub">Al reabrir la Caja se anulará el cierre parcial de hoy (<b>${esc(fmtDate(day))}</b>) para que puedas registrar pagos, créditos, renovaciones o movimientos adicionales.</p>
       <p class="sub"><b>Tus pagos, créditos y saldos anteriores NO se borran.</b> Cuando termines tu jornada, podrás volver a cerrar la Caja normalmente.</p>`,
      'Sí, reabrir Caja',
      () => {
        const previousCloses = data.closes.slice();
        data.closes = data.closes.filter((c) =>
          typeof closeBusinessDate === 'function' ? closeBusinessDate(c) !== day : c.date !== day
        );
        try {
          if (!save()) {
            data.closes = previousCloses;
            notify('No se pudo guardar la reapertura de Caja.');
            return;
          }
        } catch (err) {
          data.closes = previousCloses;
          alert('No se pudo reabrir la Caja: ' + String(err?.message || err));
          return;
        }
        closeModal();
        render();
        notify('🔓 Caja reabierta: ya puedes registrar cobros, créditos y movimientos.');
      }
    );
  }

  /* ------------------------------------------------------------------------
     6c. Guía didáctica interactiva, Badge de Cobros y Chips de monto rápido
     ------------------------------------------------------------------------ */
  function dailyCollectionStats() {
    const day = today();
    const active = (typeof normalLoans === 'function' ? normalLoans() : data.loans).filter((l) => balance(l) > 0.005);
    let dueOrLate = 0;
    let overdueCount = 0;
    let paidTodayCount = 0;
    const paidTodayLoanIds = new Set(data.payments.filter((p) => p.date === day).map((p) => p.loanId));

    for (const l of active) {
      const late = overdueAmount(l) > 0.005;
      const dates = typeof dueDates === 'function' ? dueDates(l) : [];
      const dueToday = dates.includes(day);
      if (late) overdueCount++;
      if (late || dueToday) {
        dueOrLate++;
        if (paidTodayLoanIds.has(l.id)) paidTodayCount++;
      }
    }
    const pendingNow = Math.max(0, dueOrLate - paidTodayCount);
    const pct = dueOrLate > 0 ? Math.min(100, Math.round((paidTodayCount / dueOrLate) * 100)) : (paidTodayLoanIds.size > 0 ? 100 : 0);
    return { dueOrLate, overdueCount, paidTodayCount, pendingNow, pct, totalActive: active.length };
  }

  function updateCollectionsBadge() {
    const tab = document.querySelector('.tabbar .tab[data-tab="collections"]');
    if (!tab) return;
    let badge = tab.querySelector('.mc-tab-badge');
    const st = dailyCollectionStats();
    if (st.pendingNow <= 0) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'mc-tab-badge';
      tab.appendChild(badge);
    }
    badge.textContent = st.pendingNow > 99 ? '99+' : String(st.pendingNow);
    badge.classList.toggle('ok', st.overdueCount === 0);
  }

  function openDidacticGuide() {
    openModal(
      '🎓 Guía rápida de Mi Cartera',
      `<p class="sub">Toca cualquier paso para ir directamente a esa función:</p>
       <div class="mc-onboard-step">
         <div><b>1. Registra tus clientes</b><div class="sub">Guarda nombre, teléfono (para WhatsApp), ubicación y documentos.</div></div>
         <button type="button" class="btn secondary small" data-action="add-client">Crear</button>
       </div>
       <div class="mc-onboard-step">
         <div><b>2. Simula o crea un crédito</b><div class="sub">Calcula cuotas e interés al instante y crea el préstamo en 1 toque.</div></div>
         <button type="button" class="btn secondary small" data-action="mc-open-calc">Simular</button>
       </div>
       <div class="mc-onboard-step">
         <div><b>3. Cobra rápido en la calle</b><div class="sub">En <b>Cobros</b> verás a quién toca hoy, con botones de monto rápido y recordatorio WhatsApp.</div></div>
         <button type="button" class="btn secondary small" data-action="mc-go-tab:collections">Ir a Cobros</button>
       </div>
       <div class="mc-onboard-step">
         <div><b>4. Controla y reabre tu Caja</b><div class="sub">Cierra tu jornada en <b>Caja</b>; si olvidaste un pago, usa <b>🔓 Abrir Caja</b> el mismo día.</div></div>
         <button type="button" class="btn secondary small" data-action="mc-go-tab:cash">Ir a Caja</button>
       </div>
       <div class="mc-onboard-step">
         <div><b>5. Guarda tu respaldo en 1 toque</b><div class="sub">Envía tu copia a Google Drive, iCloud o AirDrop sin configuraciones técnicas.</div></div>
         <button type="button" class="btn primary small" data-action="drive-quick-save">Respaldar</button>
       </div>
       <div class="note"><b>Atajos en la barra superior:</b> toca <b>🔍</b> para buscar rápido cualquier cliente o crédito y <b>👁</b> para ocultar montos en público.</div>`,
      'Entendido',
      () => closeModal()
    );
  }

  function attachQuickAmountChips() {
    setTimeout(() => {
      const form = $('#activeForm');
      if (!form) return;
      const loanSel = form.querySelector('[name="loanId"]');
      const amtInput = form.querySelector('[name="amount"]');
      if (!loanSel || !amtInput || form.querySelector('.mc-quick-amounts')) return;

      const wrap = document.createElement('div');
      wrap.className = 'mc-quick-amounts';
      amtInput.insertAdjacentElement('afterend', wrap);

      const refreshChips = () => {
        const l = loan(loanSel.value);
        if (!l) { wrap.innerHTML = ''; return; }
        const bal = round(balance(l));
        const late = round(overdueAmount(l));
        const sug = typeof suggestedPayment === 'function' ? round(suggestedPayment(l)) : round(Math.min(bal, total(l) / Math.max(1, l.count || 1)));
        const chips = [];
        if (sug > 0 && sug < bal) chips.push({ label: `Cuota: ${money(sug)}`, val: sug });
        if (late > 0.005 && Math.abs(late - sug) > 0.009 && late < bal) chips.push({ label: `Atraso: ${money(late)}`, val: late });
        if (bal > 0) chips.push({ label: `Liquidar: ${money(bal)}`, val: bal });
        wrap.innerHTML = chips.map((ch) => `<button type="button" class="mc-amt-chip" data-quick-amt="${ch.val}">${esc(ch.label)}</button>`).join('');
      };

      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('[data-quick-amt]');
        if (!b) return;
        amtInput.value = b.getAttribute('data-quick-amt');
        amtInput.dispatchEvent(new Event('input', { bubbles: true }));
        amtInput.focus();
      });
      loanSel.addEventListener('change', refreshChips);
      refreshChips();
    }, 30);
  }

  /* ------------------------------------------------------------------------
     6d. Gráficas SVG avanzadas (7 días, Dona de Cartera, Proyección, Top 5)
         y Cola de Recordatorios WhatsApp del día
     ------------------------------------------------------------------------ */
  const REMINDER_CFG_KEY = 'micartera.reminders.cfg.v1';
  const REMINDER_SENT_KEY = 'micartera.reminders.sent.v1';

  function getReminderConfig() {
    try {
      const cfg = JSON.parse(localStorage.getItem(REMINDER_CFG_KEY) || '{}');
      return { time: typeof cfg.time === 'string' && /^\d{2}:\d{2}$/.test(cfg.time) ? cfg.time : '08:30' };
    } catch (_) { return { time: '08:30' }; }
  }

  function setReminderTime(timeStr) {
    if (!/^\d{2}:\d{2}$/.test(String(timeStr || ''))) return;
    try { localStorage.setItem(REMINDER_CFG_KEY, JSON.stringify({ time: timeStr })); } catch (_) {}
    notify(`Hora objetivo de recordatorios guardada: ${timeStr}`);
  }

  function getSentTodaySet() {
    try {
      const saved = JSON.parse(localStorage.getItem(REMINDER_SENT_KEY) || '{}');
      if (saved && saved.date === today() && Array.isArray(saved.loanIds)) return new Set(saved.loanIds);
    } catch (_) {}
    return new Set();
  }

  function markReminderSent(lid) {
    const set = getSentTodaySet();
    set.add(lid);
    try { localStorage.setItem(REMINDER_SENT_KEY, JSON.stringify({ date: today(), loanIds: [...set] })); } catch (_) {}
  }

  function buildLast7DaysData() {
    const days = [];
    const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const base = parseDate(today());
    for (let i = 6; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
      const iso = dateInput(d);
      const amt = round(data.payments.filter((p) => p.date === iso).reduce((sum, p) => sum + Number(p.amount || 0), 0));
      days.push({ iso, label: dayNames[d.getDay()], amount: amt, isToday: i === 0 });
    }
    const total7 = round(days.reduce((s, x) => s + x.amount, 0));
    const avg7 = round(total7 / 7);
    return { days, total7, avg7 };
  }

  function buildNext7DaysProjection() {
    const base = parseDate(today());
    const startIso = today();
    const endDt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 6);
    const endIso = dateInput(endDt);
    let projected = 0;
    let installmentsCount = 0;
    const active = (typeof normalLoans === 'function' ? normalLoans() : data.loans).filter((l) => balance(l) > 0.005);
    for (const l of active) {
      const dates = typeof dueDates === 'function' ? dueDates(l) : [];
      const perQuota = total(l) / Math.max(1, l.count || dates.length || 1);
      const bal = balance(l);
      let loanAdd = 0;
      for (const dt of dates) {
        if (dt >= startIso && dt <= endIso) {
          loanAdd += perQuota;
          installmentsCount++;
        }
      }
      projected += Math.min(bal, loanAdd);
    }
    return { projected: round(projected), installmentsCount };
  }

  function buildPortfolioBreakdown() {
    let onTime = 0, overdue = 0, clavosAmt = 0;
    for (const l of data.loans) {
      const bal = balance(l);
      if (bal <= 0.005) continue;
      if (typeof isClavo === 'function' && isClavo(l)) {
        clavosAmt += bal;
      } else {
        const late = overdueAmount(l);
        if (late > 0.005) overdue += bal;
        else onTime += bal;
      }
    }
    const grand = round(onTime + overdue + clavosAmt);
    return {
      onTime: round(onTime),
      overdue: round(overdue),
      clavos: round(clavosAmt),
      grand,
      pctOnTime: grand > 0 ? Math.round((onTime / grand) * 100) : 0,
      pctOverdue: grand > 0 ? Math.round((overdue / grand) * 100) : 0,
      pctClavos: grand > 0 ? Math.round((clavosAmt / grand) * 100) : 0,
    };
  }

  function render7DayBarChartSvg(stats) {
    const maxVal = Math.max(1, ...stats.days.map((d) => d.amount));
    const W = 320, H = 138, barW = 28, gap = 16, padL = 10, baseY = 108, maxH = 74;
    const bars = stats.days.map((d, idx) => {
      const x = padL + idx * (barW + gap);
      const h = d.amount > 0 ? Math.max(6, Math.round((d.amount / maxVal) * maxH)) : 3;
      const y = baseY - h;
      const fill = d.isToday ? '#34d399' : (d.amount > 0 ? '#67b8ef' : '#334155');
      const shortAmt = d.amount >= 1000 ? (d.amount / 1000).toFixed(1) + 'k' : (d.amount > 0 ? Math.round(d.amount) : '0');
      return `<g>
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="7" fill="${fill}" />
        <text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor" opacity="0.85">${shortAmt}</text>
        <text x="${x + barW / 2}" y="${baseY + 16}" text-anchor="middle" font-size="10" font-weight="${d.isToday ? '800' : '600'}" fill="currentColor" opacity="${d.isToday ? '1' : '0.65'}">${d.label}</text>
      </g>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cobros de los últimos 7 días">
      <line x1="6" y1="${baseY}" x2="${W - 6}" y2="${baseY}" stroke="currentColor" stroke-opacity="0.16" stroke-width="1" />
      ${bars}
    </svg>`;
  }

  function renderPortfolioDonutSvg(bd) {
    const r = 44, cx = 60, cy = 60, C = 2 * Math.PI * r;
    const totalAmt = Math.max(0.01, bd.grand);
    const segs = [
      { val: bd.onTime, color: '#34d399' },
      { val: bd.overdue, color: '#fb7185' },
      { val: bd.clavos, color: '#fbbf24' },
    ];
    let offset = 0;
    const circles = bd.grand > 0 ? segs.map((s) => {
      const len = (s.val / totalAmt) * C;
      const out = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="16" stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
      offset += len;
      return out;
    }).join('') : '';
    return `<svg viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="Distribución de cartera activa">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="16" />
      ${circles}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">${bd.pctOnTime}%</text>
      <text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="9" fill="currentColor" opacity="0.65">Al día</text>
    </svg>`;
  }

  function openReminderQueueModal() {
    const cfg = getReminderConfig();
    const sentSet = getSentTodaySet();
    const day = today();
    const active = (typeof normalLoans === 'function' ? normalLoans() : data.loans).filter((l) => balance(l) > 0.005);
    const queue = active.filter((l) => {
      const late = overdueAmount(l) > 0.005;
      const dueToday = (typeof dueDates === 'function' ? dueDates(l) : []).includes(day);
      return late || dueToday;
    }).sort((a, b) => overdueAmount(b) - overdueAmount(a));

    const rowsHtml = queue.length ? queue.map((l) => {
      const c = client(l.clientId);
      const hasPhone = !!cleanPhone(c?.phone);
      const late = overdueAmount(l);
      const isSent = sentSet.has(l.id);
      return `<div class="mc-queue-row" data-queue-loan="${esc(l.id)}">
        <div>
          <b>${esc(c?.name || 'Cliente')}</b>
          <div class="sub">${esc(l.title || 'Crédito')} · ${late > 0.005 ? 'Atraso ' + money(late) : 'Cuota de hoy'}</div>
          ${isSent ? '<span class="mc-sent-badge">✓ Recordatorio enviado hoy</span>' : ''}
        </div>
        ${hasPhone
          ? `<button type="button" class="btn ${isSent ? 'secondary' : 'mc-btn-wa'} small" data-action="mc-wa-queue:${esc(l.id)}">${isSent ? 'Reenviar' : '💬 Enviar'}</button>`
          : `<span class="sub">Sin tel.</span>`}
      </div>`;
    }).join('') : `<div class="note">🎉 No hay cobros pendientes ni atrasados para recordar hoy.</div>`;

    openModal(
      '📲 Cola de recordatorios WhatsApp',
      `<div class="note">Envía recordatorios uno por uno en 1 toque sin repetir clientes. Por seguridad de iPhone/WhatsApp, solo tocas «Enviar» en cada chat.</div>
       <div class="field" style="margin:10px 0">
         <label for="mcReminderTime">Hora objetivo diaria de recordatorio</label>
         <input id="mcReminderTime" type="time" value="${esc(cfg.time)}">
       </div>
       <div class="mc-theme-group" style="margin:8px 0 10px" role="group" aria-label="Idioma de mensaje">
         <button type="button" class="mc-theme-btn ${getMsgLang() === 'pt' ? 'active' : ''}" data-action="mc-msglang-queue:pt">🇧🇷 PT</button>
         <button type="button" class="mc-theme-btn ${getMsgLang() === 'es' ? 'active' : ''}" data-action="mc-msglang-queue:es">🇪🇸 ES</button>
         <button type="button" class="mc-theme-btn ${getMsgLang() === 'en' ? 'active' : ''}" data-action="mc-msglang-queue:en">🇺🇸 EN</button>
       </div>
       <div style="margin-bottom:8px"><button type="button" class="btn ghost small" data-action="mc-pix-manager">❖ Llave Pix y excluidos</button></div>
       <div class="sub" style="margin-bottom:8px">Pendientes hoy: <b>${queue.length}</b> · Ya enviados hoy: <b>${queue.filter((l) => sentSet.has(l.id)).length}</b></div>
       <div>${rowsHtml}</div>`,
      'Cerrar',
      null
    );

    $('#mcReminderTime')?.addEventListener('change', (e) => setReminderTime(e.target.value));
  }

  /* ------------------------------------------------------------------------
     7. Hooks sobre vistas y acciones
     ------------------------------------------------------------------------ */

  // 7a. Inicio: recordatorio discreto de respaldo si pasaron >3 días con cartera activa
  const origRenderDashboard = renderDashboard;
  renderDashboard = function () {
    origRenderDashboard();
    updateCollectionsBadge();
    const root = $('#dashboard');
    if (!root) return;

    // Panel visual de atajos rápidos (1 toque)
    const shortcutsHtml = `<section class="mc-shortcuts-grid" aria-label="Atajos rápidos">
      <button type="button" class="mc-shortcut-tile accent" data-action="choose-payment"><span class="mc-shortcut-ico">💵</span><span>Cobrar</span></button>
      <button type="button" class="mc-shortcut-tile" data-action="add-client"><span class="mc-shortcut-ico">👤</span><span>Cliente</span></button>
      <button type="button" class="mc-shortcut-tile" data-action="add-loan"><span class="mc-shortcut-ico">▤</span><span>Crédito</span></button>
      <button type="button" class="mc-shortcut-tile" data-action="mc-open-calc"><span class="mc-shortcut-ico">🧮</span><span>Simular</span></button>
    </section>`;

    const st = dailyCollectionStats();
    const progressHtml = data.loans.length > 0 ? `<section class="mc-day-progress">
      <div class="mc-day-progress-head">
        <div><b>🎯 Meta de cobros de hoy</b><div class="sub">${st.dueOrLate > 0 ? `${st.paidTodayCount} de ${st.dueOrLate} cubiertos · quedan ${st.pendingNow}` : 'Sin cobros atrasados ni pendientes hoy'}</div></div>
        <button type="button" class="btn secondary small" data-action="mc-go-tab:collections">Cobros →</button>
      </div>
      <div class="mc-day-progress-bar"><div class="mc-day-progress-fill" style="width:${Math.max(st.dueOrLate > 0 ? 4 : 100, st.pct)}%"></div></div>
    </section>` : '';

    const onboardHtml = data.clients.length === 0 ? `<div class="card mc-onboard-card">
      <div class="row"><div class="cardtitle">👋 Empieza en 3 pasos sencillos</div><button type="button" class="btn ghost small" data-action="mc-open-guide">Ver guía</button></div>
      <div class="mc-onboard-step"><div><b>1. Crea tu primer cliente</b><div class="sub">Nombre y teléfono para recordatorios.</div></div><button type="button" class="btn primary small" data-action="add-client">＋ Cliente</button></div>
      <div class="mc-onboard-step"><div><b>2. Simula y crea un crédito</b><div class="sub">Calcula cuotas e interés al instante.</div></div><button type="button" class="btn secondary small" data-action="mc-open-calc">🧮 Simular</button></div>
      <div class="mc-onboard-step"><div><b>3. ¿Vienes de otro celular?</b><div class="sub">Trae tu respaldo JSON con un toque.</div></div><button type="button" class="btn secondary small" data-action="import-backup">📥 Importar</button></div>
    </div>` : '';

    const heroEl = root.querySelector('.hero-cash') || root.querySelector('.mc-overview');
    if (heroEl) heroEl.insertAdjacentHTML('afterend', shortcutsHtml + progressHtml + onboardHtml);
    else root.insertAdjacentHTML('afterbegin', shortcutsHtml + progressHtml + onboardHtml);
    applyUiLanguageChrome();
    translateRenderedView(root);
    if (typeof isDayClosed === 'function' && isDayClosed()) {
      const hero = root.querySelector('.hero-cash') || root.querySelector('.mc-overview');
      const reopenBanner = `<div class="card mc-backup-nudge" style="border-color:var(--green)!important">
        <div class="row">
          <div><b>🔒 Caja cerrada por hoy</b><div class="sub">¿Necesitas ingresar pagos o movimientos?</div></div>
          <button type="button" class="btn primary small" data-action="mc-reopen-cash">🔓 Abrir Caja</button>
        </div>
      </div>`;
      if (hero) hero.insertAdjacentHTML('afterend', reopenBanner);
      else root.insertAdjacentHTML('afterbegin', reopenBanner);
    }
    const days = window.MiCarteraDriveTest?.daysSinceLastBackup?.() ?? 0;
    if (data.loans.length > 0 && days >= 3) {
      const label = days === Infinity ? 'Aún no has guardado una copia de seguridad.' : `Llevas ${days} días sin guardar un respaldo.`;
      root.insertAdjacentHTML(
        'beforeend',
        `<div class="card mc-backup-nudge">
          <div class="row">
            <div><b>🛡 Protege tu cartera</b><div class="sub">${esc(label)}</div></div>
            <button type="button" class="btn primary small" data-action="drive-quick-save">Guardar copia</button>
          </div>
        </div>`
      );
    }
  };

  // 7b. Cobros: botón rápido "💬 Recordar" en cada tarjeta de cobro
  const origRenderCollections = renderCollections;
  renderCollections = function () {
    origRenderCollections();
    updateCollectionsBadge();
    const root = $('#collections');
    if (!root) return;
    const cfg = getReminderConfig();
    if (!root.querySelector('.mc-reminder-bar')) {
      root.insertAdjacentHTML(
        'afterbegin',
        `<div class="card mc-reminder-bar" style="margin-bottom:12px">
          <div class="row">
            <div><b>📲 Recordatorios WhatsApp</b><div class="sub">Envío en lote (hora meta: ${esc(cfg.time)})</div></div>
            <button type="button" class="btn mc-btn-wa small" data-action="mc-reminder-queue">Abrir cola</button>
          </div>
        </div>`
      );
    }
    root.querySelectorAll('article.card').forEach((card) => {
      if (card.querySelector('[data-action^="mc-wa-remind:"]')) return;
      const payBtn = card.querySelector('[data-action^="pay:"],[data-action^="loan-detail:"]');
      if (!payBtn) return;
      const act = payBtn.getAttribute('data-action') || '';
      const lid = act.slice(act.indexOf(':') + 1);
      const l = loan(lid);
      const c = l ? client(l.clientId) : null;
      if (!l || !c || !cleanPhone(c.phone)) return;
      const actionsBox = card.querySelector('.collection-actions') || card.querySelector('.stickyactions');
      if (actionsBox) {
        actionsBox.insertAdjacentHTML('beforeend', `<button type="button" class="btn mc-btn-wa" data-action="mc-wa-remind:${esc(lid)}">💬 Recordar</button>`);
      }
    });
  };

  // 7c. Caja: botón "📤 Compartir resumen de Caja"
  const origRenderCash = renderCash;
  renderCash = function () {
    origRenderCash();
    const root = $('#cash');
    if (!root) return;
    if (typeof isDayClosed === 'function' && isDayClosed()) {
      const disabledClose = root.querySelector('.cash-close[disabled]');
      const reopenBtn = `<button type="button" class="btn primary full cash-close" data-action="mc-reopen-cash">🔓 Reabrir Caja de hoy (para ingresar pagos o movimientos)</button>`;
      if (disabledClose) {
        disabledClose.insertAdjacentHTML('afterend', reopenBtn);
      } else {
        root.insertAdjacentHTML('afterbegin', `<div style="margin:0 0 12px">${reopenBtn}</div>`);
      }
    }
    const actions = root.querySelector('.cash-actions');
    if (actions) {
      actions.insertAdjacentHTML('afterend', `<div style="margin:0 0 12px"><button type="button" class="btn secondary" style="width:100%" data-action="mc-share-cash">📤 Compartir resumen de Caja</button></div>`);
    }
  };

  // 7d. Clientes: filtros rápidos
  const origRenderClients = renderClients;
  renderClients = function () {
    origRenderClients();
    const root = $('#clients');
    if (!root) return;
    const search = root.querySelector('#clientSearch');
    const q = (search?.value || '').trim().toLowerCase();
    const clientStatus = new Map();
    for (const c of data.clients) {
      const ls = data.loans.filter((l) => l.clientId === c.id);
      clientStatus.set(c.id, { hasDebt: ls.some((l) => balance(l) > 0.005), hasLate: ls.some((l) => overdueAmount(l) > 0.005) });
    }
    const counts = { all: data.clients.length, active: 0, late: 0, clear: 0 };
    for (const st of clientStatus.values()) {
      if (st.hasDebt) counts.active++; else counts.clear++;
      if (st.hasLate) counts.late++;
    }
    const filterHtml = `<div class="mc-filter-bar" role="group" aria-label="Filtrar clientes">
      <button type="button" class="chip ${clientFilter === 'all' ? 'active' : ''}" data-action="mc-client-filter:all">Todos (${counts.all})</button>
      <button type="button" class="chip ${clientFilter === 'active' ? 'active' : ''}" data-action="mc-client-filter:active">Con deuda (${counts.active})</button>
      <button type="button" class="chip ${clientFilter === 'late' ? 'active' : ''}" data-action="mc-client-filter:late">En mora (${counts.late})</button>
      <button type="button" class="chip ${clientFilter === 'clear' ? 'active' : ''}" data-action="mc-client-filter:clear">Sin deuda (${counts.clear})</button>
    </div>`;
    if (search) search.insertAdjacentHTML('afterend', filterHtml);
    if (clientFilter !== 'all') {
      const filtered = data.clients.filter((c) => {
        if (!`${c.name} ${c.phone || ''} ${c.document || ''}`.toLowerCase().includes(q)) return false;
        const st = clientStatus.get(c.id);
        return clientFilter === 'active' ? st.hasDebt : clientFilter === 'late' ? st.hasLate : !st.hasDebt;
      }).sort((a, b) => a.name.localeCompare(b.name));
      const bar = root.querySelector('.mc-filter-bar');
      if (bar) {
        let next = bar.nextSibling;
        while (next) { const r = next; next = next.nextSibling; r.remove(); }
        bar.insertAdjacentHTML('afterend', filtered.length ? filtered.map(cardClient).join('') : empty('Sin clientes en este filtro', 'Cambia el filtro o registra un nuevo cliente.'));
      }
    }
  };

  // 7e. Créditos: ordenamiento y Simulador
  const origRenderLoans = renderLoans;
  renderLoans = function () {
    origRenderLoans();
    const root = $('#loans');
    if (!root) return;
    const search = root.querySelector('#loanSearch');
    if (search) {
      search.insertAdjacentHTML('afterend', `<div class="mc-sort-row">
        <select id="mcLoanSort" class="mc-sort-select" aria-label="Ordenar créditos">
          <option value="recent" ${loanSort === 'recent' ? 'selected' : ''}>Orden: Más recientes</option>
          <option value="balance" ${loanSort === 'balance' ? 'selected' : ''}>Orden: Mayor saldo pendiente</option>
          <option value="overdue" ${loanSort === 'overdue' ? 'selected' : ''}>Orden: Mayor atraso</option>
          <option value="alpha" ${loanSort === 'alpha' ? 'selected' : ''}>Orden: Cliente (A–Z)</option>
        </select>
        <button type="button" class="btn secondary" data-action="mc-open-calc">🧮 Simular</button>
      </div>`);
    }
    root.querySelector('#mcLoanSort')?.addEventListener('change', (e) => { loanSort = e.target.value; renderLoans(); });
    if (loanSort !== 'recent') {
      const cards = Array.from(root.querySelectorAll('article.card'));
      if (cards.length > 1) {
        const parent = cards[0].parentNode;
        const getId = (el) => {
          const b = el.querySelector('[data-action^="loan-detail:"],[data-action^="pay:"]');
          if (!b) return '';
          const a = b.getAttribute('data-action') || '';
          return a.slice(a.indexOf(':') + 1);
        };
        cards.map((card) => {
          const l = loan(getId(card));
          const c = l ? client(l.clientId) : null;
          return { card, bal: l ? balance(l) : 0, late: l ? overdueAmount(l) : 0, name: (c?.name || '').toLowerCase() };
        }).sort((a, b) => loanSort === 'balance' ? b.bal - a.bal : loanSort === 'overdue' ? (b.late - a.late || b.bal - a.bal) : a.name.localeCompare(b.name))
          .forEach((x) => parent.appendChild(x.card));
      }
    }
  };

  // 7f. Detalle cliente y crédito: WhatsApp, Llamar, Último abono y Compartir
  const origDetailClient = detailClient;
  detailClient = function (cid) {
    origDetailClient(cid);
    const c = client(cid), body = $('#modalRoot .modalbody') || $('#modalRoot .modal');
    if (!c || !body) return;
    const resolvedPix = resolveClientPixKey(c);
    if (resolvedPix) {
      body.querySelector('.detailgrid')?.insertAdjacentHTML('afterend', `<div class="note" style="margin-top:10px">❖ <b>Llave Pix:</b> ${esc(resolvedPix)}</div>`);
    }
    if (!cleanPhone(c.phone)) return;
    body.querySelector('.detailgrid')?.insertAdjacentHTML('afterend', `<div class="mc-share-bar">
      <button type="button" class="btn mc-btn-wa" data-action="mc-wa-client:${esc(cid)}">💬 WhatsApp</button>
      <a class="btn mc-btn-call" href="tel:${esc(c.phone)}" style="text-align:center;text-decoration:none;display:inline-flex;align-items:center;justify-content:center">📞 Llamar</a>
    </div>`);
  };

  const origDetailLoan = detailLoan;
  detailLoan = function (lid) {
    origDetailLoan(lid);
    const l = loan(lid), body = $('#modalRoot .modalbody') || $('#modalRoot .modal');
    if (!l || !body) return;
    const hasPay = data.payments.some((p) => p.loanId === lid);
    body.querySelector('.detailgrid')?.insertAdjacentHTML('afterend', `<div class="mc-share-bar ${hasPay ? 'three-col' : ''}">
      <button type="button" class="btn mc-btn-wa" data-action="mc-wa-loan:${esc(lid)}">💬 Estado WhatsApp</button>
      ${hasPay ? `<button type="button" class="btn secondary" data-action="mc-wa-receipt:${esc(lid)}">🧾 Último abono</button>` : ''}
      <button type="button" class="btn secondary" data-action="mc-share-loan:${esc(lid)}">↥ Compartir</button>
    </div>`);
  };

  if (typeof addClient === 'function') {
    const origAddClient = addClient;
    addClient = function (existing = null) {
      const beforeIds = new Set(data.clients.map((c) => c.id));
      const res = origAddClient.call(this, existing);
      setTimeout(() => {
        const form = $('#activeForm');
        if (!form || form.querySelector('[name="pixKey"]')) return;
        const cfg = getPixConfig();
        const currentPix = existing
          ? String(existing.pixKey || '').trim()
          : (cfg.globalKey || '');
        const excludedCount = data.clients.filter((c) => cfg.excludedIds.includes(String(c.id))).length;

        const pixBlock = document.createElement('div');
        pixBlock.className = 'card';
        pixBlock.style.cssText = 'margin:12px 0;padding:12px';
        pixBlock.innerHTML = `
          <div class="field" style="margin:0 0 8px">
            <label for="mcClientPixKey">❖ Llave Pix para pagos (opcional)</label>
            <input id="mcClientPixKey" name="pixKey" type="text" maxlength="140" value="${esc(currentPix)}" placeholder="CPF, CNPJ, teléfono, correo o clave aleatoria">
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;margin:6px 0">
            <input type="checkbox" name="pixApplyAll" style="width:18px;height:18px;accent-color:var(--green)">
            <span>Usar esta llave Pix para todos los clientes</span>
          </label>
          <div class="sub" style="margin-top:4px">Pedirá confirmación antes de aplicarla. Excluidos: <b>${excludedCount}</b>.</div>
          <div style="margin-top:8px">
            <button type="button" class="btn ghost small" data-action="mc-pix-exclusions">🚫 Excluir ciertos clientes (${excludedCount})</button>
          </div>
        `;
        const grid = form.querySelector('.formgrid');
        if (grid) grid.insertAdjacentElement('afterend', pixBlock);
        else form.appendChild(pixBlock);

        // Guardar pixKey en el cliente y aplicar globalmente con confirmación si se marcó la casilla
        form.addEventListener('submit', () => {
          const pixVal = String(form.querySelector('[name="pixKey"]')?.value || '').trim().slice(0, 140);
          const applyAll = Boolean(form.querySelector('[name="pixApplyAll"]')?.checked);
          setTimeout(() => {
            const target = existing || data.clients.find((c) => !beforeIds.has(c.id));
            if (target) {
              target.pixKey = pixVal;
              try { save(); } catch (_) {}
            }
            if (applyAll && pixVal) {
              applyPixKeyToAllClients(pixVal, false);
            }
          }, 0);
        });
      }, 20);
      return res;
    };
  }

  if (typeof addPayment === 'function') {
    const origAddPayment = addPayment;
    addPayment = function (...args) {
      const res = origAddPayment.apply(this, args);
      attachQuickAmountChips();
      return res;
    };
  }

  // 7g. Menú rápido (+)
  const origOpenQuickMenu = openQuickMenu;
  openQuickMenu = function () {
    origOpenQuickMenu();
    const list = $('#modalRoot .menu-list');
    if (!list) return;
    list.insertAdjacentHTML('beforeend', `${btn('🔍 Buscar cliente o crédito', 'mc-global-search', 'menu-choice')}${btn('🧮 Simular crédito', 'mc-open-calc', 'menu-choice')}${btn('☁ Guardar copia rápida', 'drive-quick-save', 'menu-choice')}${btn('📊 Exportar créditos (CSV)', 'mc-csv:loans', 'menu-choice')}${btn('🎓 Guía rápida de uso', 'mc-open-guide', 'menu-choice')}`);
  };

  // 7h. Gráficos: KPIs de salud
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
    const projectedInterest = activeLoans.reduce((s, l) => s + Math.max(0, total(l) - Number(l.principal || 0)), 0);
    const recoveryPct = totalIssued > 0 ? Math.round((totalCollected / totalIssued) * 100) : 0;
    const overduePct = totalBalance > 0 ? Math.round((totalOverdue / totalBalance) * 100) : 0;
    const avgTicket = allLoans.length ? round(allLoans.reduce((s, l) => s + Number(l.principal || 0), 0) / allLoans.length) : 0;
    const kpiHtml = `<section class="mc-health-grid" aria-label="Salud de la cartera">
      <div class="mc-kpi-card"><small>Tasa de recuperación</small><div class="mc-kpi-val ${recoveryPct >= 60 ? 'good' : recoveryPct >= 30 ? 'warn' : ''}">${recoveryPct}%</div></div>
      <div class="mc-kpi-card"><small>Índice de mora</small><div class="mc-kpi-val ${overduePct >= 25 ? 'bad' : overduePct >= 10 ? 'warn' : 'good'}">${overduePct}%</div></div>
      <div class="mc-kpi-card"><small>Ticket promedio</small><div class="mc-kpi-val">${money(avgTicket)}</div></div>
      <div class="mc-kpi-card"><small>Interés proyectado activo</small><div class="mc-kpi-val good">${money(projectedInterest)}</div></div>
    </section>`;
    const weekStats = buildLast7DaysData();
    const projStats = buildNext7DaysProjection();
    const breakdown = buildPortfolioBreakdown();

    // Top 5 clientes por saldo pendiente / atraso
    const byClient = new Map();
    for (const l of activeLoans) {
      const cid = l.clientId;
      const cur = byClient.get(cid) || { cid, name: client(cid)?.name || 'Cliente', phone: client(cid)?.phone || '', balance: 0, overdue: 0 };
      cur.balance = round(cur.balance + balance(l));
      cur.overdue = round(cur.overdue + overdueAmount(l));
      byClient.set(cid, cur);
    }
    const topClients = [...byClient.values()].sort((a, b) => (b.overdue - a.overdue) || (b.balance - a.balance)).slice(0, 5);
    const maxClientBal = Math.max(1, ...topClients.map((x) => x.balance));

    const topHtml = topClients.length ? `<section class="mc-chart-card">
      <div class="mc-chart-head"><h3>🏆 Top 5 clientes con mayor exposición</h3><small>Saldo / Atraso</small></div>
      ${topClients.map((x) => {
        const w = Math.max(6, Math.round((x.balance / maxClientBal) * 100));
        return `<div class="mc-rank-row">
          <div class="mc-rank-top">
            <button type="button" class="btn ghost small" style="padding:2px 6px;border:0;text-align:left" data-action="client-detail:${esc(x.cid)}"><b>${esc(x.name)}</b></button>
            <span class="mc-sensitive"><b>${money(x.balance)}</b>${x.overdue > 0.005 ? ` · <span style="color:var(--red)">${money(x.overdue)} mora</span>` : ''}</span>
          </div>
          <div class="mc-rank-bar"><div class="mc-rank-fill ${x.overdue > 0.005 ? 'late' : ''}" style="width:${w}%"></div></div>
        </div>`;
      }).join('')}
    </section>` : '';

    const analyticsHtml = `
      ${kpiHtml}
      <section class="mc-chart-card">
        <div class="mc-chart-head">
          <h3>📈 Cobros de los últimos 7 días</h3>
          <small class="mc-sensitive">Total: <b>${money(weekStats.total7)}</b> · Prom: ${money(weekStats.avg7)}/día</small>
        </div>
        <div class="mc-svg-wrap">${render7DayBarChartSvg(weekStats)}</div>
      </section>
      <section class="mc-chart-card">
        <div class="mc-chart-head">
          <h3>🍩 Salud de la cartera activa</h3>
          <small class="mc-sensitive">Total: <b>${money(breakdown.grand)}</b></small>
        </div>
        <div class="mc-donut-layout">
          ${renderPortfolioDonutSvg(breakdown)}
          <div class="mc-legend-list">
            <div class="mc-legend-item"><span class="mc-legend-label"><i class="mc-dot" style="background:#34d399"></i>Al día (${breakdown.pctOnTime}%)</span><b class="mc-sensitive">${money(breakdown.onTime)}</b></div>
            <div class="mc-legend-item"><span class="mc-legend-label"><i class="mc-dot" style="background:#fb7185"></i>En mora (${breakdown.pctOverdue}%)</span><b class="mc-sensitive">${money(breakdown.overdue)}</b></div>
            <div class="mc-legend-item"><span class="mc-legend-label"><i class="mc-dot" style="background:#fbbf24"></i>Clavos (${breakdown.pctClavos}%)</span><b class="mc-sensitive">${money(breakdown.clavos)}</b></div>
          </div>
        </div>
      </section>
      <section class="mc-chart-card">
        <div class="mc-chart-head">
          <h3>🔮 Proyección próximos 7 días</h3>
          <small>${projStats.installmentsCount} cuota(s) programada(s)</small>
        </div>
        <div class="row">
          <div><div class="sub">Ingreso estimado si se cubren las cuotas programadas esta semana</div></div>
          <b class="mc-kpi-val good mc-sensitive">${money(projStats.projected)}</b>
        </div>
      </section>
      ${topHtml}
    `;

    const summaryBar = root.querySelector('.compact-summary');
    if (summaryBar) summaryBar.insertAdjacentHTML('afterend', analyticsHtml);
    else root.insertAdjacentHTML('afterbegin', analyticsHtml);
    translateRenderedView(root);
  };

  // 7i. Ajustes: Tema, CSV y Salud de almacenamiento
  const origRenderSettings = renderSettings;
  renderSettings = function () {
    origRenderSettings();
    const root = $('#settings');
    if (!root) return;
    const pref = getThemePref();
    const diag = storageDiagnostics();
    const cardsHtml = `
      <div class="card">
        <div class="cardtitle">${tr().uiLangTitle}</div>
        <p class="sub">${tr().uiLangDesc}</p>
        <div class="sub" style="margin-top:8px;font-weight:700">${tr().appLangLabel}</div>
        <div class="mc-theme-group" role="group" aria-label="Idioma de la app">
          <button type="button" class="mc-theme-btn ${getUiLang() === 'es' ? 'active' : ''}" data-action="mc-lang:es">🇪🇸 Español</button>
          <button type="button" class="mc-theme-btn ${getUiLang() === 'pt' ? 'active' : ''}" data-action="mc-lang:pt">🇧🇷 Português</button>
          <button type="button" class="mc-theme-btn ${getUiLang() === 'en' ? 'active' : ''}" data-action="mc-lang:en">🇺🇸 English</button>
        </div>
        <div class="sub" style="margin-top:12px;font-weight:700">${tr().msgLangLabel}</div>
        <div class="mc-theme-group" role="group" aria-label="Idioma de mensajes WhatsApp">
          <button type="button" class="mc-theme-btn ${getMsgLang() === 'pt' ? 'active' : ''}" data-action="mc-msglang:pt">🇧🇷 Português</button>
          <button type="button" class="mc-theme-btn ${getMsgLang() === 'es' ? 'active' : ''}" data-action="mc-msglang:es">🇪🇸 Español</button>
          <button type="button" class="mc-theme-btn ${getMsgLang() === 'en' ? 'active' : ''}" data-action="mc-msglang:en">🇺🇸 English</button>
        </div>
      </div>
      <div class="card">
        <div class="cardtitle">❖ Llave Pix para cobros</div>
        <p class="sub">Configura una llave Pix global para todos los clientes o excluye a clientes específicos.</p>
        <div class="sub" style="margin-bottom:10px">Llave global: <b>${esc(getPixConfig().globalKey || 'Sin definir')}</b> · Excluidos: <b>${data.clients.filter((c) => getPixConfig().excludedIds.includes(String(c.id))).length}</b></div>
        <div class="drive-actions">
          <button type="button" class="btn secondary" data-action="mc-pix-manager">❖ Configurar Pix global</button>
          <button type="button" class="btn ghost" data-action="mc-pix-exclusions">🚫 Clientes excluidos</button>
        </div>
      </div>
      <div class="card">
        <div class="cardtitle">🎨 Apariencia en iPhone</div>
        <p class="sub">Elige el tema visual. Tus datos no se ven afectados.</p>
        <div class="mc-theme-group" role="group" aria-label="Seleccionar tema">
          <button type="button" class="mc-theme-btn ${pref === 'dark' ? 'active' : ''}" data-action="mc-theme:dark">🌙 Oscuro</button>
          <button type="button" class="mc-theme-btn ${pref === 'light' ? 'active' : ''}" data-action="mc-theme:light">☀️ Claro</button>
          <button type="button" class="mc-theme-btn ${pref === 'auto' ? 'active' : ''}" data-action="mc-theme:auto">⚙️ Auto</button>
        </div>
      </div>
      <div class="card">
        <div class="cardtitle">📊 Exportar reportes (Excel / Numbers)</div>
        <p class="sub">Descarga tablas CSV listas para Excel, Sheets o Numbers.</p>
        <div class="mc-export-grid">
          <button type="button" class="btn secondary" data-action="mc-csv:loans">▤ Créditos CSV</button>
          <button type="button" class="btn secondary" data-action="mc-csv:payments">⇄ Abonos CSV</button>
          <button type="button" class="btn secondary" data-action="mc-csv:cash">▣ Caja CSV</button>
          <button type="button" class="btn secondary" data-action="mc-open-calc">🧮 Simulador</button><button type="button" class="btn secondary" data-action="mc-open-guide" style="grid-column:1/-1">🎓 Ver guía rápida interactiva</button>
        </div>
      </div>
      <div class="card">
        <div class="cardtitle">💾 Salud de almacenamiento · v${VERSION_LABEL}</div>
        <p class="sub">Safari reserva ~5 MB para datos locales. Si superas el 70%, guarda un respaldo y reduce comprobantes grandes.</p>
        <div class="mc-storage-bar" role="progressbar" aria-valuenow="${diag.pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="mc-storage-fill ${diag.level}" style="width:${Math.max(2, diag.pct)}%"></div>
        </div>
        <div class="mc-storage-meta">
          <span>Uso actual: <b>${diag.kb} KB</b> (${diag.keysCount} claves)</span>
          <span>${diag.pct}% de ~5 MB</span>
        </div>
      </div>`;
    const driveCard = root.querySelector('.drive-settings-card');
    if (driveCard) driveCard.insertAdjacentHTML('afterend', cardsHtml);
    else root.insertAdjacentHTML('beforeend', cardsHtml);
    translateRenderedView(root);
  };

  // 7j. Delegación de acciones
  const origHandleAction = handleAction;
  handleAction = function (action) {
    if (typeof action !== 'string') return origHandleAction(action);
    if (action === 'mc-global-search') { closeModal(); openGlobalSearch(); return; }
    if (action === 'mc-toggle-privacy') { togglePrivacy(); return; }
    if (action === 'mc-reopen-cash') { closeModal(); reopenCashToday(); return; }
    if (action === 'mc-share-cash') { shareOrCopyText('Resumen de Caja', buildCashShareText()); return; }
    if (action === 'mc-open-calc') { closeModal(); openLoanCalculator(); return; }
    if (action === 'mc-open-guide') { closeModal(); openDidacticGuide(); return; }
    if (action === 'mc-reminder-queue') { closeModal(); openReminderQueueModal(); return; }
    if (action === 'mc-pix-exclusions') { openPixExclusionsModal($('#settings')?.classList.contains('active')); return; }
    if (action === 'mc-pix-manager') { closeModal(); openPixGlobalManager(); return; }
    if (action.startsWith('mc-go-tab:')) { closeModal(); if (typeof showTab === 'function') showTab(action.slice(10)); return; }
    if (action.startsWith('mc-theme:')) { setTheme(action.slice(9)); return; }
    if (action.startsWith('mc-lang:')) { setUiLang(action.slice(8)); return; }
    if (action.startsWith('mc-msglang:')) { setMsgLang(action.slice(11)); return; }
    if (action.startsWith('mc-msglang-queue:')) { setMsgLang(action.slice(17)); openReminderQueueModal(); return; }
    if (action.startsWith('mc-client-filter:')) { clientFilter = action.slice(17); renderClients(); return; }
    if (action.startsWith('mc-csv:')) { exportCsv(action.slice(7)); return; }
    if (action.startsWith('mc-wa-client:')) {
      const c = client(action.slice(13));
      if (c) openWhatsApp(c.phone, buildClientGreetingText(c));
      return;
    }
    if (action.startsWith('mc-wa-loan:')) {
      const l = loan(action.slice(11));
      if (l) openWhatsApp(client(l.clientId)?.phone, buildLoanSummaryText(l));
      return;
    }
    if (action.startsWith('mc-wa-receipt:')) {
      const l = loan(action.slice(14));
      if (l) openWhatsApp(client(l.clientId)?.phone, buildLastPaymentReceiptText(l));
      return;
    }
    if (action.startsWith('mc-wa-queue:')) {
      const lid = action.slice(12);
      const l = loan(lid);
      if (l) { markReminderSent(lid); openWhatsApp(client(l.clientId)?.phone, buildCollectionReminderText(l)); openReminderQueueModal(); }
      return;
    }
    if (action.startsWith('mc-wa-remind:')) {
      const l = loan(action.slice(13));
      if (l) openWhatsApp(client(l.clientId)?.phone, buildCollectionReminderText(l));
      return;
    }
    if (action.startsWith('mc-share-loan:')) {
      const l = loan(action.slice(14));
      if (l) shareOrCopyText(`Estado de cuenta · ${l.title || 'Crédito'}`, buildLoanSummaryText(l));
      return;
    }
    return origHandleAction(action);
  };

  if (typeof render === 'function') render();

  window.MiCarteraEnhancements = {
    version: VERSION_LABEL,
    getThemePref,
    setTheme,
    isPrivacyOn,
    togglePrivacy,
    openGlobalSearch,
    openLoanCalculator,
    exportCsv,
    storageDiagnostics,
    buildLoanSummaryText,
    buildLastPaymentReceiptText,
    buildCollectionReminderText,
    buildCashShareText,
    reopenCashToday,
    openDidacticGuide,
    dailyCollectionStats,
    updateCollectionsBadge,
    buildLast7DaysData,
    buildNext7DaysProjection,
    buildPortfolioBreakdown,
    openReminderQueueModal,
    getUiLang,
    setUiLang,
    getMsgLang,
    setMsgLang,
    getPixConfig,
    savePixConfig,
    resolveClientPixKey,
    applyPixKeyToAllClients,
    openPixExclusionsModal,
    openPixGlobalManager,
  };
})();
