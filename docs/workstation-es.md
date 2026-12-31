# Estación de investigación ROBD2

[English](workstation.md) · [Inicio rápido en Windows](../windows/Inicio-rapido.txt) · [Notas técnicas en inglés](web-recorder.md)

Esta versión preliminar es experimental. Utiliza una computadora de confianza y un banco de pruebas supervisado sin participantes conectados. Mantén a la vista el ROBD2 y sus alarmas independientes. El panel no puede iniciar un programa, ajustar el flujo de gases, abrir una válvula ni calibrar el equipo.

**Antes de actualizar**, cierra el grabador y guarda una copia protegida de toda la carpeta `.robd2`. Exporta los borradores que quieras conservar desde el mismo navegador. La versión 4.1 añade campos de tiempo para los eventos. Si vienes de la versión 3.1, el primer inicio también convierte la base de datos a SQLCipher. La versión 3.1 no puede abrir la nueva base de datos. Deja espacio para una copia temporal durante la conversión y hasta cinco copias de seguridad locales.

## Guía de audio

Elige **Guía de audio** en el grabador o el ícono de audífonos en el panel. También puedes pulsar **?** fuera de un campo de texto para abrir la ayuda de la pantalla o del cuadro de diálogo actual. El audio solo empieza cuando lo solicitas. Pulsa la **barra espaciadora** con el botón de reproducción seleccionado para escuchar la lección.

- Pulsa **Reproducir** o elige un paso numerado. Mientras escuchas el resumen, se resalta el paso correspondiente. El texto incluye detalles adicionales. Puedes pausar, adelantar, ajustar la velocidad o el volumen y minimizar la guía para seguir trabajando.
- Busca por acción, pantalla o sigla, por ejemplo **lectura**, **LSL** o **SpO₂**. Pulsa **Intro** para abrir el primer resultado o usa las flechas arriba y abajo para elegir otro. En un celular, pulsa **Ver lecciones**. **En esta pantalla** vuelve al tema inicial.
- Elige **Inglés (EE. UU.)** o **Español (Colombia)** dentro de la guía sin cambiar el idioma del panel. Cuando vuelvas a abrirla, usará el idioma de la aplicación. Las 66 lecciones tienen pasos escritos en ambos idiomas. Las lecciones de condiciones del entrenamiento, calendario de mantenimiento y revisión de la recuperación tienen texto en español y audio en inglés. La guía lo indica antes de reproducirlas.
- Las grabaciones vienen incluidas en esta versión. Puedes escucharlas sin conexión y sin instalar voces. La guía solo reproduce resúmenes grabados. Nunca lee nombres, mediciones ni notas.

Mantén el equipo a la vista y sus alarmas audibles. Detén el audio si te distrae. La guía se cierra ante nuevos avisos del equipo o si dejan de llegar datos recientes. Al iniciar una grabación, abrir la ventana de una tarea u ocultar la pestaña, el audio se pausa. Puedes cerrar la guía sin interrumpir la adquisición.

![Guía de audio en español de Colombia para crear un perfil](audio-guide-es.png)

## Prueba la reproducción en un minuto

1. Abre **ROBD2.exe** o [inicia el servicio local](../frontend/README.md). Mantén abierta la ventana pequeña del grabador. Elige **Español** en esa ventana o en el menú del globo en la parte superior del panel. En pantallas pequeñas verás **EN** o **ES**. El idioma se guarda y se sincroniza entre el grabador y las pestañas locales. La demostración independiente de Vite lo guarda en el navegador.
2. Abre **Sesiones → Explorar reproducción**. Este ejemplo temporal de diez minutos no abre el puerto serial. El cursor comienza en **04:44**. Selecciona **Comparar sesiones** para alinear la señal de tarea de A con la de B en **05:06**. La línea discontinua se desplaza 22 segundos hacia atrás. Usa las listas para elegir otras marcas o el inicio de las grabaciones.
3. Selecciona la pérdida de datos del oxímetro en **06:30**. Los dos canales quedan en blanco hasta **06:54**. Arrastra una curva, mueve el control de tiempo o usa las flechas del teclado para avanzar o retroceder una muestra. La barra espaciadora reproduce o pausa cuando el foco está fuera de los controles. Puedes elegir velocidades entre 0,5× y 16×.
4. Añade una marca de revisión o prueba **Editar revisión**. Al salir se descartan los cambios del ejemplo. **Imprimir informe** usa el idioma actual y permite guardar un PDF.

