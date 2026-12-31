import type { Page } from '../types/index.ts'

export type GuideLanguage = 'en' | 'es'
export type GuideArea = Page | 'workstation'
export type Lesson = readonly [title: string, first: string, second: string, third: string]

// Static instructions accompany prerecorded summaries. Never interpolate session data or UI contents.
export const lessons = {
  launcher: {
    page: 'workstation',
    en: [
      "Start and close the recorder",
      "Open the recorder and choose your language. Keep the small window open.",
      "If you close the browser, choose Open dashboard to return.",
      "Before choosing Exit, stop and save any recording. Then disconnect the instrument under Connection.",
    ],
    es: [
      "Abrir y cerrar el grabador",
      "Abre el grabador y escoge el idioma. Deja abierta la ventana pequeña.",
      "Si cierras el navegador, selecciona Abrir monitor para volver al panel.",
      "Antes de salir, selecciona Parar y guardar si estás grabando. Luego desconecta el equipo en Conexión.",
    ],
  },
  layout: {
    page: 'workstation',
    en: [
      "Language, navigation and theme",
      "Use the globe at the top to switch between English and Spanish. The guide changes with you.",
      "Open the side menu to move between tools. On a narrow screen, use the menu button.",
      "Choose the moon for dark mode, or the sun to switch back.",
    ],
    es: [
      "Idioma, menú y tema",
      "Usa el ícono del globo para cambiar entre español e inglés. La guía también cambia de idioma.",
      "Abre el menú lateral para cambiar de herramienta. En una pantalla pequeña, toca el botón del menú.",
      "Selecciona la luna para activar el modo oscuro o el sol para volver al tema claro.",
    ],
  },
  safety: {
    page: 'workstation',
    en: [
      "Before a bench check",
      "Test on a supervised bench with no participant connected. Keep the instrument and its alarms in view.",
      "This app reads data. It cannot run a program, calibrate the instrument, or control gas delivery.",
      "Stop narration if it distracts you. Follow your approved procedure for any warning.",
    ],
    es: [
      "Antes de la prueba de banco",
      "Haz las pruebas bajo supervisión, sin participantes conectados. Mantén a la vista el equipo y sus alarmas.",
      "Esta aplicación lee datos. No ejecuta programas, no calibra el equipo ni controla el suministro de gases.",
      "Detén el audio si te distrae. Ante cualquier alerta, sigue el procedimiento aprobado.",
    ],
  },
  privacy: {
    page: 'workstation',
    en: [
      "Protect local data",
      "Use codes for people and sessions. Keep names and health details out of drafts.",
      "Device recordings are encrypted. Browser demos, profile drafts, archived reads, and downloads are not encrypted.",
      "Save exports in a protected location. Check the contents and permissions before sharing.",
    ],
    es: [
      "Proteger los datos locales",
      "Usa códigos para identificar a las personas y las sesiones. Evita incluir nombres o datos de salud en los borradores.",
      "Las grabaciones del equipo están cifradas. Las demostraciones, los borradores, las lecturas archivadas y las descargas quedan sin cifrar.",
      "Guarda los archivos en un lugar protegido. Revisa el contenido y los permisos antes de compartirlos.",
    ],
  },
  connect: {
    page: 'connection',
    en: [
      "Connect the instrument",
      "In the local recorder, open Connection. Check the adapter and null modem cable.",
      "Select Refresh, then match the port to the one in Windows Device Manager.",
      "Choose Connect. Check that fresh readings match the instrument before you record.",
    ],
    es: [
      "Conectar el equipo",
      "En el grabador local, abre Conexión. Revisa el adaptador y el cable de módem nulo.",
      "Selecciona Actualizar y compara el puerto con el que aparece en el Administrador de dispositivos de Windows.",
      "Elige Conectar. Antes de grabar, verifica que las lecturas se actualicen y coincidan con las del equipo.",
    ],
  },
  demo: {
    page: 'connection',
    en: [
      "Practice with simulated readings",
      "To practice without hardware, open Connection and choose Start demo.",
      "Look for the Demo mode badge. The readings update every two seconds.",
      "When you're finished, stop and save any recording, then return to Connection and disconnect.",
    ],
    es: [
      "Practicar con datos simulados",
      "Para practicar sin conectar el equipo, abre Conexión y selecciona Iniciar demo.",
      "Busca la etiqueta Modo demo. Las lecturas se actualizan cada dos segundos.",
      "Cuando termines, selecciona Parar y guardar si estás grabando. Vuelve a Conexión y elige Desconectar.",
    ],
  },
  reconnect: {
    page: 'connection',
    en: [
      "Missing port or stale readings",
      "If no port appears, check the adapter driver. Close other serial applications, then refresh the list.",
      "Last reading means the display may be out of date. Check the instrument first.",
      "Review sample age and errors in Connection. Save any active recording before changing sources.",
    ],
    es: [
      "Puerto ausente o datos desactualizados",
      "Si no aparece el puerto, revisa el controlador del adaptador. Cierra otras aplicaciones que usen el puerto y actualiza la lista.",
      "Si ves Última lectura, los datos pueden estar desactualizados. Revisa primero el equipo.",
      "En Conexión, revisa la antigüedad de la muestra y los errores. Guarda la grabación antes de cambiar de fuente.",
    ],
  },
  monitor: {
    page: 'monitor',
    en: [
      "Read the live monitor",
      "Check the source at the top. Look for Streaming before using the latest readings.",
      "Choose a sensor card to see its trend. Select simulated altitude to compare it with the target.",
      "A dash means the reading is unavailable. Check Pilot Test mode and the probe on the instrument.",
    ],
    es: [
      "Leer el monitor en vivo",
      "Revisa la fuente en la parte superior. Busca el estado Recibiendo antes de usar las últimas lecturas.",
      "Selecciona una tarjeta para ver la tendencia. Elige Altitud simulada para compararla con el objetivo.",
      "Una raya indica que falta la lectura. Verifica el modo Pilot Test y la sonda en el equipo.",
    ],
  },
  trends: {
    page: 'monitor',
    en: [
      "Explore trends and pause the view",
      "Choose a signal group and time window. Select a name in the legend to hide or show that line.",
      "Expand the chart. Use the arrow keys to inspect individual readings.",
      "Pause view freezes only the display. Slide back through the available history, then choose Resume.",
    ],
    es: [
      "Explorar tendencias y pausar la vista",
      "Elige un grupo de señales y un intervalo. Selecciona una señal en la leyenda para ocultarla o mostrarla.",
      "Amplía la gráfica. Usa las flechas del teclado para revisar las lecturas una por una.",
      "Pausar vista solo congela la pantalla. Desplázate por el historial y selecciona Reanudar.",
    ],
  },
  samples: {
    page: 'monitor',
    en: [
      "Inspect samples and export a snapshot",
      "Under Recent samples, choose View all. The newest reading appears first.",
      "Use the page arrows to check device times, step timers, and markers.",
      "Export the whole snapshot from this window. Close and reopen it to include newer readings.",
    ],
    es: [
      "Consultar muestras y exportar una captura",
      "En Últimas muestras, elige Ver todo. La lectura más reciente aparece primero.",
      "Usa las flechas de página para revisar la hora del equipo, los tiempos de cada paso y las marcas.",
      "Exporta la captura completa desde esta ventana. Ciérrala y ábrela de nuevo para incluir lecturas más recientes.",
    ],
  },
  record: {
    page: 'monitor',
    en: [
      "Start and save a recording",
      "Choose Start recording and enter a coded session name. Under Study details, add a study, subject code, or tags.",
      "Confirm Start recording. Check that the sample count increases.",
      "Select Stop and save, then View sessions. Keep this tab open until you save a demo.",
    ],
    es: [
      "Iniciar y guardar una grabación",
      "Selecciona Grabar y dale un nombre en código a la sesión. En Datos del estudio puedes agregar el estudio, el código del participante y las etiquetas.",
      "Confirma con Grabar. Verifica que aumente el número de muestras.",
      "Elige Parar y guardar y luego Ver sesiones. En modo demo, deja abierta la pestaña hasta guardar.",
    ],
  },
  marker: {
    page: 'monitor',
    en: [
      "Mark an event during recording",
      "While recording, select Add marker when you need to log an event.",
      "Type a short, coded label. Choose Add marker again to save it.",
      "Check the marker count and the event timeline. For quick timed observations, use the shortcuts in Instructor.",
    ],
    es: [
      "Marcar un evento durante la grabación",
      "Mientras grabas, selecciona Añadir marca para registrar un evento.",
      "Escribe una etiqueta corta en código. Selecciona Añadir marca de nuevo para guardarla.",
      "Revisa el número de marcas y la cronología de eventos. Para marcar al instante, usa los atajos de la sección Instructor.",
    ],
  },
  snapshot: {
    page: 'monitor',
    en: [
      "Attach a profile at the start",
      "In the recording form, expand Profile at start. Choose the draft or saved version you want to document.",
      "If available, include the idle readback and check the comparison result.",
      "Starting the recording saves a copy. Verify the actual program separately on the instrument.",
    ],
    es: [
      "Adjuntar un perfil al inicio",
      "En el formulario de grabación, abre Perfil al inicio. Elige el borrador o la versión que quieres documentar.",
      "Si está disponible, incluye la lectura en reposo y revisa el resultado de la comparación.",
      "Al iniciar la grabación se guarda una copia. Verifica por separado el programa que aparece en el equipo.",
    ],
  },
  conditions: {
    page: 'monitor',
    en: [
      "Document training conditions",
      "Expand Training conditions. Record the procedure revision, task, workload, and baseline observation.",
      "Enter the verifier code. Confirm only the checks actually completed, including Pilot Test if applicable.",
      "For site data, use elevation and measured station pressure with its source and local measurement time.",
    ],
    es: [
      "Registrar las condiciones del entrenamiento",
      "Abre Condiciones del entrenamiento. Registra la revisión del procedimiento, la tarea, la carga de trabajo y la observación inicial.",
      "Ingresa el código del verificador. Confirma solo las revisiones realizadas, incluido el modo Pilot Test cuando corresponda.",
      "Registra la elevación y la presión medida en la estación, junto con la fuente y la hora local de la medición.",
    ],
  },
  streams: {
    page: 'monitor',
    en: [
      "Record lab streams",
      "With permission on a trusted network, expand Lab streams in the device recording form.",
      "Confirm permission, find the streams, and select up to four sources. Start recording within two minutes.",
      "Check the receiving counts and warnings. A missing lab stream can leave gaps while the serial recording continues.",
    ],
    es: [
      "Grabar señales de laboratorio",
      "Con autorización y en una red de confianza, abre Señales de laboratorio en el formulario de grabación del equipo.",
      "Confirma el permiso, busca las señales y selecciona hasta cuatro fuentes. Empieza a grabar antes de dos minutos.",
      "Revisa los contadores y las alertas. Si se pierde una señal, la grabación del puerto serial puede continuar con datos incompletos.",
    ],
  },
  mapping: {
    page: 'monitor',
    en: [
      "Map a lab sensor",
      "For a numeric stream, open Sensor mapping. Choose a measurement and its units, then enter the channel number.",
      "Check the label and units against the source. If unsure, keep the raw stream.",
      "A format check cannot verify sensor accuracy. Review missing or delayed readings before comparing signals.",
    ],
    es: [
      "Asignar un sensor de laboratorio",
      "Para una señal numérica, abre Asignación del sensor. Escoge la medición y sus unidades e ingresa el número del canal.",
      "Compara la etiqueta y las unidades con la fuente. Si tienes dudas, conserva los datos originales.",
      "La verificación de formato no confirma la precisión del sensor. Revisa los datos faltantes o atrasados antes de comparar las señales.",
    ],
  },
  check: {
    page: 'diagnostics',
    en: [
      "Run a bench check",
      "With recording stopped, open Diagnostics and select Run check.",
      "Compare the instrument identity, firmware, status, and oxygen supply flag with the device itself.",
      "Look at the response times. Export the check if you need a record, and protect the serial number.",
    ],
    es: [
      "Hacer una prueba de banco",
      "Con la grabación detenida, abre Diagnóstico y selecciona Ejecutar prueba.",
      "Compara la identificación, la versión del firmware, el estado y el indicador de suministro de oxígeno con los del equipo.",
      "Revisa los tiempos de respuesta. Exporta la prueba si necesitas conservarla y protege el número de serie.",
    ],
  },
  validation: {
    page: 'diagnostics',
    en: [
      "Verify channels and storage",
      "After comparing the check with the instrument, confirm what you observed. Choose Review channels.",
      "Check the counts, polling errors, and slowest response. Channel availability depends on the mode and probe.",
      "Select Verify storage, then export the validation. This check cannot certify the equipment for use.",
    ],
    es: [
      "Verificar canales y almacenamiento",
      "Después de comparar la prueba con el equipo, confirma lo que observaste. Selecciona Revisar canales.",
      "Revisa los conteos, los errores de consulta y la respuesta más lenta. Los canales disponibles dependen del modo y de la sonda.",
      "Selecciona Verificar almacenamiento y exporta la verificación. Esta prueba no certifica que el equipo esté listo para el uso.",
    ],
  },
  query: {
    page: 'diagnostics',
    en: [
      "Send a read-only query",
      "Under Status command, select the reading you want to check. Some requests require the instrument to be idle.",
      "Choose Send query. Compare the time and reply in Query history with the instrument.",
      "Clear removes the displayed list. Demo replies are simulated.",
    ],
    es: [
      "Consultar el estado del equipo",
      "En Comando de estado, elige la lectura que quieres revisar. Algunas consultas requieren que el equipo esté en reposo.",
      "Selecciona Consultar. Compara la hora y la respuesta del historial de consultas con el equipo.",
      "Borrar limpia la lista en pantalla. Las respuestas en modo demo son simuladas.",
    ],
  },
  buffer: {
    page: 'diagnostics',
    en: [
      "Inspect the serial trace",
      "With a device connected, open Serial trace and select Read buffer.",
      "Review the most recent exchanges, including failed replies. Use Export trace to save a copy.",
      "Protect the file. You can open it later in Sessions to review the replies offline.",
    ],
    es: [
      "Inspeccionar la traza serial",
      "Con el equipo conectado, busca Traza serial y selecciona Leer búfer.",
      "Revisa los últimos intercambios, incluidas las respuestas fallidas. Usa Exportar traza para guardar una copia.",
      "Protege el archivo. Puedes abrirlo después en Sesiones para revisar las respuestas sin conexión.",
    ],
  },
  reference: {
    page: 'calibration',
    en: [
      "Capture reference observations",
      "In Calibration, wait for a qualified operator to confirm which reference is established.",
      "Under the matching reference, choose Capture reading. Check oxygen, voltage, and time before replacing a reading.",
      "These are observations only. The app cannot calibrate the instrument.",
    ],
    es: [
      "Capturar lecturas de referencia",
      "En Calibración, espera a que una persona calificada confirme cuál es la referencia establecida.",
      "En la referencia correspondiente, selecciona Capturar lectura. Revisa el oxígeno, el voltaje y la hora antes de reemplazar una lectura.",
      "Estos datos son solo observaciones. La aplicación no calibra el equipo.",
    ],
  },
  slope: {
    page: 'calibration',
    en: [
      "Compare and file references",
      "With both references recorded, review the plot and slope. If the line is missing, check both observations.",
      "Export the readings, or use Log maintenance to attach device readings to an entry.",
      "Clear removes the references from this tab. Save what you need first.",
    ],
    es: [
      "Comparar y guardar referencias",
      "Con ambas referencias registradas, revisa la gráfica y la pendiente. Si falta la línea, comprueba las dos lecturas.",
      "Exporta las lecturas o elige Registrar mantenimiento para adjuntar los datos del equipo a un registro.",
      "Borrar quita las referencias de esta pestaña. Guarda primero lo que necesites.",
    ],
  },
  service: {
    page: 'maintenance',
    en: [
      "Log a maintenance entry",
      "Open Maintenance in the local recorder. Select Log maintenance and enter the equipment identifier.",
      "Choose the activity and service date. Add the next review date if you know it.",
      "Review any attached readings, add service notes, and choose Save entry.",
    ],
    es: [
      "Registrar un mantenimiento",
      "Abre Mantenimiento en el grabador local. Selecciona Registrar mantenimiento e ingresa el identificador del equipo.",
      "Elige la actividad y la fecha del servicio. Agrega la fecha de la próxima revisión si la conoces.",
      "Revisa las lecturas adjuntas, añade las notas del servicio y selecciona Guardar registro.",
    ],
  },
  schedule: {
    page: 'maintenance',
    en: [
      "Review the service schedule",
      "Check the service schedule for items due for review. Search by equipment identifier to narrow the list.",
      "Export the filtered history before removing any entry you need to keep.",
      "If a record is incorrect, select Delete entry and check the details before confirming.",
    ],
    es: [
      "Revisar el calendario de mantenimiento",
      "Consulta el calendario de mantenimiento y revisa los pendientes. Busca el identificador del equipo para filtrar la lista.",
      "Exporta el historial filtrado antes de eliminar datos que necesites conservar.",
      "Si un registro es incorrecto, selecciona Eliminar registro y verifica los detalles antes de confirmar.",
    ],
  },
  backup: {
    page: 'settings',
    en: [
      "Verify and back up storage",
      "With recording stopped, open Data and settings. Choose Verify storage and check the result.",
      "Choose Back up now. Refresh and look for the new snapshot time.",
      "Keep a protected copy of the entire data folder, including the key. Preserve the original Windows account.",
    ],
    es: [
      "Verificar y respaldar los datos",
      "Con la grabación detenida, abre Datos y ajustes. Elige Verificar almacenamiento y revisa el resultado.",
      "Selecciona Crear copia ahora. Actualiza la lista y verifica la hora de la nueva copia.",
      "Conserva una copia protegida de toda la carpeta de datos, incluida la clave. Mantén la cuenta original de Windows.",
    ],
  },
  restore: {
    page: 'settings',
    en: [
      "Recover missing records",
      "Stop and save the recording, then disconnect the instrument. Protect a copy of the current data folder.",
      "In Data and settings, check the snapshot date and choose Recover.",
      "Confirm only if you want missing records restored, including deleted ones. Existing entries stay unchanged.",
    ],
    es: [
      "Recuperar registros faltantes",
      "Detén y guarda la grabación. Desconecta el equipo y protege una copia de la carpeta actual de datos.",
      "En Datos y ajustes, verifica la fecha de la copia y selecciona Recuperar.",
      "Confirma solo si deseas recuperar los registros faltantes, incluidos los eliminados. Los registros existentes se conservan sin cambios.",
    ],
  },
  updates: {
    page: 'settings',
    en: [
      "Check for updates",
      "In Data and settings, choose Check for updates to contact GitHub. No recordings are sent.",
      "Open the releases page and review the version and notes. Installation is manual.",
      "Turn on the startup checkbox only if you want the dashboard to check each time it opens.",
    ],
    es: [
      "Buscar actualizaciones",
      "En Datos y ajustes, selecciona Buscar actualizaciones para consultar GitHub. No se envían grabaciones.",
      "Abre la página de versiones y revisa el número y las notas. La instalación es manual.",
      "Activa la casilla de inicio solo si quieres buscar actualizaciones cada vez que abras el panel.",
    ],
  },
  quality: {
    page: 'analytics',
    en: [
      "Check acquisition quality",
      "Open Analytics to inspect the live buffer, or open a saved session for its own quality report.",
      "Check the sample count, longest interval, and number of complete oximeter pairs.",
      "Review timing breaks for missing samples or clock changes. Export the full list to investigate each gap.",
    ],
    es: [
      "Revisar la calidad de los datos",
      "Abre Análisis para revisar los datos recientes, o abre una sesión guardada para ver su informe de calidad.",
      "Revisa el número de muestras, el intervalo más largo y los pares completos del oxímetro.",
      "Busca muestras faltantes o cambios del reloj en las discontinuidades. Exporta la lista completa para revisar cada interrupción.",
    ],
  },
  distribution: {
    page: 'analytics',
    en: [
      "Read statistics and distributions",
      "In Summary statistics, check how many readings are valid before comparing averages or ranges.",
      "Select a signal name to open its distribution. Each bar counts readings in one range.",
      "Compare the median and quartiles. Missing readings are excluded from these calculations.",
    ],
    es: [
      "Leer estadísticas y distribuciones",
      "En Resumen estadístico, revisa cuántas lecturas son válidas antes de comparar promedios o rangos.",
      "Elige el nombre de una señal para ver su distribución. Cada barra cuenta las lecturas de un intervalo.",
      "Compara la mediana y los cuartiles. Los cálculos excluyen las lecturas faltantes.",
    ],
  },
  physiology: {
    page: 'calculators',
    en: [
      "Explore the physiology model",
      "In Gas calculators, select Physiology. Enter altitude in feet and the assumed arterial carbon dioxide pressure.",
      "Check the units beside each estimate. If values disappear, review the highlighted inputs.",
      "Use Reset to restore the defaults. These estimates cannot predict an individual's readings.",
    ],
    es: [
      "Explorar el modelo fisiológico",
      "En Cálculo de gases, elige Fisiología. Ingresa la altitud en pies y la presión arterial de dióxido de carbono que supone el modelo.",
      "Revisa las unidades de cada estimación. Si faltan valores, verifica los campos resaltados.",
      "Usa Restablecer para volver a los valores iniciales. El modelo no predice las lecturas de una persona.",
    ],
  },
  consumption: {
    page: 'calculators',
    en: [
      "Estimate gas consumption",
      "Select Consumption. Enter the altitude, duration, recovery time, and recovery oxygen flow for your planning example.",
      "Add the weekly student count, number of weeks, contingency, and unit prices.",
      "Compare weekly and total volumes. The estimate excludes startup use and losses.",
    ],
    es: [
      "Estimar el consumo de gases",
      "Selecciona Consumo. Para tu ejemplo de planeación, ingresa la altitud, la duración, el tiempo de recuperación y el flujo de oxígeno durante la recuperación.",
      "Agrega los alumnos por semana, las semanas, el porcentaje de imprevistos y los precios unitarios.",
      "Compara los volúmenes semanales y totales. La estimación excluye el consumo de arranque y las pérdidas.",
    ],
  },
  capacity: {
    page: 'calculators',
    en: [
      "Estimate cylinder capacity",
      "Open Cylinder capacity. Check the altitude, session duration, and recovery assumptions.",
      "Enter the available volume of each gas in cubic meters. Check the units before continuing.",
      "Compare whole sessions per gas. The lowest limit among the gases used sets the estimated capacity.",
    ],
    es: [
      "Estimar la capacidad de los cilindros",
      "Abre Capacidad de cilindros. Revisa la altitud, la duración de la sesión y los datos de recuperación.",
      "Ingresa el volumen disponible de cada gas en metros cúbicos. Verifica las unidades antes de continuar.",
      "Compara las sesiones completas por gas. El límite más bajo entre los gases usados determina la capacidad estimada.",
    ],
  },
  cost: {
    page: 'calculators',
    en: [
      "Estimate the cost of a session",
      "Choose Session cost. Check the time, altitude, and recovery inputs for one session.",
      "Enter the prices of air, nitrogen, and oxygen in Colombian pesos per cubic meter.",
      "Review each gas volume and the estimated session cost. Verify your assumptions independently.",
    ],
    es: [
      "Estimar el costo de una sesión",
      "Elige Costo por sesión. Revisa el tiempo, la altitud y los datos de recuperación para una sesión.",
      "Ingresa los precios del aire, el nitrógeno y el oxígeno en pesos colombianos por metro cúbico.",
      "Revisa el volumen de cada gas y el costo estimado por sesión. Verifica por separado los datos que usaste.",
    ],
  },
  design: {
    page: 'programs',
    en: [
      "Create a profile",
      "In Programs, choose a slot. For a temporary walkthrough, select Explore example in an empty slot.",
      "For your own draft, enter a short program name of up to ten characters and a longer local title.",
      "Confirm the type on the device before choosing it. Save the name to begin editing.",
    ],
    es: [
      "Crear un perfil",
      "En Programas, escoge un número. Para practicar, selecciona Explorar ejemplo en un programa vacío.",
      "Para crear tu borrador, ingresa un nombre de hasta diez caracteres y un título local más largo.",
      "Verifica el tipo de programa en el equipo antes de elegirlo. Selecciona Guardar nombre para empezar a editar.",
    ],
  },
  steps: {
    page: 'programs',
    en: [
      "Add a hold or change",
      "Select a segment on the chart or a row in the table. Add step inserts after that selection.",
      "For a hold, enter the target and duration. For a change, enter the target and a positive rate, or choose By duration.",
      "Review the preview, then add the step or apply your changes.",
    ],
    es: [
      "Añadir una pausa o un cambio",
      "Elige un tramo en la gráfica o una fila de la tabla. Añadir paso inserta uno después de tu selección.",
      "En Mantener, ingresa el objetivo y la duración. En Cambiar, ingresa el objetivo y una tasa positiva o elige Por duración.",
      "Revisa la vista previa y añade el paso o aplica los cambios.",
    ],
  },
  jump: {
    page: 'programs',
    en: [
      "Review a direct jump",
      "An amber line marks a direct change in target. Select that step and review the warning.",
      "To preview a ramp in your draft, choose Insert change. Enter the rate from the approved plan.",
      "Compare the new total time before confirming. A planned target cannot tell you how quickly the gas will change.",
    ],
    es: [
      "Revisar un salto directo",
      "La línea de color ámbar indica un cambio directo de objetivo. Selecciona ese paso y revisa el aviso.",
      "Para ver una rampa en tu borrador, elige Insertar cambio. Ingresa la tasa del plan aprobado.",
      "Compara el nuevo tiempo total antes de confirmar. El objetivo previsto no indica qué tan rápido cambiará el gas.",
    ],
  },
  edit: {
    page: 'programs',
    en: [
      "Reorder steps and add cues",
      "Select a step. Use the arrows to move it, or choose Duplicate or Remove step.",
      "Set an instructor cue at the start, then apply your changes. The cue moves with its step and stays local.",
      "Use Undo or Redo to check an edit. The last row always ends the program.",
    ],
    es: [
      "Ordenar pasos y añadir indicaciones",
      "Selecciona un paso. Usa las flechas para moverlo o elige Duplicar o Eliminar paso.",
      "Agrega una indicación del instructor al inicio y aplica los cambios. La indicación se mueve con el paso y queda en el computador.",
      "Usa Deshacer o Rehacer para revisar una edición. La última fila siempre marca el final del programa.",
    ],
  },
  units: {
    page: 'programs',
    en: [
      "Set display units",
      "Under Display units, choose seconds or minutes for holds. Choose feet per second or feet per minute for changes.",
      "Check that the total time stays the same. Review any fractional value before using the worksheet.",
      "Changing the display leaves the device untouched. Verify the global panel settings separately.",
    ],
    es: [
      "Ajustar las unidades de visualización",
      "En Unidades de visualización, elige segundos o minutos para las pausas. Para los cambios, usa pies por segundo o por minuto.",
      "Verifica que el tiempo total se conserve. Revisa los valores fraccionarios antes de usar la hoja de cotejo.",
      "Cambiar la visualización no modifica el equipo. Verifica por separado los ajustes generales del panel.",
    ],
  },
  compare: {
    page: 'programs',
    en: [
      "Read and compare a device program",
      "Stop recording and confirm the instrument is idle. Select the program number in Profile Studio and open Compare.",
      "Choose Read program. Check the identity, time, and number of steps returned.",
      "Review differences row by row. An incomplete read leaves the missing steps unknown.",
    ],
    es: [
      "Leer y comparar un programa del equipo",
      "Detén la grabación y confirma que el equipo esté en reposo. Elige el número del programa en el Estudio de perfiles y abre Comparar.",
      "Selecciona Leer programa. Verifica la identificación, la hora y la cantidad de pasos recibidos.",
      "Revisa las diferencias fila por fila. Si la lectura está incompleta, los pasos faltantes quedan sin verificar.",
    ],
  },
  confirm: {
    page: 'programs',
    en: [
      "Confirm readback units",
      "On a supervised bench, compare a known program with the panel and the serial reply for this firmware.",
      "Under Document units, enter the hold and rate units for each source separately. Verify the program type.",
      "Enter the reference and save confirmation only after checking it. If unsure, leave it unverified.",
    ],
    es: [
      "Confirmar las unidades de la lectura",
      "En una prueba de banco supervisada, compara un programa conocido con el panel y la respuesta serial de esta versión del equipo.",
      "En Documentar unidades, ingresa por separado las unidades de tiempo y de tasa de cada fuente. Verifica el tipo de programa.",
      "Ingresa la referencia y guarda la confirmación solo después de comprobarla. Si tienes dudas, déjala sin verificar.",
    ],
  },
  archive: {
    page: 'programs',
    en: [
      "Keep the original device reply",
      "Choose Archive readback to keep the original device replies with a verified copy in this browser.",
      "Use Copy to draft for an editable copy. Check the destination before replacing a draft.",
      "Export readback includes the instrument identity. Protect the file and make a new read for a fresh comparison.",
    ],
    es: [
      "Conservar la respuesta original",
      "Selecciona Archivar lectura para guardar las respuestas originales del equipo junto con una copia verificada en el navegador.",
      "Usa Copiar al borrador para editar una copia. Revisa el destino antes de reemplazar un borrador.",
      "Exportar lectura incluye la identificación del equipo. Protege el archivo y realiza una nueva lectura para actualizar la comparación.",
    ],
  },
  versions: {
    page: 'programs',
    en: [
      "Save and restore versions",
      "Choose Save version before revising a draft. In Library, search by name, title, or program number.",
      "Open a draft, duplicate it, or restore a saved version to a slot. Check the destination before confirming.",
      "Deleting a version also removes its archived readback. Saved sessions keep their own copies.",
    ],
    es: [
      "Guardar y restaurar versiones",
      "Elige Guardar versión antes de cambiar un borrador. En Biblioteca, busca por nombre, título o número de programa.",
      "Abre o duplica el borrador, o restaura una copia de una versión guardada. Comprueba el destino antes de confirmar.",
      "Eliminar una versión también borra su lectura archivada. Las sesiones guardadas conservan sus propias copias.",
    ],
  },
  exchange: {
    page: 'programs',
    en: [
      "Transfer a draft between browsers",
      "Choose Export draft to save a profile file. Do this before you clear browser data.",
      "In the other browser, open Library and choose Import draft. Select the exported file.",
      "Review the title, steps, and destination before copying. Imported drafts cannot confirm what the instrument runs.",
    ],
    es: [
      "Pasar un borrador a otro navegador",
      "Selecciona Exportar borrador para guardar el archivo del perfil. Hazlo antes de borrar los datos del navegador.",
      "En el otro navegador, abre Biblioteca y elige Importar borrador. Selecciona el archivo que guardaste.",
      "Revisa el título, los pasos y el destino antes de copiarlo. El borrador importado no confirma el programa del equipo.",
    ],
  },
  worksheet: {
    page: 'programs',
    en: [
      "Print the panel worksheet",
      "Select Worksheet and check the slot, alias, program type, and units against the approved revision.",
      "Review the warnings. Choose Print worksheet and compare each row with the panel, including the final row.",
      "The worksheet supports manual review. It cannot upload or start a program.",
    ],
    es: [
      "Imprimir la hoja de cotejo",
      "Abre Hoja de cotejo. Compara el número, el alias, el tipo de programa y las unidades con la revisión aprobada.",
      "Revisa los avisos. Elige Imprimir hoja y compara cada fila con el panel, incluida la última.",
      "La hoja sirve para una revisión manual. No transfiere ni inicia programas.",
    ],
  },
  instructor: {
    page: 'instructor',
    en: [
      "Follow the instructor view",
      "Check the source and the six signal traces. Verify probe placement and Pilot Test mode on the instrument.",
      "Compare the planned cue with the displayed target. Step numbers are estimates that can disappear after a gap or manual change.",
      "Record what actually happens. A planned cue never adds a marker by itself.",
    ],
    es: [
      "Usar la vista del instructor",
      "Revisa la fuente y las seis gráficas. Verifica la posición de la sonda y el modo Pilot Test en el equipo.",
      "Compara la indicación prevista con el objetivo en pantalla. Los pasos son estimaciones que pueden desaparecer tras una interrupción o un cambio manual.",
      "Registra lo que ocurre. Una indicación prevista no añade una marca por sí sola.",
    ],
  },
  shortcuts: {
    page: 'instructor',
    en: [
      "Use quick markers",
      "During recording, stay on Instructor and turn on Keyboard shortcuts. Click outside text fields.",
      "Press one for a task cue, two for a response, three for an observation, and four for an equipment check.",
      "Use the extra buttons to mark a baseline, probe problem, or manual override. Check the timeline.",
    ],
    es: [
      "Usar las marcas rápidas",
      "Durante la grabación, quédate en Instructor y activa Atajos de teclado. Haz clic fuera de los campos de texto.",
      "Pulsa uno para la señal de tarea, dos para la respuesta, tres para una observación y cuatro para revisar el equipo.",
      "Usa los demás botones para registrar la referencia inicial, un problema de sonda o una intervención manual. Revisa la cronología.",
    ],
  },
  reports: {
    page: 'instructor',
    en: [
      "Distinguish reports and actions",
      "Use five for a spontaneous report. If you ask a question, mark the prompt with six and the prompted report with seven.",
      "Press eight when an action starts and nine only when completion is verified.",
      "Press zero to mark the recovery review. Confirm the order in the timeline.",
    ],
    es: [
      "Distinguir avisos y acciones",
      "Usa cinco para un aviso espontáneo. Si haces una pregunta, márcala con seis y registra la respuesta a esa pregunta con siete.",
      "Pulsa ocho cuando comience una acción y nueve solo cuando verifiques que terminó.",
      "Pulsa cero para marcar la revisión de la recuperación. Confirma el orden en la cronología.",
    ],
  },
  display: {
    page: 'instructor',
    en: [
      "Share selected readings",
      "Choose Open display. Move the hidden window to the second monitor before sharing.",
      "Include pulse and oxygen saturation only with permission. Choose Share readings, then check the second screen.",
      "Use Hide display to blank the readings, or Close to end sharing.",
    ],
    es: [
      "Compartir lecturas seleccionadas",
      "Elige Abrir pantalla. Mueve la ventana con los datos ocultos al segundo monitor antes de compartir.",
      "Incluye el pulso y la saturación de oxígeno solo con autorización. Selecciona Compartir lecturas y revisa la segunda pantalla.",
      "Usa Ocultar pantalla para dejar de mostrar las lecturas o Cerrar para terminar.",
    ],
  },
  task: {
    page: 'instructor',
    en: [
      "Run the direction task",
      "Practice in a demo recording. Close the shared display and open the baseline or follow-up task.",
      "Move the task window into position. Select Begin task and match each arrow with a key or tap.",
      "Check that all twelve trials finish. Canceling or hiding the task discards an incomplete run.",
    ],
    es: [
      "Usar la tarea de dirección",
      "Practica con una grabación de demostración. Cierra la pantalla compartida y abre la tarea inicial o la de seguimiento.",
      "Ubica la ventana de la tarea. Elige Comenzar tarea y responde a cada flecha con la tecla correspondiente o tocando ese lado.",
      "Verifica que terminen los doce intentos. Si cancelas u ocultas la tarea, se descarta la serie incompleta.",
    ],
  },
  'task-results': {
    page: 'instructor',
    en: [
      "Review task results",
      "Check the input method, correct answers, and missed trials. The median time includes correct responses only.",
      "Compare baseline and follow-up under similar conditions. Changes in display, input method, or practice can affect timing.",
      "These results cannot determine recovery or fitness.",
    ],
    es: [
      "Revisar los resultados de la tarea",
      "Revisa el tipo de control, los aciertos y las omisiones. La mediana del tiempo incluye solo los aciertos.",
      "Compara la referencia inicial y el seguimiento en condiciones similares. La pantalla, el tipo de control y la práctica pueden afectar los tiempos.",
      "Estos resultados no determinan la recuperación ni la aptitud.",
    ],
  },
  sessions: {
    page: 'sessions',
    en: [
      "Find a recording",
      "Open Sessions and search by name, study, subject code, tag, or port.",
      "Filter by source or status. Refresh the list and select a session name to open it.",
      "Interrupted sessions show only saved samples. Export what you need before confirming any deletion.",
    ],
    es: [
      "Buscar una grabación",
      "Abre Sesiones y busca por nombre, estudio, código del participante, etiqueta o puerto.",
      "Filtra por fuente o estado. Actualiza la lista y selecciona el nombre de la sesión para abrirla.",
      "Las sesiones interrumpidas solo muestran las muestras guardadas. Exporta lo que necesites antes de confirmar una eliminación.",
    ],
  },
  replay: {
    page: 'sessions',
    en: [
      "Control session replay",
      "Open a saved session, or choose Explore replay to practice with a temporary example.",
      "Press Play or the space bar. Change the playback speed or drag a trace to move through time.",
      "Use the arrow keys to step through samples. Select an event to jump to its time.",
    ],
    es: [
      "Controlar la reproducción",
      "Abre una sesión guardada o selecciona Explorar reproducción para practicar con un ejemplo temporal.",
      "Pulsa Reproducir o la barra espaciadora. Cambia la velocidad o arrastra una gráfica para desplazarte en el tiempo.",
      "Usa las flechas del teclado para avanzar por las muestras. Selecciona un evento para ir a ese momento.",
    ],
  },
  annotation: {
    page: 'sessions',
    en: [
      "Add a review marker",
      "Pause replay and move the cursor to the moment you want to describe.",
      "Choose Add review marker. Enter a coded note and check the time before saving.",
      "The note attaches to the last sample at or before the cursor. It stays separate from live events.",
    ],
    es: [
      "Añadir una marca de revisión",
      "Pausa la reproducción y mueve el cursor hasta el momento que quieres describir.",
      "Selecciona Añadir marca de revisión. Escribe una nota en código y verifica la hora antes de guardarla.",
      "La nota se asocia a la última muestra disponible hasta ese momento. Queda separada de los eventos registrados en vivo.",
    ],
  },
  'compare-runs': {
    page: 'sessions',
    en: [
      "Compare two recordings",
      "In replay, choose Compare runs and select a second recording from the same source type.",
      "Align both starts, or select a matching event in each recording. Choose Jump to alignment.",
      "Dashed lines show the second recording. Check the offset and any gaps before comparing trends.",
    ],
    es: [
      "Comparar dos grabaciones",
      "Durante la reproducción, elige Comparar sesiones y selecciona una segunda grabación del mismo tipo de fuente.",
      "Alinea los inicios o elige un evento común en cada grabación. Selecciona Ir a la alineación.",
      "Las líneas punteadas muestran la segunda grabación. Revisa el desfase y los datos faltantes antes de comparar tendencias.",
    ],
  },
  sync: {
    page: 'sessions',
    en: [
      "Sync a flight log or local video",
      "Choose Sync sources. Open a simulator log using the example format, or confirm permission and choose a local video.",
      "Match a shared event. A positive offset moves the added source later.",
      "Check alignment at both ends. Files and offsets stay in this tab only until you leave the session.",
    ],
    es: [
      "Sincronizar un registro de vuelo o un video",
      "Elige Sincronizar fuentes. Abre un registro del simulador con el formato del ejemplo o confirma el permiso y escoge un video local.",
      "Busca un evento común. Un desfase positivo retrasa la fuente añadida.",
      "Verifica la alineación al inicio y al final. Los archivos y los desfases se conservan en la pestaña hasta que salgas de la sesión.",
    ],
  },
  overlay: {
    page: 'sessions',
    en: [
      "Review a recorded lab channel",
      "In a session with lab data, open Sync sources. Select the stream and channel.",
      "Choose Overlay channel. Compare its timing with a shared event and check for dropped samples.",
      "Review units and clock corrections. The overlay includes original values, even those that failed format checks.",
    ],
    es: [
      "Revisar un canal de laboratorio",
      "En una sesión con datos de laboratorio, abre Sincronizar fuentes. Elige la señal y el canal.",
      "Selecciona Superponer canal. Compara su tiempo con un evento común y revisa si se perdieron muestras.",
      "Verifica las unidades y las correcciones del reloj. La gráfica incluye los valores originales, incluso si no pasaron la verificación de formato.",
    ],
  },
  guided: {
    page: 'sessions',
    en: [
      "Guide a debrief",
      "Choose Guided debrief from a session row. Ask the learner what they noticed and did before showing the timeline.",
      "Record symptoms in order, one per line. Discuss the decision and possible alternatives.",
      "Reveal the timeline, add instructor observations, and agree on one action to practice next.",
    ],
    es: [
      "Hacer un análisis guiado",
      "Elige Análisis guiado en la fila de la sesión. Antes de mostrar la cronología, pregunta al participante qué notó y qué hizo.",
      "Anota los síntomas en orden, uno por línea. Conversen sobre la decisión y las alternativas.",
      "Muestra la cronología, añade las observaciones del instructor y acuerden una acción para la próxima práctica.",
    ],
  },
  recovery: {
    page: 'sessions',
    en: [
      "Document a recovery review",
      "In Guided debrief, record symptoms and any authorized repeat-task observations under Recovery review.",
      "Document qualified follow-up under your local procedure. Enter the reviewer code and save the debrief.",
      "A return to baseline pulse and oxygen saturation cannot establish cognitive recovery.",
    ],
    es: [
      "Documentar la revisión de la recuperación",
      "En Análisis guiado, registra los síntomas y las observaciones de la tarea repetida, si fue autorizada, en Revisión de la recuperación.",
      "Documenta el seguimiento profesional según el procedimiento local. Ingresa el código del revisor y guarda el análisis.",
      "Que el pulso y la saturación vuelvan a sus valores iniciales no confirma la recuperación cognitiva.",
    ],
  },
  review: {
    page: 'sessions',
    en: [
      "Edit the review and attach a plan",
      "Choose Edit review to update the study codes, tags, and notes. Append a factual summary if useful.",
      "Keep the existing plan or attach a copy of a local draft. Check the start offset in seconds.",
      "Choose Save review. The original profile captured at recording start stays unchanged.",
    ],
    es: [
      "Editar la revisión y adjuntar un plan",
      "Selecciona Editar revisión para actualizar los códigos, las etiquetas y las notas. Añade un resumen de datos si lo necesitas.",
      "Conserva el plan o adjunta una copia de un borrador local. Revisa el desfase inicial en segundos.",
      "Elige Guardar revisión. El perfil original guardado al iniciar la grabación se conserva sin cambios.",
    ],
  },
  phases: {
    page: 'sessions',
    en: [
      "Inspect phases and estimates",
      "In the phase summary, compare the recorded program, target, and available readings for each interval.",
      "A target change, timer reset, or timing break can start a new phase. Step numbers are estimates.",
      "Check the planned cues and gaps. Choose Export phases for the complete table.",
    ],
    es: [
      "Revisar fases y estimaciones",
      "En el resumen por fases, compara el programa registrado, el objetivo y las lecturas disponibles en cada intervalo.",
      "Un cambio de objetivo, un reinicio del temporizador o una interrupción pueden iniciar otra fase. Los números de paso son estimaciones.",
      "Revisa las indicaciones previstas y las interrupciones. Selecciona Exportar fases para obtener la tabla completa.",
    ],
  },
  timing: {
    page: 'sessions',
    en: [
      "Check event timing",
      "In Event timing, compare when a key was pressed, when the recorder received it, and the linked sample time.",
      "Review the first report and the preceding cue. Missing or uncertain intervals stay blank.",
      "Use Export event times for the full list. A cue cannot establish when hypoxia began.",
    ],
    es: [
      "Revisar tiempos de eventos",
      "En Tiempos de eventos, compara la hora de la pulsación, la recepción en el grabador y la muestra asociada.",
      "Revisa el primer aviso y la indicación anterior. Los intervalos faltantes o inciertos quedan en blanco.",
      "Usa Exportar tiempos de eventos para ver la lista completa. Una indicación no establece cuándo comenzó la hipoxia.",
    ],
  },
  history: {
    page: 'sessions',
    en: [
      "Compare training history",
      "Select at least two sessions with the same study, participant code, and source. Choose Training history.",
      "Open each date to check the profile, workload, site conditions, and review flags before comparing times.",
      "Export the summary if needed. Symptoms can vary between sessions.",
    ],
    es: [
      "Comparar el historial de entrenamiento",
      "Selecciona al menos dos sesiones con el mismo estudio, código de participante y fuente. Elige Historial de entrenamiento.",
      "Abre cada fecha para revisar el perfil, la carga de trabajo, las condiciones del lugar y los avisos antes de comparar tiempos.",
      "Exporta el resumen si lo necesitas. Los síntomas pueden variar entre sesiones.",
    ],
  },
  export: {
    page: 'sessions',
    en: [
      "Export samples or print a report",
      "Open the session and check its source and date. Choose Export CSV for the recorded samples.",
      "For a readable summary, select Print report. Choose your printer or save the report as a PDF.",
      "Review the notes and identifiers before sharing. Store downloads securely.",
    ],
    es: [
      "Exportar muestras o imprimir un informe",
      "Abre la sesión y revisa la fuente y la fecha. Selecciona Exportar CSV para obtener las muestras registradas.",
      "Para un resumen, selecciona Imprimir informe. Elige la impresora o guarda el informe como PDF.",
      "Revisa las notas y los identificadores antes de compartirlos. Protege los archivos descargados.",
    ],
  },
  research: {
    page: 'sessions',
    en: [
      "Export research data",
      "In Sessions, check the recordings you need and choose Research export.",
      "Review the included fields. The default omits names and raw replies, but study codes can still identify people.",
      "Use the full option only with permission. Download the file and keep it secure.",
    ],
    es: [
      "Exportar datos para investigación",
      "En Sesiones, marca las grabaciones que necesitas y elige Exportación para investigación.",
      "Revisa los campos incluidos. La opción inicial omite nombres y respuestas originales, pero los códigos aún pueden identificar personas.",
      "Usa la opción completa solo con autorización. Descarga el archivo y guárdalo en un lugar protegido.",
    ],
  },
  'device-export': {
    page: 'sessions',
    en: [
      "Download lab data or a trace",
      "Open a device recording and choose Device exports.",
      "Download XDF for telemetry, events, and lab streams. Check the clock corrections when aligning signals.",
      "Choose Download trace for serial commands and replies. These files can contain identifiers, so protect both downloads.",
    ],
    es: [
      "Descargar datos de laboratorio o una traza",
      "Abre una grabación del equipo y selecciona Exportar datos del equipo.",
      "Descarga el archivo XDF para obtener telemetría, eventos y señales de laboratorio. Revisa las correcciones del reloj al alinear las señales.",
      "Elige Descargar traza para guardar los comandos y las respuestas. Protege ambos archivos porque pueden contener identificadores.",
    ],
  },
  emulator: {
    page: 'sessions',
    en: [
      "Open a trace offline",
      "In Sessions, select Open trace and choose a serial trace exported by the recorder.",
      "Review the frame count and any parsing errors. Use replay to inspect the readings that could be decoded.",
      "The emulator works offline. Opening the file does not create a new device recording.",
    ],
    es: [
      "Abrir una traza sin conexión",
      "En Sesiones, selecciona Abrir traza y escoge una traza serial exportada por el grabador.",
      "Revisa el número de tramas y los errores de interpretación. Usa la reproducción para consultar las lecturas que se pudieron interpretar.",
      "El emulador funciona sin conexión. Abrir el archivo no crea otra grabación del equipo.",
    ],
  },
} as const satisfies Record<string, { page: GuideArea } & Record<GuideLanguage, Lesson>>

export type Topic = keyof typeof lessons
export const topics = Object.keys(lessons) as Topic[]
