# Mi Cartera iPhone 3.6.1 — Corrección de Google Drive y Respaldos entre celulares

## 1. Solución al guardado y restauración en Google Drive (`drive.js`)
- **Reconexión automática en un toque**: si el permiso temporal de Google caducó (1 hora), al pulsar **☁ Guardar en Google Drive** o **📥 Restaurar desde Drive** se reconecta tu cuenta y continúa la operación automáticamente sin abortar.
- **Restauración directa desde Google Drive**: nuevo botón **📥 Restaurar desde Drive** que lista tus copias guardadas en la carpeta *Mi Cartera - Respaldos* (con fecha y tamaño) para restaurarlas directamente en otro celular sin descargar archivos manualmente.
- **Reintentos y verificación real**: reintenta automáticamente ante cortes breves de red o errores 5xx, recrea la carpeta si fue borrada o movida (404), y verifica ID y tamaño no vacío antes de confirmar la subida.
- **Precarga de Google Identity Services**: evita tener que pulsar dos veces en Safari iOS cuando se abre la app.

## 2. Solución a respaldos que no aparecían al pasar de un celular a otro (`routes.js`)
- **Corrección del selector de archivos en Safari iOS**: el selector `<input type="file">` ahora se monta en el DOM (en versiones anteriores quedaba desconectado y Safari iOS podía descartarlo mientras elegías el archivo, haciendo que no ocurriera nada al seleccionarlo).
- **Compatibilidad con archivos enviados por WhatsApp, Drive o iCloud**: acepta MIME genéricos (`text/plain` / `.json`) y elimina automáticamente encabezados UTF-8 BOM que rompían la lectura JSON.
- **Selección automática de la ruta con datos**: si al restaurar múltiples rutas la ruta activa venía vacía pero otra ruta sí tiene clientes o créditos, la app abre automáticamente la ruta con cartera para que veas tus datos al instante.
- **Limpieza de filtros y verificación posterior**: al restaurar se limpian búsquedas/filtros previos, se sincroniza `micartera.pwa.data.v1` junto a `micartera.pwa.routes.v1`, se re-lee `localStorage` para confirmar el guardado y se muestra una ventana **✅ Restauración verificada** con el conteo exacto de rutas, clientes, créditos, abonos y documentos.
- **Diagnóstico claro de errores**: si un respaldo antiguo tiene un registro con error, se muestran los detalles exactos en lugar de un mensaje genérico, y ya no se rechazan copias por espacios extra en el nombre de una ruta.

## Cómo pasar tus datos de un celular a otro sin perder nada
1. **En el celular antiguo**: abre *Ajustes* → pulsa **☁ Guardar en Google Drive** (o **⬇ Descargar respaldo completo (JSON)** / **↗ Compartir / Archivos**).
2. **En el celular nuevo**: abre Mi Cartera → *Ajustes* → pulsa **📥 Restaurar desde Drive** (con la misma cuenta de Google) o **Importar copia** (eligiendo el archivo JSON).
3. Confirma el aviso y revisa la ventana **✅ Restauración verificada** con todas tus rutas y totales.