![Reproducción en español con datos sintéticos](replay-es.png)

## Estudio de perfiles

Elige **Programas → Explorar ejemplo** en un programa vacío. El ejemplo temporal permanece separado del equipo y de tus borradores. La línea ámbar indica un salto directo. Selecciona el paso 04, pulsa **Insertar cambio** y revisa la tasa y la duración total antes de aplicar los cambios. Prueba **Deshacer** y **Rehacer**. En **Comparar**, examina un paso HLD modificado o una lectura incompleta. Al cambiar entre minutos y segundos, la duración sigue siendo de ocho minutos.

![Estudio de perfiles en español con datos simulados](profile-studio-es.png)

1. **Diseño.** Elige un programa del 1 al 20. El alias serie admite hasta diez caracteres. Puedes añadir un título local más largo. Comprueba el modelo y la modalidad en el panel. Algunas versiones antiguas del 6202 ofrecen modalidades adicionales. La respuesta serie no indica el tipo de programa.
2. **Edición.** Selecciona un tramo de la curva o la fila correspondiente. HLD indica un objetivo y una duración. CHG usa un objetivo y una tasa positiva. Si el primer paso es CHG, la referencia es cero pies. **Por duración** calcula la tasa si se puede representar. **Añadir paso** lo inserta después de la selección. Las indicaciones del instructor se desplazan con el paso y se guardan localmente. Se admiten 98 pasos antes del END fijo. El programa 99 en vivo indica seguimiento en simulador de vuelo.
3. **Revisión.** Elige por separado las unidades de tiempo y de tasa. Confirma ambos ajustes globales en Setup Altitude antes de usar **Hoja de cotejo → Imprimir hoja**. Revisa las advertencias de precisión. Tras un salto directo, la respuesta de los gases puede tardar más. La hoja está destinada al operador autorizado que coteja un perfil aprobado. El 6202-1 guarda los cambios al salir del editor del panel.
4. **Versiones.** Pulsa **Guardar versión** antes de modificar un perfil. **Biblioteca** permite restaurar una copia al programa elegido. Exporta un borrador JSON para llevarlo a otro navegador. Los perfiles importados no pueden aportar evidencias del equipo. La biblioteca y las lecturas archivadas explícitamente se almacenan sin cifrar en el navegador. Al eliminar una versión se conservan las sesiones.

## Grabación en el banco de pruebas

- En **Conexión**, selecciona el puerto correcto y pulsa **Conectar**. Usa el cable de módem nulo RS-232C especificado por el fabricante y un controlador compatible. Verifica el puerto y compara las lecturas con las del equipo.
- Elige **Diagnóstico → Ejecutar prueba**. Comprueba la identidad, el firmware y los indicadores de estado en el equipo. Revisa los seis canales y los intervalos de hasta 30 muestras recientes. **Verificar almacenamiento** comprueba la integridad y revierte una escritura de prueba. Puedes guardar la verificación en JSON. Estas observaciones no certifican que el equipo esté listo para su uso.
- En **Programas → Comparar** lee un programa con el equipo en reposo y la grabación detenida. Verifica un ejemplo conocido, el modelo, el firmware, la modalidad y los ajustes globales. Documenta las unidades HLD y CHG tanto del panel como de la respuesta serie. Confirma únicamente lo que observaste. Una lectura incompleta queda sin verificar. **Archivar lectura** conserva las respuestas originales, la referencia, la fecha y una copia normalizada. **Copiar al borrador** deja intacta la lectura original.
- En **Monitor en vivo → Grabar**, usa un nombre codificado. Puedes añadir el estudio, el código de participante y etiquetas. La grabación comienza con la última lectura reciente del equipo y continúa aunque cierres la pestaña. Pulsa **Parar y guardar** para finalizar. Desconecta el equipo en **Conexión** y sal del grabador.
- Si lo deseas, elige **Perfil al inicio** e incluye la lectura en reposo de la conexión actual. **Condiciones del entrenamiento** guarda la revisión del procedimiento, tarea, carga de trabajo, referencia inicial, verificador y confirmación del panel. Introduce la presión absoluta de estación, con su fuente y hora local, o deja el campo vacío. No se corrige la altitud. Una discrepancia no impide grabar. La revisión posterior conserva la copia inicial.
- Desde **Calibración** puedes registrar las observaciones de referencia en **Mantenimiento**. Indica el identificador del equipo, la actividad, la fecha, las notas y la próxima revisión si corresponde. **Mantenimiento** muestra los registros pendientes y exporta el historial filtrado en CSV. Estas acciones solo crean registros locales.

