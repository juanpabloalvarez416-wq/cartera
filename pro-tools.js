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
    const html = origCardClientPro(c);
    if (!c?.riskFlag) return html;
    const badge = `<div style="margin-top:6px"><span class="pill red">⚠ ALTO RIESGO · NO PRESTAR</span>${c.riskNote ? `<small class="sub" style="display:block;margin-top:3px">${esc(c.riskNote)}</small>` : ''}</div>`;
    return html.replace('</article>', badge + '</article>');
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

  function highlightOverdueCards(root) {
    if (!root) return;
    const now = typeof today === 'function' ? today() : '';
    root.querySelectorAll('article.card').forEach((card) => {
      const btnEl = card.querySelector('[data-action^="pay:"],[data-action^="loan-detail:"]');
      if (!btnEl) return;
      const act = btnEl.getAttribute('data-action') || '';
      const lid = act.slice(act.indexOf(':') + 1);
      const l = loan(lid);
      if (!l || balance(l) <= 0.005) return;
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

  const origQuickMenuPro = openQuickMenu;
  openQuickMenu = function () {
    origQuickMenuPro();
    const list = $('#modalRoot .menu-list');
    if (list) {
      list.insertAdjacentHTML('beforeend', `${btn('❖ Generar QR Code Pix', 'mc-pix-qr:', 'menu-choice')}`);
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
    return origActionPro(action);
  };

  window.MiCarteraProTools = {
    version: '4.2.2',
    crc16Ccitt,
    buildPixBrCode,
    encodeQrMatrix,
    openPixQrModal,
    toggleClientRisk,
    openVisualReceiptModal,
    openRouteOrderModal,
    openMapsRouteForClients,
  };
})();
