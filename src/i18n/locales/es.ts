//! Spanish dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.

import type en from "./en";
import assist from "../assist/es.ts";

const es: typeof en = {
  "panel.turnStats": "Estadísticas del turno",
  "panel.fileCount": (n: number) => n === 1 ? "1 archivo" : `${n} archivos`,
  "panel.showChangedFiles": "Mostrar los archivos modificados en este turno",
  "panel.noFilesChanged": "No se editó ningún archivo en este turno.",
  "panel.shellEditsNotListed": "Las modificaciones realizadas con comandos de shell no se incluyen.",
  "panel.usageShowScope": (scope: string) => `Mostrar ${scope}`,
  "panel.usageHideScope": (scope: string) => `Ocultar ${scope}`,
  "panel.droid.sessionTitle": "Uso de la sesión",
  "panel.droid.credits": "créditos",
  "panel.droid.tokens": "tokens",
  "panel.droid.note": "Créditos de Factory y tokens de esta conversación, incluidos sus subagentes. Las conversaciones con tus propios modelos (BYOK) registran 0 créditos; los tokens se siguen contando.",
  "panel.droid.waiting": "Aparece tras la primera respuesta",
  "panel.amp.sessionTitle": "Facturación de la sesión",
  "panel.amp.cost": "coste",
  "panel.amp.tokens": "tokens",
  "panel.amp.requests": "solicitudes",
  "panel.amp.costNote": "Solo lo que Amp facturó; el uso mediante una suscripción vinculada o tu propia clave de API no se incluye.",
  "panel.amp.waiting": "Aparece tras la primera respuesta",
  "translation.swap": "Intercambiar idiomas",
  "translation.openai": "Compatible con OpenAI",
  "translation.bing": "Traductor de Bing (sin clave de API)",
  "translation.bingHint": "Traducción gratuita con Bing. No requiere una clave de API ni una cuenta de Microsoft.",
  "translation.google": "Traductor de Google (sin clave de API)",
  "translation.googleHint": "Traducción gratuita con Google. No requiere una clave de API ni una cuenta de Google.",
  "translation.rateLimited": "Demasiadas solicitudes de traducción. Vuelva a intentarlo más tarde.",
  "translation.saved": "Configuración guardada.",

  "translation.title": "Traducción",
  "translation.enable": "Activar traducción",
  "translation.visibility": "Los controles de traducción aparecen en las conversaciones cuando esta función está activada.",
  "translation.defaultEnabled": "Activar la traducción de forma predeterminada",
  "translation.defaultEnabledHint": "Se aplica a las conversaciones sin preferencias de traducción guardadas. Los cambios se guardan automáticamente.",
  "translation.conversationKinds": "Tipos de agente de las conversaciones",
  "translation.conversationKindsHint": "Los controles de traducción y la traducción automática solo se aplican a las conversaciones con los tipos de agente seleccionados. Los cambios se guardan automáticamente.",
  "translation.chooseConversationKinds": "Seleccionar tipos de agente",
  "translation.allConversationKinds": "Todos los tipos de agente",
  "translation.kindSaveFailed": "No se pudieron guardar los tipos de agente. La selección sigue pendiente de guardar.",
  "translation.noConversationKinds": "No se ha seleccionado ningún tipo de agente. Las opciones de traducción están ocultas en todas las conversaciones.",
  "translation.engine": "Motor de traducción",
  "translation.api": "Servicio API",
  "translation.service": "Servicio guardado",
  "translation.newService": "Añadir servicio",
  "translation.editService": "Editar servicio",
  "translation.name": "Nombre del servicio",
  "translation.protocol": "Protocolo",
  "translation.apiKey": "Clave de API",
  "translation.copyKey": "Copiar clave de API",
  "translation.keyCopied": "Clave de API copiada",
  "translation.showKey": "Mostrar clave de API",
  "translation.hideKey": "Ocultar clave de API",
  "translation.keyConfigured": "Clave de API configurada",
  "translation.keyNotConfigured": "No hay ninguna clave de API configurada",
  "translation.deleteServiceConfirm": "¿Eliminar este servicio y su clave de API guardada?",
  "translation.saveConfig": "Guardar configuración",
  "translation.test": "Probar conexión",
  "translation.testHint": "Traduce el ejemplo en inglés «Connection test.» al alemán con la configuración guardada.",
  "translation.testSuccess": "Prueba de conexión correcta.",
  "translation.hostOnly": "Configura los servicios de traducción en la aplicación de escritorio del equipo anfitrión.",
  "translation.configure": "Configura la traducción en Ajustes.",
  "translation.languages": "Idiomas de traducción",
  "translation.moreSettings": "Más ajustes",
  "translation.source": "Idioma de origen",
 "translation.target": "Idioma de destino",
  "translation.chooseTarget": "Selecciona un idioma de destino antes de traducir.",
  "translation.auto": "Detectar automáticamente",
  "translation.outgoing": "Traducir antes de enviar",
  "translation.replies": "Traducir respuestas",
  "translation.replySource": "Idioma de origen de las respuestas",
  "translation.replyTarget": "Idioma de destino de las respuestas",
  "translation.replyDisplay": "Visualización de respuestas",
  "translation.original": "Original",
  "translation.translation": "Traducción",
  "translation.both": "Ambos",
  "translation.immersive": "Vista intercalada",
  "translation.copyBoth": "Copiar original y traducción",
  "translation.copyTranslation": "Copiar traducción",
  "translation.copiedBoth": "Original y traducción copiados",
  "translation.copiedTranslation": "Traducción copiada",
  "translation.duration": (time: string) => `Tiempo de traducción: ${time}`,
  "translation.translating": "Traduciendo…",
  "translation.failed": "La traducción ha fallado. El mensaje no se ha enviado.",
  "translation.canceled": "Traducción cancelada. El mensaje no se ha enviado.",
  "translation.cancel": "Cancelar traducción",
  "translation.retry": "Reintentar traducción",
  "translation.sendOriginal": "Enviar original",
  "translation.sent": "Traducción enviada",
  "translation.showSent": "Mostrar traducción enviada",
  "translation.hideSent": "Ocultar traducción enviada",
  "translation.stale": "Esta traducción corresponde a un texto, unos idiomas o una configuración anteriores.",
  "translation.unavailable": "La traducción no está disponible. Revisa el agente o servicio seleccionado.",
  "translation.invalid": "Revisa la configuración de traducción y los idiomas seleccionados.",
  "translation.structure": "La traducción no ha conservado la estructura del mensaje. Vuelve a intentarlo.",
  "translation.network": "El servicio de traducción no está disponible. Vuelve a intentarlo.",
  "translation.paymentRequired": "El servicio de traducción requiere un pago (HTTP 402). Revisa el saldo o el estado de los pagos de tu cuenta de API.",

  "tree.orchestrationMenu": "Sesión de orquestación",
  "tree.orchestrationInfo": "Información de orquestación",
  "tree.newPlanExecuteSession": "Nueva sesión de orquestación…",
  "tree.bindPlanExecuteWorkflow": "Establecer como sesión de orquestación…",
  "tree.bindAsExecutorWorkflow": "Establecer como sesión de ejecución…",
  "tree.bindPlanExecuteSelected": "Establecer selección como orquestación…",
  "tree.bindAsExecutorsSelected": "Establecer selección como sesiones de ejecución…",
  "bindPlanExecute.title": "Vincular flujo de orquestación",
  "bindPlanExecute.intro": "Asigna una conversación existente como sesión de mando y vincula opcionalmente conversaciones existentes como sesiones de ejecución.",
  "bindPlanExecute.planSessionLabel": "Sesión de mando",
  "bindPlanExecute.planPlaceholder": "Seleccionar sesión de mando…",
  "bindPlanExecute.planSessionHint": "Elige una sesión en vista de conversación para dirigir la orquestación y recibir los informes de ejecución.",
  "bindPlanExecute.execSessionsLabel": "Sesiones de ejecución",
  "bindPlanExecute.execPlaceholder": "Ninguna (crear al asignar)",
  "bindPlanExecute.execSummary": (n: number) => `${n} sesiones de ejecución seleccionadas`,
  "bindPlanExecute.execHintNone": "Déjalo vacío para crear sesiones de ejecución cuando la sesión de mando asigne tareas.",
  "bindPlanExecute.execHintSingle": "La sesión de ejecución seleccionada se reutilizará como ejecutor de una sola tarea.",
  "bindPlanExecute.execHintMultiple": (n: number) => `Se vincularán ${n} sesiones de ejecución como flujos de tareas en paralelo bajo esta sesión de mando.`,
  "bindPlanExecute.execHintExtend": (n: number) => `Selecciona al menos una sesión de ejecución para añadirla a esta orquestación activa (hasta ${n} más en paralelo ahora mismo; las tareas finalizadas liberan su cupo).`,
  "bindPlanExecute.execLimitError": (n: number) => `Puede haber como máximo ${n} sesiones de ejecución activas al mismo tiempo.`,
  "bindPlanExecute.tagChild": "Subsesión",
  "bindPlanExecute.tagExtendable": "Añadir ejecutores",
  "bindPlanExecute.tagInWorkflow": "En orquestación activa",
  "bindPlanExecute.tagNotChat": "No es vista de conversación",
  "bindPlanExecute.tagUnsupported": "Agente no compatible",
  "bindPlanExecute.reparentLabel": "Mover las sesiones de ejecución bajo la sesión de mando",
  "bindPlanExecute.reparentHint": "Organiza en el árbol lateral las sesiones de ejecución del mismo proyecto como subsesiones directas de la sesión de mando.",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `Esta sesión de mando ya tiene una orquestación activa (${tasks} tareas activas; se pueden ejecutar hasta ${remaining} más en paralelo).`,
  "bindPlanExecute.lockedReviewEnabled": "La revisión independiente está activada y bloqueada para esta orquestación.",
  "bindPlanExecute.lockedReviewDisabled": "La revisión independiente está desactivada y bloqueada para esta orquestación.",
  "bindPlanExecute.lockedReviewLegacy": "Esta orquestación utiliza el protocolo clásico de mando y revisión.",
  "bindPlanExecute.promptLabel": "Tarea o instrucciones adicionales (opcional)",
  "bindPlanExecute.promptHint": "Opcional. Déjalo vacío para continuar a partir del contexto actual de la sesión de mando.",
  "bindPlanExecute.submit": "Vincular orquestación",
  "bindPlanExecute.submitExtend": "Añadir sesiones de ejecución",
  "bindPlanExecute.binding": "Vinculando…",
  "bindPlanExecute.footerHint": "Las conversaciones existentes se conservan intactas y reciben las instrucciones del protocolo de orquestación.",
  "bindPlanExecute.plannerRequired": "Selecciona una sesión de mando válida.",
  "bindPlanExecute.extendExecRequired": "Selecciona al menos una sesión de ejecución para añadirla a la orquestación activa.",
  "bindPlanExecute.deliveryBlocked": "La orquestación se guardó, pero no se pudo notificar a la sesión de mando. Vuelve a intentarlo.",
  "orchInfo.title": "Detalles de la orquestación",
  "orchInfo.intro": "Consulta las sesiones de mando, revisión y ejecución que participan en esta orquestación.",
  "orchInfo.refresh": "Actualizar",
  "orchInfo.loading": "Cargando detalles de la orquestación…",
  "orchInfo.loadFailed": "No se pudieron cargar los detalles de la orquestación. Vuelve a intentarlo.",
  "orchInfo.empty": "Esta sesión no pertenece a ningún flujo de orquestación.",
  "orchInfo.workflowsLabel": "Flujos de orquestación",
  "orchInfo.workflowTab": (n: number) => `Flujo #${n}`,
  "orchInfo.workflowId": "ID del flujo",
  "orchInfo.copyWorkflowId": "Copiar ID del flujo",
  "orchInfo.copySessionId": "Copiar ID de sesión",
  "orchInfo.round": (n: number) => `Ronda ${n}`,
  "orchInfo.currentSession": "Actual",
  "orchInfo.archived": "Archivada",
  "orchInfo.sessionMissing": "Esta sesión ya no está disponible.",
  "orchInfo.queuedCount": (n: number) => `${n} en cola`,
  "orchInfo.worktreeLabel": (name: string) => `Worktree: ${name}`,
  "orchInfo.plannerRole": "Sesión de mando",
  "orchInfo.reviewerRole": "Sesión de revisión",
  "orchInfo.executorsRole": "Sesiones de ejecución",
  "orchInfo.ownerRole": "Sesión iniciadora",
  "orchInfo.executorCount": (n: number) => `${n} en total`,
  "orchInfo.reviewerPending": "Aún no se ha creado. Se creará automáticamente al enviar un informe de ejecución.",
  "orchInfo.reviewerDisabled": "La revisión independiente está desactivada para esta orquestación.",
  "orchInfo.reviewerLegacy": "Modo heredado: la revisión la realiza directamente la sesión de mando.",
  "orchInfo.executorPending": "Aún no se ha creado. Se creará automáticamente cuando la sesión de mando asigne una tarea.",
  "orchInfo.taskLabel": "Tarea",
  "orchInfo.summaryLabel": "Resumen",
  "orchInfo.footerHint": "Abre cualquier sesión activa de arriba para consultar su conversación directamente.",
  "orchInfo.state.planning": "Planificando",
  "orchInfo.state.executing": "Ejecutando",
  "orchInfo.state.reported": "Informado",
  "orchInfo.state.reviewing": "En revisión",
  "orchInfo.state.summarizing": "Resumiendo",
  "orchInfo.state.awaitingConfirmation": "Pendiente de confirmación",
  "orchInfo.state.blocked": "Bloqueada",
  "orchInfo.state.completed": "Completada",
  "orchInfo.state.stopped": "Detenida",
  "orchInfo.reviewMode.enabled": "Revisión independiente activada",
  "orchInfo.reviewMode.disabled": "Revisión independiente desactivada",
  "orchInfo.reviewMode.legacy": "Mando y revisión heredados",
  "orchInfo.reviewStatus.pending": "Revisión pendiente",
  "orchInfo.reviewStatus.passed": "Revisión aprobada",
  "orchInfo.reviewStatus.changesRequested": "Cambios solicitados",
  "orchInfo.reviewStatus.blocked": "Revisión bloqueada",
  "orchInfo.worktree.shared": "Worktree compartido",
  "orchInfo.worktree.each": "Worktrees independientes",
  "launch.splitTasks": "Dividir automáticamente en varias tareas",
  "launch.splitTasksHint": "La sesión de mando propone tareas independientes. Revise las instrucciones, los agentes, los modelos y el esfuerzo de razonamiento antes de iniciar la ejecución.",
  "launch.splitReview": "Revisar tareas de ejecución",
  "launch.splitReviewHint": "La sesión de mando coordina todas las tareas. La revisión independiente depende de la configuración de orquestación. La ejecución comienza tras tu confirmación.",
  "launch.splitConfirmed": "Estas tareas ya se han confirmado.",
  "launch.splitClosed": "Esta propuesta ya no está pendiente de confirmación.",
  "launch.splitRetry": "Reintentar las entregas pendientes",
  "launch.splitSharedDirectory": "Todas las sesiones de ejecución utilizan el directorio de trabajo de la sesión de mando y comparten su árbol de trabajo si está habilitado.",
  "launch.createIn": "Crear en",
  "launch.workingDirectory": "Ruta del directorio de trabajo",
  "launch.createAndStart": "Crear e iniciar",
  "launch.planExecuteTaskHint": "Describe la tarea, los requisitos y los criterios de aceptación para la sesión de mando.",
  "launch.planExecuteResult": "Primero se inicia la sesión de mando; cuando el plan está listo, esta crea la sesión de ejecución.",
  "launch.planExecuteWorktreeHint": "Los nuevos worktrees parten del commit actual, sin cambios pendientes de commit. Si no se puede crear un worktree, la sesión correspondiente no se inicia.",
  "launch.workflowDirectorySharedHint": "Todas las sesiones de orquestación comparten un directorio y una rama nuevos.",
  "launch.workflowDirectoryEachHint": "La sesión de mando y cada sesión de ejecución tienen su propio worktree y su propia rama.",
  "launch.legacyPlanTitle": "Mando y revisión",
  "launch.planTitle": "Mando",
  "launch.reviewTitle": "Revisión",
  "launch.reviewEnabled": "Activar revisión independiente",
  "launch.reviewEnabledHint": "Un revisor independiente comprueba los informes y solicita correcciones. La sesión de mando recopila el progreso y resume la entrega.",
  "launch.reviewDisabledHint": "Los informes de ejecución se envían directamente a la sesión de mando para resumir la entrega. No se realiza una revisión independiente.",
  "chat.origin.review": "Revisión",
  "launch.execTitle": "Ejecución",
  "launch.legacyPlanExecuteIntro": "Una sesión de mando independiente dirige el trabajo, revisa el resultado y solicita correcciones.",
  "launch.planExecuteIntro": "La sesión de mando organiza el trabajo y resume la entrega. La revisión independiente es opcional.",
  "chat.origin.plan": "Mando",
  "chat.origin.exec": "Ejecución",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "Símbolos que llaman",
  "knowledge.callees": "Símbolos llamados",
  "knowledge.explore": "Explorar código",
  "knowledge.exploreHint": "Describa una función o un flujo, o indique un archivo o símbolo…",
  "knowledge.impact": "Análisis de impacto",
  "knowledge.path": "Ruta de llamadas",
  "knowledge.target": "Buscar un símbolo de destino…",
  "knowledge.depth": "Profundidad de recorrido",
  "knowledge.noPath": "No se encontró una ruta de llamadas dirigida en el índice.",
  "knowledge.watching": "Sincronización automática activa",
  "knowledge.onDemand": "Sincronizar antes de consultar",
  "knowledge.overview": "Vista general",
  "knowledge.uncertain": "Relación inferida",
  "knowledge.kind": "Tipo de símbolo",
  "knowledge.language": "Lenguaje",
  "knowledge.results": "Resultados",
  "knowledge.resultLarge": "El resultado es demasiado grande para mostrarlo. Acote la consulta o reduzca la profundidad de recorrido.",
  "knowledge.queryFailed": "La consulta de código falló. Reintente o sincronice el índice.",
  "knowledge.liveHelp": "Los cambios se sincronizan mientras el proceso de consultas está activo. Si termina por inactividad, la siguiente consulta incorpora los cambios pendientes.",
  "knowledge.startHelp": "Active la indexación para buscar código, seguir llamadas y analizar el impacto de un cambio. El análisis se ejecuta en el servidor sin un modelo de IA.",
  "knowledge.title": "Grafo de código",
  "knowledge.intro": "Explore las relaciones del código y vincúlelas con las decisiones de diseño guardadas.",
  "knowledge.setup": "Instale CodeGraph en este servidor para activar la indexación de proyectos.",
  "knowledge.downloadNotice": "Descarga el entorno de ejecución de CodeGraph verificado desde GitHub. La indexación se realiza en este equipo; la telemetría y la búsqueda de actualizaciones están desactivadas.",
  "knowledge.install": "Descargar CodeGraph",
  "knowledge.installing": "Descargando e instalando…",
  "knowledge.directory": "Directorio de trabajo",
  "knowledge.enable": "Activar indexación",
  "knowledge.disable": "Desactivar indexación",
  "knowledge.sync": "Sincronizar",
  "knowledge.ready": "Listo",
  "knowledge.disabled": "Desactivado",
  "knowledge.indexing": "Indexando…",
  "knowledge.syncing": "Sincronizando…",
  "knowledge.failed": "Error",
  "knowledge.symbols": "Símbolos",
  "knowledge.files": "Archivos",
  "knowledge.edges": "Relaciones",
  "knowledge.search": "Buscar símbolos o rutas de archivo…",
  "knowledge.searchButton": "Buscar",
  "knowledge.noResults": "No hay símbolos coincidentes.",
  "knowledge.selectSymbol": "Seleccione un símbolo para ver su código fuente, sus relaciones y los artículos de conocimiento vinculados.",
  "knowledge.source": "Código fuente",
  "knowledge.incoming": "Relaciones entrantes",
  "knowledge.outgoing": "Relaciones salientes",
  "knowledge.noEdges": "No hay relaciones indexadas.",
  "knowledge.analysisNote": "Las relaciones proceden de un análisis estático y pueden ser incompletas o inciertas.",
  "knowledge.changed": "El archivo cambió durante la consulta. Sincronice de nuevo antes de usar los números de línea o confirmar la revisión.",
  "knowledge.truncated": "Esta vista tiene un límite. Se omiten algunas relaciones o líneas de código.",
  "knowledge.linkMemory": "Vincular artículo de conocimiento",
  "knowledge.chooseMemory": "Elegir un artículo de conocimiento",
  "knowledge.noLinks": "Aún no hay vínculos con el código. Puede vincular un artículo desde el detalle de un símbolo.",
  "knowledge.inspect": "Revisar código y artículo",
  "knowledge.unlink": "Eliminar vínculo",
  "knowledge.codeReferences": "Referencias al código",
  "knowledge.refresh": "Actualizar",
  "knowledge.current": "Sin cambios",
  "knowledge.review": "Requiere revisión",
  "knowledge.unavailable": "No disponible",
  "knowledge.reviewHelp": "Compare este artículo con el código mostrado. La confirmación registra la versión actual del archivo sin modificar el texto del artículo.",
  "knowledge.confirmReview": "Confirmar revisión",
  "knowledge.agentHint": "Los agentes pueden ejecutar vkb search \"tema\" en este directorio. Las consultas sincronizan los índices activos y devuelven el código y los artículos de conocimiento por separado.",
  "knowledge.busy": "Hay una tarea de indexación en curso. Puede cerrar esta página o desactivar la indexación para detenerla.",
  "knowledge.disabledHelp": "Active la indexación de este directorio para consultar el código. Al desactivarla se conservan el índice y los vínculos con los artículos de conocimiento.",
  "knowledge.conflict": "El código o el artículo han cambiado. Vuelva a cargar ambos antes de guardar este vínculo.",
  "knowledge.symbolMissing": "El símbolo o el código fuente ya no están disponibles. Sincronice y vuelva a buscar.",
  "knowledge.directoryMissing": "Este directorio de trabajo no existe o ha cambiado. Compruebe las rutas del proyecto y de la sesión.",
  "knowledge.partial": "El índice está incompleto. Sincronice de nuevo y compruebe que se pueden leer los archivos de código fuente.",
  "knowledge.interrupted": "La tarea anterior se interrumpió. Sincronice para volver a intentarlo.",
  "knowledge.checksum": "La suma de comprobación de la descarga no coincide. No se ha instalado el entorno de ejecución.",
  "knowledge.downloadFailed": "No se pudo descargar CodeGraph. Compruebe la conexión del servidor con GitHub y vuelva a intentarlo.",
  "knowledge.timeout": "Se agotó el tiempo de indexación. Compruebe el tamaño del repositorio y vuelva a intentarlo.",
  "knowledge.error": "La operación falló. Compruebe el acceso a los directorios y el entorno de ejecución del servidor y vuelva a intentarlo.",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "Proyectos y sesiones",
  "memory.up": "Subir un nivel",
  "memory.manualGroup": "Creación manual",
  "memory.legacyGroup": "Entradas fusionadas anteriormente",
  "memory.unknownProject": "Proyecto de origen desconocido",
  "nb.addLink": "Insertar enlace",
  "nb.attach": "Adjuntar archivo",
  "nb.browse": "Examinar",
  "nb.chooseNote": "Empieza con una nota",
  "nb.closeHint": "Quitar esta base de conocimientos de la lista. Sus archivos permanecerán en el disco.",
  "nb.closeVault": "Cerrar base de conocimientos",
  "nb.conflict": "El archivo se ha modificado fuera de este editor. Tu borrador se conserva. Vuelve a cargar el archivo o guarda el borrador como una nota nueva.",
  "nb.copyTo": "Copiar a una base de conocimientos local",
  "nb.createVault": "Crear base de conocimientos",
  "nb.destination": "Ruta de destino",
  "nb.download": "Descargar",
  "nb.downloadHint": "Descarga este archivo adjunto para abrirlo en otra aplicación.",
  "nb.empty": "Abre una carpeta para empezar a escribir o crea una base de conocimientos.",
  "nb.emptyImport": "No se han seleccionado archivos que se puedan importar.",
  "nb.emptyNotes": "Las notas se guardan como archivos Markdown.",
  "nb.emptyOutline": "Los encabezados del documento aparecerán aquí.",
  "nb.emptyTrash": "La papelera está vacía.",
  "nb.error": "No se puede acceder a la base de conocimientos. Comprueba la conexión y la carpeta e inténtalo de nuevo.",
  "nb.exists": "El destino ya existe. Elige otro nombre o carpeta.",
  "nb.favorites": "Favoritos",
  "nb.files": "Archivos",
  "nb.folder": "Carpeta",
  "nb.generatedHint": "Conocimiento organizado a partir de tus sesiones, con sus fuentes e historial de revisiones.",
  "nb.homeHint": "Explora la base de conocimientos de sesiones y las bases de conocimientos locales.",
  "nb.homeSearch": "Busca en el conocimiento de las sesiones y en las notas locales…",
  "nb.layout": "Diseño",
  "nb.layoutCards": "Tarjetas",
  "nb.layoutList": "Lista",
  "nb.loadMore": "Cargar más",
  "nb.import": "Importar",
  "nb.importFiles": "Elegir archivos",
  "nb.importFolder": "Elegir carpeta",
  "nb.importHint": "Los archivos se copian a la carpeta seleccionada. No se sobrescriben archivos existentes y se omiten las carpetas de configuración ocultas.",
  "nb.imported": "Importados",
  "nb.imports": "Historial de importaciones",
  "nb.importsEmpty": "Aún no hay importaciones.",
  "nb.importRoot": "Raíz de la base de conocimientos",
  "nb.importBusy": "Ya hay una importación en curso para esta base de conocimientos.",
  "nb.importDelete": "Eliminar registro",
  "nb.importDeleteConfirm": "¿Eliminar este registro de importación? Los archivos ya importados no se eliminan.",
  "nb.importDone": "Importación finalizada",
  "nb.importDuration": (seconds: string) => `${seconds} s`,
  "nb.importFailed": "Error en la importación",
  "nb.importFilePending": "Sin importar",
  "nb.importHideFiles": "Ocultar archivos",
  "nb.importInterruptedHint": "La importación se detuvo antes de terminar.",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total} archivos`,
  "nb.importShowFiles": (count: string) => `Archivos (${count})`,
  "nb.importSkipHidden": "Archivo o carpeta ocultos",
  "nb.importStatusCancelled": "Cancelada",
  "nb.importStatusCompleted": "Completada",
  "nb.importStatusFailed": "Fallida",
  "nb.importStatusInterrupted": "Interrumpida",
  "nb.importStatusRunning": "Importando",
  "nb.incomplete": "No se ha podido completar la operación. Comprueba los archivos e inténtalo de nuevo.",
  "nb.info": "Detalles de la nota",
  "nb.invalid": "El nombre o la ruta no son válidos.",
  "nb.links": "Enlaces salientes",
  "nb.local": "Archivos locales",
  "nb.localVaults": "Bases de conocimientos locales",
  "nb.move": "Renombrar o mover",
  "nb.moveHint": "Introduce una ruta relativa a la carpeta raíz de la base de conocimientos. Los enlaces existentes se actualizan al mover el archivo o la carpeta.",
  "nb.name": "Nombre",
  "nb.newFolder": "Nueva carpeta",
  "nb.newNote": "Nueva nota",
  "nb.noLinks": "Todavía no hay notas enlazadas.",
  "nb.tags": "Etiquetas",
  "nb.notes": "Notas",
  "nb.openVault": "Abrir base de conocimientos",
  "nb.outline": "Esquema",
  "nb.quickOpen": "Apertura rápida",
  "nb.readOnly": "Este archivo no se puede editar como una nota Markdown en UTF-8.",
  "nb.recent": "Notas recientes",
  "nb.restore": "Restaurar",
  "nb.reload": "Volver a cargar del disco",
  "nb.root": "Ruta de la carpeta",
  "nb.rootHint": "Selecciona una carpeta del equipo conectado. Los archivos Markdown y los adjuntos existentes permanecerán en su ubicación actual.",
  "nb.saveCopy": "Guardar como nota nueva",
  "nb.saved": "Guardado en el disco",
  "nb.saving": "Guardando…",
  "nb.search": "Buscar notas…",
  "nb.searchAllVaults": "Todas las bases de conocimientos",
  "nb.searchCount": (count: string) => `${count} resultados`,
  "nb.searchEmpty": "Ninguna nota coincide con esta búsqueda.",
  "nb.searchEmptyAll": "Nada coincide con esta búsqueda.",
  "nb.searchFuzzy": "No hay coincidencias exactas. Se muestran resultados aproximados.",
  "nb.searchLine": (line: string) => `Línea ${line}`,
  "nb.searchMatches": (count: string) => `${count} coincidencias`,
  "nb.searchMore": "Solo se muestran los primeros resultados. Ajusta la búsqueda para ver el resto.",
  "nb.searchRelated": "Notas relacionadas",
  "nb.searchResults": "Resultados de búsqueda",
  "nb.searchScope": "Alcance de la búsqueda",
  "nb.searchThisVault": "Esta base de conocimientos",
  "nb.skipped": "Omitidos",
  "nb.split": "Vista dividida",
  "nb.tooLarge": "El archivo o la selección supera los límites de la base de conocimientos.",
  "nb.trash": "Papelera",
  "nb.trashHint": "Mover este elemento a la papelera de la base de conocimientos. Podrás restaurarlo más adelante.",
  "nb.unsaved": "Cambios sin guardar",
  "nb.vaults": "Bases de conocimientos",
  "nb.view": "Modo de vista",
  "nb.welcome": "Tus bases de conocimientos",
  "nb.welcomeText": "Escribe con libertad, conecta ideas y conserva tus notas en archivos locales normales. Abre una carpeta Markdown existente o importa documentos a una nueva base de conocimientos.",
  "memory.globalMemory": "Base de conocimientos de sesiones",
  "memory.collections": "Sesiones archivadas",
  "memory.collectionConversation": "Conversación",
  "memory.collectionEmptyEntries": "Esta conversación aún no tiene artículos de conocimiento.",
  "memory.collapseAllProjects": "Contraer todos los proyectos",
  "memory.expandAllProjects": "Expandir todos los proyectos",
  "memory.title": "Base de conocimientos",
  "memory.add": "Añadir a la base de conocimientos",
  "memory.intro": "Organiza el conocimiento por proyecto y sesión. Los artículos guardados son independientes de sus fuentes y se pueden editar manualmente.",
  "memory.entries": "Artículos de conocimiento",
  "memory.emptyJobs": "Aún no hay registros de organización.",
  "memory.jobs": "Historial de organización",
  "memory.empty": "No hay artículos que coincidan. Genera artículos a partir de una sesión o crea uno manualmente.",
  "memory.emptyDetail": "Selecciona un artículo para consultar su contenido, relaciones y fuentes.",
  "memory.new": "Nuevo artículo",
  "memory.titleField": "Título",
  "memory.summary": "Resumen",
  "memory.content": "Contenido (Markdown)",
  "memory.tags": "Etiquetas (separadas por comas)",
  "memory.related": "Artículos relacionados",
  "memory.sources": "Fuentes",
  "memory.history": "Historial de revisiones",
  "memory.restore": "Restaurar esta revisión",
  "memory.restoreConfirm": "¿Restaurar esta revisión como una versión nueva? La versión actual se conservará en el historial.",
  "memory.deleteConfirm": "¿Eliminar este artículo y su historial? Las sesiones de origen se conservarán.",
  "memory.groupDeleteConfirm": (count: string) => `¿Eliminar los ${count} artículos de conocimiento de este grupo? El proyecto o la sesión se conservan.`,
  "memory.export": "Exportar Markdown",
  "memory.selectAgent": "Agente",
  "memory.model": "Modelo (opcional)",
  "memory.modelHint": "Déjalo vacío para usar el modelo configurado en el agente.",
  "memory.compile": "Organizar y guardar",
  "memory.compileHelp": "El agente seleccionado procesará esta sesión. Si vuelves a generar los artículos, se reemplazarán los generados anteriormente para esta sesión, incluidas las modificaciones manuales. El texto de la sesión se enviará al modelo a través del agente configurado.",
  "memory.unavailable": "Sin instalar o configurar",
  "memory.allTags": "Todas las etiquetas",
  "memory.updated": "Actualización reciente",
  "memory.titleSort": "Título",
  "memory.sourceNote": "Esta instantánea conserva el texto utilizado para generar los artículos, incluso si se elimina la sesión original.",
  "memory.noKnowledge": "No se extrajo conocimiento reutilizable. Se han eliminado las entradas generadas anteriormente para esta sesión.",
  "memory.queued": "Pendiente de inicio",
  "memory.cancelling": "Cancelando",
  "memory.schedulingHint": "Se pueden procesar distintas sesiones en paralelo. Al volver a enviar la solicitud, se cancela cualquier tarea pendiente de esta sesión y se sustituye por la nueva.",
  "memory.waitingHint": "Esta tarea comenzará automáticamente cuando se haya detenido la anterior de esta sesión.",
  "memory.running": "En curso",
  "memory.completed": "Completado",
  "memory.failed": "Error",
  "memory.cancelled": "Cancelado",
  "memory.extract": "Extrayendo temas",
  "memory.merge": "Integrando conocimientos",
  "memory.commit": "Guardando artículos",
  "memory.done": "Guardado",
  "memory.closeHint": "Puedes cerrar esta ventana durante el proceso y consultar el progreso en el historial de organización.",
  "memory.conflict": "Este artículo cambió durante la operación. Vuelve a cargarlo antes de intentarlo de nuevo; tus cambios no se han guardado.",
  "memory.duplicate": "Ya existe un artículo con este título. Ábrelo para integrar el contenido.",
  "memory.notFound": "Este artículo, fuente o proceso ya no existe.",
  "memory.noTranscript": "Esta sesión no tiene una conversación que se pueda leer.",
  "memory.agentUnavailable": "El agente seleccionado no está disponible. Comprueba la ruta de su ejecutable en los ajustes.",
  "memory.invalid": "Algunos campos o enlaces no son válidos. Revisa el título, el contenido y los artículos relacionados.",
  "memory.processFailed": "El agente no pudo terminar. Revisa su inicio de sesión, modelo y configuración CLI, y vuelve a intentarlo.",
  "memory.timeout": "El agente agotó el tiempo de espera. Prueba con un modelo disponible o una conversación más corta.",
  "memory.interrupted": "El proceso se interrumpió. Puedes reintentarlo con la instantánea de origen guardada.",
  "memory.tooLarge": "La fuente, el contexto o la salida supera el tamaño admitido. No se ha recortado ni guardado contenido.",
  "memory.invalidOutput": "El agente devolvió datos estructurados no válidos. No se guardó nada; reinténtalo o elige otro agente.",
  "memory.loadError": "No se pudo cargar la base de conocimientos. Comprueba la conexión y vuelve a intentarlo.",
  "memory.unsaved": "¿Descartar los cambios sin guardar?",
  "memory.source": "Instantánea de origen",

  // ── Common ──
  "common.cancel": "Cancelar", // Cancel
  "common.confirm": "Aceptar", // OK
  "common.delete": "Eliminar", // Delete
  "common.save": "Guardar", // Save
  "common.create": "Crear", // Create
  "common.close": "Cerrar", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "Copiar como Markdown",
  "chat.copyEntireMessage": "Copiar todo el mensaje",
  "chat.quoteSelection": "Citar en la respuesta",
  "chat.imageViewOriginal": "Ver imagen original",
  "chat.imageCopy": "Copiar imagen",
  "chat.imageSave": "Guardar imagen",
  "chat.imageActionFailed": "No se pudo completar la operación con la imagen. Inténtelo de nuevo.",
  "chat.openInVelaTerm": "Abrir en VelaTerm",
  "chat.openWithDefaultApp": "Abrir con la aplicación predeterminada",
  "chat.openWithDefaultAppFailed": "No se pudo abrir este archivo con la aplicación predeterminada.",
  "clipboard.unresponsive":
    "La aplicación de origen del portapapeles no responde, por lo que no se ha pegado nada. Inténtelo de nuevo en unos instantes.",
  "service.restartedNotice":
    "El servicio en segundo plano se reinició de forma inesperada, por lo que se detuvieron las sesiones que estaban en ejecución.",
  "common.copy": "Copiar", // Copy
  "common.cut": "Cortar", // Cut
  "common.paste": "Pegar", // Paste
  "common.selectAll": "Seleccionar todo", // Select All
  "common.copied": "Copiado", // Copied
  "common.copyFailed": "No se pudo copiar. Inténtelo de nuevo.",
  "chat.sync.connecting": "Conectando con el host…",
  "chat.sync.loading": "Sincronizando conversación…",
  "chat.sync.slow": "Esperando respuesta del host",
  "chat.sync.retryingIn": (seconds: number) => `Reintentando en ${seconds} s…`,
  "chat.sync.failed": "No se pudo sincronizar. Los mensajes cargados siguen disponibles.",
  "chat.sync.history": "Cargar mensajes anteriores",
  "chat.rail.title": "Tus mensajes",
  "chat.rail.imageMessage": "Mensaje con imagen",
  "chat.rail.emptyMessage": "Mensaje vacío",
  "chat.rail.loading": "Cargando mensajes anteriores…",
  "chat.rail.unavailable": "Este mensaje ya no está disponible.",
  "chat.rail.failed": "No se pudo cargar este mensaje.",
  "chat.submission.updateRequired": "Actualiza el servidor antes de enviar mensajes desde este cliente.",
  "chat.submission.sending": "Enviando…",
  "chat.submission.sent": "Enviado",
  "chat.submission.queued": "En cola",
  "chat.submission.failed": "Error al enviar",
  "chat.submission.unknown": "Entrega sin confirmar",
  "chat.submission.stopPreviousAndRetry": "Detener el agente anterior y reintentar",
  "chat.submission.check": "Comprobar estado",
  "common.retry": "Reintentar", // Retry
  "common.experimental": "Experimental",
  "common.refresh": "Actualizar", // Refresh
  "common.loading": "Cargando…", // Loading…
  "common.prev": "Anterior", // Previous
  "common.next": "Siguiente", // Next
  "common.on": "Sí", // On
  "common.off": "No", // Off
  "common.gotIt": "Entendido", // Got it
  "common.rename": "Renombrar", // Rename
  "common.edit": "Editar", // Edit
  "common.open": "Abrir", // Open
  "common.session": "Sesión", // Session

  // ── Session types and status ──
  "kind.terminal": "Terminal", // Terminal
  "kind.browser": "Navegador", // Browser
  "status.idle": "Inactivo", // Idle
  "status.running": "En ejecución", // Running
  "status.exited": "Finalizado", // Exited
  "status.error": "Error", // Error
  "status.working": "Procesando", // Working
  "status.asking": "Requiere confirmación", // Needs confirmation
  "status.waiting": "Visto", // Viewed
  "status.awaitingParent": "Esperando a la sesión padre", // Waiting for parent session
  "status.awaitingChildren": "Esperando a las sesiones hijas", // Waiting for child sessions
  "status.reported": "Informado",
  "status.background": "Tareas en segundo plano activas", // Background tasks running
  "status.unavailable": "Estado no disponible",
  "indicator.unread": "No leído · por revisar", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `Compilado el ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `Versiones no coinciden: frontend v${frontend} ≠ backend v${backend}: recompila o redespliega sincronizado.`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `Recarga en caliente a las ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) =>
    `Seguir al sistema (actualmente ${resolved})`, // Follow system (currently {resolved})
  "titlebar.themeDark": "Oscuro", // Dark
  "titlebar.themeClassicDark": "Oscuro clásico", // Classic Dark
  "titlebar.themeLight": "Claro", // Light
  "titlebar.browser": "Navegador integrado", // Built-in Browser
  "titlebar.remoteAccess": "Acceso remoto (navegador)", // Remote Access (Browser)
  "titlebar.connectRemote": "Conectar a servidor remoto", // Connect to Remote Server
  "titlebar.mirrored": "Reflejado", // Mirrored
  "titlebar.mirroredHint":
    "La duplicación está activada: las pestañas, las divisiones y la sesión activa siguen al anfitrión. El interruptor está en el anfitrión.", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `Reflejado por ${n}`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `${n} cliente${n === 1 ? "" : "s"} remoto${n === 1 ? " está conectado" : "s están conectados"}. Las pestañas, las divisiones y la sesión activa se comparten, y cualquiera de los dos lados puede reorganizarlas.`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "Clientes conectados", // Attached clients
  "titlebar.clientUnnamed": "Cliente sin nombre", // Unnamed client
  "titlebar.clientSince": (time: string) => `desde ${time}`, // since {time}
  "titlebar.feedback": "Comentarios", // Feedback
  "titlebar.share": "Compartir", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "Archivo", // File
  "menubar.terminal": "Terminal",
  "menubar.help": "Ayuda", // Help
  "menubar.newTerminal": "Nuevo terminal", // New Terminal
  "menubar.visitWebsite": "Visitar el sitio web", // Visit Website
  "menubar.sendFeedback": "Enviar comentarios", // Send Feedback
  "menubar.clearBadges": "Borrar indicadores de notificación", // Clear Notification Badges
  "share.title": "Compartir VelaTerm", // Share VelaTerm
  "share.subtitle":
    "Somos el pequeño equipo que está detrás de VelaTerm. Si te gusta, comparte VelaTerm con otras personas. Ayudarnos a que más gente nos conozca significa muchísimo para nuestro equipo. ¡Gracias por tu apoyo! ❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "Copiar enlace", // Copy link
  "share.openLinkFailed": "No se pudo abrir este enlace. Haga clic derecho sobre él para copiar la dirección.", // Could not open this link…
  "share.copied": "¡Copiado!", // Copied!
  "share.wechatMoments": "Momentos de WeChat",
  "share.weibo": "Weibo",
  "share.xiaohongshu": "Xiaohongshu",
  "share.xiaohongshuAction":
    "Copiar el texto y el enlace, y abrir el Centro de creadores de Xiaohongshu",
  "share.wechatQrTitle": "Compartir en Momentos de WeChat",
  "share.wechatQrHint":
    "Escanea el código con WeChat, abre el enlace y elige compartirlo en Momentos.",
  "share.backToPlatforms": "Volver a las opciones para compartir",
  "titlebar.appearance": "Apariencia", // Appearance
  "titlebar.showLeft": "Mostrar barra lateral", // Show sidebar
  "titlebar.hideLeft": "Ocultar barra lateral", // Hide sidebar
  "titlebar.showRight": "Mostrar panel de info", // Show info panel
  "titlebar.hideRight": "Ocultar panel de info", // Hide info panel
  "titlebar.searchPlaceholder": "Buscar sesiones, contenido y conocimiento…",
  "titlebar.searchTitle": (shortcut: string) => `Buscar sesiones, contenido y conocimiento (${shortcut})`,
  "titlebar.remoteConnectionTitle": "Conexión remota", // Remote connection
  "titlebar.remoteHostLabel": "Servidor", // Host
  "titlebar.remoteBuildLabel": "Versión", // Version
  "titlebar.remoteMirrorLabel": "Reflejo", // Mirroring
  "titlebar.remoteMirrorOn": "Activo", // Active
  "titlebar.remoteMirrorOff": "Desactivado", // Off
  "titlebar.copyAddress": "Copiar dirección", // Copy address
  "titlebar.addressCopied": "Copiado", // Copied
  "titlebar.winMinimize": "Minimizar", // Minimize
  "titlebar.winMaximize": "Maximizar", // Maximize
  "titlebar.winRestore": "Restaurar", // Restore
  "titlebar.winClose": "Cerrar", // Close

  // ── Settings ──
  "settings.title": "Ajustes", // Settings
  "settings.catTerminal": "Terminal", // Terminal
  "settings.catBehavior": "Comportamiento", // Behavior
  "settings.catAgents": "Agentes", // Agents
  "settings.catPlugins": "Complementos",
  "settings.agentDefaultsTitle": "Valores predeterminados de nuevas sesiones",
  "settings.referSummaryTitle": "Contexto de referencias de sesión",
  "settings.referSummaryMode": "Modo de contexto",
  "settings.referSummaryFull": "Transcripción completa",
  "settings.referSummaryFirst": "Resumir primero",
  "settings.referSummaryAgent": "Agente de resumen",
  "settings.referSummaryHint":
    "De forma predeterminada, vrefer --ask envía la transcripción completa al agente que responde. «Resumir primero» la comprime con el único agente, modelo y nivel de razonamiento elegidos aquí; la respuesta final también recibe fragmentos relevantes del texto original.",
  "settings.permDefault": "Predeterminado", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `Inicia con ${flag}. Omite todas las confirmaciones de permiso — usar con cuidado.`, // YOLO flag hint
  "settings.permViaEnvHint":
    "Omite todas las confirmaciones de permiso mediante inyección de configuración (sin flag CLI). Se aplica al iniciar la sesión.",
  "settings.permViaAnswerHint":
    "Aprueba todas las solicitudes de permiso en la vista de conversación, incluidos los comandos que van más allá del espacio de trabajo. Úsalo con cuidado.",
  "settings.catGeneral": "General", // General
  "settings.cliLabel": "Comando de shell",
  "settings.cliInstall": "Instalar el comando ‘vela’",
  "settings.cliUninstall": "Desinstalar el comando ‘vela’",
  "settings.cliInstalledAt": (path: string) => `Instalado en ${path}`,
  "settings.cliConflict": (path: string) =>
    `Ya existe otro comando ‘vela’ en ${path}. VelaTerm no lo sobrescribirá.`,
  "settings.cliHint":
    "Añade `vela <ruta-del-proyecto>` al PATH, como el comando `code` de VS Code.",
  "settings.agentArgsHint":
    "Argumentos de inicio predeterminados aplicados a las nuevas sesiones de cada tipo de agente. Los argumentos por sesión definidos al crear o editar tienen prioridad. Dejar vacío para ninguno.", // Agent default launch args hint
  "settings.agentPathLabel": "Ruta del ejecutable (opcional)", // Executable path (optional)
  "settings.agentPathPlaceholder":
    "p. ej. ~/.local/bin/claude — vacío = buscar en PATH", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "Si se define, las sesiones de este tipo se inician con esta ruta completa en lugar de buscar el comando en el PATH. Útil cuando el agente está instalado pero no en el PATH del shell. Se rellena automáticamente tras una instalación con un clic si se detecta la ubicación.", // Agent executable path hint
  "settings.agentDefaultView": "Vista predeterminada", // Default view
  "settings.agentDefaultViewHint":
    "Vista en la que se abren las sesiones nuevas de este agente. Las sesiones existentes conservan la vista con la que se crearon.", // Agent default view hint
  "settings.agentShowInMenu": "Mostrar en el menú +",
  "settings.agentShowInMenuHint":
    "Incluir este agente en el menú de nueva sesión de la barra lateral. Al ocultarlo, las sesiones existentes siguen visibles y funcionan con normalidad.",
  "envVars.label": "Variables de entorno (opcional)",
  "envVars.keyPlaceholder": "NOMBRE_VARIABLE",
  "envVars.valuePlaceholder": "Valor (vacío para desactivar herencia)",
  "envVars.add": "Añadir variable",
  "envVars.remove": "Eliminar variable",
  "envVars.hint":
    "Se aplica al iniciar este agente o sesión (por ejemplo, ANTHROPIC_BASE_URL u OPENAI_BASE_URL para una pasarela de IA local). Dejar el valor vacío anula cualquier variable heredada del shell.",
  "envVars.invalidKey": (k: string) => `Nombre de variable no válido: ${k}`,
  "envVars.protectedKey": (k: string) => `${k} es gestionada por VelaTerm y no puede sobrescribirse.`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "Las conversaciones de DeepSeek se ejecutan mediante OpenCode. Introduce aquí la dirección y la clave de la API para usar el mismo inicio de sesión en todas las conversaciones.",
  "settings.deepseekBaseUrl": "Dirección de la API",
  "settings.deepseekEndpointHint":
    "Si dejas la dirección vacía, se usa el endpoint oficial. Los cambios se aplican desde el siguiente mensaje.",
  "settings.deepseekApiKey": "Clave de API",
  "settings.deepseekKeySaved": "Guardada (déjala vacía para conservarla)",
  "settings.deepseekKeyPlaceholder": "Introduce tu clave de API de DeepSeek",
  "settings.deepseekRemoveKey": "Eliminar clave",
  "settings.deepseekSaved": "Guardado.",
  "settings.deepseekInvalid": "Introduce una dirección de API http(s) válida y una clave de API de una sola línea.",
  "settings.deepseekLocalOnly": "Estas credenciales se guardan en el equipo anfitrión, por lo que solo se pueden cambiar allí.",
  "settings.appearance": "Apariencia", // Appearance
  "settings.darkTheme": "Tema oscuro", // Dark theme
  "settings.lightTheme": "Tema claro", // Light theme
  "settings.themeClassic": "Clásico", // Classic
  "settings.accent": "Acento", // Accent
  "settings.darkAccent": "Acento oscuro", // Dark accent
  "settings.lightAccent": "Acento claro", // Light accent
  "settings.accentGreen": "Verde", // Green
  "settings.accentBlue": "Azul", // Blue
  "settings.accentAmber": "Ámbar", // Amber
  "settings.accentViolet": "Violeta", // Violet
  "settings.accentAuto": "Seguir al tema", // Follow theme
  "settings.density": "Densidad", // Density
  "settings.densityCompact": "Compacta", // Compact
  "settings.densityRegular": "Normal", // Regular
  "settings.densityComfy": "Amplia", // Comfy
  "settings.pane": "Paneles", // Panes
  "settings.paneFlush": "Sin borde", // Flush
  "settings.paneCard": "Tarjeta", // Card
  "settings.divider": "Divisor", // Divider
  "settings.dividerSubtle": "Sutil", // Subtle
  "settings.dividerVisible": "Visible", // Visible
  "settings.nav": "Barra lateral", // Sidebar
  "settings.navTree": "Árbol", // Tree
  "settings.navCompact": "Compacta", // Compact
  "settings.tabs": "Pestañas", // Tabs
  "settings.tabsHint": "«Única» reutiliza la misma pestaña para cada sesión que abres y mantiene las demás en segundo plano. «Múltiples» da a cada sesión su propia pestaña.", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "Incorporación dinámica al filtro de estado",
  "settings.dynamicStatusFilterHint": "Un filtro de estado conserva las sesiones que coincidían al aplicarlo. Al activarlo, también se añaden las que empiecen a coincidir después. Las sesiones nunca se quitan al cambiar de estado.", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "Única", // Single
  "settings.tabMulti": "Múltiples", // Multi
  "settings.maxLiveTabs": "Background limit", // Background limit
  "settings.maxLiveTabsHint": "Cuántas sesiones siguen ejecutándose en segundo plano en modo de pestaña única. Superado el límite se cierra la sesión inactiva más antigua; se conservan las que trabajan, esperan una respuesta tuya o tienen una notificación sin leer.", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "Shell predeterminada", // Default shell
  "settings.gitbashMinimalHint": "La versión mínima integrada de Git Bash no incluye git, ssh ni curl. Descarga el paquete completo para habilitarlos.",
  "settings.spawnConfirm": "Confirm before spawn", // Confirm before spawn
  "settings.spawnConfirmHint": "Se aplica a las sesiones que un agente deriva con vspawn, no a las pestañas que abres tú. Activado, puedes revisar y editar el prompt antes de que la sesión arranque.", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "Confirmar antes de crear PR",
  "settings.prConfirmBeforeCreateHint": "Activado, la creación automática abre una vista previa con el título y la descripción redactados por IA antes de enviar. Desactivado, crea la solicitud directamente.",
  "settings.usageAuto": "Usage auto-refresh", // Usage auto-refresh
  "settings.usageRefresh": "Usage refresh", // Usage refresh
  "settings.autoContinue": "Continuar tras el restablecimiento", // Continue after limit resets
  "settings.autoContinueHint": "Cuando un límite de uso de 5 horas o semanal detiene a Claude o Codex, la tarea continúa automáticamente después de que se restablezca el límite.", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "Limpiar imágenes pegadas automáticamente",
  "settings.cleanImagesHint":
    "Las imágenes pegadas o arrastradas a la terminal se guardan primero como archivos temporales (la ruta se envía al agente). Si está activado, los archivos temporales de esta sesión se eliminan al salir, y los restos de más de 24 h se limpian al iniciar. Las imágenes de los documentos no se tocan.",
  "settings.cleanImagesNow": "Limpiar ahora",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `${n} imágenes temporales limpiadas (${size} liberados).`,
  "settings.cleanImagesEmpty": "No hay imágenes temporales que limpiar.",
  "settings.imagePasteMode": "Pegar imagen",
  "settings.imagePasteUpload": "Pegar ruta de archivo",
  "settings.imagePasteAgent": "Pegado nativo",
  "settings.imagePasteHint":
    "Elige qué se inserta al pegar una imagen (solo escritorio local). Pegar ruta de archivo: guarda la imagen temporalmente e inserta su ruta en Claude o Codex. Pegado nativo: deja que Claude o Codex lea el portapapeles del sistema y muestre su propio marcador de imagen.",
  "settings.imagePasteRemoteHint":
    "Las sesiones remotas siempre pegan la ruta del archivo para que el agente pueda leer la imagen en su equipo. El pegado nativo solo está disponible en el escritorio local.",
  "spawn.title": "Iniciar sesión secundaria",
  "spawn.fromSession": "Sesión solicitante",
  "spawn.promptLabel": "Instrucciones de la tarea",
  "spawn.agentLabel": "Tipo de sesión",
  "spawn.worktreeLabel": "Worktree independiente",
  "spawn.modelLabel": "Modelo",
  "spawn.effortLabel": "Esfuerzo de razonamiento",
  "spawn.modelDefault": "Valor predeterminado del agente",
  "spawn.modelLoading": "Cargando modelos…",
  "spawn.modelListUnavailable": "Lista no disponible. Puede introducir un identificador.",
  "spawn.launch": "Iniciar sesión",
  "spawn.remaining": (n: number) => `${n} solicitudes más por revisar`,
  "spawn.notifyTitle": "Sesión secundaria pendiente de confirmación",
  "spawn.requestUnavailable": "Esta solicitud no tiene identificador. Vuelva a conectarse para recuperarla antes de responder.",
  "spawn.deliveryUncertain": "Es posible que la tarea inicial ya se haya enviado. Abra la sesión existente para comprobar su estado antes de continuar. No se reenviará automáticamente.",
  "spawn.confirmedChoices": "El inicio ya se ha confirmado. Al reintentar, se usarán la misma sesión y la misma configuración de inicio.",
  "orch.title": "Iniciar varias sesiones",
  "orch.notifyTitle": "Inicio de sesiones pendiente de confirmación",
  "orch.coordinatorName": "Estado de las sesiones",
  "orch.sharedSettings": "Configuración común",
  "orch.agentLabel": "Agente",
  "orch.modelLabel": "Modelo",
  "orch.effortLabel": "Esfuerzo de razonamiento",
  "orch.nameLabel": "Nombre de la sesión",
  "orch.promptLabel": "Instrucciones de la tarea",
  "orch.worktreeLabel": "Worktree de Git",
  "orch.worktreeNone": "Directorio actual",
  "orch.worktreeShared": "Worktree compartido",
  "orch.worktreeEach": "Un worktree por sesión",
  "orch.follow": "Usar configuración común",
  "orch.overridden": "Configuración individual",
  "orch.remove": "Quitar tarea",
  "orch.launch": (n: number) => `Iniciar ${n} sesiones`,
  "orch.modelPlaceholder": "Valor predeterminado del agente",
  "orch.effortPlaceholder": "Valor predeterminado del agente",
  "launch.terminalHint": "Un terminal normal abre el directorio de trabajo. No ejecuta automáticamente las instrucciones de la tarea.",
  "launch.optionsError": "No se pudieron cargar las opciones. Vuelva a intentarlo antes de iniciar.",
  "launch.singleIntro": "Revise la tarea y la configuración antes de iniciar una sesión secundaria.",
  "launch.taskHint": "Estas instrucciones serán el primer mensaje de la sesión secundaria.",
  "launch.runtime": "Configuración de ejecución",
  "launch.directory": "Directorio de trabajo",
  "launch.directoryCurrentHint": "Las sesiones modifican archivos en el directorio original.",
  "launch.directorySharedHint": "Todas las sesiones usan un mismo directorio nuevo y una misma rama.",
  "launch.directoryEachHint": "Cada sesión dispone de su propio directorio y su propia rama.",
  "launch.worktreeHint": "Los worktrees parten del commit actual, sin cambios pendientes de commit. Si no se pueden crear, se usa el directorio original.",
  "launch.singleResult": "La sesión secundaria aparecerá bajo su sesión principal en la barra lateral.",
  "launch.startError": "No se pudo iniciar. Revise la configuración y vuelva a intentarlo.",
  "launch.starting": "Iniciando…",
  "launch.batchIntro": "Revise la configuración común y seleccione cada tarea para editar sus instrucciones.",
  "launch.sessionCount": (n: number) => `Sesiones: ${n}`,
  "launch.batchName": "Nombre del grupo de tareas",
  "launch.sharedHint": "Se aplica a las sesiones sin configuración individual.",
  "launch.tasks": "Tareas",
  "launch.incomplete": "Faltan datos",
  "launch.undoRemove": "Deshacer eliminación",
  "launch.taskNumber": (n: number) => `Tarea ${n}`,
  "launch.taskSettings": "Configuración de esta sesión",
  "launch.taskAgent": "Agente de esta sesión",
  "launch.sharedDirectoryLocked": "Todas las sesiones de este grupo usan un mismo worktree.",
  "launch.resetSettings": "Restaurar configuración común",
  "launch.monitorHint": "El terminal «Estado de las sesiones» mostrará qué sesiones están trabajando o esperando una entrada. No indica el porcentaje de finalización de las tareas.",
  "launch.taskIncomplete": (n: number) => `Complete el nombre y las instrucciones de la tarea ${n}.`,
  "launch.batchResult": "Cada tarea se inicia en una sesión interactiva independiente.",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "Ver cambios…",
  "changes.title": "Cambios",
  "changes.loading": "Cargando…",
  "changes.loadingDiff": "Cargando diff…",
  "changes.noChanges": "Sin cambios",
  "changes.unchangedLines": "Mostrar $ líneas sin cambios",
  "changes.refresh": "Actualizar",
  "changes.openFile": "Abrir archivo",
  "changes.notRepo": "No es un repositorio git",
  "changes.selectFile": "Selecciona un archivo",
  "changes.binary": "Archivo binario: diff por línea no disponible",
  "changes.commitTitle": (hash: string) => `Commit ${hash}`,

  "git.staged": "Preparado",
  "git.changes": "Cambios",
  "git.untracked": "Archivos sin seguimiento",
  "git.committed": "Historial de commits",
  "git.conflicts": "Conflictos",
  "git.conflictNotice": "Resuelva los conflictos antes de crear un commit.",
  "git.filterFiles": "Filtrar por nombre de archivo o ruta",
  "git.noMatchingFiles": "No hay archivos coincidentes",
  "changes.compareAll": "HEAD → Árbol de trabajo",
  "changes.compareStaged": "HEAD → Índice",
  "changes.compareUnstaged": "Índice → Árbol de trabajo",
  "changes.compareCommit": "Antes del commit → Después del commit",
  "changes.compareBranch": (base: string) => `Base de fusión con ${base} → HEAD`,
  "changes.ignoreWhitespace": "Ignorar espacios en blanco",
  "changes.collapseUnchanged": "Contraer líneas sin cambios",
  "changes.tooLarge": "Este archivo supera el límite de vista previa de 2 MiB.",
  "changes.review.addLine": (range: string) => `Comentar en ${range}`,
  "changes.review.addFile": "Añadir comentario",
  "changes.review.gutterHint": (line: number) => `Añadir comentario de revisión en la línea ${line}`,
  "changes.review.sideOriginal": "Original",
  "changes.review.sideModified": "Modificado",
  "changes.review.fieldLabel": "Comentario de revisión",
  "changes.review.placeholder": "Escribe indicaciones para el agente (Intro para guardar, Mayús+Intro para nueva línea)…",
  "changes.review.save": "Guardar comentario",
  "changes.review.cancel": "Cancelar",
  "changes.review.edit": "Editar",
  "changes.review.remove": "Eliminar",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "1 comentario de revisión" : `${count} comentarios de revisión en ${files} archivos`,
  "changes.review.showList": "Lista de comentarios",
  "changes.review.hideList": "Ocultar lista",
  "changes.review.clearAll": "Borrar todo",
  "changes.review.targetAgent": "Sesión de destino",
  "changes.review.sendTo": (agent: string) => `Enviar a ${agent}`,
  "changes.review.pasteTo": (agent: string) => `Pegar en ${agent}`,
  "changes.review.sending": "Enviando…",
  "changes.review.copy": "Copiar revisión",
  "changes.review.copied": "Copiado",
  "changes.review.noAgent": "Abre o inicia una sesión de agente en este repositorio para enviar comentarios directamente.",
  "changes.review.promptHeader": "Por favor, aplica los siguientes comentarios de revisión de código sobre los cambios actuales:",
  "changes.review.promptComment": "Comentario:",
  "git.fileStatus.modified": "Modificado",
  "git.fileStatus.added": "Añadido",
  "git.fileStatus.deleted": "Eliminado",
  "git.fileStatus.renamed": "Renombrado",
  "git.fileStatus.untracked": "Sin seguimiento",
  "git.fileStatus.conflicted": "En conflicto",
  "git.changedFiles": (n: number) => `Archivos modificados: ${n}`,
  "git.changedFilesOver": (n: number) => `Archivos modificados: más de ${n}`,
  "git.tooManyChanges": (n: number) => `Hay demasiados cambios para mostrarlos todos. Se muestran los primeros ${n}, sin recuento de líneas.`,
  "git.ignoreSuggestion": (folder: string) => `Muchos de estos archivos están en ${folder}/.`,
  "git.addToGitignore": "Añadir a .gitignore",
  "git.stage": "Preparar",
  "git.unstage": "Quitar de preparado",
  "git.stageAll": "Preparar todo",
  "git.unstageAll": "Quitar todo",
  "git.discard": "Descartar",
  "git.deleteFile": "Eliminar",
  "git.viewAll": "Ver todo",
  "git.detached": "(desacoplado)",
  "git.repository": "Repositorio",
  "git.commitPlaceholder": "Mensaje del commit",
  "git.amend": "Enmendar el último commit",
  "git.amendCommit": "Enmendar commit",
  "git.commitCount": (n: number) =>
    n === 1 ? "Confirmar 1 archivo" : `Confirmar ${n} archivos`,
  "git.commitNoFiles": "Este commit no cambia archivos",
  "git.noCommits": "Aún no hay commits",
  "git.loadMore": "Cargar más",
  "git.upstreamTitle": (u: string) => `Rama upstream: ${u}`,
  "git.fetch": "Fetch",
  "git.pull": "Pull",
  "git.pullTitle": (u: string) => `Traer cambios de ${u} (solo avance rápido)`,
  "git.pullRebase": "Pull (rebase)",
  "git.pullMerge": "Pull (fusión)",
  "git.divergedHint": "Su rama y su rama upstream tienen commits nuevos. Elija cómo combinarlas:",
  "git.branchChanges": "Commits de esta rama",
  "git.compareBase": "Comparada con",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `${ahead} commits desde que se separó de ${base}; ${base} tiene ${behind} commits nuevos`,
  "git.noBranchChanges": "No hay cambios de archivos desde que esta rama se separó de la base",
  "git.pr.open": "Crear pull request",
  "git.pr.opening": "Creando…",
  "git.pr.formTitle": "Crear un pull request en Gitea",
  "git.pr.formDescription": (branch: string, base: string) => `Envía ${branch} a origin y crea un pull request hacia ${base}.`,
  "git.pr.titleField": "Título",
  "git.pr.bodyField": "Descripción",
  "git.pr.noToken": "Añada un token de Gitea en Configuración para crear pull requests desde aquí.",
  "git.pr.unreachable": "No se puede contactar con el servidor de Gitea en este momento.",
  "git.pr.opened": "Pull request creado",
  "git.pr.openMr": "Crear merge request",
  "git.pr.openedMr": "Merge request creada",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "Crear una merge request en GitLab"
      : provider === "github"
        ? "Crear un pull request en GitHub"
        : "Crear un pull request en Gitea",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `Envía ${branch} a origin y crea una merge request hacia ${base}.`,
  "git.pr.draftField": "Crear como borrador",
  "git.pr.noGhCli": "Instala GitHub CLI (gh) para crear pull requests desde aquí.",
  "git.pr.noGhAuth": "Ejecuta gh auth login en una terminal para conectar GitHub.",
  "git.pr.noGlabCli": "Instala GitLab CLI (glab) para crear merge requests desde aquí.",
  "git.pr.noGlabAuth": "Ejecuta glab auth login en una terminal para conectar GitLab.",
  "git.pr.state.open": "Abierto",
  "git.pr.state.draft": "Borrador",
  "git.pr.state.merged": "Fusionado",
  "git.pr.state.closed": "Cerrado",
  "git.pr.checks.passing": "Comprobaciones correctas",
  "git.pr.checks.failing": "Comprobaciones fallidas",
  "git.pr.checks.pending": "Comprobaciones en curso",
  "git.pr.refreshStatus": "Actualizar estado",
  "git.pr.cleanupWorktree": "Limpiar worktree…",
  "git.pr.cleanupTitle": "Limpiar worktree fusionado",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `La rama ${branch} se ha fusionado. ¿Eliminar el worktree ${path}?`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `Eliminar la rama local ${branch}`,
  "git.pr.cleanupArchiveSession": "Archivar esta sesión",
  "git.pr.cleanupArchiveHint": "Desmarca esta opción para mantener la sesión en el directorio principal del repositorio.",
  "git.pr.cleanupForce": "Forzar la eliminación de cambios sin confirmar",
  "git.pr.cleanupSubmit": "Limpiar",
  "git.pr.cleanupSubmitting": "Limpiando…",
  "git.pr.baseField": "Rama base",
  "git.pr.generateAi": "Generar con IA",
  "git.pr.generating": "Generando…",
  "git.pr.autoCreate": "Crear PR",
  "git.pr.autoCreateMr": "Crear MR",
  "git.pr.autoCreateTitle": "Prepara cambios, hace commit y push, redacta el contenido con IA y te permite revisarlo antes de abrir la pull request",
  "git.pr.autoCreateMrTitle": "Prepara cambios, hace commit y push, redacta el contenido con IA y te permite revisarlo antes de abrir la merge request",
  "git.pr.autoCreateDirectTitle": "Prepara cambios, hace commit y push, redacta el contenido con IA y abre la pull request directamente",
  "git.pr.autoCreateDirectMrTitle": "Prepara cambios, hace commit y push, redacta el contenido con IA y abre la merge request directamente",
  "git.pr.step.pull": "Actualizando rama…",
  "git.pr.step.stage": "Preparando cambios…",
  "git.pr.step.commitMessage": "Redactando mensaje de commit…",
  "git.pr.step.commit": "Confirmando cambios…",
  "git.pr.step.push": "Subiendo rama…",
  "git.pr.step.draftPr": "Redactando detalles del PR…",
  "git.pr.step.creating": "Abriendo pull request…",
  "git.pr.autoBranchChanged": "La rama activa cambió durante la preparación. Inténtalo de nuevo.",
  "git.pr.autoOperationInProgress": "Termina o cancela la operación de Git en curso antes de crear una pull request.",
  "git.pr.autoConflicts": "Resuelve los conflictos de fusión antes de crear una pull request.",
  "git.pr.autoDiverged": "Esta rama ha divergido del remoto. Haz pull o rebase antes de crear una pull request.",
  "git.pr.autoEmptyCommitMessage": "No se pudo generar un mensaje de commit. Escribe uno manualmente e inténtalo de nuevo.",
  "git.pr.autoNoCommits": "No hay commits nuevos en esta rama respecto a la rama base.",
  "git.push": "Push",
  "git.pushTitle": (u: string) => `Enviar commits a ${u}`,
  "git.publish": "Publicar rama",
  "git.publishTitle": "Envía esta rama al remoto y empieza a seguirla",
  "git.forcePush": "Push forzado…",
  "git.forcePushAction": "Push forzado",
  "git.forcePushConfirm": (u: string) => `¿Reemplazar ${u} con su rama local? El push forzado se detiene si el remoto tiene commits que aún no se han obtenido aquí.`,
  "git.moreActions": "Más acciones de Git",
  "git.running.fetch": "Obteniendo cambios…",
  "git.running.pull": "Haciendo pull…",
  "git.running.push": "Haciendo push…",
  "git.running.publish": "Publicando…",
  "git.operation.merge": "Fusión en curso",
  "git.operation.rebase": "Rebase en curso",
  "git.operation.cherry-pick": "Cherry-pick en curso",
  "git.operation.revert": "Revert en curso",
  "git.operationHint": (n: number) => n === 1 ? "Resuelva el archivo en conflicto, prepárelo y luego continúe." : `Resuelva los ${n} archivos en conflicto, prepárelos y luego continúe.`,
  "git.operationReady": "Todos los conflictos están resueltos. Continúe para terminar o anule la operación para deshacerla.",
  "git.continue": "Continuar",
  "git.abort": "Anular",
  "git.abortConfirm": "¿Anular y volver al estado anterior a la operación? Se perderán los conflictos resueltos hasta ahora.",
  "git.amendTarget": (hash: string, subject: string) => `Enmienda ${hash}: ${subject}`,
  "git.amendUnavailable": "Aún no hay ningún commit que enmendar",
  "git.conflictKind.both-modified": "Modificado en ambos lados",
  "git.conflictKind.both-added": "Añadido en ambos lados",
  "git.conflictKind.both-deleted": "Eliminado en ambos lados",
  "git.conflictKind.added-by-us": "Añadido por nosotros",
  "git.conflictKind.added-by-them": "Añadido por ellos",
  "git.conflictKind.deleted-by-us": "Eliminado por nosotros",
  "git.conflictKind.deleted-by-them": "Eliminado por ellos",
  "git.markResolved": "Marcar como resuelto",
  "git.openChanges": "Abrir cambios",
  "git.discardAll": "Descartar todos los cambios",
  "git.deleteAll": "Eliminar todos los archivos sin seguimiento",
  "git.discardConfirm": (n: number) => n === 1 ? "¿Descartar los cambios de 1 archivo? Esta acción no se puede deshacer." : `¿Descartar los cambios de ${n} archivos? Esta acción no se puede deshacer.`,
  "git.deleteConfirm": (n: number) => n === 1 ? "¿Eliminar 1 archivo sin seguimiento? Esta acción no se puede deshacer." : `¿Eliminar ${n} archivos sin seguimiento? Esta acción no se puede deshacer.`,
  "git.selectedCount": (n: number) => n === 1 ? "1 seleccionado" : `${n} seleccionados`,
  "git.clearSelection": "Borrar selección",
  "git.viewAsTree": "Ver como árbol",
  "git.viewAsList": "Ver como lista",
  "git.copyCommitHash": "Copiar hash del commit",
  "git.copyCommitMessage": "Copiar mensaje del commit",
  "git.ask.resolve": (agent: string) => `Pedir a ${agent} que lo resuelva`,
  "git.ask.resolvePrompt": (files: string) => `Resuelve los conflictos de Git en estos archivos conservando la intención de ambos lados y luego prepara cada archivo resuelto con git add. No hagas commit ni continúes o anules la fusión, el rebase o el cherry-pick; revisaré el resultado y lo terminaré yo.\n\n${files}`,
  "git.ask.fix": (agent: string) => `Pedir a ${agent} que lo corrija`,
  "git.ask.fixPrompt": (error: string) => `Un comando de Git ejecutado desde el panel de Git falló con este error:\n\n${error}\n\nAverigua la causa y corrígela si es seguro hacerlo. Pregúntame antes de hacer un push forzado, reescribir el historial o descartar cambios.`,
  "git.ask.commit": (agent: string) => `Pedir a ${agent} que escriba el mensaje y haga commit de los cambios preparados`,
  "git.ask.commitPrompt": "Revisa los cambios preparados (git diff --cached) y haz commit de ellos con un mensaje claro y conciso que siga las convenciones de este repositorio. Haz commit solo de lo preparado; no prepares, quites de la preparación ni edites ningún archivo.",
  "git.ask.explain": (agent: string) => `Pedir a ${agent} que lo explique`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `Explica qué cambia el commit ${hash} («${subject}») y por qué, usando git show ${hash}. No modifiques nada.`,
  "git.ask.session.resolve": "Resolver conflictos",
  "git.ask.session.fix": "Corregir error de Git",
  "git.ask.session.commit": "Hacer commit de los cambios",
  "git.ask.session.explain": (hash: string) => `Explicar ${hash}`,
  "tree.merge": "Fusionar…",
  "tree.copyWorktreePath": "Copiar ruta del worktree",
  "tree.openWorktreeDir": "Abrir carpeta del worktree",
  "tree.deleteWorktreeMenu": "Eliminar worktree…",
  "tree.deleteWorktreeTitle": "Delete worktree", // TODO translate
  "tree.deleteWorktreeBody":
    "Choose a worktree to remove. This deletes its working directory from disk.", // TODO translate
  "tree.deleteWorktreePlaceholder": "Select a worktree…", // TODO translate
  "tree.deleteWorktreeForce": "Force delete (discard uncommitted changes)", // TODO translate
  "tree.convertToNormalSession": "Convert to normal session", // TODO translate
  "tree.moveGroupToWorktree": "Mover a un worktree…",
  "tree.convertToNormalGroup": "Convert to normal group", // TODO translate
  "merge.title": "Merge branches", // TODO translate
  "merge.desc":
    "Pick a source and a target branch; the source merges into the target.", // TODO translate
  "merge.notRepo": "This session's directory is not a git repository.", // TODO translate
  "merge.loadingBranches": "Loading branches…", // TODO translate
  "merge.loadingDiff": "Loading diff…", // TODO translate
  "merge.sourceLabel": "Source branch", // TODO translate
  "merge.targetLabel": "Target branch", // TODO translate
  "merge.selectBranch": "Select a branch…", // TODO translate
  "merge.swap": "Swap direction", // TODO translate
  "merge.pickHint":
    "Pick both branches to preview the changes this merge brings in.", // TODO translate
  "merge.changes": (target: string) => `Changes brought into "${target}"`, // TODO translate
  "merge.noChanges": "No file changes.", // TODO translate
  "merge.sameBranch": "Source and target are the same branch.", // TODO translate
  "merge.branchGone": "A selected branch no longer exists. Pick again.", // TODO translate
  "merge.upToDate":
    "The target branch already contains the source branch. Nothing to merge.", // TODO translate
  "merge.targetNotCheckedOut": (target: string) =>
    `Target branch "${target}" isn't checked out in any worktree, so a local merge can't run. Check it out first.`, // TODO translate
  "merge.targetDirty":
    "The target branch's working tree has uncommitted changes; the merge may be blocked.", // TODO translate
  "merge.sourceDirtyNote":
    "The source branch's working tree has uncommitted changes; they will be committed first.", // TODO translate
  "merge.commitMsgLabel": "Commit message", // TODO translate
  "merge.commitMsgPlaceholder":
    "Describe this change (used as the commit message)", // TODO translate
  "merge.apply": "Merge", // TODO translate
  "merge.commitAndApply": "Commit & merge", // TODO translate
  "merge.working": "Merging…", // TODO translate
  "merge.doneMsg": (source: string, target: string) =>
    `Merged "${source}" into "${target}".`, // TODO translate
  "merge.conflictMsg": (target: string) =>
    `Merge has conflicts. Resolve them in the terminal of "${target}"'s worktree, then commit:`, // TODO translate
  "merge.close": "Close", // TODO translate
  "gitea.title": "Gitea integration", // TODO translate
  "gitea.desc":
    "Configure a Gitea server to land worktrees by opening a pull request. The token is stored in your system keychain.", // TODO translate
  "gitea.baseUrl": "Base URL", // TODO translate
  "gitea.token": "Access token", // TODO translate
  "gitea.tokenSet": "Saved (leave blank to keep)", // TODO translate
  "gitea.tokenPlaceholder": "Personal access token", // TODO translate
  "gitea.test": "Test connection", // TODO translate
  "gitea.saved": "Saved.", // TODO translate
  "settings.renderer": "Renderizador del terminal", // Terminal renderer
  "settings.redrawOnReveal": "Redibujar al cambiar de pestaña", // Redraw on tab switch
  "settings.catAdvanced": "Avanzado", // Advanced
  "settings.outputScheduler": "Salida con prioridad en primer plano", // Foreground-priority output
  "settings.inputLatencyLog": "Registrar la latencia de escritura", // Input latency log
  "settings.inputLatencyThreshold": "Umbral de registro", // Logging threshold
  "settings.inputLatencyLogHint":
    "Desactivado por defecto. Si se activa, las pulsaciones en la vista de conversación cuyo texto tarda más que el umbral en aparecer se guardan en el registro de diagnóstico. Solo se guardan los tiempos, nunca lo que escribe.", // Input latency log hint
  "settings.recordSessions": "Registrar registros de sesión", // Record session logs
  "settings.recordSessionsHint":
    "Desactivado por defecto. Si se activa, la salida del terminal se guarda en un archivo de registro para reproducción de archivo y búsqueda. Las sesiones de terminal normales nunca se graban; las sesiones de agente leen su propia transcripción.", // Record session logs hint
  "settings.fonts": "Fuentes",
  "settings.uiFontSize": "Tamaño de fuente de la interfaz",
  "settings.termFont": "Fuente del terminal",
  "settings.termFontSize": "Tamaño de fuente del terminal",
  "settings.termLineHeight": "Interlineado del terminal",
  "settings.optionKeyHint": "Claude Code llama «Option as Meta» al modo +Esc. Deja una tecla Opción en Normal para escribir caracteres especiales con ella.",
  "settings.leftOptionKey": "Opción izquierda",
  "settings.rightOptionKey": "Opción derecha",
  "settings.optionKeyNormal": "Normal",
  "settings.chatTypography": "Vista de conversación",
  "settings.chatTypographyHint": "Estos ajustes son independientes del terminal y se aplican de inmediato. De forma predeterminada, el texto usa la fuente de la interfaz y el código, su fuente monoespaciada.",
  "settings.chatFont": "Fuente de la conversación",
  "settings.chatFontSize": "Tamaño de fuente de la conversación",
  "settings.chatLineHeight": "Interlineado de la conversación",
  "settings.chatCodeFont": "Fuente del código en la conversación",
  "settings.chatLetterSpacing": "Espaciado entre letras de la conversación",
  "settings.uiTypography": "Fuentes de la interfaz",
  "settings.uiTypographyHint": "Se aplica a menús, listas, cuadros de diálogo y documentos. La fuente monoespaciada se usa para código, rutas y comparaciones; el terminal tiene sus propios ajustes de fuente.",
  "settings.uiFont": "Fuente de la interfaz",
  "settings.uiMonoFont": "Fuente monoespaciada",
  "settings.fontPreview": "Vista previa",
  "settings.fontPreviewText": "El veloz murciélago hindú comía feliz cardillo y kiwi. 0123456789",
  "settings.fontPreviewChat": "He actualizado la página de ajustes. Cada ajuste de fuente se aplica de inmediato y puede restablecer los valores predeterminados en cualquier momento.",
  "settings.fontResetGroup": "Restablecer las fuentes predeterminadas",
  "settings.collapseAgentSteps": "Contraer los pasos del agente de forma predeterminada",
  "settings.chatImages": "Imágenes",
  "settings.chatImageMaxMb": "Tamaño máx. de imagen",
  "settings.chatImageMaxMbHint": "Antes de enviarlas, las imágenes que superen los 1568 píxeles de lado largo o este límite se redimensionan y comprimen automáticamente. Solo se omiten si no se pueden decodificar o si siguen superando el límite.",
  "settings.chatImageSizeMb": (mb: number) => `${mb} MB`,
  "settings.composerChips": "Barra de herramientas del editor",
  "settings.composerChipsHint": "Los elementos activados aparecen junto al mensaje en el orden indicado. Si una función no está disponible temporalmente (el agente no se está ejecutando, no hay tareas en segundo plano o el inicio de sesión está pendiente), su elemento sigue visible, pero vacío o desactivado. Se omiten las funciones que el agente actual no admite. Los elementos que no caben pasan al menú Más. Los elementos desactivados aquí no se muestran en ningún lugar hasta que los vuelva a activar.",
  "settings.composerChipUp": (chip: string) => `Subir ${chip}`,
  "settings.composerChipDown": (chip: string) => `Bajar ${chip}`,
  "settings.composerChip.model": "Modelo",
  "settings.composerChip.effort": "Esfuerzo de razonamiento",
  "settings.composerChip.collaboration": "Modo de colaboración",
  "settings.composerChip.permission": "Modo de permisos",
  "settings.composerChip.fastMode": "Modo rápido",
  "settings.composerChip.serviceTier": "Velocidad",
  "settings.composerChip.personality": "Tono",
  "settings.composerChip.mcp": "Servidores MCP",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "Tareas en segundo plano",
  "settings.composerChip.account": "Cuenta",
  "settings.composerChip.codexCredits": "Créditos de restablecimiento de Codex",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Editor Markdown (escritorio)",
  "settings.fontDefault": "Predeterminada",
  "settings.fontDefaultWithName": (name: string) => `${name} (predeterminada)`,
  "settings.fontSearch": "Buscar fuentes…",
  "settings.fontUseCustom": (query: string) => `Usar «${query}»`,
  "settings.fontListUnavailable": "No se puede obtener la lista de fuentes del sistema. Puede introducir un nombre de fuente manualmente.",
  "settings.fontUnconfirmed": "No se puede confirmar si esta fuente está disponible.",
  "settings.fontAuto": "Auto",
  "settings.fontAutoWithValue": (value: string) => `${value} (auto)`,
  "settings.fontSmaller": "Más pequeño",
  "settings.fontLarger": "Más grande",
  "settings.fontReset": "Restablecer",
  "settings.sound": "Sonido de notificación", // Notification sound
  "settings.language": "Idioma", // Language
  "settings.serverRegion": "Servidor", // Server
  "settings.serverRegionGlobal": "Internacional", // International
  "settings.serverRegionChina": "China continental", // Mainland China
  "settings.serverRegionHint":
    "Se usa para iniciar sesión, compartir de forma remota, buscar actualizaciones, descargar versiones y abrir el sitio web. Con «China continental», VelaTerm usa velaterm.cn, más rápido desde China y conectado a la misma cuenta y las mismas versiones.",
  "settings.networkProxy": "Proxy HTTP/HTTPS",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890 (vacío para usar el sistema)",
  "settings.networkNoProxy": "Omitir proxy para",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "Se aplica a las solicitudes salientes de VelaTerm (actualizaciones, descargas de agentes, catálogo de modelos y traducción). Déjelo vacío para usar las variables de entorno o el proxy del sistema. Las conexiones locales siempre son directas.",
  "settings.networkProxyInvalid": "Introduzca una URL de proxy http:// o https:// válida, o déjelo vacío.",
  "settings.networkProxySaved": "Configuración de proxy guardada.",
  "settings.langAuto": "Auto (sistema)", // Auto (system)
  "settings.skillLabel": "Vela Skills",
  "settings.skillInstall": "Install", // Install
  "settings.skillInstalled": "Reinstall", // Reinstall
  "settings.skillInvokeHint":
    "Claude: /vspawn <task> · Codex: $vspawn <task>. If Codex does not list it after installation, start a new Codex session.",
  // Notification permission guidance
  "settings.notify": "System notifications", // TODO translate
  "settings.notifyGranted": "Enabled", // TODO translate
  "settings.notifyAllow": "Allow notifications", // TODO translate
  "settings.notifyOffHint":
    "Allow VelaTerm to alert you when an agent needs your input or finishes a task.", // TODO translate
  "settings.notifyDeniedHint": "Notifications are blocked. To turn them on:", // TODO translate
  "settings.notifyStepsMac":
    "open System Settings ▸ Notifications ▸ VelaTerm and turn on Allow Notifications (Banners or Alerts recommended).", // TODO translate
  "settings.notifyStepsWin":
    "open Settings ▸ System ▸ Notifications, enable VelaTerm, and make sure Focus assist / Do not disturb isn't blocking it.", // TODO translate
  "settings.notifyStepsLinux":
    "open your desktop's Settings ▸ Notifications and allow VelaTerm.", // TODO translate
  "settings.notifyStepsBrowser":
    "click the site-permission icon in the address bar and set Notifications to Allow.", // TODO translate
  "settings.notifyUnsupported":
    "Notifications aren't available in this environment.", // TODO translate
  "settings.notifyOpenSettings": "Open System Settings", // TODO translate
  // Shortcut categories
  "settings.catShortcuts": "Atajos", // Shortcuts
  "settings.scOpenProject": "Abrir proyecto", // Open project
  "settings.scNewTab": "Nueva terminal", // New terminal
  "settings.scNewBrowserTab": "Nueva pestaña de navegador", // New browser tab
  "settings.scNewAgentSession": "Nueva sesión de agente",
  "settings.scClosePane": "Cerrar panel / pestaña", // Close pane / tab
  "settings.scSplitRight": "Dividir a la derecha", // Split right
  "settings.scSplitDown": "Dividir abajo", // Split down
  "settings.scSearch": "Buscar en la terminal", // Find in terminal
  "settings.scGlobalSearch": "Buscar en todas las sesiones", // Search all sessions
  "settings.scCopyTerminal": "Copiar la selección de la terminal", // Copy terminal selection
  "settings.scSelectAllTerminal": "Seleccionar todo en la terminal", // Select all in terminal
  "settings.scSaveDoc": "Guardar documento", // Save document
  "settings.scFocusSidebar": "Enfocar barra lateral", // Focus sidebar
  "settings.scRecording": "Pulsa las teclas…", // Press keys…
  "settings.scHint":
    "Haz clic en un atajo y pulsa una nueva combinación (se requiere Cmd/Ctrl).", // hint
  "settings.scScreenshotSection": "Captura de pantalla",
  "settings.scScreenshot": "Hacer una captura de pantalla",
  "settings.scOff": "Desactivado",
  "settings.scScreenshotHint":
    "Funciona en cualquier app, incluso con VelaTerm en segundo plano. Para desactivarlo, haz clic en él y pulsa Supr.",
  "settings.scConflictTabs": "Ya se usa para cambiar de pestaña",
  "settings.scInUse": "Otra app ya usa este atajo",
  "settings.scReset": "Restaurar valores predeterminados", // Restore defaults
  "settings.scConflict": (label: string) => `Ya lo usa "${label}"`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "Arrastra para seleccionar un área o haz clic para capturar toda la pantalla",
  "screenshot.rect": "Rectángulo",
  "screenshot.ellipse": "Elipse",
  "screenshot.arrow": "Flecha",
  "screenshot.pen": "Lápiz",
  "screenshot.mosaic": "Mosaico",
  "screenshot.text": "Texto",
  "screenshot.undo": "Deshacer",
  "screenshot.save": "Guardar",
  "screenshot.cancel": "Cancelar",
  "screenshot.done": "Listo",
  "screenshot.doneTip": "Copiar al portapapeles (Intro)",
  "screenshot.small": "Pequeño",
  "screenshot.medium": "Mediano",
  "screenshot.large": "Grande",
  "screenshot.failed": (detail: string) => `No se pudo exportar la captura de pantalla: ${detail}`,

  // ── Remote access panel ──
  "remote.title": "Acceso remoto (navegador)", // Remote Access (Browser)
  "remote.desc":
    "Una vez activado, los dispositivos de la misma LAN pueden abrir la dirección de abajo en un navegador, introducir la contraseña y obtener la misma interfaz que el escritorio.", // Once enabled, devices on the same LAN…
  "remote.needPassword": "Primero establece una contraseña de acceso", // Please set an access password first
  "remote.running": (port) => `En ejecución · puerto ${port}`, // Running · port {port}
  "remote.urlsHint":
    "Abre la dirección que esté en el mismo WiFi / subred que tu dispositivo (con varias interfaces de red, elige la correcta; las direcciones VPN/túnel aparecen al final y normalmente no son accesibles desde otros dispositivos):", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "Clic para copiar la dirección", // Click to copy address
  "remote.moreUrls": (n: number) =>
    n > 1 ? `${n} enlaces más` : `${n} enlace más`, // N more urls
  "remote.lessUrls": "Mostrar menos", // Show less
  "remote.stop": "Detener servidor", // Stop Server
  "remote.passwordPlaceholder": "Establecer contraseña de acceso", // Set access password
  "remote.starting": "Iniciando…", // Starting…
  "remote.start": "Iniciar servidor", // Start Server
  "remote.portLabel": "Puerto", // Port
  "remote.portInvalid": "El puerto debe estar entre 1 y 65535", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "Automática (primera dirección LAN)", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint":
    "Escanea con tu teléfono para abrir el enlace de emparejamiento en la dirección seleccionada.", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "Huella del certificado (SHA-256)", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "En la primera conexión, los navegadores advierten de que el certificado no es de confianza: es normal en un certificado autofirmado. Compara esta huella para confirmar que es este equipo.", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "Crear enlace de emparejamiento", // Create pairing link
  "remote.pairingRegenerate": "Regenerar enlace (desconecta todos)", // Regenerate link (disconnects all)
  "remote.pairingCreating": "Generando…", // Generating…
  "remote.pairingHint":
    "Ábrelo en un navegador e introduce la contraseña. Este enlace contiene credenciales de acceso; compártelo solo con tus dispositivos.", // Open in a browser, then enter the password…

  "remote.devicesLabel": "Dispositivos emparejados", // Paired devices
  "remote.lastSeen": "Última conexión", // Last seen
  "remote.revoke": "Revocar", // Revoke
  "remote.deviceBlock": "Bloquear", // Block
  "remote.deviceBlockConfirm": "Confirmar bloqueo", // Confirm block
  "remote.deviceBlockHint":
    "Los dispositivos bloqueados se desconectan y no pueden volver a conectarse (necesitan un nuevo enlace de emparejamiento). Los demás dispositivos no se ven afectados.", // Block hint
  "remote.devicesEmpty": "No hay dispositivos emparejados", // No paired devices yet
  "remote.autoRestartHint":
    "El acceso remoto se reinicia automáticamente al volver a abrir la aplicación. «Detener servidor» lo desactiva.", // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "Error en el inicio automático:", // Automatic start failed:
  "remote.mirror": "Reflejar el diseño en todos los dispositivos", // Mirror layout across devices
  "remote.mirrorHint":
    "Las pestañas, las divisiones y la sesión activa se mantienen iguales en todos los dispositivos conectados. El foco del teclado no cambia en ninguno.", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "Escuchar en", // Listen on
  "remote.listenAll": "Todas las redes", // All networks
  "remote.listenLoopback": "Solo este equipo (túnel)", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip} (no disponible)`, // ${ip} (not available)
  "remote.reachAll": "Accesible desde todas las redes a las que está conectado este equipo.", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `Accesible solo en ${addr}.`, // Reachable only at ${addr}.
  "remote.reachTunnel": "Accesible solo mediante un túnel o proxy en este equipo, por ejemplo tailscale serve o ssh -L.", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "Dirección para enlaces de emparejamiento", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "Los clientes llegan a este equipo mediante un túnel. Introduce el nombre de host o la IP que usan. Sin él, los enlaces de emparejamiento apuntan a 127.0.0.1, que solo funciona con ssh -L.", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `«${value}» no es una dirección de escucha válida. Elige todas las redes, solo este equipo, o una dirección IPv4 de este equipo.`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `La dirección ${ip} no está disponible en este equipo. Conecta la red o la VPN, o elige otra dirección. El acceso remoto nunca recurre a todas las redes.`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `«${value}» no es una dirección válida para enlaces de emparejamiento. Introduce un nombre de host o una dirección IPv4, sin esquema, puerto ni ruta.`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "Este espacio de trabajo utiliza otra versión del servidor. Reiniciar el servidor finaliza todas las sesiones activas de este espacio de trabajo WSL.",
  "connect.wslRestart": "Reiniciar el servidor y conectar",
  "connect.wsl": "WSL",
  "connect.wslTitle": "Conectar a WSL",
  "connect.wslHint": "Abre un espacio de trabajo Linux independiente con el usuario predeterminado de esta distribución. Los agentes, los archivos y el historial permanecen en WSL.",
  "connect.wslUnsupported": "Las conexiones WSL están disponibles en la aplicación de escritorio para Windows.",
  "connect.wslEmpty": "No se encontraron distribuciones WSL. Instala e inicializa una distribución y actualiza la lista.",
  "connect.wslDistribution": "Distribución de Linux",
  "connect.wslSelect": "Seleccionar una distribución",
  "connect.wslMissing": "Esta distribución ya no está disponible. Selecciona otra.",
  "connect.wslSetup": "Al conectar, se descarga e inicia en WSL la versión correspondiente del servidor VelaTerm si es necesario. No hace falta configurar SSH.",
  "conn.wslReconnecting": "Reconectando al espacio de trabajo WSL…",
  "conn.wslDown": "El espacio de trabajo WSL no está disponible. Selecciona «Reconectar ahora» para volver a intentarlo.",
  "connect.title": "Conectar a servidor remoto", // Connect to Remote Server
  "connect.pairingPlaceholder": "Pega el enlace de emparejamiento", // Paste pairing link
  "connect.confirmConnect": "Huella correcta, conectar", // Fingerprint matches, connect
  "connect.desc":
    "Introduce la dirección y la contraseña de un VelaTerm remoto para conectarte y controlarlo en una ventana nueva.", // Enter the address and password…
  "connect.addressPlaceholder": "Dirección IP, p. ej. 192.168.1.100", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "Puerto", // Port
  "connect.connecting": "Conectando…", // Connecting…
  "connect.connect": "Conectar", // Connect
  "connect.stop": "Detener",
  "connect.stagePreparing": "Preparando servidor…",
  "connect.stageTransferring": "Transfiriendo servidor…",
  "connect.stageStarting": "Iniciando servidor…",
  "connect.sshFingerprintLabel": (kt: string) =>
    `Huella de la clave del host SSH (${kt})`,
  "connect.sshHostNew":
    "Primera conexión a este host: verifica la huella antes de continuar.",
  "connect.sshHostChanged":
    "⚠ La clave de este host ha cambiado: podría ser una reinstalación del servidor o un ataque de intermediario. Continúa solo si estás seguro.",
  "connect.urlCertChanged":
    "⚠ La huella del certificado de este servidor ha cambiado desde tu última confirmación: podría ser una reinstalación del servidor o un ataque de intermediario. Continúa solo si estás seguro.",
  "connect.sshPasswordLabel": "Contraseña SSH",
  "connect.sshPasswordPlaceholder": "Contraseña de la cuenta",
  "connect.savedHosts": "Hosts recientes",
  "connect.savedHostsAll": "Todos los hosts recientes",
  "connect.showAllHosts": (n: number) => `Ver todos (${n})`,
  "connect.forgetHost": "Olvidar este host",
  "connect.savedHasPassword": "Contraseña guardada",
  "connect.rememberPassword": "Recordar contraseña",
  "connect.showPassword": "Mostrar contraseña",
  "connect.hidePassword": "Ocultar contraseña",
  "connect.urlPasswordPlaceholder": "Contraseña de acceso",
  "connect.mirror": "Reflejar la aplicación de escritorio remota", // Mirror the remote desktop app
  "connect.mirrorHint":
    "Las pestañas, las divisiones y la sesión activa coinciden con la aplicación de escritorio de la máquina remota; los cambios de cualquier lado se ven en ambos. Si la aplicación de escritorio no está en ejecución, esta conexión abre directamente su base de datos, o una base de datos separada si no existe.", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb":
    "Usar la base de datos de la app de escritorio remota",
  "connect.shareDesktopDbHint":
    "Comparte una base de datos con la app de escritorio del equipo remoto (mejor si ambas tienen la misma versión). Desactivado = base de datos independiente.",

  // ── Sidebar ──
  "tree.newSession": "Nueva sesión", // New Session
  "tree.newTerminalSession": "Nuevo terminal", // New Terminal
  "tree.newBrowserPage": "Nueva página de navegador", // New Browser Page
  "tree.newAgentSession": (agent) => `Nueva sesión de ${agent}`, // New {agent} Session
  "tree.newAgentSessionGroup": "Más sesiones de agente", // More Agent Session
  "tree.newAgentSessionCustom": "Nuevo con argumentos…", // New with launch args…
  "tree.resumeSession": "Reanudar sesión…", // Resume Session…
  "tree.newGroup": "Nuevo grupo", // New Group
  "tree.newSubgroup": "Nuevo subgrupo", // New Subgroup
  "tree.newChildSession": "Nueva sesión hija", // New Child Session
  "tree.openSelected": "Abrir sesiones seleccionadas", // Open Selected Sessions
  "tree.archiveSelected": "Archivar sesiones seleccionadas", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) => `Archivar ${n} elementos seleccionados`, // Archive {n} Selected Items
  "tree.moveSelected": "Mover selección a…", // Move Selected to…
  "tree.deleteSelected": (n) => `Eliminar ${n} elementos seleccionados`, // Delete {n} Selected Items
  "tree.removeProject": "Quitar proyecto", // Remove Project
  "tree.deleteGroup": "Eliminar grupo", // Delete Group
  "tree.deleteSession": "Eliminar sesión", // Delete Session
  "tree.projectRoot": "Raíz del proyecto (sin grupo)", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name} (sin grupo)`,
  "tree.moveToSession": "Mover bajo una sesión (como hija)", // Move under a session (as child)
  "tree.moveTo": "Mover a…", // Move to…
  "tree.openNewTab": "Abrir en pestaña nueva", // Open in New Tab
  "tree.openInSplit": "Abrir en panel dividido", // Open in Split
  "tree.openSplitRight": "Abrir en división a la derecha", // Open in Split Right
  "tree.openSplitDown": "Abrir en división abajo", // Open in Split Down
  "tree.openInFocusedPane": "Abrir en el panel activo", // Open in Focused Pane
  "tree.tileSelected": "Organizar sesiones seleccionadas en mosaico", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "Organizar en mosaico (hasta 4 sesiones)", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "Bifurcar sesión", // Fork Session
  "tree.exportSession": "Exportar sesión…", // Export Session…
  "sessionTitle.menu": "Renombrar con IA…",
  "sessionTitle.rename": "Renombrar con IA",
  "sessionTitle.confirmHint": "El agente seleccionado leerá toda la conversación y sustituirá el nombre actual de la sesión por un nuevo título. Revise el agente, el modelo y el esfuerzo de razonamiento antes de confirmar.",
  "sessionTitle.invalidSelection": "El modelo o el esfuerzo de razonamiento no es válido. Revise su selección e inténtelo de nuevo.",
  "sessionTitle.agentUnavailable": "El agente seleccionado no está disponible. Seleccione otro agente o revise su configuración.",
  "sessionTitle.generating": "Generando título…",
  "sessionTitle.unavailable": "Esta sesión no tiene una conversación que se pueda leer.",
  "sessionTitle.noAgent": "No hay ningún agente compatible instalado. Instale Claude, Codex, OpenCode, Pi, OMP o Grok para generar títulos.",
  "sessionTitle.busy": "Ya se está generando un título para esta sesión.",
  "sessionTitle.tooLarge": "La conversación es demasiado larga para generar un título. Se ha conservado el título actual.",
  "sessionTitle.timeout": "Se agotó el tiempo para generar el título. Inténtelo de nuevo.",
  "sessionTitle.invalid": "El agente devolvió un título no válido. Inténtelo de nuevo.",
  "sessionTitle.changed": "La sesión cambió mientras se generaba el título, por lo que no se actualizó.",
  "sessionTitle.failed": "El agente no pudo generar un título. Inténtelo de nuevo.",
  "sessionTitle.menuSelected": (n) => `Renombrar ${n} sesiones seleccionadas con IA…`,
  "sessionTitle.menuGroup": (n) => `Renombrar ${n} sesiones del grupo con IA…`,
  "sessionTitle.batchRename": "Renombrar en lote con IA",
  "sessionTitle.batchConfirmHint": "El agente seleccionado leerá cada conversación por completo y sustituirá cada nombre de sesión por un nuevo título. Revise las sesiones y la configuración antes de confirmar.",
  "sessionTitle.batchSessions": (selected, total) => `Sesiones (${selected} de ${total} seleccionadas)`,
  "sessionTitle.batchSelectAll": "Seleccionar todo",
  "sessionTitle.batchDeselectAll": "Borrar selección",
  "sessionTitle.batchSubmit": (n) => (n === 1 ? "Renombrar 1 sesión" : `Renombrar ${n} sesiones`),
  "sessionTitle.batchProgress": (done, total) => `Renombrando (${done}/${total})…`,
  "sessionTitle.batchQueued": "En cola",
  "sessionTitle.batchCancelled": "Cancelado",
  "sessionTitle.batchSummary": (renamed, failed) => `${renamed} renombradas, ${failed} con error.`,
  "sessionTitle.batchRetryFailed": (n) => (n === 1 ? "Reintentar 1 fallida" : `Reintentar ${n} fallidas`),
  "tree.sessionInfo": "Información de sesión", // Session Info
  "tree.groupInfo": "Información del grupo", // Group Info
  "tree.collectionInfo": "Información de la colección", // Collection Info
  "tree.projectInfo": "Información del proyecto", // Project Info
  "tree.codeAudit": "Auditoría de código", // Code audit
  "info.branch": "Rama", // Branch
  "info.path": "Ruta", // Path
  "info.recentCommits": "Commits recientes", // Recent Commits
  "info.noCommits": "Sin commits", // No commits
  "tree.killProcess": "Terminar proceso", // Kill Process
  "tree.killProcessSelected": (n: number) => `Terminar ${n} procesos`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `¿Terminar el proceso de «${name}»? Se interrumpirá la tarea actual. Se conservarán el historial de conversación y los archivos guardados.`,
  "tree.killProcessConfirmMany": (n: number) => `¿Terminar los procesos de ${n} sesiones en ejecución? Se interrumpirán las tareas actuales. Se conservarán el historial de conversación y los archivos guardados.`,
  "tree.confirmArchive": (count: number) => `¿Archivar${count ? " " + count : ""}?`,
  "tree.confirmDelete": (count: number) => `¿Eliminar${count ? " " + count : ""}?`,
  "tree.archiveFailed": "No se pudo archivar la sesión.",
  "tree.deleteFailed": "No se pudo eliminar la sesión.",
  "tree.chronological": "Sesiones por última actividad (pendientes primero)",
  "tree.archiveSession": "Archivar sesión", // Archive Session
  "tree.archiveGroup": "Archivar grupo", // Archive Group
  "tree.archiveCollection": "Archivar colección", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "temp", // scratch
  "tree.persistSession": "Convertir en sesión permanente…", // Make Permanent Session…
  "tree.persistDoc": "Guardar en disco…", // Save to Disk…
  "tree.closeScratch": "Cerrar borrador", // Close Scratch
  "tree.importProject": "Importar proyecto", // Import Project
  "tree.createProject": "Crear proyecto",
  "tree.dropFoldersHint": "Suelta carpetas aquí para añadirlas como proyectos",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "Nueva colección",
  "tree.convertToCollection": "Convertir en colección",
  "tree.deleteCollection": "Eliminar colección",
  "collection.title": "Nueva colección",
  "collection.name": "Nombre de la colección",
  "collection.namePlaceholder": "research",
  "collection.submit": "Crear colección",
  "collection.duplicateName": "Ya existe una colección con este nombre.",
  "collection.tag": "Sin directorio",
  "collection.deleteTitle": "Eliminar colección",
  "collection.deleteBody": (name) =>
    `¿Eliminar la colección «${name}»? Sus proyectos pasarán al nivel superior con todo su contenido. Se eliminarán los grupos y las sesiones sin archivar que pertenezcan directamente a la colección; las sesiones archivadas se conservarán.`,
  "collection.projectCount": (count) => (count === 1 ? "1 proyecto" : `${count} proyectos`), // {count} projects
  "collection.renameTitle": "Renombrar colección",
  "collection.convertTitle": "Convertir en colección",
  "collection.convertDesc": "Convierte este grupo en una colección para organizar proyectos y subgrupos en su interior. Se conservan las sesiones y subgrupos existentes.",
  "collection.convertSubmit": "Convertir",
  "collection.moveTo": "Mover a colección",
  "collection.none": "Nivel superior",
  "collection.setWorkingDir": "Establecer directorio de trabajo…",
  "collection.setWorkingDirTitle": "Directorio de trabajo de la colección",
  "collection.workingDir": "Directorio de trabajo",
  "collection.workingDirOptional": "Directorio de trabajo (opcional)",
  "collection.workingDirPlaceholder": "Dejar vacío para no asignar directorio predeterminado",
  "collection.workingDirDesc": "Las sesiones creadas en esta colección se inician en este directorio. Las subcolecciones sin directorio propio lo heredan.",
  "collection.workingDirHint": "Déjelo vacío para no asignar un directorio predeterminado. Las sesiones se iniciarán en su directorio personal.",
  "collection.workingDirInheritHint": (parentName, path) =>
    `Déjelo vacío para heredar de «${parentName}» (${path}).`,
  "collection.inheritedFrom": (parentName) => `Heredado de ${parentName}`,
  "group.setProject": "Definir proyecto…",
  "group.setProjectTitle": "Proyecto del grupo",
  "group.project": "Proyecto",
  "group.projectNone": "Ninguno",
  "group.projectDesc":
    "Las nuevas sesiones de este grupo, y de los subgrupos sin proyecto propio, se inician en la carpeta del proyecto y cuentan como trabajo suyo.",
  "group.projectInherit": (groupName, projectName) => `Heredar de “${groupName}” (${projectName})`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName} (heredado de ${groupName})`,
  "collection.clearWorkingDir": "Limpiar",
  "tree.cloneProject": "Clonar desde Git", // Clone from Git
  "createProject.title": "Crear proyecto",
  "createProject.name": "Nombre del proyecto",
  "createProject.namePlaceholder": "mi-proyecto",
  "createProject.choose": "Elegir…",
  "createProject.invalidName":
    "Introduce un único nombre de carpeta sin / ni \\.",
  "createProject.creating": "Creando…",
  "createProject.submit": "Crear proyecto",
  "clone.title": "Clonar repositorio Git", // Clone Git Repository
  "clone.url": "URL del repositorio", // Repository URL
  "clone.urlPlaceholder": "https://… o git@…",
  "clone.branch": "Rama (opcional)", // Branch (optional)
  "clone.branchPlaceholder": "Rama por defecto si se deja vacío", // Default branch if empty
  "clone.folder": "Nombre de carpeta", // Folder name
  "clone.folderPlaceholder": "Automático desde la URL", // Auto from URL
  "clone.cloning": "Clonando…", // Cloning…
  "clone.cancelling": "Cancelando…",
  "clone.stageStarting": "Iniciando Git…",
  "clone.stageConnecting": "Conectando con el repositorio…",
  "clone.stagePreparing": "Preparando objetos…",
  "clone.stageReceiving": "Recibiendo objetos…",
  "clone.stageResolving": "Resolviendo deltas…",
  "clone.stageCheckout": "Extrayendo archivos…",
  "clone.stageFinalizing": "Finalizando…",
  "clone.stageImporting": "Importando proyecto…",
  "clone.elapsed": (seconds: number) => `${seconds} s transcurridos`,
  "clone.slowHint":
    "No hay progreso desde hace 30 segundos. Comprueba la red o el proxy del equipo remoto; puedes cancelar y volver a intentarlo.",
  "clone.submit": "Clonar", // Clone
  "tree.archivedSessions": "Sesiones archivadas", // Archived Sessions
  "tree.searchPlaceholder": "Buscar sesiones / grupos…", // Search sessions / groups…
  "tree.clearSearch": "Borrar búsqueda", // Clear search
  "tree.filterWorking": "En curso", // Working
  "tree.filterAsking": "Pendiente", // Pending
  "tree.filterWaiting": "Visto", // Viewed
  "tree.filterBackground": "Tareas activas", // Tasks running
  "tree.filterStatus": "Filtrar por estado", // Filter by status
  "tree.refreshStatusFilter": "Actualizar filtro de estado",
  "tree.refreshStatusMatch": "Actualizar estado",
  "tree.setStatus": "Establecer estado", // Set Status
  "tree.muteSession": "Silenciar", // Mute
  "tree.unmuteSession": "Dejar de silenciar", // Unmute
  "tree.mutedHint": "Silenciada · nunca pasa a Pendiente", // Muted · never enters Pending
  "tree.filterStatusSection": "Estado", // Status
  "tree.filterMarkSection": "Marca", // Mark
  "tree.sortSection": "Orden", // Order
  "tree.sortByActivity": "Ordenar por actividad", // Sort by activity
  "tree.newSessionsAtTop": "Insertar nuevas sesiones arriba",
  "tree.limitSidebarSessions": "Limitar a 5 sesiones",
  "tree.showMoreSessions": "Mostrar más",
  "tree.sortByActivityHint": "Mantiene arriba los proyectos y sesiones con actividad más reciente; al desactivarlo, se restaura el orden manual.", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "Principal",
  "tree.viewUntitled": "Vista sin nombre",
  "tree.viewDefaultName": (n) => `Vista ${n}`,
  "tree.viewPrimary": "Vista principal",
  "tree.viewManage": "Gestionar vista",
  "tree.viewSetPrimary": "Establecer como principal",
  "tree.viewRename": "Cambiar nombre de vista",
  "tree.viewName": "Nombre de la vista",
  "tree.viewDelete": "Eliminar vista",
  "tree.viewDeletePrimary": "La vista principal no se puede eliminar",
  "tree.viewDeleteTitle": "Eliminar vista de árbol",
  "tree.viewDeleteConfirm": (name) =>
    `¿Eliminar “${name}”? Se quitarán su búsqueda y filtros guardados; los proyectos y las sesiones no se verán afectados.`,
  "tree.viewSplitRight": "Dividir la vista de árbol a la derecha",
  "tree.viewSplitDown": "Dividir la vista de árbol hacia abajo",
  "tree.viewAdd": "Copiar la vista de árbol actual a una pestaña nueva",
  "tree.viewCount": (n) => `${n} vista${n === 1 ? "" : "s"} de árbol`,
  "mark.menu": "Marca", // Mark
  "mark.urgent": "Urgente", // Urgent
  "mark.important": "Importante", // Important
  "mark.bug": "Error", // Bug
  "mark.done": "Hecho", // Done
  "mark.wip": "En curso", // In progress
  "mark.pinned": "Fijado", // Pinned
  "mark.idea": "Idea", // Idea
  "mark.caution": "Precaución", // Caution
  "tree.clearAllNotifications":
    "Borrar todas las insignias de notificación (puntos de sesión e insignia del Dock)", // Clear all notification badges…
  "tree.noProjectsPre":
    "Aún no hay proyectos. Haz clic en el icono de carpeta o pulsa ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": " para importar un directorio.", // to import a directory.
  "tree.openProject": "Abrir proyecto", // Open Project
  "tree.noAttention": "Ninguna sesión coincide con el filtro de estado", // No sessions match the status filter
  "tree.noMatch": "Sin coincidencias", // No matches
  "tree.otherProjects": "Otros proyectos", // Other projects

  // Dialog fields
  "tree.groupName": "Nombre del grupo", // Group name
  "tree.sessionNameAuto": "Nombre de sesión (vacío = automático)", // Session name (leave empty to auto-name)
  "tree.editSession": "Editar sesión", // Edit Session
  "tree.sessionName": "Nombre de sesión", // Session name
  "tree.shellLabel": "Shell (vacío = predeterminado del sistema)", // Shell (leave empty for system default)
  "tree.shellMenu": "Shell",
  "tree.downloadFullGitbash": "Descargar Git Bash completo",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "Descargando Git Bash completo…",
  "gitbash.extracting": "Extrayendo Git Bash completo…",
  "gitbash.done": "Git Bash completo está listo.",
  "gitbash.failed": "Error al descargar Git Bash",
  "tree.shellSystemDefault": "Predeterminado del sistema", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name} (predeterminado)`,
  "form.customOption": "Personalizado…", // Custom…
  "tree.cwdLabel": "Directorio de trabajo (vacío = raíz del proyecto)", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "Comando de inicio (opcional)", // Startup command (optional)
  "tree.engineLabel": "Se abre en",
  "tree.engineTui": "Vista de terminal",
  "tree.engineChat": "Vista de conversación",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "El agente usa su propia interfaz de terminal.",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "Presentación con mensajes y tarjetas de herramientas; las solicitudes de permiso se responden en la interfaz.",
  "tree.agentArgsLabel": "Argumentos de inicio (opcional)", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "Directorio de trabajo",
  "tree.workingDirPlaceholder": "Déjalo vacío para usar el predeterminado",
  "preset.savedTitle": "Preajustes guardados",
  "preset.empty": "No hay preajustes guardados.",
  "preset.deleteHint": "Eliminar un preajuste no elimina las sesiones existentes.",
  "preset.deleteNamed": (name: string) => `Eliminar el preajuste «${name}»`,
  "preset.deleteConfirm": (name: string) => `¿Eliminar el preajuste «${name}»?`,
  "preset.execPathLabel": "Ejecutable (opcional)",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "Déjalo vacío para usar el comando configurado del agente. Indícalo para que solo esta sesión use un reemplazo compatible.",
  "preset.saveLabel": "Guardar como preajuste",
  "preset.namePlaceholder": "Nombra este preajuste",
  "preset.iconChoose": "Elegir icono",
  "preset.iconClear": "Quitar",
  "preset.iconHint":
    "Las imágenes cuadradas funcionan mejor; el resto se recorta y escala a 64x64.",
  "tree.permissionSkipLabel": "Omitir todas las confirmaciones de permiso", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "Inicia con el indicador de omisión de este agente (p. ej. Claude --dangerously-skip-permissions; Codex también desactiva su sandbox). Se aplica en cada inicio; úsalo con cuidado.",
  "tree.permissionUnsupported":
    "OpenCode controla los permisos mediante su archivo de configuración: no hay indicador de inicio, así que esto no aplica.",
  "tree.permissionUnsupportedPi":
    "Pi ejecuta las herramientas sin solicitudes de permiso por diseño: esta opción no aplica.",

  // Diálogo «Nueva sesión de agente»
  "newAgent.desc":
    "Opcionalmente, asigna un nombre a la sesión y agrega argumentos de inicio personalizados (pasados al comando del agente, p. ej. --model opus). Deja ambos vacíos y pulsa Enter para iniciarla como de costumbre.", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "Eliminación en lote", // Batch Delete
  "tree.deleteProjectTitle": "Eliminar proyecto", // Delete Project
  "tree.deleteGroupTitle": "Eliminar grupo", // Delete Group
  "tree.deleteSessionTitle": "Eliminar sesión", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `Eliminar los ${n} elementos seleccionados (los proyectos/grupos eliminan en cascada sus subgrupos y sesiones). Esta acción no se puede deshacer.`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `¿Eliminar el proyecto «${name}»? También se eliminarán todos sus subgrupos y sesiones. Esta acción no se puede deshacer.`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `¿Eliminar el grupo «${name}»? También se eliminarán todos sus subgrupos y sesiones. Esta acción no se puede deshacer.`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `¿Eliminar la sesión «${name}» (y todas sus sesiones hijas)? Esta acción no se puede deshacer.`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "Nombre", // Name
  "info.type": "Tipo", // Type
  "info.status": "Estado", // Status
  "info.notYetCaptured":
    "Aún no generado (se captura tras la primera ejecución)", // Not yet generated (captured after first run)
  "info.sessionId": "ID de sesión", // Session ID
  "info.projectId": "ID del proyecto", // Project ID
  "info.cwd": "Directorio", // Working dir
  "info.initCmd": "Comando", // Startup cmd
  "info.agentArgs": "Argumentos", // Launch args
  "info.launchCmd": "Comando completo", // Full launch command
  "info.permission": "Permiso", // Permission
  "info.permissionSkip": "Omitir todas las confirmaciones", // Skip all confirmations
  "info.parentSessionId": "ID del padre", // Parent ID
  "info.termTitle": "Título del terminal", // Terminal title
  "info.notifications": "Notificaciones", // Notifications
  "info.muted": "Silenciada (nunca pasa a Pendiente)", // Muted (never enters Pending)
  "info.createdAt": "Creado el", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `Resultados: ${count}`,
  "importSessions.selected": ({ count }: { count: number }) => `Seleccionadas: ${count}`,
  "importSessions.clearSelection": "Borrar selección",
  "importSessions.clearFilters": "Borrar filtros",
  "importSessions.agentFilter": "Filtrar por agente",
  "importSessions.allAgents": "Todos los agentes",
  "importSessions.noHistory": "No se encontraron sesiones anteriores para este directorio de proyecto.",
  "importSessions.title": "Importar sesiones",
  "importSessions.description": "Busca sesiones existentes de Codex, Claude, OpenCode, Pi, OMP, ZCode, DeepSeek y Kiro cuyo directorio de trabajo coincida con este proyecto. Selecciona las sesiones que quieras añadir al proyecto y abre una para continuar la conversación. Por ahora, solo se pueden ver historiales de Kiro que contengan únicamente texto.",
  "importSessions.search": "Buscar por título, agente o ID de sesión",
  "importSessions.empty": "No se encontraron sesiones coincidentes.",
  "importSessions.imported": "Ya importada",
  "importSessions.confirm": ({ count }: { count: number }) => `Importar (${count})`,
  "importSessions.success": ({ count }: { count: number }) => `Sesiones añadidas al proyecto: ${count}.`,
  "resume.title": "Reanudar sesión", // Resume Session
  "resume.desc":
    "Elige el tipo de agente e introduce el session id propio del agente; al abrir se retoma la conversación original.", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "Tipo de agente", // Agent type
  "resume.sessionIdPlaceholder": "Session id de la conversación", // Conversation session id
  "resume.confirm": "Reanudar y abrir", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "Nueva sesión de worktree…", // New Worktree Session…
  "worktree.worktreeNameLabel": "Nombre del worktree", // Worktree name
  "worktree.worktreeNameHint":
    "Se usa como nombre del directorio y la rama del worktree.", // Used as the worktree directory and branch name.
  "worktree.createFailed": "No se pudo crear el worktree", // Couldn't create the worktree
  "worktree.noRepoRoot":
    "Este proyecto no tiene una ruta de repositorio git utilizable.", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "Ninguno", // None
  "worktreeSel.modeNew": "Nuevo", // New
  "worktreeSel.modeExisting": "Existente", // Existing
  "worktreeSel.loading": "Cargando worktrees…", // Loading worktrees…
  "worktreeSel.empty": "No hay worktrees existentes en este repositorio.", // No existing worktrees in this repository.
  "worktreeSel.loadFailed":
    "No se pudieron listar los worktrees (¿no es un repositorio git?).", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint":
    "Las sesiones creadas en este grupo usarán este worktree de forma predeterminada.", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "Mover el grupo a un worktree",
  "worktree.moveGroupHint":
    "Las sesiones que crees en este grupo a partir de ahora usarán este worktree. Las que ya existen conservan su directorio actual.",

  // ── Archive panel ──
  "archive.title": "Sesiones archivadas", // Archived Sessions
  "archive.empty1": "No hay sesiones archivadas.", // No archived sessions.
  "archive.empty2":
    "Haz clic derecho en una sesión de la barra lateral y elige «Archivar sesión» para guardarla aquí.", // Right-click a session in the sidebar…
  "archive.restore": "Restaurar como sesión normal", // Restore to normal session
  "archive.export": "Exportar contexto completo como Markdown", // Export full context as Markdown
  "archive.deleteForever": "Eliminar permanentemente (incluida la grabación)", // Delete permanently (with recording)
  "archive.pickOne":
    "Selecciona una sesión archivada a la izquierda para ver su transcripción", // Select an archived session on the left…
  "archive.recordingEnd": "--- Fin de la grabación ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) => `Error al leer la grabación: ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "Buscar en la grabación…", // Search in recording…
  "archive.searchTranscript": "Buscar en la transcripción…", // Search transcript…
  "archive.searchPlaceholder": "Buscar en archivadas…", // Search archived content…
  "archive.msgCountAll": (n) => (n === 1 ? "1 mensaje" : `${n} mensajes`), // {n} messages
  "archive.msgCountFiltered": (shown, total) => `${shown} / ${total} mensajes`, // {shown} / {total} messages
  "archive.you": "Tú", // You
  "archive.toolsUsed": (tools) => `Herramientas: ${tools}`, // Tools: {tools}
  "archive.noMatch": "No hay mensajes coincidentes", // No matching messages
  "archive.emptyTranscript": "La transcripción está vacía", // Transcript is empty
  "archive.loadingTranscript": "Cargando transcripción…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "Buscar sesiones, contenido y conocimiento…",
  "search.inLocationPlaceholder": (name) => `Buscar en ${name}…`, // Search in {name}…
  "search.allLocations": "Todos los proyectos y colecciones", // All projects & collections
  "search.filterLocation": "Filtrar por proyecto o colección", // Filter by project or collection
  "search.hint":
    "Busca en el contenido de las sesiones. Las archivadas se excluyen por defecto; marca «Incluir archivadas» para añadirlas.", // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "Incluir archivadas", // Include archived
  "search.includeArchivedHint":
    "Buscar también en sesiones archivadas (desactivado por defecto)", // Also search archived sessions (off by default)
  "search.searching": "Buscando…", // Searching…
  "search.progress": (sessions, bytes) => `Buscando… ${sessions} sesiones revisadas · ${bytes} leídos`,
  "search.noResults": "No se encontraron coincidencias", // No matches found
  "search.sessionCount": (n) => (n === 1 ? "1 sesión" : `${n} sesiones`), // n sessions
  "search.matchCount": (n) =>
    n === 1 ? "1 coincidencia" : `${n} coincidencias`, // n matches
  "search.pickSession":
    "Selecciona una sesión a la izquierda para ver sus coincidencias", // Select a session on the left to see its matches
  "search.openSession": "Abrir sesión", // Open session
  "search.backToResults": "Volver a los resultados", // Back to results
  "search.archivedBadge": "Archivada", // Archived
  "search.summary": (m, s) =>
    `${m} ${m === 1 ? "coincidencia" : "coincidencias"} · ${s} ${s === 1 ? "sesión" : "sesiones"}`, // X matches · N sessions
  "search.pending": (n) =>
    n === 1 ? "Aún se está indexando 1 sesión, así que puede que los resultados no estén completos." : `Aún se están indexando ${n} sesiones, así que puede que los resultados no estén completos.`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `${n} de ${total}`, // N of M
  "search.roleTerminal": "Terminal", // Terminal
  "search.collapseGroup": "Contraer", // Collapse
  "search.expandGroup": "Expandir", // Expand
  "search.cappedNote": (l, total) => `${l} de ${total} localizables`, // L of total locatable
  "search.resultCount": (n) => (n === 1 ? "1 resultado" : `${n} resultados`),
  "search.scopeAll": "Todo",
  "search.scopeSessions": "Sesiones",
  "search.scopeContent": "Contenido",
  "search.scopeKnowledge": "Conocimiento",
  "search.sectionAttention": "Requieren atención",
  "search.sectionRecent": "Abiertas y recientes",
  "search.sectionSessions": "Sesiones",
  "search.sectionContent": "Contenido de sesiones",
  "search.sectionKnowledge": "Base de conocimientos",
  "search.sectionNotes": "Notas",
  "search.sectionMemories": "Conocimiento de sesión",
  "search.recentQueries": "Búsquedas recientes",
  "search.clearRecent": "Limpiar",
  "search.clearInput": "Limpiar búsqueda",
  "search.viewAll": (n) => `Ver los ${n}`,
  "search.filterAgent": "Filtrar por tipo",
  "search.allAgents": "Todos los tipos",
  "search.badgeOpen": "Abierta",
  "search.badgeAttention": "Atención",
  "search.openInArchive": "Abrir en el archivo",
  "search.openEntry": "Abrir entrada",
  "search.openNote": "Abrir nota",
  "search.keyNavigate": "Navegar",
  "search.keyOpen": "Abrir",
  "search.keyScope": "Ámbito",
  "search.keyClose": "Cerrar",
  "search.emptyLandingTitle": "Ir a cualquier lugar en VelaTerm",
  "search.emptyLandingDesc":
    "Encuentra sesiones por nombre o ruta, busca en el historial de conversaciones y terminales, o consulta notas de la base de conocimientos.",
  "search.sectionAllSessions": "Todas las sesiones",
  "search.emptyContentTitle": "Buscar contenido de sesiones",
  "search.emptyContentDesc":
    "Escribe palabras clave para buscar en el historial de conversaciones y la salida de terminal.",
  "search.emptyKnowledgeTitle": "Aún no hay entradas de conocimiento ni notas",
  "search.emptyKnowledgeDesc":
    "Las entradas de conocimiento de sesión y las notas Markdown locales aparecerán aquí cuando se creen.",
  "search.emptyKnowledge":
    "Escribe para buscar entradas de conocimiento de sesión y notas locales.",
  "search.noKnowledgeResults": "No se encontraron entradas ni notas coincidentes.",
  "search.lineLabel": (line) => `Línea ${line}`,

  // ── Center pane ──
  "center.noSession": "Sin sesión", // No session
  "center.createTerminal": "Crear terminal", // Create Terminal
  "center.startTitle": "Iniciar una sesión", // Start a session
  "center.startHint": "Elige una sesión en la barra lateral o empieza una nueva.", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "Cambios sin guardar", // Unsaved changes
  "tab.newTerminal": "Nuevo terminal", // New terminal
  "tab.listTabs": "Lista de pestañas abiertas",
  "tab.filterPlaceholder": "Filtrar pestañas abiertas…",
  "tab.noMatchingTabs": "No hay pestañas coincidentes",
  "tab.newDocument": "Nuevo documento", // New document
  "tab.bgTitle": (n) =>
    `Pestañas en segundo plano: ${n} (procesos aún en ejecución)`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `Fondo ${n}`, // Background {n}
  "tab.scratchFallback": "(terminal temporal)", // (scratch terminal)
  "tab.killBgTab":
    "Terminar esta pestaña en segundo plano (sus procesos finalizarán)", // Kill this background tab…
  "tab.newBrowserTab": "Nueva pestaña", // New Tab
  "tab.refreshFile": "Recargar archivo", // Refresh File
  "tab.closeOthers": "Cerrar otras pestañas", // Close Other Tabs
  "tab.closeRight": "Cerrar pestañas a la derecha", // Close Tabs to the Right
  "tab.closeAll": "Cerrar todas las pestañas", // Close All Tabs
  "tab.sendToBackground": "Enviar al segundo plano", // Send to Background

  // ── Navegador integrado ──
  "browser.back": "Atrás", // Back
  "browser.forward": "Adelante", // Forward
  "browser.reload": "Recargar", // Reload
  "browser.desktopOnly":
    "Las pestañas del navegador solo se abren en la aplicación de escritorio.", // Browser tabs open in the desktop app only.
  "browser.stop": "Detener la carga", // Stop loading
  "browser.openExternal": "Abrir en el navegador del sistema", // Open in system browser
  "browser.addressPlaceholder": "Introduce una URL o términos de búsqueda", // Enter URL or search terms
  "browser.quickAccess": "Acceso rápido", // Quick access
  "browser.loading": "Cargando…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "¿Salir de VelaTerm?", // Quit VelaTerm?
  "quit.closeWindowTitle": "¿Cerrar la ventana principal?", // Close the main window?
  "quit.body":
    "Se detendrán todas las sesiones de terminal y de agente en ejecución.", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "También se cerrarán las ventanas remotas abiertas.", // Open remote windows will also be closed.
  "quit.saveWorkspace": "Guardar espacio de trabajo", // Save workspace
  "quit.saveWorkspaceHint":
    "Abrir las mismas pestañas y divisiones la próxima vez. Las terminales se restauran, pero no se reinician.", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "Salir", // Quit
  "dormant.body":
    "Restaurado desde el espacio de trabajo guardado. Todavía no hay ningún proceso en ejecución.", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "Iniciar", // Start
  "overlimit.title": (max) => `Límite de segundo plano superado (${max})`, // Background keep-alive over limit ({max})
  "overlimit.body":
    "All background tabs are working or awaiting your reply. Choose one to end:", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "End Selected", // End Selected
  "overlimit.keep": "Keep for Now", // Keep for Now
  "overlimit.earliest": "earliest", // earliest
  "overlimit.statusWorking": "working", // working
  "overlimit.statusAsking": "awaiting reply", // awaiting reply
  "overlimit.statusWaiting": "waiting", // waiting

  // ── Terminal pane ──
  "term.paste": "Pegar", // Paste
  "term.pasteUseShortcut": "Pegar (pulsa ⌘V)", // Paste (press ⌘V)
  "term.selectAll": "Seleccionar todo", // Select All
  "term.autoCopied": (n: number) => `${n} caracteres copiados · ⌘V para pegar`,
  "term.clear": "Limpiar", // Clear
  "term.searchMenu": "Buscar…", // Search…  ⌘F
  "term.splitRight": "Dividir a la derecha", // Split right (⌘D)
  "term.splitDown": "Dividir abajo", // Split down (⌘⇧D)
  "term.closePane": "Cerrar división", // Close split
  "term.redraw": "Redibujar", // Redraw
  "pane.chatFontSettings": "Configuración de fuente de la conversación", // Conversation font settings
  "pane.termFontSettings": "Configuración de fuente del terminal", // Terminal font settings
  "term.mirrorTooltip":
    "Mostrando en espejo (el tamaño lo controla otro cliente). Haz clic para ajustar el PTY a esta ventana", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) =>
    `⤢ Espejo${dims} · clic para ajustar a esta ventana`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) =>
    `⤢ Espejo${dims} · ajustar a esta ventana`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `Error al subir ${n} imagen${n === 1 ? "" : "es"}${lastError ? `: ${lastError}` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "No se pudo leer la imagen del portapapeles. Vuelve a copiarla e inténtalo de nuevo.",
  "term.starting": (agent) => `Iniciando ${agent}…`, // Starting {agent}…
  "term.startFailed": (err) => `Error al iniciar: ${err}`, // Failed to start: {err}

  // ── Tarjeta de ayuda para instalar un agente ──
  "agentVersion.label": "Versión del agente",
  "agentVersion.loading": "Comprobando la versión…",
  "agentVersion.unavailable": "Versión no disponible",
  "agentVersion.running": (version) => `Versión en ejecución: ${version}`,
  "agentVersion.installed": (version) => `Versión instalada: ${version}`,
  "agentVersion.update": (version) => `Actualización: v${version}`,
  "agentVersion.upgrade": (version) => `La versión ${version} está disponible. Abrir las instrucciones oficiales de actualización.`,
  "agentVersion.checkFailed": "No se pudieron comprobar las actualizaciones.",
  "agentVersion.upgradeAction": (version) => `La versión ${version} está disponible. Haz clic para actualizar.`,
  "agentUpdate.title": (label) => `Actualizar ${label}`,
  "agentUpdate.commandHint": "VelaTerm ejecutará el comando de actualización incluido en el agente:",
  "agentUpdate.confirm": "Actualizar",
  "agentUpdate.docs": "Instrucciones oficiales",
  "agentUpdate.running": "Actualizando…",
  "agentUpdate.background": "Puedes cerrar esta ventana; la actualización continuará.",
  "agentUpdate.waiting": "Esperando la salida…",
  "agentUpdate.succeeded": (label, version) => `${label} se actualizó a la v${version}.`,
  "agentUpdate.unchanged": (version) => `El comando terminó, pero la versión instalada sigue siendo la v${version}. Revisa la salida de arriba.`,
  "agentUpdate.finished": "El comando de actualización terminó. Revisa la salida de arriba.",
  "agentUpdate.failed": "La actualización no se completó. Revisa la salida de arriba o copia el comando y ejecútalo en una terminal.",
  "agentUpdate.broken": (label) => `${label} no se inicia después de la actualización, así que la actualización está incompleta. Revisa la salida de arriba o vuelve a instalar ${label}.`,
  "agentUpdate.timedOut": "La actualización se detuvo tras 15 minutos. Copia el comando y ejecútalo en una terminal.",
  "agentUpdate.restartHint": "Esta conversación todavía usa la versión anterior. Reinicia el agente para cambiar: la conversación se conserva y la nueva versión se iniciará con tu próximo mensaje.",
  "agentUpdate.restart": "Reiniciar agente",
  "agentUpdate.startFailed": "No se pudo iniciar la actualización. Inténtalo de nuevo.",
  "agentInstall.title": (label) => `${label} no está instalado`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `VelaTerm no encontró ${label} en tu PATH. Instálalo para iniciar esta sesión.`, // couldn't find {label} on PATH
  "agentInstall.install": "Instalar ahora", // Install now
  "agentInstall.retry": "Reintentar", // Retry launch
  "agentInstall.dismiss": "Lo haré yo mismo", // I'll do it myself
  "agentInstall.docs": "Documentación", // Install docs
  "agentInstall.needsNode": "Requiere Node.js / npm", // Requires Node.js / npm
  "agentInstall.runInTerminal": "Ejecuta este comando en una terminal para instalarlo y luego vuelve a enviar tu mensaje.",
  "agentInstall.installing": "Instalando…", // Installing…
  "agentInstall.installingDesc": "Descargando e instalando. Puede tardar unos minutos.", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "La instalación no se completó. Ejecuta este comando en una terminal para ver qué falló y luego vuelve a enviar tu mensaje.", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "Después de instalar:", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `Ruta del ejecutable de ${label} guardada en Ajustes:`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) => `${label} está instalado`, // {label} is installed
  "agentInstall.doneDesc": "Reinicia esta sesión para empezar a usarlo.", // Relaunch this session to start using it.
  "agentInstall.restartNow": "Reiniciar ahora", // Relaunch now
  "agentInstall.later": "Más tarde", // Later
  "agentInstall.pathLabel": "Ruta del ejecutable", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "¿Ya está instalado fuera del PATH? Introduce la ruta completa del ejecutable.", // Already installed outside PATH?
  "agentInstall.pathSave": "Usar esta ruta", // Use this path
  "agentInstall.pathBrowse": "Examinar…", // Browse…
  "agentInstall.openTerminal": "Instalar en el terminal",
  "agentInstall.cancelling": "Cancelando…",
  "agentInstall.phaseDownload": "Descarga",
  "agentInstall.phaseExtract": "Extracción",
  "agentInstall.phaseVerify": "Verificación",
  "agentInstall.phaseRemove": "Eliminando…",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} MB`,
  "agentInstall.progressDownloaded": (done: string) => `${done} MB descargados`,
  "agentInstall.notInstalledBadge": "No instalado",
  "agentInstall.statusInstalled": "Instalado",
  "agentInstall.statusManaged": "Instalado por VelaTerm",
  "agentInstall.statusCustom": "Ruta personalizada",
  "agentInstall.statusBroken": "No se puede iniciar",
  "agentInstall.reinstall": "Reinstalar",
  "agentInstall.removeManaged": "Eliminar",
  "agentInstall.managedReadyDesc": (label: string) =>
    `VelaTerm ha descargado y verificado ${label}. Reinicia esta sesión para empezar a usarlo.`,
  "agentInstall.errNetwork":
    "No se pudo descargar el paquete de instalación. Comprueba tu conexión de red e inténtalo de nuevo.",
  "agentInstall.errChecksum":
    "El paquete descargado no superó la verificación de integridad. Inténtalo de nuevo.",
  "agentInstall.errCorrupt":
    "No se pudo descomprimir el paquete de instalación descargado. Inténtalo de nuevo.",
  "agentInstall.errBroken":
    "La instalación terminó, pero el ejecutable no pudo iniciarse. Prueba a reinstalarlo o consulta la documentación oficial.",
  "agentInstall.errNodeMissing":
    "Se requieren Node.js y npm para instalar este agente. Instala primero Node.js e inténtalo de nuevo.",
  "agentInstall.errIo":
    "No se pudieron escribir los archivos de instalación en el disco. Comprueba el espacio disponible y los permisos.",
  "agentInstall.errFailed":
    "No se pudo completar la instalación. Inténtalo de nuevo o ejecuta el siguiente comando en un terminal.",
  "agentInstall.errUnsupported":
    "La instalación automática no está disponible para este agente en tu sistema.",
  "agentInstall.errBusy":
    "Todavía está terminando otra tarea de instalación de este agente. Espera un momento.",
  "agentInstall.errRemoveFailed":
    "No se pudieron eliminar los archivos instalados. Cierra las sesiones activas e inténtalo de nuevo.",
  "agentInstall.errInUse": (label: string) =>
    `Cierra las sesiones activas de ${label} antes de eliminar esta instalación.`,
  "agentInstall.errDiskFull": (mb: string) =>
    `No hay suficiente espacio libre en disco (se requieren al menos ${mb} MB). Libera espacio e inténtalo de nuevo.`,
  "agentInstall.outdatedTitle": (label: string) => `${label} necesita una actualización`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `La versión instalada de ${label} (v${current}) es anterior a la versión mínima compatible (v${minimum}) para la vista de conversación.`,
  "agentInstall.updateNow": "Actualizar ahora",
  "agentInstall.updateAvailable": "Actualizar",
  "agentInstall.statusOutdated": "Actualización necesaria",
  "agentInstall.catalogInstalled": (count: number) => `Instalados (${count})`,
  "agentInstall.catalogAvailable": (count: number) => `Disponibles para instalar (${count})`,
  "agentInstall.catalogRefresh": "Actualizar lista",
  "agentInstall.catalogRefreshing": "Actualizando…",
  "agentInstall.catalogConfigure": "Configurar",
  "agentInstall.catalogHideConfig": "Listo",
  "agentInstall.autoUpdateLabel": "Actualizar automáticamente los agentes instalados por VelaTerm",
  "agentInstall.autoUpdateHint":
    "Descarga versiones más recientes en segundo plano cuando utilizas un agente gestionado por VelaTerm, sin interrumpir las sesiones activas.",
  "search.placeholder": "Buscar en el terminal", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "WYSIWYG", // WYSIWYG
  "doc.visual": "Visual",
  "doc.source": "Código fuente",
  "doc.compare": "Comparación",
  "doc.editorLoadFailed": "No se pudo cargar el editor Markdown.",
  "doc.imageOnly": "Aquí solo se pueden insertar archivos de imagen.",
  "doc.searchPlaceholder": "Buscar", // Find
  "doc.searchReplacePlaceholder": "Reemplazar", // Replace
  "doc.searchReplace": "Reemplazar", // Replace
  "doc.searchReplaceAll": "Todo", // All
  "doc.searchNoMatch": "Sin resultados", // No results
  "doc.searchCaseSensitive": "Coincidir mayúsculas", // Match case
  "doc.searchToggleReplace": "Alternar reemplazo", // Toggle replace
  "doc.fileTree": "Árbol de archivos", // File tree
  "doc.treeUp": "Carpeta superior", // Parent folder
  "doc.sidebar": "Barra lateral", // Sidebar
  "doc.unsaved": "Sin guardar", // Unsaved
  "doc.saveAsTitle": "Guardar como", // Save As
  "doc.saveAsName": "Nombre de archivo", // File name
  "doc.outline": "Esquema", // Outline
  "doc.outlineEmpty": "Sin encabezados", // No headings
  "doc.saving": "Guardando…", // Saving…
  "doc.overwriteConfirm":
    "Ya existe un archivo con ese nombre. Pulsa «Sobrescribir» para reemplazarlo.", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "Guardar", // Save
  "doc.externalChanged":
    "El archivo fue modificado en el disco (tienes cambios locales sin guardar).", // The file was modified on disk…
  "doc.reloadDiscard": "Recargar (descartar mis cambios)", // Reload (discard my changes)
  "doc.externalChangedClean": "El archivo fue modificado en el disco.", // The file was modified on disk.
  "doc.reload": "Recargar", // Reload
  "doc.ignore": "Ignorar", // Ignore
  "doc.loadingFile": (title) => `Cargando ${title}…`, // Loading {title}…
  "doc.closeTitle": "Cerrar documento", // Close Document
  "doc.unsavedBody": (title) => `«${title}» tiene cambios sin guardar.`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "Guardar y cerrar", // Save & Close
  "doc.closeNoSave": "Cerrar sin guardar", // Close Without Saving
  "doc.conflictTitle": "Conflicto al guardar", // Save Conflict
  "doc.conflictBody":
    "El archivo en el disco fue modificado externamente. ¿Sobrescribirlo igualmente con el contenido actual?", // The file on disk was modified externally…
  "doc.overwrite": "Sobrescribir", // Overwrite
  "doc.saveFailed": (err) => `Error al guardar: ${err}`, // Save failed: {err}
  "doc.closeTab": "Cerrar pestaña", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `Solo lectura: mostrando los primeros 10 MB de ${size}. Se desactivó guardar para no sobrescribir el resto del archivo.`,
  "doc.imgLoading": (title, size) => `Cargando ${title} (${size})…`, // Loading {title} ({size})…
  "doc.imgBeingWritten":
    "El archivo se está escribiendo; se recargará automáticamente cuando se estabilice.", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed":
    "No se puede mostrar esta imagen (formato no compatible o archivo dañado).", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "Ajustar", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed":
    "No se pudo cargar este archivo multimedia. Es posible que se haya movido o eliminado.", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed":
    "No se puede reproducir este archivo multimedia en VelaTerm (formato o códec no compatible).", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview":
    "Este tipo de archivo no se puede previsualizar en VelaTerm.", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "Exportar PDF", // Export PDF
  "doc.diagramError": "Error de diagrama", // Diagram error
  "doc.frontMatter": "Metadatos YAML", // Front matter
  "doc.focusMode": "Modo concentración", // Focus Mode
  "doc.typewriterMode": "Modo máquina de escribir", // Typewriter Mode
  "doc.statsLabel": "Estadísticas del documento", // Document statistics
  "doc.statWords": (n: number, count: string) => (n === 1 ? "1 palabra" : `${count} palabras`), // N words
  "doc.statCharacters": (n: number, count: string) => (n === 1 ? "1 carácter" : `${count} caracteres`), // N characters
  "doc.statLines": (n: number, count: string) => (n === 1 ? "1 línea" : `${count} líneas`), // N lines
  "doc.statMinutes": (_n: number, count: string) => `${count} min de lectura`, // N min read

  // ── Right information panel ──
  "panel.noSession": "Ninguna sesión seleccionada", // No session selected
  "panel.collapseSection": "Contraer sección", // Collapse section
  "panel.expandSection": "Expandir sección", // Collapse section
  "panel.openInEditor": "Abrir en el editor", // Open in Editor
  "panel.openInEditorTooltip":
    "Abrir en el editor de documentos del panel central (igual que el comando view)", // Open in the document editor…
  "panel.preview": "Vista previa", // Preview
  "panel.cantRead": "(no se puede leer este archivo)", // (cannot read this file)
  "panel.binary": "(archivo binario, sin vista previa)", // (binary file, no preview)
  "panel.truncated": "\n…(contenido truncado)", // …(content truncated)
  "panel.showHidden": "Mostrar archivos ocultos", // Show hidden files
  "panel.hideHidden": "Ocultar archivos ocultos", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "Nuevo archivo", // New File
  "files.newFolder": "Nueva carpeta", // New Folder
  "files.addFolder": "Añadir carpeta al espacio de trabajo", // Add Folder to Workspace
  "files.addFolderConfirm": "Añadir carpeta", // Add Folder
  "files.removeFolder": "Quitar carpeta del espacio de trabajo", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "Esta carpeta ya está abierta en el árbol de archivos.", // This folder is already open in the file tree.
  "files.folderMissing": "No encontrada", // Missing
  "files.nameLabel": "Nombre", // Name
  "files.newTooltip": "Nuevo archivo o carpeta", // New file or folder
  "files.openInTerminal": "Open in Terminal",
  "files.collapseAll": "Contraer todo", // Collapse All
  "files.openInBrowser": "Abrir en el explorador de archivos",
  "files.revealInFinder": "Show in File Manager",
  "files.copyPath": "Copy Path",
  "files.copyRelPath": "Copy Relative Path",
  "files.filterPlaceholder": "Filter files…",
  "files.filterTruncated": "Solo se muestran las primeras coincidencias. Escriba más para acotar los resultados.",
  "files.dblClickOpen": "Doble clic para abrir",
  "files.deleteConfirm": (name) =>
    `¿Eliminar "${name}"? Esto no se puede deshacer.`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) =>
    count === 1
      ? "¿Eliminar 1 elemento? Esto no se puede deshacer."
      : `¿Eliminar ${count} elementos? Esto no se puede deshacer.`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "El elemento ya existe", // Item already exists
  "files.pasteConflictBody": (name) =>
    `Ya existe un elemento llamado "${name}" en la carpeta de destino.`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `${current} de ${total}`, // {current} of {total}
  "files.pasteConflictApplyAll": "Aplicar a todos los conflictos restantes", // Apply to all remaining conflicts
  "files.pasteReplace": "Reemplazar", // Replace
  "files.pasteSkip": "Omitir", // Skip
  "files.pasteKeepBoth": "Conservar ambos", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "Transferencias", // Transfers
  "transfer.download": "Descargar", // Download
  "transfer.upload": "Subir archivos…", // Upload Files…
  "transfer.uploadTooltip": "Subir archivos a esta carpeta", // Upload files to this folder
  "transfer.clear": "Limpiar", // Clear
  "transfer.cancelled": "Cancelado", // Cancelled
  "transfer.failed": "Falló", // Failed
  "transfer.stalled": "Reconectando…", // Reconnecting…
  "transfer.downloading": "Descargando…", // Downloading…
  "transfer.savedToDownloads": "Guardado en Descargas", // Saved to Downloads
  "transfer.foldersUnsupported": "No se pueden subir carpetas.", // Folders can't be uploaded.
  "drop.browserFilesHint": "En el navegador, aquí solo se pueden soltar imágenes. Para usar otros archivos, súbalos primero al proyecto.", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "En el navegador, aquí solo se pueden pegar imágenes. Para usar otros archivos, súbalos primero al proyecto.", // In the browser, only images can be pasted here. To use other files, upload them to the project first.
  "files.copyFailed": "No se pudieron copiar algunos archivos. Compruebe que todavía existen y que tiene permiso de escritura en esta carpeta.", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "No se pudieron pegar algunos elementos. Compruebe que el origen existe y que tiene permiso de escritura en esta carpeta.", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) => (n === 1 ? "1 sesión" : `${n} sesiones`), // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `Clic para mostrar solo sesiones "${label}" en la barra lateral (clic de nuevo para quitar)`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `Fondo ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `Pestañas en segundo plano (límite ${max}; al superarlo se termina automáticamente la pestaña inactiva más antigua)`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) =>
    `Pestaña en segundo plano terminada: ${name} (límite superado)`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) =>
    `Acceso remoto por navegador activado: ${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "Permisos: Preguntar", // Perms: Ask
  "statusbar.permSkip": "Permisos: Omitir", // Perms: Skip
  "statusbar.notifyOn": "Notify: On", // TODO translate
  "statusbar.notifyOff": "Notify: Off", // TODO translate
  "statusbar.zoomGroup": "Zoom de la interfaz",
  "statusbar.zoomOut": "Alejar",
  "statusbar.zoomIn": "Acercar",
  "statusbar.zoomEdit": "Zoom de la interfaz · Haz clic para escribir un porcentaje (80–200 %)",
  "statusbar.zoomInput": "Porcentaje de zoom de la interfaz, de 80 a 200",
  "statusbar.permTooltip":
    "Modo de permisos de esta sesión · haz clic para cambiar (solo esta sesión)", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "Permisos de esta sesión", // This session's permissions
  "statusbar.permOptAsk": "Preguntar cada vez (predeterminado)", // Ask each time (default)
  "statusbar.permScopeHint":
    "Se aplica solo a esta sesión. Para los ajustes globales, ve a Ajustes ▸ Agentes.", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "Permiso cambiado. La sesión debe reiniciarse para aplicarlo. El reinicio reanuda la conversación actual, pero interrumpe cualquier tarea en curso. ¿Reiniciar ahora?", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "Reiniciar ahora", // Restart now
  "statusbar.permRestartLater": "Más tarde", // Later
  "statusbar.permScopeTitle": "¿Aplicar a?", // Apply to?
  "statusbar.permScopeSession": "Solo esta sesión", // This session only
  "statusbar.permScopeGlobal": "Predeterminado global", // Global default
  "statusbar.permScopeGlobalHint":
    "Se aplica ahora a esta sesión y pasa a ser el valor predeterminado para futuras sesiones de este tipo (sincronizado con Ajustes).", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ Procesando…", // ⏳ Working…
  "notify.asking": "❓ Necesita tu confirmación", // ❓ Needs your confirmation
  "notify.waiting": "✅ Respondido", // ✅ Replied
  "store.subtask": "Subtarea", // Subtask
  "store.splitPane": "División", // Split
  "export.failedTitle": "Error al exportar la sesión", // Failed to export session
  "export.contextSuffix": "contexto", // context

  // ── Error panel ──
  "err.renderTitle": "Error de renderizado", // Rendering Error
  "err.renderDesc":
    "Ocurrió un error inesperado. La información de abajo puede ayudar a localizar el problema.", // An unexpected error occurred…
  "err.reload": "Recargar", // Reload
  "err.uncaughtTitle": "Error no capturado", // Uncaught Error
  "err.uncaughtDesc":
    "La información de abajo puede ayudar a localizar el problema.", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser":
    "La reproducción de grabaciones aún no es compatible en el navegador", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) => `Error al subir la imagen (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "Mostrar",
  "login.hidePassword": "Ocultar",
  "login.passwordSaveFailed": "Conexión establecida, pero no se pudo guardar la contraseña en este dispositivo. Inténtalo de nuevo.",
  "login.connecting": "Conectando…", // Connecting…
  "login.remoteAccess": "Acceso remoto", // Remote Access
  "login.desc":
    "Introduce la contraseña de acceso para conectarte a este terminal.", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "Contraseña de acceso", // Access password
  "login.connect": "Conectar", // Connect
  "login.wrongPassword": "Contraseña incorrecta", // Wrong password
  "login.rateLimited":
    "Demasiados intentos. Espera un minuto y vuelve a intentarlo.", // Too many attempts. Please wait a minute and try again.
  "login.failed": "Error de inicio de sesión, inténtalo de nuevo", // Login failed, please try again
  "login.pairingRequired":
    "Este servidor requiere un enlace de emparejamiento. Abre el enlace generado en el panel de Acceso remoto de la app de escritorio.", // This server requires a pairing link
  "login.authFailed":
    "Error de autenticación. Comprueba la contraseña de acceso o abre un nuevo enlace de emparejamiento si se ha regenerado.", // Authentication failed, check password or use a new pairing link
  "dir.title": "Elegir directorio del proyecto", // Choose Project Directory
  "dir.up": "Subir un nivel", // Up one level
  "dir.newFolder": "Nueva carpeta", // New Folder
  "dir.newFolderPlaceholder": "Nombre de la carpeta", // Folder name
  "dir.empty": "(carpeta vacía)", // (empty folder)
  "dir.noMatch": "Sin elementos coincidentes", // No matching items
  "dir.showHidden": "Mostrar elementos ocultos", // Show hidden items
  "dir.importing": "Importando…", // Importing…
  "dir.choose": "Elegir", // Choose
  "dir.back": "Atrás", // Back
  "dir.forward": "Adelante", // Forward
  "dir.editPath": "Escribir una ruta", // Type a Path
  "dir.pathLabel": "Ruta de la carpeta", // Folder path
  "dir.filter": "Filtrar", // Filter
  "dir.places": "Accesos rápidos", // Places
  "dir.sectionLocations": "Ubicaciones", // Locations
  "dir.sectionDrives": "Este equipo", // This PC
  "dir.sectionProjects": "Proyectos", // Projects
  "dir.sectionRecent": "Recientes", // Recent
  "dir.placeHome": "Carpeta personal", // Home
  "dir.placeComputer": "Equipo", // Computer
  "dir.placeFileSystem": "Sistema de archivos", // File System
  "dir.cantOpen": "No se puede abrir esta carpeta.", // This folder cannot be opened.
  "dir.backTo": (path: string) => `Volver a ${path}`, // Back to ${path}
  "dir.goHome": "Ir a la carpeta personal", // Go to Home
  "dir.folder": "Carpeta", // Folder
  "location.label": "Ubicación", // Location
  "location.browse": "Examinar…", // Browse…
  "location.pickerTitle": "Elegir ubicación", // Choose Location
  "location.ready": "Se creará una carpeta nueva aquí.", // A new folder will be created here.
  "location.checking": "Comprobando…", // Checking…
  "location.missing": (path: string) => `${path} no existe o no se puede abrir.`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "Introduce una ruta completa.", // Enter a full path.
  "location.exists": "Ya existe un archivo o una carpeta con este nombre.", // A file or folder with this name already exists.
  "dir.go": "Ir", // Go
  "dir.pathPending": "Pulsa Intro o Ir para abrir esta ruta.", // Press Enter or Go to open this path.
  "dir.selectedFolder": "Carpeta seleccionada", // Selected folder
  "dir.openFolder": "Abrir carpeta", // Open Folder
  "location.local": "Local", // Local
  "location.server": "Servidor", // Server
  "location.host": "Host desconocido", // Unknown host
  "location.unknownOs": "Sistema desconocido", // Unknown system
  "location.hostUnavailable": "La información del host no está disponible.", // Host information is unavailable.
  "location.invalidName": "No se puede usar este nombre.", // This name cannot be used.
  "location.validationFailed": "No se pudo comprobar esta ubicación.", // This location could not be checked.
  "location.enterTarget": "Introduce una ubicación y un nombre.", // Enter a location and a name.
  "location.createTo": "Crear en", // Create at
  "clone.destination": "Clonar en", // Clone to
  "clone.ready": "Listo para clonar", // Ready to clone
  "clone.defaultBranch": "Rama predeterminada", // Default branch
  "createProject.createdRetry": "Se creó la carpeta, pero no se pudo importar el proyecto.", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "Reintentar importación", // Retry Import
  "doc.saveTo": "Guardar en", // Save to
  "doc.saveAsReopen": "Vuelve a abrir Guardar como desde el documento para guardarlo.", // Open Save As again from the document to save it.
  "clone.cancelClone": "Cancelar clonación", // Cancel Clone
  "conn.reconnecting": "Conexión perdida, reconectando…", // Connection lost, reconnecting…
  "conn.reconnectNow": "Reconectar ahora", // Reconnect now
  "conn.retrying": "Reconectando…", // Reconnecting…
  "conn.sshReconnecting": "Enlace SSH perdido, reconstruyendo el túnel…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown":
    "El enlace SSH está caído — pulsa «Reconectar ahora» para reintentar", // SSH link is down — press Reconnect now to try again
  "reqerr.title": "Error en la solicitud", // Request failed
  "reqerr.dismiss": "Cerrar", // Dismiss
  // ── Error Log panel ──
  "errlog.title": "Registro de errores", // Error Log
  "errlog.empty": "No hay errores registrados.", // No errors recorded.
  "errlog.copyAll": "Copiar todo", // Copy all
  "errlog.clear": "Borrar", // Clear
  "errlog.close": "Cerrar", // Close

  // ── Mobile ──
  "agentPicker.title": "Nueva sesión de agente",
  "agentPicker.search": "Buscar agentes y preajustes",
  "agentPicker.sibling": "Mismo nivel",
  "agentPicker.child": "Sesión secundaria",
  "agentPicker.targetSibling": (session: string, location: string) => `Crear al mismo nivel que «${session}» en ${location}.`,
  "agentPicker.targetChild": (session: string, location: string) => `Crear dentro de «${session}» en ${location}.`,
  "agentPicker.targetProject": (project: string) => `Crear en ${project}.`,
  "agentPicker.noProject": "Selecciona o abre un proyecto para crear una sesión de agente.",
  "agentPicker.selectProject": "Seleccionar proyecto",
  "agentPicker.recent": "Último utilizado",
  "agentPicker.noResults": (query: string) => `No hay agentes ni preajustes que coincidan con «${query}».`,
  "agentPicker.loadFailed": "No se pudieron cargar los agentes y preajustes. Vuelve a intentarlo.",
  "agentPicker.placementHint": "En la búsqueda: Tab cambia el nivel; ↑/↓ selecciona; Enter crea. Esc cierra.",
  "agentPicker.invalidTarget": "El grupo o la sesión principal seleccionados ya no están disponibles. Vuelve a seleccionar un proyecto.",
  "agentPicker.creating": "Creando…",
  "mobile.backConnections": "Volver a las conexiones",
  "mobile.loadSlow": "La carga está tardando más de lo previsto. Puedes volver a intentarlo o regresar a tus conexiones.",
  "mobile.connectionUnavailable": "Conexión no disponible",
  "mobile.pushTitle": "Notificaciones de tareas",
  "mobile.pushHint": "Las notificaciones muestran el nombre de la sesión y una breve vista previa de la respuesta, incluso en segundo plano o con la pantalla bloqueada. Este texto se envía a velaterm.com y al servicio de notificaciones push. No se envían contraseñas de conexión ni claves privadas SSH.",
  "mobile.pushEnable": "Activar notificaciones",
  "mobile.pushDisable": "Desactivar notificaciones",
  "mobile.pushTest": "Enviar notificación de prueba",
  "mobile.pushTestSent": "La notificación de prueba está en cola. Revisa el centro de notificaciones del sistema.",
  "mobile.pushDisabled": "Las notificaciones en segundo plano están desactivadas.",
  "mobile.pushEnabled": "Las notificaciones en segundo plano están activadas.",
  "mobile.pushNotConfigured": "Esta compilación no tiene configurado un servicio de notificaciones push.",
  "mobile.pushDenied": "Permite las notificaciones en los ajustes del sistema.",
  "mobile.pushRegistrationFailed": "No se pudo registrar el dispositivo. Inténtalo de nuevo.",
  "mobile.pushRelayUnavailable": "El servicio de retransmisión de notificaciones no está disponible. Inténtalo de nuevo.",
  "mobile.pushHostUnavailable": "El servidor remoto aún no tiene activadas las notificaciones en segundo plano. Actualízalo y vuelve a conectarte.",
  "mobile.pushDisclosure": "Las notificaciones en segundo plano utilizan Getui y el servicio push del fabricante del dispositivo. Para entregarlas, estos servicios procesan identificadores del dispositivo, información de red, nombres de sesiones y breves vistas previas de las respuestas. No se envían contraseñas de conexión ni claves privadas SSH.",
  "mobile.pushConnectHint": "Tras activar las notificaciones, abre una vez cada conexión para suscribirte.",
  "mobile.pushTarget": "Conexión de prueba",
  "mobile.copyConnection": "Copiar y editar",
  "mobile.copyConnectionHint": "Modifica la configuración a partir de esta conexión. Las credenciales guardadas se transfieren de forma segura. La conexión original no cambia; si la configuración es idéntica, se conserva la conexión existente.",
  "mobile.copyConnectionReused": "Esta configuración ya está guardada. Se ha conservado la conexión existente.",
  "mobile.inputOptions": "Opciones del mensaje",
  "mobile.connections": "Gestionar conexiones",
  "mobile.more": "Más acciones",
  "mobile.empty1": "No hay sesiones.", // No sessions.
  "mobile.noMatch": "No hay sesiones coincidentes", // No matching sessions
  "mobile.empty2":
    "Crea una en la aplicación de escritorio o en el navegador de un ordenador y aparecerá aquí automáticamente.", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ Atrás", // ‹ Back
  "mobile.selCopy": "Copiar", // Copy
  "mobile.selCancel": "Cancelar", // Cancel
  "mobile.compose": "Escribir un mensaje",
  "mobile.composePlaceholder": "Escriba un mensaje para enviarlo al terminal",
  "mobile.showTranscript": "Transcripción",
  "mobile.showTerminal": "Terminal",
  "mobile.newSession": "Nueva sesión",
  "mobile.newTerminal": "Nuevo terminal",
  "mobile.directInput": "Entrada directa por teclado",
  "mobile.workspaceTools": "Espacio de trabajo",
  "mobile.filesTab": "Archivos",
  "mobile.gitTab": "Git",
  "mobile.infoTab": "Detalles",
  "mobile.switchServer": "Conexiones",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "Conectando por SSH…",
  "mobile.phaseConfirming": "Confirma la huella digital del servidor",
  "mobile.phasePreparing": "Comprobando o preparando el servicio remoto…",
  "mobile.phaseForwarding": "Abriendo el túnel SSH…",
  "mobile.phaseReady": "Conectado",
  "mobile.phaseDisconnected": "Desconectado",
  "mobile.phaseError": "Error de conexión",
  "mobile.accountAndLogin": "Cuenta e inicio de sesión",
  "mobile.connectionService": "Servicio de conexión no disponible",
  "mobile.nativeOnly": "Las conexiones solo están disponibles en la aplicación para iOS o Android. El navegador solo permite previsualizar la interfaz.",
  "mobile.managedRemotely": "El servicio remoto gestiona los proyectos y las sesiones.",
  "mobile.buildInfo": (version: string, time: string) => `Aplicación v${version} · Compilada el ${time}`,
  "mobile.myDevices": "Mis dispositivos",
  "mobile.account": "Cuenta",
  "mobile.signedInHint": "Has iniciado sesión. Puedes ver los espacios de trabajo, proyectos y sesiones compartidos por los dispositivos de esta cuenta.",
  "mobile.manageAccount": "Administrar cuenta",
  "mobile.signOut": "Cerrar sesión",
  "mobile.viewMyDevices": "Ver mis dispositivos",
  "mobile.noDevices": "Todavía no se ha iniciado sesión en ningún dispositivo con esta cuenta.",
  "mobile.online": "En línea",
  "mobile.offline": "Sin conexión",
  "mobile.deviceNotSharing": "Este dispositivo todavía no comparte contenido.",
  "mobile.scopeMachine": "Todo el espacio de trabajo",
  "mobile.scopeProject": "Proyecto",
  "mobile.scopeSession": "Sesión",
  "mobile.sharingNotReady": "El contenido compartido todavía no está disponible. Revisa la configuración de uso compartido en ese dispositivo.",
  "mobile.deviceOffline": "El dispositivo está sin conexión. Abre VelaTerm en ese dispositivo y mantenlo conectado a la red.",
  "mobile.viewShared": "Ver contenido compartido →",
  "mobile.devicesUnavailable": "No se pudo cargar la lista de dispositivos. Inténtalo de nuevo.",
  "mobile.accountUnavailable": "No se pudo cargar el estado de la cuenta. Comprueba tu conexión de red e inténtalo de nuevo.",
  "mobile.signInTitle": "Iniciar sesión en VelaTerm",
  "mobile.signInHint": "Inicia sesión con tu correo electrónico y contraseña o con una cuenta de terceros para ver tus dispositivos y el contenido compartido.",
  "mobile.signIn": "Iniciar sesión",
  "mobile.checkSignIn": "Comprobar inicio de sesión",
  "mobile.waitingSignIn": "Esperando confirmación de inicio de sesión…",
  "mobile.workspaceTitle": "Tu espacio de trabajo",
  "mobile.workspaceHint": "Conéctate a un host remoto y continúa tu trabajo.",
  "mobile.newSsh": "+ Conexión SSH",
  "mobile.newUrl": "+ Conexión por URL",
  "mobile.scanToConnect": "Escanear código QR para conectar",
  "mobile.noConnections": "Aún no hay conexiones guardadas. Añade una conexión SSH o por URL, o abre Mis dispositivos para ver el contenido que comparten los dispositivos de tu cuenta.",
  "mobile.tapToConnect": "Toca para conectar →",
  "mobile.webPasswordSaved": "Contraseña de acceso guardada",
  "mobile.deleteConnectionTitle": "Eliminar conexión",
  "mobile.deleteConnectionConfirm": (name: string) => `¿Eliminar «${name}» y sus credenciales guardadas? Los proyectos remotos no se eliminarán.`,
  "mobile.connectionMissing": "No se encontró la conexión",
  "mobile.editConnection": "Editar conexión",
  "mobile.addSshHost": "Añadir conexión SSH",
  "mobile.addUrlConnection": "Añadir conexión por URL",
  "mobile.connectionName": "Nombre de la conexión",
  "mobile.serviceUrl": "Dirección del servicio",
  "mobile.scanToFill": "Rellenar con un código QR",
  "mobile.openingCamera": "Abriendo la cámara…",
  "mobile.scanCancelled": "Escaneo cancelado",
  "mobile.scanDone": "Se detectó la dirección del servicio. Revísala y selecciona Guardar y conectar.",
  "mobile.scanNativeOnly": "El escaneo de códigos QR solo está disponible en la aplicación para iOS o Android.",
  "mobile.webPasswordOptional": "Contraseña de acceso (opcional)",
  "mobile.keepPassword": "Deja el campo vacío para conservar la contraseña actual",
  "mobile.webPasswordLater": "También puedes introducirla después de conectar",
  "mobile.webPasswordSavedHint": "La contraseña de acceso está guardada y se usa automáticamente al volver a conectar. Si dejas el campo vacío, se conserva la contraseña guardada.",
  "mobile.webPasswordStorageHint": "La contraseña se guarda en el almacenamiento seguro del teléfono. También puedes elegir recordarla al introducirla después de conectar.",
  "mobile.sshHost": "Host SSH",
  "mobile.sshHostPlaceholder": "Nombre de host o dirección IP",
  "mobile.sshPort": "Puerto SSH",
  "mobile.username": "Nombre de usuario",
  "mobile.authMethod": "Autenticación",
  "mobile.authPassword": "Contraseña",
  "mobile.authKeyAndroid": "Clave privada (OpenSSH Ed25519 / RSA)",
  "mobile.authKey": "Clave privada (OpenSSH Ed25519)",
  "mobile.sshPassword": "Contraseña SSH",
  "mobile.privateKey": "Clave privada",
  "mobile.keepPrivateKey": "Deja el campo vacío para conservar la clave privada guardada",
  "mobile.pastePrivateKey": "Pega una clave privada OpenSSH",
  "mobile.passphraseOptional": "Frase de contraseña de la clave (opcional)",
  "mobile.keepPassphrase": "Deja el campo vacío para conservar la frase de contraseña actual",
  "mobile.sshSecretSavedHint": "Las credenciales SSH se guardan en el almacenamiento seguro del teléfono. Deja los campos vacíos al editar para conservarlas.",
  "mobile.remoteService": "Servicio remoto",
  "mobile.serviceAuto": "Buscar el servicio VelaTerm automáticamente",
  "mobile.serviceManual": "Usar el puerto de un servicio existente",
  "mobile.remotePort": "Puerto HTTP de bucle local del host remoto",
  "mobile.webPasswordAutoHint": "La contraseña de acceso está guardada y se usa automáticamente al volver a conectar.",
  "mobile.prepareService": "Descargar e iniciar el servicio VelaTerm si no hay ninguno disponible",
  "mobile.prepareServiceHint": "La preparación automática guarda un ejecutable con firma verificada, la configuración y los registros en ~/.velaterm/ en el host remoto y mantiene el servicio en ejecución. Requiere Python 3 y OpenSSL con compatibilidad con Ed25519; reutilizar un servicio existente o especificar su puerto no requiere estas herramientas.",
  "mobile.saveConnection": "Guardar conexión",
  "mobile.saveAndConnect": "Guardar y conectar",
  "mobile.loginOpening": "Abriendo la página de inicio de sesión en el navegador…",
  "mobile.loginFinishInBrowser": "Completa el inicio de sesión en la ventana del navegador y vuelve a la aplicación.",
  "mobile.loginChecking": "Comprobando el estado de inicio de sesión…",
  "mobile.loginSuccess": "Sesión iniciada.",
  "mobile.loginWaiting": "Esperando confirmación de inicio de sesión. Tu cuenta y la lista de dispositivos se actualizarán automáticamente al completar el inicio de sesión.",
  "mobile.loginExpired": "La solicitud de inicio de sesión ha caducado. Vuelve a iniciar sesión.",
  "mobile.loginRetrying": "El servicio de cuentas no está disponible temporalmente. Se está reintentando. No es necesario volver a iniciar sesión.",

  // ── Other shared components ──
  "splitter.dragToResize": "Arrastra para redimensionar", // Drag to resize
  "transport.wsDisconnected": "WebSocket desconectado", // WebSocket disconnected
  "transport.wsConnectFailed": "Fallo de conexión WebSocket", // WebSocket connection failed
  "transport.cmdFailed": "El comando falló", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `Comando no disponible para clientes remotos: ${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `Clave de configuración no modificable por clientes remotos: ${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `Los clientes remotos no pueden acceder a archivos del directorio de datos de la aplicación: ${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe（editor WYSIWYG）──
  "crepe.placeholder": "Escribe texto, o pulsa / para el menú de inserción", // Type text, or press / for the insert menu
  "crepe.textGroup": "Texto", // Text
  "crepe.paragraph": "Texto", // Text
  "crepe.h1": "Título 1", // Heading 1
  "crepe.h2": "Título 2", // Heading 2
  "crepe.h3": "Título 3", // Heading 3
  "crepe.h4": "Título 4", // Heading 4
  "crepe.h5": "Título 5", // Heading 5
  "crepe.h6": "Título 6", // Heading 6
  "crepe.quote": "Cita", // Quote
  "crepe.divider": "Divisor", // Divider
  "crepe.listGroup": "Lista", // List
  "crepe.bulletList": "Lista con viñetas", // Bullet List
  "crepe.orderedList": "Lista numerada", // Ordered List
  "crepe.taskList": "Lista de tareas", // Task List
  "crepe.advancedGroup": "Insertar", // Insert
  "crepe.image": "Imagen", // Image
  "crepe.codeBlock": "Bloque de código", // Code Block
  "crepe.table": "Tabla", // Table
  "crepe.math": "Fórmula", // Math
  "crepe.linkPlaceholder": "Pega o escribe un enlace…", // Paste or type a link…
  "crepe.upload": "Subir", // Upload
  "crepe.uploadImage": "Subir imagen", // Upload Image
  "crepe.orPasteImageLink": "o pega un enlace de imagen", // or paste an image link
  "crepe.imageCaption": "Pie de imagen", // Image caption
  "crepe.confirm": "Confirmar", // Confirm
  "crepe.searchLanguage": "Buscar lenguaje", // Search language
  "crepe.noResult": "Sin resultados", // No results
  "crepe.edit": "Editar", // Edit
  "crepe.collapse": "Plegar", // Collapse
  // ── Panel derecho / barra inferior ──
  "info.project": "Proyecto", // Project
  "info.collection": "Colección", // Collection
  "panel.sessionInfo": "Información de sesión", // Session info
  "panel.gitTitle": "Estado de Git", // Git status
  "panel.gitProbing": "Comprobando…", // Checking…
  "panel.gitNotRepo": "No es un repositorio Git", // Not a Git repository
  "panel.gitBranch": "Rama", // Branch
  "panel.gitStaged": "Preparado", // Staged
  "panel.gitUnstaged": "Modificado", // Changed
  "panel.gitUntracked": "Sin seguimiento", // Untracked
  "bottombar.running": "En ejecución", // Running
  "bottombar.collapseTasks": "Contraer tareas", // Collapse tasks
  "bottombar.expandTasks": "Expandir tareas", // Expand tasks
  "bottombar.sound": "🔔 Sonido", // 🔔 Sound
  "bottombar.muted": "🔕 Silencio", // 🔕 Muted
  "bottombar.overview": "Resumen de sesiones", // Sessions overview
  "bottombar.noSessions": "Sin sesiones", // No sessions
  "doc.pdfFilter": "Archivo PDF", // PDF file
  // ── auto update ──
  "updater.title": "Check for Updates", // TODO translate
  "updater.upToDate": "You're already on the latest version.", // TODO translate
  "updater.failed": (err) => `Update check failed: ${err}`, // TODO translate
  "updater.available": "Update available", // TODO translate
  "updater.versionLine": (version, current) =>
    `Version ${version} — you're on ${current}`, // TODO translate
  "updater.noNotes": "No release notes were published for this version.", // TODO translate
  "updater.updateNow": "Update now", // TODO translate
  "updater.later": "Later", // TODO translate
  "updater.skipVersion": "Skip this version", // TODO translate
  "updater.skipVersionHint":
    "Stop reminding me about this version. You can still install it later from Check for Updates.", // TODO translate
  "updater.downloadingPct": (pct) => `Downloading… ${pct}%`, // TODO translate
  "updater.downloadingBytes": (mb) => `Downloading… ${mb} MB`, // TODO translate
  "updater.installing": "Installing…", // TODO translate
  "updater.installed": "Update installed. Restart to finish.", // TODO translate
  "updater.restartNow": "Restart now", // TODO translate
  "updater.retry": "Try again", // TODO translate
  "updater.downloadFailed": (err) => `Update failed: ${err}`, // TODO translate
  "updater.hide": "Hide", // TODO translate
  "updater.hideHint":
    "Keep downloading in the background. Progress stays in the status bar.", // TODO translate
  "updater.downloadManually": "Descargar manualmente",
  "updater.downloadManuallyHint": "Abre la página de descargas en el navegador.",
  "updater.windowsNotice":
    "VelaTerm will close while the installer runs, then reopen on its own.", // TODO translate
  "updater.portableNotice":
    "Esta versión portátil no se actualiza automáticamente. Descargue la nueva versión y sustituya esta carpeta por ella; se conservan su configuración y sus sesiones.",
  "updater.installingWindows":
    "Installing… VelaTerm is about to close. The installer will finish the update and reopen it.", // TODO translate
  "statusbar.updateAvailable": (version) => `Update ${version}`, // TODO translate
  "statusbar.updateDownloading": (pct) => `Updating… ${pct}%`, // TODO translate
  "statusbar.updateInstalling": "Installing…", // TODO translate
  "statusbar.updateReady": "Restart to update", // TODO translate
  "statusbar.updateFailed": "Update failed", // TODO translate
  "statusbar.updateTooltip": "Click for details", // TODO translate
  "statusbar.skillsAvailable": "Instalar Vela Skills",
  "skills.title": "Instalar Vela Skills",
  "skills.subtitle": "Tras la instalación, Claude Code y Codex pueden usar las siguientes funciones de VelaTerm en una conversación, por ejemplo /vspawn en Claude Code o $vspawn en Codex.",
  "skills.vspawn": "Crea una sesión secundaria que se encarga de una tarea.",
  "skills.vspawnTree": "Crea una sesión secundaria con su propio worktree.",
  "skills.vopen": "Abre un archivo o una página web en VelaTerm.",
  "skills.vartifact": "Muestra el trabajo visual como una página HTML en vivo junto a la sesión.", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "Lee la conversación de otra sesión.",
  "skills.vask": "Hace una pregunta sobre otra sesión y obtiene una respuesta breve.",
  "skills.vsearch": "Busca en las conversaciones de todas las sesiones.",
  "skills.vstat": "Muestra qué sesiones están trabajando o esperando una entrada.",
  "skills.vtell": "Envía un mensaje a otra sesión.",
  "skills.vkb": "Consulta CodeGraph y la base de conocimientos del proyecto.",
  "skills.vapp": "Permite que el agente maneje VelaTerm; tú confirmas cada acción.",
  "skills.settingsHint": "También puede instalarlas más adelante en Ajustes > Avanzado.",
  "skills.installFailed": (err) => `No se pudo completar la instalación: ${err}`,
  "skills.dontRemind": "No volver a recordar",
  "skills.later": "Más tarde",
  "skills.install": "Instalar",
  "skills.installing": "Instalando…",

  // ── Vista de conversación (la sesión del agente leída como diálogo) ──
  "session.showConversation": "Vista de conversación",
  "session.showTerminal": "Vista de terminal",
  "session.switchTitle": "Cambiar de vista reinicia el agente",
  "session.switchBody": "El turno en curso se interrumpirá. La conversación se conserva.",
  "session.switchBodyBackground": "Las tareas en segundo plano que inició el agente pueden detenerse, y el agente no sabrá cuándo terminan. La conversación se conserva.",
  "session.switchConfirm": "Cambiar",
  "session.terminalViewHint": "Haga clic aquí para volver a la vista de terminal.",
  "session.loading": "Leyendo la conversación…",
  "session.unavailable": "Esta conversación aún no se puede leer",
  "session.working": "Trabajando…",
  "session.thinking": "Razonamiento",
  "session.toolRunning": "en curso",
  "session.toolUnknown": "Herramienta",
  "session.toolFailed": "Falló",
  "session.toolNoDetail": "No se registró nada más",
  "session.showMore": (n: number) => `Mostrar ${n} caracteres más`,
  "session.showLess": "Mostrar menos",
  "session.composerHint": "Escribe al agente · Intro envía, Mayús+Intro salta de línea",
  "session.send": "Enviar",

  // ── Motor de conversación (una sesión gobernada por protocolo) ──
  "chat.empty": "Escriba en el campo inferior para iniciar la conversación.",
  "chat.interrupt": "Detener",
  "chat.interruptTooltip": "Detener · Esc",
  "chat.allow": "Permitir",
  "chat.deny": "Denegar",
  "chat.permissionAsk": (tool: string) => `${tool} pide ejecutarse`,
  "chat.exited": (code: number) => `El agente se detuvo (código ${code})`,
  "chat.modeNextTurn": "En el próximo turno",
  "chat.modePendingHint": (current: string, next: string) =>
    `Permisos actuales: ${current}. ${next} se aplicará en el próximo turno; el turno actual continuará sin cambios.`,
  "chat.modeTooltip": "Modo de permisos",
  "chat.collaborationModeTooltip": "Modo de colaboración",
  "chat.collaborationMode.default": "Predeterminado",
  "chat.collaborationMode.defaultHint":
    "Avanza directamente y solo pregunta cuando hace falta una decisión",
  "chat.collaborationMode.plan": "Planificación",
  "chat.collaborationMode.planHint":
    "Analiza la tarea y prepara un plan; las preguntas pueden mostrarse en tarjetas interactivas",
  "chat.moreOptions": "Más",
  "chat.modelTooltip": "Modelo",
  "chat.keepChoice": "Predeterminado",
  "chat.keepChoiceFor": (model) => `Predeterminado para ${model}`,
  "chat.followModelDefault": (agent: string) => `Usar el modelo predeterminado de ${agent}`,
  "chat.followModelDefaultHint": "Utiliza el modelo definido en la configuración del agente.",
  "chat.savedModelDefault": "Predeterminado de la app",
  "chat.catalogWebsite": "Catálogo de modelos del sitio web",
  "chat.catalogCache": "Catálogo de modelos en caché",
  "chat.catalogBundled": "Catálogo de modelos incluido",
  "chat.catalogChecked": (time: string) => `Última comprobación: ${time}`,
  "chat.catalogFailed": "No se pudo actualizar. El catálogo anterior sigue disponible.",
  "chat.catalogRefresh": "Actualizar",
  "chat.modelsCliOutdated": "Esta versión de Claude Code no puede mostrar su lista de modelos. Actualice Claude Code para ver todos los modelos disponibles.",
  "chat.modelsLoadFailed": "No se pudo cargar la lista de modelos.",
  "chat.modelsEmpty": "No hay modelos disponibles.",
  "chat.modelDefault": "Modelo predeterminado",
  "chat.mode.default": "Preguntar siempre",
  "chat.mode.agentDefault": "Predeterminado del agente",
  "chat.mode.acceptEdits": "Aceptar ediciones",
  "chat.mode.plan": "Modo plan",
  "chat.permissionRestart.unconfirmed": "Se perdió la conexión. No se pudo confirmar el cambio de permisos. Vuelva a conectarse para comprobar los permisos actuales de la sesión.",
  "permission.stateUnavailable": "Estado de permisos no disponible",
  "permission.currentUnknown": "Permisos actuales sin confirmar",
  "permission.notRunning": "Sin ejecutar",
  "permission.applied": "Aplicado",
  "permission.nextTurn": "Se aplica al siguiente mensaje",
  "permission.restart": "Se aplica al reiniciar esta sesión",
  "permission.nextStart": "En el próximo inicio",
  "permission.defaultHint": "Permiso predeterminado para las sesiones nuevas. Las sesiones existentes conservan su propia configuración de permisos.",
  "chat.permissionRestart.title": "¿Reiniciar para omitir las confirmaciones?",
  "chat.permissionRestart.body": "Claude debe reiniciarse para omitir las confirmaciones. Se interrumpirá la respuesta actual y se conservará el historial de la conversación. Cuando el cambio se complete, se omitirán las confirmaciones de permisos.",
  "chat.permissionRestart.confirm": "Reiniciar y aplicar",
  "chat.permissionRestart.busy": "Reiniciando…",
  "chat.permissionRestart.failed": (detail: string) => "No se pudo cambiar el permiso. Se conserva el modo anterior. " + detail,
  "chat.permissionRestart.tasks": "Procese o elimine los mensajes en cola y detenga las tareas en segundo plano antes de reiniciar.",
  "chat.permissionRestart.stale": "El proceso de la sesión ha cambiado. Vuelva a seleccionar «Sin preguntar».",
  "chat.permissionRestart.noHistory": "Todavía no se puede reanudar esta conversación. Espere a que termine la inicialización e inténtelo de nuevo.",
  "chat.mode.bypassPermissions": "Sin preguntar",
  "chat.mode.readOnly": "Solo lectura",
  "chat.mode.fullAccess": "Acceso total",
  "chat.placeholder": "Escribe al agente, o usa /comandos, /habilidades y @archivos",
  "chat.command.clearDescription": "Archivar esta sesión e iniciar una conversación nueva",
  "chat.command.resumeDescription": "Reanudar una conversación anterior de Claude en este directorio",
  "chat.resume.title": "Reanudar conversación anterior de Claude",
  "chat.resume.searchPlaceholder": "Filtrar por título o ID de conversación…",
  "chat.resume.empty": "No se encontraron conversaciones anteriores de Claude para este directorio.",
  "chat.resume.current": "Actual",
  "chat.resume.resuming": "Reanudando…",
  "chat.command.renameDescription": "Cambiar el nombre de esta pestaña de sesión",
  "chat.command.renameHint": "<nuevo nombre>",
  "chat.command.renameEmpty": "Indique un nuevo nombre después de /rename.",
  "chat.command.colorDescription": "Aplicar color a esta pestaña de sesión (default para restablecer)",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "Elija uno de: red, blue, green, yellow, purple, orange, pink, cyan o default.",
  "chat.command.rewindDescription": "Elegir qué revertir desde el último mensaje del usuario",
  "chat.command.rewindUnavailable":
    "Para revertir debe haber un mensaje del usuario completado y no puede haber turnos activos, mensajes en cola ni solicitudes de permiso.",
  "chat.effortTooltip": "Esfuerzo de razonamiento",
  "chat.effortDefault": "Razonamiento",
  "chat.effort.auto": "Automático",
  "chat.effort.low": "Bajo",
  "chat.effort.medium": "Medio",
  "chat.effort.high": "Alto",
  "chat.effort.xhigh": "Muy alto",
  "chat.effort.max": "Máximo",
  "chat.effort.ultra": "Extremo",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "Agente",
  "chat.effort.minimal": "Mínimo",
  "chat.filterPlaceholder": "Filtrar",
  "chat.placeholderOpencode": "Escribe al agente; puedes usar /comandos y @archivos, o empezar con ! para ejecutar un comando de shell",
  "chat.command.compactDescription": "Resumir la conversación para liberar contexto",
  "chat.command.undoDescription": "Revertir el último mensaje y los cambios de archivos que provocó",
  "chat.command.redoDescription": "Restaurar lo que revirtió el último deshacer",
  "chat.command.shareDescription": "Crear un enlace para compartir esta conversación",
  "chat.command.unshareDescription": "Dejar de compartir esta conversación",
  "chat.mode.auto": "Modo automático",

  // ── Una pregunta del agente, respondida como formulario ──
  "chat.question.heading": "El agente tiene una pregunta",
  "chat.question.submit": "Enviar",
  "chat.question.next": "Siguiente",
  "chat.question.dismiss": "Descartar",
  "chat.question.skip": "Omitir",
  "chat.question.answerPlaceholder": "Escribe tu respuesta",
  "chat.question.otherPlaceholder": "Otra respuesta",
  "chat.question.answeredHeading": (n: number) =>
    n === 1 ? "1 pregunta respondida" : `${n} preguntas respondidas`,
  "chat.question.blankAnswer": "Sin responder",

  // ── Un plan a la espera de aprobación ──
  "chat.plan.heading": "Plan a la espera de aprobación",
  "chat.plan.tab": "Plan",
  "chat.plan.openTab": "Abrir en una pestaña",
  "chat.plan.implement": "Aprobar y ejecutar",
  "chat.plan.reject": "Rechazar",

  "chat.delegatedPermission.fromExecutor": (name: string) =>
    `La sesión de ejecución «${name}» solicita permiso de ejecución`,
  "chat.delegatedPermission.fromReviewer": (name: string) =>
    `La sesión de revisión «${name}» solicita permiso de ejecución`,
  "chat.delegatedPermission.openExecutor": "Abrir sesión de ejecución",
  "chat.delegatedPermission.openReviewer": "Abrir sesión de revisión",
  "chat.delegatedPermission.ruleScope": (name: string) =>
    `Las reglas permanentes de permiso solo se aplican a la sesión «${name}».`,
  "chat.orchestratedExecutorNotice":
    "Esta sesión de ejecución está coordinada por la sesión de mando. Envía instrucciones o confirmaciones en la sesión de mando.",
  "chat.goToPlanningSession": "Ir a la sesión de mando",
  "chat.unlockExecutorInput": "Desbloquear entrada temporalmente",
  "chat.orchestratedExecutorUnlockedHint":
    "La entrada se ha desbloqueado temporalmente para diagnóstico. Envía las instrucciones de orquestación en la sesión de mando.",
  "chat.backToPlanningSession": "Volver a la sesión de mando",
  "chat.lockExecutorInput": "Bloquear entrada",

  // ── Mensajes escritos mientras el agente trabaja ──
  "chat.placeholderBusy": "Escribe un mensaje; se enviará cuando termine este turno",
  "chat.queueTooltip": (combo: string) => `Se enviará cuando termine este turno · ${combo} lo envía ahora`,
  "chat.queue.pending": "Mensajes pendientes",
  "chat.queue.view": "Ver mensaje completo",
  "chat.queue.edit": "Editar",
  "chat.queue.remove": "Eliminar",

  // ── Imágenes pegadas o soltadas en el redactor ──
  "chat.attach.remove": "Quitar esta imagen",
  "chat.attach.tooMany": (max: number) => `Un mensaje puede incluir hasta ${max} imágenes`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name} supera los ${mb} MB y no se adjuntó`,
  "chat.attach.unreadable": (name: string) => `No se pudo leer ${name}`,
  // ── Shell mode: `!` runs a command in the session's shell ──
  "chat.findings.count": (n: number) => (n === 1 ? "1 problema encontrado" : `${n} problemas encontrados`),
  "chat.findings.none": "No se encontraron problemas",
  "chat.shell.title": "Comando de shell",
  "chat.shell.running": "En ejecución…",
  "chat.shell.cancel": "Cancelar",
  "chat.shell.cancelled": "Cancelado",
  "chat.shell.exitCode": (code: number) => `Código de salida ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "La salida anterior se ha truncado. Solo se conserva la más reciente.",
  "chat.shell.outputIncomplete": "La captura terminó antes de que se cerraran todos los flujos de salida. Es posible que falte parte de la salida.",
  "chat.shell.emptyCommand": "Introduce un comando después de ! para ejecutarlo en la shell.",
  "chat.shell.noImages": "Los comandos de shell no pueden incluir imágenes. Elimina el archivo adjunto o envíalo como mensaje.",
  "chat.shell.alreadyRunning": "Todavía hay un comando de shell en ejecución en esta conversación. Cancélalo o espera a que termine.",
  "chat.shell.unsupported": "La ejecución de comandos de shell con ! no está disponible en Windows.",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "Compactando la conversación…",
  "chat.compaction.manual": "Contexto compactado",
  "chat.compaction.auto": "Contexto compactado automáticamente",
  "chat.compaction.from": (tokens: string) => `desde ${tokens} tokens`,
  "chat.wake.label": "Tarea en segundo plano finalizada",
  // N steps
  "chat.subagent.steps": (n: number) => (n === 1 ? "1 paso" : `${n} pasos`),
  "chat.subagent.tokens": (tokens: string) => `${tokens} tokens`,
  "chat.rewind.edit": "Editar",
  "chat.rewind.editSend": "Revisar y reenviar",
  "chat.rewind.editConfirm": "Eliminar y reenviar",
  "chat.rewind.editWarning": "El mensaje original y todos los mensajes posteriores se eliminarán permanentemente. El mensaje editado se enviará desde este punto. Los cambios en los archivos no se desharán.",
  "chat.rewind.inactive": "El proceso de conversación no está en ejecución. Estas acciones estarán disponibles cuando se inicie.",
  "chat.rewind.unsupported": "El agente conectado no ofrece esta acción actualmente.",
  "chat.rewind.latestOnly": "El agente conectado solo puede retroceder desde el último mensaje.",
  "chat.rewind.appliesOnSend": "El agente aplicará el retroceso cuando envíe el siguiente mensaje. Hasta entonces, la conversación y los archivos no cambian.",
  "chat.rewind.title": "Volver a este punto",
  "chat.rewind.warning": "Esta acción no se puede deshacer.",
  "chat.rewind.conversation": "Retroceder la conversación",
  "chat.rewind.files": "Restaurar archivos",
  "chat.rewind.both": "Retroceder la conversación y restaurar archivos",
  "chat.rewind.confirm.conversation": "¿Eliminar este mensaje y todo lo posterior?",
  "chat.rewind.confirm.files": "¿Restaurar los archivos al estado anterior a este mensaje?",
  "chat.rewind.confirm.both": "¿Eliminar este turno y restaurar los archivos que modificó?",
  "chat.rewind.unavailable": "No hay un punto de restauración de archivos para este mensaje.",
  "chat.rewind.previewing": "Comprobando el punto de restauración…",
  "chat.rewind.cancel": "Dejar como está",
  "chat.rewind.apply": "Retroceder",
  "chat.rewind.applying": "Retrocediendo…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `Se ${files === 1 ? "modificará" : "modificarán"} ${files} ${files === 1 ? "archivo" : "archivos"}: +${insertions} −${deletions}. Esta acción no se puede deshacer.`,
  // ── Reglas permanentes que ofrece una solicitud de permiso, adoptadas con un clic ──
  "chat.suggest.modeSession": (mode: string) => `${mode} en esta sesión`,
  "chat.suggest.mode": (mode: string) => `Cambiar a ${mode}`,
  "chat.suggest.allowSession": (rule: string) => `Permitir ${rule} en esta sesión`,
  "chat.suggest.allowAlways": (rule: string) => `Permitir ${rule} siempre`,
  "chat.suggest.dirSession": (dirs: string) => `Permitir el acceso a ${dirs} en esta sesión`,
  "chat.suggest.dirAlways": (dirs: string) => `Permitir el acceso a ${dirs} siempre`,
  // ── Codex: reglas de red permanentes, intervenir, comandos propios y los chips de velocidad y tono ──
  "chat.suggest.networkAlways": (host: string) => `Permitir siempre el acceso de red a ${host}`,
  "chat.steer": "Añadir indicación",
  "chat.stopping": "Deteniendo el turno actual…",
  "chat.stopped": "Turno actual detenido",
  "chat.steerAccepted": "Indicación enviada",
  "chat.steerTooltip": (combo: string) => `${combo} lo añade al turno en curso`,
  "chat.command.reviewDescription": "Revisar el código e informar de lo que requiere atención",
  "chat.command.reviewHint": "[branch <nombre> | commit <sha> | instrucciones]",
  "chat.command.startTimeout": "El agente no abrió su sesión a tiempo",
  "chat.serviceTierTooltip": "Velocidad",
  "chat.serviceTier.default": "Velocidad estándar",
  "chat.personalityTooltip": "Tono",
  "chat.personality.default": "Tono predeterminado",
  "chat.personality.none": "Neutral",
  "chat.personality.friendly": "Cordial",
  "chat.personality.pragmatic": "Pragmático",
  // ── Conversación larga: las tandas de llamadas a herramientas caben en una línea, con vuelta al final ──
  "chat.toolRun.count": (n: number) => `${n} llamadas a herramientas`,
  "chat.toolRun.tooltip": "Ver cada llamada",
  "chat.backToEnd": "Volver al mensaje más reciente",
  "chat.turnFold.hide": "Ocultar pasos",
  "chat.turnFold.show": (n: number) => (n === 1 ? "Mostrar 1 paso" : `Mostrar ${n} pasos`),
  "chat.turnFold.hideAll": "Ocultar todos los pasos",
  "chat.turnFold.showAll": "Mostrar todos los pasos",
  "chat.elicitation.heading": (server: string) => `${server} solicita datos`,
  "chat.elicitation.cancel": "Cancelar",
  "chat.elicitation.decline": "Rechazar",
  "chat.elicitation.submit": "Enviar",
  "chat.elicitation.done": "Listo",
  "chat.elicitation.choose": "Elegir…",
  "chat.effort.off": "Desactivado",
  "chat.effort.offHint": "Sin razonamiento extendido",
  "chat.fastMode.label": "Rápido",
  "chat.fastMode.on": "El modo rápido está activado",
  "chat.fastMode.off": "El modo rápido está desactivado",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "Activado",
  "chat.chrome.off": "Desactivado",
  "chat.chrome.tooltipOn": "Claude in Chrome está activado",
  "chat.chrome.tooltipOff": "Claude in Chrome está desactivado",
  "chat.auth.login": "Iniciar sesión",
  "chat.auth.logout": "Cerrar sesión",
  "chat.auth.confirmLogout": "Confirmar cierre de sesión",
  "chat.auth.logoutConfirm": (provider: string) => `¿Cerrar la sesión de ${provider} en este equipo? Se eliminarán las credenciales compartidas, lo que afectará a las demás sesiones que las utilicen. Se conservará el historial de conversaciones.`,
  "chat.auth.signingOut": "Cerrando sesión…",
  "chat.auth.signedOut": (provider: string) => `Se ha cerrado la sesión de ${provider}. Inicia sesión para continuar esta conversación.`,
  "chat.auth.logoutFailed": "No se pudo confirmar el cierre de sesión. Inténtalo de nuevo.",
  "chat.auth.wait": "Espera a que termine la tarea actual antes de cambiar de cuenta.",
  "chat.auth.title": (provider: string) => `Cuenta de ${provider}`,
  "chat.auth.start": "Volver a iniciar sesión",
  "chat.auth.required": (provider: string) => `Tu sesión de ${provider} ya no es válida. Vuelve a iniciar sesión para continuar.`,
  "chat.auth.starting": "Preparando el inicio de sesión…",
  "chat.auth.pending": "Abre la página de autorización e introduce este código. Esta vista se actualizará cuando finalice el inicio de sesión.",
  "chat.auth.success": "Sesión iniciada. Puedes enviar un mensaje para continuar esta conversación.",
  "chat.auth.failed": "No se pudo completar el inicio de sesión. Inténtalo de nuevo. Comprueba que la autenticación mediante código de dispositivo esté habilitada en ChatGPT y que tu versión de Codex CLI la admita.",
  "chat.auth.canceled": "Inicio de sesión cancelado. Puedes volver a intentarlo en cualquier momento.",
  "chat.auth.scope": (provider: string) => `Al iniciar sesión se actualiza la cuenta de ${provider} utilizada en este equipo. Las demás sesiones que compartan estas credenciales también usarán esa cuenta.`,
  "chat.auth.canceling": "Cancelando el inicio de sesión…",
  "chat.auth.submitting": "Verificando el código de autorización…",
  "chat.auth.claude.pending": "Abre la página de autorización, inicia sesión y pega el código completo que aparece.",
  "chat.auth.claude.failed": "No se pudo completar el inicio de sesión. Inténtalo de nuevo y comprueba que tu versión de Claude CLI admita la autorización de cuentas.",
  "chat.auth.claude.code": "Código de autorización",
  "chat.auth.claude.submit": "Enviar código",
  "chat.auth.claude.invalidCode": "Pega el código completo de este intento de autorización, incluida la parte que aparece después de #.",
  "chat.auth.claude.externalAuth": "Las claves de API y los demás métodos de autenticación configurados no se modificarán.",
  "chat.auth.antigravity.pending": "Abre la página de autorización, inicia sesión con Google y pega el código de autorización o la URL de redirección que aparece.",
  "chat.auth.antigravity.failed": "No se pudo completar el inicio de sesión. Inténtalo de nuevo y comprueba que tu versión de Antigravity CLI admita la autorización de cuentas.",
  "chat.auth.antigravity.code": "Código de autorización o URL de redirección",
  "chat.auth.antigravity.invalidCode": "Pega el código de autorización o la URL de redirección de este intento de inicio de sesión, sin espacios.",
  "chat.auth.open": "Abrir página de autorización",
  "chat.auth.zcode.required": "Inicia sesión en ZCode con tu cuenta de Z.ai o BigModel para usar esta conversación.",
  "chat.auth.zcode.pending": "Abre la página de autorización y concede el acceso. Esta vista se actualizará cuando finalice el inicio de sesión.",
  "chat.auth.zcode.failed": "No se pudo completar el inicio de sesión. Inténtalo de nuevo.",
  "chat.auth.zcode.zai": "Iniciar sesión con Z.ai",
  "chat.auth.zcode.bigmodel": "Iniciar sesión con BigModel",
  "chat.auth.zcode.noPlan.zai": "Has iniciado sesión en ZCode con Z.ai, pero esta cuenta de Z.ai no tiene ningún GLM Coding Plan disponible o ya agotó su cuota. Si contrataste el plan en BigModel, abre el menú «Cuenta de ZCode» y elige «Iniciar sesión con BigModel».",
  "chat.auth.zcode.noPlan.bigmodel": "Has iniciado sesión en ZCode con BigModel, pero esta cuenta de BigModel no tiene ningún GLM Coding Plan disponible o ya agotó su cuota. Si contrataste el plan en Z.ai, abre el menú «Cuenta de ZCode» y elige «Iniciar sesión con Z.ai».",
  "chat.auth.zcode.noModels.zai": "ZCode no encontró ningún GLM Coding Plan en tu sesión de Z.ai, así que no hay modelos disponibles. Abre el menú «Cuenta de ZCode» y elige «Iniciar sesión con Z.ai» para volver a iniciar sesión. Si contrataste el plan en BigModel, elige «Iniciar sesión con BigModel».",
  "chat.auth.zcode.noModels.bigmodel": "ZCode no encontró ningún GLM Coding Plan en tu sesión de BigModel, así que no hay modelos disponibles. Abre el menú «Cuenta de ZCode» y elige «Iniciar sesión con BigModel» para volver a iniciar sesión. Si contrataste el plan en Z.ai, elige «Iniciar sesión con Z.ai».",
  "chat.resetCredits.label": (n: string) => `Créditos de restablecimiento: ${n}`,
  "chat.resetCredits.title": "Créditos para restablecer los límites de Codex",
  "chat.resetCredits.unknown": "No se puede obtener el número de créditos de restablecimiento.",
  "chat.resetCredits.confirm": "Usar un crédito para restablecer los límites de uso de Codex que cumplan los requisitos. Esta acción no se puede deshacer.",
  "chat.resetCredits.reset": "Límites de uso restablecidos.",
  "chat.resetCredits.alreadyRedeemed": "Esta solicitud ya se completó correctamente.",
  "chat.resetCredits.nothingToReset": "Ningún límite de uso cumple los requisitos para restablecerse.",
  "chat.resetCredits.noCredit": "No hay créditos de restablecimiento disponibles.",
  "chat.resetCredits.error": "La solicitud falló o el saldo actual no está disponible. Actualiza el saldo o reintenta el restablecimiento pendiente.",
  "chat.resetCredits.busy": "Procesando…",
  "chat.resetCredits.retry": "Reintentar restablecimiento",
  "chat.resetCredits.use": "Usar un crédito",
  "chat.resetCredits.refresh": "Actualizar",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `Contexto: ${used} de ${max} tokens (${pct} %)`,
  "chat.usage.cost": (usd: string) => `Coste de la sesión: $${usd}`,
  "chat.usage.rateLimited": (resets: string) => `Límite de uso alcanzado; se restablece ${resets}`,
  "chat.usage.rateWarning": (pct: number, resets: string) =>
    `Límite de uso: ${pct} % consumido; se restablece ${resets}`,
  "chat.autoContinue.fiveHour": (time: string) => `Límite de uso de 5 horas alcanzado. Reanudación automática de la tarea: ${time}.`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `Límite de uso semanal alcanzado. Reanudación automática de la tarea: ${time}.`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `Límite de uso alcanzado. Reanudación automática de la tarea: ${time}.`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "Límite de uso alcanzado. Se desconoce la hora de restablecimiento, por lo que la tarea no continuará automáticamente.", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "Se volvió a alcanzar el límite de uso. La tarea ya no continuará automáticamente.", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "La tarea no pudo continuar automáticamente. Envía un mensaje para continuar.", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "Esta acción modifica tu configuración de usuario de Codex y afecta a otras conversaciones que la utilicen. ¿Continuar?",
  "chat.mcp.tooltip": "Servidores MCP",
  "chat.mcp.loading": "Leyendo la lista de servidores…",
  "chat.mcp.backendUnsupported": "El servidor VelaTerm conectado no admite la gestión de MCP. Actualícelo y reinícielo; después, vuelva a intentarlo.",
  "chat.mcp.none": "No hay servidores MCP configurados",
  "chat.mcp.tools": (n: number) => (n === 1 ? "1 herramienta" : `${n} herramientas`),
  "chat.mcp.reconnect": "Reconectar",
  "chat.mcp.disable": "Desactivar",
  "chat.mcp.enable": "Activar",
  "chat.mcp.status.connected": "Conectado",
  "chat.mcp.status.disabled": "Desactivado",
  "chat.mcp.status.failed": "Con error",
  "chat.mcp.status.pending": "Conectando",
  "chat.mcp.status.disconnected": "Desconectado",
  "chat.mcp.status.other": "Desconocido",
  "chat.tasks.label": "Tareas",
  "chat.tasks.tooltip": "Tareas en segundo plano",
  "chat.tasks.backgroundAll": "Pasar el trabajo en curso a segundo plano",
  "chat.tasks.none": "No hay tareas en segundo plano",
  "chat.tasks.stop": "Detener",
  "chat.chipAgentNotRunning": "El proceso del agente no está en ejecución. Envía un mensaje para iniciarlo.",
  "chat.tasks.open": "Abrir tarea",
  "chat.tasks.tabTooltip": "Tarea en segundo plano",
  "chat.tasks.status.running": "En ejecución",
  "chat.tasks.status.completed": "Completada",
  "chat.tasks.status.failed": "Fallida",
  "chat.tasks.status.canceled": "Detenida",
  "chat.tasks.status.ended": "Finalizada",
  "chat.tasks.stale": "El agente ya no informa sobre esta tarea",
  "chat.tasks.elapsed": "Tiempo transcurrido",
  "chat.tasks.tokens": "Tokens",
  "chat.tasks.toolUses": "Llamadas a herramientas",
  "chat.tasks.lastTool": "Última herramienta registrada",
  "chat.tasks.lastUpdatedAgent": "Agente con la última actualización",
  "chat.tasks.started": "Inicio",
  "chat.tasks.finished": "Fin",
  "chat.tasks.summary": "Resumen",
  "chat.tasks.outputFile": "Archivo de salida",
  "chat.tasks.command": "Comando",
  "chat.tasks.output": "Salida",
  "chat.tasks.noOutput": "Todavía no hay salida.",
  "chat.tasks.conversation": "Conversación",
  "chat.tasks.noConversation": "Todavía no hay nada registrado.",
  "chat.tasks.conversationUnavailable": "Esta conversación no está disponible.",
  "chat.tasks.outputTruncated": "Solo se muestra la salida más reciente.",
  "chat.tasks.phases": "Fases",
  "chat.tasks.noProgress": "Esta tarea no informa del progreso de cada agente.",
  "chat.tasks.attempt": (n: number) => `Intento ${n}`,
  "chat.tasks.prompt": "Instrucciones",
  "chat.tasks.result": "Resultado",
  "chat.tasks.agentState.start": "En ejecución",
  "chat.tasks.agentState.done": "Finalizado",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `Reintentando (${attempt}/${max}) en ${seconds} s: ${message}`,
  "chat.notify.dismiss": "Cerrar",
  "settings.completionMode": "Sugerencias de comandos",
  "settings.completionAuto": "En línea + Tab",
  "settings.completionTab": "Solo Tab",
  "settings.completionOff": "Desactivadas",
  "settings.completionUnavailable": "No se pudo cargar o guardar la configuración.",
  "settings.completionHint": "Al escribir en Zsh, el comando más reciente del historial que coincide aparece atenuado después del cursor; pulsa → o Fin para aceptarlo. No aparece al escribir desde una conexión remota. Tab funciona como en la shell: inserta directamente una coincidencia única, completa primero la parte común y muestra la lista cuando quedan varias opciones. Se aplica a terminales nuevas de Zsh, Bash 4+, Fish y PowerShell.",
  "settings.completionTabOnlyHint": "No aparecen sugerencias mientras escribes. Pulsa Tab para completar como en la shell: inserta directamente una coincidencia única, completa primero la parte común y muestra la lista cuando quedan varias opciones. Se aplica a terminales nuevas de Zsh, Bash 4+, Fish y PowerShell.",
  "settings.completionTabKey": "Tecla Tab",
  "settings.completionTabAccept": "Aceptar sugerencia",
  "settings.completionTabComplete": "Completar comando",
  "settings.completionTabAcceptHint": "Mientras se muestra una sugerencia atenuada, Tab la acepta. Si vuelves a pulsar Tab justo después, se deshace y aparece la lista de coincidencias. También puedes aceptarla con → o Fin.",
  "settings.completionTabCompleteHint": "Tab siempre completa el comando, aunque se muestre una sugerencia atenuada. Pulsa → o Fin para aceptar la sugerencia.",
  "term.completionTipAccept": "Aceptar sugerencia",
  "term.completionTipComplete": "Completar comando",
  "term.completionTipUndo": "Deshacer y ver coincidencias",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "Confirmar huella digital remota",
  "mobile.native.trustChangedTitle": "La huella digital remota ha cambiado",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\nVerifica esta huella digital con el administrador del servidor antes de continuar.",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\nEsta huella digital es distinta de la que aceptaste anteriormente. Verifícala con el administrador del servidor antes de continuar. Se reemplazará la huella digital de confianza anterior.",
  "mobile.native.trustAccept": "Confiar y continuar",
  "mobile.native.tlsIdentity": "Certificado HTTPS · {identity}",
  "mobile.native.ok": "Aceptar",
  "mobile.native.reconnect": "Reconectar",
  "mobile.native.switchConnection": "Cambiar conexión",
  "mobile.native.currentServer": "Servidor actual",
  "mobile.native.navigationBlocked": "Se ha bloqueado la navegación fuera del servicio actual: {host}",
  "mobile.native.pageUnavailable": "La página remota no está disponible temporalmente (HTTP {code}). Vuelve a intentarlo o regresa a la lista de conexiones.",
  "mobile.native.pageLoadFailed": "No se ha podido cargar la página remota. Comprueba la red y vuelve a intentarlo, o regresa a la lista de conexiones.",
  "mobile.native.pageLoadFailedReason": "No se ha podido cargar la página remota. Comprueba la red y vuelve a intentarlo, o regresa a la lista de conexiones.\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "La página ha dejado de ejecutarse. Reconecta o regresa a la lista de conexiones.",
  "mobile.native.certificateRejected": "No se ha podido verificar el certificado remoto. Reconecta o regresa a la lista de conexiones.",
  "mobile.native.webViewOutdated": "Actualiza Android System WebView y vuelve a intentarlo, o regresa a la lista de conexiones.",
  "mobile.native.downloadFailedTitle": "Error de descarga",
  "mobile.native.downloadRetry": "La descarga ha fallado. Vuelve a intentarlo.",
  "mobile.native.downloadTooLarge": "La exportación de archivos en dispositivos móviles admite actualmente archivos de hasta 64 MB.",
  "mobile.native.downloadFileFailed": "No se ha podido descargar el archivo. Vuelve a intentarlo.",
  "mobile.native.downloadCreateFailed": "No se ha podido crear el archivo de descarga.",
  "mobile.native.saveLocationFailed": "No se ha podido abrir la ubicación de guardado.",
  "mobile.native.fileSaved": "Archivo guardado",
  "mobile.native.fileSaveFailed": "No se ha podido guardar el archivo. Vuelve a intentarlo.",
  "mobile.native.savePickerFailed": "No se ha podido abrir el diálogo para guardar el archivo.",
  "mobile.native.scanHint": "Apunta la cámara al código QR de la URL",
  "mobile.native.scanPrompt": "Escanea el código QR de la dirección del servicio. Pulsa Atrás para cancelar.",
  "mobile.native.scanBusy": "Ya hay un escaneo en curso. Cierra primero el escáner actual.",
  "mobile.native.scanUnavailable": "No se ha podido abrir el escáner. Vuelve a la página de conexiones e inténtalo de nuevo.",
  "mobile.native.scannerNotReady": "El escáner aún no está listo.",
  "mobile.native.scanCancelled": "Escaneo cancelado.",
  "mobile.native.cameraPermissionDenied": "El acceso a la cámara no está permitido. Permite que VelaTerm use la cámara en los ajustes del sistema.",
  "mobile.native.cameraUnavailable": "No se puede usar la cámara. Comprueba el dispositivo y el permiso de acceso a la cámara.",
  "mobile.native.cameraBusy": "La cámara no está disponible. Cierra otras aplicaciones que la estén usando y vuelve a intentarlo.",
  "mobile.native.qrOutputUnavailable": "Este dispositivo no puede leer códigos QR.",
  "mobile.native.qrTypeUnavailable": "Este dispositivo no admite el escaneo de códigos QR.",
  "mobile.native.qrTooLong": "La URL del código QR es demasiado larga.",
  "mobile.native.qrInvalid": "El código QR no contiene una dirección de servicio válida. Escanea una URL HTTPS sin nombre de usuario ni contraseña.",
  "mobile.native.urlConnectionName": "Conexión por URL",
  "mobile.native.keychainReadFailed": "No se ha podido leer el llavero del sistema ({code}).",
  "mobile.native.keychainWriteFailed": "No se ha podido guardar en el llavero del sistema ({code}).",
  "mobile.native.secureStorageWriteFailed": "No se ha podido guardar en el almacenamiento seguro.",
  "mobile.native.hostKeyUnreadable": "No se ha podido leer la clave pública del servidor.",
  "mobile.native.portRange": "El puerto debe estar entre 1 y 65535.",
  "mobile.native.addressInvalid": "Introduce una dirección HTTP o HTTPS sin nombre de usuario ni contraseña.",
  "mobile.native.httpsRequired": "Usa HTTPS para las conexiones por URL. HTTP solo está permitido para un túnel SSH local.",
  "mobile.native.nameRequired": "Introduce un nombre para la conexión.",
  "mobile.native.sshHostInvalid": "Introduce un servidor SSH y un nombre de usuario válidos.",
  "mobile.native.sshHostNameInvalid": "Introduce un nombre de servidor SSH válido.",
  "mobile.native.sshUsernameRequired": "Introduce el nombre de usuario SSH.",
  "mobile.native.sshCredentialsRequired": "Introduce la contraseña SSH o una clave privada.",
  "mobile.native.privateKeyRequired": "Introduce la clave privada.",
  "mobile.native.sshPasswordRequired": "Introduce la contraseña SSH.",
  "mobile.native.serviceModeRequired": "Elige cómo conectarte al servicio.",
  "mobile.native.modeUnsupported": "Este tipo de conexión no es compatible.",
  "mobile.native.connectionMissing": "Esta conexión no existe.",
  "mobile.native.connectionConfigMissing": "Falta la configuración de la conexión.",
  "mobile.native.connectionIdMissing": "Falta el ID de conexión.",
  "mobile.native.accountServiceUnavailable": "El servicio de cuentas no está disponible. Vuelve a intentarlo.",
  "mobile.native.loginRequestExpired": "La solicitud de inicio de sesión ha caducado. Inicia sesión de nuevo.",
  "mobile.native.sessionExpired": "Tu sesión ha caducado. Inicia sesión de nuevo.",
  "mobile.authCodeTitle": "Iniciar sesión con código de autorización",
  "mobile.authCodeHint": "Genere un código de un solo uso en VelaTerm de escritorio o en velaterm.com/account e introdúzcalo aquí.",
  "mobile.authCodeSignIn": "Iniciar sesión con código",
  "mobile.authCodeSigningIn": "Iniciando sesión…",
  "mobile.native.authCodeInvalid": "El código de autorización no es válido o ha expirado. Compruébelo o genere uno nuevo.",
  "mobile.native.authCodeRateLimited": "Demasiados intentos. Espere un momento e inténtelo de nuevo.",
  "mobile.native.authCodeInvalidRequest": "No es posible iniciar sesión desde este dispositivo ahora. Inténtelo de nuevo.",
  "mobile.native.accountWindowBusy": "No se puede abrir la ventana de la cuenta. Cierra primero la ventana actual.",
  "mobile.native.loginResponseInvalid": "Respuesta de inicio de sesión no válida.",
  "mobile.native.loginRestart": "Vuelve a iniciar el proceso de inicio de sesión.",
  "mobile.native.signInFirst": "Inicia sesión primero.",
  "mobile.native.deviceInvalid": "ID de dispositivo no válido.",
  "mobile.native.grantInvalid": "Ámbito de uso compartido no válido.",
  "mobile.native.connectResponseInvalid": "Respuesta de conexión no válida.",
  "mobile.native.remoteWindowFailed": "No se ha podido abrir la ventana remota.",
  "mobile.native.accountActionInvalid": "Acción de cuenta no válida.",
  "mobile.native.accountAddressInvalid": "URL del servicio de cuentas no válida.",
  "mobile.native.loginRequestInvalid": "Solicitud de inicio de sesión no válida.",
  "mobile.native.loginStateUpdateFailed": "No se ha podido actualizar el estado de inicio de sesión.",
  "mobile.native.loginFailed": "Error al iniciar sesión.",
  "mobile.native.connectionFailed": "Error de conexión.",
  "mobile.native.resourceMissing": "Falta un recurso necesario para la configuración remota.",
  "mobile.native.hostKeyRejected": "No se ha aceptado la huella digital del servidor SSH.",
  "mobile.native.rsaUnsupported": "La biblioteca SSH de iOS no admite la autenticación RSA SHA-2. Usa una clave privada Ed25519 o una contraseña.",
  "mobile.native.privateKeyUnreadable": "No se ha podido leer la clave privada. Comprueba la frase de contraseña. Se admiten claves OpenSSH Ed25519; las claves cifradas deben usar AES-CTR.",
  "mobile.native.connectionCancelled": "Se ha cancelado la conexión.",
  "mobile.native.sourceConnectionMissing": "La conexión original ya no está disponible. Vuelve a la lista de conexiones e inténtalo de nuevo.",
  "mobile.native.pythonRequired": "La configuración remota requiere Python 3. También puedes introducir el puerto de un servicio que ya esté en ejecución.",
  "mobile.native.localPortFailed": "No se ha podido asignar un puerto local para SSH.",
  "mobile.native.healthCheckFailed": "El servicio remoto no ha superado la comprobación de estado.",
  "mobile.native.connectionClosed": "La conexión se ha cerrado.",
  "mobile.native.responseTooLarge": "La respuesta remota es demasiado grande.",
  "mobile.native.cameraUsageDescription": "VelaTerm usa la cámara para escanear códigos QR con direcciones de servicios.",
  "mobile.native.localNetworkUsageDescription": "VelaTerm se conecta a servicios VelaTerm y servidores SSH de tu red local.",


  "term.runs.label": "Comandos en segundo plano",
  "term.runs.elapsed": (time) => `En ejecución (${time})`,
  "term.runs.viewLog": "Registro",
  "term.runs.stop": "Detener",
  "term.runs.confirmStop": "Confirmar detención",
  "term.runs.stopFailed": "No se pudo detener",
  "term.runs.logTitle": (label) => `Registro: ${label}`,
  "term.runs.logRunning": "En ejecución",
  "term.runs.logFinished": (code) => `Finalizado con código de salida ${code}`,
  "term.runs.logEnded": "Finalizado",
  "term.runs.logEmpty": "Todavía no hay salida",
  "chat.antigravity.placeholder": "Escribe a Antigravity o usa @archivos para hacer referencia a archivos",
  "chat.antigravity.textOnly": "La vista de conversación de Antigravity actualmente solo admite mensajes de texto.",
  "chat.textOnly": (agent: string) => `La vista de conversación de ${agent} solo admite mensajes de texto.`,
  "chat.attach.modelTextOnly": "El modelo seleccionado no admite imágenes.",
  "chat.signInRequired": (agent: string) => `Inicia sesión en ${agent} para usar la vista de conversación. Cambia a la vista de terminal para iniciar sesión y luego vuelve a enviar tu mensaje.`,
  "chat.apiKeyRequired": "DeepSeek necesita una clave de API. Abre «API» junto al cuadro de mensaje e introdúcela, o define la variable de entorno `DEEPSEEK_API_KEY`; después, vuelve a enviar tu mensaje.",
  "chat.codex.activeWriter": "Otro proceso de Codex está usando esta conversación en este momento. Cierra la otra pestaña de terminal o instancia de Codex que la mantiene abierta, o espera un momento y vuelve a intentarlo.",
  "chat.antigravity.permissionsHint": "Las herramientas que requieren aprobación deben autorizarse previamente en la configuración de Antigravity o utilizarse en la vista de terminal.",
  "chat.antigravity.settingsHint": "Cambie el modelo, el nivel de razonamiento o los permisos entre turnos.",
  "chat.antigravity.rewindTitle": "Retroceder en la vista de terminal",
  "chat.antigravity.rewindHint": "La vista de conversación de Antigravity aún no permite retroceder ni editar mensajes enviados. Cambie a la vista de terminal y ejecute /rewind; los cambios se sincronizarán al volver.",
  "chat.antigravity.rewindGuide": "La vista de conversación de Antigravity aún no permite retroceder directamente ni editar mensajes enviados. Cambie a la vista de terminal y ejecute /rewind para retroceder la conversación o restaurar archivos; el estado actualizado se cargará automáticamente al volver.",
  "chat.antigravity.rewindCommandDescription": "Cambiar a la vista de terminal para retroceder con /rewind",
  "chat.antigravity.switchToTerminal": "Cambiar a la vista de terminal",
  "chat.history.imageDownloadRequired": "Esta imagen no se puede abrir aquí. Descargue el original para verla.",
  "chat.history.readBody": "Leer el contenido completo",
  "chat.history.selectDetail": "Seleccionar un archivo o campo",
  "chat.history.part": "Parte",
  "chat.history.copyPart": "Copiar esta parte",

  "chat.history.searchMore": "Más resultados",
  "chat.history.indexing": "Cargando la conversación…",
  "chat.history.newer": "Cargar mensajes más recientes",

  "chat.history.copyComplete": "Copiar el contenido completo",
  "chat.history.downloadComplete": "Descargar el contenido completo",
  "chat.history.unavailable": "Los detalles del historial de esta sesión no están disponibles.",
  "chat.history.openViewer": "Abra la vista de detalles para leer el contenido completo.",
  "chat.history.copyBusy": "El contenido completo ya se está copiando.",
  "chat.history.clipboardLimit": "Este contenido supera el límite del portapapeles. Descargue el archivo completo.",
  "chat.history.contentChanged": "El contenido cambió durante la transferencia. Vuelva a cargarlo.",
  "export.preparing": "Preparando la exportación de la sesión…",
  "chat.history.windowLimit": "Este mensaje supera el límite de visualización. Cargue o descargue su contenido completo.",

  "chat.history.incomplete": "La conversación aún no se ha cargado por completo. Vuelva a intentarlo en un momento.",
  "chat.history.indexBusy": "Otro proceso está usando el índice del historial. Vuelva a intentarlo dentro de unos instantes.",
  "chat.history.unsupported": "El formato de algunas entradas del historial no es compatible. Se ha conservado su contenido original.",
  "chat.history.canceled": "Se canceló la lectura del historial.",
  "chat.history.pagedRequired": "Lea este contenido en el historial paginado o en el visor de detalles.",
  "chat.history.sourceMissing": "Falta una fuente del historial o no se puede acceder a ella.",
  "chat.history.updateServer": "Actualice el servidor para leer el historial de conversaciones de forma segura.",
  "chat.history.storagePressure": "El almacenamiento del historial está lleno o no está disponible. Libere espacio y vuelva a intentarlo. Puede seguir controlando el agente.",

  "artifact.preview": "Vista previa", // Preview
  "artifact.source": "Código fuente", // Source
  "artifact.split": "Dividida", // Split
  "artifact.live": "En vivo", // Live
  "artifact.liveTitle": "Se recarga automáticamente cuando cambia el archivo", // Reloads automatically when the file changes
  "artifact.offline": "Sin conexión", // Offline
  "artifact.offlineTitle": "Esta página no puede cargar nada de internet. Haz clic para permitirlo en este archivo.", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "Con conexión", // Online
  "artifact.onlineTitle": "Esta página puede cargar archivos de internet. Haz clic para volver a bloquearlos.", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => n === 1 ? "Esta página intentó cargar un archivo de internet y se bloqueó." : `Esta página intentó cargar ${n} archivos de internet y se bloquearon.`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "Permitir en este archivo", // Allow for this file
  "artifact.errorCount": (n: number) => n === 1 ? "1 error" : `${n} errores`, // ${n} errors
  "artifact.warningCount": (n: number) => n === 1 ? "1 advertencia" : `${n} advertencias`, // ${n} warnings
  "artifact.console": "Consola", // Console
  "artifact.consoleEmpty": "No hay errores ni advertencias.", // No errors or warnings.
  "artifact.clearConsole": "Borrar", // Clear
  "artifact.closeConsole": "Cerrar consola", // Close console
  "artifact.sendToSession": "Enviar a la sesión", // Send to session
  "artifact.sendToSessionTitle": "Coloca estos errores en el cuadro de mensaje de la sesión que escribió esta página", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "Este archivo ya no está disponible", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `${name} se movió o se eliminó. Ábrelo de nuevo desde su nueva ubicación o cierra esta pestaña.`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "Recargar", // Reload
  "artifact.openInBrowser": "Abrir en el navegador", // Open in browser
  "artifact.viewportFit": "Ajustar a la pestaña", // Fit to tab
  "artifact.viewportDesktop": "Escritorio", // Desktop
  "artifact.viewportTablet": "Tableta", // Tablet
  "artifact.viewportPhone": "Teléfono", // Phone
  "artifact.goToSession": "Ir a la sesión", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `Versión ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `Viendo la versión ${n} (guardada: ${time})`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "Restaurar esta versión", // Restore this version
  "artifact.backToLatest": "Volver a la más reciente", // Back to latest
  "artifact.restoreBody": (n: number) => `El archivo se reemplazará por la versión ${n}. Su contenido actual se conserva en el historial de versiones.`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "Restaurar", // Restore
  "artifact.restoreFailed": "No se pudo restaurar la versión. Vuelve a intentarlo.", // The version could not be restored. Please try again.
  "artifact.openAsTab": "Abrir en una pestaña", // Open as tab
  "artifact.closePanel": "Cerrar vista previa", // Close preview
  "artifact.cardOpen": "Abrir", // Open
  "artifact.cardOpenTitle": "Abrir junto a esta sesión", // Open beside this session
  "artifact.cardKind": "Página HTML", // HTML page
  "artifact.frameTitle": (name: string) => `Vista previa de ${name}`, // Preview of ${name}
  "newSession.menu": "Nueva sesión…", // New Session…
  "newSession.heading": "¿En qué quiere trabajar?", // What should we work on?
  "newSession.terminalOnly": "Solo vista de terminal", // Terminal view only
  "newSession.conversationOnly": "Solo vista de conversación", // Conversation view only
  "newSession.noConversationView": "Este agente no tiene vista de conversación, así que la sesión se abrirá en la vista de terminal.", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "Este agente no tiene vista de terminal, así que la sesión se abrirá en la vista de conversación.", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "Primera tarea", // First task
  "newSession.placeholder": "Describe una tarea o haz una pregunta", // Describe a task or ask a question
  "newSession.enterHint": "Intro para iniciar · Mayús+Intro para una nueva línea", // Enter to start · Shift+Enter for a new line
  "newSession.start": "Iniciar", // Start
  "newSession.starting": "Iniciando…", // Starting…
  "newSession.viewLabel": "Vista", // View
  "newSession.worktreeHint": "Ejecuta esta sesión en su propia rama, en una carpeta independiente.", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "Un worktree independiente requiere un repositorio Git.", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "Nombre del worktree (opcional)", // Worktree name (optional)
  "newSession.worktreeNameHint": "Da nombre a la nueva carpeta y rama. Déjelo vacío para usar el nombre de la sesión.", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "Tipo de sesión",
  "newSession.typeTask": "Tarea",
  "newSession.typeProject": "Proyecto",
  "newSession.typeChat": "Chat",
  "newSession.typeTaskHint": "Realiza una tarea sin proyecto, como importar uno.",
  "newSession.typeProjectHint": "Trabaja en la carpeta de un proyecto.",
  "newSession.typeChatHint": "Una conversación sin proyecto ni archivos.",
  "newSession.location": "Proyecto o colección",
  "newSession.locationSearch": "Filtrar proyectos y colecciones",
  "newSession.collectionOption": "Colección",
  "newSession.newTask": "Nueva sesión de tarea",
  "newSession.newChat": "Nueva sesión de chat",
  "systemCollection.projects": "Proyectos",
  "systemCollection.agents": "Agentes",
  "systemCollection.terminals": "Terminales",
  "systemCollection.tasks": "Tareas",
  "systemCollection.chat": "Chats",
  "systemCollection.projectsHint": "Todos los proyectos. Colección integrada que no se puede eliminar.",
  "systemCollection.agentsHint": "Agentes que se ejecutan en terminales. Un agente sale de la lista cuando termina.",
  "systemCollection.terminalsHint": "Terminales en ejecución.",
  "systemCollection.tasksHint": "Sesiones de tarea, que no pertenecen a ningún proyecto.",
  "systemCollection.chatHint": "Sesiones de chat.",
  "sidebarSection.nav": "Secciones de la barra lateral",
  "sidebarSection.noTasks": "Todavía no hay sesiones de tarea.",
  "sidebarSection.noChats": "Todavía no hay sesiones de chat.",
  "sidebarSection.setDefaultView": "Establecer como vista predeterminada",
  "sidebarSection.clearDefaultView": "Quitar la vista predeterminada",
  "sidebarSection.moveUp": "Mover hacia arriba",
  "sidebarSection.moveDown": "Mover hacia abajo",
  "sidebarSection.addDividerAbove": "Añadir separador arriba",
  "sidebarSection.removeDividerAbove": "Quitar separador de arriba",
  "sidebarSection.addDividerBelow": "Añadir separador abajo",
  "sidebarSection.removeDividerBelow": "Quitar separador de abajo",
  "artifact.comment": "Comentar", // Comment
  "artifact.commentTitle": "Haz clic en elementos de la página para dejar comentarios al agente", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "Haz clic en un elemento de la página para comentarlo. Pulsa Esc para terminar.", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `Comentario sobre ${target}`, // Comment on ${target}
  "artifact.commentPlaceholder": "¿Qué debería cambiar aquí?", // What should change here?
  "artifact.commentAdd": "Añadir comentario", // Add comment
  "artifact.commentMore": "Comentar otro elemento", // Comment on another element
  "artifact.commentRemove": "Quitar comentario", // Remove comment
  "artifact.showInPage": "Mostrar en la página", // Show in page
  "artifact.sendCommentsTitle": "Coloca estos comentarios en el cuadro de mensaje de la sesión que escribió esta página", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "Copia estos comentarios para enviarlos a un agente", // Copy these comments to send to an agent
  "artifact.options": "Opciones", // Options
  "artifact.useOption": (id: string) => `Usar ${id}`, // Use ${id}
  "artifact.useOptionTitle": "Coloca en el cuadro de mensaje de la sesión que escribió esta página un mensaje que pide conservar esta opción", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "Copia un mensaje que pide conservar esta opción", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "Resumen",
  "kb.sources": "Fuentes",
  "kb.searchAll": "Buscar en conocimientos y notas…",
  "kb.localHint": "Carpetas Markdown de este equipo. Edítalas aquí o en cualquier otro editor.",
  "kb.archiveHint": "Conversaciones terminadas. Añade a la base de conocimientos las que merezca la pena conservar.",
  "kb.recent": "Actualizado recientemente",
  "kb.openArchived": "Abrir sesión archivada",
  "kb.editDetails": "Editar detalles",
  "kb.moreActions": "Más acciones",
  "archive.allSessions": "Todas las sesiones",
  "archive.projects": "Proyectos",
  "archive.allProjects": "Todos los proyectos",
  "archive.allAgents": "Todos los agentes",
  "archive.anyKnowledge": "Con o sin conocimientos",
  "archive.withKnowledge": "Añadida a la base de conocimientos",
  "archive.withoutKnowledge": "Aún sin añadir",
  "archive.view": "Vista",
  "archive.viewTree": "Árbol",
  "archive.viewTime": "Por fecha",
  "archive.newest": "Más recientes primero",
  "archive.oldest": "Más antiguas primero",
  "archive.colSession": "Sesión",
  "archive.colProject": "Proyecto",
  "archive.colAgent": "Agente",
  "archive.colKnowledge": "Conocimientos",
  "archive.colArchived": "Archivada",
  "archive.restoreShort": "Restaurar",
  "kb.needsAttention": (count: string) => `${count} ${count === "1" ? "requiere" : "requieren"} atención`,
  "kb.statusAttention": "Requiere atención",
  "kb.statusOrganized": "Organizada",
  "kb.organizedCount": (count: string) => `${count} ${count === "1" ? "organizada" : "organizadas"}`,
  "kb.failedTimes": (count: string) => `Falló ${count} veces`,
  "kb.succeededAfter": (count: string) => `Completada tras ${count} ${count === "1" ? "intento fallido" : "intentos fallidos"}`,
  "kb.fromSession": "De la sesión",
  "kb.showAllTags": "Mostrar todas las etiquetas",
  "kb.inKnowledgeBase": (count: string) => `${count} en la base de conocimientos`,
  "kb.entriesCount": (count: string) => `${count} ${count === "1" ? "artículo" : "artículos"}`,
  "kb.entriesFrom": (count: string, sessions: string) => `${count === "1" ? "artículo" : "artículos"} de ${sessions} ${sessions === "1" ? "sesión" : "sesiones"}`,
  "kb.notesIn": (count: string, folders: string) => `${count === "1" ? "nota" : "notas"} en ${folders} ${folders === "1" ? "carpeta" : "carpetas"}`,
  "kb.sessionsIn": (count: string, projects: string) => `${count === "1" ? "sesión" : "sesiones"} en ${projects} ${projects === "1" ? "proyecto" : "proyectos"}`,
  "kb.lastArchived": "Último archivado",
  "nb.notesWord": (count: string) => count === "1" ? "nota" : "notas",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `${sessions} ${sessions === "1" ? "sesión" : "sesiones"} en ${projects} ${projects === "1" ? "proyecto" : "proyectos"}`,
  "archive.collapseAll": "Contraer todo",
  "kb.andMore": (count: string) => `y ${count} más`,
  "kb.searchEntries": "Buscar artículos…",
  "kb.updatedOn": (date: string) => `Actualizado el ${date}`,
  "archive.sessionsCount": (count: string) => `${count} ${count === "1" ? "sesión" : "sesiones"}`,


  "gw.title": "Espacio de Git",
  "gw.commitTemplate": "Cargar plantilla de commit",
  "gw.conflicts": "Resolver conflictos",
  ...assist,
  "plugins.title": "Complementos",
  "plugins.subtitle": "Instala, vincula, activa o recarga complementos externos de VelaTerm. Cada complemento se ejecuta en su propio proceso backend aislado y carga su interfaz de forma dinámica.",
  "plugins.installArchive": "Instalar desde archivo…",
  "plugins.linkDev": "Vincular complemento local…",
  "plugins.localOnlyHint": "La instalación, vinculación y activación de complementos solo están disponibles en el equipo local.",
  "plugins.archivePathPrompt": "Introduce la ruta completa a un archivo .vlxplugin o .zip:",
  "plugins.devPathPrompt": "Introduce la ruta completa a una carpeta de complemento local que contenga manifest.json:",
  "plugins.empty": "Aún no hay complementos instalados. Instala un paquete .vlxplugin o vincula una carpeta local para empezar.",
  "plugins.sourceInstalled": "Instalado",
  "plugins.sourceBuiltin": "Integrado",
  "plugins.sourceDev": "Desarrollo local",
  "plugins.statusRunning": "En ejecución",
  "plugins.statusStarting": "Iniciando…",
  "plugins.statusDisabled": "Desactivado",
  "plugins.statusStopped": "Detenido",
  "plugins.statusError": "Error",
  "plugins.enable": "Activar",
  "plugins.disable": "Desactivar",
  "plugins.reload": "Recargar",
  "plugins.restoreBuiltin": "Restaurar versión integrada",
  "plugins.uninstall": "Desinstalar",
  "plugins.uninstallConfirm": (name: string) => `¿Desinstalar el complemento «${name}»?`,
  "plugins.removeData": "Eliminar también el directorio de datos local de este complemento",
  "plugins.loadFailed": "No se pudo cargar la interfaz del complemento",
  "ports.title": "Puertos", // Ports
  "ports.active": "Reenviados", // Forwarded
  "ports.activeEmpty": "No hay puertos reenviados", // No forwarded ports
  "ports.detected": "Detectados", // Detected
  "ports.detectedEmpty": "No se encontraron puertos en escucha", // No listening ports found
  "ports.selectDetected": "Seleccionar un puerto…", // Select a port…
  "ports.filterDetected": "Filtrar puertos…", // Filter ports…
  "ports.forwardDetected": "Reenviar puerto detectado", // Forward detected port
  "ports.detectionUnavailable": "La detección de puertos no está disponible en este host", // Port detection is not available on this host
  "ports.manual": "Reenviar un puerto", // Forward a port
  "ports.portPlaceholder": "Puerto remoto", // Remote port
  "ports.forward": "Reenviar", // Forward
  "ports.open": "Abrir en el navegador", // Open in browser
  "ports.stop": "Detener", // Stop
  "ports.localChanged": (port) => `El puerto local ${port} estaba ocupado, así que se usa otro puerto local`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "No disponible — actualiza VelaTerm", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `Puerto no válido: ${port}`, // Invalid port: {port}
  "ports.missingPort": "Introduce un puerto", // Enter a port
  "ports.unknownAction": (action) => `Acción desconocida: ${action}`, // Unknown action: {action}
  "ports.limit": (max) => `Se pueden reenviar como máximo ${max} puertos por conexión`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `El puerto ${port} no está reenviado`, // Port {port} is not forwarded
  "statusbar.ports": (n) => (n === 1 ? "1 puerto reenviado" : `${n} puertos reenviados`), // {n} forwarded ports
  "settings.showMobileRail": "App móvil en la barra lateral", // Mobile App in sidebar
  "settings.showMobileRailHint": "Muestra el acceso directo de la app móvil en la barra lateral izquierda.", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "Ocultar indicador «Visto»", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "Oculta el punto morado en las sesiones vistas y el contador «Visto» en la barra de estado, manteniendo disponible el filtro «Visto».",
  "settings.deleteNativeAgentSession": "Eliminar la conversación nativa del agente al borrar", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "Marca de forma predeterminada en el cuadro de confirmación la opción para archivar hilos de Codex o eliminar conversaciones de Claude y Antigravity.",
  "tree.deleteNativeOption": (agents: string) =>
    `Eliminar también la conversación en ${agents}`,
  "tree.deleteNativeHintCodex":
    "Archiva el hilo en Codex para quitarlo de la lista activa manteniendo la posibilidad de recuperarlo. Si se desmarca, solo se eliminará de VelaTerm.",
  "tree.deleteNativeHintDelete":
    "Elimina permanentemente la conversación en el agente. Si se desmarca, solo se eliminará de VelaTerm.",
  "tree.deleteNativeHintMixed":
    "Archiva los hilos en Codex y elimina permanentemente las conversaciones en Claude y Antigravity. Si se desmarca, solo se eliminarán de VelaTerm.",
  "mobileApp.railTitle": "App móvil", // Mobile App
  "mobileApp.eyebrow": "VELATERM MÓVIL", // VELATERM MOBILE
  "mobileApp.headline": "Tus sesiones, en el bolsillo.", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "Controla VelaTerm desde tu teléfono. Supervisa agentes, revisa respuestas, aprueba acciones e inicia tareas aunque no estés en tu escritorio.", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "Disponible en", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "Comenzar", // Get started
  "mobileApp.hideFromSidebar": "Ocultar de la barra lateral", // Hide from sidebar
  "mobileApp.back": "Volver", // Back
  "mobileApp.setupTitle": "Conecta tu teléfono", // Connect your phone
  "mobileApp.setupSubtitle":
    "Instala la app móvil de VelaTerm y vincúlala con este equipo mediante LAN, tu cuenta de VelaTerm o SSH.", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "Paso 1", // Step 1
  "mobileApp.step1Title": "Obtén la app de VelaTerm", // Get the VelaTerm app
  "mobileApp.step1Desc":
    "Descarga VelaTerm para iOS o Android, o escanea el código QR con la cámara de tu teléfono.", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "Abrir página de descargas", // Open download page
  "mobileApp.scanToDownload": "Escanea con tu teléfono", // Scan with your phone
  "mobileApp.step2Badge": "Paso 2", // Step 2
  "mobileApp.step2Title": "Conecta este equipo", // Connect to this computer
  "mobileApp.step2Desc": "Elige cómo se conectará tu teléfono a las sesiones de este equipo.", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "LAN y QR", // LAN & QR
  "mobileApp.methodAccount": "Cuenta remota", // Account Remote
  "mobileApp.methodSsh": "SSH", // SSH
  "mobileApp.lanDesktopOnly":
    "El acceso remoto por LAN se inicia desde la aplicación de escritorio de VelaTerm. Ábrela en tu equipo para iniciar el servicio y generar un código QR de vinculación.", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "El acceso remoto por cuenta se gestiona desde la aplicación de escritorio de VelaTerm. Inicia sesión en tu equipo para elegir qué proyectos o sesiones compartir con tu teléfono.", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "Conectar por SSH", // Connect over SSH
  "mobileApp.sshDesc":
    "En la app móvil de VelaTerm, selecciona SSH e introduce la dirección y credenciales de este equipo. La app crea un túnel SSH seguro sin exponer puertos HTTP.", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "Abre la app móvil de VelaTerm y pulsa Nueva conexión → SSH.", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "Introduce el nombre de host o IP, el puerto SSH y el usuario de este equipo.", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "Autentícate con tu contraseña o con una clave privada OpenSSH Ed25519.", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4":
    "La app reenvía de forma segura el servicio local de VelaTerm mediante SSH y abre tu espacio de trabajo.", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "Este equipo", // This Computer
  "mobileApp.previewSample": "Vista previa", // Preview
  "mobileApp.previewFilterAll": "Todas", // All
  "mobileApp.previewFilterActive": "Activas", // Active
  "mobileApp.previewFilterAttention": "Pendientes", // Attention
  "mobileApp.previewSectionAttention": "Requieren atención", // Needs attention
  "mobileApp.previewSectionActive": "Activas", // Active
  "mobileApp.previewEmptyFilter": "No hay sesiones coincidentes", // No matching sessions
  "mobileApp.previewStatusWorking": "trabajando", // working
  "mobileApp.previewStatusAsking": "esperando respuesta", // awaiting input
  "mobileApp.previewStatusWaiting": "respondido", // replied
  "mobileApp.previewStatusBackground": "en segundo plano", // running in background
  "mobileApp.previewStatusRunning": "en ejecución", // running
  "mobileApp.previewStatusIdle": "lista", // ready
  "mobile.sessionActions": "Acciones de la sesión", // Session actions
  "mobile.sessionName": "Nombre de la sesión", // Session name
  "mobile.markRead": "Marcar como leída", // Mark as read
  "mobile.clearMark": "Quitar marca", // Clear mark
  "mobile.pullToRefresh": "Desliza para actualizar", // Pull to refresh
  "mobile.releaseToRefresh": "Suelta para actualizar", // Release to refresh
  "mobile.wordWrap": "Ajuste de línea", // Wrap lines
  "mobile.copyPath": "Copiar ruta", // Copy path
  "mobile.quickSwitch": "Cambiar de sesión", // Switch session
  "mobile.otherSessions": "Otras sesiones", // Other sessions
  "mobile.currentSession": "Actual", // Current
  "changes.unifiedDiff": "Diferencias unificadas", // Unified diff
  "mobile.attachMedia": "Agregar foto o archivo", // Add photo or file
  "mobile.regionTitle": "Región del servicio", // Service region
  "mobile.regionGlobal": "Global (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "China continental (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "Global", // Global
  "mobile.regionChinaShort": "CN", // CN
  "mobile.passwordlessPairingDetected": "Emparejamiento cifrado de extremo a extremo sin contraseña detectado", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "Generar clave Ed25519", // Generate Ed25519 key
  "mobile.importKeyFile": "Importar archivo de clave", // Import key file
  "mobile.keyGenerated": "Se generó un nuevo par de claves Ed25519. Agrega la clave pública al servidor antes de conectar.", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "Clave privada importada.", // Private key imported.
  "mobile.generatedPublicKeyHint": "Agrega esta clave pública a ~/.ssh/authorized_keys en el servidor remoto:", // Add this public key...
  "mobile.copyPublicKey": "Copiar clave pública", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "Copiar comando de configuración", // Copy setup command
  "mobile.publicKeyCopied": "Copiado al portapapeles.", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `La actualización v${version} está lista`, // Update vX is ready
  "mobile.otaApplyNow": "Reiniciar para aplicar", // Restart to apply
  "mobile.showSessions": "Mostrar lista de sesiones", // Show session list
  "mobile.hideSessions": "Ocultar lista de sesiones", // Hide session list
  "mobile.selectSessionHint": "Selecciona una sesión de la lista para comenzar.", // Select a session from the list to begin.
  "mobile.needsAttention": "Requiere atención", // Needs attention
  "mobile.searchContent": "Buscar conversaciones", // Search conversations
  "mobile.searchContentShort": "Contenido", // Content
  "mobile.searchContentPlaceholder": "Buscar en todos los mensajes de sesión…", // Search across all session messages…
  "mobile.searchContentHint": "Escribe palabras clave para buscar en el historial de todas las sesiones.", // Enter keywords...
  "mobile.searchScopeLive": "Sesiones activas", // Active sessions
  "mobile.searchScopeAll": "Todas las sesiones", // All sessions
  "mobile.searchFailed": "La búsqueda no está disponible temporalmente. Inténtalo de nuevo.", // Search is temporarily unavailable.
  "mobile.noMatches": "No se encontraron mensajes coincidentes.", // No matching messages found.
  "mobile.themeSwitchLight": "Cambiar a tema claro", // Switch to light theme
  "mobile.themeSwitchDark": "Cambiar a tema oscuro", // Switch to dark theme
  "mobile.themeSwitchSystem": "Seguir tema del sistema", // Follow system theme
  "mobile.findInTerminal": "Buscar en el terminal", // Find in terminal
  "mobile.resetZoom": "Restablecer", // Reset
  "mobile.symbolsKey": "Símbolos", // Symbols
  "mobile.pasteKey": "Pegar", // Paste
  "mobile.zoomIn": "Acercar", // Zoom in
  "mobile.termFontSize": "Tamaño de fuente del terminal", // Terminal font size
  "mobile.termFontSmaller": "Reducir tamaño de fuente del terminal", // Decrease terminal font size
  "mobile.termFontLarger": "Aumentar tamaño de fuente del terminal", // Increase terminal font size
  "mobile.termFontReset": "Restablecer", // Reset
  "mobile.askingTerminalBanner": "Esperando tu confirmación en el terminal.", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "Abrir terminal", // Open terminal
  "mobile.linkActions": "Acciones del enlace", // Link actions
  "mobile.linkOpen": "Abrir", // Open
  "mobile.linkType": "Escribir", // Type

  "explorer.view": "Vista",
  "explorer.new": "Nuevo",
  "explorer.more": "Más acciones",
  "explorer.editPath": "Editar ruta",
  "explorer.running": "En curso",
  "explorer.dropMove": "Mover a",
  "explorer.dropCopy": "Copiar a",
  "explorer.dropUpload": "Subir a",
  "explorer.unavailable": "Esta carpeta no está disponible.",
  "explorer.selectItem": (name: string) => `Seleccionar ${name}`,
  "explorer.title": "Administrador de archivos",
  "explorer.trash": "Papelera de VelaTerm",
  "explorer.newTab": "Nueva pestaña",
  "explorer.operations": "Tareas de archivos",
  "explorer.up": "Carpeta superior",
  "explorer.address": "Ubicación",
  "explorer.search": "Buscar en esta carpeta y sus subcarpetas…",
  "explorer.favorites": "Favoritos",
  "explorer.favorite": "Añadir carpeta actual",
  "explorer.unfavorite": "Quitar de favoritos",
  "explorer.locations": "Ubicaciones",
  "explorer.home": "Carpeta personal",
  "explorer.desktop": "Escritorio",
  "explorer.documents": "Documentos",
  "explorer.downloads": "Descargas",
  "explorer.pictures": "Imágenes",
  "explorer.music": "Música",
  "explorer.videos": "Vídeos",
  "explorer.list": "Vista de lista",
  "explorer.icons": "Vista de iconos",
  "explorer.sort": "Ordenar por",
  "explorer.name": "Nombre",
  "explorer.modified": "Modificado",
  "explorer.size": "Tamaño",
  "explorer.type": "Tipo",
  "explorer.ascending": "Orden ascendente",
  "explorer.descending": "Orden descendente",
  "explorer.link": "Enlace simbólico",
  "explorer.folder": "Carpeta",
  "explorer.file": "Archivo",
  "explorer.items": (n: number) => `${n.toLocaleString()} ${n === 1 ? "elemento" : "elementos"}`,
  "explorer.selected": (n: number) => `${n.toLocaleString()} ${n === 1 ? "seleccionado" : "seleccionados"}`,
  "explorer.empty": "Esta carpeta está vacía.",
  "explorer.noResults": "No se encontraron archivos coincidentes.",
  "explorer.skipped": "Omitidos",
  "explorer.restore": "Restaurar",
  "explorer.purge": "Eliminar permanentemente",
  "explorer.moveToTrash": "Mover a la papelera",
  "explorer.move": "Mover",
  "explorer.compress": "Comprimir en ZIP",
  "explorer.extract": "Extraer archivo comprimido",
  "explorer.properties": "Propiedades",
  "explorer.created": "Creado",
  "explorer.permissions": "Permisos",
  "explorer.openSystem": "Abrir con la aplicación predeterminada",
  "explorer.uploadFolder": "Subir carpeta",
  "explorer.queued": "En cola",
  "explorer.completed": "Completado",
  "explorer.noOperations": "Aún no hay tareas de archivos.",
  "explorer.conflict": "Si ya existe un elemento",
  "explorer.conflict.error": "Notificar conflicto",
  "explorer.conflict.skip": "Omitir",
  "explorer.conflict.keepBoth": "Conservar ambos",
  "explorer.conflict.replace": "Reemplazar",
  "explorer.trashHint": "Los elementos eliminados aquí se guardan en la papelera de VelaTerm y se pueden restaurar en su ubicación original.",
  "explorer.purgeHint": "Estos elementos se eliminarán permanentemente. Esta acción no se puede deshacer.",
  "explorer.replaceHint": "Al reemplazar, el elemento existente se mueve a la papelera de VelaTerm. Las carpetas se reemplazan por completo, sin combinarse.",
  "explorer.incomplete": "No se pudieron leer algunos elementos o se alcanzó el límite de búsqueda. Acote la búsqueda o abra una subcarpeta.",
  "explorer.previewLimit": "La vista previa multimedia admite hasta 32 MB. Abra o descargue el archivo para verlo.",
  "explorer.clipboardEmpty": "Primero copie o corte archivos en el administrador de archivos.",
  "explorer.folderConflict": "Ya existe un archivo con el nombre de la carpeta de destino.",
  "explorer.sessions": "Sesiones",
  "explorer.free": (size: string) => `${size} libres`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "Contiene cambios",
  "explorer.git.M": "Modificado",
  "explorer.git.A": "Agregado",
  "explorer.git.D": "Eliminado",
  "explorer.git.R": "Renombrado",
  "explorer.git.U": "Sin seguimiento",
  "explorer.git.C": "En conflicto",
  "explorer.ahead": (n: number) => (n === 1 ? "1 commit por delante" : `${n} commits por delante`),
  "explorer.behind": (n: number) => (n === 1 ? "1 commit por detrás" : `${n} commits por detrás`),
  "explorer.inspector": "Inspector",
  "explorer.changes": "Cambios",
  "explorer.info": "Información",
  "explorer.noSelection": "Ningún elemento seleccionado",
  "explorer.notRepository": "Este archivo no está en un repositorio Git.",
  "explorer.binaryChanges": "Este archivo binario tiene cambios sin confirmar.",
  "explorer.noChanges": "No hay cambios sin confirmar",
  "explorer.uncommitted": "Cambios sin confirmar",
  "explorer.diffTruncated": "Solo se muestra el principio de los cambios.",
  "explorer.viewOptions": "Opciones de vista",
  "explorer.clearSelection": "Borrar selección",
  "explorer.columnsView": "Vista de columnas",
  "explorer.dualPane": "Vista de doble panel",
  "explorer.paneLayout": "Distribución de paneles",
  "explorer.closePane": "Cerrar panel",
  "explorer.expandPane": "Ampliar panel",
  "explorer.restorePanes": "Restaurar vista dividida",
  "explorer.fkey.view": "Vista previa",
  "explorer.fkey.edit": "Editar",
  "explorer.fkey.switch": "Cambiar de panel",
  "explorer.openInTerminal": "Abrir la carpeta actual en el terminal",
  "explorer.link.button": "Vincular a un terminal",
  "explorer.link.none": "No hay terminales en ejecución",
  "explorer.link.unlink": "Desvincular terminal",
  "explorer.link.linked": (name: string) => `Vinculado a ${name}`,
  "explorer.link.follows": "Sigue la carpeta del terminal",
  "explorer.link.cdHere": "Cambiar el terminal a esta carpeta",
  "explorer.link.busy": "El terminal está ejecutando un comando.",
  "explorer.link.unavailable": "No se puede leer la carpeta de este terminal en este sistema.",
  "explorer.activity": "Actividad",
  "explorer.changes.others": "Otros cambios",
  "explorer.changes.count": (n: number) => (n === 1 ? "1 archivo modificado" : `${n.toLocaleString()} archivos modificados`),
  "explorer.changes.openSession": "Abrir sesión",
  "explorer.changes.discardTitle": "Descartar cambios",
  "explorer.changes.discardHint": "Los archivos seleccionados vuelven a su último estado confirmado y los archivos nuevos se eliminan. Esta acción no se puede deshacer.",
  "explorer.changes.notRepository": "Esta carpeta no está en un repositorio Git.",
  "explorer.search.names": "Nombres",
  "explorer.search.contents": "Contenido",
  "explorer.search.case": "Distinguir mayúsculas y minúsculas",
  "explorer.search.word": "Palabra completa",
  "explorer.search.regex": "Usar expresión regular",
  "explorer.search.kind": "Tipo",
  "explorer.search.anyKind": "Cualquier tipo",
  "explorer.search.code": "Código",
  "explorer.search.documents": "Documentos",
  "explorer.search.images": "Imágenes",
  "explorer.search.media": "Audio y vídeo",
  "explorer.search.archives": "Archivos comprimidos",
  "explorer.search.anyTime": "Cualquier fecha",
  "explorer.search.today": "Hoy",
  "explorer.search.week": "Últimos 7 días",
  "explorer.search.month": "Últimos 30 días",
  "explorer.search.year": "Último año",
  "explorer.search.skipDeps": "Omitir carpetas de dependencias",
  "explorer.search.searching": "Buscando…",
  "explorer.search.summary": (m: number, f: number, s: string) => `${m.toLocaleString()} ${m === 1 ? "coincidencia" : "coincidencias"} en ${f.toLocaleString()} ${f === 1 ? "archivo" : "archivos"} · ${s} s`,
  "explorer.search.save": "Guardar búsqueda",
  "explorer.search.saved": "Búsquedas guardadas",
  "explorer.search.remove": "Quitar búsqueda guardada",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()} ${n === 1 ? "coincidencia" : "coincidencias"}`,
  "explorer.search.moreFiles": (n: number) => (n === 1 ? "1 archivo más no se muestra." : `${n.toLocaleString()} archivos más no se muestran.`),

  "settings.setupWizard": "Asistente de configuración",
  "settings.setupWizardHint": "Vuelve a abrir la guía inicial para ajustar el tema, las fuentes e importar proyectos de agentes.",
  "settings.setupWizardOpen": "Abrir asistente",

  "onboarding.ariaLabel": "Asistente de configuración de VelaTerm",
  "onboarding.stepsAria": "Pasos de configuración",
  "onboarding.skip": "Omitir",
  "onboarding.stepTheme": "Tema",
  "onboarding.stepTypography": "Tipografía",
  "onboarding.stepProjects": "Proyectos",
  "onboarding.stepReady": "Listo",
  "onboarding.themeTitle": "Te damos la bienvenida a VelaTerm",
  "onboarding.themeSubtitle": "Un espacio de trabajo unificado para tus terminales y agentes de programación con IA. Elige una apariencia cómoda para sesiones largas.",
  "onboarding.colorMode": "Modo de color",
  "onboarding.modeSystem": "Sistema",
  "onboarding.modeLight": "Claro",
  "onboarding.modeDark": "Oscuro",
  "onboarding.themePalette": "Paleta de tema",
  "onboarding.accentColor": "Color de énfasis",
  "onboarding.typographyTitle": "Ajusta fuentes y tamaños",
  "onboarding.typographySubtitle": "Configura las fuentes y tamaños de lectura en la interfaz, el terminal y la vista de conversación.",
  "onboarding.densityCompactDesc": "Texto, iconos y barras más compactos para ver más contenido",
  "onboarding.densityRegularDesc": "Escala equilibrada para pantallas de escritorio habituales",
  "onboarding.densityComfyDesc": "Texto, iconos y controles más grandes para una lectura más cómoda",
  "onboarding.fontsHeading": "Fuentes y tamaños",
  "onboarding.uiFontHint": "Menús, barra lateral, pestañas y diálogos",
  "onboarding.monoFont": "Fuente de terminal y código",
  "onboarding.monoFontHint": "Salida del terminal, diferencias y bloques de código",
  "onboarding.typographyFootnote": "Puedes ajustar por separado las fuentes de la interfaz, el terminal y la conversación en cualquier momento desde Configuración.",
  "onboarding.projectsTitle": "Importa tus proyectos de agentes",
  "onboarding.projectsSubtitle": "Incorpora los repositorios en los que ya trabajas con otros agentes de IA para no empezar desde un espacio vacío.",
  "onboarding.importSessionsToggle": "Importar también conversaciones nativas de los agentes",
  "onboarding.importSessionsHint": "Retoma hilos anteriores directamente en VelaTerm sin perder el contexto.",
  "onboarding.sessionsScopeAria": "Conversaciones para importar por proyecto",
  "onboarding.sessionsRecent10": "10 más recientes por proyecto",
  "onboarding.sessionsRecent5": "5 más recientes por proyecto",
  "onboarding.sessionsAll": "Todas las conversaciones",
  "onboarding.discoveredCount": ({ count }: { count: number }) =>
    count === 1 ? "1 proyecto encontrado" : `${count} proyectos encontrados`,
  "onboarding.addLocalFolder": "Agregar carpeta local…",
  "onboarding.searchProjects": "Filtrar por nombre, ruta o agente",
  "onboarding.scanningProjects": "Escaneando historiales locales de agentes…",
  "onboarding.noMatchingProjects": "Ningún proyecto coincide con el filtro.",
  "onboarding.noDiscoveredProjects": "No se encontraron historiales de proyectos de agentes en este equipo. Agrega cualquier carpeta local para comenzar.",
  "onboarding.alreadyImported": "Importado",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) =>
    count === 1 ? "1 sesión" : `${count} sesiones`,
  "onboarding.latestSessionPreview": (title: string) => `Última: ${title}`,
  "onboarding.discoveryBoundaryNote": "La detección automática explora los historiales nativos de Claude Code, Codex, OpenCode, Kiro, Pi, OMP, ZCode y DeepSeek. Los agentes sin índice local de espacios de trabajo (como Antigravity, Cursor y Copilot) funcionan de inmediato con cualquier carpeta que agregues.",
  "onboarding.readyTitle": "Tu espacio de trabajo está listo",
  "onboarding.readySubtitle": "Toda tu configuración quedó guardada. Elige cómo quieres empezar tu primera sesión.",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `Se importaron ${projects} ${projects === 1 ? "proyecto" : "proyectos"} y ${sessions} ${sessions === 1 ? "conversación" : "conversaciones"} en tu barra lateral.`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `Se ${projects === 1 ? "agregó 1 proyecto" : `agregaron ${projects} proyectos`} a tu barra lateral.`,
  "onboarding.detectedAgentsTitle": "Agentes de IA detectados",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) =>
    count === 1 ? "1 listo" : `${count} listos`,
  "onboarding.noAgentsDetected": "Todavía no se detectaron CLI de agentes instalados localmente.",
  "onboarding.agentsInstallHint": "Puedes instalar, actualizar o configurar Antigravity, Claude Code, Codex y otros agentes en cualquier momento desde Configuración → Agentes.",
  "onboarding.launchpadTitle": "Elige cómo empezar",
  "onboarding.actionResumeLatest": "Retomar la última conversación importada",
  "onboarding.actionNewSession": "Iniciar una nueva sesión con IA",
  "onboarding.actionNewSessionDesc": "Elige agente, modelo y tarea para comenzar al instante",
  "onboarding.actionEnterWorkspace": "Entrar al espacio de trabajo",
  "onboarding.actionEnterWorkspaceDesc": "Explora la barra lateral, los terminales y los paneles a tu ritmo",
  "onboarding.back": "Atrás",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `Paso ${current} de ${total}`,
  "onboarding.nextTypography": "Siguiente: Tipografía",
  "onboarding.nextProjects": "Siguiente: Importar proyectos",
  "onboarding.importing": "Importando…",
  "onboarding.importAndContinue": ({ count }: { count: number }) =>
    count === 1 ? "Importar 1 proyecto y continuar" : `Importar ${count} proyectos y continuar`,
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `Importar ${projects} ${projects === 1 ? "proyecto" : "proyectos"} · ${sessions} ${sessions === 1 ? "sesión" : "sesiones"}`,
  "onboarding.agentFilterLabel": "Seleccionar por agente de IA",
  "onboarding.agentFilterAll": "Todos",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `${selected} / ${total} ${total === 1 ? "sesión" : "sesiones"}`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `Sesiones para importar (${selected} / ${total})`,
  "onboarding.selectAllSessions": "Seleccionar todo",
  "onboarding.clearSessions": "Limpiar",
  "onboarding.noAgentsSelected": "Selecciona arriba al menos un agente de IA para ver los proyectos y sesiones correspondientes.",
  "onboarding.continueWithoutImport": "Continuar",
  "onboarding.finish": "Entrar en VelaTerm",
  "onboarding.previewAria": "Vista previa en vivo del espacio de trabajo",
  "onboarding.previewLabel": "Vista previa en vivo",
  "onboarding.previewSearch": "Buscar sesiones y comandos…",
  "onboarding.previewProjectsHeading": "Proyectos",
  "onboarding.previewSessionOne": "Corregir middleware de autenticación",
  "onboarding.previewSessionTwo": "Revisar esquema de API",
  "onboarding.previewUserPrompt": "Resume las pruebas fallidas y propón una corrección limpia.",
  "onboarding.previewAssistantReply": "Encontré la causa en la renovación del token. Tras el cambio, todas las pruebas pasan:",
  "onboarding.previewFootnote": "Los cambios se aplican de inmediato en VelaTerm y se sincronizan entre ventanas.",
  "scheduler.title": "Tareas programadas",
  "scheduler.subtitle": "Automatiza comandos de shell y conversaciones de agentes de IA con horarios locales.",
  "scheduler.overview": "Resumen",
  "scheduler.back": "Volver",
  "scheduler.saving": "Guardando…",
  "scheduler.searchPlaceholder": "Filtrar tareas programadas…",
  "scheduler.filterKind": "Filtrar por tipo de tarea",
  "scheduler.filterAll": "Todas",
  "scheduler.kindCommand": "Comando",
  "scheduler.kindCommandDesc": "Ejecuta un comando o script de shell en un proyecto o directorio y guarda sus registros.",
  "scheduler.kindAgent": "Agente IA",
  "scheduler.kindAgentDesc": "Ejecuta un prompt con Antigravity, Claude, Codex o cualquier agente compatible en una conversación nativa.",
  "scheduler.newTask": "Nueva tarea programada",
  "scheduler.editTask": "Editar tarea programada",
  "scheduler.newCommandTask": "Nueva tarea de comando",
  "scheduler.newAgentTask": "Nueva tarea de agente",
  "scheduler.emptyTitle": "Aún no hay tareas programadas",
  "scheduler.emptyDesc": "Crea una tarea de comando o de agente de IA con programación cron, por intervalo o única.",
  "scheduler.noMatches": "No hay tareas coincidentes",
  "scheduler.kpiTotal": "Total",
  "scheduler.kpiEnabled": "Activas",
  "scheduler.kpiRunning": "En ejecución",
  "scheduler.kpiFailed": "Errores recientes",
  "scheduler.tasksHeading": "Tareas",
  "scheduler.recentRunsHeading": "Ejecuciones recientes",
  "scheduler.configHeading": "Configuración",
  "scheduler.historyHeading": "Historial de ejecuciones",
  "scheduler.noRunsYet": "Esta tarea aún no se ha ejecutado.",
  "scheduler.taskNotFound": "No se encontró la tarea programada.",
  "scheduler.runNow": "Ejecutar ahora",
  "scheduler.cancelRun": "Cancelar ejecución",
  "scheduler.enable": "Activar",
  "scheduler.disable": "Pausar",
  "scheduler.confirmDelete": "Confirmar eliminación",
  "scheduler.nextRun": "Próxima ejecución",
  "scheduler.lastRun": "Última ejecución",
  "scheduler.runCount": "Ejecuciones totales",
  "scheduler.openSession": "Abrir sesión",
  "scheduler.showOutput": "Mostrar salida",
  "scheduler.hideOutput": "Ocultar salida",
  "scheduler.outputLabel": "Salida",
  "scheduler.sectionType": "Tipo de tarea",
  "scheduler.sectionBasic": "Detalles",
  "scheduler.sectionSchedule": "Programación",
  "scheduler.sectionCommand": "Configuración de comando",
  "scheduler.sectionAgent": "Configuración de agente",
  "scheduler.fieldName": "Nombre",
  "scheduler.namePlaceholderCommand": "p. ej., Comprobación nocturna de copias",
  "scheduler.namePlaceholderAgent": "p. ej., Resumen diario de PR",
  "scheduler.fieldDescription": "Descripción",
  "scheduler.descriptionPlaceholder": "Notas opcionales sobre el propósito de esta tarea",
  "scheduler.fieldEnabled": "Activar programación inmediatamente",
  "scheduler.scheduleCron": "Cron",
  "scheduler.scheduleInterval": "Intervalo",
  "scheduler.scheduleOnce": "Una vez",
  "scheduler.preset5m": "Cada 5 min",
  "scheduler.presetHourly": "Cada hora",
  "scheduler.presetDaily9": "Diario 09:00",
  "scheduler.presetWeekdays9": "Laborables 09:00",
  "scheduler.presetWeeklyMon": "Lunes 09:00",
  "scheduler.fieldCronExpr": "Expresión Cron",
  "scheduler.cronHint": "Formato estándar de 5 campos: minuto hora día mes día-semana (hora local), o @hourly / @daily / @weekly.",
  "scheduler.cronRequired": "Introduce una expresión cron de 5 campos.",
  "scheduler.nextRunsPreview": "Próximas ejecuciones",
  "scheduler.fieldIntervalValue": "Ejecutar cada",
  "scheduler.fieldIntervalUnit": "Unidad",
  "scheduler.unitMinutes": "Minutos",
  "scheduler.unitHours": "Horas",
  "scheduler.unitDays": "Días",
  "scheduler.fieldOnceAt": "Ejecutar el",
  "scheduler.onceHint": "Se ejecuta una sola vez en la fecha y hora locales elegidas y luego se pausa automáticamente.",
  "scheduler.fieldMissedPolicy": "Si se omite sin conexión",
  "scheduler.missedPolicyHint": "Define qué ocurre cuando el equipo está suspendido o VelaTerm estaba cerrado.",
  "scheduler.missedSkip": "Omitir ejecuciones perdidas",
  "scheduler.missedRunOnce": "Ejecutar una vez al despertar o iniciar",
  "scheduler.fieldProject": "Proyecto",
  "scheduler.noProject": "Ninguno",
  "scheduler.fieldCwd": "Directorio de trabajo",
  "scheduler.cwdHint": "Déjalo vacío para usar la carpeta del proyecto seleccionado o el directorio personal.",
  "scheduler.fieldCommand": "Comando de shell",
  "scheduler.commandPlaceholder": "echo \"Comprobación correcta\"",
  "scheduler.fieldShell": "Shell",
  "scheduler.defaultShell": "Shell predeterminado",
  "scheduler.fieldTimeout": "Tiempo límite (segundos)",
  "scheduler.fieldAgent": "Agente",
  "scheduler.selectAgent": "Selecciona un agente",
  "scheduler.fieldSessionMode": "Modo de sesión",
  "scheduler.sessionModeHint": "Crea una conversación nueva en cada ejecución o reutiliza una misma sesión persistente.",
  "scheduler.sessionModeNew": "Nueva sesión en cada ejecución",
  "scheduler.sessionModeReuse": "Reutilizar la misma sesión",
  "scheduler.fieldTargetSession": "Sesión de destino",
  "scheduler.autoCreateSession": "Crear automáticamente en la primera ejecución",
  "scheduler.fieldPrompt": "Prompt",
  "scheduler.promptPlaceholder": "Describe la tarea que debe realizar el agente al activarse…",
  "scheduler.statusScheduled": "Programada",
  "scheduler.statusPaused": "Pausada",
  "scheduler.status.running": "En ejecución",
  "scheduler.status.success": "Correcta",
  "scheduler.status.error": "Fallida",
  "scheduler.status.cancelled": "Cancelada",
  "scheduler.status.timeout": "Tiempo agotado",
  "scheduler.trigger.schedule": "Programada",
  "scheduler.trigger.manual": "Manual",
  "scheduler.trigger.catchup": "Recuperación",
  "scheduler.trigger.cli": "CLI",
  "scheduler.everySeconds": (n: number) => `Cada ${n} s`,
  "scheduler.everyMinutes": (n: number) => `Cada ${n} min`,
  "scheduler.everyHours": (n: number) => `Cada ${n} h`,
  "scheduler.everyDays": (n: number) => `Cada ${n} d`,
  "scheduler.errorNameRequired": "Introduce un nombre para la tarea.",
  "scheduler.errorIntervalInvalid": "Introduce un intervalo positivo válido.",
  "scheduler.errorOnceInvalid": "Selecciona una fecha y hora válidas.",
  "scheduler.errorCommandRequired": "Introduce un comando de shell.",
  "scheduler.errorAgentRequired": "Selecciona un agente de IA.",
  "scheduler.errorPromptRequired": "Introduce un prompt para el agente.",
  "tree.gitOpenPanel": "Abrir panel de Git",
  "tree.gitSwitchBranchMenu": "Cambiar / Crear rama…",
  "tree.gitSwitchBranchTitle": "Cambiar o crear rama",
  "tree.gitCurrentBranch": (branch: string) => `Rama actual: ${branch}`,
  "tree.gitDetachedHead": "HEAD desacoplado",
  "tree.gitSwitchTab": "Cambiar de rama",
  "tree.gitCreateBranchTab": "Nueva rama",
  "tree.gitTargetBranchLabel": "Rama de destino",
  "tree.gitNewBranchNameLabel": "Nombre de la rama",
  "tree.gitBaseBranchLabel": "Rama base",
  "tree.gitBranchCurrentTag": "Actual",
  "tree.gitBranchWorktreeTag": "En worktree",
  "tree.gitNoOtherBranches": "No hay otras ramas locales disponibles para cambiar.",
  "tree.gitSwitchConfirm": "Cambiar de rama",
  "tree.gitCreateBranchConfirm": "Crear y cambiar",
  "tree.gitBranchExists": (branch: string) => `La rama «${branch}» ya existe.`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `La rama «${branch}» ya está activa en otro worktree.`,
  "tree.gitBranchDirtyError": "Los cambios sin confirmar se sobrescribirían al cambiar de rama. Confírmalos o descártalos primero.",
  "tree.gitBranchInvalidName": "Introduce un nombre de rama válido.",
  "tree.gitBranchNotFound": "No se encontró la rama seleccionada.",
  "tree.gitBranchSwitchFailed": "No es posible cambiar de rama en este momento. Revisa los cambios sin confirmar o las operaciones de Git en curso e inténtalo de nuevo.",
  "tree.gitFetchDone": "Se obtuvieron las últimas actualizaciones del repositorio remoto.",
  "tree.gitPullDone": "Se descargaron los últimos cambios.",
  "tree.gitPushDone": "Commits enviados al repositorio remoto.",
  "tree.gitPullDiverged": "Las ramas local y remota han divergido. Abre el panel de Git para actualizar mediante rebase o fusión.",
  "tree.gitPushRejected": "El repositorio remoto contiene commits más recientes. Actualiza primero con Pull y vuelve a enviar.",
  "tree.gitNoRemote": "No hay ningún repositorio remoto ni rama de seguimiento configurados.",
  "tree.gitSyncDirtyError": "Los cambios sin confirmar impiden esta operación. Confírmalos o descártalos primero en el panel de Git.",
  "tree.gitSyncFailed": "No se pudo completar la sincronización. Comprueba la conexión de red o abre el panel de Git.",
  "settings.chatPromptSuggestions": "Sugerencias de mensajes",
  "settings.chatPromptSuggestionsHint": "Muestra sugerencias para tu próximo mensaje en Claude Code. Los cambios en la generación de sugerencias se aplican al volver a iniciar Claude Code.",
  "chat.promptSuggestionHint": "Tab para insertar",
  "plugins.uploadArchive": "Subir archivo…",
  "connect.passwordlessDetected": "Se detectó un enlace de emparejamiento cifrado de extremo a extremo sin contraseña.",
  "remoteClose.title": (host: string) => `Desconectar de ${host}`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(agents === 1 ? "1 sesión de agente activa" : `${agents} sesiones de agente activas`);
    if (terminals > 0) parts.push(terminals === 1 ? "1 terminal en ejecución" : `${terminals} terminales en ejecución`);
    return parts.length > 0 ? `Hay ${parts.join(" y ")} en este host.` : "Hay sesiones activas ejecutándose en este host.";
  },
  "remoteClose.body": "«Detener servidor» cierra el servicio remoto y finaliza todas las sesiones activas de este espacio de trabajo. «Mantener en ejecución» cierra solo esta ventana y conserva tus sesiones para la próxima conexión.",
  "remoteClose.rememberKeep": "Mantener siempre este host ejecutándose en segundo plano",
  "remoteClose.rememberKeepHint": "La próxima vez que cierres esta ventana, desconecta sin preguntar y mantén activo el servidor remoto.",
  "remoteClose.stopServer": "Detener servidor",
  "remoteClose.keepRunning": "Mantener en ejecución",
  "conn.sshServerStopped": "El servidor remoto se ha detenido (es posible que el host se haya reiniciado).",
  "conn.restartServer": "Reiniciar servidor y reconectar",
};

export default es;