## Instructor y análisis guiado

El instructor ve seis señales por separado. Verifica PILOT TEST y la sonda en el equipo antes de interpretar la oximetría. **Abrir pantalla** crea una segunda ventana con los datos ocultos. El pulso y la SpO₂ se habilitan por separado. La ventana oculta las lecturas desactualizadas y se cierra al salir de Instructor.

Durante la grabación en **Instructor**, fuera de campos y diálogos, las teclas **1–4** marcan una señal de tarea, una respuesta, una observación o una revisión del equipo. Usa **5** para un aviso espontáneo, **6** para una pregunta del instructor, **7** para un aviso tras pregunta, **8** para el inicio de una acción, **9** para la finalización verificada y **0** para revisar la recuperación. Otros controles registran la referencia inicial, problemas de la sonda e intervenciones manuales. Las indicaciones previstas no crean marcas. Una marca no determina el inicio de la hipoxia.

Prueba **Pantalla solo para tareas** con una grabación simulada. Elige la tarea inicial o de seguimiento, mueve la ventana y pulsa **Comenzar tarea** en ella. Responde a cada flecha con el teclado o el botón correspondiente. Se descartan los intentos incompletos. Cada serie tiene doce ensayos. Los resultados incluyen aciertos, omisiones y la mediana del tiempo de respuesta correcta. Mantén los mismos controles y condiciones. La pantalla, el aprendizaje y la carga de trabajo influyen en los tiempos. Esta tarea experimental no permite evaluar la aptitud.

Abre **Sesiones → Análisis guiado** desde una fila. Recoge el relato y la secuencia de síntomas antes de mostrar la cronología. Añade errores observados, alternativas y un objetivo de práctica. Documenta aparte la recuperación y el seguimiento por personal cualificado. La normalización de las lecturas no garantiza la recuperación cognitiva. Guarda el análisis y revisa las señales y **Tiempos de eventos**. Para abrir **Historial de entrenamiento**, selecciona dos o más filas del mismo estudio, código de participante y origen. Abre cada fecha para revisar las condiciones y diferencias.

## Sincronización de otras fuentes

**Lab Streaming Layer (LSL)** está desactivado por defecto. Con autorización en una red de laboratorio de confianza, abre **Señales de laboratorio** al iniciar una grabación del equipo. Confirma el permiso, busca fuentes, selecciona hasta cuatro señales y comienza antes de dos minutos. Revisa los recuentos y avisos durante la captura. Si se pierde una señal, no se conecta otra automáticamente. La ausencia de una señal auxiliar no detiene el registro serial. La aplicación no transmite datos del ROBD2 a la red.

Para señales numéricas, elige **Solo datos originales** o asigna un canal de CO₂ al final de la espiración, frecuencia respiratoria o presión absoluta de estación por fuente. Revisa el número de canal, la etiqueta, las unidades y el reloj. Los canales incompatibles se conservan sin procesar. La verificación del formato no certifica la precisión del sensor. La reproducción muestra los datos originales.

En una grabación guardada, **Sincronizar fuentes** permite mostrar un canal LSL, un video local autorizado o un registro de vuelo. Un desfase positivo retrasa la fuente. Si un video comienza 30 segundos después de la grabación, introduce 30. Alinea un evento común y comprueba ambos extremos. El desfase constante no corrige la deriva de los relojes. El intervalo serial de dos segundos limita la precisión temporal. Al salir se liberan los archivos seleccionados y los desfases temporales.

