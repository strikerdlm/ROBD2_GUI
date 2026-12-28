# Estación de investigación ROBD2

[English](workstation.md) · [Inicio rápido en Windows](../windows/Inicio-rapido.txt) · [Notas técnicas en inglés](web-recorder.md)

Esta versión preliminar es experimental. Utiliza una computadora de confianza y un banco de pruebas supervisado sin participantes conectados. Mantén a la vista el ROBD2 y sus alarmas independientes. El panel no puede iniciar un programa, ajustar el flujo de gases, abrir una válvula ni calibrar el equipo.

**Antes de actualizar la versión 3.1**, cierra el grabador y guarda una copia protegida de toda la carpeta `.robd2`. El primer inicio convierte la base de datos anterior a SQLCipher. La versión 3.1 no puede abrir la nueva base de datos. Deja espacio para una copia temporal durante la conversión y hasta cinco copias de seguridad locales.

## Prueba la reproducción en un minuto

1. Abre **ROBD2.exe** o [inicia el servicio local](../frontend/README.md). Mantén abierta la ventana pequeña del grabador. Elige **Español** en esa ventana o en el menú del globo en la parte superior del panel. En pantallas pequeñas verás **EN** o **ES**. El idioma se guarda y se sincroniza entre el grabador y las pestañas locales. La demostración independiente de Vite lo guarda en el navegador.
2. Abre **Sesiones → Explorar reproducción**. Este ejemplo temporal de diez minutos no abre el puerto serial. El cursor comienza en **04:44**. Selecciona **Comparar sesiones** para alinear la señal de tarea de A con la de B en **05:06**. La línea discontinua se desplaza 22 segundos hacia atrás. Usa las listas para elegir otras marcas o el inicio de las grabaciones.
3. Selecciona la pérdida de datos del oxímetro en **06:30**. Los dos canales quedan en blanco hasta **06:54**. Arrastra una curva, mueve el control de tiempo o usa las flechas del teclado para avanzar o retroceder una muestra. La barra espaciadora reproduce o pausa cuando el foco está fuera de los controles. Puedes elegir velocidades entre 0,5× y 16×.
4. Añade una marca de revisión o prueba **Editar revisión**. Al salir se descartan los cambios del ejemplo. **Imprimir informe** usa el idioma actual y permite guardar un PDF.

![Reproducción en español con datos sintéticos](replay-es.png)

## Grabación en el banco de pruebas

- En **Conexión**, selecciona el puerto correcto y pulsa **Conectar**. Usa el cable de módem nulo RS-232C especificado por el fabricante y un controlador compatible. Verifica el puerto y compara las lecturas con las del equipo.
- Elige **Diagnóstico → Ejecutar prueba**. Comprueba la identidad, el firmware y los indicadores de estado en el equipo. Revisa los seis canales y los intervalos de hasta 30 muestras recientes. **Verificar almacenamiento** comprueba la integridad y revierte una escritura de prueba. Puedes guardar la verificación en JSON. Estas observaciones no certifican que el equipo esté listo para su uso.
- **Programas** guarda borradores locales. Elige las unidades antes de añadir el primer paso. Confirma las unidades del firmware en el panel del ROBD2 antes de pulsar **Leer programa**. El equipo debe estar en reposo y la grabación detenida. Se comparan el nombre y los pasos sin enviar modificaciones. La gráfica parte de cero pies y usa los tiempos de mantenimiento y las tasas de cambio introducidas. Revisa este supuesto sobre la altitud inicial.
- En **Monitor en vivo → Grabar**, usa un nombre codificado. Puedes añadir el estudio, el código de participante y etiquetas. La grabación comienza con la última lectura reciente del equipo y continúa aunque cierres la pestaña. Pulsa **Parar y guardar** para finalizar. Desconecta el equipo en **Conexión** y sal del grabador.
- En **Instructor**, las teclas del 1 al 4 marcan una señal de tarea, una respuesta, una observación o una revisión del equipo durante la grabación. Los atajos solo se activan en esa página y fuera de los campos de entrada. **Abrir pantalla** crea una segunda ventana con los datos ocultos. Muévela al monitor externo antes de compartir. Se excluyen nombres, notas y marcas. El pulso y la SpO₂ se habilitan por separado. La ventana oculta lecturas desactualizadas y se cierra al salir de Instructor.
- Desde **Calibración** puedes registrar las observaciones de referencia en **Mantenimiento**. Indica el identificador del equipo, la actividad, la fecha, las notas y la próxima revisión si corresponde. **Mantenimiento** muestra los registros pendientes y exporta el historial filtrado en CSV. Estas acciones solo crean registros locales.

