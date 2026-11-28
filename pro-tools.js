'use strict';
/* ==========================================================================
   Mi Cartera iPhone 4.2.0 — Herramientas Pro (Versión de prueba)
   1. QR Code Pix + "Pix Copia e Cola" oficial (EMV BR Code CRC16-CCITT, 100% offline)
   2. Alertas de Riesgo y Lista Negra por cliente (aviso automático al prestar)
   3. Recibo visual en imagen PNG profesional (Canvas 2x listo para WhatsApp)
   4. Orden personalizado de recorrido en Cobros + Ruta multi-parada en Google Maps
   ========================================================================== */
(function () {
  const ROUTE_ORDER_KEY = 'micartera.route.order.v1';

  /* ------------------------------------------------------------------------
     1. Generador oficial EMV BR Code ("Pix Copia e Cola") + CRC16-CCITT
     ------------------------------------------------------------------------ */
  function emvField(id, value) {
    const str = String(value || '');
    const len = String(str.length).padStart(2, '0');
    return id + len + str;
  }

  function cleanAscii(str, maxLen) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9 .\-]/g, '')
      .trim()
      .slice(0, maxLen);
  }

  function crc16Ccitt(payload) {
    let crc = 0xffff;
    for (let i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function normalizePixKey(raw) {
    const k = String(raw || '').trim();
    if (!k) return '';
    // Email -> obligatoriamente minúsculas según especificación DICT/BCB
    if (k.includes('@')) return k.toLowerCase();
    // Clave aleatoria EVP (UUID) -> minúsculas
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return k.toLowerCase();
    // Teléfono con + (ej. +5511999998888)
    if (k.startsWith('+')) return '+' + k.replace(/\D/g, '');
    // CPF o CNPJ con puntos/guiones/barras -> solo dígitos
    if (/^[\d.\-/\s]+$/.test(k) && (k.includes('.') || k.includes('/'))) return k.replace(/\D/g, '');
    // Teléfono con paréntesis o espacios (ej. (11) 99999-8888) -> +55 + dígitos
    if (/^[\d()\-\s]+$/.test(k) && (k.includes('(') || k.includes(' '))) {
      const d = k.replace(/\D/g, '');
      return d.startsWith('55') && d.length >= 12 ? '+' + d : '+55' + d;
    }
    return k;
  }

  function buildPixBrCode({ pixKey, amount, merchantName = 'MI CARTERA', city = 'SAO PAULO', txid = '***' }) {
    const key = normalizePixKey(pixKey);
    if (!key) return '';
    const mai = emvField('00', 'br.gov.bcb.pix') + emvField('01', key);
    const name = (cleanAscii(merchantName, 25) || 'MI CARTERA').toUpperCase();
    const cityClean = (cleanAscii(city, 15) || 'SAO PAULO').toUpperCase();
    const tx = txid === '***' ? '***' : (cleanAscii(txid, 25).replace(/\s+/g, '') || '***');
    const amtNum = Number(amount);
    const amtPart = Number.isFinite(amtNum) && amtNum > 0 ? emvField('54', amtNum.toFixed(2)) : '';

    const raw =
      emvField('00', '01') +
      emvField('26', mai) +
      emvField('52', '0000') +
      emvField('53', '986') +
      amtPart +
      emvField('58', 'BR') +
      emvField('59', name) +
      emvField('60', cityClean) +
      emvField('62', emvField('05', tx)) +
      '6304';

    return raw + crc16Ccitt(raw);
  }

  /* ------------------------------------------------------------------------
     1b. Codificador QR Code ISO/IEC 18004 (Modo Byte, ECC-L, 100% offline)
     Soporta versiones 1 a 10 (hasta 271 bytes, ideal para BR Code Pix).
     ------------------------------------------------------------------------ */
  const QR_SPEC = [
    null,
    // [totalCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCenters]
    [26, 7, 1, 19, 0, 0, []],
    [44, 10, 1, 34, 0, 0, [6, 18]],
    [70, 15, 1, 55, 0, 0, [6, 22]],
    [100, 20, 1, 80, 0, 0, [6, 26]],
    [134, 26, 1, 108, 0, 0, [6, 30]],
    [172, 18, 2, 68, 0, 0, [6, 34]],
    [196, 20, 2, 78, 0, 0, [6, 22, 38]],
    [242, 24, 2, 97, 0, 0, [6, 24, 42]],
    [292, 30, 2, 116, 0, 0, [6, 26, 46]],
    [346, 18, 2, 68, 2, 69, [6, 28, 50]],
  ];

  // Tablas GF(256) para Reed-Solomon
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGf() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(dataBytes, ecLen) {
    const gen = rsGenerator(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < dataBytes.length; i++) {
      const factor = dataBytes[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  function encodeQrMatrix(text) {
    const bytes = new TextEncoder().encode(String(text || ''));
    let ver = 1;
    while (ver < QR_SPEC.length) {
      const sp = QR_SPEC[ver];
      const cap = sp[2] * sp[3] + sp[4] * sp[5];
      const overhead = ver >= 10 ? 3 : 2;
      if (bytes.length + overhead <= cap) break;
      ver++;
    }
    if (ver >= QR_SPEC.length) throw new Error('Texto demasiado largo para QR');

    const sp = QR_SPEC[ver];
    const [totalCw, ecLen, b1, d1, b2, d2, align] = sp;
    const dataCap = b1 * d1 + b2 * d2;

    // Bit buffer: Mode 0100 (Byte), length (8 o 16 bits), payload, terminator, pad
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(bytes.length, ver >= 10 ? 16 : 8);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = dataCap * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    let padToggle = 0;
    while (bits.length < maxBits) {
      pushBits(padToggle ? 0x11 : 0xec, 8);
      padToggle ^= 1;
    }

    const dataCw = new Uint8Array(dataCap);
    for (let i = 0; i < dataCap; i++) {
      let v = 0;
      for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
      dataCw[i] = v;
    }

    // Bloques + Reed-Solomon + Interleaving
    const blocks = [];
    const ecs = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = dataCw.slice(offset, offset + d1);
      offset += d1;
      blocks.push(blk);
      ecs.push(rsRemainder(blk, ecLen));
    }
    for (let i = 0; i < b2; i++) {
      const blk = dataCw.slice(offset, offset + d2);
      offset += d2;
      blocks.push(blk);
      ecs.push(rsRemainder(blk, ecLen));
    }

    const finalBytes = [];
    const maxDataLen = Math.max(d1, d2);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of blocks) if (i < blk.length) finalBytes.push(blk[i]);
    }
    for (let i = 0; i < ecLen; i++) {
      for (const ec of ecs) finalBytes.push(ec[i]);
    }

    // Matriz QR
    const size = ver * 4 + 17;
    const mat = Array.from({ length: size }, () => new Int8Array(size)); // 0=empty, 1=black, -1=white
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mat[r][c] = dark ? 1 : -1;
      isFunc[r][c] = 1;
    };

    const drawFinder = (tr, tc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark = inBox && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(tr + r, tc + c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0);
      setMod(i, 6, i % 2 === 0);
    }

    for (const r of align) {
      for (const c of align) {
        // Solo omitir las 3 esquinas que coinciden con los Finder Patterns
        if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 8) || (r >= size - 8 && c <= 8)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setMod(r + dr, c + dc, dark);
          }
        }
      }
    }

    // Reservar áreas de formato y versión
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setMod(8, i, false);
      if (!isFunc[i][8]) setMod(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      setMod(8, size - 1 - i, false);
      setMod(size - 1 - i, 8, false);
    }
    setMod(size - 8, 8, true); // Dark module

    if (ver >= 7) {
      let rem = ver << 12;
      for (let i = 17; i >= 12; i--) {
        if ((rem >> i) & 1) rem ^= (0x1f25 << (i - 12));
      }
      const vBits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >> i) & 1) === 1;
        const a = Math.floor(i / 3), b = (i % 3) + size - 11;
        setMod(a, b, bit);
        setMod(b, a, bit);
      }
    }

    // Colocar bits de datos sin máscara primero
    let bitIdx = 0;
    const totalBits = finalBytes.length * 8;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (isFunc[r][c]) continue;
          let bit = false;
          if (bitIdx < totalBits) {
            bit = ((finalBytes[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          mat[r][c] = bit ? 1 : -1;
        }
      }
      upward = !upward;
    }

    // Evaluar las 8 máscaras ISO/IEC 18004 y elegir la de menor penalización (máxima escaneabilidad)
    const MASKS = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
    ];
    // Format Info ECC-L (01) + Mask 0..7 (BCH 15,5 XOR 0x5412)
    const FMT_L = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];

    const writeFormat = (m, fmtBits) => {
      for (let i = 0; i <= 5; i++) m[8][i] = ((fmtBits >> (14 - i)) & 1) ? 1 : -1;
      m[8][7] = ((fmtBits >> 8) & 1) ? 1 : -1;
      m[8][8] = ((fmtBits >> 7) & 1) ? 1 : -1;
      m[7][8] = ((fmtBits >> 6) & 1) ? 1 : -1;
      for (let i = 9; i < 15; i++) m[14 - i][8] = ((fmtBits >> (14 - i)) & 1) ? 1 : -1;
      for (let i = 0; i < 8; i++) m[8][size - 1 - i] = ((fmtBits >> i) & 1) ? 1 : -1;
      for (let i = 8; i < 15; i++) m[size - 15 + i][8] = ((fmtBits >> i) & 1) ? 1 : -1;
    };

    const penalty = (m) => {
      let score = 0, dark = 0;
      for (let r = 0; r < size; r++) {
        let runR = 1, runC = 1;
        for (let c = 0; c < size; c++) {
          if (m[r][c] === 1) dark++;
          if (c > 0) {
            if (m[r][c] === m[r][c - 1]) { runR++; if (runR === 5) score += 3; else if (runR > 5) score += 1; } else runR = 1;
            if (m[c][r] === m[c - 1][r]) { runC++; if (runC === 5) score += 3; else if (runC > 5) score += 1; } else runC = 1;
          }
          if (r < size - 1 && c < size - 1 && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
        }
      }
      const ratio = Math.abs(Math.round((dark * 100) / (size * size)) - 50);
      score += Math.floor(ratio / 5) * 10;
      return score;
    };

    let bestMat = null, bestScore = Infinity;
    for (let mi = 0; mi < 8; mi++) {
      const cand = mat.map((row, r) => {
        const copy = new Int8Array(row);
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && MASKS[mi](r, c)) copy[c] = -copy[c];
        }
        return copy;
      });
      writeFormat(cand, FMT_L[mi]);
      const sc = penalty(cand);
      if (sc < bestScore) { bestScore = sc; bestMat = cand; }
    }

    return { size, mat: bestMat };
  }

  function drawQrOnCanvas(canvas, text, pixelSize = 240) {
    const { size, mat } = encodeQrMatrix(text);
    const quiet = 4;
    const total = size + quiet * 2;
    const scale = Math.max(2, Math.floor(pixelSize / total));
    const dim = total * scale;
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (mat[r][c] === 1) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
  }

  function openPixQrModal(lid) {
    const l = lid ? loan(lid) : null;
    const c = l ? client(l.clientId) : null;
    const enh = window.MiCarteraEnhancements;
    const pixKey = c ? enh?.resolveClientPixKey?.(c) : enh?.getPixConfig?.()?.globalKey;

    if (!pixKey) {
      openModal(
        '❖ QR Code Pix',
        `<div class="note">Este cliente aún no tiene una <b>Llave Pix</b> configurada.</div>
         <p class="sub">Configura tu llave Pix global o la llave de este cliente para generar códigos QR y Pix Copia e Cola al instante.</p>
         <div class="drive-actions">${btn('❖ Configurar llave Pix', 'mc-pix-manager', 'primary')}</div>`,
        'Cerrar',
        null
      );
      return;
    }

    const defaultAmt = l
      ? round(typeof suggestedPayment === 'function' ? suggestedPayment(l) : Math.min(balance(l), total(l) / Math.max(1, l.count || 1)))
      : 100;

    openModal(
      '❖ Cobrar con QR Pix',
      `<div class="sub" style="margin-bottom:8px">${c ? `Cliente: <b>${esc(c.name)}</b> · ` : ''}Chave Pix: <b>${esc(pixKey)}</b></div>
       <div class="field" style="margin-bottom:10px">
         <label for="mcPixAmtInput">Valor a cobrar (R$)</label>
         <input id="mcPixAmtInput" type="number" inputmode="decimal" min="0" step="0.01" value="${defaultAmt}">
       </div>
       <div style="display:flex;justify-content:center;padding:12px;background:#ffffff;border-radius:20px;margin:10px auto;max-width:264px;box-shadow:0 8px 24px rgba(0,0,0,0.28)">
         <canvas id="mcPixQrCanvas" style="width:240px;height:240px;image-rendering:pixelated"></canvas>
       </div>
       <div class="field" style="margin-top:10px">
         <label for="mcPixCodeOut">Pix Copia e Cola</label>
         <textarea id="mcPixCodeOut" rows="2" readonly style="font-size:11px;font-family:monospace"></textarea>
       </div>
       <div class="mc-share-bar">
         <button type="button" class="btn primary" id="mcCopyPixBtn">📋 Copiar código</button>
         <button type="button" class="btn mc-btn-wa" id="mcWaPixBtn">💬 Enviar WhatsApp</button>
       </div>`,
      'Cerrar',
      null
    );

    const amtInput = $('#mcPixAmtInput');
    const codeOut = $('#mcPixCodeOut');
    const canvas = $('#mcPixQrCanvas');
    let currentCode = '';

    const refresh = () => {
      const amt = Math.max(0, Number(amtInput?.value) || 0);
      currentCode = buildPixBrCode({
        pixKey,
        amount: amt,
        merchantName: 'MI CARTERA',
        city: 'SAO PAULO',
        txid: '***',
      });
      if (codeOut) codeOut.value = currentCode;
      if (canvas && currentCode) {
        try { drawQrOnCanvas(canvas, currentCode, 240); } catch (_) {}
      }
    };

    amtInput?.addEventListener('input', refresh);
    refresh();

    $('#mcCopyPixBtn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(currentCode);
        notify('Pix Copia e Cola copiado');
      } catch (_) {
        codeOut?.select();
        document.execCommand('copy');
        notify('Pix Copia e Cola copiado');
      }
    });

    $('#mcWaPixBtn')?.addEventListener('click', () => {
      const amt = Math.max(0, Number(amtInput?.value) || 0);
      const lang = enh?.getMsgLang?.() || 'pt';
      const text = lang === 'pt'
        ? `Olá tudo bem? Segue o *Pix Copia e Cola* no valor de *${money(amt)}*:\n\n${currentCode}\n\nBasta copiar e colar no aplicativo do seu banco. Muito obrigado!`
        : lang === 'en'
          ? `Hi! Here is the *Pix Copy & Paste* code for *${money(amt)}*:\n\n${currentCode}\n\nJust copy and paste it in your banking app. Thank you!`
          : `Hola, aquí tienes el código *Pix Copia e Cola* por *${money(amt)}*:\n\n${currentCode}\n\nSolo cópialo y pégalo en tu app bancaria. ¡Muchas gracias!`;
      const digits = String(c?.phone || '').replace(/[^\d]/g, '');
      const url = digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    });
  }

  /* ------------------------------------------------------------------------
     2. Alertas de Riesgo y Lista Negra por Cliente
     ------------------------------------------------------------------------ */
  function toggleClientRisk(cid) {
    const c = client(cid);
    if (!c) return;
    if (c.riskFlag) {
      if (!confirm(`¿Quitar la alerta de «Alto Riesgo / No prestar» a ${c.name}?`)) return;
      c.riskFlag = false;
      c.riskNote = '';
      try { save(); } catch (_) {}
      closeModal();
      render();
      notify(`Alerta de riesgo eliminada para ${c.name}`);
      return;
    }
    const reason = prompt(`Marcar a «${c.name}» en Lista Negra / Alto Riesgo.\nEscribe el motivo (opcional):`, 'Historial de impago o atraso grave');
    if (reason === null) return;
    c.riskFlag = true;
    c.riskNote = String(reason || '').trim().slice(0, 140);
    try { save(); } catch (_) {}
    closeModal();
    render();
    notify(`⚠ ${c.name} marcado como Alto Riesgo / No prestar`);
  }

  // Mostrar insignia roja ⚠ NO PRESTAR en tarjetas de clientes
  const origCardClientPro = cardClient;
  cardClient = function (c) {
    let html = origCardClientPro(c);
    if (c) {
      const activeLoans = data.loans.filter((l) => l.clientId === c.id && balance(l) > 0.005);
      if (activeLoans.length) {
        const badges = activeLoans.slice(0, 2).map((l) => parcelaBadgeHtml(l)).join('');
        html = html.replace('</article>', `<div style="margin-top:8px">${badges}</div></article>`);
      }
      if (c.riskFlag) {
        const riskBadge = `<div style="margin-top:6px"><span class="pill red">⚠ ALTO RIESGO · NO PRESTAR</span>${c.riskNote ? `<small class="sub" style="display:block;margin-top:3px">${esc(c.riskNote)}</small>` : ''}</div>`;
        html = html.replace('</article>', riskBadge + '</article>');
      }
    }
    return html;
  };

  // Botón para marcar/quitar Lista Negra en detailClient
  const origDetailClientPro = detailClient;
  detailClient = function (cid) {
    origDetailClientPro(cid);
    const c = client(cid), body = $('#modalRoot .modalbody') || $('#modalRoot .modal');
    if (!c || !body) return;
    const riskCard = c.riskFlag
      ? `<div class="note" style="background:rgba(244,63,94,0.16)!important;border-color:rgba(244,63,94,0.45)!important;color:#fb7185!important;margin:10px 0">
           <b>⚠ CLIENTE EN LISTA NEGRA (NO PRESTAR)</b>${c.riskNote ? `<div style="margin-top:4px">${esc(c.riskNote)}</div>` : ''}
           <div style="margin-top:8px"><button type="button" class="btn ghost small" data-action="mc-toggle-risk:${esc(cid)}">✅ Quitar de Lista Negra</button></div>
         </div>`
      : `<div style="margin:10px 0"><button type="button" class="btn danger small" data-action="mc-toggle-risk:${esc(cid)}">🚫 Marcar Alto Riesgo / Lista Negra</button></div>`;
    const grid = body.querySelector('.detailgrid');
    if (grid) grid.insertAdjacentHTML('beforebegin', riskCard);
  };

  // Advertencia automática al intentar crear crédito a un cliente en Lista Negra o con mora activa
  if (typeof addLoan === 'function') {
    const origAddLoanPro = addLoan;
    addLoan = function (...args) {
      const res = origAddLoanPro.apply(this, args);
      setTimeout(() => {
        const form = $('#activeForm');
        const sel = form?.querySelector('[name="clientId"]');
        if (!form || !sel || form.querySelector('#mcRiskWarnBox')) return;
        const warnBox = document.createElement('div');
        warnBox.id = 'mcRiskWarnBox';
        sel.closest('.field')?.insertAdjacentElement('afterend', warnBox);

        const evaluateRisk = () => {
          const c = client(sel.value);
          if (!c) { warnBox.innerHTML = ''; return; }
          const activeOverdue = data.loans
            .filter((l) => l.clientId === c.id)
            .reduce((s, l) => s + overdueAmount(l), 0);
          if (c.riskFlag) {
            warnBox.innerHTML = `<div class="note" style="background:rgba(244,63,94,0.16)!important;border-color:rgba(244,63,94,0.5)!important;color:#fb7185!important;margin:8px 0">
              <b>⚠ ALERTA: CLIENTE EN LISTA NEGRA</b><br>${esc(c.riskNote || 'Marcado como Alto Riesgo / No prestar.')}
            </div>`;
          } else if (activeOverdue > 0.005) {
            warnBox.innerHTML = `<div class="note" style="margin:8px 0">
              <b>⚠ Atención:</b> este cliente tiene <b>${money(activeOverdue)}</b> en mora activa en otro crédito.
            </div>`;
          } else {
            warnBox.innerHTML = '';
          }
        };

        sel.addEventListener('change', evaluateRisk);
        evaluateRisk();

        form.addEventListener('submit', (e) => {
          const c = client(sel.value);
          if (c?.riskFlag) {
            if (!confirm(`⚠ ATENCIÓN: «${c.name}» está marcado en LISTA NEGRA (${c.riskNote || 'Alto Riesgo'}).\n\n¿Seguro que deseas crear este crédito de todas formas?`)) {
              e.preventDefault();
              e.stopImmediatePropagation();
            }
          }
        }, true);
      }, 30);
      return res;
    };
  }

  /* ------------------------------------------------------------------------
     3. Recibo Visual en Imagen PNG profesional (Canvas 2x para WhatsApp)
     ------------------------------------------------------------------------ */
  function generateReceiptPngBlob(lid) {
    const l = loan(lid);
    if (!l) return Promise.reject(new Error('Crédito no encontrado'));
    const c = client(l.clientId);
    const ps = data.payments.filter((p) => p.loanId === lid).sort((a, b) => b.date.localeCompare(a.date));
    const lastPay = ps[0];
    if (!lastPay) return Promise.reject(new Error('Este crédito aún no tiene abonos registrados'));

    const lang = window.MiCarteraEnhancements?.getMsgLang?.() || 'pt';
    const labels = lang === 'pt'
      ? { badge: '✓ PAGAMENTO CONFIRMADO', paid: 'VALOR RECEBIDO', client: 'Cliente', loan: 'Crédito', date: 'Data do pagamento', totalPaid: 'Total pago até hoje', remaining: 'Saldo restante', footer: 'Comprovante digital · Mi Cartera' }
      : lang === 'en'
        ? { badge: '✓ PAYMENT CONFIRMED', paid: 'AMOUNT RECEIVED', client: 'Client', loan: 'Loan', date: 'Payment date', totalPaid: 'Total paid to date', remaining: 'Remaining balance', footer: 'Digital receipt · Mi Cartera' }
        : { badge: '✓ PAGO CONFIRMADO', paid: 'MONTO RECIBIDO', client: 'Cliente', loan: 'Crédito', date: 'Fecha del abono', totalPaid: 'Total pagado', remaining: 'Saldo pendiente', footer: 'Comprobante digital · Mi Cartera' };

    const W = 760, H = 940;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Fondo degradado oscuro elegante
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0f0c29');
    bg.addColorStop(0.5, '#1b1445');
    bg.addColorStop(1, '#090910');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Tarjeta central redondeada
    const drawRoundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    };

    drawRoundRect(42, 42, W - 84, H - 84, 36);
    ctx.fillStyle = '#13131f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cabecera de marca
    ctx.fillStyle = '#a78bfa';
    ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MI CARTERA', W / 2, 114);

    // Píldora verde de confirmación
    drawRoundRect(W / 2 - 190, 138, 380, 52, 26);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.18)';
    ctx.fill();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 21px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(labels.badge, W / 2, 171);

    // Monto principal
    ctx.fillStyle = '#9898ad';
    ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(labels.paid, W / 2, 246);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 68px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(money(lastPay.amount), W / 2, 326);

    // Línea divisora punteada estilo ticket
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(82, 376);
    ctx.lineTo(W - 82, 376);
    ctx.stroke();
    ctx.setLineDash([]);

    // Filas de detalle
    const rows = [
      [labels.client, c?.name || 'Cliente'],
      [labels.loan, l.title || 'Crédito'],
      [labels.date, fmtDate(lastPay.date)],
      [labels.totalPaid, money(paid(l.id))],
      [labels.remaining, money(balance(l))],
    ];

    let y = 446;
    for (const [k, v] of rows) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9898ad';
      ctx.font = '600 23px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(k, 86, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = k === labels.remaining ? '#a78bfa' : '#ffffff';
      ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(String(v).slice(0, 32), W - 86, y);

      y += 74;
    }

    // Pie
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6f6f85';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(labels.footer, W / 2, H - 82);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) reject(new Error('No se pudo generar la imagen PNG'));
        else resolve({ blob, dataUrl: canvas.toDataURL('image/png'), filename: `Recibo-${cleanAscii(c?.name || 'Cliente', 20).replace(/\s+/g, '_')}-${lastPay.date}.png` });
      }, 'image/png');
    });
  }

  async function openVisualReceiptModal(lid) {
    try {
      const { blob, dataUrl, filename } = await generateReceiptPngBlob(lid);
      openModal(
        '🖼️ Recibo visual (PNG)',
        `<div style="text-align:center;margin-bottom:12px">
           <img src="${dataUrl}" alt="Recibo de pago" style="width:100%;max-width:300px;border-radius:18px;box-shadow:0 12px 30px rgba(0,0,0,0.45)">
         </div>
         <div class="mc-share-bar">
           <button type="button" class="btn primary" id="mcShareReceiptImgBtn">📤 Compartir / WhatsApp</button>
           <button type="button" class="btn secondary" id="mcDlReceiptImgBtn">⬇ Guardar imagen</button>
         </div>`,
        'Cerrar',
        null
      );

      $('#mcShareReceiptImgBtn')?.addEventListener('click', async () => {
        try {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
            await navigator.share({ files: [file], title: 'Comprobante Mi Cartera' });
            notify('Recibo enviado');
            return;
          }
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
        downloadBlob(blob, filename);
        notify('Imagen descargada para enviar por WhatsApp');
      });

      $('#mcDlReceiptImgBtn')?.addEventListener('click', () => {
        downloadBlob(blob, filename);
        notify('Recibo guardado como imagen PNG');
      });
    } catch (err) {
      notify(String(err?.message || err));
    }
  }

  /* ------------------------------------------------------------------------
     4. Orden Personalizado de Recorrido en Cobros + Ruta en Google Maps
     ------------------------------------------------------------------------ */
  function getRouteOrderMap() {
    try {
      const all = JSON.parse(localStorage.getItem(ROUTE_ORDER_KEY) || '{}');
      return all && typeof all === 'object' ? all : {};
    } catch (_) { return {}; }
  }

  function getActiveRouteKey() {
    return window.miCarteraRoutes?.getActiveId?.() || 'default';
  }

  function getSavedClientOrder() {
    const map = getRouteOrderMap();
    const arr = map[getActiveRouteKey()];
    return Array.isArray(arr) ? arr.map(String) : [];
  }

  function saveClientOrder(ids) {
    const map = getRouteOrderMap();
    map[getActiveRouteKey()] = [...new Set(ids.map(String))];
    try { localStorage.setItem(ROUTE_ORDER_KEY, JSON.stringify(map)); } catch (_) {}
  }

  function orderedActiveClients() {
    const saved = getSavedClientOrder();
    const rank = new Map(saved.map((cid, idx) => [cid, idx]));
    const activeClientIds = new Set(
      (typeof normalLoans === 'function' ? normalLoans() : data.loans)
        .filter((l) => balance(l) > 0.005)
        .map((l) => String(l.clientId))
    );
    return data.clients
      .filter((c) => activeClientIds.has(String(c.id)))
      .sort((a, b) => {
        const ra = rank.has(String(a.id)) ? rank.get(String(a.id)) : 999999;
        const rb = rank.has(String(b.id)) ? rank.get(String(b.id)) : 999999;
        return ra !== rb ? ra - rb : a.name.localeCompare(b.name);
      });
  }

  function openMapsRouteForClients() {
    const list = orderedActiveClients();
    const stops = [];
    for (const c of list) {
      if (c.mapUrl && /query=([^&]+)/i.test(c.mapUrl)) {
        const m = c.mapUrl.match(/query=([^&]+)/i);
        if (m) stops.push(decodeURIComponent(m[1]));
      } else if (c.address && c.address.trim()) {
        stops.push(c.address.trim());
      }
      if (stops.length >= 10) break; // Límite práctico de paradas en Google Maps URL
    }
    if (!stops.length) {
      notify('Agrega dirección o ubicación en Maps a tus clientes para abrir la ruta.');
      return;
    }
    const dest = encodeURIComponent(stops[stops.length - 1]);
    const waypoints = stops.length > 1 ? '&waypoints=' + stops.slice(0, -1).map(encodeURIComponent).join('|') : '';
    const url = `https://www.google.com/maps/dir/?api=1&destination=${dest}${waypoints}&travelmode=driving`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function openRouteOrderModal() {
    let list = orderedActiveClients();
    if (!list.length) {
      notify('No hay clientes con créditos activos para ordenar.');
      return;
    }

    const renderList = () => {
      const box = $('#mcRouteOrderList');
      if (!box) return;
      box.innerHTML = list.map((c, idx) => `
        <div class="mc-queue-row">
          <div>
            <b>${idx + 1}. ${esc(c.name)}</b>
            <div class="sub">${esc(c.address || 'Sin dirección')}</div>
          </div>
          <div class="mc-search-btns">
            <button type="button" class="btn ghost small" data-move-up="${idx}" ${idx === 0 ? 'disabled' : ''}>▲</button>
            <button type="button" class="btn ghost small" data-move-down="${idx}" ${idx === list.length - 1 ? 'disabled' : ''}>▼</button>
          </div>
        </div>
      `).join('');
    };

    openModal(
      '🗺 Orden de recorrido diario',
      `<p class="sub">Usa ▲ y ▼ para ordenar los clientes en el mismo trayecto en que cobras en la calle. La vista de <b>Cobros</b> respetará este orden.</p>
       <div id="mcRouteOrderList" style="max-height:50dvh;overflow-y:auto"></div>
       <div class="drive-actions" style="margin-top:12px">
         <button type="button" class="btn secondary" data-action="mc-open-maps-route">🗺 Abrir ruta en Google Maps</button>
       </div>`,
      'Guardar orden',
      () => {
        saveClientOrder(list.map((c) => c.id));
        closeModal();
        if (typeof renderCollections === 'function' && $('#collections')?.classList.contains('active')) renderCollections();
        notify('Orden de recorrido guardado');
      }
    );

    renderList();
    $('#mcRouteOrderList')?.addEventListener('click', (e) => {
      const up = e.target.closest('[data-move-up]');
      const dn = e.target.closest('[data-move-down]');
      if (up) {
        const i = Number(up.getAttribute('data-move-up'));
        if (i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; renderList(); }
      } else if (dn) {
        const i = Number(dn.getAttribute('data-move-down'));
        if (i < list.length - 1) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; renderList(); }
      }
    });
  }

  /* ------------------------------------------------------------------------
     5. Integración en DetailLoan, Collections y Quick Menu
     ------------------------------------------------------------------------ */
  const origDetailLoanPro = detailLoan;
  detailLoan = function (lid) {
    origDetailLoanPro(lid);
    const l = loan(lid), body = $('#modalRoot .modalbody') || $('#modalRoot .modal');
    if (!l || !body) return;
    const hasPayments = data.payments.some((p) => p.loanId === lid);
    const shareBar = body.querySelector('.mc-share-bar');
    const proBar = `<div class="mc-share-bar" style="margin-top:8px">
      <button type="button" class="btn primary" data-action="mc-pix-qr:${esc(lid)}">❖ QR Code Pix</button>
      ${hasPayments ? `<button type="button" class="btn secondary" data-action="mc-visual-receipt:${esc(lid)}">🖼️ Recibo Imagen</button>` : ''}
    </div>`;
    if (shareBar) shareBar.insertAdjacentHTML('afterend', proBar);
    else body.querySelector('.detailgrid')?.insertAdjacentHTML('afterend', proBar);
  };

  function installmentProgress(l) {
    if (!l) return { paidCount: 0, totalCount: 0, remaining: 0, partial: false, pct: 0 };
    const dates = typeof dueDates === 'function' ? dueDates(l) : [];
    const totalCount = Math.max(1, Number(l.count) || dates.length || 1);
    const amounts = Array.isArray(l.scheduleAmounts) && l.scheduleAmounts.length === totalCount
      ? l.scheduleAmounts
      : (typeof makeAmounts === 'function' ? makeAmounts(l) : Array(totalCount).fill(total(l) / totalCount));
    let remPaid = Math.round(paid(l.id) * 100);
    let paidCount = 0;
    let partial = false;
    for (let i = 0; i < amounts.length; i++) {
      const req = Math.max(1, Math.round(Number(amounts[i] || 0) * 100));
      if (remPaid + 1 >= req) {
        paidCount++;
        remPaid = Math.max(0, remPaid - req);
      } else {
        if (remPaid > 1) partial = true;
        break;
      }
    }
    const remaining = Math.max(0, totalCount - paidCount);
    const pct = Math.min(100, Math.round((paidCount / totalCount) * 100));
    return { paidCount, totalCount, remaining, partial, pct };
  }

  function parcelaBadgeHtml(l) {
    const p = installmentProgress(l);
    const lang = window.MiCarteraEnhancements?.getUiLang?.() || 'es';
    const word = lang === 'pt' ? 'parcelas' : lang === 'en' ? 'installments' : 'cuotas';
    const leftWord = lang === 'pt' ? (p.remaining === 0 ? 'Quitado' : `faltam ${p.remaining}`)
      : lang === 'en' ? (p.remaining === 0 ? 'Paid off' : `${p.remaining} left`)
      : (p.remaining === 0 ? 'Pagado' : `faltan ${p.remaining}`);
    const doneClass = p.remaining === 0 ? 'done' : '';
    return `<div class="mc-parcela-pill ${doneClass}">
      <span class="mc-parcela-count">📊 <b>${p.paidCount} / ${p.totalCount}</b> ${word}</span>
      <span class="mc-parcela-left">${leftWord}</span>
    </div>`;
  }

  function highlightOverdueCards(root) {
    if (!root) return;
    const now = typeof today === 'function' ? today() : '';
    root.querySelectorAll('article.card').forEach((card) => {
      const btnEl = card.querySelector('[data-action^="pay:"],[data-action^="loan-detail:"]');
      if (!btnEl) return;
      const act = btnEl.getAttribute('data-action') || '';
      const lid = act.slice(act.indexOf(':') + 1);
      const l = loan(lid);
      if (!l) return;

      // Resaltar siempre el número de parcelas / cuotas que lleva este crédito
      if (!card.querySelector('.mc-parcela-pill')) {
        card.insertAdjacentHTML('afterbegin', parcelaBadgeHtml(l));
      }

      if (balance(l) <= 0.005) return;
      const late = overdueAmount(l);
      if (late <= 0.005) return;
      const dates = typeof dueDates === 'function' ? dueDates(l) : [];
      const lastDue = dates.length ? dates[dates.length - 1] : '';
      const isExpired = Boolean(lastDue && now && lastDue < now);
      card.classList.add(isExpired ? 'mc-card-expired' : 'mc-card-overdue');
      if (!card.querySelector('.mc-overdue-banner')) {
        const badgeText = isExpired
          ? `🚨 CRÉDITO VENCIDO · Atraso: ${money(late)}`
          : `⚠ ATRASADO · Mora acumulada: ${money(late)}`;
        card.insertAdjacentHTML('afterbegin', `<div class="mc-overdue-banner ${isExpired ? 'expired' : ''}">${badgeText}</div>`);
      }
    });
  }

  const origRenderLoansPro = renderLoans;
  renderLoans = function () {
    origRenderLoansPro();
    highlightOverdueCards($('#loans'));
  };

  const origRenderCollectionsPro = renderCollections;
  renderCollections = function () {
    origRenderCollectionsPro();
    const root = $('#collections');
    if (!root) return;

    // Inyectar botón rápido ❖ QR Pix en cada tarjeta de Cobros
    root.querySelectorAll('article.card').forEach((card) => {
      if (card.querySelector('[data-action^="mc-pix-qr:"]')) return;
      const payBtn = card.querySelector('[data-action^="pay:"],[data-action^="loan-detail:"]');
      if (!payBtn) return;
      const act = payBtn.getAttribute('data-action') || '';
      const lid = act.slice(act.indexOf(':') + 1);
      const actionsBox = card.querySelector('.collection-actions') || card.querySelector('.stickyactions');
      if (actionsBox) {
        actionsBox.insertAdjacentHTML('beforeend', `<button type="button" class="btn secondary" data-action="mc-pix-qr:${esc(lid)}">❖ QR Pix</button>`);
      }
    });

    highlightOverdueCards(root);

    // Reordenar tarjetas según el orden de recorrido guardado
    const saved = getSavedClientOrder();
    if (saved.length) {
      const rank = new Map(saved.map((cid, idx) => [cid, idx]));
      const cards = Array.from(root.querySelectorAll('article.card'));
      if (cards.length > 1) {
        const parent = cards[0].parentNode;
        cards
          .map((card, origIdx) => {
            const btnEl = card.querySelector('[data-action^="pay:"],[data-action^="loan-detail:"]');
            const lid = btnEl ? btnEl.getAttribute('data-action').slice(btnEl.getAttribute('data-action').indexOf(':') + 1) : '';
            const l = loan(lid);
            const r = l && rank.has(String(l.clientId)) ? rank.get(String(l.clientId)) : 999999;
            return { card, r, origIdx };
          })
          .sort((a, b) => (a.r !== b.r ? a.r - b.r : a.origIdx - b.origIdx))
          .forEach((item) => parent.appendChild(item.card));
      }
    }
  };


  /* ------------------------------------------------------------------------
     5. Reporte Ejecutivo Mensual Imprimible en PDF (100% offline, ES/PT/EN)
     Funciona directo en iPhone PWA usando @media print nativo sin popups.
     ------------------------------------------------------------------------ */
  function buildExecutiveReportHtml({ period = 'month', monthStr = '', includeLoans = true, includeCash = true } = {}) {
    const lang = window.MiCarteraEnhancements?.getUiLang?.() || 'es';
    const routeName = window.miCarteraRoutes?.getRegistry?.()?.routes?.find(
      (r) => r.id === window.miCarteraRoutes.getActiveId()
    )?.name || 'Ruta principal';
    const nowDay = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10);
    const activeMonth = /^\d{4}-\d{2}$/.test(monthStr) ? monthStr : nowDay.slice(0, 7);
    const isAll = period === 'all';

    const L = lang === 'pt' ? {
      title: 'Relatório Executivo da Carteira',
      route: 'Rota',
      periodLabel: isAll ? 'Todo o histórico' : `Período: ${activeMonth}`,
      generated: 'Gerado em',
      kpiCash: 'Saldo em Caixa',
      kpiActive: 'Carteira Ativa',
      kpiCollected: isAll ? 'Total Recebido' : 'Recebido no Mês',
      kpiOverdue: 'Valor em Atraso',
      kpiRecovery: 'Taxa de Recuperação',
      kpiInterest: 'Juros Projetados',
      secHealth: 'Resumo de Saúde da Carteira',
      colStatus: 'Categoria', colCount: 'Créditos', colAmount: 'Saldo',
      onTime: 'Em dia', overdue: 'Em atraso', clavos: 'Clavos', paidOff: 'Quitados',
      secLoans: 'Detalhe de Créditos Ativos',
      colClient: 'Cliente', colLoan: 'Crédito', colParc: 'Parcelas', colTotal: 'Total', colPaid: 'Pago', colBal: 'Saldo', colLate: 'Atraso',
      secCash: 'Resumo de Movimentos de Caixa',
      colDate: 'Data', colKind: 'Tipo', colConcept: 'Conceito', colAmt: 'Valor',
      noData: 'Sem registros neste período.',
      footer: 'Relatório gerado localmente por Mi Cartera iPhone 4.3.0',
    } : lang === 'en' ? {
      title: 'Executive Portfolio Report',
      route: 'Route',
      periodLabel: isAll ? 'All-time history' : `Period: ${activeMonth}`,
      generated: 'Generated on',
      kpiCash: 'Cash on Hand',
      kpiActive: 'Active Portfolio',
      kpiCollected: isAll ? 'Total Collected' : 'Collected This Month',
      kpiOverdue: 'Overdue Amount',
      kpiRecovery: 'Recovery Rate',
      kpiInterest: 'Projected Interest',
      secHealth: 'Portfolio Health Breakdown',
      colStatus: 'Category', colCount: 'Loans', colAmount: 'Balance',
      onTime: 'On time', overdue: 'Overdue', clavos: 'Clavos', paidOff: 'Paid off',
      secLoans: 'Active Loans Detail',
      colClient: 'Client', colLoan: 'Loan', colParc: 'Installments', colTotal: 'Total', colPaid: 'Paid', colBal: 'Balance', colLate: 'Overdue',
      secCash: 'Cash Movements Summary',
      colDate: 'Date', colKind: 'Type', colConcept: 'Concept', colAmt: 'Amount',
      noData: 'No records in this period.',
      footer: 'Report generated locally by Mi Cartera iPhone 4.3.0',
    } : {
      title: 'Reporte Ejecutivo de Cartera',
      route: 'Ruta',
      periodLabel: isAll ? 'Todo el historial' : `Periodo: ${activeMonth}`,
      generated: 'Generado el',
      kpiCash: 'Saldo en Caja',
      kpiActive: 'Cartera Activa',
      kpiCollected: isAll ? 'Total Cobrado' : 'Cobrado en el Mes',
      kpiOverdue: 'Mora Acumulada',
      kpiRecovery: 'Tasa de Recuperación',
      kpiInterest: 'Interés Proyectado',
      secHealth: 'Salud de la Cartera',
      colStatus: 'Categoría', colCount: 'Créditos', colAmount: 'Saldo',
      onTime: 'Al día', overdue: 'En mora', clavos: 'Clavos', paidOff: 'Pagados',
      secLoans: 'Detalle de Créditos Activos',
      colClient: 'Cliente', colLoan: 'Crédito', colParc: 'Cuotas', colTotal: 'Total', colPaid: 'Pagado', colBal: 'Saldo', colLate: 'Atraso',
      secCash: 'Resumen de Movimientos de Caja',
      colDate: 'Fecha', colKind: 'Tipo', colConcept: 'Concepto', colAmt: 'Monto',
      noData: 'Sin registros en este periodo.',
      footer: 'Reporte generado localmente por Mi Cartera iPhone 4.3.0',
    };

    const allLoans = data.loans || [];
    const activeLoans = allLoans.filter((l) => balance(l) > 0.005);
    const periodPayments = (data.payments || []).filter((p) => isAll || String(p.date || '').startsWith(activeMonth));
    const collectedPeriod = round(periodPayments.reduce((s, p) => s + Number(p.amount || 0), 0));
    const totalIssued = allLoans.reduce((s, l) => s + total(l), 0);
    const totalCollectedAll = allLoans.reduce((s, l) => s + paid(l.id), 0);
    const recoveryPct = totalIssued > 0 ? Math.round((totalCollectedAll / totalIssued) * 100) : 0;

    let onTimeAmt = 0, onTimeCnt = 0, lateAmt = 0, lateCnt = 0, clavoAmt = 0, clavoCnt = 0, paidCnt = 0;
    for (const l of allLoans) {
      const b = balance(l);
      if (b <= 0.005) { paidCnt++; continue; }
      if (typeof isClavo === 'function' && isClavo(l)) { clavoAmt += b; clavoCnt++; }
      else if (overdueAmount(l) > 0.005) { lateAmt += b; lateCnt++; }
      else { onTimeAmt += b; onTimeCnt++; }
    }
    const activeTotalBal = round(onTimeAmt + lateAmt + clavoAmt);
    const totalOverdueExact = round(activeLoans.reduce((s, l) => s + overdueAmount(l), 0));
    const projectedInterest = round(activeLoans.reduce((s, l) => s + Math.max(0, total(l) - Number(l.principal || 0)), 0));
    const cashBal = typeof cashSummary === 'function' ? (cashSummary().balance ?? data.cashBase ?? 0) : (data.cashBase ?? 0);

    const loanRows = activeLoans
      .slice()
      .sort((a, b) => overdueAmount(b) - overdueAmount(a) || balance(b) - balance(a))
      .map((l) => {
        const c = client(l.clientId);
        const p = installmentProgress(l);
        const late = overdueAmount(l);
        return `<tr>
          <td><b>${esc(c?.name || 'Cliente')}</b></td>
          <td>${esc(l.title || 'Crédito')}</td>
          <td class="num">${p.paidCount} / ${p.totalCount}</td>
          <td class="num">${money(total(l))}</td>
          <td class="num">${money(paid(l.id))}</td>
          <td class="num"><b>${money(balance(l))}</b></td>
          <td class="num ${late > 0.005 ? 'bad' : ''}">${late > 0.005 ? money(late) : '—'}</td>
        </tr>`;
      }).join('');

    const periodMovs = (data.movements || [])
      .filter((m) => isAll || String(m.date || '').startsWith(activeMonth))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, 60);

    const movRows = periodMovs.map((m) => `<tr>
      <td>${esc(fmtDate(m.date || ''))}</td>
      <td>${esc(m.kind || m.type || '')}</td>
      <td>${esc(m.concept || m.title || m.notes || '—')}</td>
      <td class="num"><b>${money(m.amount || 0)}</b></td>
    </tr>`).join('');

    return `<div class="mc-pdf-doc">
      <header class="mc-pdf-header">
        <div>
          <div class="mc-pdf-brand">MI CARTERA · ${esc(L.route.toUpperCase())}: ${esc(routeName)}</div>
          <h1>${esc(L.title)}</h1>
          <div class="mc-pdf-meta">${esc(L.periodLabel)} · ${esc(L.generated)} ${esc(fmtDate(nowDay))}</div>
        </div>
      </header>

      <section class="mc-pdf-kpis">
        <div class="mc-pdf-kpi accent"><small>${esc(L.kpiCash)}</small><b>${money(cashBal)}</b></div>
        <div class="mc-pdf-kpi"><small>${esc(L.kpiActive)}</small><b>${money(activeTotalBal)}</b></div>
        <div class="mc-pdf-kpi good"><small>${esc(L.kpiCollected)}</small><b>${money(collectedPeriod)}</b></div>
        <div class="mc-pdf-kpi ${totalOverdueExact > 0.005 ? 'bad' : ''}"><small>${esc(L.kpiOverdue)}</small><b>${money(totalOverdueExact)}</b></div>
        <div class="mc-pdf-kpi"><small>${esc(L.kpiRecovery)}</small><b>${recoveryPct}%</b></div>
        <div class="mc-pdf-kpi"><small>${esc(L.kpiInterest)}</small><b>${money(projectedInterest)}</b></div>
      </section>

      <section class="mc-pdf-sec">
        <h2>${esc(L.secHealth)}</h2>
        <table class="mc-pdf-table">
          <thead><tr><th>${esc(L.colStatus)}</th><th class="num">${esc(L.colCount)}</th><th class="num">${esc(L.colAmount)}</th></tr></thead>
          <tbody>
            <tr><td>${esc(L.onTime)}</td><td class="num">${onTimeCnt}</td><td class="num">${money(onTimeAmt)}</td></tr>
            <tr><td class="bad">${esc(L.overdue)}</td><td class="num">${lateCnt}</td><td class="num bad">${money(lateAmt)}</td></tr>
            <tr><td>${esc(L.clavos)}</td><td class="num">${clavoCnt}</td><td class="num">${money(clavoAmt)}</td></tr>
            <tr><td>${esc(L.paidOff)}</td><td class="num">${paidCnt}</td><td class="num">${money(0)}</td></tr>
          </tbody>
        </table>
      </section>

      ${includeLoans ? `<section class="mc-pdf-sec">
        <h2>${esc(L.secLoans)} (${activeLoans.length})</h2>
        ${loanRows ? `<table class="mc-pdf-table">
          <thead><tr><th>${esc(L.colClient)}</th><th>${esc(L.colLoan)}</th><th class="num">${esc(L.colParc)}</th><th class="num">${esc(L.colTotal)}</th><th class="num">${esc(L.colPaid)}</th><th class="num">${esc(L.colBal)}</th><th class="num">${esc(L.colLate)}</th></tr></thead>
          <tbody>${loanRows}</tbody>
        </table>` : `<p class="mc-pdf-empty">${esc(L.noData)}</p>`}
      </section>` : ''}

      ${includeCash ? `<section class="mc-pdf-sec">
        <h2>${esc(L.secCash)} (${periodMovs.length})</h2>
        ${movRows ? `<table class="mc-pdf-table">
          <thead><tr><th>${esc(L.colDate)}</th><th>${esc(L.colKind)}</th><th>${esc(L.colConcept)}</th><th class="num">${esc(L.colAmt)}</th></tr></thead>
          <tbody>${movRows}</tbody>
        </table>` : `<p class="mc-pdf-empty">${esc(L.noData)}</p>`}
      </section>` : ''}

      <footer class="mc-pdf-footer">${esc(L.footer)}</footer>
    </div>`;
  }

  function printExecutiveReport(opts) {
    const htmlBody = buildExecutiveReportHtml(opts);
    let sheet = document.getElementById('mcPrintSheet');
    if (sheet) sheet.remove();
    sheet = document.createElement('div');
    sheet.id = 'mcPrintSheet';
    sheet.className = 'mc-print-sheet';
    sheet.innerHTML = htmlBody;
    document.body.appendChild(sheet);

    const cleanup = () => {
      const el = document.getElementById('mcPrintSheet');
      if (el) el.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 4000);
    }, 80);
  }

  function downloadExecutiveReportHtml(opts) {
    const body = buildExecutiveReportHtml(opts);
    const fullDoc = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reporte Ejecutivo — Mi Cartera</title><style>
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;margin:0;padding:24px;color:#0f172a;background:#fff}
      .mc-pdf-doc{max-width:860px;margin:0 auto}
      .mc-pdf-header{border-bottom:2px solid #4f46e5;padding-bottom:14px;margin-bottom:20px}
      .mc-pdf-brand{font-size:11px;font-weight:800;letter-spacing:.1em;color:#4f46e5}
      .mc-pdf-header h1{margin:4px 0;font-size:24px;color:#0f172a}
      .mc-pdf-meta{font-size:12px;color:#64748b}
      .mc-pdf-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:22px}
      .mc-pdf-kpi{border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;background:#f8fafc}
      .mc-pdf-kpi.accent{background:#eef2ff;border-color:#c7d2fe}
      .mc-pdf-kpi.good b{color:#15803d}
      .mc-pdf-kpi.bad b,.bad{color:#be123c}
      .mc-pdf-kpi small{display:block;font-size:11px;color:#64748b;margin-bottom:4px}
      .mc-pdf-kpi b{font-size:18px;font-variant-numeric:tabular-nums}
      .mc-pdf-sec{margin-bottom:22px;page-break-inside:avoid}
      .mc-pdf-sec h2{font-size:15px;margin:0 0 10px;color:#1e293b;border-left:4px solid #4f46e5;padding-left:8px}
      .mc-pdf-table{width:100%;border-collapse:collapse;font-size:12px}
      .mc-pdf-table th,.mc-pdf-table td{padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:left}
      .mc-pdf-table th{background:#f1f5f9;font-weight:700;color:#334155}
      .mc-pdf-table .num{text-align:right;font-variant-numeric:tabular-nums}
      .mc-pdf-footer{margin-top:24px;padding-top:10px;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;text-align:center}
      @media print{body{padding:0}@page{margin:12mm}}
    </style></head><body>${body}</body></html>`;
    const blob = new Blob([fullDoc], { type: 'text/html;charset=utf-8' });
    const stamp = typeof today === 'function' ? today() : 'reporte';
    const filename = `Reporte-Ejecutivo-MiCartera-${stamp}.html`;
    if (navigator.share) {
      try {
        const f = new File([blob], filename, { type: 'text/html' });
        if (!navigator.canShare || navigator.canShare({ files: [f] })) {
          navigator.share({ files: [f], title: 'Reporte Ejecutivo Mi Cartera' }).catch(() => downloadBlob(blob, filename));
          return;
        }
      } catch (_) {}
    }
    downloadBlob(blob, filename);
    notify('Reporte descargado: ábrelo y elige Imprimir → Guardar como PDF');
  }

  function openExecutiveReportModal() {
    const curMonth = (typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10)).slice(0, 7);
    openModal(
      '📄 Reporte Ejecutivo PDF',
      `<p class="sub">Genera un resumen profesional listo para guardar en PDF, imprimir o compartir con tu socio.</p>
       <div class="field">
         <label for="mcRepPeriod">Periodo del reporte</label>
         <select id="mcRepPeriod">
           <option value="month" selected>Mes específico</option>
           <option value="all">Todo el historial</option>
         </select>
       </div>
       <div class="field" id="mcRepMonthWrap">
         <label for="mcRepMonth">Mes</label>
         <input id="mcRepMonth" type="month" value="${curMonth}">
       </div>
       <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin:8px 0;cursor:pointer">
         <input type="checkbox" id="mcRepIncLoans" checked style="width:18px;height:18px;accent-color:var(--accent)">
         <span>Incluir listado de créditos activos y mora</span>
       </label>
       <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin:8px 0 14px;cursor:pointer">
         <input type="checkbox" id="mcRepIncCash" checked style="width:18px;height:18px;accent-color:var(--accent)">
         <span>Incluir movimientos de Caja del periodo</span>
       </label>
       <div class="drive-actions">
         <button type="button" class="btn primary" id="mcPrintPdfBtn">🖨️ Guardar en PDF / Imprimir</button>
         <button type="button" class="btn secondary" id="mcShareHtmlBtn">📤 Compartir / Descargar archivo</button>
       </div>
       <p class="sub" style="margin-top:10px">En iPhone: al abrirse la vista de impresión, pulsa el botón <b>Compartir</b> arriba (o pellizca hacia afuera) y elige <b>Guardar en Archivos</b> para guardarlo en PDF.</p>`,
      'Cerrar',
      null
    );

    const periodSel = $('#mcRepPeriod');
    const monthWrap = $('#mcRepMonthWrap');
    periodSel?.addEventListener('change', () => {
      if (monthWrap) monthWrap.style.display = periodSel.value === 'all' ? 'none' : '';
    });

    const readOpts = () => ({
      period: periodSel?.value || 'month',
      monthStr: $('#mcRepMonth')?.value || curMonth,
      includeLoans: Boolean($('#mcRepIncLoans')?.checked),
      includeCash: Boolean($('#mcRepIncCash')?.checked),
    });

    $('#mcPrintPdfBtn')?.addEventListener('click', () => {
      const opts = readOpts();
      closeModal();
      printExecutiveReport(opts);
    });

    $('#mcShareHtmlBtn')?.addEventListener('click', () => {
      downloadExecutiveReportHtml(readOpts());
    });
  }


  /* ------------------------------------------------------------------------
     6. Calculadora Inversa de Meta de Ganancia ("¿Cuánto necesito prestar?")
     Calcula el capital necesario en la calle, lo compara con tu cartera
     activa real y estima créditos y cobro diario requerido.
     ------------------------------------------------------------------------ */
  function calculateGoalMetrics({ targetProfit, interestPct, cyclesPerMonth, avgTicket, workDays = 26 }) {
    const goal = Math.max(0, Number(targetProfit) || 0);
    const rate = Math.max(0.1, Number(interestPct) || 20) / 100;
    const cycles = Math.max(0.25, Number(cyclesPerMonth) || 1);
    const ticket = Math.max(1, Number(avgTicket) || 1000);

    const activeLoans = (typeof normalLoans === 'function' ? normalLoans() : data.loans).filter((l) => balance(l) > 0.005);
    const currentPrincipal = round(activeLoans.reduce((s, l) => s + Number(l.principal || 0), 0));

    const requiredCapital = round(goal / (rate * cycles));
    const missingCapital = round(Math.max(0, requiredCapital - currentPrincipal));
    const progressPct = requiredCapital > 0 ? Math.min(100, Math.round((currentPrincipal / requiredCapital) * 100)) : 0;
    const totalLoansNeeded = Math.ceil(requiredCapital / ticket);
    const extraLoansNeeded = Math.max(0, Math.ceil(missingCapital / ticket));
    const dailyCollectionNeeded = round((requiredCapital * (1 + rate) * cycles) / Math.max(1, workDays));

    return {
      requiredCapital,
      currentPrincipal,
      missingCapital,
      progressPct,
      totalLoansNeeded,
      extraLoansNeeded,
      dailyCollectionNeeded,
    };
  }

  function openGoalCalculatorModal() {
    const activeLoans = (typeof normalLoans === 'function' ? normalLoans() : data.loans).filter((l) => balance(l) > 0.005);
    const defaultRate = activeLoans.length
      ? round(activeLoans.reduce((s, l) => s + Number(l.interest || 0), 0) / activeLoans.length) || 20
      : 20;
    const defaultTicket = activeLoans.length
      ? round(activeLoans.reduce((s, l) => s + Number(l.principal || 0), 0) / activeLoans.length) || 1000
      : 1000;

    openModal(
      '🎯 Meta de ganancia mensual',
      `<p class="sub">Define cuánto quieres ganar al mes y calcula cuánto capital activo necesitas tener en la calle.</p>
       <div class="field">
         <label for="mcGoalProfit">Ganancia mensual deseada (R$)</label>
         <input id="mcGoalProfit" type="number" inputmode="decimal" min="100" step="100" value="5000">
       </div>
       <div class="mc-calc-grid">
         <div class="field" style="margin:0">
           <label for="mcGoalRate">Interés promedio (%)</label>
           <input id="mcGoalRate" type="number" inputmode="decimal" min="1" max="300" step="1" value="${defaultRate}">
         </div>
         <div class="field" style="margin:0">
           <label for="mcGoalCycles">Ciclos al mes</label>
           <select id="mcGoalCycles">
             <option value="1" selected>1× (cada 30 días)</option>
             <option value="1.5">1.5× (cada 20 días)</option>
             <option value="2">2× (cada 15 días)</option>
             <option value="3">3× (cada 10 días)</option>
           </select>
         </div>
       </div>
       <div class="field" style="margin-top:8px">
         <label for="mcGoalTicket">Préstamo promedio por cliente (R$)</label>
         <input id="mcGoalTicket" type="number" inputmode="decimal" min="50" step="50" value="${defaultTicket}">
       </div>
       <div class="mc-day-progress" style="margin:12px 0">
         <div class="mc-day-progress-head">
           <div><b>Avance hacia tu meta</b><div class="sub" id="mcGoalSub">—</div></div>
           <b id="mcGoalPct" style="color:var(--accent)">0%</b>
         </div>
         <div class="mc-day-progress-bar"><div class="mc-day-progress-fill" id="mcGoalFill" style="width:4%"></div></div>
       </div>
       <div class="mc-calc-grid">
         <div class="mc-calc-card highlight"><small>Capital necesario</small><div class="mc-calc-val" id="mcGoalReq">—</div></div>
         <div class="mc-calc-card"><small>Falta colocar</small><div class="mc-calc-val" id="mcGoalMiss">—</div></div>
         <div class="mc-calc-card"><small>Créditos estimados</small><div class="mc-calc-val" id="mcGoalLoans">—</div></div>
         <div class="mc-calc-card highlight"><small>Cobro diario meta</small><div class="mc-calc-val" id="mcGoalDaily">—</div></div>
       </div>`,
      'Cerrar',
      null
    );

    const update = () => {
      const m = calculateGoalMetrics({
        targetProfit: $('#mcGoalProfit')?.value,
        interestPct: $('#mcGoalRate')?.value,
        cyclesPerMonth: $('#mcGoalCycles')?.value,
        avgTicket: $('#mcGoalTicket')?.value,
      });
      if ($('#mcGoalReq')) $('#mcGoalReq').textContent = money(m.requiredCapital);
      if ($('#mcGoalMiss')) $('#mcGoalMiss').textContent = money(m.missingCapital);
      if ($('#mcGoalLoans')) $('#mcGoalLoans').textContent = `${m.totalLoansNeeded} (+${m.extraLoansNeeded})`;
      if ($('#mcGoalDaily')) $('#mcGoalDaily').textContent = money(m.dailyCollectionNeeded);
      if ($('#mcGoalPct')) $('#mcGoalPct').textContent = `${m.progressPct}%`;
      if ($('#mcGoalFill')) $('#mcGoalFill').style.width = `${Math.max(4, m.progressPct)}%`;
      if ($('#mcGoalSub')) $('#mcGoalSub').textContent = `Capital activo actual: ${money(m.currentPrincipal)}`;
    };

    ['mcGoalProfit', 'mcGoalRate', 'mcGoalCycles', 'mcGoalTicket'].forEach((fid) => {
      const el = $('#' + fid);
      if (el) { el.addEventListener('input', update); el.addEventListener('change', update); }
    });
    update();
  }


  /* ------------------------------------------------------------------------
     7. Simulador de Reinversión Compuesta ("¿Cuánto tendré en 6 o 12 meses?")
     ------------------------------------------------------------------------ */
  function simulateReinvestment({ startCapital, monthlyYieldPct, reinvestPct, months }) {
    let cap = Math.max(0, Number(startCapital) || 0);
    const rate = Math.max(0, Number(monthlyYieldPct) || 0) / 100;
    const reinv = Math.min(100, Math.max(0, Number(reinvestPct) || 0)) / 100;
    const totalMonths = Math.min(36, Math.max(1, parseInt(months, 10) || 6));

    let totalWithdrawn = 0;
    let totalProfit = 0;
    const timeline = [];
    for (let m = 1; m <= totalMonths; m++) {
      const profit = round(cap * rate);
      const reinvested = round(profit * reinv);
      const withdrawn = round(profit - reinvested);
      cap = round(cap + reinvested);
      totalWithdrawn = round(totalWithdrawn + withdrawn);
      totalProfit = round(totalProfit + profit);
      timeline.push({ month: m, capital: cap, profit, reinvested, withdrawn });
    }
    return {
      finalCapital: cap,
      totalWithdrawn,
      totalProfit,
      totalWealth: round(cap + totalWithdrawn),
      timeline,
    };
  }

  function renderReinvestSvg(timeline) {
    if (!timeline.length) return '';
    const W = 320, H = 124, baseY = 98, maxH = 70, padL = 8, padR = 8;
    const maxVal = Math.max(1, ...timeline.map((x) => x.capital));
    const step = (W - padL - padR) / timeline.length;
    const barW = Math.max(8, Math.min(26, step - 4));
    const bars = timeline.map((x, i) => {
      const cx = padL + i * step + step / 2;
      const h = Math.max(5, Math.round((x.capital / maxVal) * maxH));
      const y = baseY - h;
      const isLast = i === timeline.length - 1;
      const fill = isLast ? '#a855f7' : '#6366f1';
      const showLabel = timeline.length <= 12 || i === 0 || isLast || (i + 1) % 3 === 0;
      return `<g>
        <rect x="${(cx - barW / 2).toFixed(1)}" y="${y}" width="${barW.toFixed(1)}" height="${h}" rx="5" fill="${fill}" opacity="${isLast ? '1' : '0.82'}" />
        ${showLabel ? `<text x="${cx.toFixed(1)}" y="${baseY + 15}" text-anchor="middle" font-size="9" font-weight="${isLast ? '800' : '600'}" fill="currentColor" opacity="${isLast ? '1' : '0.65'}">M${x.month}</text>` : ''}
      </g>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">
      <line x1="6" y1="${baseY}" x2="${W - 6}" y2="${baseY}" stroke="currentColor" stroke-opacity="0.16" stroke-width="1" />
      ${bars}
    </svg>`;
  }

  function openReinvestmentModal() {
    const activeLoans = (typeof normalLoans === 'function' ? normalLoans() : data.loans).filter((l) => balance(l) > 0.005);
    const activeCap = round(activeLoans.reduce((s, l) => s + Number(l.principal || 0), 0) + (Number(data.cashBase) || 0));
    const defaultCap = activeCap > 0 ? activeCap : 5000;
    const defaultRate = activeLoans.length
      ? round(activeLoans.reduce((s, l) => s + Number(l.interest || 0), 0) / activeLoans.length) || 20
      : 20;

    openModal(
      '📈 Simulador de Reinversión',
      `<p class="sub">Proyecta cuánto crecerá tu capital si reinviertes tus ganancias mes a mes.</p>
       <div class="field">
         <label for="mcReinvCap">Capital inicial (R$)</label>
         <input id="mcReinvCap" type="number" inputmode="decimal" min="100" step="100" value="${defaultCap}">
       </div>
       <div class="mc-calc-grid">
         <div class="field" style="margin:0">
           <label for="mcReinvRate">Rendimiento mensual (%)</label>
           <input id="mcReinvRate" type="number" inputmode="decimal" min="1" max="200" step="1" value="${defaultRate}">
         </div>
         <div class="field" style="margin:0">
           <label for="mcReinvPct">Reinversión (%)</label>
           <select id="mcReinvPct">
             <option value="100" selected>100% (todo al capital)</option>
             <option value="75">75% reinvertido / 25% retiro</option>
             <option value="50">50% reinvertido / 50% retiro</option>
             <option value="25">25% reinvertido / 75% retiro</option>
           </select>
         </div>
       </div>
       <div class="field" style="margin-top:8px">
         <label for="mcReinvMonths">Horizonte de tiempo</label>
         <select id="mcReinvMonths">
           <option value="3">3 meses</option>
           <option value="6" selected>6 meses</option>
           <option value="12">12 meses (1 año)</option>
           <option value="18">18 meses</option>
           <option value="24">24 meses (2 años)</option>
         </select>
       </div>
       <div class="mc-calc-grid" style="margin-top:12px">
         <div class="mc-calc-card highlight"><small>Capital final</small><div class="mc-calc-val" id="mcReinvFinal">—</div></div>
         <div class="mc-calc-card"><small>Ganancia retirada</small><div class="mc-calc-val" id="mcReinvWith">—</div></div>
       </div>
       <div class="mc-chart-card" style="padding:12px;margin:10px 0">
         <div class="sub" style="margin-bottom:6px">Evolución mensual del capital</div>
         <div id="mcReinvChart"></div>
       </div>
       <details class="drive-advanced">
         <summary>Ver tabla mes a mes</summary>
         <div id="mcReinvTable" style="max-height:220px;overflow-y:auto;margin-top:8px"></div>
       </details>`,
      'Cerrar',
      null
    );

    const update = () => {
      const res = simulateReinvestment({
        startCapital: $('#mcReinvCap')?.value,
        monthlyYieldPct: $('#mcReinvRate')?.value,
        reinvestPct: $('#mcReinvPct')?.value,
        months: $('#mcReinvMonths')?.value,
      });
      if ($('#mcReinvFinal')) $('#mcReinvFinal').textContent = money(res.finalCapital);
      if ($('#mcReinvWith')) $('#mcReinvWith').textContent = money(res.totalWithdrawn);
      if ($('#mcReinvChart')) $('#mcReinvChart').innerHTML = renderReinvestSvg(res.timeline);
      if ($('#mcReinvTable')) {
        $('#mcReinvTable').innerHTML = res.timeline.map((r) => `
          <div class="mc-queue-row" style="padding:6px 0;font-size:12px">
            <div><b>Mes ${r.month}</b><div class="sub">Ganancia: ${money(r.profit)}${r.withdrawn > 0 ? ` · Retiro: ${money(r.withdrawn)}` : ''}</div></div>
            <b>${money(r.capital)}</b>
          </div>
        `).join('');
      }
    };

    ['mcReinvCap', 'mcReinvRate', 'mcReinvPct', 'mcReinvMonths'].forEach((fid) => {
      const el = $('#' + fid);
      if (el) { el.addEventListener('input', update); el.addEventListener('change', update); }
    });
    update();
  }

  /* ------------------------------------------------------------------------
     8. Reparto Automático para Socios / Inversionistas (Porcentajes %)
     ------------------------------------------------------------------------ */
  const PARTNERS_KEY = 'micartera.partners.v1';

  function getPartners() {
    try {
      const arr = JSON.parse(localStorage.getItem(PARTNERS_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter((x) => x && typeof x.name === 'string') : [];
    } catch (_) { return []; }
  }

  function savePartners(list) {
    try { localStorage.setItem(PARTNERS_KEY, JSON.stringify(list)); } catch (_) {}
  }

  function estimateMonthlyRealizedInterest(monthStr) {
    const targetMonth = /^\d{4}-\d{2}$/.test(monthStr) ? monthStr : (typeof today === 'function' ? today().slice(0, 7) : '');
    let estInterest = 0;
    for (const p of data.payments || []) {
      if (!String(p.date || '').startsWith(targetMonth)) continue;
      const l = loan(p.loanId);
      if (!l) continue;
      const tot = total(l);
      const ratio = tot > 0 ? Math.max(0, (tot - Number(l.principal || 0)) / tot) : 0;
      estInterest += Number(p.amount || 0) * ratio;
    }
    return round(estInterest);
  }

  function computePartnerSplit(profitPool, partnersList) {
    const pool = Math.max(0, Number(profitPool) || 0);
    const list = Array.isArray(partnersList) ? partnersList : getPartners();
    let usedPct = 0;
    const rows = list.map((ptn) => {
      const pct = Math.max(0, Math.min(100, Number(ptn.pct) || 0));
      usedPct += pct;
      return {
        id: ptn.id,
        name: ptn.name,
        capital: round(Number(ptn.capital) || 0),
        pct,
        payout: round(pool * (pct / 100)),
      };
    });
    const ownerPct = round(Math.max(0, 100 - usedPct));
    const totalPartnersPayout = round(rows.reduce((s, r) => s + r.payout, 0));
    const ownerPayout = round(Math.max(0, pool - totalPartnersPayout));
    return { pool, usedPct: round(usedPct), ownerPct, totalPartnersPayout, ownerPayout, rows };
  }

  function openPartnersModal() {
    const curMonth = (typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10)).slice(0, 7);
    const estProfit = estimateMonthlyRealizedInterest(curMonth);

    const renderBody = (profitVal) => {
      const partners = getPartners();
      const split = computePartnerSplit(profitVal, partners);
      const listHtml = split.rows.length
        ? split.rows.map((r) => `
            <div class="mc-queue-row">
              <div>
                <b>${esc(r.name)}</b> <span class="pill">${r.pct}%</span>
                <div class="sub">Aporte: ${money(r.capital)}</div>
              </div>
              <div style="text-align:right">
                <b style="color:var(--green)">${money(r.payout)}</b>
                <div><button type="button" class="btn ghost small" style="margin-top:4px;min-height:28px;padding:2px 8px" data-del-partner="${esc(r.id)}">Quitar</button></div>
              </div>
            </div>
          `).join('')
        : `<div class="note">Agrega un socio o inversionista abajo para calcular su reparto automático.</div>`;

      const outBox = $('#mcPartnersSplitBox');
      if (outBox) {
        outBox.innerHTML = `
          <div class="mc-calc-grid" style="margin:10px 0">
            <div class="mc-calc-card highlight"><small>Tu parte (${split.ownerPct}%)</small><div class="mc-calc-val">${money(split.ownerPayout)}</div></div>
            <div class="mc-calc-card"><small>Socios (${split.usedPct}%)</small><div class="mc-calc-val">${money(split.totalPartnersPayout)}</div></div>
          </div>
          ${split.usedPct > 100 ? `<div class="note" style="color:var(--red)">⚠ Los porcentajes suman ${split.usedPct}% (superan el 100%).</div>` : ''}
          <div>${listHtml}</div>
        `;
      }
      return split;
    };

    openModal(
      '🤝 Socios y Reparto de Ganancias',
      `<p class="sub">Calcula automáticamente cuánto corresponde a cada socio según la ganancia del periodo.</p>
       <div class="field">
         <label for="mcPartnerProfit">Ganancia a repartir (R$)</label>
         <input id="mcPartnerProfit" type="number" inputmode="decimal" min="0" step="50" value="${estProfit > 0 ? estProfit : 3000}">
         <div class="sub">Interés estimado cobrado en ${curMonth}: <b>${money(estProfit)}</b></div>
       </div>
       <div id="mcPartnersSplitBox"></div>
       <div class="card" style="margin:12px 0;padding:12px">
         <div class="cardtitle" style="font-size:14px;margin-bottom:8px">＋ Agregar socio / inversionista</div>
         <div class="field" style="margin-bottom:8px"><label for="mcPtnName">Nombre</label><input id="mcPtnName" type="text" maxlength="50" placeholder="Ej.: Socio Carlos"></div>
         <div class="mc-calc-grid">
           <div class="field" style="margin:0"><label for="mcPtnCap">Aporte (R$)</label><input id="mcPtnCap" type="number" inputmode="decimal" min="0" step="100" value="0"></div>
           <div class="field" style="margin:0"><label for="mcPtnPct">% Ganancia</label><input id="mcPtnPct" type="number" inputmode="decimal" min="1" max="100" step="1" value="50"></div>
         </div>
         <button type="button" class="btn secondary" id="mcAddPartnerBtn" style="width:100%;margin-top:10px">＋ Guardar socio</button>
       </div>
       <button type="button" class="btn mc-btn-wa" id="mcSharePartnersBtn" style="width:100%">💬 Compartir liquidación por WhatsApp</button>`,
      'Cerrar',
      null
    );

    const profitInput = $('#mcPartnerProfit');
    let latestSplit = renderBody(profitInput?.value || 0);
    profitInput?.addEventListener('input', () => { latestSplit = renderBody(profitInput.value); });

    $('#mcPartnersSplitBox')?.addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-partner]');
      if (!del) return;
      const pid = del.getAttribute('data-del-partner');
      savePartners(getPartners().filter((x) => x.id !== pid));
      latestSplit = renderBody(profitInput?.value || 0);
      notify('Socio eliminado');
    });

    $('#mcAddPartnerBtn')?.addEventListener('click', () => {
      const name = String($('#mcPtnName')?.value || '').trim();
      const capital = Math.max(0, Number($('#mcPtnCap')?.value) || 0);
      const pct = Math.max(0, Math.min(100, Number($('#mcPtnPct')?.value) || 0));
      if (!name || pct <= 0) { notify('Escribe un nombre y porcentaje válido.'); return; }
      const list = getPartners();
      list.push({ id: 'ptn_' + Date.now().toString(36), name, capital, pct });
      savePartners(list);
      if ($('#mcPtnName')) $('#mcPtnName').value = '';
      latestSplit = renderBody(profitInput?.value || 0);
      notify(`Socio «${name}» agregado (${pct}%)`);
    });

    $('#mcSharePartnersBtn')?.addEventListener('click', () => {
      const lang = window.MiCarteraEnhancements?.getMsgLang?.() || 'pt';
      const s = latestSplit;
      const header = lang === 'pt' ? `🤝 *Divisão de Lucros — ${curMonth}*`
        : lang === 'en' ? `🤝 *Profit Split — ${curMonth}*`
        : `🤝 *Reparto de Ganancias — ${curMonth}*`;
      const lines = [
        header,
        `${lang === 'pt' ? 'Lucro total' : lang === 'en' ? 'Total profit' : 'Ganancia total'}: *${money(s.pool)}*`,
        ...s.rows.map((r) => `• ${r.name} (${r.pct}%): *${money(r.payout)}*`),
        `• ${lang === 'pt' ? 'Sua parte' : lang === 'en' ? 'Owner share' : 'Tu parte'} (${s.ownerPct}%): *${money(s.ownerPayout)}*`,
      ];
      window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener,noreferrer');
    });
  }

  // Inyectar barra de herramientas ejecutivas en Gráficos (PDF, Meta, Reinversión, Socios)
  const origRenderChartsPro = renderCharts;
  renderCharts = function () {
    origRenderChartsPro();
    const root = $('#charts');
    if (root && !root.querySelector('.mc-exec-report-card')) {
      root.insertAdjacentHTML(
        'afterbegin',
        `<div class="card mc-exec-report-card" style="margin-bottom:12px">
          <div class="cardtitle" style="margin-bottom:10px">🚀 Herramientas Financieras</div>
          <div class="mc-export-grid" style="margin-top:0">
            <button type="button" class="btn primary small" data-action="mc-exec-report">📄 Reporte PDF</button>
            <button type="button" class="btn secondary small" data-action="mc-goal-calc">🎯 Meta Mensual</button>
            <button type="button" class="btn secondary small" data-action="mc-reinvest-calc">📈 Reinversión</button>
            <button type="button" class="btn secondary small" data-action="mc-partners-split">🤝 Socios (%)</button>
          </div>
        </div>`
      );
    }
  };

  const origQuickMenuPro = openQuickMenu;
  openQuickMenu = function () {
    origQuickMenuPro();
    const list = $('#modalRoot .menu-list');
    if (list) {
      list.insertAdjacentHTML('beforeend', `${btn('❖ Generar QR Code Pix', 'mc-pix-qr:', 'menu-choice')}${btn('📄 Reporte Ejecutivo PDF', 'mc-exec-report', 'menu-choice')}${btn('🎯 Calculadora de meta mensual', 'mc-goal-calc', 'menu-choice')}${btn('📈 Simulador de reinversión', 'mc-reinvest-calc', 'menu-choice')}${btn('🤝 Socios y reparto (%)', 'mc-partners-split', 'menu-choice')}`);
    }
  };

  const origActionPro = handleAction;
  handleAction = function (action) {
    if (typeof action !== 'string') return origActionPro(action);
    if (action.startsWith('mc-pix-qr:')) { closeModal(); openPixQrModal(action.slice(10)); return; }
    if (action.startsWith('mc-toggle-risk:')) { toggleClientRisk(action.slice(15)); return; }
    if (action.startsWith('mc-visual-receipt:')) { openVisualReceiptModal(action.slice(18)); return; }
    if (action === 'mc-route-order') { closeModal(); openRouteOrderModal(); return; }
    if (action === 'mc-open-maps-route') { openMapsRouteForClients(); return; }
    if (action === 'mc-exec-report') { closeModal(); openExecutiveReportModal(); return; }
    if (action === 'mc-goal-calc') { closeModal(); openGoalCalculatorModal(); return; }
    if (action === 'mc-reinvest-calc') { closeModal(); openReinvestmentModal(); return; }
    if (action === 'mc-partners-split') { closeModal(); openPartnersModal(); return; }
    return origActionPro(action);
  };

  window.MiCarteraProTools = {
    version: '4.6.0',
    crc16Ccitt,
    buildPixBrCode,
    encodeQrMatrix,
    openPixQrModal,
    toggleClientRisk,
    openVisualReceiptModal,
    openRouteOrderModal,
    openMapsRouteForClients,
    installmentProgress,
    buildExecutiveReportHtml,
    openExecutiveReportModal,
    calculateGoalMetrics,
    openGoalCalculatorModal,
    simulateReinvestment,
    openReinvestmentModal,
    computePartnerSplit,
    openPartnersModal,
  };
})();