Para los registros de vuelo, usa un CSV en UTF-8 con segundos estrictamente crecientes desde el inicio del registro. Usa el punto como separador decimal en los archivos. Deja vacías las altitudes desconocidas. Los eventos son opcionales.

```csv
time_s,altitude_ft,event
0,0,Inicio
2,120,
4,255,Señal
```

## Revisión y exportación

Busca por nombre, estudio, código, etiqueta o puerto. Puedes filtrar por estado y comparar grabaciones del mismo tipo de fuente. **Añadir marca** en la reproducción crea una anotación en la última muestra disponible en el cursor o antes de él. La lectura original se conserva. **Editar revisión** permite guardar un resumen editable y una copia de un borrador. Ajusta su inicio en segundos para comparar perfiles de altitud. Las notas conservan el idioma en el que se guardaron.

| Salida | Contenido |
| --- | --- |
| CSV | Secuencia, hora UTC, tiempo relativo, reloj del equipo, señales, marcas y respuestas originales aceptadas. Las fases y discontinuidades tienen sus propios archivos. |
| Informe / PDF | Solo la sesión seleccionada, seis resúmenes, altitud anotada, calidad, fases, marcas, notas y recuentos de señales auxiliares. |
| CSV de eventos | Hora del evento, pulsación, recepción, muestra asociada y calidad temporal. Los campos ausentes en grabaciones anteriores quedan en blanco. |
| CSV del historial | Días relativos, origen, intervalos, resumen de tareas, presión, elevación y advertencias. Excluye nombres, códigos y texto libre. |
| JSON para investigación | Selecciona filas en Sesiones. La opción predeterminada incluye códigos, etiquetas, tiempos relativos e indicadores de calidad. Omite nombres de sesión, identidad del equipo, fechas y horas absolutas de la grabación, respuestas originales, notas y texto de las marcas. El modo completo añade estos campos, perfiles, lecturas guardadas, condiciones, ensayos individuales y notas del análisis guiado. Ambas opciones pueden contener datos identificables. |
| Exportar datos del equipo → XDF | Telemetría, eventos, señales auxiliares y correcciones de reloj con tiempos explícitos para análisis externo. |
| Exportar datos del equipo → Traza serial | Comandos y bytes de respuesta, incluidos los parciales y fallidos. **Sesiones → Abrir traza** ejecuta el intérprete sin conexión. **Diagnóstico → Leer búfer** muestra los últimos 500 intercambios de la conexión actual. |

Protege cada descarga. Los archivos exportados, las demostraciones y los borradores del navegador se guardan sin cifrar. Evita datos personales. Los códigos, textos del usuario, respuestas del equipo, identificadores, tiempos y formatos de archivo se conservan al cambiar de idioma.

## Copias de seguridad y recuperación

Los datos del equipo se guardan en `%USERPROFILE%\.robd2` en Windows o en `~/.robd2` en otros sistemas. Conserva la carpeta completa, incluidos `sessions.sqlite3.key` y `sessions.sqlite3.backups`. Windows vincula la clave al perfil original mediante DPAPI. En otros sistemas el archivo de clave tiene permisos exclusivos para el propietario. Protege la cuenta y cifra el disco. Las aplicaciones que se ejecutan con tu cuenta pueden acceder a los datos. Una copia cifrada por sí sola no permite recuperar una clave perdida.

- **Datos y ajustes → Crear copia ahora** genera una copia local verificada. También se crean copias al finalizar sesiones, editar revisiones, añadir anotaciones y registrar mantenimientos. Se guardan las cinco últimas. Mantén copias externas protegidas según las normas de tu institución.
- Antes de **Recuperar**, detén la grabación y desconecta el equipo. Se recuperan sesiones y registros de mantenimiento faltantes, incluidos los eliminados. Los registros existentes se conservan sin cambios. Borrar una sesión no elimina los archivos exportados ni las copias anteriores.
- Si la base de datos no se puede abrir, conserva los archivos y la cuenta originales. Consulta la [recuperación sin conexión](../windows/README.md#offline-recovery).
- **Buscar actualizaciones** consulta las versiones públicas de GitHub. Para buscar al iniciar debes activar la opción. Las actualizaciones se instalan manualmente.
