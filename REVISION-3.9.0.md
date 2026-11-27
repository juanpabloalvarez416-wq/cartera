# Mi Cartera iPhone 3.9.0 — Gráficas visuales avanzadas y Cola de Recordatorios WhatsApp

## 1. Mejoras en Gráficas e Información (*Gráficos*)
- **Gráfica de barras SVG — Cobros de los últimos 7 días**: muestra el monto exacto cobrado cada día, resalta el día de hoy, y calcula el total semanal y promedio diario.
- **Gráfica de dona SVG — Salud de la Cartera Activa**: desglose visual por monto y porcentaje entre cartera **Al día**, **En mora** y **Clavos**.
- **Proyección de cobro (próximos 7 días)**: suma las cuotas programadas para los próximos 7 días para anticipar tu flujo de efectivo.
- **Top 5 Clientes con mayor saldo y mayor atraso**: barras visuales con acceso rápido para abrir cada cliente o enviar recordatorio de WhatsApp en 1 toque.

## 2. Cola de Recordatorios WhatsApp (Envío rápido en lote)
- Accesible desde *Cobros* y *Inicio*: permite definir tu **hora objetivo diaria** (ej. 08:30) y enviar recordatorios de WhatsApp uno tras otro a todos los clientes con cobro pendiente o atraso hoy.
- Marca automáticamente **✓ Enviado hoy** en cada cliente para evitar mensajes duplicados durante el día.
- *Nota técnica*: al ser una PWA local sin servidor en iPhone, iOS/WhatsApp exigen pulsar *Enviar* por seguridad; esta cola automatiza el armado y control del envío sin costos externos.

## Cómo actualizar en GitHub
1. Descomprime `MiCartera-iPhone-3.9.0.zip`.
2. Sube los archivos en **Add file → Upload files** en tu repositorio de GitHub y pulsa **Commit changes**.
3. Recarga tu enlace en Safari y verifica **v3.9.0** en *Ajustes*.
