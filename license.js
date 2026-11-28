'use strict';
/* ==========================================================================
   Mi Cartera iPhone 4.6.0 — Sistema de Licencias de 30 días (ECDSA P-256)
   - Contiene ÚNICAMENTE la llave PÚBLICA (solo verifica, jamás puede falsificar claves).
   - Cada celular tiene un ID único (MC-XXXX-XXXX); la licencia solo sirve en ese celular.
   - Detecta retrocesos del reloj del dispositivo y nunca borra los datos al vencer.
   - Para poner tu número de WhatsApp en el botón "Solicitar / Renovar acceso",
     escríbelo abajo en OWNER_WHATSAPP (ejemplo: '5511999998888').
   ========================================================================== */
(function () {
  const OWNER_WHATSAPP = ''; // Opcional: pon aquí tu WhatsApp con código de país (ej. '5511999998888')
  const DEVICE_KEY = 'micartera.license.device.v1';
  const TOKEN_KEY = 'micartera.license.token.v1';
  const LAST_SEEN_KEY = 'micartera.license.lastSeen.v1';
  const PUBLIC_JWK = {"key_ops": ["verify"], "ext": true, "kty": "EC", "x": "BoipaKZIVjCZN3Ubors9N4AqGEuzPqiF_dXJf8uxzvA", "y": "zSkVfocmVHU7bcWOSbOhNjr8DyLa8PIv8wM-y6sBV0Y", "crv": "P-256"};

  let verifiedKeyPromise = null;
  let currentLicense = null; // { valid, deviceId, exp, permanent, daysLeft, reason }

  function b64UrlToBytes(str) {
    const norm = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
    const bin = atob(norm + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function getDeviceId() {
    try {
      const existing = localStorage.getItem(DEVICE_KEY);
      if (existing && /^MC-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(existing)) return existing;
    } catch (_) {}
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const arr = new Uint8Array(8);
    (window.crypto || globalThis.crypto).getRandomValues(arr);
    const part = (from, to) => Array.from(arr.slice(from, to)).map((b) => chars[b % chars.length]).join('');
    const id = `MC-${part(0, 4)}-${part(4, 8)}`;
    try { localStorage.setItem(DEVICE_KEY, id); } catch (_) {}
    return id;
  }

  function getVerifyKey() {
    if (!verifiedKeyPromise) {
      const subtle = (window.crypto || globalThis.crypto).subtle;
      verifiedKeyPromise = subtle.importKey(
        'jwk',
        PUBLIC_JWK,
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['verify']
      );
    }
    return verifiedKeyPromise;
  }

  function checkClockRollback(nowMs) {
    try {
      const prev = Number(localStorage.getItem(LAST_SEEN_KEY) || 0);
      // Tolerancia de 15 minutos por cambios de zona/NTP
      if (prev > 0 && nowMs + 15 * 60 * 1000 < prev) {
        return true;
      }
      if (nowMs > prev) localStorage.setItem(LAST_SEEN_KEY, String(nowMs));
    } catch (_) {}
    return false;
  }

  async function verifyLicenseToken(tokenStr, deviceIdOverride, nowOverride) {
    const devId = deviceIdOverride || getDeviceId();
    const now = typeof nowOverride === 'number' ? nowOverride : Date.now();
    const raw = String(tokenStr || '').trim();
    if (!raw) return { valid: false, deviceId: devId, reason: 'missing' };

    const parts = raw.split('.');
    if (parts.length !== 3 || parts[0] !== 'MC1') {
      return { valid: false, deviceId: devId, reason: 'format' };
    }

    try {
      const payloadBytes = b64UrlToBytes(parts[1]);
      const sigBytes = b64UrlToBytes(parts[2]);
      const key = await getVerifyKey();
      const subtle = (window.crypto || globalThis.crypto).subtle;
      const ok = await subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        sigBytes,
        payloadBytes
      );
      if (!ok) return { valid: false, deviceId: devId, reason: 'signature' };

      const payload = JSON.parse(new TextDecoder().decode(payloadBytes));
      if (!payload || payload.d !== devId) {
        return { valid: false, deviceId: devId, reason: 'device_mismatch' };
      }
      if (checkClockRollback(now)) {
        return { valid: false, deviceId: devId, reason: 'clock_tamper' };
      }
      const permanent = Boolean(payload.perm);
      const exp = Number(payload.exp) || 0;
      if (!permanent && now > exp) {
        return { valid: false, deviceId: devId, exp, permanent: false, daysLeft: 0, reason: 'expired' };
      }
      const daysLeft = permanent ? 9999 : Math.max(1, Math.ceil((exp - now) / 86400000));
      return { valid: true, deviceId: devId, exp, permanent, daysLeft, plan: payload.plan || 30, reason: 'ok' };
    } catch (_) {
      return { valid: false, deviceId: devId, reason: 'invalid' };
    }
  }

  function ensureGateElement() {
    let gate = document.getElementById('licenseGate');
    if (!gate) {
      gate = document.createElement('div');
      gate.id = 'licenseGate';
      gate.className = 'security-gate';
      gate.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px;overflow-y:auto;background:rgba(0,0,0,0.94);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)';
      document.body.appendChild(gate);
    }
    return gate;
  }

  function removeGate() {
    const gate = document.getElementById('licenseGate');
    if (gate) gate.remove();
    document.documentElement.classList.remove('mc-license-locked');
  }

  function reasonMessage(res) {
    if (res.reason === 'expired') {
      const dt = res.exp ? new Date(res.exp).toLocaleDateString('es') : '';
      return `Tu acceso venció el ${dt}. Renueva por 30 días para seguir usando la app. Tus datos locales siguen intactos.`;
    }
    if (res.reason === 'clock_tamper') {
      return 'Se detectó un cambio en la fecha/hora del teléfono. Corrige el reloj automático para continuar.';
    }
    if (res.reason === 'device_mismatch') {
      return 'Esa clave pertenece a otro dispositivo. Solicita una clave para el código de este teléfono.';
    }
    if (res.reason === 'signature' || res.reason === 'format' || res.reason === 'invalid') {
      return 'La clave ingresada no es válida. Verifica que la copiaste completa (empieza por MC1.).';
    }
    return 'Activa tu acceso para usar Mi Cartera en este dispositivo.';
  }

  function renderLockScreen(status, errorText = '') {
    document.documentElement.classList.add('mc-license-locked');
    const gate = ensureGateElement();
    const devId = status.deviceId || getDeviceId();
    const waDigits = String(OWNER_WHATSAPP || '').replace(/[^\d]/g, '');
    const waMsg = encodeURIComponent(`Hola, quiero activar/renovar mi acceso a Mi Cartera (30 días). Mi código de dispositivo es: ${devId}`);
    const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${waMsg}` : `https://wa.me/?text=${waMsg}`;

    gate.innerHTML = `<div class="card" style="width:100%;max-width:410px;padding:24px;border-radius:28px;border:1px solid rgba(167,139,250,0.35);background:#10101a;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.7)">
      <div style="text-align:center;margin-bottom:16px">
        <div class="brandicon" style="margin:0 auto 10px;width:48px;height:48px;font-size:22px;display:flex;align-items:center;justify-content:center">$</div>
        <h2 style="margin:0;font-size:20px">${status.reason === 'expired' ? '🔒 Acceso vencido' : '🔑 Activar Mi Cartera'}</h2>
        <p class="sub" style="margin-top:6px">${esc(errorText || reasonMessage(status))}</p>
      </div>

      <div class="detailbox" style="padding:12px 14px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div>
          <small style="display:block;font-size:11px;color:#9898ad">Código de este dispositivo</small>
          <b style="font-size:17px;letter-spacing:0.06em;color:#c4b5fd">${esc(devId)}</b>
        </div>
        <button type="button" class="btn secondary small" id="mcCopyDevIdBtn">📋 Copiar</button>
      </div>

      <a class="btn mc-btn-wa" href="${waUrl}" target="_blank" rel="noopener noreferrer" style="width:100%;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;margin-bottom:14px">
        💬 Solicitar / Renovar acceso (WhatsApp)
      </a>

      <div class="field" style="margin-bottom:10px">
        <label for="mcLicenseInput">Pega aquí tu clave de activación</label>
        <textarea id="mcLicenseInput" rows="3" placeholder="MC1.eyJkIjoi..." autocapitalize="off" autocomplete="off" spellcheck="false" style="font-family:monospace;font-size:12px"></textarea>
      </div>

      <button type="button" class="btn primary" id="mcActivateLicBtn" style="width:100%">🔓 Activar licencia</button>

      <div style="margin-top:12px;text-align:center">
        <button type="button" class="btn ghost small" id="mcLockedBackupBtn">⬇ Exportar respaldo JSON (tus datos están seguros)</button>
      </div>
    </div>`;

    gate.querySelector('#mcCopyDevIdBtn')?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(devId); notify('Código copiado: ' + devId); }
      catch (_) { prompt('Copia tu código de dispositivo:', devId); }
    });

    gate.querySelector('#mcLockedBackupBtn')?.addEventListener('click', () => {
      if (typeof exportBackup === 'function') exportBackup();
    });

    gate.querySelector('#mcActivateLicBtn')?.addEventListener('click', async () => {
      const token = String(gate.querySelector('#mcLicenseInput')?.value || '').trim();
      const check = await verifyLicenseToken(token);
      if (!check.valid) {
        renderLockScreen(check, reasonMessage(check));
        return;
      }
      try { localStorage.setItem(TOKEN_KEY, token); } catch (_) {}
      currentLicense = check;
      removeGate();
      if (typeof render === 'function') render();
      notify(check.permanent ? '✅ Licencia permanente activada' : `✅ Licencia activada (${check.daysLeft} días restantes)`);
    });
  }

  async function enforceLicense() {
    let token = '';
    try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (_) {}
    const status = await verifyLicenseToken(token);
    currentLicense = status;
    if (!status.valid) {
      renderLockScreen(status);
    } else {
      removeGate();
    }
    return status;
  }

  // Mostrar tarjeta de estado de licencia en Ajustes
  const origSettingsLic = renderSettings;
  renderSettings = function () {
    origSettingsLic();
    const root = $('#settings');
    if (!root || !currentLicense) return;
    const expStr = currentLicense.permanent
      ? 'Permanente'
      : (currentLicense.exp ? new Date(currentLicense.exp).toLocaleDateString('es') : '—');
    const badgeTone = currentLicense.permanent || currentLicense.daysLeft > 5 ? 'green' : 'amber';
    const badgeText = currentLicense.permanent ? 'Vitalicia' : `${currentLicense.daysLeft} días`;
    const cardHtml = `<div class="card">
      <div class="row">
        <div>
          <div class="cardtitle">🔑 Licencia de acceso</div>
          <div class="sub">Dispositivo: <b>${esc(getDeviceId())}</b> · Vence: <b>${esc(expStr)}</b></div>
        </div>
        <span class="pill ${badgeTone}">${esc(badgeText)}</span>
      </div>
      <div class="drive-actions" style="margin-top:10px">
        <button type="button" class="btn secondary small" data-action="mc-renew-license">🔄 Ingresar nueva clave</button>
      </div>
    </div>`;
    root.insertAdjacentHTML('afterbegin', cardHtml);
  };

  const origActionLic = handleAction;
  handleAction = function (action) {
    if (action === 'mc-renew-license') {
      renderLockScreen({ valid: false, deviceId: getDeviceId(), reason: 'manual' }, 'Ingresa una clave nueva para extender tus días de acceso.');
      return;
    }
    return origActionLic(action);
  };

  // Verificar al arrancar y al volver a abrir la app
  enforceLicense();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) enforceLicense();
  });

  window.MiCarteraLicense = {
    getDeviceId,
    verifyLicenseToken,
    enforceLicense,
    getStatus: () => currentLicense,
  };
})();
