// English message keys double as the fallback text.
export const es: Record<string, string> = {
  'Move time window': 'Desplazar intervalo', 'Left axis': 'Eje izquierdo', 'Right axis': 'Eje derecho',
  'Choose a data source': 'Elige una fuente de datos',
  'Connect an ROBD2 for read-only monitoring or explore ten minutes of simulated data.':
    'Conecta un ROBD2 en modo de solo lectura o explora diez minutos de datos simulados.',
  Delete: 'Eliminar', 'Delete recording?': '¿Eliminar grabación?', 'Delete recording': 'Eliminar grabación',
  'This removes the saved readings and markers. Export a copy first if you need them.':
    'Se eliminarán las lecturas y marcas guardadas. Exporta una copia antes si las necesitas.',
  'Recording status unknown': 'Estado de grabación desconocido',
  Workspace: 'Espacio de trabajo', Training: 'Entrenamiento', Device: 'Equipo',
  'Live monitor': 'Monitor en vivo', Sessions: 'Sesiones', Analytics: 'Análisis',
  Programs: 'Programas', 'Gas calculators': 'Cálculo de gases',
  Connection: 'Conexión', Diagnostics: 'Diagnóstico', Calibration: 'Calibración',
  'Main navigation': 'Navegación principal', 'Open navigation': 'Abrir menú',
  'Toggle sidebar': 'Alternar barra lateral', 'Skip to content': 'Saltar al contenido',
  'Dark mode': 'Modo oscuro', Language: 'Idioma', Close: 'Cerrar', Dismiss: 'Descartar',
  'Help & safety': 'Ayuda y seguridad', Experimental: 'Experimental',
  'ROBD2 Simulator': 'Simulador ROBD2', 'Demo mode': 'Modo demo', 'Choose source': 'Elegir fuente',
  'Experimental research software for supervised aerospace training. Not for clinical use or as a substitute for the device alarms.':
    'Software experimental para entrenamiento aeroespacial supervisado. No se debe usar en clínica ni en lugar de las alarmas del equipo.',
  'Choose the simulator for sample data or connect a device from the local Python service. This interface only sends read requests.':
    'Elige el simulador para ver datos de ejemplo o conecta un equipo desde el servicio local de Python. Esta interfaz solo envía consultas de lectura.',
  'The monitor keeps up to 901 readings. Recording starts with the latest sample. Pause view freezes the display only. Use Sessions to review or export a recording.':
    'El monitor conserva hasta 901 lecturas. La grabación comienza con la última muestra. Pausar la vista solo congela la pantalla. En Sesiones puedes revisar y exportar grabaciones.',
  'Times are UTC. Dashes mean unavailable data. Pulse and SpO₂ require Pilot Test mode and a valid probe. Step times and altitude require an active program.':
    'Las horas se indican en UTC. Un guion indica datos no disponibles. El pulso y la SpO₂ requieren el modo Pilot Test y un sensor válido. La altitud y los tiempos de etapa requieren un programa activo.',
  Streaming: 'Recibiendo', Paused: 'En pausa', Offline: 'Sin conexión', 'Last reading': 'Última lectura',
  Program: 'Programa', '2 s interval': 'Cada 2 s', samples: 'muestras', Samples: 'Muestras',
  'Pause view': 'Pausar vista', Resume: 'Reanudar', 'View paused at': 'Vista en pausa desde las',
  'Acquisition continues.': 'Continúa la adquisición.', 'Export CSV': 'Exportar CSV',
  'Start recording': 'Grabar', Recording: 'Grabando', 'Stop & save': 'Parar y guardar',
  'Recording saved': 'Grabación guardada', 'View sessions': 'Ver sesiones',
  'Add marker': 'Añadir marca', 'Marker added': 'Marca añadida', 'Session name': 'Nombre de sesión',
  'Marker label': 'Etiqueta de marca', Cancel: 'Cancelar',
  'Simulated samples only. Stop and save before leaving this tab to keep the session in this browser.':
    'Solo datos simulados. Detén y guarda la grabación antes de cerrar la pestaña para conservarla en este navegador.',
  'Captures the latest sample and subsequent readings on this computer. Recording continues if the tab closes.':
    'Guarda la última muestra y las lecturas siguientes en este equipo. La grabación continúa si se cierra la pestaña.',
  'Use anonymous labels. Avoid personal information.': 'Usa etiquetas anónimas. Evita los datos personales.',
  'Oximeter signal unavailable': 'Sin señal del oxímetro', 'Low SpO₂': 'SpO₂ baja',
  'Pulse outside 40–120 bpm': 'Pulso fuera de 40–120 lpm', 'High altitude': 'Altitud elevada',
  'Simulated altitude': 'Altitud simulada', 'Target altitude': 'Altitud objetivo', 'Step remaining': 'Tiempo restante',
  'No samples yet': 'Sin muestras', 'Choose a serial device or explore with simulated data.':
    'Elige un equipo serial o explora con datos simulados.',
  'Pulse rate': 'Pulso', 'O₂ concentration': 'Concentración de O₂', 'Loop pressure': 'Presión del circuito',
  Altitude: 'Altitud', 'View trend': 'Ver tendencia', 'Vital signs': 'Signos vitales',
  'Breathing loop': 'Circuito respiratorio', 'Altitude profile': 'Perfil de altitud',
  'Chart signals': 'Señales de la gráfica', 'Chart window': 'Intervalo de tiempo',
  'Expand chart': 'Ampliar gráfica', Trends: 'Tendencias', All: 'Todo',
  'Use arrow keys to inspect readings. See the sample table for values.':
    'Usa las flechas para revisar las lecturas. Los valores se encuentran en la tabla de muestras.',
  'Recent samples': 'Últimas muestras', 'View all': 'Ver todo', Time: 'Hora', Target: 'Objetivo',
  Elapsed: 'Transcurrido', Remaining: 'Restante', 'Device time': 'Hora del equipo', Markers: 'Marcas',
  'Sample snapshot': 'Captura de muestras', 'Newest first': 'Más recientes primero',
  'Previous page': 'Página anterior', 'Next page': 'Página siguiente',
  'Device recordings stay on the workstation. Demo recordings stay in this browser.':
    'Las grabaciones del equipo se guardan en la estación de trabajo y las de demostración en este navegador.',
  'Recording interrupted. Only committed samples are shown.': 'Grabación interrumpida. Solo se muestran las muestras guardadas.',
  'Serial device': 'Equipo serial', 'Search sessions': 'Buscar sesiones', 'Loading…': 'Cargando…',
  'No saved sessions': 'No hay sesiones guardadas', 'No matches': 'Sin coincidencias', Source: 'Fuente',
  'Start (UTC)': 'Inicio (UTC)', Duration: 'Duración', Status: 'Estado', Complete: 'Completa', Interrupted: 'Interrumpida',
  'Summary statistics': 'Resumen estadístico', 'Live buffer': 'Datos recientes',
  Signal: 'Señal', Valid: 'Válidas', Minimum: 'Mínimo', Mean: 'Media', Maximum: 'Máximo',
  'Std. dev.': 'Desv. estándar', Median: 'Mediana', Distribution: 'Distribución',
  'Counts per equal-width bin. Statistics exclude missing readings and use the population standard deviation.':
    'Frecuencias en intervalos de igual amplitud. Se excluyen los datos faltantes y se usa la desviación estándar poblacional.',
  'Local drafts only. Nothing is transmitted to the device.': 'Solo borradores locales. No se envía nada al equipo.',
  'Export draft': 'Exportar borrador', 'Program name': 'Nombre del programa', 'Save name': 'Guardar nombre',
  Mode: 'Modo', Hold: 'Mantener', Change: 'Cambiar', 'Duration (min)': 'Duración (min)',
  'Rate (ft/min)': 'Velocidad (ft/min)', 'Add step': 'Añadir etapa', 'Program steps': 'Etapas',
  'Remove step': 'Eliminar etapa', Value: 'Valor',
  'Select one data source at a time. Switching sources clears the live buffer.':
    'Selecciona una fuente de datos. Cambiarla borra las muestras recientes.',
  'Read only': 'Solo lectura', Port: 'Puerto', Refresh: 'Actualizar', Connect: 'Conectar',
  'Consecutive errors': 'Errores consecutivos', 'Sample age': 'Antigüedad de la muestra',
  'Searching…': 'Buscando…', 'No serial ports detected': 'No se detectaron puertos',
  'Only connect an ROBD2. The service verifies the first GET RUN ALL response before displaying data.':
    'Conecta únicamente un ROBD2. El servicio verifica la primera respuesta de GET RUN ALL antes de mostrar datos.',
  'This browser preview has no serial access. To use hardware, run the local recorder from the project root after installing the web requirements and building the frontend.':
    'Esta vista previa no tiene acceso serial. Para usar el equipo, instala los requisitos web, compila la interfaz e inicia el servicio local desde la raíz del proyecto.',
  'Explore the dashboard with synthetic readings every two seconds and ten minutes of example history. No hardware is used.':
    'Explora el monitor con muestras simuladas cada dos segundos y diez minutos de historial de ejemplo. No se usa el equipo.',
  'Disconnect the device to switch to demo mode.': 'Desconecta el equipo para pasar al modo demo.',
  'Start demo': 'Iniciar demo', Disconnect: 'Desconectar',
  'Read-only requests share the same serial connection as the monitor.':
    'Las consultas de solo lectura comparten la conexión serial con el monitor.',
  'Status command': 'Comando de estado', 'Send query': 'Consultar', 'Query history': 'Historial de consultas',
  'No queries yet': 'Sin consultas', Clear: 'Borrar',
  'Simulated responses only. A dash marks commands unavailable in the simulator.':
    'Solo respuestas simuladas. Un guion indica comandos no disponibles en el simulador.',
  'Record O₂ and ADC 12 observations. This does not calibrate the instrument.':
    'Registra las mediciones de O₂ y ADC 12. Esta función no calibra el equipo.',
  'Example references only. The simulator uses fixed test values independent of the monitor.':
    'Solo referencias de ejemplo. El simulador usa valores fijos de prueba independientes del monitor.',
  'Use only with the matching reference established by a qualified operator. References stay in this tab for this connection.':
    'Usa la referencia correspondiente preparada por un operador cualificado. Las referencias se guardan en esta pestaña para la conexión actual.',
  'Room air': 'Aire ambiente', 'Pure oxygen': 'Oxígeno puro', 'No reference recorded': 'Sin referencia',
  'Replace reading': 'Reemplazar lectura', 'Capture reading': 'Capturar lectura', Slope: 'Pendiente',
  'Reference comparison': 'Comparación de referencias',
  'Check the references. No valid line can be drawn.': 'Revisa las referencias. No se puede trazar una recta válida.',
  'Educational estimates only. Verify assumptions independently before use.':
    'Estimaciones educativas. Verifica los supuestos de forma independiente antes de usarlos.',
  Physiology: 'Fisiología', Consumption: 'Consumo', 'Cylinder capacity': 'Capacidad de cilindros',
  'Session cost': 'Costo por sesión', Inputs: 'Parámetros', Reset: 'Restablecer', Estimates: 'Estimaciones',
  'Altitude (ft)': 'Altitud (ft)', 'Recovery (min)': 'Recuperación (min)', 'Recovery O₂ (L/min)': 'O₂ de recuperación (L/min)',
  'Students per week': 'Alumnos por semana', Weeks: 'Semanas', 'Contingency (%)': 'Imprevistos (%)',
  'Air (COP/m³)': 'Aire (COP/m³)', 'Air (m³)': 'Aire (m³)', Air: 'Aire',
  'Barometric pressure': 'Presión barométrica', 'Alveolar O₂': 'O₂ alveolar', 'Model SaO₂': 'SaO₂ teórica',
  'Reference ventilation': 'Ventilación de referencia',
  'Outside the model domain. Check the PaCO₂ assumption.': 'Fuera del dominio del modelo. Verifica la PaCO₂.',
  'Room air model with fixed PaCO₂, R = 0.8, 5 mmHg gradient and standard dissociation curve. Does not model acclimatization or predict individual readings.':
    'Modelo en aire ambiente con PaCO₂ fija, R = 0,8, gradiente de 5 mmHg y curva estándar de disociación. No representa la aclimatación ni predice lecturas individuales.',
  'Per week': 'Por semana', Total: 'Total', Cost: 'Costo', 'With contingency': 'Con imprevistos',
  'Whole sessions per gas': 'Sesiones completas por gas', 'Session capacity': 'Capacidad de sesiones',
  'Per-session gas volumes use linearly interpolated Appendix H flows at constant altitude and the specified oxygen flow during recovery. Excludes startup and losses.':
    'Volúmenes por sesión con flujos del apéndice H interpolados linealmente a altitud constante y el flujo de oxígeno indicado para recuperación. Se excluyen el arranque y las pérdidas.',
  'Check the highlighted inputs.': 'Revisa los campos resaltados.',
  'Local recorder unavailable. Check the Python service.': 'Grabador local no disponible. Revisa el servicio de Python.',
  'Port unavailable. Refresh the list and try again.': 'Puerto no disponible. Actualiza la lista y vuelve a intentarlo.',
  'Serial connection lost. Check the cable and reconnect.': 'Se perdió la conexión serial. Revisa el cable y vuelve a conectar.',
  'The connection changed. Check the data source.': 'La conexión cambió. Revisa la fuente de datos.',
  'No complete reply. Check the device, cable and port permissions.': 'Respuesta incompleta. Revisa el equipo, el cable y los permisos del puerto.',
  'Another device is already connected.': 'Ya hay un equipo conectado.',
  'Stop the current recording first.': 'Detén primero la grabación actual.',
  'This session is no longer recording.': 'La sesión ya no está grabando.',
  'Session unavailable.': 'Sesión no disponible.', 'Waiting for a fresh sample.': 'Esperando una muestra nueva.',
  'Storage unavailable. Check disk space and access.': 'Almacenamiento no disponible. Revisa el espacio en disco y los permisos.',
  'Only listed read commands are supported.': 'Solo se admiten consultas de lectura de la lista.',
  'Another operation is in progress.': 'Hay otra operación en curso.',
  'Could not complete the request': 'No se pudo completar la solicitud',
}
