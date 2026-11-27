# Arquitectura técnica — Mi Cartera iPhone 3.6.0

Esta PWA funciona 100% en el cliente (sin backend ni bundler). Las funcionalidades se organizan como capas secuenciales cargadas con `defer` en `index.html`.

## Orden estricto de carga de scripts

| Orden | Archivo | Responsabilidad principal |
|---:|---|---|
| 1 | `app.js` | Núcleo de datos, estado global (`data`), cálculos base, vistas y delegación de eventos. |
| 2 | `parity.js` | Capa de paridad Android/iPhone, Clavos, conversión de respaldos Android, vistas mejoradas. |
| 3 | `documents.js` | Almacenamiento de documentos de clientes como `Blob` en IndexedDB. |
| 4 | `improvements.js` | Agenda plegable, informes visuales y métricas de Caja contable. |
| 5 | `integrity.js` | Auditoría de integridad de respaldos, fechas estrictas y validaciones financieras. |
| 6 | `quality.js` | Frecuencia diaria predeterminada y controles de precisión en formularios. |
| 7 | `maps.js` | Enlaces de ubicación en Google Maps guardados por cliente. |
| 8 | `routes.js` | Múltiples rutas locales independientes, historial de puntualidad y respaldos completos. |
| 9 | `google-client.js` | Configuración pública opcional del Client ID OAuth Web para Google Drive. |
| 10 | `drive.js` | Copias de seguridad y restauración manual en Google Drive. |
| 11 | `security.js` | Bloqueo de interfaz por PIN, inactividad y al cambiar de app. |
| 12 | `workflow.js` | Agenda diaria de cobros, anulación segura de abonos y renovaciones. |
| 13 | `experience.js` | Ayuda contextual plegable e indexación en memoria durante cada render. |
| 14 | `clarity.js` | Explicación detallada del saldo de Caja y cierre de jornada. |
| 15 | `enhancements.js` | **Nuevo (3.6.0)**: tema claro/oscuro/auto, WhatsApp y recibos, simulador, filtros/orden, CSV, KPIs y monitor de cuota. |

## Hojas de estilo

1. `styles.css`: layout base, rejillas, componentes y tipografía.
2. `experience.css`: bloques de ayuda contextual y resumen de jornada.
3. `dark.css`: paleta oscura predeterminada y layout de Caja/Cobros compactos.
4. `polish.css`: **Nuevo (3.6.0)** — acabado iOS (*frosted glass*, *bottom sheets*, cifras tabulares), estilos de componentes nuevos y paridad completa del tema claro (`data-theme="light"`).

## Claves de almacenamiento (no renombrar para preservar compatibilidad)

- `micartera.pwa.data.v1` (`localStorage`): datos financieros de la ruta activa.
- `micartera.pwa.routes.v1` / `micartera.rutas.v1` (`localStorage`): registro y datos de rutas múltiples.
- `micartera.security.pin.v1` (`localStorage`): hash/configuración de bloqueo por PIN.
- `micartera.drive.config.v1` (`localStorage`): preferencias de copias en Google Drive.
- `micartera.ui.theme.v1` (`localStorage`, nuevo en 3.6.0): preferencia visual (`dark`, `light`, `auto`).
- `micartera.client-documents.v1` (`IndexedDB`): archivos adjuntos de clientes.

## Reglas seguras para futuras modificaciones

1. Al modificar archivos JS o CSS, actualiza siempre el sufijo `?v=...` en `index.html` y el nombre `CACHE` en `sw.js`.
2. Mantén `id`, `start_url` y `scope` sin cambios en `manifest.json` para que Safari actualice la PWA sin perder almacenamiento.
3. Antes de publicar, ejecuta `node --check *.js` y prueba el flujo en una ventana limpia con datos de prueba.
