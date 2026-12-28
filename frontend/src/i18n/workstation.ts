// The recorder uses English message keys. Codes, protocol replies, units,
// free text and exported data schemas retain their original representation.
export const workstation: Record<string, string> = {
  Connecting: 'Conectando', Receiving: 'Recibiendo', Unavailable: 'No disponible', 'No recent samples': 'Sin muestras recientes',
  'Invalid oxygen reading. Check the instrument.': 'Lectura de oxígeno no válida. Revisa el equipo.',
  'Invalid numeric reply. Check the instrument.': 'Respuesta numérica no válida. Revisa el equipo.',
  'Invalid step data. Check the instrument.': 'Datos del paso no válidos. Revisa el equipo.',
  'A phase starts at a program change, target change, step timer reset or timing break. Idle and simulator modes ignore step changes. Values are means of available samples.':
    'Una fase comienza cuando cambia el programa o la altitud objetivo, se reinicia el tiempo del paso o se interrumpe el muestreo. En reposo y en modo simulador se ignoran los cambios de paso. Se muestran los promedios de las muestras disponibles.',
  Activity: 'Actividad',
  'Add review marker': 'Añadir marca de revisión',
  'Adjust the start if recording began mid-program. The overlay is for review only.':
    'Ajusta el inicio si la grabación comenzó con el programa en curso. La superposición es solo para revisión.',
  'Align recordings': 'Alinear grabaciones',
  'All samples, timing, marker text and captured lab streams. Check clock offsets before interpreting alignment.':
    'Incluye todas las muestras, tiempos, textos de marcas y señales de laboratorio capturadas. Revisa los desfases de los relojes antes de interpretar la alineación.',
  'All sources': 'Todas las fuentes', 'All statuses': 'Todos los estados',
  'Allow pop-ups for the local dashboard to open a shared display.':
    'Permite las ventanas emergentes en el panel local para abrir una pantalla compartida.',
  'Append factual summary': 'Añadir resumen de datos',
  'Attach a copy of a local draft from Programs. Later changes to the draft will not affect this review.':
    'Adjunta una copia de un borrador local de Programas. Los cambios posteriores en el borrador no afectarán esta revisión.',
  'Attached reference readings': 'Lecturas de referencia adjuntas',
  'Back up now': 'Crear copia ahora',
  'Backup failed. Check storage and try again.': 'No se pudo crear la copia de seguridad. Revisa el almacenamiento y vuelve a intentarlo.',
  'Browser only': 'Solo navegador',
  'CSV example': 'Ejemplo CSV',
  'CSV with elapsed seconds, altitude in feet and optional events.': 'CSV con segundos transcurridos, altitud en pies y eventos opcionales.',
  'Calibration record': 'Registro de calibración',
  'Cannot play this video.': 'No se puede reproducir este video.',
  'Cannot reach the GitHub releases page. Check the connection and try again later.':
    'No se puede acceder a las versiones de GitHub. Revisa la conexión y vuelve a intentarlo más tarde.',
  Channel: 'Canal', 'Check for updates': 'Buscar actualizaciones',
  'Check for updates when I open the dashboard': 'Buscar actualizaciones al abrir el panel',
  'Check the CSV headers, increasing time_s values and altitude_ft column. Limit the file to 100,000 rows and 12 MiB.':
    'Revisa los encabezados CSV, los valores crecientes de time_s y la columna altitude_ft. El límite es de 100 000 filas y 12 MiB.',
  'Check the required fields and input limits.': 'Revisa los campos obligatorios y los límites de los valores.',
  'Checks recorded': 'Verificaciones registradas',
  'Choose a ROBD2 trace JSON with up to 50,000 frames and 24 MiB.':
    'Elige un archivo JSON de traza del ROBD2 de hasta 50 000 tramas y 24 MiB.',
  'Choose a recording': 'Elegir grabación', 'Choose video': 'Elegir video',
  'Clock reset. Repeated or reversed times use a two-second placeholder. Alignment is disabled.':
    'Se reinició el reloj. Los tiempos repetidos o en retroceso se representan con un intervalo provisional de dos segundos. Se desactivó la alineación.',
  'Close comparison': 'Cerrar comparación', Command: 'Comando',
  'Command and response bytes can contain equipment identifiers. Open this JSON in the emulator to review parsing offline.':
    'Los comandos y las respuestas pueden contener identificadores del equipo. Abre este JSON en el emulador para revisar la interpretación sin conexión.',
  'Compare runs': 'Comparar sesiones', 'Confirm units': 'Confirmar unidades',
  'Consecutive device clock repeats · {{repeated}}.': 'Repeticiones consecutivas del reloj del equipo · {{repeated}}.',
  'Counts cover up to 30 recent samples. Availability depends on mode and probe. Check values and units against the instrument.':
    'El recuento abarca hasta 30 muestras recientes. La disponibilidad depende del modo y del sensor. Comprueba los valores y las unidades en el equipo.',
  Current: 'Actual',
  'Dashed lines show B within the time span of A.': 'Las líneas discontinuas muestran B dentro del intervalo de A.',
  'Data & settings': 'Datos y ajustes', Debrief: 'Análisis de la sesión', 'Debrief notes': 'Notas de la sesión',
  'Delete entry': 'Eliminar registro', 'Delete entry?': '¿Eliminar registro?',
  'Demo recordings and local program drafts use unencrypted browser storage. Keep participant information out of these fields.':
    'El navegador guarda las grabaciones de demostración y los borradores locales sin cifrar. No incluyas información de los participantes en estos campos.',
  'Device check': 'Verificación del equipo',
  'Device data stays on this computer. Protect downloaded files separately.':
    'Los datos del equipo se guardan en esta computadora. Protege por separado los archivos descargados.',
  'Device exports': 'Exportar datos del equipo', 'Device program comparison': 'Comparación con el programa del equipo',
  'Device time units': 'Unidades de tiempo del equipo', Different: 'Diferente', 'Different steps': 'Pasos diferentes',
  'Disconnect the instrument before recovery.': 'Desconecta el equipo antes de iniciar la recuperación.',
  'Display hidden': 'Pantalla oculta', 'Download JSON': 'Descargar JSON', 'Download XDF': 'Descargar XDF',
  'Download trace': 'Descargar traza', 'Draft start relative to recording (s)': 'Inicio del borrador respecto a la grabación (s)',
  'Draft units': 'Unidades del borrador', 'Dropped locally': 'Descartadas localmente',
  'Due for review': 'Revisión pendiente', 'Duration (s)': 'Duración (s)',
  'Edit a local draft and compare it with the instrument. No settings are changed.':
    'Edita un borrador local y compáralo con el equipo. Los ajustes del equipo se conservan.',
  'Edit review': 'Editar revisión', Emulator: 'Emulador', 'Encrypted recordings': 'Grabaciones cifradas',
  'Equipment ID': 'Identificador del equipo', 'Equipment check': 'Revisión del equipo',
  'Event timeline': 'Cronología de eventos',
  'Experimental display. Always use the instrument alarms.': 'Pantalla experimental. Usa siempre las alarmas del equipo.',
  'Explore replay': 'Explorar reproducción', 'Explore trends': 'Explorar tendencias',
  'Export phases': 'Exportar fases', 'Export readback': 'Exportar lectura', 'Export trace': 'Exportar traza',
  'Export validation': 'Exportar verificación',
  'Exports are unencrypted. Choose a secure destination and share only with permission.':
    'Los archivos exportados no están cifrados. Elige un destino seguro y compártelos solo con autorización.',
  'Files stay in this tab. Positive offsets move a source later. Verify alignment with a shared event. The two-second poll limits timing precision.':
    'Los archivos permanecen en esta pestaña. Un desfase positivo retrasa la fuente. Verifica la alineación con un evento común. El muestreo cada dos segundos limita la precisión temporal.',
  'Find LSL streams': 'Buscar señales LSL', 'First 25 parse errors': 'Primeros 25 errores de interpretación',
  'First – last': 'Primera – última', 'Full screen': 'Pantalla completa', 'GitHub releases': 'Versiones en GitHub',
  'Hardware validation': 'Verificación del equipo físico', 'Hide display': 'Ocultar pantalla',
  'I compared the identity, firmware and status flags with the instrument.':
    'Comparé la identidad, el firmware y los indicadores de estado con los del equipo.',
  'I have permission to discover and record these streams.': 'Tengo permiso para buscar y grabar estas señales.',
  'I have permission to review this video.': 'Tengo permiso para revisar este video.',
  'Include names, timestamps, raw replies, device details, notes and marker text.':
    'Incluir nombres, fechas y horas, respuestas originales, detalles del equipo, notas y texto de las marcas.',
  'Include pulse and SpO₂ with permission': 'Incluir pulso y SpO₂ con autorización',
  Inspection: 'Inspección', Instructor: 'Instructor',
  'Integrity and test write verified': 'Integridad y escritura de prueba verificadas',
  Irregular: 'Irregular', 'Jump to alignment': 'Ir a la alineación', 'Keep snapshot': 'Conservar copia',
  'Keep the private key file with your protected OS account. Backups require that file.':
    'Guarda el archivo de clave privada en tu cuenta protegida del sistema operativo. Las copias de seguridad requieren ese archivo.',
  'Keyboard shortcuts': 'Atajos de teclado',
  'LSL discovers sources on the lab network. Select up to four streams. Clock offsets are estimates. No ROBD2 readings are broadcast.':
    'LSL busca fuentes en la red del laboratorio. Selecciona hasta cuatro señales. Los desfases de los relojes son estimaciones. No se transmiten lecturas del ROBD2.',
  'Lab streaming is unavailable. Check the network and the LSL installation.':
    'Las señales de laboratorio no están disponibles. Revisa la red y la instalación de LSL.',
  'Lab streams': 'Señales de laboratorio',
  'Lab streams, notes and serial frames are also removed. Encrypted backups keep their own copies until rotated.':
    'También se eliminan las señales de laboratorio, las notas y las tramas seriales. Las copias cifradas conservan estos datos hasta que se reemplazan.',
  'Last clock correction': 'Última corrección del reloj', 'Linked video': 'Video vinculado',
  'Local draft': 'Borrador local', 'Local video': 'Video local', 'Log maintenance': 'Registrar mantenimiento',
  Maintenance: 'Mantenimiento', 'Maintenance entry unavailable. Refresh the page.': 'Registro de mantenimiento no disponible. Actualiza la página.',
  'Mark observations as they happen. Shortcuts work only here during recording.':
    'Marca las observaciones a medida que ocurren. Los atajos solo funcionan aquí durante la grabación.',
  'Marker text': 'Texto de la marca', Match: 'Coincide', 'Minutes and ft/min': 'Minutos y ft/min',
  'Missing data': 'Datos faltantes',
  'Move the new window to the second monitor. It opens hidden, excludes names and notes, and closes when you leave this page.':
    'Mueve la nueva ventana al segundo monitor. Los datos comienzan ocultos, se excluyen nombres y notas y la ventana se cierra al salir de esta página.',
  Name: 'Nombre', 'Name, study, code, tag or port': 'Nombre, estudio, código, etiqueta o puerto',
  Next: 'Siguiente', 'Next due': 'Próxima revisión', 'Next event': 'Evento siguiente',
  'No compatible streams found.': 'No se encontraron señales compatibles.',
  'No maintenance entries': 'No hay registros de mantenimiento', 'No markers yet.': 'Aún no hay marcas.',
  'No newer release found.': 'No se encontró una versión más reciente.',
  'No snapshots yet.': 'Aún no hay copias de seguridad.', None: 'Ninguno', Observation: 'Observación',
  'Offline emulator. No commands are sent. Changes last only until you leave this view.':
    'Emulador sin conexión. No se envían comandos. Los cambios duran solo hasta salir de esta vista.',
  'Offset (s)': 'Desfase (s)', 'Open CSV': 'Abrir CSV', 'Open display': 'Abrir pantalla',
  'Open the local recorder to use this feature.': 'Abre el grabador local para usar esta función.',
  'Open trace': 'Abrir traza', Optional: 'Opcional', 'Outside video coverage': 'Fuera del intervalo del video',
  'Overlay channel': 'Superponer canal', 'Oximeter data missing': 'Faltan datos del oxímetro',
  'Oximeter data resumes': 'Se reanudan los datos del oxímetro', Pause: 'Pausar',
  'Phase change': 'Cambio de fase', 'Phase summary': 'Resumen por fases',
  'Planned and recorded altitude': 'Altitud prevista y registrada', 'Planned program': 'Programa previsto',
  Play: 'Reproducir', 'Play or pause': 'Reproducir o pausar', 'Playback speed': 'Velocidad de reproducción',
  'Poll errors': 'Errores de consulta', Previous: 'Anterior', 'Previous event': 'Evento anterior', Privacy: 'Privacidad',
  'Pulse and SpO₂ were both present in {{pairs}} samples.': 'Se registraron el pulso y la SpO₂ en {{pairs}} muestras.',
  'Quick markers': 'Marcas rápidas',
  'ROBD2 samples, relative time, event types, units, study, subject codes and tags. These may still identify people. Lab streams are available separately in XDF.':
    'Incluye muestras del ROBD2, tiempo relativo, tipos de evento, unidades, estudio, códigos de participantes y etiquetas. Estos datos aún pueden identificar a personas. Las señales de laboratorio se exportan por separado en XDF.',
  'Rate (ft/s)': 'Tasa (ft/s)', 'Read buffer': 'Leer búfer',
  'Read names and steps from an idle instrument. Confirm the time units for this firmware on the panel. No program is uploaded or run.':
    'Lee nombres y pasos del equipo en reposo. Confirma en el panel las unidades de tiempo de este firmware. No se carga ni se ejecuta ningún programa.',
  'Read program': 'Leer programa', Readback: 'Lectura del equipo', 'Recorded altitude': 'Altitud registrada',
  'Recorded {{n}} samples in {{phases}} phases with {{markers}} markers.':
    'Se registraron {{n}} muestras en {{phases}} fases con {{markers}} marcas.',
  'Recording begins': 'Comienza la grabación', 'Recording start': 'Inicio de grabación',
  Recover: 'Recuperar', 'Recover missing records?': '¿Recuperar registros faltantes?',
  'Remove channel': 'Quitar canal', 'Remove log': 'Quitar registro', 'Remove video': 'Quitar video',
  'Replay position': 'Posición de reproducción', Reply: 'Respuesta',
  'Requires a fresh idle connection with recording stopped.': 'Se requiere una conexión activa con el equipo en reposo y la grabación detenida.',
  'Research export': 'Exportación para investigación', 'Response marked': 'Respuesta marcada',
  Restored: 'Recuperados', Result: 'Resultado', Review: 'Revisión', 'Review channels': 'Revisar canales',
  'Save a second recording from the same source to compare.': 'Guarda otra grabación de la misma fuente para comparar.',
  'Save entry': 'Guardar registro', 'Save review': 'Guardar revisión',
  'Saved on the last sample at or before the cursor.': 'Se guarda en la última muestra en el cursor o antes de él.',
  'Search maintenance': 'Buscar en mantenimiento', 'Second recording': 'Segunda grabación',
  'Seconds and ft/s': 'Segundos y ft/s', 'Select session': 'Seleccionar sesión',
  'Select visible sessions': 'Seleccionar sesiones visibles', 'Sensor observation': 'Observación del sensor',
  'Serial trace': 'Traza serial', Service: 'Servicio técnico', 'Service date': 'Fecha de servicio',
  'Service notes': 'Notas de servicio', 'Service schedule': 'Calendario de mantenimiento',
  'Session replay': 'Reproducción de la sesión', 'Share readings': 'Compartir lecturas',
  'Shared display': 'Pantalla compartida', 'Sharing readings': 'Compartiendo lecturas', 'Show more': 'Mostrar más',
  Simulator: 'Simulador', 'Simulator log': 'Registro del simulador', 'Slowest poll': 'Consulta más lenta',
  'Snapshot of the last 500 exchanges, including failed replies. Exports may contain serial numbers and sensitive data. Open a trace under Sessions to emulate it offline.':
    'Vista de los últimos 500 intercambios, incluidas las respuestas fallidas. La exportación puede contener números de serie y datos sensibles. Abre una traza en Sesiones para emularla sin conexión.',
  'Snapshot unavailable. Refresh the list and try again.': 'Copia no disponible. Actualiza la lista y vuelve a intentarlo.',
  'SpO₂': 'SpO₂', Space: 'Espacio', 'Loop O₂': 'O₂ del circuito',
  'Step one sample. Drag a trace or select an event to jump in time.':
    'Avanza o retrocede una muestra. Arrastra una curva o selecciona un evento para desplazarte en el tiempo.',
  'Step target': 'Objetivo del paso',
  'Storage verification failed. Preserve the data folder and check the most recent backup.':
    'Falló la verificación del almacenamiento. Conserva la carpeta de datos y revisa la copia más reciente.',
  Stream: 'Señal', Study: 'Estudio', 'Study details': 'Datos del estudio', 'Subject code': 'Código de participante',
  'Sync sources': 'Sincronizar fuentes',
  'Synthetic example. Changes last only until you leave this view.':
    'Ejemplo con datos sintéticos. Los cambios duran solo hasta salir de esta vista.',
  Tags: 'Etiquetas', 'Task cue': 'Señal de tarea', Telemetry: 'Telemetría',
  'The Windows account protects the key. Recovery requires the original profile and key file.':
    'La cuenta de Windows protege la clave. Para recuperar los datos se necesitan el perfil original y el archivo de clave.',
  'The chart marks the first 100 annotations. Overlapping numbers are omitted.':
    'La gráfica muestra las primeras 100 marcas. Los números superpuestos se omiten.',
  'The last five encrypted snapshots stay on this computer. Device sessions trigger backup when they end. Deleted records can remain in older snapshots.':
    'Esta computadora conserva las cinco últimas copias cifradas. Al finalizar una sesión del equipo se crea una copia. Las copias anteriores pueden contener registros eliminados.',
  'The stream list has expired. Search for streams again.': 'La lista de señales caducó. Vuelve a buscar señales.',
  'This channel has no recorded samples.': 'No hay muestras registradas en este canal.',
  'This overlay exceeds 300,000 samples. Export XDF to review the full stream.':
    'La superposición supera las 300 000 muestras. Exporta el XDF para revisar la señal completa.',
  'This recording has no serial trace.': 'Esta grabación no contiene una traza serial.',
  'This restores missing sessions and maintenance entries, including deleted ones. Existing records stay unchanged.':
    'Se recuperarán las sesiones y los registros de mantenimiento faltantes, incluidos los eliminados. Los registros existentes se conservarán sin cambios.',
  'This review changed in another window. Reopen the session before editing.':
    'Esta revisión cambió en otra ventana. Vuelve a abrir la sesión para editarla.',
  'Timestamps run backwards. Alignment is unavailable for this recording.':
    'Las marcas de tiempo retroceden. No es posible alinear esta grabación.',
  'Timing breaks · {{n}}. Longest run without a complete pair · {{longest}} samples.':
    'Interrupciones de tiempo · {{n}}. Serie más larga sin un par completo · {{longest}} muestras.',
  'Track service dates and sensor observations. Entries do not change the instrument.':
    'Registra fechas de servicio y observaciones de sensores. Los registros no modifican el equipo.',
  'Unrecognized program format. Check the device firmware.': 'Formato de programa desconocido. Revisa el firmware del equipo.',
  'Update available': 'Actualización disponible',
  'Update checks contact GitHub and include preview releases for this build. No recordings are sent. Updates are installed manually.':
    'La búsqueda consulta GitHub e incluye versiones preliminares para esta edición. No se envían grabaciones. Las actualizaciones se instalan manualmente.',
  'Use a supervised bench with no participant connected. These observations cannot certify readiness.':
    'Usa un banco de pruebas supervisado sin participantes conectados. Estas observaciones no certifican que el equipo esté listo para su uso.',
  'Use coded identifiers. Reports and exports can include these fields.':
    'Usa identificadores codificados. Los informes y las exportaciones pueden incluir estos campos.',
  'Verify storage': 'Verificar almacenamiento', 'Verifying backup…': 'Verificando copia…', Video: 'Video',
  'Video and flight log files stay in this browser tab. Leaving the session releases them. Shared displays hide names and notes.':
    'Los archivos de video y de vuelo permanecen en esta pestaña. Se liberan al salir de la sesión. Las pantallas compartidas ocultan nombres y notas.',
  'View maintenance entry': 'Ver registro de mantenimiento', 'Waiting for a second sample': 'Esperando una segunda muestra',
  channels: 'canales', errors: 'errores', frames: 'tramas', sessions: 'sesiones', steps: 'pasos',
}
