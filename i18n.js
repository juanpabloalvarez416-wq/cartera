'use strict';
/* ==========================================================================
   Mi Cartera iPhone 3.9.3 — Traducción completa de toda la aplicación
   Soporta: Español (es), Português (pt) y English (en).
   Traduce automáticamente vistas, modales, botones, formularios, placeholders,
   insignias, alertas y fechas sin alterar los datos guardados en localStorage.
   ========================================================================== */
(function () {
  const UI_LANG_KEY = 'micartera.ui.lang.v1';

  function getLang() {
    try {
      const v = localStorage.getItem(UI_LANG_KEY);
      return v === 'pt' || v === 'en' || v === 'es' ? v : 'es';
    } catch (_) { return 'es'; }
  }

  // Diccionario ordenado de frases más largas a más cortas para evitar reemplazos parciales
  const DICT = {
    pt: [
      // Encabezados, Hero y Navegación
      ['Tu cartera, siempre bajo control.', 'Sua carteira, sempre sob controle.'],
      ['Tus datos en este iPhone', 'Seus dados neste iPhone'],
      ['RESUMEN GENERAL', 'RESUMO GERAL'],
      ['EFECTIVO DISPONIBLE EN CAJA', 'DINHEIRO DISPONÍVEL NO CAIXA'],
      ['Caja abierta · movimientos locales', 'Caixa aberto · movimentos locais'],
      ['Caja cerrada por hoy', 'Caixa fechado por hoje'],
      ['Reabrir Caja de hoy (para ingresar pagos o movimientos)', 'Reabrir Caixa de hoje (para lançar pagamentos ou movimentos)'],
      ['Reabrir Caja de hoy', 'Reabrir Caixa de hoje'],
      ['Abrir Caja', 'Abrir Caixa'],
      ['¿Necesitas ingresar pagos o movimientos?', 'Precisa lançar pagamentos ou movimentos?'],
      ['TU JORNADA', 'SUA JORNADA'],
      ['Meta de cobros de hoy', 'Meta de cobranças de hoje'],
      ['Sin cobros atrasados ni pendientes hoy', 'Sem cobranças atrasadas nem pendentes hoje'],
      ['Empieza en 3 pasos sencillos', 'Comece em 3 passos simples'],
      ['Ver guía', 'Ver guia'],
      ['Crea tu primer cliente', 'Cadastre seu primeiro cliente'],
      ['Nombre y teléfono para recordatorios.', 'Nome e telefone para lembretes.'],
      ['Simula y crea un crédito', 'Simule e crie um crédito'],
      ['Calcula cuotas e interés al instante.', 'Calcule parcelas e juros na hora.'],
      ['¿Vienes de otro celular?', 'Veio de outro celular?'],
      ['Trae tu respaldo JSON con un toque.', 'Traga seu backup JSON com um toque.'],
      ['Protege tu cartera', 'Proteja sua carteira'],
      ['Aún no has guardado una copia de seguridad.', 'Você ainda não salvou um backup.'],
      ['Guardar copia', 'Salvar backup'],

      // Tabs y Secciones
      ['Gráficos e informes', 'Gráficos e relatórios'],
      ['Copias y seguridad', 'Backups e segurança'],
      ['Rutas de cobranza', 'Rotas de cobrança'],
      ['Administrar rutas', 'Gerenciar rotas'],
      ['Ruta principal', 'Rota principal'],
      ['Ruta actual:', 'Rota atual:'],
      ['Actividad reciente', 'Atividade recente'],
      ['Accesos rápidos', 'Acessos rápidos'],
      ['Acción rápida', 'Ação rápida'],
      ['Menú de Mi Cartera', 'Menu da Mi Cartera'],

      // Respaldos / Drive / Transferencia
      ['Copias en Google Drive, iCloud o Archivos', 'Backups no Google Drive, iCloud ou Arquivos'],
      ['Guardar en Google Drive / iCloud', 'Salvar no Google Drive / iCloud'],
      ['Restaurar copia aquí', 'Restaurar backup aqui'],
      ['Pasar a otro celular', 'Transferir para outro celular'],
      ['Pasar mi cartera a otro celular', 'Transferir minha carteira para outro celular'],
      ['Descargar archivo JSON', 'Baixar arquivo JSON'],
      ['Conexión automática avanzada con Google Drive (opcional)', 'Conexão automática avançada com Google Drive (opcional)'],
      ['Respaldo y transferencia', 'Backup e transferência'],
      ['Exportar copia JSON', 'Exportar backup JSON'],
      ['Exportar copia completa', 'Exportar backup completo'],
      ['Importar copia', 'Importar backup'],
      ['Importar desde Android', 'Importar do Android'],
      ['Respaldar todas las rutas', 'Fazer backup de todas as rotas'],
      ['Restaurar todas las rutas', 'Restaurar todas as rotas'],
      ['Respaldo de esta ruta', 'Backup desta rota'],
      ['Aún no has guardado una copia fuera de este teléfono.', 'Você ainda não salvou um backup fora deste aparelho.'],
      ['Sin respaldo', 'Sem backup'],
      ['Al día', 'Em dia'],

      // Ajustes, Tema, Idioma, CSV, Seguridad, Integridad
      ['Apariencia en iPhone', 'Aparência no iPhone'],
      ['Elige el tema visual. Tus datos no se ven afectados.', 'Escolha o tema visual. Seus dados não são afetados.'],
      ['Oscuro', 'Escuro'],
      ['Claro', 'Claro'],
      ['Exportar reportes (Excel / Numbers)', 'Exportar relatórios (Excel / Numbers)'],
      ['Descarga tablas CSV listas para Excel, Sheets o Numbers.', 'Baixe planilhas CSV prontas para Excel, Sheets ou Numbers.'],
      ['Créditos CSV', 'Créditos CSV'],
      ['Abonos CSV', 'Pagamentos CSV'],
      ['Caja CSV', 'Caixa CSV'],
      ['Ver guía rápida interactiva', 'Ver guia rápido interativo'],
      ['Salud de almacenamiento', 'Saúde do armazenamento'],
      ['Diagnóstico de datos', 'Diagnóstico de dados'],
      ['Ver diagnóstico completo', 'Ver diagnóstico completo'],
      ['Sin inconsistencias detectadas', 'Nenhuma inconsistência detectada'],
      ['Clave de acceso', 'Senha de acesso'],
      ['Crear clave de acceso', 'Criar senha de acesso'],
      ['Cambiar PIN', 'Alterar PIN'],
      ['Cambiar clave', 'Alterar senha'],
      ['Desactivar clave', 'Desativar senha'],
      ['Desactivar protección', 'Desativar proteção'],
      ['Bloquear ahora', 'Bloquear agora'],
      ['Bloquear al salir de Mi Cartera', 'Bloquear ao sair da Mi Cartera'],
      ['Bloqueo automático por inactividad', 'Bloqueio automático por inatividade'],
      ['Modo discreto', 'Modo discreto'],
      ['Restablecer a cero', 'Zerar dados'],
      ['Restablecer todo', 'Redefinir tudo'],

      // Clientes y Créditos
      ['Nuevo cliente', 'Novo cliente'],
      ['Editar cliente', 'Editar cliente'],
      ['Eliminar cliente', 'Excluir cliente'],
      ['Opciones de cliente', 'Opções do cliente'],
      ['Sin clientes en este filtro', 'Nenhum cliente neste filtro'],
      ['Sin clientes', 'Sem clientes'],
      ['Con deuda', 'Com saldo'],
      ['En mora', 'Em atraso'],
      ['Sin deuda', 'Sem dívida'],
      ['Historial de préstamos', 'Histórico de empréstimos'],
      ['Calidad del historial de pagos', 'Qualidade do histórico de pagamentos'],
      ['Historial insuficiente', 'Histórico insuficiente'],
      ['Sin préstamos evaluables todavía', 'Sem empréstimos avaliáveis ainda'],
      ['Nuevo crédito', 'Novo crédito'],
      ['Crear crédito con estos datos', 'Criar crédito com estes dados'],
      ['Crear crédito', 'Criar crédito'],
      ['Editar crédito', 'Editar crédito'],
      ['Eliminar crédito', 'Excluir crédito'],
      ['Renovar crédito', 'Renovar crédito'],
      ['Opciones del crédito', 'Opções do crédito'],
      ['Simulador de crédito', 'Simulador de crédito'],
      ['Compartir simulación', 'Compartilhar simulação'],
      ['Capital a prestar', 'Capital a emprestar'],
      ['Interés fijo (%)', 'Juros fixos (%)'],
      ['Cantidad de cuotas', 'Quantidade de parcelas'],
      ['Cuota estimada', 'Parcela estimada'],
      ['Total a pagar', 'Total a pagar'],
      ['Ganancia (interés)', 'Lucro (juros)'],
      ['Fin estimado', 'Término estimado'],
      ['Orden: Más recientes', 'Ordem: Mais recentes'],
      ['Orden: Mayor saldo pendiente', 'Ordem: Maior saldo devedor'],
      ['Orden: Mayor atraso', 'Ordem: Maior atraso'],
      ['Orden: Cliente (A–Z)', 'Ordem: Cliente (A–Z)'],
      ['Calendario de cuotas', 'Calendário de parcelas'],
      ['Estado WhatsApp', 'Extrato WhatsApp'],
      ['Último abono', 'Último pagamento'],
      ['Compartir', 'Compartilhar'],
      ['Llamar', 'Ligar'],

      // Cobros y Recordatorios
      ['Cola de recordatorios WhatsApp', 'Fila de lembretes WhatsApp'],
      ['Recordatorios WhatsApp', 'Lembretes WhatsApp'],
      ['Abrir cola', 'Abrir fila'],
      ['Hora objetivo diaria de recordatorio', 'Horário diário alvo de lembrete'],
      ['Recordatorio enviado hoy', 'Lembrete enviado hoje'],
      ['Recordar', 'Lembrar'],
      ['Registrar abono', 'Registrar pagamento'],
      ['Registrar cobro', 'Registrar cobrança'],
      ['Añadir otro pago', 'Adicionar outro pagamento'],
      ['Eliminar abono', 'Excluir pagamento'],
      ['Historial de abonos', 'Histórico de pagamentos'],
      ['Cuotas que deseas pagar', 'Parcelas que deseja pagar'],
      ['Adjuntar comprobante (imagen o PDF)', 'Anexar comprovante (imagem ou PDF)'],
      ['Próximos cobros', 'Próximas cobranças'],
      ['Pendientes hoy:', 'Pendentes hoje:'],
      ['Ya enviados hoy:', 'Já enviados hoje:'],
      ['Cobros →', 'Cobranças →'],

      // Caja
      ['Compartir resumen de Caja', 'Compartilhar resumo do Caixa'],
      ['Agregar dinero a caja base', 'Adicionar dinheiro ao caixa base'],
      ['Agregar dinero', 'Adicionar dinheiro'],
      ['Movimiento de caja', 'Movimento de caixa'],
      ['Registrar movimiento', 'Registrar movimento'],
      ['Movimientos del periodo', 'Movimentos do período'],
      ['Revisar y cerrar caja', 'Revisar e fechar caixa'],
      ['Realizar cierre de caja', 'Realizar fechamento de caixa'],
      ['Historial de cierres', 'Histórico de fechamentos'],
      ['¿De dónde sale este valor?', 'De onde vem este valor?'],
      ['Saldo al cerrar', 'Saldo ao fechar'],
      ['Ingreso o egreso', 'Entrada ou saída'],
      ['Periodo de caja', 'Período de caixa'],

      // Gráficos
      ['Cobros de los últimos 7 días', 'Cobranças dos últimos 7 dias'],
      ['Salud de la cartera activa', 'Saúde da carteira ativa'],
      ['Proyección próximos 7 días', 'Projeção próximos 7 dias'],
      ['Top 5 clientes con mayor exposición', 'Top 5 clientes com maior saldo'],
      ['Tasa de recuperación', 'Taxa de recuperação'],
      ['Índice de mora', 'Índice de atraso'],
      ['Ticket promedio', 'Ticket médio'],
      ['Interés proyectado activo', 'Juros projetados ativos'],
      ['Puntualidad de clientes', 'Pontualidade dos clientes'],
      ['Reportes históricos · incluyen Clavos', 'Relatórios históricos · incluem Clavos'],
      ['Recaudación por día', 'Arrecadação por dia'],
      ['Mes del informe', 'Mês do relatório'],

      // Formularios, etiquetas y botones comunes
      ['Buscar en tu cartera', 'Buscar na sua carteira'],
      ['Buscar cliente o crédito', 'Buscar cliente ou crédito'],
      ['Buscar cliente, teléfono o crédito', 'Buscar cliente, telefone ou crédito'],
      ['Nombre, teléfono, documento o crédito…', 'Nome, telefone, documento ou crédito…'],
      ['Nombre, teléfono o documento', 'Nome, telefone ou documento'],
      ['Buscar por nombre, teléfono o documento…', 'Buscar por nome, telefone ou documento…'],
      ['Buscar por cliente o crédito…', 'Buscar por cliente ou crédito…'],
      ['Fecha inicio', 'Data de início'],
      ['Frecuencia', 'Frequência'],
      ['Diaria', 'Diária'],
      ['Semanal', 'Semanal'],
      ['Quincenal', 'Quinzenal'],
      ['Mensual', 'Mensal'],
      ['Teléfono', 'Telefone'],
      ['Documento', 'Documento'],
      ['Dirección', 'Endereço'],
      ['Referencia', 'Referência'],
      ['Notas', 'Observações'],
      ['Capital', 'Capital'],
      ['Saldo', 'Saldo'],
      ['Pagado', 'Pago'],
      ['Pagada', 'Paga'],
      ['Abonada', 'Parcial'],
      ['Pendiente', 'Pendente'],
      ['Atrasado', 'Atrasado'],
      ['Guardar cambios', 'Salvar alterações'],
      ['Guardar', 'Salvar'],
      ['Cerrar', 'Fechar'],
      ['Cancelar', 'Cancelar'],
      ['Entendido', 'Entendi'],
      ['Eliminar', 'Excluir'],
      ['Renombrar', 'Renomear'],
      ['Abrir', 'Abrir'],
      ['Detalle', 'Detalhes'],
      ['Prestar', 'Emprestar'],
      ['Cobrar', 'Cobrar'],
      ['Simular', 'Simular'],
      ['Inicio', 'Início'],
      ['Cobros', 'Cobranças'],
      ['Caja', 'Caixa'],
      ['Todos', 'Todos'],
      ['Activos', 'Ativos'],
      ['Pagados', 'Pagos'],
      ['Bueno', 'Bom'],
      ['Regular', 'Regular'],
      ['Malo', 'Ruim'],
      ['Guía rápida de Mi Cartera', 'Guia rápido da Mi Cartera'],
      ['Llave Pix para pagos (opcional)', 'Chave Pix para pagamentos (opcional)'],
      ['Usar esta llave Pix para todos los clientes', 'Usar esta chave Pix para todos os clientes'],
      ['Excluir ciertos clientes', 'Excluir determinados clientes'],
      ['Clientes excluidos de Pix global', 'Clientes excluídos do Pix global'],
      ['Configurar llave Pix global', 'Configurar chave Pix global'],
      ['Llave Pix para cobros', 'Chave Pix para cobranças'],
      ['Configurar Pix global', 'Configurar Pix global'],
      ['Clientes excluidos', 'Clientes excluídos'],
      ['Llave Pix global', 'Chave Pix global'],
      ['Llave Pix:', 'Chave Pix:'],
      ['Llave Pix y excluidos', 'Chave Pix e excluídos'],
      ['Aplicar a todos los clientes', 'Aplicar a todos os clientes'],
      ['Cobrar con QR Pix', 'Cobrar com QR Pix'],
      ['Recibo Imagen', 'Recibo Imagem'],
      ['Recibo visual (PNG)', 'Recibo visual (PNG)'],
      ['Marcar Alto Riesgo / Lista Negra', 'Marcar Alto Risco / Lista Negra'],
      ['Quitar de Lista Negra', 'Remover da Lista Negra'],
      ['ALTO RIESGO · NO PRESTAR', 'ALTO RISCO · NÃO EMPRESTAR'],
      ['Orden de recorrido diario', 'Ordem do trajeto diário'],
      ['Recorrido de hoy', 'Trajeto de hoje'],
      ['Ordena tus paradas y ábrelas en Maps', 'Ordene suas paradas e abra no Maps'],
      ['Abrir ruta en Google Maps', 'Abrir rota no Google Maps'],
      ['Guardar orden', 'Salvar ordem'],
      ['Copiar código', 'Copiar código'],
      ['Enviar WhatsApp', 'Enviar WhatsApp'],
      ['Guardar imagen', 'Salvar imagem'],
      ['Generar QR Code Pix', 'Gerar QR Code Pix'],
      ['Ordenar recorrido diario', 'Ordenar trajeto diário'],
      ['CRÉDITO VENCIDO · Atraso:', 'CRÉDITO VENCIDO · Atraso:'],
      ['ATRASADO · Mora acumulada:', 'EM ATRASO · Valor atrasado:'],
      ['Reporte Ejecutivo PDF', 'Relatório Executivo PDF'],
      ['Resumen imprimible de ruta, cartera, mora y Caja', 'Resumo imprimível de rota, carteira, atrasos e Caixa'],
      ['Generar PDF', 'Gerar PDF'],
      ['Guardar en PDF / Imprimir', 'Salvar em PDF / Imprimir'],
      ['Compartir / Descargar archivo', 'Compartilhar / Baixar arquivo'],
      ['Meta de ganancia mensual', 'Meta de lucro mensal'],
      ['Ganancia mensual deseada (R$)', 'Lucro mensal desejado (R$)'],
      ['Interés promedio (%)', 'Juros médios (%)'],
      ['Ciclos al mes', 'Ciclos por mês'],
      ['Préstamo promedio por cliente (R$)', 'Empréstimo médio por cliente (R$)'],
      ['Avance hacia tu meta', 'Progresso da sua meta'],
      ['Capital necesario', 'Capital necessário'],
      ['Falta colocar', 'Falta emprestar'],
      ['Créditos estimados', 'Créditos estimados'],
      ['Cobro diario meta', 'Cobrança diária meta'],
      ['Calculadora de meta mensual', 'Calculadora de meta mensal'],
      ['Herramientas Financieras', 'Ferramentas Financeiras'],
      ['Simulador de Reinversión', 'Simulador de Reinvestimento'],
      ['Simulador de reinversión', 'Simulador de reinvestimento'],
      ['Capital inicial (R$)', 'Capital inicial (R$)'],
      ['Rendimiento mensual (%)', 'Rendimento mensal (%)'],
      ['Reinversión (%)', 'Reinvestimento (%)'],
      ['Horizonte de tiempo', 'Horizonte de tempo'],
      ['Capital final', 'Capital final'],
      ['Ganancia retirada', 'Lucro retirado'],
      ['Socios y Reparto de Ganancias', 'Sócios e Divisão de Lucros'],
      ['Socios y reparto (%)', 'Sócios e divisão (%)'],
      ['Ganancia a repartir (R$)', 'Lucro a dividir (R$)'],
      ['Compartir liquidación por WhatsApp', 'Compartilhar divisão no WhatsApp'],
      ['Guardar exclusiones', 'Salvar exclusões'],
      ['Guía rápida de uso', 'Guia rápido de uso'],
    ],
    en: [
      // Headers, Hero & Navigation
      ['Tu cartera, siempre bajo control.', 'Your portfolio, always under control.'],
      ['Tus datos en este iPhone', 'Your data on this iPhone'],
      ['RESUMEN GENERAL', 'OVERVIEW'],
      ['EFECTIVO DISPONIBLE EN CAJA', 'AVAILABLE CASH ON HAND'],
      ['Caja abierta · movimientos locales', 'Cash open · local records'],
      ['Caja cerrada por hoy', 'Cash closed for today'],
      ['Reabrir Caja de hoy (para ingresar pagos o movimientos)', 'Reopen today\'s Cash (to add payments or movements)'],
      ['Reabrir Caja de hoy', 'Reopen today\'s Cash'],
      ['Abrir Caja', 'Reopen Cash'],
      ['¿Necesitas ingresar pagos o movimientos?', 'Need to enter payments or movements?'],
      ['TU JORNADA', 'YOUR DAY'],
      ['Meta de cobros de hoy', 'Today\'s collection goal'],
      ['Sin cobros atrasados ni pendientes hoy', 'No overdue or pending collections today'],
      ['Empieza en 3 pasos sencillos', 'Get started in 3 easy steps'],
      ['Ver guía', 'View guide'],
      ['Crea tu primer cliente', 'Create your first client'],
      ['Nombre y teléfono para recordatorios.', 'Name and phone for reminders.'],
      ['Simula y crea un crédito', 'Simulate & create a loan'],
      ['Calcula cuotas e interés al instante.', 'Calculate installments & interest instantly.'],
      ['¿Vienes de otro celular?', 'Switching from another phone?'],
      ['Trae tu respaldo JSON con un toque.', 'Import your JSON backup in one tap.'],
      ['Protege tu cartera', 'Protect your portfolio'],
      ['Aún no has guardado una copia de seguridad.', 'You haven\'t saved a backup yet.'],
      ['Guardar copia', 'Save backup'],

      // Tabs & Sections
      ['Gráficos e informes', 'Charts & Reports'],
      ['Copias y seguridad', 'Backups & Security'],
      ['Rutas de cobranza', 'Collection routes'],
      ['Administrar rutas', 'Manage routes'],
      ['Ruta principal', 'Main route'],
      ['Ruta actual:', 'Current route:'],
      ['Actividad reciente', 'Recent activity'],
      ['Accesos rápidos', 'Quick shortcuts'],
      ['Acción rápida', 'Quick action'],
      ['Menú de Mi Cartera', 'Mi Cartera Menu'],

      // Backups / Drive / Transfer
      ['Copias en Google Drive, iCloud o Archivos', 'Backups on Google Drive, iCloud or Files'],
      ['Guardar en Google Drive / iCloud', 'Save to Google Drive / iCloud'],
      ['Restaurar copia aquí', 'Restore backup here'],
      ['Pasar a otro celular', 'Transfer to another phone'],
      ['Pasar mi cartera a otro celular', 'Transfer my portfolio to another phone'],
      ['Descargar archivo JSON', 'Download JSON file'],
      ['Conexión automática avanzada con Google Drive (opcional)', 'Advanced Google Drive OAuth (optional)'],
      ['Respaldo y transferencia', 'Backup & Transfer'],
      ['Exportar copia JSON', 'Export JSON backup'],
      ['Exportar copia completa', 'Export full backup'],
      ['Importar copia', 'Import backup'],
      ['Importar desde Android', 'Import from Android'],
      ['Respaldar todas las rutas', 'Back up all routes'],
      ['Restaurar todas las rutas', 'Restore all routes'],
      ['Respaldo de esta ruta', 'Back up this route'],
      ['Aún no has guardado una copia fuera de este teléfono.', 'You haven\'t saved a backup outside this device yet.'],
      ['Sin respaldo', 'No backup'],
      ['Al día', 'On time'],

      // Settings, Theme, Language, CSV, Security, Integrity
      ['Apariencia en iPhone', 'Appearance on iPhone'],
      ['Elige el tema visual. Tus datos no se ven afectados.', 'Choose your visual theme. Your data is unaffected.'],
      ['Oscuro', 'Dark'],
      ['Claro', 'Light'],
      ['Exportar reportes (Excel / Numbers)', 'Export reports (Excel / Numbers)'],
      ['Descarga tablas CSV listas para Excel, Sheets o Numbers.', 'Download CSV tables ready for Excel, Sheets or Numbers.'],
      ['Créditos CSV', 'Loans CSV'],
      ['Abonos CSV', 'Payments CSV'],
      ['Caja CSV', 'Cash CSV'],
      ['Ver guía rápida interactiva', 'Open interactive quick guide'],
      ['Salud de almacenamiento', 'Storage health'],
      ['Diagnóstico de datos', 'Data diagnostics'],
      ['Ver diagnóstico completo', 'View full diagnostics'],
      ['Sin inconsistencias detectadas', 'No issues detected'],
      ['Clave de acceso', 'Passcode lock'],
      ['Crear clave de acceso', 'Create passcode'],
      ['Cambiar PIN', 'Change PIN'],
      ['Cambiar clave', 'Change passcode'],
      ['Desactivar clave', 'Disable passcode'],
      ['Desactivar protección', 'Disable lock'],
      ['Bloquear ahora', 'Lock now'],
      ['Bloquear al salir de Mi Cartera', 'Lock when leaving Mi Cartera'],
      ['Bloqueo automático por inactividad', 'Auto-lock on inactivity'],
      ['Modo discreto', 'Discreet mode'],
      ['Restablecer a cero', 'Reset to zero'],
      ['Restablecer todo', 'Reset all'],

      // Clients & Loans
      ['Nuevo cliente', 'New client'],
      ['Editar cliente', 'Edit client'],
      ['Eliminar cliente', 'Delete client'],
      ['Opciones de cliente', 'Client options'],
      ['Sin clientes en este filtro', 'No clients in this filter'],
      ['Sin clientes', 'No clients'],
      ['Con deuda', 'With balance'],
      ['En mora', 'Overdue'],
      ['Sin deuda', 'Paid off'],
      ['Historial de préstamos', 'Loan history'],
      ['Calidad del historial de pagos', 'Payment history quality'],
      ['Historial insuficiente', 'Insufficient history'],
      ['Sin préstamos evaluables todavía', 'No evaluable loans yet'],
      ['Nuevo crédito', 'New loan'],
      ['Crear crédito con estos datos', 'Create loan with these terms'],
      ['Crear crédito', 'Create loan'],
      ['Editar crédito', 'Edit loan'],
      ['Eliminar crédito', 'Delete loan'],
      ['Renovar crédito', 'Renew loan'],
      ['Opciones del crédito', 'Loan options'],
      ['Simulador de crédito', 'Loan simulator'],
      ['Compartir simulación', 'Share simulation'],
      ['Capital a prestar', 'Loan principal'],
      ['Interés fijo (%)', 'Fixed interest (%)'],
      ['Cantidad de cuotas', 'Number of installments'],
      ['Cuota estimada', 'Estimated installment'],
      ['Total a pagar', 'Total payable'],
      ['Ganancia (interés)', 'Interest profit'],
      ['Fin estimado', 'Estimated end date'],
      ['Orden: Más recientes', 'Sort: Most recent'],
      ['Orden: Mayor saldo pendiente', 'Sort: Highest balance'],
      ['Orden: Mayor atraso', 'Sort: Most overdue'],
      ['Orden: Cliente (A–Z)', 'Sort: Client (A–Z)'],
      ['Calendario de cuotas', 'Installment schedule'],
      ['Estado WhatsApp', 'WhatsApp Statement'],
      ['Último abono', 'Last payment'],
      ['Compartir', 'Share'],
      ['Llamar', 'Call'],

      // Collections & Reminders
      ['Cola de recordatorios WhatsApp', 'WhatsApp Reminder Queue'],
      ['Recordatorios WhatsApp', 'WhatsApp Reminders'],
      ['Abrir cola', 'Open queue'],
      ['Hora objetivo diaria de recordatorio', 'Daily target reminder time'],
      ['Recordatorio enviado hoy', 'Reminder sent today'],
      ['Recordar', 'Remind'],
      ['Registrar abono', 'Record payment'],
      ['Registrar cobro', 'Record collection'],
      ['Añadir otro pago', 'Add another payment'],
      ['Eliminar abono', 'Delete payment'],
      ['Historial de abonos', 'Payment history'],
      ['Cuotas que deseas pagar', 'Installments to pay'],
      ['Adjuntar comprobante (imagen o PDF)', 'Attach receipt (image or PDF)'],
      ['Próximos cobros', 'Upcoming collections'],
      ['Pendientes hoy:', 'Pending today:'],
      ['Ya enviados hoy:', 'Sent today:'],
      ['Cobros →', 'Collect →'],

      // Cash
      ['Compartir resumen de Caja', 'Share Cash summary'],
      ['Agregar dinero a caja base', 'Add cash to base'],
      ['Agregar dinero', 'Add cash'],
      ['Movimiento de caja', 'Cash movement'],
      ['Registrar movimiento', 'Record movement'],
      ['Movimientos del periodo', 'Period movements'],
      ['Revisar y cerrar caja', 'Review & close cash'],
      ['Realizar cierre de caja', 'Close cash register'],
      ['Historial de cierres', 'Closing history'],
      ['¿De dónde sale este valor?', 'Where does this balance come from?'],
      ['Saldo al cerrar', 'Closing balance'],
      ['Ingreso o egreso', 'Income or expense'],
      ['Periodo de caja', 'Cash period'],

      // Charts
      ['Cobros de los últimos 7 días', 'Collections — Last 7 Days'],
      ['Salud de la cartera activa', 'Active Portfolio Health'],
      ['Proyección próximos 7 días', 'Next 7-Day Projection'],
      ['Top 5 clientes con mayor exposición', 'Top 5 Clients by Exposure'],
      ['Tasa de recuperación', 'Recovery rate'],
      ['Índice de mora', 'Overdue rate'],
      ['Ticket promedio', 'Average loan'],
      ['Interés proyectado activo', 'Projected active interest'],
      ['Puntualidad de clientes', 'Client punctuality'],
      ['Reportes históricos · incluyen Clavos', 'Historical reports · includes Clavos'],
      ['Recaudación por día', 'Daily collections'],
      ['Mes del informe', 'Report month'],

      // Forms, labels & common buttons
      ['Buscar en tu cartera', 'Search your portfolio'],
      ['Buscar cliente o crédito', 'Search client or loan'],
      ['Buscar cliente, teléfono o crédito', 'Search client, phone or loan'],
      ['Nombre, teléfono, documento o crédito…', 'Name, phone, ID or loan…'],
      ['Nombre, teléfono o documento', 'Name, phone or ID'],
      ['Buscar por nombre, teléfono o documento…', 'Search by name, phone or ID…'],
      ['Buscar por cliente o crédito…', 'Search by client or loan…'],
      ['Fecha inicio', 'Start date'],
      ['Frecuencia', 'Frequency'],
      ['Diaria', 'Daily'],
      ['Semanal', 'Weekly'],
      ['Quincenal', 'Biweekly'],
      ['Mensual', 'Monthly'],
      ['Teléfono', 'Phone'],
      ['Documento', 'ID / Document'],
      ['Dirección', 'Address'],
      ['Referencia', 'Reference'],
      ['Notas', 'Notes'],
      ['Capital', 'Principal'],
      ['Saldo', 'Balance'],
      ['Pagado', 'Paid'],
      ['Pagada', 'Paid'],
      ['Abonada', 'Partial'],
      ['Pendiente', 'Pending'],
      ['Atrasado', 'Overdue'],
      ['Guardar cambios', 'Save changes'],
      ['Guardar', 'Save'],
      ['Cerrar', 'Close'],
      ['Cancelar', 'Cancel'],
      ['Entendido', 'Got it'],
      ['Eliminar', 'Delete'],
      ['Renombrar', 'Rename'],
      ['Abrir', 'Open'],
      ['Detalle', 'Details'],
      ['Prestar', 'Lend'],
      ['Cobrar', 'Collect'],
      ['Simular', 'Simulate'],
      ['Inicio', 'Home'],
      ['Clientes', 'Clients'],
      ['Créditos', 'Loans'],
      ['Cobros', 'Collections'],
      ['Caja', 'Cash'],
      ['Gráficos', 'Charts'],
      ['Ajustes', 'Settings'],
      ['Todos', 'All'],
      ['Activos', 'Active'],
      ['Pagados', 'Paid'],
      ['Bueno', 'Good'],
      ['Regular', 'Fair'],
      ['Malo', 'Poor'],
      ['Guía rápida de Mi Cartera', 'Mi Cartera Quick Guide'],
      ['Llave Pix para pagos (opcional)', 'Pix key for payments (optional)'],
      ['Usar esta llave Pix para todos los clientes', 'Use this Pix key for all clients'],
      ['Excluir ciertos clientes', 'Exclude specific clients'],
      ['Clientes excluidos de Pix global', 'Clients excluded from global Pix'],
      ['Configurar llave Pix global', 'Configure global Pix key'],
      ['Llave Pix para cobros', 'Pix key for collections'],
      ['Configurar Pix global', 'Configure global Pix'],
      ['Clientes excluidos', 'Excluded clients'],
      ['Llave Pix global', 'Global Pix key'],
      ['Llave Pix:', 'Pix key:'],
      ['Llave Pix y excluidos', 'Pix key & exclusions'],
      ['Aplicar a todos los clientes', 'Apply to all clients'],
      ['Cobrar con QR Pix', 'Collect with Pix QR'],
      ['Recibo Imagen', 'Image Receipt'],
      ['Recibo visual (PNG)', 'Visual Receipt (PNG)'],
      ['Marcar Alto Riesgo / Lista Negra', 'Flag High Risk / Blacklist'],
      ['Quitar de Lista Negra', 'Remove from Blacklist'],
      ['ALTO RIESGO · NO PRESTAR', 'HIGH RISK · DO NOT LEND'],
      ['Orden de recorrido diario', 'Daily Route Order'],
      ['Recorrido de hoy', 'Today\'s Route'],
      ['Ordena tus paradas y ábrelas en Maps', 'Order your stops & open in Maps'],
      ['Abrir ruta en Google Maps', 'Open route in Google Maps'],
      ['Guardar orden', 'Save order'],
      ['Copiar código', 'Copy code'],
      ['Enviar WhatsApp', 'Send WhatsApp'],
      ['Guardar imagen', 'Save image'],
      ['Generar QR Code Pix', 'Generate Pix QR Code'],
      ['Ordenar recorrido diario', 'Sort daily route'],
      ['CRÉDITO VENCIDO · Atraso:', 'EXPIRED LOAN · Overdue:'],
      ['ATRASADO · Mora acumulada:', 'OVERDUE · Past due:'],
      ['Reporte Ejecutivo PDF', 'Executive PDF Report'],
      ['Resumen imprimible de ruta, cartera, mora y Caja', 'Printable summary of route, portfolio, overdue & Cash'],
      ['Generar PDF', 'Generate PDF'],
      ['Guardar en PDF / Imprimir', 'Save as PDF / Print'],
      ['Compartir / Descargar archivo', 'Share / Download file'],
      ['Meta de ganancia mensual', 'Monthly Profit Goal'],
      ['Ganancia mensual deseada (R$)', 'Target monthly profit (R$)'],
      ['Interés promedio (%)', 'Average interest (%)'],
      ['Ciclos al mes', 'Cycles per month'],
      ['Préstamo promedio por cliente (R$)', 'Average loan per client (R$)'],
      ['Avance hacia tu meta', 'Progress toward goal'],
      ['Capital necesario', 'Required capital'],
      ['Falta colocar', 'Capital gap'],
      ['Créditos estimados', 'Estimated loans'],
      ['Cobro diario meta', 'Daily collection target'],
      ['Calculadora de meta mensual', 'Monthly goal calculator'],
      ['Herramientas Financieras', 'Financial Tools'],
      ['Simulador de Reinversión', 'Reinvestment Simulator'],
      ['Simulador de reinversión', 'Reinvestment simulator'],
      ['Capital inicial (R$)', 'Starting capital (R$)'],
      ['Rendimiento mensual (%)', 'Monthly yield (%)'],
      ['Reinversión (%)', 'Reinvestment (%)'],
      ['Horizonte de tiempo', 'Time horizon'],
      ['Capital final', 'Final capital'],
      ['Ganancia retirada', 'Withdrawn profit'],
      ['Socios y Reparto de Ganancias', 'Partners & Profit Split'],
      ['Socios y reparto (%)', 'Partners & profit split'],
      ['Ganancia a repartir (R$)', 'Profit pool (R$)'],
      ['Compartir liquidación por WhatsApp', 'Share split via WhatsApp'],
      ['Guardar exclusiones', 'Save exclusions'],
      ['Guía rápida de uso', 'Quick user guide'],
    ],
  };

  function translateString(str, lang) {
    if (!str || lang === 'es' || !DICT[lang]) return str;
    let out = str;
    for (const [src, dst] of DICT[lang]) {
      if (out.includes(src)) out = out.replaceAll(src, dst);
    }
    return out;
  }

  let translating = false;
  let observer = null;
  let debounceTimer = null;

  function formatTodayForLang(lang) {
    const locale = lang === 'pt' ? 'pt-BR' : lang === 'en' ? 'en-US' : 'es';
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  }

  function updateTodayLabel(lang) {
    const todayEl = document.getElementById('todayLabel');
    if (!todayEl) return;
    const formatted = formatTodayForLang(lang);
    if (todayEl.textContent !== formatted) {
      todayEl.textContent = formatted;
    }
  }

  function translateSubtree(root) {
    const lang = getLang();
    if (!root || translating) return;
    translating = true;
    if (observer) observer.disconnect();
    try {
      updateTodayLabel(lang);
      if (lang !== 'es' && DICT[lang]) {
        // 1. Nodos de texto
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const parentTag = node.parentElement?.tagName;
          if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'CODE') continue;
          const val = node.nodeValue;
          if (!val || !val.trim()) continue;
          const next = translateString(val, lang);
          if (next !== val) node.nodeValue = next;
        }
        // 2. Placeholders en inputs/textareas
        if (root.querySelectorAll) {
          root.querySelectorAll('input[placeholder],textarea[placeholder]').forEach((el) => {
            const ph = el.getAttribute('placeholder');
            const next = translateString(ph, lang);
            if (next !== ph) el.setAttribute('placeholder', next);
          });
        }
      }
    } finally {
      if (observer) {
        if (typeof observer.takeRecords === 'function') observer.takeRecords();
        if (document.body) observer.observe(document.body, { childList: true, subtree: true });
      }
      translating = false;
    }
  }

  // Traducir vistas/modales recién pintados sin bloquear el hilo principal ni generar bucles
  if (typeof MutationObserver === 'function' && document.body) {
    observer = new MutationObserver(() => {
      if (translating || getLang() === 'es') return;
      if (debounceTimer) return;
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        translateSubtree(document.body);
      }, 40);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Envolver notify para traducir toasts automáticamente
  if (typeof notify === 'function') {
    const origNotify = notify;
    notify = function (msg) {
      return origNotify(translateString(String(msg || ''), getLang()));
    };
  }

  // Traducción inicial si ya estaba configurado PT o EN
  if (getLang() !== 'es' && document.body) {
    translateSubtree(document.body);
  }

  window.MiCarteraI18n = {
    getLang,
    translateString,
    translateSubtree,
  };
})();
