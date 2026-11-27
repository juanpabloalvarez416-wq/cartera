# Mi Cartera iPhone 3.5.3

## Correcciones

- Los créditos y clientes importados con identificadores que contienen dos puntos se abren y cobran correctamente.
- Anular un abono registrado exactamente al momento del cierre ya no genera un ajuste histórico duplicado.
- Eliminar movimientos revierte correctamente su signo; los movimientos de cierres anteriores generan la compensación correspondiente. Los movimientos protegidos de créditos no se eliminan por esta vía.
- Los respaldos con cuotas que no suman el total, fechas desordenadas o incompletas, sobrepagos o registros malformados se rechazan antes de restaurarlos. No se corrigen importes financieros silenciosamente.
- El calendario semanal reconoce el domingo guardado como 7 en respaldos antiguos.
- La conversión de Android conserva enlaces de desembolsos, ubicación y renovación; distingue desembolsos de gastos y aplica correctamente ajustes de Clavos y movimientos informativos.
- El guardado detecta cambios de otra pestaña incluso antes de recibir el evento del navegador, evitando sobrescribirlos.
- Un respaldo completo válido permite recuperar un registro de rutas dañado y volver a guardar.

## Mejoras

- Mientras se procesa un formulario, se muestra «Guardando…» y se bloquean controles, cierre y navegación para evitar operaciones superpuestas.
- Los errores de formularios muestran una explicación breve del problema.
- El cálculo del último cierre evita expandir grandes listas como argumentos.
- Se mantienen el tema oscuro, la explicación de Caja y los cobros compactos de 3.5.2, sin añadir paneles a la pantalla principal.
- Se conservan las claves de almacenamiento y la identidad de la PWA.

## Actualizar la misma app

1. Exporta un respaldo de todas las rutas desde la versión actual.
2. Extrae este ZIP y reemplaza los archivos de la publicación existente en la misma dirección y carpeta. No publiques solo el ZIP ni crees otra página.
3. Abre esa misma dirección en Safari con conexión y recarga. Si hace falta, cierra y vuelve a abrir la app. Verifica 3.5.3 en Ajustes.
4. No borres los datos de Safari ni restablezcas la cartera para actualizar. Un dominio diferente usa otro almacenamiento.

## Verificación y límites

- Pasaron las 18 comprobaciones de regresión de créditos, abonos, renovación, Caja, cierre, rutas, documentos, respaldos, PIN y uso sin conexión.
- Pasaron 28 comprobaciones específicas de las correcciones de esta versión.
- Pasaron las pruebas adicionales de conversión Android, claridad de Caja, tarjetas plegadas y cuatro anchos de pantalla (320, 390, 768 y 1366 píxeles).
- Se verificó la actualización del service worker desde 3.5.1 a 3.5.3 en el mismo origen, conservando datos y funcionamiento sin conexión.
- Todos los archivos JavaScript pasan la comprobación de sintaxis.
- Pruebas automatizadas en Chromium con datos ficticios. No se probó en un iPhone físico ni se verificó una sesión real de Google Drive. Las pruebas no garantizan ausencia de todos los errores posibles.
- No se publicó automáticamente en GitHub. Esta entrega contiene los archivos listos para reemplazar la versión existente.
