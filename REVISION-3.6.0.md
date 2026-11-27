# Mi Cartera iPhone 3.6.0 — Mejoras de diseño, funciones y arquitectura

## 1. Diseño y experiencia en iPhone
- **Tema configurable (Oscuro / Claro / Automático)**: nuevo selector en *Ajustes* que respeta el modo oscuro por defecto y permite cambiar al instante a modo claro o al tema del sistema iOS sin recargar ni tocar los datos.
- **Acabado nativo iOS**: barras superior e inferior con efecto translúcido (*frosted glass*), respeto completo de `env(safe-area-inset-bottom)` para el indicador de inicio del iPhone, cifras tabulares (`tabular-nums`) alineadas y retroalimentación táctil suave al pulsar botones.
- **Modales estilo Bottom Sheet**: en pantallas móviles (`<= 640px`), los formularios y detalles se abren desde la parte inferior con animación suave para operar con una sola mano.

## 2. Nuevas funciones
- **WhatsApp y compartir recibos nativos**:
  - En el detalle de cada cliente: botones directos **WhatsApp** y **Llamar** cuando hay teléfono registrado.
  - En el detalle de cada crédito: **Estado WhatsApp** (envía resumen completo con total, pagado, saldo y atraso), **Último abono** (envía comprobante del pago más reciente) y **Compartir** (usa la hoja nativa de compartir de iPhone o copia al portapapeles).
- **Simulador / Calculadora de créditos**: accesible desde el botón rápido `+`, *Créditos* y *Ajustes*. Calcula en tiempo real ganancia por interés, total a pagar, valor de cada cuota y fecha estimada de cierre, con botón **Crear crédito con estos datos** que precarga el formulario automáticamente.
- **Filtros rápidos y ordenamiento**:
  - En *Clientes*: filtros por **Todos**, **Con deuda**, **En mora** y **Sin deuda** con conteo en vivo.
  - En *Créditos*: ordenamiento rápido por **Más recientes**, **Mayor saldo pendiente**, **Mayor atraso** o **Cliente (A–Z)**.
- **Exportación CSV (Excel / Apple Numbers)**: descarga directa en UTF-8 con BOM desde *Ajustes* (y acceso rápido desde `+`) para **Créditos**, **Abonos** y **Movimientos de Caja**.
- **KPIs de salud de cartera**: nueva tarjeta en *Gráficos* con **Tasa de recuperación %**, **Índice de mora %**, **Ticket promedio** e **Interés proyectado activo**.

## 3. Limpieza, arquitectura y diagnóstico
- **Monitor de almacenamiento Safari**: barra visual en *Ajustes* que muestra el uso real en KB y porcentaje frente al límite aproximado de 5 MB de `localStorage`.
- **Mapa técnico (`ARQUITECTURA.md`)**: documentación clara de los 15 módulos JS, su orden estricto de carga, responsabilidades y claves de almacenamiento.
- **Compatibilidad 100% preservada**: se mantienen intactas todas las claves `micartera.pwa.data.v1`, `micartera.pwa.routes.v1`, `micartera.security.pin.v1`, `micartera.drive.config.v1` y la base IndexedDB `micartera.client-documents.v1`.

## Cómo actualizar sin perder datos
1. Exporta un respaldo JSON de todas las rutas desde tu versión actual.
2. Extrae este ZIP y reemplaza los archivos en el mismo dominio y carpeta donde está publicada tu app.
3. Abre la misma dirección en Safari con conexión y recarga (si es necesario, cierra y vuelve a abrir la app instalada). Verifica **v3.6.0** en *Ajustes*.
