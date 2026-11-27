'use strict';
/* Mi Cartera iPhone 3.6.1 — Copias de seguridad y restauración en Google Drive.
 * La PWA nunca guarda contraseñas, refresh tokens ni access tokens permanentes.
 * Mejoras 3.6.1:
 * - Precarga de Google Identity Services al iniciar (evita doble toque en Safari).
 * - Reconexión automática en el clic de Guardar o Restaurar si el token caducó.
 * - Reintentos automáticos ante errores temporales y recuperación si la carpeta fue borrada (404).
 * - Verificación de ID y tamaño tras la subida.
 * - Restauración directa desde la carpeta "Mi Cartera - Respaldos" en Google Drive.
 */
(function () {
  const CONFIG_KEY = 'micartera.drive.config.v1';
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
  } catch (_) { /* sin configuración previa */ }

  if (sharedClientConfigured) config.clientId = PUBLISHED_CLIENT_ID;
  if (config.mode === 'drive' && !config.clientId) config.mode = 'download';

  let accessToken = '';
  let expiryAt = 0;
  let folderId = '';
  let busy = false;
  let sharePrepared = null;
  let sharePreparedName = '';
  let preparedForManual = null;
  let gisPromise = null;

  const connected = () => Boolean(accessToken && Date.now() < expiryAt - 60_000);

  function persist() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
      return true;
    } catch (_) {
      notify('No se pudo guardar la configuración de Drive.');
      return false;
    }
  }

  function formatBytes(n) {
    const num = Number(n) || 0;
    if (num >= 1024 * 1024) return (num / (1024 * 1024)).toFixed(2) + ' MB';
    return Math.max(1, Math.round(num / 1024)) + ' KB';
  }

  function lastText() {
    const recent = config.lastUpload;
    if (!recent) return 'Todavía no hay subidas directas confirmadas por Google Drive.';
    const date = new Date(recent.at);
    const at = Number.isNaN(+date) ? recent.at : date.toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' });
    const sz = recent.size ? ' · ' + formatBytes(recent.size) : '';
    return 'Última subida confirmada: ' + esc(at) + ' · ' + esc(recent.name) + esc(sz);
  }

  function settingsCard() {
    const oauthOn = !!config.clientId;
    const auth = connected();
    const stateText = auth
      ? 'Google Drive está conectado. Puedes guardar o restaurar copias directamente.'
      : oauthOn
        ? 'Integración lista. Al pulsar Guardar o Restaurar se pedirá permiso de Google automáticamente.'
        : 'Falta activar tu ID de Google (una sola vez) o puedes usar el botón de descarga/compartir manual.';
    return `<div class="card drive-settings-card">
      <div class="cardtitle">☁ Respaldos en Google Drive</div>
      <p class="sub">Guarda y restaura <b>todas tus rutas y documentos</b> en la carpeta <b>${esc(FOLDER_NAME)}</b>. Cada subida se verifica con ID y tamaño antes de confirmarse.</p>
      <div class="drive-state"><span class="pill ${auth ? 'green' : 'amber'}">${auth ? 'Conectado' : oauthOn ? 'Listo para conectar' : 'Sin activar'}</span><span class="sub">${stateText}</span></div>
      <div class="drive-actions">
        ${btn('☁ Guardar en Google Drive', 'drive-upload', 'primary')}
        ${btn('📥 Restaurar desde Drive', 'drive-restore-list', 'secondary')}
      </div>
      <div class="drive-actions">
        ${oauthOn ? btn(auth ? '↻ Reconectar Google' : 'Conectar cuenta Google', 'drive-authorize', 'ghost') : btn('1. Activar Google Drive (una vez)', 'drive-setup', 'secondary')}
        ${btn('↗ Compartir / Archivos', 'drive-prepare-share', 'ghost')}
      </div>
      <div class="drive-actions">
        ${btn('⬇ Descargar respaldo completo (JSON)', 'drive-download', 'ghost')}
      </div>
      <p class="sub">${lastText()}</p>
      <details class="drive-advanced"><summary>Ayuda y configuración avanzada</summary>
        <p class="sub">${oauthOn ? 'Si Safari cerró tu sesión de Google tras 1 hora, basta pulsar «Guardar en Google Drive» o «Reconectar Google».' : 'Primero registra Mi Cartera una vez en Google Cloud para habilitar subida directa con un toque.'}</p>
        <div class="drive-actions">${btn('Ver instrucciones OAuth', 'drive-setup', 'secondary')}${btn('Configurar ID de cliente', 'drive-config', 'ghost')}${btn('Abrir Google Drive', 'drive-open-site', 'ghost')}</div>
        <p class="sub">Si prefieres no usar Google OAuth, usa «Descargar respaldo completo (JSON)» o «Compartir / Archivos» y súbelo manualmente a Drive o iCloud.</p>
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

  function setupWizard() {
    const currentOrigin = (location.origin && location.origin !== 'null')
      ? location.origin
      : 'https://jpruta725-ship-it.github.io';
    openModal('Activar Google Drive una sola vez', `
      <p>Para guardar y restaurar directo en Google Drive desde cualquier iPhone, pega aquí tu <b>ID de cliente OAuth web</b>.</p>
      <ol class="sub">
        <li>Abre <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer">Google Cloud</a> y activa la <b>API de Google Drive</b>.</li>
        <li>Configura la pantalla de consentimiento OAuth y agrega tu correo como usuario de prueba (si la app está en modo prueba).</li>
        <li>En <b>Credenciales → Crear credencial → ID de cliente de OAuth → Aplicación web</b>.</li>
        <li>En <b>Orígenes autorizados de JavaScript</b> agrega exactamente: <code>${esc(currentOrigin)}</code></li>
        <li>Copia el ID que termina en <code>.apps.googleusercontent.com</code> y pégalo abajo (o en <code>google-client.js</code> para todos tus dispositivos).</li>
      </ol>
      <div class="note">Nunca ingreses contraseñas ni secretos de cliente. Solo el ID público OAuth.</div>
      <div class="field"><label for="gclientId">ID de cliente OAuth web</label><input id="gclientId" name="clientId" autocomplete="off" autocapitalize="off" spellcheck="false" required value="${esc(config.clientId)}" placeholder="123456789-...apps.googleusercontent.com"></div>`,
      'Guardar identificador', async (f) => {
        const id = String(f.get('clientId') || '').trim();
        if (!CLIENT_RE.test(id)) {
          notify('El ID debe terminar en .apps.googleusercontent.com');
          return;
        }
        if (id !== config.clientId) {
          accessToken = '';
          expiryAt = 0;
          folderId = '';
          config.hasConsented = false;
        }
        config.clientId = id;
        config.mode = 'drive';
        persist();
        closeModal();
        refreshSettings();
        loadGis()
          .then(() => notify('ID guardado. Pulsa «Guardar en Google Drive» o «Conectar cuenta Google».'))
          .catch(() => notify('ID guardado. Verifica tu conexión a internet para conectar Google.'));
      });
  }

  function configModal() { setupWizard(); }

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
      script.onload = () => {
        if (window.google?.accounts?.oauth2?.initTokenClient) resolve();
        else reject(new Error('La biblioteca de Google no se inicializó'));
      };
      script.onerror = () => reject(new Error('No se pudo conectar con Google Identity Services'));
      document.head.appendChild(script);
    }).catch((err) => {
      gisPromise = null;
      throw err;
    });
    return gisPromise;
  }

  // Precargar GIS al inicio si ya hay clientId configurado para evitar doble clic en Safari iOS.
  if (config.clientId && typeof navigator !== 'undefined' && navigator.onLine) {
    setTimeout(() => { loadGis().catch(() => {}); }, 800);
  }

  // Debe invocarse directamente desde el clic del usuario para que Safari iOS no bloquee el popup OAuth.
  function authorize(options = {}) {
    const { onSuccess = null, forceConsent = false } = options;
    if (!config.clientId) {
      setupWizard();
      return;
    }
    if (!navigator.onLine) {
      notify('Sin conexión a internet. Conéctate para usar Google Drive.');
      return;
    }
    if (!window.google?.accounts?.oauth2?.initTokenClient) {
      notify('Cargando Google… espera un segundo y vuelve a pulsar.');
      loadGis()
        .then(() => notify('Google listo. Vuelve a pulsar el botón para continuar.'))
        .catch(() => notify('No se pudo cargar Google. Revisa tu conexión a internet.'));
      return;
    }
    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: config.clientId,
        scope: SCOPE,
        callback: (response) => {
          if (response?.error || !response?.access_token) {
            const detail = response?.error_description || response?.error || 'permiso cancelado';
            notify('Google no autorizó el acceso: ' + String(detail));
            return;
          }
          const granted = String(response.scope || SCOPE).split(/\s+/).includes(SCOPE);
          if (!granted) {
            notify('Marca la casilla de permiso de Google Drive para poder guardar respaldos.');
            return;
          }
          accessToken = response.access_token;
          expiryAt = Date.now() + Math.max(60, Number(response.expires_in) || 3600) * 1000;
          folderId = '';
          config.mode = 'drive';
          config.hasConsented = true;
          persist();
          refreshSettings();
          if (typeof onSuccess === 'function') {
            Promise.resolve(onSuccess()).catch((err) => {
              alert('Error después de conectar Google Drive: ' + String(err?.message || err));
            });
          } else {
            notify('Google Drive conectado correctamente.');
          }
        },
        error_callback: (err) => {
          const kind = String(err?.type || '');
          if (kind === 'popup_closed') {
            notify('Ventana de Google cerrada antes de terminar.');
          } else if (kind === 'popup_failed_to_open') {
            alert('Safari bloqueó la ventana de Google.\n\nEn iPhone ve a Ajustes → Safari → desactiva «Bloquear ventanas emergentes» o abre la app directamente en Safari.');
          } else {
            notify('No se pudo abrir Google: ' + (kind || 'reintenta desde Safari'));
          }
        },
      });
      client.requestAccessToken({ prompt: (forceConsent || !config.hasConsented) ? 'consent' : '' });
    } catch (err) {
      notify('No se pudo iniciar la autorización: ' + String(err.message || err));
    }
  }

  async function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function googleRequest(url, options = {}, retries = 2) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, {
          ...options,
          headers: { Authorization: 'Bearer ' + accessToken, ...options.headers },
        });
        if (res.ok) return res;

        let message = 'HTTP ' + res.status;
        try {
          const error = await res.json();
          message = String(error?.error?.message || message).slice(0, 250);
        } catch (_) {}

        if (res.status === 401) {
          accessToken = '';
          expiryAt = 0;
          const e = new Error('Sesión de Google caducada (' + message + '). Pulsa de nuevo para reconectar.');
          e.status = 401;
          throw e;
        }
        // Reintentar solo errores temporales de red/servidor (429, 500, 502, 503, 504)
        if ((res.status === 429 || res.status >= 500) && attempt < retries) {
          await sleep(600 * (attempt + 1));
          continue;
        }
        const err = new Error('Google Drive respondió: ' + message);
        err.status = res.status;
        throw err;
      } catch (err) {
        lastErr = err;
        if (err?.status && err.status < 500 && err.status !== 429) throw err;
        if (attempt < retries) {
          await sleep(600 * (attempt + 1));
          continue;
        }
      }
    }
    throw lastErr || new Error('No hubo respuesta de Google Drive');
  }

  async function ensureFolder(forceRefresh = false) {
    if (folderId && !forceRefresh) return folderId;
    folderId = '';
    const query = `name = '${FOLDER_NAME.replaceAll("'", "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const lookup = await googleRequest(
      'https://www.googleapis.com/drive/v3/files?' +
      new URLSearchParams({ q: query, fields: 'files(id,name)', pageSize: '50', orderBy: 'createdTime asc' })
    );
    const listing = await lookup.json();
    let id = Array.isArray(listing.files) ? listing.files.find((x) => x.name === FOLDER_NAME)?.id : null;
    if (!id) {
      const made = await googleRequest('https://www.googleapis.com/drive/v3/files?fields=id,name', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
      });
      id = (await made.json()).id;
    }
    if (!id) throw new Error('Google Drive no devolvió el identificador de la carpeta');
    folderId = id;
    return id;
  }

  async function uploadMultipart(blob, name, parent) {
    const boundary = 'micartera_' + Math.random().toString(36).slice(2);
    const body = new Blob(
      [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
        JSON.stringify({ name, mimeType: 'application/json', parents: [parent] }),
        `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
        blob,
        `\r\n--${boundary}--\r\n`,
      ],
      { type: 'multipart/related; boundary=' + boundary }
    );
    const result = await googleRequest(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,webViewLink',
      {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body,
      }
    );
    return result.json();
  }

  async function uploadResumable(blob, name, parent) {
    const start = await googleRequest(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,webViewLink',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': 'application/json',
          'X-Upload-Content-Length': String(blob.size),
        },
        body: JSON.stringify({ name, mimeType: 'application/json', parents: [parent] }),
      }
    );
    const location = start.headers.get('Location');
    if (!location || !/^https:\/\/(?:[a-z0-9-]+\.)*googleapis\.com\//i.test(location)) {
      throw new Error('Google Drive no autorizó la sesión de subida grande');
    }
    const uploaded = await googleRequest(location, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: blob,
    });
    return uploaded.json();
  }

  async function uploadToDrive(prepared) {
    if (!connected()) throw new Error('La autorización de Google ha caducado. Pulsa «Guardar en Google Drive» para reconectar.');
    if (!navigator.onLine) throw new Error('No hay internet: Google Drive no está disponible.');
    const blob = prepared?.blob;
    if (!(blob instanceof Blob) || blob.size < 2 || blob.size > MAX_FILE) {
      throw new Error('Archivo de respaldo inválido o demasiado grande');
    }

    const doUpload = async (parent) => (
      blob.size <= 4 * 1024 * 1024
        ? uploadMultipart(blob, prepared.filename, parent)
        : uploadResumable(blob, prepared.filename, parent)
    );

    let parent = await ensureFolder(false);
    let uploaded;
    try {
      uploaded = await doUpload(parent);
    } catch (err) {
      // Si la carpeta en caché fue borrada o movida en Drive (404), recrearla y reintentar una vez.
      if (err?.status === 404) {
        parent = await ensureFolder(true);
        uploaded = await doUpload(parent);
      } else {
        throw err;
      }
    }

    if (!uploaded?.id) throw new Error('Google Drive no confirmó que haya guardado el archivo.');
    const remoteSize = Number(uploaded.size || blob.size);
    if (remoteSize < 2) throw new Error('El archivo subido a Google Drive quedó vacío.');

    config.lastUpload = {
      at: new Date().toISOString(),
      name: prepared.filename,
      id: String(uploaded.id),
      size: remoteSize,
      webViewLink: uploaded.webViewLink || '',
    };
    persist();
    notify(`Respaldo confirmado en Drive (${formatBytes(remoteSize)}): ${prepared.filename}`);
    refreshSettings();
    return uploaded;
  }

  async function listDriveBackups() {
    const parent = await ensureFolder(false);
    const query = `'${parent}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`;
    const res = await googleRequest(
      'https://www.googleapis.com/drive/v3/files?' +
      new URLSearchParams({
        q: query,
        fields: 'files(id,name,size,modifiedTime)',
        orderBy: 'modifiedTime desc',
        pageSize: '20',
      })
    );
    const body = await res.json();
    return Array.isArray(body.files) ? body.files : [];
  }

  async function downloadAndRestoreDriveFile(fileId, fileName) {
    if (busy) return;
    busy = true;
    notify('Descargando respaldo desde Google Drive…');
    try {
      const res = await googleRequest(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`
      );
      const text = (await res.text()).replace(/^\uFEFF/, '');
      const raw = JSON.parse(text);
      if (window.miCarteraRoutes && typeof window.miCarteraRoutes.restoreFromObject === 'function') {
        await window.miCarteraRoutes.restoreFromObject(raw, false);
      } else {
        throw new Error('El módulo de restauración de rutas no está disponible.');
      }
    } catch (err) {
      alert(`No se pudo restaurar «${fileName}» desde Google Drive:\n\n` + String(err?.message || err));
    } finally {
      busy = false;
    }
  }

  async function openDriveRestoreList() {
    if (busy) {
      notify('Espera a que termine la operación actual.');
      return;
    }
    if (!config.clientId) {
      setupWizard();
      return;
    }
    if (!connected()) {
      authorize({ onSuccess: openDriveRestoreList });
      return;
    }
    busy = true;
    notify('Buscando respaldos en Google Drive…');
    try {
      const files = await listDriveBackups();
      if (!files.length) {
        openModal(
          'Respaldos en Google Drive',
          `<div class="note">No se encontraron archivos en la carpeta <b>${esc(FOLDER_NAME)}</b> de esta cuenta de Google.</div>
           <p class="sub">Asegúrate de haber iniciado sesión con la misma cuenta de Google donde guardaste el respaldo en tu otro teléfono, o usa «Importar copia» con el archivo JSON descargado.</p>`,
          'Cerrar',
          null
        );
        return;
      }
      const listHtml = files.map((f) => {
        const dt = f.modifiedTime ? new Date(f.modifiedTime).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }) : 'Fecha desconocida';
        return `<div class="route-item" style="margin-bottom:10px">
          <div class="row">
            <div class="route-item-info">
              <b>${esc(f.name)}</b>
              <small>${esc(dt)} · ${esc(formatBytes(f.size))}</small>
            </div>
            <button type="button" class="btn primary small" data-drive-file-id="${esc(f.id)}" data-drive-file-name="${esc(f.name)}">Restaurar</button>
          </div>
        </div>`;
      }).join('');

      openModal(
        'Restaurar desde Google Drive',
        `<p class="sub">Selecciona el respaldo que deseas cargar en este teléfono. Se verificará la integridad antes de reemplazar tus datos.</p>
         <div id="mcDriveFileList">${listHtml}</div>`,
        'Cerrar',
        null
      );

      const container = $('#mcDriveFileList');
      if (container) {
        container.addEventListener('click', (e) => {
          const btnEl = e.target.closest('[data-drive-file-id]');
          if (!btnEl) return;
          const fid = btnEl.getAttribute('data-drive-file-id');
          const fname = btnEl.getAttribute('data-drive-file-name') || 'respaldo.json';
          closeModal();
          downloadAndRestoreDriveFile(fid, fname);
        });
      }
    } catch (err) {
      alert('No se pudieron listar los respaldos de Google Drive:\n\n' + String(err?.message || err));
    } finally {
      busy = false;
    }
  }

  async function buildPrepared() {
    if (typeof window.MiCarteraBuildCompleteBackup !== 'function') {
      throw new Error('No está disponible la copia completa de rutas');
    }
    return window.MiCarteraBuildCompleteBackup();
  }

  function safeLocalDownload(p) {
    downloadBlob(p.blob, p.filename);
    notify(`Respaldo descargado (${p.routeCount} ruta(s), ${p.totalClients ?? 0} clientes).`);
  }

  function openDriveSite() {
    window.open('https://drive.google.com/drive/my-drive', '_blank', 'noopener,noreferrer');
  }

  function downloadPrepared() {
    if (!preparedForManual) {
      notify('Prepara primero el archivo para compartir.');
      return;
    }
    safeLocalDownload(preparedForManual);
  }

  async function executeUploadFlow() {
    if (busy) {
      notify('Ya hay un respaldo en proceso.');
      return;
    }
    busy = true;
    notify('Preparando y subiendo respaldo a Google Drive…');
    try {
      const prepared = await buildPrepared();
      try {
        await uploadToDrive(prepared);
      } catch (err) {
        safeLocalDownload(prepared);
        alert(
          'NO SE PUDO GUARDAR EN GOOGLE DRIVE.\n\n' +
          String(err.message || err) +
          '\n\nPara que no pierdas nada, se descargó una copia local en tu teléfono.'
        );
      }
    } catch (err) {
      alert('No se pudo generar el respaldo: ' + String(err.message || err));
    } finally {
      busy = false;
    }
  }

  async function deliverBackup(prepared) {
    if (busy) {
      notify('Ya hay un respaldo en proceso');
      return;
    }
    busy = true;
    try {
      if (config.mode === 'drive' && connected()) {
        try {
          await uploadToDrive(prepared);
        } catch (err) {
          safeLocalDownload(prepared);
          alert(
            'NO SE GUARDÓ EN GOOGLE DRIVE.\n\n' +
            String(err.message || err) +
            '\n\nSe descargó una copia local en tu teléfono.'
          );
        }
      } else {
        safeLocalDownload(prepared);
      }
    } finally {
      busy = false;
    }
  }
  window.MiCarteraBackupDelivery = deliverBackup;

  function directUploadAction() {
    if (busy) {
      notify('Ya se está creando una copia.');
      return;
    }
    if (!config.clientId) {
      setupWizard();
      return;
    }
    if (!connected()) {
      // Autoriza directamente desde el clic del usuario y sube automáticamente al terminar.
      authorize({ onSuccess: executeUploadFlow });
      return;
    }
    executeUploadFlow();
  }

  async function localDownloadAction() {
    if (busy) return;
    busy = true;
    try {
      safeLocalDownload(await buildPrepared());
    } catch (err) {
      alert('No se pudo crear el respaldo: ' + String(err.message || err));
    } finally {
      busy = false;
    }
  }

  function showManualBackupInstructions(reason = '') {
    const prepared = preparedForManual;
    if (!prepared) return;
    const why = reason
      ? `<div class="note" role="alert"><b>Compartir no está disponible:</b> ${esc(reason)}. Usa «Descargar archivo» abajo.</div>`
      : '';
    openModal(
      'Guardar respaldo manualmente',
      `<div class="note"><b>Archivo preparado:</b> ${esc(prepared.filename)}<br>${prepared.routeCount} ruta(s), ${prepared.totalClients ?? 0} cliente(s) y ${prepared.documentCount} documento(s).</div>
      ${why}
      <ol class="sub">
        <li>Pulsa <b>«Descargar archivo»</b> abajo.</li>
        <li>Guárdalo en <b>Archivos</b>, <b>iCloud Drive</b> o súbelo en la app <b>Google Drive</b>.</li>
        <li>En tu otro teléfono, abre Mi Cartera → <b>Ajustes → Importar copia</b> y elige ese archivo JSON.</li>
      </ol>
      <div class="drive-actions">${btn('⬇ Descargar archivo', 'drive-download-prepared', 'primary')}${btn('↗ Abrir Google Drive', 'drive-open-site', 'secondary')}</div>`,
      'Cerrar',
      () => closeModal()
    );
  }

  async function prepareShareAction() {
    if (busy) return;
    busy = true;
    try {
      const prepared = await buildPrepared();
      preparedForManual = prepared;
      sharePrepared = null;
      sharePreparedName = prepared.filename;
      let canShare = false;
      try {
        sharePrepared = new File([prepared.blob], prepared.filename, { type: 'application/json' });
        const policy = document.permissionsPolicy || document.featurePolicy;
        const allowed = !(policy && typeof policy.allowsFeature === 'function') || policy.allowsFeature('web-share');
        canShare = allowed && typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [sharePrepared] }));
      } catch (_) {
        canShare = false;
      }
      if (!canShare) {
        showManualBackupInstructions('Este navegador no permite compartir archivos directamente');
        return;
      }
      openModal(
        'Enviar respaldo a otro dispositivo o Drive',
        `<div class="note">Archivo preparado: <b>${esc(prepared.filename)}</b><br>${prepared.routeCount} ruta(s), ${prepared.totalClients ?? 0} cliente(s) y ${prepared.documentCount} documento(s).</div>
        <p class="sub">Pulsa «Compartir ahora» para enviarlo a Google Drive, Archivos, AirDrop o WhatsApp.</p>
        <div class="drive-actions">${btn('⬇ Descargar archivo', 'drive-download-prepared', 'secondary')}${btn('↗ Abrir Google Drive', 'drive-open-site', 'ghost')}</div>`,
        'Compartir ahora',
        () => {
          let sharing;
          try {
            sharing = navigator.share({ files: [sharePrepared], title: 'Respaldo Mi Cartera' });
          } catch (err) {
            showManualBackupInstructions(String(err?.message || err || 'permiso denegado'));
            return;
          }
          return Promise.resolve(sharing)
            .then(() => {
              closeModal();
              notify('Respaldo enviado al menú Compartir.');
            })
            .catch((err) => {
              if (err?.name === 'AbortError') {
                notify('Compartir cancelado; puedes descargar el archivo en su lugar.');
                return;
              }
              showManualBackupInstructions(err?.name === 'NotAllowedError' ? 'Permiso denegado por el navegador' : String(err?.message || err || 'error al compartir'));
            });
        }
      );
    } catch (err) {
      alert('No se pudo preparar el respaldo: ' + String(err.message || err));
    } finally {
      busy = false;
    }
  }

  const previousAction = handleAction;
  handleAction = function (action) {
    if (action === 'drive-setup') { setupWizard(); return; }
    if (action === 'drive-config') { configModal(); return; }
    if (action === 'drive-authorize') { authorize({ forceConsent: false }); return; }
    if (action === 'drive-upload') { directUploadAction(); return; }
    if (action === 'drive-restore-list') { openDriveRestoreList(); return; }
    if (action === 'drive-download') { localDownloadAction(); return; }
    if (action === 'drive-download-prepared') { downloadPrepared(); return; }
    if (action === 'drive-open-site') { openDriveSite(); return; }
    if (action === 'drive-prepare-share') { prepareShareAction(); return; }
    return previousAction(action);
  };

  window.MiCarteraDriveTest = {
    getStatus: () => ({ mode: config.mode, connected: connected(), lastUpload: config.lastUpload }),
    settingsCard,
    uploadMultipart,
    uploadResumable,
    uploadToDrive,
    listDriveBackups,
    deliverBackup,
    prepareShareAction,
    buildPrepared,
  };
})();
