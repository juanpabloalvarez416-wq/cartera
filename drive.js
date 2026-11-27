'use strict';
/* Mi Cartera iPhone 3.7.0 — Respaldos en 1 toque (Google Drive, iCloud, AirDrop, WhatsApp)
 * Diseñado para usuarios normales: SIN configurar Google Cloud ni IDs técnicos.
 * - Botón principal 1-toque: prepara el respaldo completo y abre el menú Compartir del iPhone
 *   (para tocar Google Drive, Guardar en Archivos/iCloud, AirDrop o WhatsApp). En PC descarga directo.
 * - Asistente "Pasar a otro celular" súper claro en 2 pasos.
 * - Seguimiento del último respaldo con recordatorio si pasaron más de 3 días.
 * - Conexión automática avanzada (Google Cloud OAuth) disponible opcionalmente en menú desplegable.
 */
(function () {
  const CONFIG_KEY = 'micartera.drive.config.v1';
  const LAST_BACKUP_KEY = 'micartera.backup.lastAt.v1';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER_NAME = 'Mi Cartera - Respaldos';
  const MAX_FILE = 125 * 1024 * 1024;
  const CLIENT_RE = /^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/;
  const PUBLISHED_CLIENT_ID = String(window.MI_CARTERA_GOOGLE_CLIENT_ID || '').trim();
  const sharedClientConfigured = CLIENT_RE.test(PUBLISHED_CLIENT_ID);

  let config = {
    clientId: sharedClientConfigured ? PUBLISHED_CLIENT_ID : '',
    mode: 'download',
    hasConsented: false,
    lastUpload: null,
  };

  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
    if (CLIENT_RE.test(String(saved.clientId || ''))) config.clientId = saved.clientId;
    if (saved.mode === 'drive' && config.clientId) config.mode = 'drive';
    if (saved.hasConsented) config.hasConsented = true;
    if (saved.lastUpload && typeof saved.lastUpload.name === 'string' && typeof saved.lastUpload.at === 'string') {
      config.lastUpload = saved.lastUpload;
    }
  } catch (_) {}

  if (sharedClientConfigured) config.clientId = PUBLISHED_CLIENT_ID;
  if (config.mode === 'drive' && !config.clientId) config.mode = 'download';

  let accessToken = '';
  let expiryAt = 0;
  let folderId = '';
  let busy = false;
  let preparedForManual = null;
  let gisPromise = null;

  const connected = () => Boolean(accessToken && Date.now() < expiryAt - 60_000);

  function persist() {
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); return true; }
    catch (_) { return false; }
  }

  function recordBackupDone(method, filename, size) {
    try {
      const info = { at: new Date().toISOString(), method, name: filename || '', size: Number(size) || 0 };
      localStorage.setItem(LAST_BACKUP_KEY, JSON.stringify(info));
    } catch (_) {}
    refreshSettings();
  }

  function getLastBackupInfo() {
    try {
      const raw = JSON.parse(localStorage.getItem(LAST_BACKUP_KEY) || 'null');
      if (raw && raw.at) return raw;
    } catch (_) {}
    if (config.lastUpload?.at) {
      return { at: config.lastUpload.at, method: 'Google Drive', name: config.lastUpload.name, size: config.lastUpload.size || 0 };
    }
    return null;
  }

  function daysSinceLastBackup() {
    const info = getLastBackupInfo();
    if (!info?.at) return Infinity;
    const ms = Date.now() - new Date(info.at).getTime();
    return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 86400000)) : Infinity;
  }

  function formatBytes(n) {
    const num = Number(n) || 0;
    if (num >= 1024 * 1024) return (num / (1024 * 1024)).toFixed(2) + ' MB';
    return Math.max(1, Math.round(num / 1024)) + ' KB';
  }

  function lastBackupSummary() {
    const info = getLastBackupInfo();
    if (!info) return { pill: 'Sin respaldo', tone: 'amber', text: 'Aún no has guardado una copia fuera de este teléfono.' };
    const days = daysSinceLastBackup();
    const dt = new Date(info.at);
    const label = Number.isNaN(+dt) ? info.at : dt.toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' });
    const method = info.method ? ` (${info.method})` : '';
    if (days <= 3) {
      return { pill: 'Al día', tone: 'green', text: `Último respaldo: ${label}${method}` };
    }
    return { pill: `Hace ${days} días`, tone: 'amber', text: `Último respaldo: ${label}${method}. Conviene guardar una copia nueva.` };
  }

  function settingsCard() {
    const status = lastBackupSummary();
    const oauthOn = !!config.clientId;
    const auth = connected();
    return `<div class="card drive-settings-card">
      <div class="cardtitle">☁ Copias en Google Drive, iCloud o Archivos</div>
      <p class="sub">Guarda <b>todas tus rutas, clientes, créditos y documentos</b> con un toque, sin configuraciones técnicas.</p>
      <div class="drive-state">
        <span class="pill ${status.tone}">${esc(status.pill)}</span>
        <span class="sub">${esc(status.text)}</span>
      </div>
      <div class="drive-actions">
        ${btn('☁ Guardar en Google Drive / iCloud', 'drive-quick-save', 'primary')}
      </div>
      <div class="drive-actions">
        ${btn('📥 Restaurar copia aquí', 'import-backup', 'secondary')}
        ${btn('📱 Pasar a otro celular', 'drive-transfer-guide', 'secondary')}
      </div>
      <div class="drive-actions">
        ${btn('⬇ Descargar archivo JSON', 'drive-download', 'ghost')}
      </div>
      <details class="drive-advanced">
        <summary>Conexión automática avanzada con Google Drive (opcional)</summary>
        <p class="sub">Solo si deseas subir y listar respaldos directo vía API de Google Cloud sin usar el menú Compartir del iPhone.</p>
        <div class="drive-actions">
          ${oauthOn ? btn(auth ? '☁ Subir directo (OAuth)' : 'Conectar Google (OAuth)', 'drive-upload', 'secondary') : btn('Configurar ID OAuth', 'drive-setup', 'secondary')}
          ${oauthOn ? btn('📥 Restaurar directo (OAuth)', 'drive-restore-list', 'ghost') : ''}
          ${btn('Abrir Google Drive', 'drive-open-site', 'ghost')}
        </div>
        ${oauthOn ? `<div class="drive-actions">${btn('Cambiar ID OAuth', 'drive-config', 'ghost')}</div>` : ''}
      </details>
    </div>`;
  }

  const renderSettingsBefore = renderSettings;
  renderSettings = function () {
    renderSettingsBefore();
    const target = document.querySelector('#settings');
    if (target) {
      const card = document.createElement('div');
      card.innerHTML = settingsCard();
      target.insertBefore(card.firstElementChild, target.firstChild);
    }
    if (config.clientId && navigator.onLine) loadGis().catch(() => {});
  };

  function refreshSettings() {
    if (typeof currentTab !== 'undefined' && currentTab === 'settings') renderSettings();
  }

  /* ------------------------------------------------------------------------
     Flujo principal 1-toque para usuarios normales (sin Google Cloud)
     ------------------------------------------------------------------------ */
  async function buildPrepared() {
    if (typeof window.MiCarteraBuildCompleteBackup !== 'function') {
      throw new Error('No está disponible la copia completa de rutas');
    }
    return window.MiCarteraBuildCompleteBackup();
  }

  function safeLocalDownload(p, methodLabel = 'Descarga local') {
    downloadBlob(p.blob, p.filename);
    recordBackupDone(methodLabel, p.filename, p.blob?.size || 0);
    notify(`Respaldo guardado: ${p.routeCount} ruta(s), ${p.totalClients ?? 0} clientes.`);
  }

  async function quickOneTapSave() {
    if (busy) {
      notify('Ya se está preparando tu respaldo…');
      return;
    }
    // Si el usuario ya tiene OAuth conectado en esta sesión, sube directo en 1 toque.
    if (config.clientId && connected()) {
      executeUploadFlow();
      return;
    }
    busy = true;
    notify('Preparando respaldo completo…');
    try {
      const prepared = await buildPrepared();
      preparedForManual = prepared;

      // Intentar hoja nativa Compartir de iPhone (permite elegir Google Drive, iCloud, Archivos, AirDrop o WhatsApp en 1 toque)
      let fileObj = null;
      let canNativeShare = false;
      try {
        fileObj = new File([prepared.blob], prepared.filename, { type: 'application/json' });
        canNativeShare = typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [fileObj] }));
      } catch (_) {
        canNativeShare = false;
      }

      if (canNativeShare && fileObj) {
        try {
          await navigator.share({
            files: [fileObj],
            title: 'Respaldo Mi Cartera',
            text: `Respaldo completo (${prepared.routeCount} ruta(s), ${prepared.totalClients ?? 0} clientes)`,
          });
          recordBackupDone('Compartido (Drive / iCloud)', prepared.filename, prepared.blob.size);
          notify('Listo: elige Google Drive o Archivos para guardar tu copia.');
          return;
        } catch (err) {
          if (err?.name === 'AbortError') {
            notify('Envío cancelado. Puedes descargarlo en JSON cuando quieras.');
            return;
          }
          // Si Safari impidió share tras el await, abrir modal con botón directo (clic fresco del usuario)
          openFreshShareModal(prepared, fileObj);
          return;
        }
      }

      // En computadora (PC/Mac sin Web Share de archivos): descarga directa + guía breve
      safeLocalDownload(prepared, 'Descarga JSON');
      openModal(
        '✅ Respaldo descargado',
        `<div class="note"><b>${esc(prepared.filename)}</b><br>${prepared.routeCount} ruta(s) · ${prepared.totalClients ?? 0} cliente(s) · ${prepared.documentCount} documento(s) · ${formatBytes(prepared.blob.size)}</div>
         <p class="sub">Para guardarlo en Google Drive desde computadora, abre Drive y arrastra este archivo a tu carpeta.</p>
         <div class="drive-actions">
           ${btn('↗ Abrir Google Drive', 'drive-open-site', 'primary')}
           ${btn('⬇ Descargar otra vez', 'drive-download-prepared', 'secondary')}
         </div>`,
        'Listo',
        () => closeModal()
      );
    } catch (err) {
      alert('No se pudo generar el respaldo: ' + String(err?.message || err));
    } finally {
      busy = false;
    }
  }

  function openFreshShareModal(prepared, fileObj) {
    openModal(
      'Guardar en Google Drive o iCloud',
      `<div class="note"><b>Copia lista:</b> ${esc(prepared.filename)}<br>${prepared.routeCount} ruta(s) · ${prepared.totalClients ?? 0} cliente(s) · ${formatBytes(prepared.blob.size)}</div>
       <p class="sub">Pulsa <b>«Elegir Google Drive / iCloud»</b> y selecciona <b>Google Drive</b> o <b>Guardar en Archivos</b> en el menú del iPhone.</p>
       <div class="drive-actions">${btn('⬇ Descargar en el teléfono', 'drive-download-prepared', 'ghost')}</div>`,
      'Elegir Google Drive / iCloud',
      () => {
        let p;
        try {
          p = navigator.share({ files: [fileObj], title: 'Respaldo Mi Cartera' });
        } catch (_) {
          safeLocalDownload(prepared, 'Descarga JSON');
          closeModal();
          return;
        }
        return Promise.resolve(p)
          .then(() => {
            recordBackupDone('Compartido (Drive / iCloud)', prepared.filename, prepared.blob.size);
            closeModal();
            notify('Respaldo enviado correctamente.');
          })
          .catch((err) => {
            if (err?.name === 'AbortError') {
              notify('Compartir cancelado.');
              return;
            }
            safeLocalDownload(prepared, 'Descarga JSON');
            closeModal();
          });
      }
    );
  }

  function openTransferGuideModal() {
    openModal(
      '📱 Pasar mi cartera a otro celular',
      `<div class="mc-step"><span>1</span><div><b>En el celular antiguo</b><p>Pulsa «Enviar copia ahora» y mándate el archivo por <b>AirDrop</b>, <b>WhatsApp</b>, <b>Google Drive</b> o <b>iCloud</b>.</p></div></div>
       <div class="mc-step"><span>2</span><div><b>En el celular nuevo</b><p>Abre Mi Cartera, entra a <b>Ajustes</b>, pulsa <b>«Restaurar copia aquí»</b> y selecciona ese archivo JSON.</p></div></div>
       <div class="note">El archivo incluye todas tus rutas, clientes, créditos, abonos, Caja y documentos adjuntos. Al terminar verás una pantalla verde confirmando todo lo restaurado.</div>
       <div class="drive-actions">
         ${btn('📤 Enviar copia ahora', 'drive-quick-save', 'primary')}
         ${btn('📥 Restaurar copia aquí', 'import-backup', 'secondary')}
       </div>`,
      'Cerrar',
      null
    );
  }

  /* ------------------------------------------------------------------------
     Opción avanzada opcional: Google Cloud OAuth directo
     ------------------------------------------------------------------------ */
  function setupWizard() {
    const currentOrigin = (location.origin && location.origin !== 'null')
      ? location.origin
      : 'https://juanpabloalvarez416-wq.github.io';
    openModal('Conexión OAuth avanzada (opcional)', `
      <p class="sub">No necesitas esto para usar Google Drive: el botón principal funciona sin configuración usando el menú Compartir del iPhone. Usa esto solo si tienes un ID OAuth de Google Cloud.</p>
      <div class="field"><label for="gclientId">ID de cliente OAuth web</label><input id="gclientId" name="clientId" autocomplete="off" autocapitalize="off" spellcheck="false" required value="${esc(config.clientId)}" placeholder="123456789-...apps.googleusercontent.com"></div>
      <p class="sub">Origen JavaScript autorizado requerido: <code>${esc(currentOrigin)}</code></p>`,
      'Guardar ID', async (f) => {
        const id = String(f.get('clientId') || '').trim();
        if (!CLIENT_RE.test(id)) { notify('El ID debe terminar en .apps.googleusercontent.com'); return; }
        if (id !== config.clientId) { accessToken = ''; expiryAt = 0; folderId = ''; config.hasConsented = false; }
        config.clientId = id;
        config.mode = 'drive';
        persist();
        closeModal();
        refreshSettings();
        loadGis().then(() => notify('ID OAuth guardado.')).catch(() => notify('ID guardado. Verifica conexión para conectar.'));
      });
  }

  function loadGis() {
    if (window.google?.accounts?.oauth2?.initTokenClient) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existing) existing.remove();
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => window.google?.accounts?.oauth2?.initTokenClient ? resolve() : reject(new Error('Google no se inicializó'));
      script.onerror = () => reject(new Error('No se pudo conectar con Google'));
      document.head.appendChild(script);
    }).catch((err) => { gisPromise = null; throw err; });
    return gisPromise;
  }

  if (config.clientId && typeof navigator !== 'undefined' && navigator.onLine) {
    setTimeout(() => { loadGis().catch(() => {}); }, 800);
  }

  function authorize(options = {}) {
    const { onSuccess = null, forceConsent = false } = options;
    if (!config.clientId) { setupWizard(); return; }
    if (!navigator.onLine) { notify('Sin conexión a internet.'); return; }
    if (!window.google?.accounts?.oauth2?.initTokenClient) {
      notify('Cargando Google… espera un segundo y vuelve a pulsar.');
      loadGis().then(() => notify('Listo. Vuelve a pulsar para conectar.')).catch(() => notify('No se pudo cargar Google.'));
      return;
    }
    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: config.clientId,
        scope: SCOPE,
        callback: (response) => {
          if (response?.error || !response?.access_token) { notify('Google no autorizó el acceso.'); return; }
          if (!String(response.scope || SCOPE).split(/\s+/).includes(SCOPE)) { notify('Falta conceder permiso de Google Drive.'); return; }
          accessToken = response.access_token;
          expiryAt = Date.now() + Math.max(60, Number(response.expires_in) || 3600) * 1000;
          folderId = '';
          config.mode = 'drive';
          config.hasConsented = true;
          persist();
          refreshSettings();
          if (typeof onSuccess === 'function') Promise.resolve(onSuccess()).catch((e) => alert(String(e?.message || e)));
          else notify('Google Drive conectado.');
        },
        error_callback: (err) => {
          const kind = String(err?.type || '');
          if (kind === 'popup_failed_to_open') alert('Safari bloqueó la ventana de Google. Puedes usar el botón principal «Guardar en Google Drive / iCloud» que no usa ventanas emergentes.');
          else if (kind !== 'popup_closed') notify('No se pudo abrir Google: ' + kind);
        },
      });
      client.requestAccessToken({ prompt: (forceConsent || !config.hasConsented) ? 'consent' : '' });
    } catch (err) { notify('Error al iniciar autorización: ' + String(err.message || err)); }
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function googleRequest(url, options = {}, retries = 2) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, { ...options, headers: { Authorization: 'Bearer ' + accessToken, ...options.headers } });
        if (res.ok) return res;
        let message = 'HTTP ' + res.status;
        try { const e = await res.json(); message = String(e?.error?.message || message).slice(0, 250); } catch (_) {}
        if (res.status === 401) { accessToken = ''; expiryAt = 0; const e = new Error('Sesión caducada.'); e.status = 401; throw e; }
        if ((res.status === 429 || res.status >= 500) && attempt < retries) { await sleep(600 * (attempt + 1)); continue; }
        const err = new Error('Google Drive respondió: ' + message); err.status = res.status; throw err;
      } catch (err) {
        lastErr = err;
        if (err?.status && err.status < 500 && err.status !== 429) throw err;
        if (attempt < retries) { await sleep(600 * (attempt + 1)); continue; }
      }
    }
    throw lastErr || new Error('No hubo respuesta de Google Drive');
  }

  async function ensureFolder(forceRefresh = false) {
    if (folderId && !forceRefresh) return folderId;
    folderId = '';
    const query = `name = '${FOLDER_NAME.replaceAll("'", "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const lookup = await googleRequest('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q: query, fields: 'files(id,name)', pageSize: '50' }));
    const listing = await lookup.json();
    let id = Array.isArray(listing.files) ? listing.files.find((x) => x.name === FOLDER_NAME)?.id : null;
    if (!id) {
      const made = await googleRequest('https://www.googleapis.com/drive/v3/files?fields=id,name', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
      });
      id = (await made.json()).id;
    }
    if (!id) throw new Error('Google Drive no devolvió la carpeta');
    folderId = id;
    return id;
  }

  async function uploadMultipart(blob, name, parent) {
    const boundary = 'micartera_' + Math.random().toString(36).slice(2);
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify({ name, mimeType: 'application/json', parents: [parent] }),
      `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
      blob, `\r\n--${boundary}--\r\n`,
    ], { type: 'multipart/related; boundary=' + boundary });
    const result = await googleRequest('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,webViewLink', {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body,
    });
    return result.json();
  }

  async function uploadResumable(blob, name, parent) {
    const start = await googleRequest('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,webViewLink', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json', 'X-Upload-Content-Length': String(blob.size) },
      body: JSON.stringify({ name, mimeType: 'application/json', parents: [parent] }),
    });
    const location = start.headers.get('Location');
    if (!location || !/^https:\/\/(?:[a-z0-9-]+\.)*googleapis\.com\//i.test(location)) throw new Error('Drive no autorizó la subida grande');
    return (await googleRequest(location, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: blob })).json();
  }

  async function uploadToDrive(prepared) {
    if (!connected()) throw new Error('Autorización caducada.');
    if (!navigator.onLine) throw new Error('No hay internet.');
    const blob = prepared?.blob;
    if (!(blob instanceof Blob) || blob.size < 2 || blob.size > MAX_FILE) throw new Error('Archivo inválido');
    const doUpload = async (parent) => blob.size <= 4 * 1024 * 1024 ? uploadMultipart(blob, prepared.filename, parent) : uploadResumable(blob, prepared.filename, parent);
    let parent = await ensureFolder(false);
    let uploaded;
    try { uploaded = await doUpload(parent); }
    catch (err) {
      if (err?.status === 404) { parent = await ensureFolder(true); uploaded = await doUpload(parent); }
      else throw err;
    }
    if (!uploaded?.id) throw new Error('Google Drive no confirmó el guardado.');
    const remoteSize = Number(uploaded.size || blob.size);
    config.lastUpload = { at: new Date().toISOString(), name: prepared.filename, id: String(uploaded.id), size: remoteSize };
    persist();
    recordBackupDone('Google Drive', prepared.filename, remoteSize);
    notify(`Respaldo confirmado en Drive (${formatBytes(remoteSize)})`);
    return uploaded;
  }

  async function listDriveBackups() {
    const parent = await ensureFolder(false);
    const query = `'${parent}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`;
    const res = await googleRequest('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q: query, fields: 'files(id,name,size,modifiedTime)', orderBy: 'modifiedTime desc', pageSize: '20' }));
    const body = await res.json();
    return Array.isArray(body.files) ? body.files : [];
  }

  async function downloadAndRestoreDriveFile(fileId, fileName) {
    if (busy) return;
    busy = true;
    notify('Descargando respaldo desde Google Drive…');
    try {
      const res = await googleRequest(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
      const raw = JSON.parse((await res.text()).replace(/^\uFEFF/, ''));
      await window.miCarteraRoutes.restoreFromObject(raw, false);
    } catch (err) {
      alert(`No se pudo restaurar «${fileName}»:\n\n` + String(err?.message || err));
    } finally { busy = false; }
  }

  async function openDriveRestoreList() {
    if (busy) return;
    if (!config.clientId) { setupWizard(); return; }
    if (!connected()) { authorize({ onSuccess: openDriveRestoreList }); return; }
    busy = true;
    notify('Buscando respaldos en Google Drive…');
    try {
      const files = await listDriveBackups();
      if (!files.length) {
        openModal('Respaldos en Google Drive', `<div class="note">No hay respaldos en <b>${esc(FOLDER_NAME)}</b>.</div>`, 'Cerrar', null);
        return;
      }
      const listHtml = files.map((f) => {
        const dt = f.modifiedTime ? new Date(f.modifiedTime).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }) : '';
        return `<div class="route-item" style="margin-bottom:10px"><div class="row"><div class="route-item-info"><b>${esc(f.name)}</b><small>${esc(dt)} · ${esc(formatBytes(f.size))}</small></div><button type="button" class="btn primary small" data-drive-file-id="${esc(f.id)}" data-drive-file-name="${esc(f.name)}">Restaurar</button></div></div>`;
      }).join('');
      openModal('Restaurar desde Google Drive', `<div id="mcDriveFileList">${listHtml}</div>`, 'Cerrar', null);
      $('#mcDriveFileList')?.addEventListener('click', (e) => {
        const b = e.target.closest('[data-drive-file-id]');
        if (!b) return;
        closeModal();
        downloadAndRestoreDriveFile(b.getAttribute('data-drive-file-id'), b.getAttribute('data-drive-file-name') || 'respaldo.json');
      });
    } catch (err) { alert('No se pudieron listar los respaldos:\n\n' + String(err?.message || err)); }
    finally { busy = false; }
  }

  async function executeUploadFlow() {
    if (busy) return;
    busy = true;
    notify('Subiendo respaldo a Google Drive…');
    try {
      const prepared = await buildPrepared();
      try { await uploadToDrive(prepared); }
      catch (err) { safeLocalDownload(prepared, 'Descarga de emergencia'); alert('No se pudo subir directo a Drive (' + String(err.message || err) + '). Se guardó una copia local en tu dispositivo.'); }
    } catch (err) { alert('No se pudo generar el respaldo: ' + String(err.message || err)); }
    finally { busy = false; }
  }

  async function deliverBackup(prepared) {
    if (config.mode === 'drive' && connected()) {
      try { await uploadToDrive(prepared); return; } catch (_) {}
    }
    safeLocalDownload(prepared, 'Descarga JSON');
  }
  window.MiCarteraBackupDelivery = deliverBackup;

  function directUploadAction() {
    if (!config.clientId) { quickOneTapSave(); return; }
    if (!connected()) { authorize({ onSuccess: executeUploadFlow }); return; }
    executeUploadFlow();
  }

  async function localDownloadAction() {
    if (busy) return;
    busy = true;
    try { safeLocalDownload(await buildPrepared(), 'Descarga JSON'); }
    catch (err) { alert('No se pudo crear el respaldo: ' + String(err.message || err)); }
    finally { busy = false; }
  }

  function downloadPrepared() {
    if (!preparedForManual) { localDownloadAction(); return; }
    safeLocalDownload(preparedForManual, 'Descarga JSON');
  }

  function openDriveSite() { window.open('https://drive.google.com/drive/my-drive', '_blank', 'noopener,noreferrer'); }

  const previousAction = handleAction;
  handleAction = function (action) {
    if (action === 'drive-quick-save' || action === 'drive-prepare-share') { quickOneTapSave(); return; }
    if (action === 'drive-transfer-guide') { openTransferGuideModal(); return; }
    if (action === 'drive-setup' || action === 'drive-config') { setupWizard(); return; }
    if (action === 'drive-authorize') { authorize({ forceConsent: false }); return; }
    if (action === 'drive-upload') { directUploadAction(); return; }
    if (action === 'drive-restore-list') { openDriveRestoreList(); return; }
    if (action === 'drive-download') { localDownloadAction(); return; }
    if (action === 'drive-download-prepared') { downloadPrepared(); return; }
    if (action === 'drive-open-site') { openDriveSite(); return; }
    return previousAction(action);
  };

  window.MiCarteraDriveTest = {
    getStatus: () => ({ mode: config.mode, connected: connected(), lastUpload: config.lastUpload, lastBackup: getLastBackupInfo(), daysSince: daysSinceLastBackup() }),
    settingsCard,
    quickOneTapSave,
    uploadToDrive,
    listDriveBackups,
    deliverBackup,
    buildPrepared,
    daysSinceLastBackup,
  };
})();