## Sincronización de otras fuentes

**Lab Streaming Layer (LSL)** está desactivado por defecto. Con autorización en una red de laboratorio de confianza, abre **Señales de laboratorio** al iniciar una grabación del equipo. Confirma el permiso, busca fuentes, selecciona hasta cuatro señales y comienza antes de dos minutos. Revisa los recuentos y avisos durante la captura. Si se pierde una señal, no se conecta otra automáticamente. La ausencia de una señal auxiliar no detiene el registro serial. La aplicación no transmite datos del ROBD2 a la red.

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
| JSON para investigación | Selecciona filas en Sesiones. La opción predeterminada incluye códigos, etiquetas, tiempos relativos e indicadores de calidad. Omite nombres de sesión, identidad del equipo, fechas y horas absolutas de la grabación, respuestas originales, notas y texto de las marcas. El modo completo añade estos campos. Ambas opciones pueden contener datos identificables. |
| Exportar datos del equipo → XDF | Telemetría, eventos, señales auxiliares y correcciones de reloj con tiempos explícitos para análisis externo. |
| Exportar datos del equipo → Traza serial | Comandos y bytes de respuesta, incluidos los parciales y fallidos. **Sesiones → Abrir traza** ejecuta el intérprete sin conexión. **Diagnóstico → Leer búfer** muestra los últimos 500 intercambios de la conexión actual. |

Protege cada descarga. Los archivos exportados, las demostraciones y los borradores del navegador se guardan sin cifrar. Evita datos personales. Los códigos, textos del usuario, respuestas del equipo, identificadores, tiempos y formatos de archivo se conservan al cambiar de idioma.

## Copias de seguridad y recuperación

Los datos del equipo se guardan en `%USERPROFILE%\.robd2` en Windows o en `~/.robd2` en otros sistemas. Conserva la carpeta completa, incluidos `sessions.sqlite3.key` y `sessions.sqlite3.backups`. Windows vincula la clave al perfil original mediante DPAPI. En otros sistemas el archivo de clave tiene permisos exclusivos para el propietario. Protege la cuenta y cifra el disco. Las aplicaciones que se ejecutan con tu cuenta pueden acceder a los datos. Una copia cifrada por sí sola no permite recuperar una clave perdida.

- **Datos y ajustes → Crear copia ahora** genera una copia local verificada. También se crean copias al finalizar sesiones, editar revisiones, añadir anotaciones y registrar mantenimientos. Se guardan las cinco últimas. Mantén copias externas protegidas según las normas de tu institución.
- Antes de **Recuperar**, detén la grabación y desconecta el equipo. Se recuperan sesiones y registros de mantenimiento faltantes, incluidos los eliminados. Los registros existentes se conservan sin cambios. Borrar una sesión no elimina los archivos exportados ni las copias anteriores.
- Si la base de datos no se puede abrir, conserva los archivos y la cuenta originales. Consulta la [recuperación sin conexión](../windows/README.md#offline-recovery).
- **Buscar actualizaciones** consulta las versiones públicas de GitHub. Para buscar al iniciar debes activar la opción. Las actualizaciones se instalan manualmente.
