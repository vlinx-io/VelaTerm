//! German dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.

import type en from "./en";
import assist from "../assist/de.ts";

const de: typeof en = {
  "panel.turnStats": "Statistik der Runde",
  "panel.fileCount": (n: number) => n === 1 ? "1 Datei" : `${n} Dateien`,
  "panel.showChangedFiles": "In dieser Runde geänderte Dateien anzeigen",
  "panel.noFilesChanged": "In dieser Runde wurden keine Dateien bearbeitet.",
  "panel.shellEditsNotListed": "Änderungen über Shell-Befehle werden nicht aufgeführt.",
  "panel.usageShowScope": (scope: string) => `${scope} anzeigen`,
  "panel.usageHideScope": (scope: string) => `${scope} ausblenden`,
  "panel.droid.sessionTitle": "Sitzungsnutzung",
  "panel.droid.credits": "Credits",
  "panel.droid.tokens": "Tokens",
  "panel.droid.note": "Factory-Credits und Tokens dieser Unterhaltung, einschließlich ihrer Subagenten. Unterhaltungen mit eigenen (BYOK-)Modellen verbuchen 0 Credits; Tokens werden trotzdem gezählt.",
  "panel.droid.waiting": "Erscheint nach der ersten Antwort",
  "panel.amp.sessionTitle": "Sitzungsabrechnung",
  "panel.amp.cost": "Kosten",
  "panel.amp.tokens": "Tokens",
  "panel.amp.requests": "Anfragen",
  "panel.amp.costNote": "Nur was Amp selbst berechnet hat; Nutzung über ein verknüpftes Abonnement oder Ihren eigenen API-Schlüssel ist nicht enthalten.",
  "panel.amp.waiting": "Erscheint nach der ersten Antwort",
  "translation.swap": "Sprachen tauschen",
  "translation.openai": "OpenAI-kompatibel",
  "translation.bing": "Bing Übersetzer (ohne API-Schlüssel)",
  "translation.bingHint": "Kostenlose Übersetzung mit Bing. Kein API-Schlüssel oder Microsoft-Konto erforderlich.",
  "translation.google": "Google Übersetzer (ohne API-Schlüssel)",
  "translation.googleHint": "Kostenlose Übersetzung mit Google. Kein API-Schlüssel oder Google-Konto erforderlich.",
  "translation.rateLimited": "Zu viele Übersetzungsanfragen. Bitte versuchen Sie es später erneut.",
  "translation.saved": "Konfiguration gespeichert.",

  "translation.title": "Übersetzung",
  "translation.enable": "Übersetzung aktivieren",
  "translation.visibility": "Die Übersetzungsfunktionen erscheinen in Gesprächen, sobald diese Funktion aktiviert ist.",
  "translation.defaultEnabled": "Übersetzung standardmäßig aktivieren",
  "translation.defaultEnabledHint": "Gilt für Gespräche ohne gespeicherte Übersetzungseinstellungen. Änderungen werden automatisch gespeichert.",
  "translation.conversationKinds": "Agententypen für Gespräche",
  "translation.conversationKindsHint": "Übersetzungsfunktionen und automatische Übersetzung sind nur in Gesprächen mit den ausgewählten Agententypen verfügbar. Änderungen werden automatisch gespeichert.",
  "translation.chooseConversationKinds": "Agententypen auswählen",
  "translation.allConversationKinds": "Alle Agententypen",
  "translation.kindSaveFailed": "Die Agententypen konnten nicht gespeichert werden. Ihre Auswahl ist noch nicht gespeichert.",
  "translation.noConversationKinds": "Keine Agententypen ausgewählt. Die Übersetzungsfunktionen sind in allen Gesprächen ausgeblendet.",
  "translation.engine": "Übersetzungsdienst",
  "translation.api": "API-Dienst",
  "translation.service": "Gespeicherter Dienst",
  "translation.newService": "Dienst hinzufügen",
  "translation.editService": "Dienst bearbeiten",
  "translation.name": "Name des Dienstes",
  "translation.protocol": "Protokoll",
  "translation.apiKey": "API-Schlüssel",
  "translation.copyKey": "API-Schlüssel kopieren",
  "translation.keyCopied": "API-Schlüssel kopiert",
  "translation.showKey": "API-Schlüssel anzeigen",
  "translation.hideKey": "API-Schlüssel verbergen",
  "translation.keyConfigured": "API-Schlüssel konfiguriert",
  "translation.keyNotConfigured": "Kein API-Schlüssel konfiguriert",
  "translation.deleteServiceConfirm": "Diesen Dienst und seinen gespeicherten API-Schlüssel löschen?",
  "translation.saveConfig": "Konfiguration speichern",
  "translation.test": "Verbindung testen",
  "translation.testHint": "Übersetzt den englischen Beispielsatz „Connection test.“ mit der gespeicherten Konfiguration ins Deutsche.",
  "translation.testSuccess": "Verbindungstest erfolgreich.",
  "translation.hostOnly": "Konfigurieren Sie Übersetzungsdienste in der Desktop-App des Hosts.",
  "translation.configure": "Konfigurieren Sie die Übersetzung in den Einstellungen.",
  "translation.languages": "Übersetzungssprachen",
  "translation.moreSettings": "Weitere Einstellungen",
  "translation.source": "Ausgangssprache",
 "translation.target": "Zielsprache",
  "translation.chooseTarget": "Wählen Sie vor dem Übersetzen eine Zielsprache aus.",
  "translation.auto": "Automatisch erkennen",
  "translation.outgoing": "Vor dem Senden übersetzen",
  "translation.replies": "Antworten übersetzen",
  "translation.replySource": "Ausgangssprache der Antworten",
  "translation.replyTarget": "Zielsprache der Antworten",
  "translation.replyDisplay": "Anzeige der Antworten",
  "translation.original": "Original",
  "translation.translation": "Übersetzung",
  "translation.both": "Beide",
  "translation.immersive": "Abwechselnde Anzeige",
  "translation.copyBoth": "Original und Übersetzung kopieren",
  "translation.copyTranslation": "Übersetzung kopieren",
  "translation.copiedBoth": "Original und Übersetzung kopiert",
  "translation.copiedTranslation": "Übersetzung kopiert",
  "translation.duration": (time: string) => `Übersetzungsdauer: ${time}`,
  "translation.translating": "Übersetzung läuft…",
  "translation.failed": "Die Übersetzung ist fehlgeschlagen. Die Nachricht wurde nicht gesendet.",
  "translation.canceled": "Die Übersetzung wurde abgebrochen. Die Nachricht wurde nicht gesendet.",
  "translation.cancel": "Übersetzung abbrechen",
  "translation.retry": "Übersetzung erneut versuchen",
  "translation.sendOriginal": "Original senden",
  "translation.sent": "Gesendete Übersetzung",
  "translation.showSent": "Gesendete Übersetzung anzeigen",
  "translation.hideSent": "Gesendete Übersetzung ausblenden",
  "translation.stale": "Diese Übersetzung gehört zu einem früheren Text, früheren Spracheinstellungen oder einer früheren Dienstkonfiguration.",
  "translation.unavailable": "Die Übersetzung ist nicht verfügbar. Prüfen Sie den ausgewählten Agenten oder Dienst.",
  "translation.invalid": "Prüfen Sie die Übersetzungskonfiguration und die ausgewählten Sprachen.",
  "translation.structure": "Die Übersetzung hat die Nachrichtenstruktur nicht erhalten. Versuchen Sie es erneut.",
  "translation.network": "Der Übersetzungsdienst ist nicht verfügbar. Bitte versuchen Sie es erneut.",
  "translation.paymentRequired": "Der Übersetzungsdienst erfordert eine Zahlung (HTTP 402). Prüfen Sie das Guthaben oder den Zahlungsstatus Ihres API-Kontos.",

  "tree.orchestrationMenu": "Orchestrierungssitzung",
  "tree.orchestrationInfo": "Orchestrierungsinfo",
  "tree.newPlanExecuteSession": "Neue Orchestrierungssitzung…",
  "tree.bindPlanExecuteWorkflow": "Als Orchestrierungssitzung festlegen…",
  "tree.bindAsExecutorWorkflow": "Als Ausführungssitzung festlegen…",
  "tree.bindPlanExecuteSelected": "Auswahl als Orchestrierung festlegen…",
  "tree.bindAsExecutorsSelected": "Auswahl als Ausführungssitzungen festlegen…",
  "bindPlanExecute.title": "Orchestrierungs-Workflow verknüpfen",
  "bindPlanExecute.intro": "Legen Sie eine bestehende Konversation als Leitungssitzung fest und ordnen Sie optional bestehende Konversationen als Ausführungssitzungen zu.",
  "bindPlanExecute.planSessionLabel": "Leitungssitzung",
  "bindPlanExecute.planPlaceholder": "Leitungssitzung auswählen…",
  "bindPlanExecute.planSessionHint": "Wählen Sie eine Sitzung in der Gesprächsansicht, die die Orchestrierung steuert und Ausführungsberichte entgegennimmt.",
  "bindPlanExecute.execSessionsLabel": "Ausführungssitzungen",
  "bindPlanExecute.execPlaceholder": "Keine (bei Zuweisung erstellen)",
  "bindPlanExecute.execSummary": (n: number) => `${n} Ausführungssitzungen ausgewählt`,
  "bindPlanExecute.execHintNone": "Leer lassen, damit Ausführungssitzungen erst beim Zuweisen von Aufgaben durch die Leitungssitzung erstellt werden.",
  "bindPlanExecute.execHintSingle": "Die ausgewählte Ausführungssitzung wird direkt als Einzelaufgaben-Ausführer weiterverwendet.",
  "bindPlanExecute.execHintMultiple": (n: number) => `${n} Ausführungssitzungen werden als parallele Aufgaben-Workflows unter dieser Leitungssitzung verknüpft.`,
  "bindPlanExecute.execHintExtend": (n: number) => `Wählen Sie mindestens eine Ausführungssitzung für diese aktive Orchestrierung aus (derzeit bis zu ${n} weitere gleichzeitig möglich; abgeschlossene Aufgaben geben Plätze wieder frei).`,
  "bindPlanExecute.execLimitError": (n: number) => `Es können höchstens ${n} Ausführungssitzungen gleichzeitig aktiv sein.`,
  "bindPlanExecute.tagChild": "Untersitzung",
  "bindPlanExecute.tagExtendable": "Ausführer hinzufügen",
  "bindPlanExecute.tagInWorkflow": "In aktiver Orchestrierung",
  "bindPlanExecute.tagNotChat": "Keine Gesprächsansicht",
  "bindPlanExecute.tagUnsupported": "Nicht unterstützter Agent",
  "bindPlanExecute.reparentLabel": "Ausführungssitzungen unter die Leitungssitzung verschieben",
  "bindPlanExecute.reparentHint": "Ordnet ausgewählte Ausführungssitzungen desselben Projekts in der Seitenleiste direkt unter der Leitungssitzung an.",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `Diese Leitungssitzung hat bereits eine aktive Orchestrierung (${tasks} aktive Aufgaben, derzeit bis zu ${remaining} weitere gleichzeitig möglich).`,
  "bindPlanExecute.lockedReviewEnabled": "Die unabhängige Prüfung ist für diese Orchestrierung aktiviert und festgelegt.",
  "bindPlanExecute.lockedReviewDisabled": "Die unabhängige Prüfung ist für diese Orchestrierung deaktiviert und festgelegt.",
  "bindPlanExecute.lockedReviewLegacy": "Diese Orchestrierung verwendet das bisherige Leitungs- und Prüfprotokoll.",
  "bindPlanExecute.promptLabel": "Aufgabe oder zusätzliche Hinweise (optional)",
  "bindPlanExecute.promptHint": "Optional. Leer lassen, um auf Grundlage des aktuellen Gesprächsverlaufs der Leitungssitzung fortzufahren.",
  "bindPlanExecute.submit": "Orchestrierung verknüpfen",
  "bindPlanExecute.submitExtend": "Ausführungssitzungen hinzufügen",
  "bindPlanExecute.binding": "Wird verknüpft…",
  "bindPlanExecute.footerHint": "Bestehende Konversationen bleiben unverändert und erhalten die Orchestrierungsanweisungen.",
  "bindPlanExecute.plannerRequired": "Wählen Sie eine geeignete Leitungssitzung aus.",
  "bindPlanExecute.extendExecRequired": "Wählen Sie mindestens eine Ausführungssitzung für die aktive Orchestrierung aus.",
  "bindPlanExecute.deliveryBlocked": "Die Orchestrierung wurde gespeichert, die Benachrichtigung der Leitungssitzung ist jedoch fehlgeschlagen. Versuchen Sie es erneut.",
  "orchInfo.title": "Orchestrierungsdetails",
  "orchInfo.intro": "Übersicht über die beteiligten Leitungs-, Prüf- und Ausführungssitzungen dieser Orchestrierung.",
  "orchInfo.refresh": "Aktualisieren",
  "orchInfo.loading": "Orchestrierungsdetails werden geladen…",
  "orchInfo.loadFailed": "Orchestrierungsdetails konnten derzeit nicht geladen werden. Bitte versuchen Sie es erneut.",
  "orchInfo.empty": "Diese Sitzung gehört zu keinem Orchestrierungs-Workflow.",
  "orchInfo.workflowsLabel": "Orchestrierungs-Workflows",
  "orchInfo.workflowTab": (n: number) => `Workflow #${n}`,
  "orchInfo.workflowId": "Workflow-ID",
  "orchInfo.copyWorkflowId": "Workflow-ID kopieren",
  "orchInfo.copySessionId": "Sitzungs-ID kopieren",
  "orchInfo.round": (n: number) => `Runde ${n}`,
  "orchInfo.currentSession": "Aktuell",
  "orchInfo.archived": "Archiviert",
  "orchInfo.sessionMissing": "Diese Sitzung ist nicht mehr verfügbar.",
  "orchInfo.queuedCount": (n: number) => `${n} in Warteschlange`,
  "orchInfo.worktreeLabel": (name: string) => `Worktree: ${name}`,
  "orchInfo.plannerRole": "Leitungssitzung",
  "orchInfo.reviewerRole": "Prüfsitzung",
  "orchInfo.executorsRole": "Ausführungssitzungen",
  "orchInfo.ownerRole": "Auslösende Sitzung",
  "orchInfo.executorCount": (n: number) => `${n} gesamt`,
  "orchInfo.reviewerPending": "Noch nicht erstellt. Wird automatisch angelegt, sobald ein Ausführungsbericht eingeht.",
  "orchInfo.reviewerDisabled": "Die unabhängige Prüfung ist für diese Orchestrierung deaktiviert.",
  "orchInfo.reviewerLegacy": "Älterer Modus: Die Leitungssitzung prüft direkt.",
  "orchInfo.executorPending": "Noch nicht erstellt. Wird automatisch angelegt, sobald die Leitungssitzung eine Aufgabe zuweist.",
  "orchInfo.taskLabel": "Aufgabe",
  "orchInfo.summaryLabel": "Zusammenfassung",
  "orchInfo.footerHint": "Öffnen Sie eine aktive Sitzung oben, um deren Verlauf direkt anzuzeigen.",
  "orchInfo.state.planning": "In Planung",
  "orchInfo.state.executing": "In Ausführung",
  "orchInfo.state.reported": "Gemeldet",
  "orchInfo.state.reviewing": "In Prüfung",
  "orchInfo.state.summarizing": "Zusammenfassung",
  "orchInfo.state.awaitingConfirmation": "Wartet auf Bestätigung",
  "orchInfo.state.blocked": "Blockiert",
  "orchInfo.state.completed": "Abgeschlossen",
  "orchInfo.state.stopped": "Gestoppt",
  "orchInfo.reviewMode.enabled": "Unabhängige Prüfung aktiviert",
  "orchInfo.reviewMode.disabled": "Unabhängige Prüfung deaktiviert",
  "orchInfo.reviewMode.legacy": "Älteres Leitungs- und Prüfverfahren",
  "orchInfo.reviewStatus.pending": "Prüfung ausstehend",
  "orchInfo.reviewStatus.passed": "Prüfung bestanden",
  "orchInfo.reviewStatus.changesRequested": "Änderungen angefordert",
  "orchInfo.reviewStatus.blocked": "Prüfung blockiert",
  "orchInfo.worktree.shared": "Gemeinsamer Worktree",
  "orchInfo.worktree.each": "Eigene Worktrees",
  "launch.splitTasks": "Automatisch in mehrere Aufgaben aufteilen",
  "launch.splitTasksHint": "Die Leitungssitzung schlägt unabhängige Aufgaben vor. Prüfen Sie vor dem Start die Anweisungen, Agenten, Modelle und den Denkaufwand.",
  "launch.splitReview": "Ausführungsaufgaben prüfen",
  "launch.splitReviewHint": "Die Leitungssitzung koordiniert alle Aufgaben. Die unabhängige Prüfung richtet sich nach den Orchestrierungseinstellungen. Die Ausführung beginnt erst nach Ihrer Bestätigung.",
  "launch.splitConfirmed": "Diese Aufgaben wurden bestätigt.",
  "launch.splitClosed": "Dieser Vorschlag wartet nicht mehr auf Bestätigung.",
  "launch.splitRetry": "Ausstehende Nachrichten erneut zustellen",
  "launch.splitSharedDirectory": "Alle Ausführungssitzungen verwenden das Arbeitsverzeichnis der Leitungssitzung und gegebenenfalls deren Worktree.",
  "launch.createIn": "Erstellen in",
  "launch.workingDirectory": "Pfad zum Arbeitsverzeichnis",
  "launch.createAndStart": "Erstellen und starten",
  "launch.planExecuteTaskHint": "Beschreiben Sie die Aufgabe, Anforderungen und Abnahmekriterien für die Leitungssitzung.",
  "launch.planExecuteResult": "Zuerst startet die Leitungssitzung. Sobald der Plan steht, erstellt sie die Ausführungssitzung.",
  "launch.planExecuteWorktreeHint": "Neue Worktrees basieren auf dem aktuellen Commit und enthalten keine uncommitteten Änderungen. Schlägt die Erstellung fehl, startet die betroffene Sitzung nicht.",
  "launch.workflowDirectorySharedHint": "Alle Orchestrierungssitzungen teilen sich ein neues Verzeichnis und einen neuen Branch.",
  "launch.workflowDirectoryEachHint": "Die Leitungssitzung und jede Ausführungssitzung erhalten einen eigenen Worktree und einen eigenen Branch.",
  "launch.legacyPlanTitle": "Leitung und Prüfung",
  "launch.planTitle": "Leitung",
  "launch.reviewTitle": "Prüfung",
  "launch.reviewEnabled": "Unabhängige Prüfung aktivieren",
  "launch.reviewEnabledHint": "Ein separater Prüfer kontrolliert die Berichte und fordert Korrekturen an. Die Leitungssitzung verfolgt den Fortschritt und fasst die Ergebnisse zusammen.",
  "launch.reviewDisabledHint": "Ausführungsberichte gehen direkt an die Leitungssitzung, die die Ergebnisse zusammenfasst. Es findet keine unabhängige Prüfung statt.",
  "chat.origin.review": "Prüfung",
  "launch.execTitle": "Umsetzung",
  "launch.legacyPlanExecuteIntro": "Eine separate Leitungssitzung steuert die Umsetzung, prüft das Ergebnis und fordert Korrekturen an.",
  "launch.planExecuteIntro": "Die Leitungssitzung organisiert die Arbeit und fasst die Ergebnisse zusammen. Eine unabhängige Prüfung ist optional.",
  "chat.origin.plan": "Leitung",
  "chat.origin.exec": "Umsetzung",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "Aufrufer",
  "knowledge.callees": "Aufgerufene Symbole",
  "knowledge.explore": "Code erkunden",
  "knowledge.exploreHint": "Eine Funktion oder einen Ablauf beschreiben oder eine Datei bzw. ein Symbol nennen…",
  "knowledge.impact": "Auswirkungsanalyse",
  "knowledge.path": "Aufrufpfad",
  "knowledge.target": "Zielsymbol suchen…",
  "knowledge.depth": "Suchtiefe",
  "knowledge.noPath": "Im Index wurde kein gerichteter Aufrufpfad gefunden.",
  "knowledge.watching": "Automatische Synchronisierung aktiv",
  "knowledge.onDemand": "Vor Abfragen synchronisieren",
  "knowledge.overview": "Übersicht",
  "knowledge.uncertain": "Abgeleitete Beziehung",
  "knowledge.kind": "Symboltyp",
  "knowledge.language": "Sprache",
  "knowledge.results": "Ergebnisse",
  "knowledge.resultLarge": "Das Ergebnis ist zu groß für die Anzeige. Grenzen Sie die Abfrage ein oder verringern Sie die Suchtiefe.",
  "knowledge.queryFailed": "Die Codeabfrage ist fehlgeschlagen. Erneut versuchen oder den Index synchronisieren.",
  "knowledge.liveHelp": "Dateiänderungen werden synchronisiert, solange der Abfrageprozess läuft. Nach seinem Leerlaufende werden Änderungen vor der nächsten Abfrage nachgeholt.",
  "knowledge.startHelp": "Mit aktivierter Indizierung können Sie Code suchen, Aufrufe verfolgen und die Auswirkungen einer Änderung analysieren. Die Analyse läuft im Backend ohne KI-Modell.",
  "knowledge.title": "Codegraph",
  "knowledge.intro": "Untersuchen Sie Codebeziehungen und verknüpfen Sie sie mit gespeicherten Entwurfsentscheidungen.",
  "knowledge.setup": "Installieren Sie CodeGraph auf diesem Backend, um Projekte zu indizieren.",
  "knowledge.downloadNotice": "Lädt die geprüfte CodeGraph-Laufzeit von GitHub herunter. Die Indizierung erfolgt auf diesem Rechner; Telemetrie und Updateprüfungen sind deaktiviert.",
  "knowledge.install": "CodeGraph herunterladen",
  "knowledge.installing": "Download und Installation…",
  "knowledge.directory": "Arbeitsverzeichnis",
  "knowledge.enable": "Indizierung aktivieren",
  "knowledge.disable": "Indizierung deaktivieren",
  "knowledge.sync": "Synchronisieren",
  "knowledge.ready": "Bereit",
  "knowledge.disabled": "Deaktiviert",
  "knowledge.indexing": "Indizierung läuft…",
  "knowledge.syncing": "Synchronisierung läuft…",
  "knowledge.failed": "Fehlgeschlagen",
  "knowledge.symbols": "Symbole",
  "knowledge.files": "Dateien",
  "knowledge.edges": "Beziehungen",
  "knowledge.search": "Symbole oder Dateipfade suchen…",
  "knowledge.searchButton": "Suchen",
  "knowledge.noResults": "Keine passenden Symbole.",
  "knowledge.selectSymbol": "Wählen Sie ein Symbol aus, um Quellcode, Beziehungen und verknüpfte Wissenseinträge anzuzeigen.",
  "knowledge.source": "Quellcode",
  "knowledge.incoming": "Eingehende Beziehungen",
  "knowledge.outgoing": "Ausgehende Beziehungen",
  "knowledge.noEdges": "Keine indizierten Beziehungen.",
  "knowledge.analysisNote": "Die Beziehungen stammen aus einer statischen Analyse und können unvollständig oder unsicher sein.",
  "knowledge.changed": "Die Datei wurde während der Abfrage geändert. Synchronisieren Sie erneut, bevor Sie Zeilennummern verwenden oder die Prüfung bestätigen.",
  "knowledge.truncated": "Diese Ansicht ist begrenzt. Einige Beziehungen oder Quellcodezeilen werden nicht angezeigt.",
  "knowledge.linkMemory": "Wissenseintrag verknüpfen",
  "knowledge.chooseMemory": "Wissenseintrag auswählen",
  "knowledge.noLinks": "Noch keine Codeverknüpfungen. Sie können einen Wissenseintrag in der Symbolansicht verknüpfen.",
  "knowledge.inspect": "Code und Eintrag prüfen",
  "knowledge.unlink": "Verknüpfung entfernen",
  "knowledge.codeReferences": "Codeverweise",
  "knowledge.refresh": "Aktualisieren",
  "knowledge.current": "Unverändert",
  "knowledge.review": "Prüfung erforderlich",
  "knowledge.unavailable": "Nicht verfügbar",
  "knowledge.reviewHelp": "Vergleichen Sie diesen Eintrag mit dem angezeigten Code. Die Bestätigung erfasst die aktuelle Dateiversion, ohne den Text des Eintrags zu ändern.",
  "knowledge.confirmReview": "Prüfung bestätigen",
  "knowledge.agentHint": "Agenten können in diesem Verzeichnis vkb search \"Thema\" verwenden. Abfragen synchronisieren aktivierte Indizes und liefern Code und Wissenseinträge getrennt zurück.",
  "knowledge.busy": "Eine Indizierungsaufgabe läuft. Sie können diese Seite schließen oder die Indizierung deaktivieren, um die Aufgabe zu stoppen.",
  "knowledge.disabledHelp": "Aktivieren Sie die Indizierung dieses Verzeichnisses, um Code abzufragen. Beim Deaktivieren bleiben Index und Verknüpfungen zu Wissenseinträgen erhalten.",
  "knowledge.conflict": "Code oder Eintrag wurden geändert. Laden Sie beide neu, bevor Sie diese Verknüpfung speichern.",
  "knowledge.symbolMissing": "Symbol oder Quellcode sind nicht mehr verfügbar. Synchronisieren Sie und suchen Sie erneut.",
  "knowledge.directoryMissing": "Dieses Arbeitsverzeichnis fehlt oder wurde geändert. Prüfen Sie die Projekt- und Sitzungspfade.",
  "knowledge.partial": "Der Index ist unvollständig. Synchronisieren Sie erneut und prüfen Sie, ob die Quelldateien lesbar sind.",
  "knowledge.interrupted": "Die vorherige Aufgabe wurde unterbrochen. Synchronisieren Sie, um sie erneut zu versuchen.",
  "knowledge.checksum": "Die Prüfsumme des Downloads stimmt nicht überein. Die Laufzeit wurde nicht installiert.",
  "knowledge.downloadFailed": "CodeGraph konnte nicht heruntergeladen werden. Prüfen Sie die Verbindung des Backends zu GitHub und versuchen Sie es erneut.",
  "knowledge.timeout": "Die Indizierung hat das Zeitlimit überschritten. Prüfen Sie die Repository-Größe und versuchen Sie es erneut.",
  "knowledge.error": "Der Vorgang ist fehlgeschlagen. Prüfen Sie die Verzeichnisberechtigungen und die Laufzeit auf dem Backend und versuchen Sie es erneut.",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "Projekte und Sitzungen",
  "memory.up": "Eine Ebene nach oben",
  "memory.manualGroup": "Manuell erstellt",
  "memory.legacyGroup": "Früher zusammengeführte Einträge",
  "memory.unknownProject": "Quellprojekt unbekannt",
  "nb.addLink": "Link einfügen",
  "nb.attach": "Datei anhängen",
  "nb.browse": "Durchsuchen",
  "nb.chooseNote": "Mit einer Notiz beginnen",
  "nb.closeHint": "Diese Wissensbasis aus der Liste entfernen. Die Dateien bleiben auf dem Datenträger erhalten.",
  "nb.closeVault": "Wissensbasis schließen",
  "nb.conflict": "Die Datei wurde außerhalb dieses Editors geändert. Ihr Entwurf bleibt erhalten. Laden Sie die Datei neu oder speichern Sie den Entwurf als neue Notiz.",
  "nb.copyTo": "In eine lokale Wissensbasis kopieren",
  "nb.createVault": "Wissensbasis erstellen",
  "nb.destination": "Zielpfad",
  "nb.download": "Herunterladen",
  "nb.downloadHint": "Laden Sie diesen Anhang herunter, um ihn in einer anderen Anwendung zu öffnen.",
  "nb.empty": "Öffnen Sie einen Ordner oder erstellen Sie eine Wissensbasis, um mit dem Schreiben zu beginnen.",
  "nb.emptyImport": "Es wurden keine importierbaren Dateien ausgewählt.",
  "nb.emptyNotes": "Notizen werden als Markdown-Dateien gespeichert.",
  "nb.emptyOutline": "Die Überschriften des Dokuments erscheinen hier.",
  "nb.emptyTrash": "Der Papierkorb ist leer.",
  "nb.error": "Die Wissensbasis ist nicht erreichbar. Prüfen Sie die Verbindung und den Ordner und versuchen Sie es erneut.",
  "nb.exists": "Das Ziel ist bereits vorhanden. Wählen Sie einen anderen Namen oder Ordner.",
  "nb.favorites": "Favoriten",
  "nb.files": "Dateien",
  "nb.folder": "Ordner",
  "nb.generatedHint": "Aus Ihren Sitzungen aufbereitetes Wissen mit Quellen und Versionsverlauf.",
  "nb.homeHint": "Durchsuchen Sie die Sitzungswissensdatenbank und lokale Wissensbasen.",
  "nb.homeSearch": "Sitzungswissen und lokale Notizen durchsuchen…",
  "nb.layout": "Layout",
  "nb.layoutCards": "Karten",
  "nb.layoutList": "Liste",
  "nb.loadMore": "Mehr laden",
  "nb.import": "Importieren",
  "nb.importFiles": "Dateien auswählen",
  "nb.importFolder": "Ordner auswählen",
  "nb.importHint": "Dateien werden in den gewählten Ordner kopiert. Vorhandene Dateien werden nicht überschrieben; versteckte Konfigurationsordner werden übersprungen.",
  "nb.imported": "Importiert",
  "nb.imports": "Importverlauf",
  "nb.importsEmpty": "Noch keine Importe.",
  "nb.importRoot": "Stammverzeichnis der Wissensbasis",
  "nb.importBusy": "Für diese Wissensbasis läuft bereits ein Import.",
  "nb.importDelete": "Eintrag löschen",
  "nb.importDeleteConfirm": "Diesen Importeintrag löschen? Bereits importierte Dateien bleiben erhalten.",
  "nb.importDone": "Import abgeschlossen",
  "nb.importDuration": (seconds: string) => `${seconds} s`,
  "nb.importFailed": "Import fehlgeschlagen",
  "nb.importFilePending": "Nicht importiert",
  "nb.importHideFiles": "Dateien ausblenden",
  "nb.importInterruptedHint": "Der Import wurde vor dem Abschluss beendet.",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total} Dateien`,
  "nb.importShowFiles": (count: string) => `Dateien (${count})`,
  "nb.importSkipHidden": "Versteckte Datei oder Ordner",
  "nb.importStatusCancelled": "Abgebrochen",
  "nb.importStatusCompleted": "Abgeschlossen",
  "nb.importStatusFailed": "Fehlgeschlagen",
  "nb.importStatusInterrupted": "Unterbrochen",
  "nb.importStatusRunning": "Wird importiert",
  "nb.incomplete": "Der Vorgang konnte nicht abgeschlossen werden. Prüfen Sie die Dateien und versuchen Sie es erneut.",
  "nb.info": "Notizdetails",
  "nb.invalid": "Der Name oder Pfad ist ungültig.",
  "nb.links": "Ausgehende Links",
  "nb.local": "Lokale Dateien",
  "nb.localVaults": "Lokale Wissensbasen",
  "nb.move": "Umbenennen oder verschieben",
  "nb.moveHint": "Geben Sie einen Pfad relativ zum Stammordner der Wissensbasis ein. Beim Verschieben werden vorhandene Notizlinks aktualisiert.",
  "nb.name": "Name",
  "nb.newFolder": "Neuer Ordner",
  "nb.newNote": "Neue Notiz",
  "nb.noLinks": "Noch keine verknüpften Notizen.",
  "nb.tags": "Tags",
  "nb.notes": "Notizen",
  "nb.openVault": "Wissensbasis öffnen",
  "nb.outline": "Gliederung",
  "nb.quickOpen": "Schnell öffnen",
  "nb.readOnly": "Diese Datei kann nicht als UTF-8-Markdown-Notiz bearbeitet werden.",
  "nb.recent": "Letzte Notizen",
  "nb.restore": "Wiederherstellen",
  "nb.reload": "Vom Datenträger neu laden",
  "nb.root": "Ordnerpfad",
  "nb.rootHint": "Wählen Sie einen Ordner auf dem verbundenen Computer. Vorhandene Markdown-Dateien und Anhänge bleiben an ihrem bisherigen Ort.",
  "nb.saveCopy": "Als neue Notiz speichern",
  "nb.saved": "Auf Datenträger gespeichert",
  "nb.saving": "Wird gespeichert…",
  "nb.search": "Notizen durchsuchen…",
  "nb.searchAllVaults": "Alle Wissensbasen",
  "nb.searchCount": (count: string) => `${count} Ergebnisse`,
  "nb.searchEmpty": "Keine Notiz passt zu dieser Suche.",
  "nb.searchEmptyAll": "Nichts passt zu dieser Suche.",
  "nb.searchFuzzy": "Keine genauen Treffer. Es werden ungefähre Ergebnisse angezeigt.",
  "nb.searchLine": (line: string) => `Zeile ${line}`,
  "nb.searchMatches": (count: string) => `${count} Treffer`,
  "nb.searchMore": "Es werden nur die ersten Ergebnisse aufgelistet. Grenzen Sie die Suche ein, um die übrigen zu sehen.",
  "nb.searchRelated": "Verknüpfte Notizen",
  "nb.searchResults": "Suchergebnisse",
  "nb.searchScope": "Suchbereich",
  "nb.searchThisVault": "Diese Wissensbasis",
  "nb.skipped": "Übersprungen",
  "nb.split": "Geteilte Ansicht",
  "nb.tooLarge": "Die Datei oder Auswahl überschreitet die Grenzen der Wissensbasis.",
  "nb.trash": "Papierkorb",
  "nb.trashHint": "Dieses Element in den Papierkorb der Wissensbasis verschieben. Es kann später wiederhergestellt werden.",
  "nb.unsaved": "Ungespeicherte Änderungen",
  "nb.vaults": "Wissensbasen",
  "nb.view": "Ansichtsmodus",
  "nb.welcome": "Ihre Wissensbasen",
  "nb.welcomeText": "Schreiben Sie frei, verknüpfen Sie Gedanken und bewahren Sie Ihre Notizen in gewöhnlichen lokalen Dateien auf. Öffnen Sie einen vorhandenen Markdown-Ordner oder importieren Sie Dokumente in eine neue Wissensbasis.",
  "memory.globalMemory": "Sitzungswissensdatenbank",
  "memory.collections": "Archivierte Sitzungen",
  "memory.collectionConversation": "Konversation",
  "memory.collectionEmptyEntries": "Für diese Konversation gibt es noch keine Wissenseinträge.",
  "memory.collapseAllProjects": "Alle Projekte einklappen",
  "memory.expandAllProjects": "Alle Projekte ausklappen",
  "memory.title": "Wissensbasis",
  "memory.add": "Zur Wissensbasis hinzufügen",
  "memory.intro": "Wissen nach Projekt und Sitzung organisieren. Gespeicherte Einträge bleiben unabhängig von ihren Quellen und können manuell bearbeitet werden.",
  "memory.entries": "Wissenseinträge",
  "memory.emptyJobs": "Noch keine Verarbeitungen.",
  "memory.jobs": "Verarbeitungsverlauf",
  "memory.empty": "Keine passenden Einträge. Erstellen Sie Wissenseinträge aus einer Sitzung oder legen Sie einen Eintrag manuell an.",
  "memory.emptyDetail": "Wählen Sie einen Eintrag, um Inhalte, Verknüpfungen und Quellen zu lesen.",
  "memory.new": "Neuer Eintrag",
  "memory.titleField": "Titel",
  "memory.summary": "Zusammenfassung",
  "memory.content": "Inhalt (Markdown)",
  "memory.tags": "Tags (durch Kommas getrennt)",
  "memory.related": "Verwandte Einträge",
  "memory.sources": "Quellen",
  "memory.history": "Versionsverlauf",
  "memory.restore": "Diese Version wiederherstellen",
  "memory.restoreConfirm": "Diese Version als neue Fassung wiederherstellen? Die aktuelle Fassung bleibt im Verlauf erhalten.",
  "memory.deleteConfirm": "Diesen Eintrag samt Versionsverlauf löschen? Die Quellsitzungen bleiben erhalten.",
  "memory.groupDeleteConfirm": (count: string) => `Alle ${count} Wissenseinträge dieser Gruppe löschen? Das Projekt bzw. die Sitzung selbst bleibt erhalten.`,
  "memory.export": "Markdown exportieren",
  "memory.selectAgent": "Agent",
  "memory.model": "Modell (optional)",
  "memory.modelHint": "Leer lassen, um das im Agenten konfigurierte Modell zu verwenden.",
  "memory.compile": "Aufbereiten und speichern",
  "memory.compileHelp": "Der ausgewählte Agent bereitet diese Sitzung auf. Eine erneute Erstellung ersetzt die zuvor erzeugten Einträge dieser Sitzung, einschließlich manueller Änderungen. Der Sitzungstext wird über den konfigurierten Agenten an das Modell gesendet.",
  "memory.unavailable": "Nicht installiert oder konfiguriert",
  "memory.allTags": "Alle Tags",
  "memory.updated": "Zuletzt aktualisiert",
  "memory.titleSort": "Titel",
  "memory.sourceNote": "Dieser Stand bewahrt den für die Aufbereitung verwendeten Unterhaltungstext, auch wenn die ursprüngliche Sitzung gelöscht wird.",
  "memory.noKnowledge": "Es wurden keine wiederverwendbaren Erkenntnisse extrahiert. Die zuvor erzeugten Einträge dieser Sitzung wurden entfernt.",
  "memory.queued": "Wartet auf den Start",
  "memory.cancelling": "Wird abgebrochen",
  "memory.schedulingHint": "Verschiedene Sitzungen können parallel verarbeitet werden. Ein neuer Auftrag bricht einen noch nicht abgeschlossenen Auftrag für diese Sitzung ab und ersetzt ihn.",
  "memory.waitingHint": "Dieser Auftrag startet automatisch, sobald der vorherige Auftrag für diese Sitzung beendet wurde.",
  "memory.running": "In Bearbeitung",
  "memory.completed": "Abgeschlossen",
  "memory.failed": "Fehlgeschlagen",
  "memory.cancelled": "Abgebrochen",
  "memory.extract": "Themen werden extrahiert",
  "memory.merge": "Wissen wird zusammengeführt",
  "memory.commit": "Einträge werden gespeichert",
  "memory.done": "Gespeichert",
  "memory.closeHint": "Sie können dieses Fenster während der Verarbeitung schließen und den Fortschritt im Verarbeitungsverlauf verfolgen.",
  "memory.conflict": "Dieser Eintrag wurde während des Vorgangs geändert. Laden Sie ihn neu und versuchen Sie es erneut. Ihre Änderungen wurden nicht gespeichert.",
  "memory.duplicate": "Ein Eintrag mit diesem Titel existiert bereits. Öffnen Sie ihn, um die Inhalte zusammenzuführen.",
  "memory.notFound": "Dieser Eintrag, diese Quelle oder dieser Auftrag existiert nicht mehr.",
  "memory.noTranscript": "Für diese Sitzung ist keine lesbare Unterhaltung verfügbar.",
  "memory.agentUnavailable": "Der gewählte Agent ist nicht verfügbar. Prüfen Sie seinen Programmpfad in den Einstellungen.",
  "memory.invalid": "Einige Felder oder Verknüpfungen sind ungültig. Prüfen Sie Titel, Inhalt und verwandte Einträge.",
  "memory.processFailed": "Der Agent konnte den Vorgang nicht abschließen. Prüfen Sie Anmeldung, Modell und CLI-Einstellungen und versuchen Sie es erneut.",
  "memory.timeout": "Zeitüberschreitung beim Agenten. Versuchen Sie es mit einem verfügbaren Modell oder einer kürzeren Unterhaltung erneut.",
  "memory.interrupted": "Die Verarbeitung wurde unterbrochen. Sie können sie mit dem gespeicherten Quellstand erneut starten.",
  "memory.tooLarge": "Quelle, Kontext oder Ausgabe überschreitet die unterstützte Größe. Nichts wurde gekürzt oder gespeichert.",
  "memory.invalidOutput": "Der Agent hat ungültige strukturierte Daten zurückgegeben. Nichts wurde gespeichert. Versuchen Sie es erneut oder wählen Sie einen anderen Agenten.",
  "memory.loadError": "Die Wissensbasis konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.",
  "memory.unsaved": "Nicht gespeicherte Änderungen verwerfen?",
  "memory.source": "Gespeicherter Quellstand",

  // ── Common ──
  "common.cancel": "Abbrechen", // Cancel
  "common.confirm": "OK", // OK
  "common.delete": "Löschen", // Delete
  "common.save": "Speichern", // Save
  "common.create": "Erstellen", // Create
  "common.close": "Schließen", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "Als Markdown kopieren",
  "chat.copyEntireMessage": "Gesamte Nachricht kopieren",
  "chat.quoteSelection": "In Antwort zitieren",
  "chat.imageViewOriginal": "Originalbild anzeigen",
  "chat.imageCopy": "Bild kopieren",
  "chat.imageSave": "Bild speichern",
  "chat.imageActionFailed": "Die Bildaktion konnte nicht ausgeführt werden. Bitte versuchen Sie es erneut.",
  "chat.openInVelaTerm": "In VelaTerm öffnen",
  "chat.openWithDefaultApp": "Mit Standard-App öffnen",
  "chat.openWithDefaultAppFailed": "Diese Datei konnte nicht mit der Standard-App geöffnet werden.",
  "clipboard.unresponsive":
    "Die Quell-App der Zwischenablage reagiert nicht, daher wurde nichts eingefügt. Bitte versuchen Sie es gleich noch einmal.",
  "service.restartedNotice":
    "Der Hintergrunddienst wurde unerwartet neu gestartet; zuvor laufende Sitzungen wurden beendet.",
  "common.copy": "Kopieren", // Copy
  "common.cut": "Ausschneiden", // Cut
  "common.paste": "Einfügen", // Paste
  "common.selectAll": "Alles auswählen", // Select All
  "common.copied": "Kopiert", // Copied
  "common.copyFailed": "Kopieren fehlgeschlagen. Bitte versuchen Sie es erneut.",
  "chat.sync.connecting": "Verbindung zum Host wird hergestellt…",
  "chat.sync.loading": "Unterhaltung wird synchronisiert…",
  "chat.sync.slow": "Warten auf Antwort des Hosts",
  "chat.sync.retryingIn": (seconds: number) => `Neuer Versuch in ${seconds} s…`,
  "chat.sync.failed": "Synchronisierung fehlgeschlagen. Bereits geladene Nachrichten bleiben verfügbar.",
  "chat.sync.history": "Ältere Nachrichten laden",
  "chat.rail.title": "Ihre Nachrichten",
  "chat.rail.imageMessage": "Bildnachricht",
  "chat.rail.emptyMessage": "Leere Nachricht",
  "chat.rail.loading": "Ältere Nachrichten werden geladen…",
  "chat.rail.unavailable": "Diese Nachricht ist nicht mehr verfügbar.",
  "chat.rail.failed": "Diese Nachricht konnte nicht geladen werden.",
  "chat.submission.updateRequired": "Aktualisieren Sie den Server, bevor Sie mit diesem Client Nachrichten senden.",
  "chat.submission.sending": "Wird gesendet…",
  "chat.submission.sent": "Gesendet",
  "chat.submission.queued": "In der Warteschlange",
  "chat.submission.failed": "Senden fehlgeschlagen",
  "chat.submission.unknown": "Zustellung nicht bestätigt",
  "chat.submission.stopPreviousAndRetry": "Vorherigen Agenten stoppen und erneut versuchen",
  "chat.submission.check": "Status prüfen",
  "common.retry": "Erneut versuchen", // Retry
  "common.experimental": "Experimentell",
  "common.refresh": "Aktualisieren", // Refresh
  "common.loading": "Lädt…", // Loading…
  "common.prev": "Zurück", // Previous
  "common.next": "Weiter", // Next
  "common.on": "An", // On
  "common.off": "Aus", // Off
  "common.gotIt": "Verstanden", // Got it
  "common.rename": "Umbenennen", // Rename
  "common.edit": "Bearbeiten", // Edit
  "common.open": "Öffnen", // Open
  "common.session": "Sitzung", // Session

  // ── Session types and status ──
  "kind.terminal": "Terminal", // Terminal
  "kind.browser": "Browser", // Browser
  "status.idle": "Inaktiv", // Idle
  "status.running": "Läuft", // Running
  "status.exited": "Beendet", // Exited
  "status.error": "Fehler", // Error
  "status.working": "Arbeitet", // Working
  "status.asking": "Bestätigung nötig", // Needs confirmation
  "status.waiting": "Gesehen", // Viewed
  "status.awaitingParent": "Wartet auf übergeordnete Sitzung", // Waiting for parent session
  "status.awaitingChildren": "Wartet auf Untersitzungen", // Waiting for child sessions
  "status.reported": "Gemeldet",
  "status.background": "Hintergrundaufgaben laufen", // Background tasks running
  "status.unavailable": "Status nicht verfügbar",
  "indicator.unread": "Ungelesen · ausstehend", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `Build vom ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `Versionskonflikt: Frontend v${frontend} ≠ Backend v${backend} – neu bauen oder synchron bereitstellen.`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `Hot-Reload um ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) => `System folgen (aktuell ${resolved})`, // Follow system (currently {resolved})
  "titlebar.themeDark": "Dunkel", // Dark
  "titlebar.themeClassicDark": "Dunkel (klassisch)", // Classic Dark
  "titlebar.themeLight": "Hell", // Light
  "titlebar.browser": "Integrierter Browser", // Built-in Browser
  "titlebar.remoteAccess": "Fernzugriff (Browser)", // Remote Access (Browser)
  "titlebar.connectRemote": "Mit Remote-Server verbinden", // Connect to Remote Server
  "titlebar.mirrored": "Gespiegelt", // Mirrored
  "titlebar.mirroredHint":
    "Spiegelung ist aktiv: Tabs, Splits und die aktive Sitzung folgen dem Host. Der Schalter liegt auf dem Host.", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `Gespiegelt von ${n}`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `${n} Remote-Client${n === 1 ? " ist" : "s sind"} verbunden. Tabs, Splits und die aktive Sitzung sind gemeinsam, und beide Seiten können sie umstellen.`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "Verbundene Clients", // Attached clients
  "titlebar.clientUnnamed": "Unbenannter Client", // Unnamed client
  "titlebar.clientSince": (time: string) => `seit ${time}`, // since {time}
  "titlebar.feedback": "Feedback", // Feedback
  "titlebar.share": "Teilen", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "Datei", // File
  "menubar.terminal": "Terminal",
  "menubar.help": "Hilfe", // Help
  "menubar.newTerminal": "Neues Terminal", // New Terminal
  "menubar.visitWebsite": "Website besuchen", // Visit Website
  "menubar.sendFeedback": "Feedback senden", // Send Feedback
  "menubar.clearBadges": "Benachrichtigungsmarkierungen löschen", // Clear Notification Badges
  "share.title": "VelaTerm teilen", // Share VelaTerm
  "share.subtitle":
    "Hinter VelaTerm steht ein kleines Team. Wenn es dir gefällt, teile VelaTerm bitte mit anderen. Dass dadurch mehr Menschen von uns erfahren, bedeutet unserem Team sehr viel. Danke für deine Unterstützung! ❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "Link kopieren", // Copy link
  "share.openLinkFailed": "Dieser Link konnte nicht geöffnet werden. Per Rechtsklick können Sie die Adresse kopieren.", // Could not open this link…
  "share.copied": "Kopiert!", // Copied!
  "share.wechatMoments": "WeChat Moments",
  "share.weibo": "Weibo",
  "share.xiaohongshu": "Xiaohongshu",
  "share.xiaohongshuAction":
    "Beitragstext und Link kopieren und das Xiaohongshu Creator Center öffnen",
  "share.wechatQrTitle": "In WeChat Moments teilen",
  "share.wechatQrHint":
    "Scanne den Code mit WeChat, öffne den Link und wähle dann „In Moments teilen“.",
  "share.backToPlatforms": "Zurück zu den Teilen-Optionen",
  "titlebar.appearance": "Darstellung", // Appearance
  "titlebar.showLeft": "Seitenleiste einblenden", // Show sidebar
  "titlebar.hideLeft": "Seitenleiste ausblenden", // Hide sidebar
  "titlebar.showRight": "Infopanel einblenden", // Show info panel
  "titlebar.hideRight": "Infopanel ausblenden", // Hide info panel
  "titlebar.searchPlaceholder": "Sitzungen, Inhalte & Wissen durchsuchen…",
  "titlebar.searchTitle": (shortcut: string) => `Sitzungen, Inhalte & Wissen durchsuchen (${shortcut})`,
  "titlebar.remoteConnectionTitle": "Remote-Verbindung", // Remote connection
  "titlebar.remoteHostLabel": "Host", // Host
  "titlebar.remoteBuildLabel": "Version", // Version
  "titlebar.remoteMirrorLabel": "Spiegelung", // Mirroring
  "titlebar.remoteMirrorOn": "Aktiv", // Active
  "titlebar.remoteMirrorOff": "Aus", // Off
  "titlebar.copyAddress": "Adresse kopieren", // Copy address
  "titlebar.addressCopied": "Kopiert", // Copied
  "titlebar.winMinimize": "Minimieren", // Minimize
  "titlebar.winMaximize": "Maximieren", // Maximize
  "titlebar.winRestore": "Wiederherstellen", // Restore
  "titlebar.winClose": "Schließen", // Close

  // ── Settings ──
  "settings.title": "Einstellungen", // Settings
  "settings.catTerminal": "Terminal", // Terminal
  "settings.catBehavior": "Verhalten", // Behavior
  "settings.catAgents": "Agenten", // Agents
  "settings.catPlugins": "Plugins",
  "settings.agentDefaultsTitle": "Standardeinstellungen für neue Sitzungen",
  "settings.referSummaryTitle": "Kontext für Sitzungsverweise",
  "settings.referSummaryMode": "Kontextmodus",
  "settings.referSummaryFull": "Vollständiges Protokoll",
  "settings.referSummaryFirst": "Zuerst zusammenfassen",
  "settings.referSummaryAgent": "Agent für Zusammenfassungen",
  "settings.referSummaryHint":
    "Standardmäßig übergibt vrefer --ask das vollständige Protokoll an den antwortenden Agenten. „Zuerst zusammenfassen“ komprimiert es mit dem hier gewählten Agenten, Modell und Denkaufwand; die endgültige Antwort erhält zusätzlich relevante Auszüge aus dem Originaltext.",
  "settings.permDefault": "Standard", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `Startet mit ${flag}. Überspringt alle Berechtigungsabfragen — mit Vorsicht verwenden.`,
  "settings.permViaEnvHint":
    "Überspringt alle Berechtigungsabfragen via Konfig-Injektion (kein CLI-Flag). Gilt für diese Sitzung beim Start.", // YOLO flag hint
  "settings.permViaAnswerHint":
    "Genehmigt in der Konversationsansicht jede Berechtigungsanfrage, auch für Befehle, die über den Arbeitsbereich hinausgehen. Mit Vorsicht verwenden.",
  "settings.catGeneral": "Allgemein", // General
  "settings.cliLabel": "Shell-Befehl",
  "settings.cliInstall": "‘vela’-Befehl installieren",
  "settings.cliUninstall": "‘vela’-Befehl deinstallieren",
  "settings.cliInstalledAt": (path: string) => `Installiert unter ${path}`,
  "settings.cliConflict": (path: string) =>
    `Unter ${path} existiert bereits ein anderer ‘vela’-Befehl. VelaTerm überschreibt ihn nicht.`,
  "settings.cliHint":
    "Fügt `vela <Projektpfad>` wie den VS-Code-Befehl `code` zum PATH hinzu.",
  "settings.agentArgsHint":
    "Standard-Startargumente für neue Sitzungen jedes Agententyps. Beim Erstellen oder Bearbeiten pro Sitzung gesetzte Argumente haben Vorrang. Leer lassen für keine.", // Agent default launch args hint
  "settings.agentPathLabel": "Pfad zur ausführbaren Datei (optional)", // Executable path (optional)
  "settings.agentPathPlaceholder":
    "z. B. ~/.local/bin/claude — leer = über PATH suchen", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "Wenn gesetzt, starten Sitzungen dieses Typs über diesen vollständigen Pfad, statt den Befehl im PATH zu suchen. Nützlich, wenn der Agent installiert ist, aber nicht im PATH der Shell liegt. Wird nach erfolgreicher Ein-Klick-Installation automatisch ausgefüllt, wenn der Ort erkannt wird.", // Agent executable path hint
  "settings.agentDefaultView": "Standardansicht", // Default view
  "settings.agentDefaultViewHint":
    "Die Ansicht, in der neue Sitzungen dieses Agenten geöffnet werden. Bestehende Sitzungen behalten die Ansicht, mit der sie erstellt wurden.", // Agent default view hint
  "settings.agentShowInMenu": "Im +-Menü anzeigen",
  "settings.agentShowInMenuHint":
    "Diesen Agenten im Menü für neue Sitzungen in der Seitenleiste anzeigen. Bestehende Sitzungen bleiben sichtbar und funktionieren weiter.",
  "envVars.label": "Umgebungsvariablen (optional)",
  "envVars.keyPlaceholder": "VARIABLENNAME",
  "envVars.valuePlaceholder": "Wert (leer = aus Shell entfernen)",
  "envVars.add": "Variable hinzufügen",
  "envVars.remove": "Variable entfernen",
  "envVars.hint":
    "Wird beim Start dieses Agenten oder dieser Sitzung angewendet (z. B. ANTHROPIC_BASE_URL oder OPENAI_BASE_URL für ein lokales KI-Gateway). Ein leerer Wert hebt eine aus der Shell geerbte Variable auf.",
  "envVars.invalidKey": (k: string) => `Ungültiger Variablenname: ${k}`,
  "envVars.protectedKey": (k: string) => `${k} wird von VelaTerm verwaltet und kann nicht überschrieben werden.`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "DeepSeek-Konversationen laufen über OpenCode. Tragen Sie hier API-Adresse und Schlüssel ein, um für alle Konversationen dieselbe Anmeldung zu verwenden.",
  "settings.deepseekBaseUrl": "API-Adresse",
  "settings.deepseekEndpointHint":
    "Bleibt die Adresse leer, wird der offizielle Endpunkt verwendet. Änderungen gelten ab der nächsten Nachricht.",
  "settings.deepseekApiKey": "API-Schlüssel",
  "settings.deepseekKeySaved": "Gespeichert (leer lassen, um ihn zu behalten)",
  "settings.deepseekKeyPlaceholder": "DeepSeek-API-Schlüssel eingeben",
  "settings.deepseekRemoveKey": "Schlüssel entfernen",
  "settings.deepseekSaved": "Gespeichert.",
  "settings.deepseekInvalid": "Geben Sie eine gültige HTTP(S)-API-Adresse und einen einzeiligen API-Schlüssel ein.",
  "settings.deepseekLocalOnly": "Diese Zugangsdaten liegen auf dem Host-Gerät und können nur dort geändert werden.",
  "settings.appearance": "Darstellung", // Appearance
  "settings.darkTheme": "Dunkles Design", // Dark theme
  "settings.lightTheme": "Helles Design", // Light theme
  "settings.themeClassic": "Klassisch", // Classic
  "settings.accent": "Akzent", // Accent
  "settings.darkAccent": "Dunkler Akzent", // Dark accent
  "settings.lightAccent": "Heller Akzent", // Light accent
  "settings.accentGreen": "Grün", // Green
  "settings.accentBlue": "Blau", // Blue
  "settings.accentAmber": "Bernstein", // Amber
  "settings.accentViolet": "Violett", // Violet
  "settings.accentAuto": "Thema folgen", // Follow theme
  "settings.density": "Dichte", // Density
  "settings.densityCompact": "Kompakt", // Compact
  "settings.densityRegular": "Normal", // Regular
  "settings.densityComfy": "Locker", // Comfy
  "settings.pane": "Bereiche", // Panes
  "settings.paneFlush": "Bündig", // Flush
  "settings.paneCard": "Karte", // Card
  "settings.divider": "Trennlinie", // Divider
  "settings.dividerSubtle": "Dezent", // Subtle
  "settings.dividerVisible": "Sichtbar", // Visible
  "settings.nav": "Seitenleiste", // Sidebar
  "settings.navTree": "Baum", // Tree
  "settings.navCompact": "Kompakt", // Compact
  "settings.tabs": "Tabs", // Tabs
  "settings.tabsHint": "„Einzeln“ verwendet für jede geöffnete Sitzung denselben Tab weiter und lässt die übrigen im Hintergrund laufen. „Mehrere“ gibt jeder Sitzung einen eigenen Tab.", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "Dynamische Ergänzung des Statusfilters",
  "settings.dynamicStatusFilterHint": "Ein Statusfilter behält die Sitzungen, die beim Anwenden übereingestimmt haben. Ist die Option aktiv, werden später hinzukommende Treffer ergänzt. Sitzungen werden bei Statuswechseln nie entfernt.", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "Einzeln", // Single
  "settings.tabMulti": "Mehrere", // Multi
  "settings.maxLiveTabs": "Background limit", // Background limit
  "settings.maxLiveTabsHint": "Wie viele Sitzungen im Einzel-Tab-Modus im Hintergrund weiterlaufen. Oberhalb der Grenze wird die älteste untätige Sitzung geschlossen; arbeitende, auf eine Eingabe wartende oder ungelesen benachrichtigte bleiben erhalten.", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "Standard-Shell", // Default shell
  "settings.gitbashMinimalHint": "Das mitgelieferte minimale Git Bash enthält kein git, ssh und curl. Laden Sie das vollständige Paket herunter, um sie zu nutzen.",
  "settings.spawnConfirm": "Confirm before spawn", // Confirm before spawn
  "settings.spawnConfirmHint": "Gilt für Sitzungen, die ein Agent per vspawn ableitet, nicht für selbst geöffnete Tabs. Aktiviert lässt sich der Prompt vor dem Start prüfen und bearbeiten.", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "Vor PR-Erstellung bestätigen",
  "settings.prConfirmBeforeCreateHint": "Wenn aktiviert, öffnet die automatische PR-Erstellung vorab eine Vorschau mit von KI entworfenem Titel und Beschreibung. Deaktiviert wird der Pull oder Merge Request direkt erstellt.",
  "settings.usageAuto": "Usage auto-refresh", // Usage auto-refresh
  "settings.usageRefresh": "Usage refresh", // Usage refresh
  "settings.autoContinue": "Nach Zurücksetzung fortsetzen", // Continue after limit resets
  "settings.autoContinueHint": "Wenn ein 5-Stunden- oder Wochen-Nutzungslimit Claude oder Codex unterbricht, wird die Aufgabe nach der Zurücksetzung des Limits automatisch fortgesetzt.", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "Eingefügte Bilder automatisch bereinigen",
  "settings.cleanImagesHint":
    "In das Terminal eingefügte oder gezogene Bilder werden zunächst als temporäre Dateien gespeichert (der Pfad wird an den Agenten gesendet). Wenn aktiviert, werden die temporären Dateien dieser Sitzung beim Beenden gelöscht und Reste, die älter als 24 Std. sind, beim Start entfernt. Bilder in Dokumenten bleiben unberührt.",
  "settings.cleanImagesNow": "Jetzt bereinigen",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `${n} temporäre Bilder bereinigt (${size} freigegeben).`,
  "settings.cleanImagesEmpty": "Keine temporären Bilder zu bereinigen.",
  "settings.imagePasteMode": "Bild einfügen",
  "settings.imagePasteUpload": "Dateipfad einfügen",
  "settings.imagePasteAgent": "Nativ einfügen",
  "settings.imagePasteHint":
    "Wählen Sie, was beim Einfügen eines Bildes eingesetzt wird (nur lokaler Desktop). Dateipfad einfügen: Das Bild wird temporär gespeichert und der Pfad in Claude oder Codex eingesetzt. Nativ einfügen: Claude oder Codex liest die System-Zwischenablage und zeigt den eigenen Bildplatzhalter.",
  "settings.imagePasteRemoteHint":
    "In Remotesitzungen wird immer der Dateipfad eingefügt, damit der Agent das Bild auf seinem Rechner lesen kann. Natives Einfügen ist nur lokal verfügbar.",
  "spawn.title": "Untersitzung starten",
  "spawn.fromSession": "Anfordernde Sitzung",
  "spawn.promptLabel": "Aufgabenbeschreibung",
  "spawn.agentLabel": "Sitzungstyp",
  "spawn.worktreeLabel": "Separater Worktree",
  "spawn.modelLabel": "Modell",
  "spawn.effortLabel": "Denkaufwand",
  "spawn.modelDefault": "Agent-Standard",
  "spawn.modelLoading": "Modelle werden geladen…",
  "spawn.modelListUnavailable": "Keine Modellliste verfügbar. Sie können eine Kennung eingeben.",
  "spawn.launch": "Sitzung starten",
  "spawn.remaining": (n: number) => `${n} weitere Anfragen prüfen`,
  "spawn.notifyTitle": "Untersitzung wartet auf Bestätigung",
  "spawn.requestUnavailable": "Dieser Anfrage fehlt die Kennung. Stellen Sie die Verbindung erneut her, um die Anfrage wiederherzustellen, bevor Sie antworten.",
  "spawn.deliveryUncertain": "Die erste Aufgabe wurde möglicherweise bereits gesendet. Öffnen Sie die bestehende Sitzung und prüfen Sie den Stand, bevor Sie fortfahren. Die Aufgabe wird nicht automatisch erneut gesendet.",
  "spawn.confirmedChoices": "Dieser Start wurde bereits bestätigt. Beim erneuten Versuch werden dieselbe Sitzung und dieselben Starteinstellungen verwendet.",
  "orch.title": "Mehrere Sitzungen starten",
  "orch.notifyTitle": "Sitzungsstart wartet auf Bestätigung",
  "orch.coordinatorName": "Sitzungsstatus",
  "orch.sharedSettings": "Gemeinsame Einstellungen",
  "orch.agentLabel": "Agent",
  "orch.modelLabel": "Modell",
  "orch.effortLabel": "Denkaufwand",
  "orch.nameLabel": "Sitzungsname",
  "orch.promptLabel": "Aufgabenbeschreibung",
  "orch.worktreeLabel": "Git-Worktree",
  "orch.worktreeNone": "Aktuelles Verzeichnis",
  "orch.worktreeShared": "Gemeinsamer Worktree",
  "orch.worktreeEach": "Ein Worktree pro Sitzung",
  "orch.follow": "Gemeinsame Einstellungen verwenden",
  "orch.overridden": "Eigene Einstellungen",
  "orch.remove": "Aufgabe entfernen",
  "orch.launch": (n: number) => `${n} Sitzungen starten`,
  "orch.modelPlaceholder": "Agent-Standard",
  "orch.effortPlaceholder": "Agent-Standard",
  "launch.terminalHint": "Ein normales Terminal öffnet das Arbeitsverzeichnis. Die Aufgabenbeschreibung wird nicht automatisch ausgeführt.",
  "launch.optionsError": "Die Startoptionen konnten nicht geladen werden. Versuchen Sie es vor dem Start erneut.",
  "launch.singleIntro": "Prüfen Sie Aufgabe und Einstellungen, bevor Sie eine Untersitzung starten.",
  "launch.taskHint": "Diese Anweisungen werden als erste Nachricht an die Untersitzung gesendet.",
  "launch.runtime": "Ausführungseinstellungen",
  "launch.directory": "Arbeitsverzeichnis",
  "launch.directoryCurrentHint": "Die Sitzungen bearbeiten Dateien im ursprünglichen Verzeichnis.",
  "launch.directorySharedHint": "Alle Sitzungen nutzen dasselbe neue Verzeichnis und denselben Branch.",
  "launch.directoryEachHint": "Jede Sitzung erhält ein eigenes Verzeichnis und einen eigenen Branch.",
  "launch.worktreeHint": "Worktrees basieren auf dem aktuellen Commit, ohne uncommittete Änderungen. Schlägt die Erstellung fehl, wird das ursprüngliche Verzeichnis verwendet.",
  "launch.singleResult": "Die Untersitzung erscheint unter der übergeordneten Sitzung in der Seitenleiste.",
  "launch.startError": "Der Start ist fehlgeschlagen. Prüfen Sie die Einstellungen und versuchen Sie es erneut.",
  "launch.starting": "Wird gestartet…",
  "launch.batchIntro": "Prüfen Sie die gemeinsamen Einstellungen und wählen Sie dann die Aufgaben zum Bearbeiten aus.",
  "launch.sessionCount": (n: number) => `Sitzungen: ${n}`,
  "launch.batchName": "Name der Aufgabengruppe",
  "launch.sharedHint": "Gilt für Sitzungen ohne eigene Einstellungen.",
  "launch.tasks": "Aufgaben",
  "launch.incomplete": "Angaben fehlen",
  "launch.undoRemove": "Entfernen rückgängig machen",
  "launch.taskNumber": (n: number) => `Aufgabe ${n}`,
  "launch.taskSettings": "Einstellungen dieser Sitzung",
  "launch.taskAgent": "Agent dieser Sitzung",
  "launch.sharedDirectoryLocked": "Alle Sitzungen dieser Gruppe verwenden einen gemeinsamen Worktree.",
  "launch.resetSettings": "Gemeinsame Einstellungen wiederherstellen",
  "launch.monitorHint": "Ein Terminal namens „Sitzungsstatus“ zeigt, welche Sitzungen arbeiten oder auf Eingaben warten. Es zeigt keinen prozentualen Aufgabenfortschritt.",
  "launch.taskIncomplete": (n: number) => `Ergänzen Sie den Namen und die Beschreibung von Aufgabe ${n}.`,
  "launch.batchResult": "Jede Aufgabe startet in einer eigenen interaktiven Sitzung.",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "Änderungen anzeigen…",
  "changes.title": "Änderungen",
  "changes.loading": "Wird geladen…",
  "changes.loadingDiff": "Diff wird geladen…",
  "changes.noChanges": "Keine Änderungen",
  "changes.unchangedLines": "$ unveränderte Zeilen anzeigen",
  "changes.refresh": "Aktualisieren",
  "changes.openFile": "Datei öffnen",
  "changes.notRepo": "Kein Git-Repository",
  "changes.selectFile": "Datei zum Anzeigen auswählen",
  "changes.binary": "Binärdatei – Zeilen-Diff nicht verfügbar",
  "changes.commitTitle": (hash: string) => `Commit ${hash}`,

  "git.staged": "Bereitgestellt",
  "git.changes": "Änderungen",
  "git.untracked": "Nicht verfolgte Dateien",
  "git.committed": "Commit-Verlauf",
  "git.conflicts": "Konflikte",
  "git.conflictNotice": "Beheben Sie die Konflikte vor dem Commit.",
  "git.filterFiles": "Nach Dateiname oder Pfad filtern",
  "git.noMatchingFiles": "Keine passenden Dateien",
  "changes.compareAll": "HEAD → Arbeitsverzeichnis",
  "changes.compareStaged": "HEAD → Index",
  "changes.compareUnstaged": "Index → Arbeitsverzeichnis",
  "changes.compareCommit": "Vor dem Commit → Nach dem Commit",
  "changes.compareBranch": (base: string) => `Merge-Basis mit ${base} → HEAD`,
  "changes.ignoreWhitespace": "Leerraum ignorieren",
  "changes.collapseUnchanged": "Unveränderte Zeilen einklappen",
  "changes.tooLarge": "Diese Datei überschreitet die Vorschaugrenze von 2 MiB.",
  "changes.review.addLine": (range: string) => `${range} kommentieren`,
  "changes.review.addFile": "Kommentar hinzufügen",
  "changes.review.gutterHint": (line: number) => `Review-Kommentar in Zeile ${line} hinzufügen`,
  "changes.review.sideOriginal": "Original",
  "changes.review.sideModified": "Geändert",
  "changes.review.fieldLabel": "Review-Kommentar",
  "changes.review.placeholder": "Feedback für den Agenten eingeben (Enter zum Speichern, Umschalt+Enter für Zeilenumbruch)…",
  "changes.review.save": "Kommentar speichern",
  "changes.review.cancel": "Abbrechen",
  "changes.review.edit": "Bearbeiten",
  "changes.review.remove": "Entfernen",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "1 Review-Kommentar" : `${count} Review-Kommentare in ${files} Dateien`,
  "changes.review.showList": "Kommentarliste",
  "changes.review.hideList": "Liste ausblenden",
  "changes.review.clearAll": "Alle löschen",
  "changes.review.targetAgent": "Zielsitzung",
  "changes.review.sendTo": (agent: string) => `An ${agent} senden`,
  "changes.review.pasteTo": (agent: string) => `In ${agent} einfügen`,
  "changes.review.sending": "Wird gesendet…",
  "changes.review.copy": "Review kopieren",
  "changes.review.copied": "Kopiert",
  "changes.review.noAgent": "Öffnen oder starten Sie eine Agentensitzung in diesem Repository, um Kommentare direkt zu senden.",
  "changes.review.promptHeader": "Bitte bearbeiten Sie die folgenden Code-Review-Kommentare zu den aktuellen Änderungen:",
  "changes.review.promptComment": "Kommentar:",
  "git.fileStatus.modified": "Geändert",
  "git.fileStatus.added": "Hinzugefügt",
  "git.fileStatus.deleted": "Gelöscht",
  "git.fileStatus.renamed": "Umbenannt",
  "git.fileStatus.untracked": "Nicht versioniert",
  "git.fileStatus.conflicted": "Konflikt",
  "git.changedFiles": (n: number) => `Geänderte Dateien: ${n}`,
  "git.changedFilesOver": (n: number) => `Geänderte Dateien: mehr als ${n}`,
  "git.tooManyChanges": (n: number) => `Zu viele Änderungen für eine vollständige Liste. Angezeigt werden die ersten ${n}, ohne Zeilenzahlen.`,
  "git.ignoreSuggestion": (folder: string) => `Viele dieser Dateien liegen in ${folder}/.`,
  "git.addToGitignore": "Zu .gitignore hinzufügen",
  "git.stage": "Bereitstellen",
  "git.unstage": "Bereitstellung aufheben",
  "git.stageAll": "Alle bereitstellen",
  "git.unstageAll": "Alle zurücknehmen",
  "git.discard": "Verwerfen",
  "git.deleteFile": "Löschen",
  "git.viewAll": "Alle anzeigen",
  "git.detached": "(losgelöst)",
  "git.repository": "Repository",
  "git.commitPlaceholder": "Commit-Nachricht",
  "git.amend": "Letzten Commit ändern",
  "git.amendCommit": "Commit ändern",
  "git.commitCount": (n: number) =>
    n === 1 ? "1 Datei committen" : `${n} Dateien committen`,
  "git.commitNoFiles": "Keine Dateiänderungen in diesem Commit",
  "git.noCommits": "Noch keine Commits",
  "git.loadMore": "Mehr laden",
  "git.upstreamTitle": (u: string) => `Upstream-Branch: ${u}`,
  "git.fetch": "Abrufen",
  "git.pull": "Pull",
  "git.pullTitle": (u: string) => `Pull von ${u} (nur Fast-Forward)`,
  "git.pullRebase": "Pull (Rebase)",
  "git.pullMerge": "Pull (Merge)",
  "git.divergedHint": "Ihr Branch und sein Upstream-Branch haben beide neue Commits. Wählen Sie, wie sie zusammengeführt werden sollen:",
  "git.branchChanges": "Auf diesem Branch committet",
  "git.compareBase": "Verglichen mit",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `${ahead} Commits seit der Abzweigung von ${base}; ${base} hat ${behind} neue Commits`,
  "git.noBranchChanges": "Seit der Abzweigung von der Basis wurden keine Dateien geändert",
  "git.pr.open": "Pull-Request erstellen",
  "git.pr.opening": "Wird erstellt…",
  "git.pr.formTitle": "Gitea-Pull-Request erstellen",
  "git.pr.formDescription": (branch: string, base: string) => `Pusht ${branch} nach origin und erstellt einen Pull-Request nach ${base}.`,
  "git.pr.titleField": "Titel",
  "git.pr.bodyField": "Beschreibung",
  "git.pr.noToken": "Fügen Sie in den Einstellungen ein Gitea-Token hinzu, um hier Pull-Requests zu erstellen.",
  "git.pr.unreachable": "Der Gitea-Server ist derzeit nicht erreichbar.",
  "git.pr.opened": "Pull-Request erstellt",
  "git.pr.openMr": "Merge-Request erstellen",
  "git.pr.openedMr": "Merge-Request erstellt",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "GitLab-Merge-Request erstellen"
      : provider === "github"
        ? "GitHub-Pull-Request erstellen"
        : "Gitea-Pull-Request erstellen",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `Pusht ${branch} nach origin und erstellt einen Merge-Request nach ${base}.`,
  "git.pr.draftField": "Als Entwurf erstellen",
  "git.pr.noGhCli": "Installieren Sie GitHub CLI (gh), um hier Pull-Requests zu erstellen.",
  "git.pr.noGhAuth": "Führen Sie im Terminal gh auth login aus, um GitHub zu verbinden.",
  "git.pr.noGlabCli": "Installieren Sie GitLab CLI (glab), um hier Merge-Requests zu erstellen.",
  "git.pr.noGlabAuth": "Führen Sie im Terminal glab auth login aus, um GitLab zu verbinden.",
  "git.pr.state.open": "Offen",
  "git.pr.state.draft": "Entwurf",
  "git.pr.state.merged": "Gemergt",
  "git.pr.state.closed": "Geschlossen",
  "git.pr.checks.passing": "Checks erfolgreich",
  "git.pr.checks.failing": "Checks fehlgeschlagen",
  "git.pr.checks.pending": "Checks laufen",
  "git.pr.refreshStatus": "Status aktualisieren",
  "git.pr.cleanupWorktree": "Worktree aufräumen…",
  "git.pr.cleanupTitle": "Gemergten Worktree aufräumen",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `Branch ${branch} wurde gemergt. Worktree ${path} entfernen?`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `Lokalen Branch ${branch} löschen`,
  "git.pr.cleanupArchiveSession": "Diese Sitzung archivieren",
  "git.pr.cleanupArchiveHint": "Deaktivieren, um die Sitzung im Hauptverzeichnis des Repositorys weiterzuführen.",
  "git.pr.cleanupForce": "Nicht committete Änderungen zwangsweise verwerfen",
  "git.pr.cleanupSubmit": "Aufräumen",
  "git.pr.cleanupSubmitting": "Wird aufgeräumt…",
  "git.pr.baseField": "Ziel-Branch",
  "git.pr.generateAi": "Mit KI entwerfen",
  "git.pr.generating": "Wird erstellt…",
  "git.pr.autoCreate": "PR erstellen",
  "git.pr.autoCreateMr": "MR erstellen",
  "git.pr.autoCreateTitle": "Änderungen stagen, committen, pushen, per KI entwerfen und vor dem Erstellen des Pull Requests prüfen",
  "git.pr.autoCreateMrTitle": "Änderungen stagen, committen, pushen, per KI entwerfen und vor dem Erstellen des Merge Requests prüfen",
  "git.pr.autoCreateDirectTitle": "Änderungen stagen, committen, pushen, per KI entwerfen und den Pull Request direkt erstellen",
  "git.pr.autoCreateDirectMrTitle": "Änderungen stagen, committen, pushen, per KI entwerfen und den Merge Request direkt erstellen",
  "git.pr.step.pull": "Branch wird aktualisiert…",
  "git.pr.step.stage": "Änderungen werden vorgemerkt…",
  "git.pr.step.commitMessage": "Commit-Nachricht wird entworfen…",
  "git.pr.step.commit": "Änderungen werden committet…",
  "git.pr.step.push": "Branch wird gepusht…",
  "git.pr.step.draftPr": "PR-Details werden entworfen…",
  "git.pr.step.creating": "Pull Request wird erstellt…",
  "git.pr.autoBranchChanged": "Der aktive Branch hat sich während der Vorbereitung geändert. Bitte erneut versuchen.",
  "git.pr.autoOperationInProgress": "Schließen Sie den laufenden Git-Vorgang ab oder brechen Sie ihn ab, bevor Sie einen PR erstellen.",
  "git.pr.autoConflicts": "Lösen Sie zuerst alle Merge-Konflikte, bevor Sie einen PR erstellen.",
  "git.pr.autoDiverged": "Dieser Branch weicht vom Upstream ab. Bitte erst pullen oder rebasen, bevor Sie einen PR erstellen.",
  "git.pr.autoEmptyCommitMessage": "Es konnte keine Commit-Nachricht erstellt werden. Bitte manuell eingeben und erneut versuchen.",
  "git.pr.autoNoCommits": "Auf diesem Branch gibt es keine neuen Commits gegenüber dem Ziel-Branch.",
  "git.push": "Push",
  "git.pushTitle": (u: string) => `Push nach ${u}`,
  "git.publish": "Branch veröffentlichen",
  "git.publishTitle": "Diesen Branch auf das Remote pushen und verfolgen",
  "git.forcePush": "Force-Push…",
  "git.forcePushAction": "Force-Push",
  "git.forcePushConfirm": (u: string) => `${u} durch Ihren lokalen Branch ersetzen? Der Force-Push bricht ab, wenn das Remote Commits enthält, die hier noch nicht abgerufen wurden.`,
  "git.moreActions": "Weitere Git-Aktionen",
  "git.running.fetch": "Wird abgerufen…",
  "git.running.pull": "Pull läuft…",
  "git.running.push": "Push läuft…",
  "git.running.publish": "Wird veröffentlicht…",
  "git.operation.merge": "Merge läuft",
  "git.operation.rebase": "Rebase läuft",
  "git.operation.cherry-pick": "Cherry-Pick läuft",
  "git.operation.revert": "Revert läuft",
  "git.operationHint": (n: number) => n === 1 ? "Beheben Sie den Konflikt in der Datei, stellen Sie sie bereit und fahren Sie dann fort." : `Beheben Sie die Konflikte in ${n} Dateien, stellen Sie sie bereit und fahren Sie dann fort.`,
  "git.operationReady": "Alle Konflikte sind behoben. Fahren Sie fort, um abzuschließen, oder brechen Sie den Vorgang ab, um ihn rückgängig zu machen.",
  "git.continue": "Fortfahren",
  "git.abort": "Vorgang abbrechen",
  "git.abortConfirm": "Vorgang abbrechen und zum Zustand vor seinem Beginn zurückkehren? Bisher gelöste Konflikte gehen verloren.",
  "git.amendTarget": (hash: string, subject: string) => `Ändert ${hash}: ${subject}`,
  "git.amendUnavailable": "Es gibt noch keinen Commit, der geändert werden kann",
  "git.conflictKind.both-modified": "Beidseitig geändert",
  "git.conflictKind.both-added": "Beidseitig hinzugefügt",
  "git.conflictKind.both-deleted": "Beidseitig gelöscht",
  "git.conflictKind.added-by-us": "Von uns hinzugefügt",
  "git.conflictKind.added-by-them": "Von der Gegenseite hinzugefügt",
  "git.conflictKind.deleted-by-us": "Von uns gelöscht",
  "git.conflictKind.deleted-by-them": "Von der Gegenseite gelöscht",
  "git.markResolved": "Als gelöst markieren",
  "git.openChanges": "Änderungen öffnen",
  "git.discardAll": "Alle Änderungen verwerfen",
  "git.deleteAll": "Alle nicht verfolgten Dateien löschen",
  "git.discardConfirm": (n: number) => n === 1 ? "Die Änderungen in 1 Datei verwerfen? Dies kann nicht rückgängig gemacht werden." : `Die Änderungen in ${n} Dateien verwerfen? Dies kann nicht rückgängig gemacht werden.`,
  "git.deleteConfirm": (n: number) => n === 1 ? "1 nicht verfolgte Datei löschen? Dies kann nicht rückgängig gemacht werden." : `${n} nicht verfolgte Dateien löschen? Dies kann nicht rückgängig gemacht werden.`,
  "git.selectedCount": (n: number) => `${n} ausgewählt`,
  "git.clearSelection": "Auswahl aufheben",
  "git.viewAsTree": "Als Baum anzeigen",
  "git.viewAsList": "Als Liste anzeigen",
  "git.copyCommitHash": "Commit-Hash kopieren",
  "git.copyCommitMessage": "Commit-Nachricht kopieren",
  "git.ask.resolve": (agent: string) => `${agent} um Lösung bitten`,
  "git.ask.resolvePrompt": (files: string) => `Löse die Git-Konflikte in diesen Dateien so, dass die Absicht beider Seiten erhalten bleibt, und stelle jede gelöste Datei mit git add bereit. Erstelle keinen Commit und setze den Merge, Rebase oder Cherry-Pick weder fort noch brich ihn ab; ich prüfe das Ergebnis und schließe den Vorgang selbst ab.\n\n${files}`,
  "git.ask.fix": (agent: string) => `${agent} um Behebung bitten`,
  "git.ask.fixPrompt": (error: string) => `Ein Git-Befehl aus dem Git-Bereich ist mit diesem Fehler fehlgeschlagen:\n\n${error}\n\nFinde die Ursache und behebe sie, sofern das gefahrlos möglich ist. Frag mich, bevor du einen Force-Push ausführst, den Verlauf umschreibst oder Änderungen verwirfst.`,
  "git.ask.commit": (agent: string) => `${agent} bitten, die Nachricht zu schreiben und die bereitgestellten Änderungen zu committen`,
  "git.ask.commitPrompt": "Prüfe die bereitgestellten Änderungen (git diff --cached) und committe sie mit einer klaren, knappen Commit-Nachricht, die den Konventionen dieses Repositorys folgt. Committe nur, was bereitgestellt ist; stelle keine Dateien bereit, nimm keine aus der Bereitstellung heraus und bearbeite keine.",
  "git.ask.explain": (agent: string) => `${agent} um Erklärung bitten`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `Erkläre anhand von git show ${hash}, was Commit ${hash} („${subject}“) ändert und warum. Ändere nichts.`,
  "git.ask.session.resolve": "Konflikte lösen",
  "git.ask.session.fix": "Git-Fehler beheben",
  "git.ask.session.commit": "Änderungen committen",
  "git.ask.session.explain": (hash: string) => `Commit ${hash} erklären`,
  "tree.merge": "Zusammenführen…",
  "tree.copyWorktreePath": "Worktree-Pfad kopieren",
  "tree.openWorktreeDir": "Worktree-Ordner öffnen",
  "tree.deleteWorktreeMenu": "Worktree löschen…",
  "tree.deleteWorktreeTitle": "Delete worktree", // TODO translate
  "tree.deleteWorktreeBody":
    "Choose a worktree to remove. This deletes its working directory from disk.", // TODO translate
  "tree.deleteWorktreePlaceholder": "Select a worktree…", // TODO translate
  "tree.deleteWorktreeForce": "Force delete (discard uncommitted changes)", // TODO translate
  "tree.convertToNormalSession": "Convert to normal session", // TODO translate
  "tree.moveGroupToWorktree": "Zu Worktree verschieben…",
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
  "settings.renderer": "Terminal-Renderer", // Terminal renderer
  "settings.redrawOnReveal": "Beim Tabwechsel neu zeichnen", // Redraw on tab switch
  "settings.catAdvanced": "Erweitert", // Advanced
  "settings.outputScheduler": "Vordergrund-Ausgabe priorisieren", // Foreground-priority output
  "settings.inputLatencyLog": "Eingabeverzögerung protokollieren", // Input latency log
  "settings.inputLatencyThreshold": "Schwellenwert", // Logging threshold
  "settings.inputLatencyLogHint":
    "Standardmäßig aus. Wenn aktiviert, werden Tastenanschläge in der Gesprächsansicht, deren Text später als der Schwellenwert erscheint, im Diagnoseprotokoll erfasst. Gespeichert werden nur Zeitwerte, nie der eingegebene Text.", // Input latency log hint
  "settings.recordSessions": "Sitzungsprotokolle aufzeichnen", // Record session logs
  "settings.recordSessionsHint":
    "Standardmäßig aus. Wenn aktiviert, wird die Terminalausgabe in einer Protokolldatei für Archiv-Wiedergabe und Suche gespeichert. Einfache Terminalsitzungen werden nie aufgezeichnet; Agent-Sitzungen lesen stattdessen ihr eigenes Transkript.", // Record session logs hint
  "settings.fonts": "Schriftarten",
  "settings.uiFontSize": "Schriftgröße der Oberfläche",
  "settings.termFont": "Schriftart des Terminals",
  "settings.termFontSize": "Schriftgröße des Terminals",
  "settings.termLineHeight": "Zeilenhöhe im Terminal",
  "settings.optionKeyHint": "Claude Code nennt den Modus +Esc „Option as Meta“. Mit einer auf Normal eingestellten Optionstaste kannst du Sonderzeichen eingeben.",
  "settings.leftOptionKey": "Linke Optionstaste",
  "settings.rightOptionKey": "Rechte Optionstaste",
  "settings.optionKeyNormal": "Normal",
  "settings.chatTypography": "Unterhaltungsansicht",
  "settings.chatTypographyHint": "Diese Einstellungen sind unabhängig vom Terminal und werden sofort wirksam. Standardmäßig verwendet Text die Schriftart der Oberfläche und Code deren Festbreitenschrift.",
  "settings.chatFont": "Schriftart der Unterhaltung",
  "settings.chatFontSize": "Schriftgröße der Unterhaltung",
  "settings.chatLineHeight": "Zeilenhöhe der Unterhaltung",
  "settings.chatCodeFont": "Code-Schriftart der Unterhaltung",
  "settings.chatLetterSpacing": "Zeichenabstand der Unterhaltung",
  "settings.uiTypography": "Schriftarten der Oberfläche",
  "settings.uiTypographyHint": "Gilt für Menüs, Listen, Dialoge und Dokumente. Die Festbreitenschrift wird für Code, Pfade und Vergleiche verwendet; das Terminal hat eigene Schrifteinstellungen.",
  "settings.uiFont": "Schriftart der Oberfläche",
  "settings.uiMonoFont": "Festbreitenschrift",
  "settings.fontPreview": "Vorschau",
  "settings.fontPreviewText": "Victor jagt zwölf Boxkämpfer quer über den großen Sylter Deich. 0123456789",
  "settings.fontPreviewChat": "Ich habe die Einstellungsseite aktualisiert. Jede Schrifteinstellung wird sofort wirksam, und Sie können die Standardwerte jederzeit wiederherstellen.",
  "settings.fontResetGroup": "Standardschriften wiederherstellen",
  "settings.collapseAgentSteps": "Agentenschritte standardmäßig einklappen",
  "settings.chatImages": "Bilder",
  "settings.chatImageMaxMb": "Maximale Bildgröße",
  "settings.chatImageMaxMbHint": "Bilder mit mehr als 1568 Pixeln Kantenlänge oder über diesem Limit werden vor dem Senden automatisch verkleinert und komprimiert. Nur Bilder, die nicht dekodiert werden können oder das Limit weiterhin überschreiten, werden übersprungen.",
  "settings.chatImageSizeMb": (mb: number) => `${mb} MB`,
  "settings.composerChips": "Symbolleiste im Eingabebereich",
  "settings.composerChipsHint": "Aktivierte Elemente erscheinen in dieser Reihenfolge neben der Nachricht. Ist eine Funktion vorübergehend nicht verfügbar (der Agent läuft nicht, es gibt keine Hintergrundaufgaben oder die Anmeldung steht noch aus), bleibt ihr Element sichtbar, aber leer oder deaktiviert. Funktionen, die der aktuelle Agent nicht unterstützt, werden ausgelassen. Elemente, für die der Platz nicht reicht, erscheinen im Menü „Mehr“. Hier ausgeschaltete Elemente werden nirgends angezeigt, bis Sie sie wieder einschalten.",
  "settings.composerChipUp": (chip: string) => `${chip} nach oben verschieben`,
  "settings.composerChipDown": (chip: string) => `${chip} nach unten verschieben`,
  "settings.composerChip.model": "Modell",
  "settings.composerChip.effort": "Denkaufwand",
  "settings.composerChip.collaboration": "Zusammenarbeitsmodus",
  "settings.composerChip.permission": "Berechtigungsmodus",
  "settings.composerChip.fastMode": "Schnellmodus",
  "settings.composerChip.serviceTier": "Geschwindigkeit",
  "settings.composerChip.personality": "Tonfall",
  "settings.composerChip.mcp": "MCP-Server",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "Hintergrundaufgaben",
  "settings.composerChip.account": "Konto",
  "settings.composerChip.codexCredits": "Codex-Reset-Guthaben",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Markdown-Editor (Desktop)",
  "settings.fontDefault": "Standard",
  "settings.fontDefaultWithName": (name: string) => `${name} (Standard)`,
  "settings.fontSearch": "Schriftarten suchen…",
  "settings.fontUseCustom": (query: string) => `${query} verwenden`,
  "settings.fontListUnavailable": "Die Liste der Systemschriftarten ist nicht verfügbar. Sie können einen Schriftnamen manuell eingeben.",
  "settings.fontUnconfirmed": "Die Verfügbarkeit dieser Schriftart konnte nicht bestätigt werden.",
  "settings.fontAuto": "Auto",
  "settings.fontAutoWithValue": (value: string) => `${value} (Auto)`,
  "settings.fontSmaller": "Kleiner",
  "settings.fontLarger": "Größer",
  "settings.fontReset": "Zurücksetzen",
  "settings.sound": "Benachrichtigungston", // Notification sound
  "settings.language": "Sprache", // Language
  "settings.serverRegion": "Server", // Server
  "settings.serverRegionGlobal": "International", // International
  "settings.serverRegionChina": "Festlandchina", // Mainland China
  "settings.serverRegionHint":
    "Wird für Kontoanmeldung, Remote-Freigabe, Updatesuche, Downloads und Website-Links verwendet. Mit „Festlandchina“ nutzt VelaTerm velaterm.cn, das innerhalb Chinas schneller erreichbar ist und dasselbe Konto sowie dieselben Versionen bereitstellt.",
  "settings.networkProxy": "HTTP/HTTPS-Proxy",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890 (leer für Systemstandard)",
  "settings.networkNoProxy": "Proxy umgehen für",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "Gilt für ausgehende Anfragen von VelaTerm (Updates, Agenten-Downloads, Modellkatalog und Übersetzung). Leer lassen, um Umgebungsvariablen oder den Systemproxy zu verwenden. Lokale Loopback-Verbindungen umgehen den Proxy immer.",
  "settings.networkProxyInvalid": "Geben Sie eine gültige http://- oder https://-Proxy-URL ein oder lassen Sie das Feld leer.",
  "settings.networkProxySaved": "Proxy-Einstellungen gespeichert.",
  "settings.langAuto": "Auto (System)", // Auto (system)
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
  "settings.catShortcuts": "Tastenkürzel", // Shortcuts
  "settings.scOpenProject": "Projekt öffnen", // Open project
  "settings.scNewTab": "Neues Terminal", // New terminal
  "settings.scNewBrowserTab": "Neuer Browser-Tab", // New browser tab
  "settings.scNewAgentSession": "Neue Agentensitzung",
  "settings.scClosePane": "Bereich / Tab schließen", // Close pane / tab
  "settings.scSplitRight": "Rechts teilen", // Split right
  "settings.scSplitDown": "Unten teilen", // Split down
  "settings.scSearch": "Im Terminal suchen", // Find in terminal
  "settings.scGlobalSearch": "Alle Sitzungen durchsuchen", // Search all sessions
  "settings.scCopyTerminal": "Terminal-Auswahl kopieren", // Copy terminal selection
  "settings.scSelectAllTerminal": "Im Terminal alles auswählen", // Select all in terminal
  "settings.scSaveDoc": "Dokument speichern", // Save document
  "settings.scFocusSidebar": "Seitenleiste fokussieren", // Focus sidebar
  "settings.scRecording": "Tasten drücken…", // Press keys…
  "settings.scHint":
    "Klicke ein Kürzel an und drücke eine neue Kombination (Cmd/Strg erforderlich).", // hint
  "settings.scScreenshotSection": "Bildschirmfoto",
  "settings.scScreenshot": "Bildschirmfoto aufnehmen",
  "settings.scOff": "Aus",
  "settings.scScreenshotHint":
    "Funktioniert in jeder App, auch wenn VelaTerm im Hintergrund läuft. Zum Ausschalten klicke das Kürzel an und drücke Entf.",
  "settings.scConflictTabs": "Bereits für den Tab-Wechsel belegt",
  "settings.scInUse": "Dieses Kürzel wird bereits von einer anderen App verwendet",
  "settings.scReset": "Standard wiederherstellen", // Restore defaults
  "settings.scConflict": (label: string) => `Bereits belegt von „${label}“`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "Ziehe, um einen Bereich auszuwählen, oder klicke, um den ganzen Bildschirm aufzunehmen",
  "screenshot.rect": "Rechteck",
  "screenshot.ellipse": "Ellipse",
  "screenshot.arrow": "Pfeil",
  "screenshot.pen": "Stift",
  "screenshot.mosaic": "Mosaik",
  "screenshot.text": "Text",
  "screenshot.undo": "Rückgängig",
  "screenshot.save": "Speichern",
  "screenshot.cancel": "Abbrechen",
  "screenshot.done": "Fertig",
  "screenshot.doneTip": "In die Zwischenablage kopieren (Eingabe)",
  "screenshot.small": "Klein",
  "screenshot.medium": "Mittel",
  "screenshot.large": "Groß",
  "screenshot.failed": (detail: string) => `Das Bildschirmfoto konnte nicht exportiert werden: ${detail}`,

  // ── Remote access panel ──
  "remote.title": "Fernzugriff (Browser)", // Remote Access (Browser)
  "remote.desc":
    "Nach dem Aktivieren können Geräte im selben LAN die folgende Adresse im Browser öffnen, das Passwort eingeben und erhalten dieselbe Oberfläche wie der Desktop.", // Once enabled, devices on the same LAN…
  "remote.needPassword": "Bitte zuerst ein Zugangspasswort festlegen", // Please set an access password first
  "remote.running": (port) => `Läuft · Port ${port}`, // Running · port {port}
  "remote.urlsHint":
    "Öffnen Sie die Adresse im selben WLAN / Subnetz wie Ihr Gerät (bei mehreren Netzwerkschnittstellen die passende wählen; VPN-/Tunnel-Adressen stehen am Ende und sind von anderen Geräten meist nicht erreichbar):", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "Klicken zum Kopieren der Adresse", // Click to copy address
  "remote.moreUrls": (n: number) => `${n} weitere Link${n > 1 ? "s" : ""}`, // N more urls
  "remote.lessUrls": "Einklappen", // Show less
  "remote.stop": "Server stoppen", // Stop Server
  "remote.passwordPlaceholder": "Zugangspasswort festlegen", // Set access password
  "remote.starting": "Startet…", // Starting…
  "remote.start": "Server starten", // Start Server
  "remote.portLabel": "Port", // Port
  "remote.portInvalid": "Port muss zwischen 1 und 65535 liegen", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "Automatisch (erste LAN-Adresse)", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint":
    "Mit dem Handy scannen, um den Pairing-Link auf der gewählten Adresse zu öffnen.", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "Zertifikat-Fingerabdruck (SHA-256)", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "Beim ersten Verbinden warnen Browser, dass das Zertifikat nicht vertrauenswürdig ist – bei einem selbstsignierten Zertifikat normal. Vergleichen Sie diesen Fingerabdruck, um sicherzugehen, dass es dieser Rechner ist.", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "Kopplungslink erstellen", // Create pairing link
  "remote.pairingRegenerate": "Link neu erzeugen (trennt alle)", // Regenerate link (disconnects all)
  "remote.pairingCreating": "Wird erstellt…", // Generating…
  "remote.pairingHint":
    "Im Browser öffnen und das Passwort eingeben. Dieser Link enthält Zugangsdaten – nur mit eigenen Geräten teilen.", // Open in a browser, then enter the password…

  "remote.devicesLabel": "Gekoppelte Geräte", // Paired devices
  "remote.lastSeen": "Zuletzt verbunden", // Last seen
  "remote.revoke": "Widerrufen", // Revoke
  "remote.deviceBlock": "Sperren", // Block
  "remote.deviceBlockConfirm": "Sperren bestätigen", // Confirm block
  "remote.deviceBlockHint":
    "Gesperrte Geräte werden getrennt und können sich nicht erneut verbinden (ein neuer Kopplungslink ist nötig). Andere Geräte sind nicht betroffen.", // Block hint
  "remote.devicesEmpty": "Keine gekoppelten Geräte", // No paired devices yet
  "remote.autoRestartHint":
    "Der Fernzugriff startet beim erneuten Öffnen der App automatisch. „Server stoppen“ schaltet das ab.", // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "Automatischer Start fehlgeschlagen:", // Automatic start failed:
  "remote.mirror": "Layout auf allen Geräten spiegeln", // Mirror layout across devices
  "remote.mirrorHint":
    "Tabs, Splits und die aktive Sitzung bleiben auf allen verbundenen Geräten gleich. Der Tastaturfokus bleibt auf jedem Gerät, wo er ist.", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "Lauscht auf", // Listen on
  "remote.listenAll": "Alle Netzwerke", // All networks
  "remote.listenLoopback": "Nur dieser Computer (Tunnel)", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip} (nicht verfügbar)`, // ${ip} (not available)
  "remote.reachAll": "Aus jedem Netzwerk erreichbar, mit dem dieser Computer verbunden ist.", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `Nur unter ${addr} erreichbar.`, // Reachable only at ${addr}.
  "remote.reachTunnel": "Nur über einen Tunnel oder Proxy auf diesem Computer erreichbar, zum Beispiel tailscale serve oder ssh -L.", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "Adresse für Kopplungslinks", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "Clients erreichen diesen Computer über einen Tunnel. Geben Sie den Hostnamen oder die IP ein, die sie verwenden. Ohne Angabe zeigen Kopplungslinks auf 127.0.0.1, was nur mit ssh -L funktioniert.", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `„${value}“ ist keine gültige Lauschadresse. Wählen Sie alle Netzwerke, nur diesen Computer oder eine IPv4-Adresse dieses Computers.`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `Die Adresse ${ip} ist auf diesem Computer nicht verfügbar. Verbinden Sie das Netzwerk oder VPN, oder wählen Sie eine andere Adresse. Der Fernzugriff weicht nie auf alle Netzwerke aus.`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `„${value}“ ist keine gültige Adresse für Kopplungslinks. Geben Sie einen Hostnamen oder eine IPv4-Adresse ein, ohne Schema, Port oder Pfad.`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "In diesem Arbeitsbereich läuft eine andere Serverversion. Ein Neustart des Servers beendet alle aktiven Sitzungen in diesem WSL-Arbeitsbereich.",
  "connect.wslRestart": "Server neu starten und verbinden",
  "connect.wsl": "WSL",
  "connect.wslTitle": "Mit WSL verbinden",
  "connect.wslHint": "Öffnet einen separaten Linux-Arbeitsbereich mit dem Standardbenutzer dieser Distribution. Agenten, Dateien und Verlauf bleiben in WSL.",
  "connect.wslUnsupported": "WSL-Verbindungen sind in der Windows-Desktop-App verfügbar.",
  "connect.wslEmpty": "Keine WSL-Distributionen gefunden. Installieren und initialisieren Sie eine Distribution und aktualisieren Sie anschließend die Liste.",
  "connect.wslDistribution": "Linux-Distribution",
  "connect.wslSelect": "Distribution auswählen",
  "connect.wslMissing": "Diese Distribution ist nicht mehr verfügbar. Wählen Sie eine andere aus.",
  "connect.wslSetup": "Bei Bedarf wird beim Verbinden die passende Version des VelaTerm-Servers in WSL heruntergeladen und gestartet. Eine SSH-Konfiguration ist nicht erforderlich.",
  "conn.wslReconnecting": "Verbindung zum WSL-Arbeitsbereich wird wiederhergestellt…",
  "conn.wslDown": "Der WSL-Arbeitsbereich ist nicht verfügbar. Klicken Sie auf „Jetzt neu verbinden“, um es erneut zu versuchen.",
  "connect.title": "Mit Remote-Server verbinden", // Connect to Remote Server
  "connect.pairingPlaceholder": "Kopplungslink einfügen", // Paste pairing link
  "connect.confirmConnect": "Fingerabdruck korrekt, verbinden", // Fingerprint matches, connect
  "connect.desc":
    "Adresse und Passwort eines entfernten VelaTerm eingeben, um es in einem neuen Fenster zu verbinden und zu steuern.", // Enter the address and password…
  "connect.addressPlaceholder": "IP-Adresse, z. B. 192.168.1.100", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "Port", // Port
  "connect.connecting": "Verbinde…", // Connecting…
  "connect.connect": "Verbinden", // Connect
  "connect.stop": "Abbrechen",
  "connect.stagePreparing": "Server wird vorbereitet…",
  "connect.stageTransferring": "Server wird übertragen…",
  "connect.stageStarting": "Server wird gestartet…",
  "connect.sshFingerprintLabel": (kt: string) =>
    `SSH-Hostschlüssel-Fingerabdruck (${kt})`,
  "connect.sshHostNew":
    "Erste Verbindung zu diesem Host — überprüfen Sie den Fingerabdruck, bevor Sie fortfahren.",
  "connect.sshHostChanged":
    "⚠ Der Schlüssel dieses Hosts hat sich geändert — möglicherweise eine Neuinstallation des Servers oder ein Man-in-the-Middle-Angriff. Fahren Sie nur fort, wenn Sie sicher sind.",
  "connect.urlCertChanged":
    "⚠ Der Zertifikat-Fingerabdruck dieses Servers hat sich seit Ihrer letzten Bestätigung geändert — möglicherweise eine Neuinstallation des Servers oder ein Man-in-the-Middle-Angriff. Fahren Sie nur fort, wenn Sie sicher sind.",
  "connect.sshPasswordLabel": "SSH-Passwort",
  "connect.sshPasswordPlaceholder": "Kontopasswort",
  "connect.savedHosts": "Letzte Hosts",
  "connect.savedHostsAll": "Alle letzten Hosts",
  "connect.showAllHosts": (n: number) => `Alle anzeigen (${n})`,
  "connect.forgetHost": "Host entfernen",
  "connect.savedHasPassword": "Passwort gespeichert",
  "connect.rememberPassword": "Passwort merken",
  "connect.showPassword": "Passwort anzeigen",
  "connect.hidePassword": "Passwort verbergen",
  "connect.urlPasswordPlaceholder": "Anmeldepasswort",
  "connect.mirror": "Remote-Desktop-App spiegeln", // Mirror the remote desktop app
  "connect.mirrorHint":
    "Tabs, Splits und die aktive Sitzung entsprechen der Desktop-App auf dem Remote-Rechner; Änderungen auf einer Seite erscheinen auf beiden. Läuft die Desktop-App nicht, öffnet diese Verbindung direkt deren Datenbank oder, wenn keine vorhanden ist, eine eigene Datenbank.", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb": "Datenbank der Remote-Desktop-App mitnutzen",
  "connect.shareDesktopDbHint":
    "Teilt sich eine Datenbank mit der Desktop-App des Remote-Rechners (am besten bei gleicher Version). Aus = eigene Datenbank.",

  // ── Sidebar ──
  "tree.newSession": "Neue Sitzung", // New Session
  "tree.newTerminalSession": "Neues Terminal", // New Terminal
  "tree.newBrowserPage": "Neue Browser-Seite", // New Browser Page
  "tree.newAgentSession": (agent) => `Neue ${agent}-Sitzung`, // New {agent} Session
  "tree.newAgentSessionGroup": "Weitere Agent-Sitzung", // More Agent Session
  "tree.newAgentSessionCustom": "Neu mit Startargumenten…", // New with launch args…
  "tree.resumeSession": "Sitzung fortsetzen…", // Resume Session…
  "tree.newGroup": "Neue Gruppe", // New Group
  "tree.newSubgroup": "Neue Untergruppe", // New Subgroup
  "tree.newChildSession": "Neue Untersitzung", // New Child Session
  "tree.openSelected": "Ausgewählte Sitzungen öffnen", // Open Selected Sessions
  "tree.archiveSelected": "Ausgewählte Sitzungen archivieren", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) => `${n} ausgewählte Einträge archivieren`, // Archive {n} Selected Items
  "tree.moveSelected": "Auswahl verschieben…", // Move Selected to…
  "tree.deleteSelected": (n) => `${n} ausgewählte Einträge löschen`, // Delete {n} Selected Items
  "tree.removeProject": "Projekt entfernen", // Remove Project
  "tree.deleteGroup": "Gruppe löschen", // Delete Group
  "tree.deleteSession": "Sitzung löschen", // Delete Session
  "tree.projectRoot": "Projektwurzel (ohne Gruppe)", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name} (ohne Gruppe)`,
  "tree.moveToSession": "Unter eine Sitzung verschieben (als Kind)", // Move under a session (as child)
  "tree.moveTo": "Verschieben nach…", // Move to…
  "tree.openNewTab": "In neuem Tab öffnen", // Open in New Tab
  "tree.openInSplit": "Im geteilten Bereich öffnen", // Open in Split
  "tree.openSplitRight": "In rechter Teilung öffnen", // Open in Split Right
  "tree.openSplitDown": "In unterer Teilung öffnen", // Open in Split Down
  "tree.openInFocusedPane": "Im aktiven Bereich öffnen", // Open in Focused Pane
  "tree.tileSelected": "Ausgewählte Sitzungen nebeneinander anordnen", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "Nebeneinander anordnen (bis zu 4 Sitzungen)", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "Sitzung forken", // Fork Session
  "tree.exportSession": "Sitzung exportieren…", // Export Session…
  "sessionTitle.menu": "Mit KI umbenennen…",
  "sessionTitle.rename": "Mit KI umbenennen",
  "sessionTitle.confirmHint": "Der ausgewählte Agent liest die gesamte Unterhaltung und ersetzt den aktuellen Sitzungsnamen durch einen neuen Titel. Prüfen Sie Agent, Modell und Denkaufwand und bestätigen Sie anschließend den Vorgang.",
  "sessionTitle.invalidSelection": "Das Modell oder der Denkaufwand ist ungültig. Prüfen Sie Ihre Auswahl und versuchen Sie es erneut.",
  "sessionTitle.agentUnavailable": "Der ausgewählte Agent ist nicht verfügbar. Wählen Sie einen anderen Agenten oder prüfen Sie dessen Konfiguration.",
  "sessionTitle.generating": "Titel wird erstellt…",
  "sessionTitle.unavailable": "Für diese Sitzung ist kein lesbarer Gesprächsverlauf verfügbar.",
  "sessionTitle.noAgent": "Es ist kein unterstützter Agent installiert. Installieren Sie Claude, Codex, OpenCode, Pi, OMP oder Grok, um Titel zu erstellen.",
  "sessionTitle.busy": "Für diese Sitzung wird bereits ein Titel erstellt.",
  "sessionTitle.tooLarge": "Der Gesprächsverlauf ist zu lang, um einen Titel zu erstellen. Der aktuelle Titel wurde beibehalten.",
  "sessionTitle.timeout": "Die Titelerstellung hat das Zeitlimit überschritten. Versuchen Sie es erneut.",
  "sessionTitle.invalid": "Der Agent hat einen ungültigen Titel zurückgegeben. Versuchen Sie es erneut.",
  "sessionTitle.changed": "Die Sitzung wurde während der Titelerstellung geändert. Der Titel wurde daher nicht aktualisiert.",
  "sessionTitle.failed": "Der Agent konnte keinen Titel erstellen. Versuchen Sie es erneut.",
  "sessionTitle.menuSelected": (n) => `${n} ausgewählte Sitzungen mit KI umbenennen…`,
  "sessionTitle.menuGroup": (n) => `${n} Sitzungen der Gruppe mit KI umbenennen…`,
  "sessionTitle.batchRename": "Mehrere Sitzungen mit KI umbenennen",
  "sessionTitle.batchConfirmHint": "Der ausgewählte Agent liest jede Unterhaltung vollständig und ersetzt den jeweiligen Sitzungsnamen durch einen neuen Titel. Prüfen Sie die Sitzungen und Einstellungen und bestätigen Sie anschließend den Vorgang.",
  "sessionTitle.batchSessions": (selected, total) => `Sitzungen (${selected} von ${total} ausgewählt)`,
  "sessionTitle.batchSelectAll": "Alle auswählen",
  "sessionTitle.batchDeselectAll": "Auswahl aufheben",
  "sessionTitle.batchSubmit": (n) => (n === 1 ? "1 Sitzung umbenennen" : `${n} Sitzungen umbenennen`),
  "sessionTitle.batchProgress": (done, total) => `Wird umbenannt (${done}/${total})…`,
  "sessionTitle.batchQueued": "In Warteschlange",
  "sessionTitle.batchCancelled": "Abgebrochen",
  "sessionTitle.batchSummary": (renamed, failed) => `${renamed} umbenannt, ${failed} fehlgeschlagen.`,
  "sessionTitle.batchRetryFailed": (n) => (n === 1 ? "1 fehlgeschlagene wiederholen" : `${n} fehlgeschlagene wiederholen`),
  "tree.sessionInfo": "Sitzungsinfo", // Session Info
  "tree.groupInfo": "Gruppeninfo", // Group Info
  "tree.collectionInfo": "Sammlungsinfo", // Collection Info
  "tree.projectInfo": "Projektinfo", // Project Info
  "tree.codeAudit": "Codeprüfung", // Code audit
  "info.branch": "Branch", // Branch
  "info.path": "Pfad", // Path
  "info.recentCommits": "Letzte Commits", // Recent Commits
  "info.noCommits": "Keine Commits", // No commits
  "tree.killProcess": "Prozess beenden", // Kill Process
  "tree.killProcessSelected": (n: number) => `${n} Prozesse beenden`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `Den Prozess für „${name}“ beenden? Die aktuelle Aufgabe wird unterbrochen. Gespeicherte Gesprächsverläufe und Dateien bleiben erhalten.`,
  "tree.killProcessConfirmMany": (n: number) => `Die Prozesse für ${n} laufende Sitzungen beenden? Die aktuellen Aufgaben werden unterbrochen. Gespeicherte Gesprächsverläufe und Dateien bleiben erhalten.`,
  "tree.confirmArchive": (count: number) => `Archivieren${count ? " " + count : ""}?`,
  "tree.confirmDelete": (count: number) => `Löschen${count ? " " + count : ""}?`,
  "tree.archiveFailed": "Sitzung konnte nicht archiviert werden.",
  "tree.deleteFailed": "Sitzung konnte nicht gelöscht werden.",
  "tree.chronological": "Sitzungen nach letzter Aktivität (ausstehende zuerst)",
  "tree.archiveSession": "Sitzung archivieren", // Archive Session
  "tree.archiveGroup": "Gruppe archivieren", // Archive Group
  "tree.archiveCollection": "Sammlung archivieren", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "temp", // scratch
  "tree.persistSession": "In dauerhafte Sitzung umwandeln…", // Make Permanent Session…
  "tree.persistDoc": "Auf Datenträger speichern…", // Save to Disk…
  "tree.closeScratch": "Entwurf schließen", // Close Scratch
  "tree.importProject": "Projekt importieren", // Import Project
  "tree.createProject": "Projekt erstellen",
  "tree.dropFoldersHint": "Ordner hier ablegen, um sie als Projekte hinzuzufügen",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "Neue Sammlung",
  "tree.convertToCollection": "In Sammlung umwandeln",
  "tree.deleteCollection": "Sammlung löschen",
  "collection.title": "Neue Sammlung",
  "collection.name": "Name der Sammlung",
  "collection.namePlaceholder": "research",
  "collection.submit": "Sammlung erstellen",
  "collection.duplicateName": "Eine Sammlung mit diesem Namen ist bereits vorhanden.",
  "collection.tag": "Kein Verzeichnis",
  "collection.deleteTitle": "Sammlung löschen",
  "collection.deleteBody": (name) =>
    `Sammlung „${name}“ löschen? Ihre Projekte werden mit allen Inhalten auf die oberste Ebene verschoben. Direkt zugeordnete Gruppen und nicht archivierte Sitzungen werden gelöscht; archivierte Sitzungen bleiben erhalten.`,
  "collection.projectCount": (count) => (count === 1 ? "1 Projekt" : `${count} Projekte`), // {count} projects
  "collection.renameTitle": "Sammlung umbenennen",
  "collection.convertTitle": "In Sammlung umwandeln",
  "collection.convertDesc": "Wandelt diese Gruppe in eine Sammlung um, damit Sie Projekte und Untergruppen darunter verwalten können. Vorhandene Sitzungen und Untergruppen bleiben erhalten.",
  "collection.convertSubmit": "Umwandeln",
  "collection.moveTo": "In Sammlung verschieben",
  "collection.none": "Oberste Ebene",
  "collection.setWorkingDir": "Arbeitsverzeichnis festlegen…",
  "collection.setWorkingDirTitle": "Arbeitsverzeichnis der Sammlung",
  "collection.workingDir": "Arbeitsverzeichnis",
  "collection.workingDirOptional": "Arbeitsverzeichnis (optional)",
  "collection.workingDirPlaceholder": "Leer lassen für kein Standardverzeichnis",
  "collection.workingDirDesc": "Neue Sitzungen in dieser Sammlung starten in diesem Verzeichnis. Untergeordnete Sammlungen ohne eigenes Verzeichnis übernehmen es.",
  "collection.workingDirHint": "Leer lassen, um kein Standardverzeichnis festzulegen. Sitzungen starten dann im Benutzerverzeichnis.",
  "collection.workingDirInheritHint": (parentName, path) =>
    `Leer lassen, um das Verzeichnis von „${parentName}“ (${path}) zu übernehmen.`,
  "collection.inheritedFrom": (parentName) => `Übernommen von ${parentName}`,
  "group.setProject": "Projekt festlegen…",
  "group.setProjectTitle": "Projekt der Gruppe",
  "group.project": "Projekt",
  "group.projectNone": "Keines",
  "group.projectDesc":
    "Neue Sitzungen in dieser Gruppe und in Untergruppen ohne eigenes Projekt starten im Ordner des Projekts und zählen zu dessen Arbeit.",
  "group.projectInherit": (groupName, projectName) => `Von „${groupName}“ übernehmen (${projectName})`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName} (übernommen von ${groupName})`,
  "collection.clearWorkingDir": "Leeren",
  "tree.cloneProject": "Von Git klonen", // Clone from Git
  "createProject.title": "Projekt erstellen",
  "createProject.name": "Projektname",
  "createProject.namePlaceholder": "mein-projekt",
  "createProject.choose": "Auswählen…",
  "createProject.invalidName":
    "Geben Sie einen einzelnen Ordnernamen ohne / oder \\ ein.",
  "createProject.creating": "Wird erstellt…",
  "createProject.submit": "Projekt erstellen",
  "clone.title": "Git-Repository klonen", // Clone Git Repository
  "clone.url": "Repository-URL", // Repository URL
  "clone.urlPlaceholder": "https://… oder git@…",
  "clone.branch": "Branch (optional)", // Branch (optional)
  "clone.branchPlaceholder": "Leer = Standard-Branch", // Default branch if empty
  "clone.folder": "Ordnername", // Folder name
  "clone.folderPlaceholder": "Automatisch aus URL", // Auto from URL
  "clone.cloning": "Wird geklont…", // Cloning…
  "clone.cancelling": "Wird abgebrochen…",
  "clone.stageStarting": "Git wird gestartet…",
  "clone.stageConnecting": "Verbindung zum Repository…",
  "clone.stagePreparing": "Objekte werden vorbereitet…",
  "clone.stageReceiving": "Objekte werden empfangen…",
  "clone.stageResolving": "Deltas werden aufgelöst…",
  "clone.stageCheckout": "Dateien werden ausgecheckt…",
  "clone.stageFinalizing": "Wird abgeschlossen…",
  "clone.stageImporting": "Projekt wird importiert…",
  "clone.elapsed": (seconds: number) => `${seconds} s vergangen`,
  "clone.slowHint":
    "Seit 30 Sekunden kein Fortschritt. Prüfen Sie Netzwerk oder Proxy des Remote-Rechners; Sie können abbrechen und erneut versuchen.",
  "clone.submit": "Klonen", // Clone
  "tree.archivedSessions": "Archivierte Sitzungen", // Archived Sessions
  "tree.searchPlaceholder": "Sitzungen / Gruppen suchen…", // Search sessions / groups…
  "tree.clearSearch": "Suche löschen", // Clear search
  "tree.filterWorking": "Aktiv", // Working
  "tree.filterAsking": "Ausstehend", // Pending
  "tree.filterWaiting": "Gesehen", // Viewed
  "tree.filterBackground": "Aufgaben laufen", // Tasks running
  "tree.filterStatus": "Nach Status filtern", // Filter by status
  "tree.refreshStatusFilter": "Statusfilter aktualisieren",
  "tree.refreshStatusMatch": "Status aktualisieren",
  "tree.setStatus": "Status festlegen", // Set Status
  "tree.muteSession": "Stummschalten", // Mute
  "tree.unmuteSession": "Stummschaltung aufheben", // Unmute
  "tree.mutedHint": "Stummgeschaltet · wechselt nie in „Ausstehend“", // Muted · never enters Pending
  "tree.filterStatusSection": "Status", // Status
  "tree.filterMarkSection": "Markierung", // Mark
  "tree.sortSection": "Reihenfolge", // Order
  "tree.sortByActivity": "Nach Aktivität sortieren", // Sort by activity
  "tree.newSessionsAtTop": "Neue Sitzungen oben einfügen",
  "tree.limitSidebarSessions": "Auf 5 Sitzungen begrenzen",
  "tree.showMoreSessions": "Mehr anzeigen",
  "tree.sortByActivityHint": "Hält die zuletzt aktiven Projekte und Sitzungen oben; ausgeschaltet wird die manuelle Reihenfolge wiederhergestellt.", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "Hauptansicht",
  "tree.viewUntitled": "Unbenannte Ansicht",
  "tree.viewDefaultName": (n) => `Ansicht ${n}`,
  "tree.viewPrimary": "Hauptansicht",
  "tree.viewManage": "Ansicht verwalten",
  "tree.viewSetPrimary": "Als Hauptansicht festlegen",
  "tree.viewRename": "Ansicht umbenennen",
  "tree.viewName": "Ansichtsname",
  "tree.viewDelete": "Ansicht löschen",
  "tree.viewDeletePrimary": "Die Hauptansicht kann nicht gelöscht werden",
  "tree.viewDeleteTitle": "Baumansicht löschen",
  "tree.viewDeleteConfirm": (name) =>
    `„${name}“ löschen? Gespeicherte Such- und Filterbedingungen werden entfernt; Projekte und Sitzungen bleiben unverändert.`,
  "tree.viewSplitRight": "Baumansicht nach rechts teilen",
  "tree.viewSplitDown": "Baumansicht nach unten teilen",
  "tree.viewAdd": "Aktuelle Baumansicht in einen neuen Tab kopieren",
  "tree.viewCount": (n) => `${n} Baumansicht${n === 1 ? "" : "en"}`,
  "mark.menu": "Markierung", // Mark
  "mark.urgent": "Dringend", // Urgent
  "mark.important": "Wichtig", // Important
  "mark.bug": "Fehler", // Bug
  "mark.done": "Erledigt", // Done
  "mark.wip": "In Arbeit", // In progress
  "mark.pinned": "Angeheftet", // Pinned
  "mark.idea": "Idee", // Idea
  "mark.caution": "Achtung", // Caution
  "tree.clearAllNotifications":
    "Alle Benachrichtigungsmarken löschen (Sitzungspunkte und Dock-Badge)", // Clear all notification badges…
  "tree.noProjectsPre":
    "Noch keine Projekte. Klicken Sie auf das Ordnersymbol oder drücken Sie ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": ", um ein Verzeichnis zu importieren.", // to import a directory.
  "tree.openProject": "Projekt öffnen", // Open Project
  "tree.noAttention": "Keine Sitzungen entsprechen dem Statusfilter", // No sessions match the status filter
  "tree.noMatch": "Keine Treffer", // No matches
  "tree.otherProjects": "Weitere Projekte", // Other projects

  // Dialog fields
  "tree.groupName": "Gruppenname", // Group name
  "tree.sessionNameAuto": "Sitzungsname (leer = automatisch)", // Session name (leave empty to auto-name)
  "tree.editSession": "Sitzung bearbeiten", // Edit Session
  "tree.sessionName": "Sitzungsname", // Session name
  "tree.shellLabel": "Shell (leer = Systemstandard)", // Shell (leave empty for system default)
  "tree.shellMenu": "Shell",
  "tree.downloadFullGitbash": "Vollständige Git Bash herunterladen",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "Vollständige Git Bash wird heruntergeladen…",
  "gitbash.extracting": "Vollständige Git Bash wird entpackt…",
  "gitbash.done": "Vollständige Git Bash ist bereit.",
  "gitbash.failed": "Git Bash-Download fehlgeschlagen",
  "tree.shellSystemDefault": "Systemstandard", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name} (Standard)`,
  "form.customOption": "Benutzerdefiniert…", // Custom…
  "tree.cwdLabel": "Arbeitsverzeichnis (leer = Projektwurzel)", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "Startbefehl (optional)", // Startup command (optional)
  "tree.engineLabel": "Öffnet in",
  "tree.engineTui": "Terminalansicht",
  "tree.engineChat": "Gesprächsansicht",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "Der Agent läuft in seiner eigenen Terminaloberfläche.",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "Darstellung als Nachrichten und Werkzeugkarten; Berechtigungsanfragen werden in der Oberfläche beantwortet.",
  "tree.agentArgsLabel": "Startargumente (optional)", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "Arbeitsverzeichnis",
  "tree.workingDirPlaceholder": "Leer lassen für das Standardverzeichnis",
  "preset.savedTitle": "Gespeicherte Vorlagen",
  "preset.empty": "Keine gespeicherten Vorlagen.",
  "preset.deleteHint": "Beim Löschen einer Vorlage bleiben bestehende Sitzungen erhalten.",
  "preset.deleteNamed": (name: string) => `Vorlage „${name}“ löschen`,
  "preset.deleteConfirm": (name: string) => `Vorlage „${name}“ löschen?`,
  "preset.execPathLabel": "Programmdatei (optional)",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "Leer lassen, um den konfigurierten Befehl des Agenten zu verwenden. Mit Angabe läuft nur diese Sitzung mit einem kompatiblen Ersatz.",
  "preset.saveLabel": "Als Vorlage speichern",
  "preset.namePlaceholder": "Vorlage benennen",
  "preset.iconChoose": "Symbol wählen",
  "preset.iconClear": "Entfernen",
  "preset.iconHint":
    "Quadratische Bilder eignen sich am besten; andere werden zugeschnitten und auf 64x64 skaliert.",
  "tree.permissionSkipLabel": "Alle Berechtigungsabfragen überspringen", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "Startet mit dem Bypass-Flag dieses Agenten (z. B. Claude --dangerously-skip-permissions; Codex deaktiviert zudem seine Sandbox). Gilt bei jedem Start – mit Vorsicht verwenden.",
  "tree.permissionUnsupported":
    "OpenCode steuert Berechtigungen über seine Konfigurationsdatei – kein Start-Flag, daher nicht anwendbar.",
  "tree.permissionUnsupportedPi":
    "Pi führt Tools bauartbedingt ohne Berechtigungsabfragen aus – daher nicht anwendbar.",

  // Dialog „Neue Agent-Sitzung“
  "newAgent.desc":
    "Optional können Sie die Sitzung benennen und eigene Startargumente angeben (an den Agent-Befehl übergeben, z. B. --model opus). Lassen Sie beide leer und drücken Sie Enter, um sie wie gewohnt zu starten.", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "Stapellöschung", // Batch Delete
  "tree.deleteProjectTitle": "Projekt löschen", // Delete Project
  "tree.deleteGroupTitle": "Gruppe löschen", // Delete Group
  "tree.deleteSessionTitle": "Sitzung löschen", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `${n} ausgewählte Einträge löschen (Projekte/Gruppen löschen ihre Untergruppen und Sitzungen kaskadiert mit). Dies kann nicht rückgängig gemacht werden.`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `Projekt „${name}“ löschen? Alle Untergruppen und Sitzungen werden ebenfalls gelöscht. Dies kann nicht rückgängig gemacht werden.`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `Gruppe „${name}“ löschen? Alle Untergruppen und Sitzungen werden ebenfalls gelöscht. Dies kann nicht rückgängig gemacht werden.`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `Sitzung „${name}“ (und alle Untersitzungen) löschen? Dies kann nicht rückgängig gemacht werden.`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "Name", // Name
  "info.type": "Typ", // Type
  "info.status": "Status", // Status
  "info.notYetCaptured": "Noch nicht erzeugt (nach erstem Lauf erfasst)", // Not yet generated (captured after first run)
  "info.sessionId": "Sitzungs-ID", // Session ID
  "info.projectId": "Projekt-ID", // Project ID
  "info.cwd": "Arbeitsverz.", // Working dir
  "info.initCmd": "Startbefehl", // Startup cmd
  "info.agentArgs": "Startargumente", // Launch args
  "info.launchCmd": "Vollständiger Startbefehl", // Full launch command
  "info.permission": "Berechtigung", // Permission
  "info.permissionSkip": "Alle Abfragen überspringen", // Skip all confirmations
  "info.parentSessionId": "Eltern-ID", // Parent ID
  "info.termTitle": "Terminaltitel", // Terminal title
  "info.notifications": "Benachrichtigungen", // Notifications
  "info.muted": "Stummgeschaltet (wechselt nie in „Ausstehend“)", // Muted (never enters Pending)
  "info.createdAt": "Erstellt am", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `Ergebnisse: ${count}`,
  "importSessions.selected": ({ count }: { count: number }) => `Ausgewählt: ${count}`,
  "importSessions.clearSelection": "Auswahl aufheben",
  "importSessions.clearFilters": "Filter zurücksetzen",
  "importSessions.agentFilter": "Nach Agent filtern",
  "importSessions.allAgents": "Alle Agenten",
  "importSessions.noHistory": "Für dieses Projektverzeichnis wurden keine bisherigen Sitzungen gefunden.",
  "importSessions.title": "Sitzungen importieren",
  "importSessions.description": "Suchen Sie bestehende Codex-, Claude-, OpenCode-, Pi-, OMP-, ZCode-, DeepSeek- und Kiro-Sitzungen mit dem Arbeitsverzeichnis dieses Projekts. Wählen Sie Sitzungen aus, um sie dem Projekt hinzuzufügen, und öffnen Sie anschließend eine Sitzung, um das Gespräch fortzusetzen. Für Kiro können derzeit nur reine Textverläufe angezeigt werden.",
  "importSessions.search": "Nach Titel, Agent oder Sitzungs-ID suchen",
  "importSessions.empty": "Keine passenden Sitzungen gefunden.",
  "importSessions.imported": "Bereits importiert",
  "importSessions.confirm": ({ count }: { count: number }) => `Importieren (${count})`,
  "importSessions.success": ({ count }: { count: number }) => `Dem Projekt hinzugefügte Sitzungen: ${count}.`,
  "resume.title": "Sitzung fortsetzen", // Resume Session
  "resume.desc":
    "Agententyp wählen und die eigene Session-ID des Agenten eingeben; beim Öffnen wird das ursprüngliche Gespräch fortgesetzt.", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "Agententyp", // Agent type
  "resume.sessionIdPlaceholder": "Session-ID des Gesprächs", // Conversation session id
  "resume.confirm": "Fortsetzen & öffnen", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "Neue Worktree-Sitzung…", // New Worktree Session…
  "worktree.worktreeNameLabel": "Worktree-Name", // Worktree name
  "worktree.worktreeNameHint":
    "Wird als Worktree-Verzeichnis und Branch-Name verwendet.", // Used as the worktree directory and branch name.
  "worktree.createFailed": "Worktree konnte nicht erstellt werden", // Couldn't create the worktree
  "worktree.noRepoRoot":
    "Dieses Projekt hat keinen nutzbaren Git-Repository-Pfad.", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "Ohne", // None
  "worktreeSel.modeNew": "Neuer", // New
  "worktreeSel.modeExisting": "Vorhandener", // Existing
  "worktreeSel.loading": "Worktrees werden geladen…", // Loading worktrees…
  "worktreeSel.empty": "Keine vorhandenen Worktrees in diesem Repository.", // No existing worktrees in this repository.
  "worktreeSel.loadFailed":
    "Worktrees konnten nicht aufgelistet werden (kein Git-Repository?).", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint":
    "In dieser Gruppe erstellte Sitzungen verwenden standardmäßig dieses Worktree.", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "Gruppe zu Worktree verschieben",
  "worktree.moveGroupHint":
    "Ab jetzt in dieser Gruppe erstellte Sitzungen verwenden dieses Worktree. Bereits vorhandene behalten ihr aktuelles Verzeichnis.",

  // ── Archive panel ──
  "archive.title": "Archivierte Sitzungen", // Archived Sessions
  "archive.empty1": "Keine archivierten Sitzungen.", // No archived sessions.
  "archive.empty2":
    "Rechtsklick auf eine Sitzung in der Seitenleiste und „Sitzung archivieren“ wählen, um sie hier abzulegen.", // Right-click a session in the sidebar…
  "archive.restore": "Als normale Sitzung wiederherstellen", // Restore to normal session
  "archive.export": "Vollständigen Kontext als Markdown exportieren", // Export full context as Markdown
  "archive.deleteForever": "Endgültig löschen (samt Aufzeichnung)", // Delete permanently (with recording)
  "archive.pickOne":
    "Links eine archivierte Sitzung wählen, um das Transkript zu sehen", // Select an archived session on the left…
  "archive.recordingEnd": "--- Ende der Aufzeichnung ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) =>
    `Aufzeichnung konnte nicht gelesen werden: ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "In Aufzeichnung suchen…", // Search in recording…
  "archive.searchTranscript": "Transkript durchsuchen…", // Search transcript…
  "archive.searchPlaceholder": "Archivierte Inhalte durchsuchen…", // Search archived content…
  "archive.msgCountAll": (n) => (n === 1 ? "1 Nachricht" : `${n} Nachrichten`), // {n} messages
  "archive.msgCountFiltered": (shown, total) =>
    `${shown} / ${total} Nachrichten`, // {shown} / {total} messages
  "archive.you": "Du", // You
  "archive.toolsUsed": (tools) => `Werkzeuge: ${tools}`, // Tools: {tools}
  "archive.noMatch": "Keine passenden Nachrichten", // No matching messages
  "archive.emptyTranscript": "Transkript ist leer", // Transcript is empty
  "archive.loadingTranscript": "Transkript wird geladen…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "Sitzungen, Inhalte & Wissen durchsuchen…",
  "search.inLocationPlaceholder": (name) => `In ${name} suchen…`, // Search in {name}…
  "search.allLocations": "Alle Projekte & Sammlungen", // All projects & collections
  "search.filterLocation": "Nach Projekt oder Sammlung filtern", // Filter by project or collection
  "search.hint":
    "Durchsuchen Sie Sitzungsinhalte. Archivierte Sitzungen sind standardmäßig ausgeschlossen — „Archivierte einbeziehen“ aktivieren, um sie hinzuzufügen.", // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "Archivierte einbeziehen", // Include archived
  "search.includeArchivedHint":
    "Auch archivierte Sitzungen durchsuchen (standardmäßig aus)", // Also search archived sessions (off by default)
  "search.searching": "Suche…", // Searching…
  "search.progress": (sessions, bytes) => `Suche… ${sessions} Sitzungen geprüft · ${bytes} gelesen`,
  "search.noResults": "Keine Treffer gefunden", // No matches found
  "search.sessionCount": (n) => (n === 1 ? "1 Sitzung" : `${n} Sitzungen`), // n sessions
  "search.matchCount": (n) => (n === 1 ? "1 Treffer" : `${n} Treffer`), // n matches
  "search.pickSession":
    "Wählen Sie links eine Sitzung, um ihre Treffer zu sehen", // Select a session on the left to see its matches
  "search.openSession": "Sitzung öffnen", // Open session
  "search.backToResults": "Zurück zu den Ergebnissen", // Back to results
  "search.archivedBadge": "Archiviert", // Archived
  "search.summary": (m, s) =>
    `${m} Treffer · ${s} ${s === 1 ? "Sitzung" : "Sitzungen"}`, // X matches · N sessions
  "search.pending": (n) =>
    n === 1 ? "1 Sitzung wird noch indexiert; die Ergebnisse sind möglicherweise unvollständig." : `${n} Sitzungen werden noch indexiert; die Ergebnisse sind möglicherweise unvollständig.`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `${n} von ${total}`, // N of M
  "search.roleTerminal": "Terminal", // Terminal
  "search.collapseGroup": "Einklappen", // Collapse
  "search.expandGroup": "Ausklappen", // Expand
  "search.cappedNote": (l, total) => `${l} von ${total} lokalisierbar`, // L of total locatable
  "search.resultCount": (n) => (n === 1 ? "1 Ergebnis" : `${n} Ergebnisse`),
  "search.scopeAll": "Alle",
  "search.scopeSessions": "Sitzungen",
  "search.scopeContent": "Inhalte",
  "search.scopeKnowledge": "Wissen",
  "search.sectionAttention": "Erfordert Aufmerksamkeit",
  "search.sectionRecent": "Geöffnet & kürzlich",
  "search.sectionSessions": "Sitzungen",
  "search.sectionContent": "Sitzungsinhalt",
  "search.sectionKnowledge": "Wissensdatenbank",
  "search.sectionNotes": "Notizen",
  "search.sectionMemories": "Sitzungswissen",
  "search.recentQueries": "Letzte Suchanfragen",
  "search.clearRecent": "Leeren",
  "search.clearInput": "Suche leeren",
  "search.viewAll": (n) => `Alle ${n} anzeigen`,
  "search.filterAgent": "Nach Typ filtern",
  "search.allAgents": "Alle Typen",
  "search.badgeOpen": "Geöffnet",
  "search.badgeAttention": "Hinweis",
  "search.openInArchive": "Im Archiv öffnen",
  "search.openEntry": "Eintrag öffnen",
  "search.openNote": "Notiz öffnen",
  "search.keyNavigate": "Navigieren",
  "search.keyOpen": "Öffnen",
  "search.keyScope": "Bereich",
  "search.keyClose": "Schließen",
  "search.emptyLandingTitle": "Schnell im Arbeitsbereich wechseln",
  "search.emptyLandingDesc":
    "Sitzungen nach Name oder Pfad finden, Gesprächs- und Terminalverläufe durchsuchen oder Notizen aus der Wissensdatenbank öffnen.",
  "search.sectionAllSessions": "Alle Sitzungen",
  "search.emptyContentTitle": "Sitzungsinhalte durchsuchen",
  "search.emptyContentDesc":
    "Geben Sie Suchbegriffe ein, um vollständige Gesprächsverläufe und Terminalausgaben zu durchsuchen.",
  "search.emptyKnowledgeTitle": "Noch keine Wissenseinträge oder Notizen",
  "search.emptyKnowledgeDesc":
    "Sitzungswissen und lokale Markdown-Notizen werden hier angezeigt, sobald sie erstellt wurden.",
  "search.emptyKnowledge":
    "Suchbegriff eingeben, um Sitzungswissen und lokale Notizen zu durchsuchen.",
  "search.noKnowledgeResults": "Keine passenden Wissenseinträge oder Notizen gefunden.",
  "search.lineLabel": (line) => `Zeile ${line}`,

  // ── Center pane ──
  "center.noSession": "Keine Sitzung", // No session
  "center.createTerminal": "Terminal erstellen", // Create Terminal
  "center.startTitle": "Sitzung starten", // Start a session
  "center.startHint": "Wählen Sie eine Sitzung in der Seitenleiste oder starten Sie eine neue.", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "Ungespeicherte Änderungen", // Unsaved changes
  "tab.newTerminal": "Neues Terminal", // New terminal
  "tab.listTabs": "Offene Tabs anzeigen",
  "tab.filterPlaceholder": "Offene Tabs filtern…",
  "tab.noMatchingTabs": "Keine passenden Tabs",
  "tab.newDocument": "Neues Dokument", // New document
  "tab.bgTitle": (n) => `Hintergrund-Tabs: ${n} (Prozesse laufen weiter)`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `Hintergrund ${n}`, // Background {n}
  "tab.scratchFallback": "(temporäres Terminal)", // (scratch terminal)
  "tab.killBgTab": "Diesen Hintergrund-Tab beenden (Prozesse werden beendet)", // Kill this background tab…
  "tab.newBrowserTab": "Neuer Tab", // New Tab
  "tab.refreshFile": "Datei neu laden", // Refresh File
  "tab.closeOthers": "Andere Tabs schließen", // Close Other Tabs
  "tab.closeRight": "Tabs rechts schließen", // Close Tabs to the Right
  "tab.closeAll": "Alle Tabs schließen", // Close All Tabs
  "tab.sendToBackground": "In den Hintergrund verschieben", // Send to Background

  // ── Integrierter Browser ──
  "browser.back": "Zurück", // Back
  "browser.forward": "Vorwärts", // Forward
  "browser.reload": "Neu laden", // Reload
  "browser.desktopOnly":
    "Browser-Tabs lassen sich nur in der Desktop-App öffnen.", // Browser tabs open in the desktop app only.
  "browser.stop": "Laden abbrechen", // Stop loading
  "browser.openExternal": "Im System-Browser öffnen", // Open in system browser
  "browser.addressPlaceholder": "URL oder Suchbegriffe eingeben", // Enter URL or search terms
  "browser.quickAccess": "Schnellzugriff", // Quick access
  "browser.loading": "Lädt…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "VelaTerm beenden?", // Quit VelaTerm?
  "quit.closeWindowTitle": "Hauptfenster schließen?", // Close the main window?
  "quit.body": "Alle laufenden Terminal- und Agent-Sitzungen werden beendet.", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "Geöffnete Remote-Fenster werden ebenfalls geschlossen.", // Open remote windows will also be closed.
  "quit.saveWorkspace": "Arbeitsbereich speichern", // Save workspace
  "quit.saveWorkspaceHint":
    "Beim nächsten Start dieselben Tabs und Teilungen öffnen. Terminals werden wiederhergestellt, aber nicht neu gestartet.", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "Beenden", // Quit
  "dormant.body":
    "Aus dem gespeicherten Arbeitsbereich wiederhergestellt. Es läuft noch kein Prozess.", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "Starten", // Start
  "overlimit.title": (max) => `Hintergrund-Limit überschritten (${max})`, // Background keep-alive over limit ({max})
  "overlimit.body":
    "All background tabs are working or awaiting your reply. Choose one to end:", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "End Selected", // End Selected
  "overlimit.keep": "Keep for Now", // Keep for Now
  "overlimit.earliest": "earliest", // earliest
  "overlimit.statusWorking": "working", // working
  "overlimit.statusAsking": "awaiting reply", // awaiting reply
  "overlimit.statusWaiting": "waiting", // waiting

  // ── Terminal pane ──
  "term.paste": "Einfügen", // Paste
  "term.pasteUseShortcut": "Einfügen (⌘V drücken)", // Paste (press ⌘V)
  "term.selectAll": "Alles auswählen", // Select All
  "term.autoCopied": (n: number) => `${n} Zeichen autom. kopiert · ⌘V`,
  "term.clear": "Leeren", // Clear
  "term.searchMenu": "Suchen…", // Search…  ⌘F
  "term.splitRight": "Rechts teilen", // Split right (⌘D)
  "term.splitDown": "Unten teilen", // Split down (⌘⇧D)
  "term.closePane": "Teilung schließen", // Close split
  "term.redraw": "Neu zeichnen", // Redraw
  "pane.chatFontSettings": "Schrifteinstellungen der Unterhaltung", // Conversation font settings
  "pane.termFontSettings": "Schrifteinstellungen des Terminals", // Terminal font settings
  "term.mirrorTooltip":
    "Spiegelanzeige (Größe wird von einem anderen Client gesteuert). Klicken, um das PTY an dieses Fenster anzupassen", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) => `⤢ Spiegel${dims} · klicken zum Anpassen`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) => `⤢ Spiegel${dims} · an Fenster anpassen`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `Bild-Upload für ${n} Bild${n === 1 ? "" : "er"} fehlgeschlagen${lastError ? `: ${lastError}` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "Das Bild konnte nicht aus der Zwischenablage gelesen werden. Kopieren Sie es erneut.",
  "term.starting": (agent) => `${agent} wird gestartet…`, // Starting {agent}…
  "term.startFailed": (err) => `Start fehlgeschlagen: ${err}`, // Failed to start: {err}

  // ── Agent-Installationshinweis-Karte ──
  "agentVersion.label": "Agent-Version",
  "agentVersion.loading": "Version wird geprüft…",
  "agentVersion.unavailable": "Version nicht verfügbar",
  "agentVersion.running": (version) => `Laufende Version: ${version}`,
  "agentVersion.installed": (version) => `Installierte Version: ${version}`,
  "agentVersion.update": (version) => `Update: v${version}`,
  "agentVersion.upgrade": (version) => `Version ${version} ist verfügbar. Offizielle Anleitung zum Aktualisieren öffnen.`,
  "agentVersion.checkFailed": "Updates konnten nicht geprüft werden.",
  "agentVersion.upgradeAction": (version) => `Version ${version} ist verfügbar. Zum Aktualisieren klicken.`,
  "agentUpdate.title": (label) => `${label} aktualisieren`,
  "agentUpdate.commandHint": "VelaTerm führt den mitgelieferten Update-Befehl des Agenten aus:",
  "agentUpdate.confirm": "Aktualisieren",
  "agentUpdate.docs": "Offizielle Anleitung",
  "agentUpdate.running": "Wird aktualisiert…",
  "agentUpdate.background": "Sie können dieses Fenster schließen; das Update läuft weiter.",
  "agentUpdate.waiting": "Warten auf Ausgabe…",
  "agentUpdate.succeeded": (label, version) => `${label} wurde auf v${version} aktualisiert.`,
  "agentUpdate.unchanged": (version) => `Der Befehl ist abgeschlossen, die installierte Version ist aber weiterhin v${version}. Prüfen Sie die Ausgabe oben.`,
  "agentUpdate.finished": "Der Update-Befehl ist abgeschlossen. Prüfen Sie die Ausgabe oben.",
  "agentUpdate.failed": "Das Update wurde nicht abgeschlossen. Prüfen Sie die Ausgabe oben, oder kopieren Sie den Befehl und führen Sie ihn in einem Terminal aus.",
  "agentUpdate.broken": (label) => `${label} startet nach dem Update nicht, das Update ist also unvollständig. Prüfen Sie die Ausgabe oben, oder installieren Sie ${label} neu.`,
  "agentUpdate.timedOut": "Das Update wurde nach 15 Minuten abgebrochen. Kopieren Sie den Befehl und führen Sie ihn in einem Terminal aus.",
  "agentUpdate.restartHint": "Diese Unterhaltung verwendet noch die vorherige Version. Starten Sie den Agenten neu, um zu wechseln: Die Unterhaltung bleibt erhalten, und die neue Version startet mit Ihrer nächsten Nachricht.",
  "agentUpdate.restart": "Agent neu starten",
  "agentUpdate.startFailed": "Das Update konnte nicht gestartet werden. Bitte versuchen Sie es erneut.",
  "agentInstall.title": (label) => `${label} ist nicht installiert`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `VelaTerm hat ${label} nicht in Ihrem PATH gefunden. Installieren Sie es, um diese Sitzung zu starten.`, // couldn't find {label} on PATH
  "agentInstall.install": "Jetzt installieren", // Install now
  "agentInstall.retry": "Erneut starten", // Retry launch
  "agentInstall.dismiss": "Mache ich selbst", // I'll do it myself
  "agentInstall.docs": "Anleitung", // Install docs
  "agentInstall.needsNode": "Erfordert Node.js / npm", // Requires Node.js / npm
  "agentInstall.runInTerminal": "Führen Sie diesen Befehl in einem Terminal aus, um die Installation abzuschließen, und senden Sie Ihre Nachricht anschließend erneut.",
  "agentInstall.installing": "Wird installiert …", // Installing…
  "agentInstall.installingDesc": "Download und Installation laufen. Das kann einige Minuten dauern.", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "Die Installation wurde nicht abgeschlossen. Führen Sie diesen Befehl in einem Terminal aus, um die Ursache zu sehen, und senden Sie Ihre Nachricht anschließend erneut.", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "Nach der Installation:", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `Pfad zur ausführbaren Datei von ${label} in den Einstellungen gespeichert:`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) => `${label} ist installiert`, // {label} is installed
  "agentInstall.doneDesc": "Starten Sie diese Sitzung neu, um loszulegen.", // Relaunch this session to start using it.
  "agentInstall.restartNow": "Jetzt neu starten", // Relaunch now
  "agentInstall.later": "Später", // Later
  "agentInstall.pathLabel": "Pfad zur ausführbaren Datei", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "Bereits außerhalb von PATH installiert? Geben Sie den vollständigen Pfad zur ausführbaren Datei ein.", // Already installed outside PATH?
  "agentInstall.pathSave": "Diesen Pfad verwenden", // Use this path
  "agentInstall.pathBrowse": "Durchsuchen…", // Browse…
  "agentInstall.openTerminal": "Im Terminal installieren",
  "agentInstall.cancelling": "Wird abgebrochen …",
  "agentInstall.phaseDownload": "Download",
  "agentInstall.phaseExtract": "Entpacken",
  "agentInstall.phaseVerify": "Prüfen",
  "agentInstall.phaseRemove": "Wird entfernt …",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} MB`,
  "agentInstall.progressDownloaded": (done: string) => `${done} MB heruntergeladen`,
  "agentInstall.notInstalledBadge": "Nicht installiert",
  "agentInstall.statusInstalled": "Installiert",
  "agentInstall.statusManaged": "Von VelaTerm installiert",
  "agentInstall.statusCustom": "Benutzerdefinierter Pfad",
  "agentInstall.statusBroken": "Startet nicht",
  "agentInstall.reinstall": "Neu installieren",
  "agentInstall.removeManaged": "Entfernen",
  "agentInstall.managedReadyDesc": (label: string) =>
    `${label} wurde von VelaTerm heruntergeladen und überprüft. Starten Sie diese Sitzung neu, um loszulegen.`,
  "agentInstall.errNetwork":
    "Das Installationspaket konnte nicht heruntergeladen werden. Prüfen Sie Ihre Netzwerkverbindung und versuchen Sie es erneut.",
  "agentInstall.errChecksum":
    "Die Integritätsprüfung des heruntergeladenen Pakets ist fehlgeschlagen. Bitte versuchen Sie es erneut.",
  "agentInstall.errCorrupt":
    "Das heruntergeladene Installationspaket konnte nicht entpackt werden. Bitte versuchen Sie es erneut.",
  "agentInstall.errBroken":
    "Die Installation wurde abgeschlossen, aber die ausführbare Datei lässt sich nicht starten. Installieren Sie das Paket neu oder prüfen Sie die offizielle Dokumentation.",
  "agentInstall.errNodeMissing":
    "Für diesen Agenten sind Node.js und npm erforderlich. Installieren Sie zuerst Node.js und versuchen Sie es danach erneut.",
  "agentInstall.errIo":
    "Die Installationsdateien konnten nicht auf die Festplatte geschrieben werden. Prüfen Sie freien Speicherplatz und Berechtigungen.",
  "agentInstall.errFailed":
    "Die Installation konnte nicht abgeschlossen werden. Versuchen Sie es erneut oder führen Sie den Befehl unten im Terminal aus.",
  "agentInstall.errUnsupported":
    "Die automatische Installation wird für diesen Agenten auf Ihrem System nicht unterstützt.",
  "agentInstall.errBusy":
    "Für diesen Agenten läuft noch ein weiterer Installationsvorgang. Bitte warten Sie einen Moment.",
  "agentInstall.errRemoveFailed":
    "Die installierten Dateien konnten nicht entfernt werden. Schließen Sie laufende Sitzungen und versuchen Sie es erneut.",
  "agentInstall.errInUse": (label: string) =>
    `Schließen Sie laufende ${label}-Sitzungen, bevor Sie diese Installation entfernen.`,
  "agentInstall.errDiskFull": (mb: string) =>
    `Nicht genügend freier Speicherplatz (mindestens ${mb} MB erforderlich). Geben Sie Speicherplatz frei und versuchen Sie es erneut.`,
  "agentInstall.outdatedTitle": (label: string) => `${label} muss aktualisiert werden`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `Die installierte Version von ${label} (v${current}) ist älter als die für die Konversationsansicht erforderliche Mindestversion (v${minimum}).`,
  "agentInstall.updateNow": "Jetzt aktualisieren",
  "agentInstall.updateAvailable": "Aktualisieren",
  "agentInstall.statusOutdated": "Update erforderlich",
  "agentInstall.catalogInstalled": (count: number) => `Installiert (${count})`,
  "agentInstall.catalogAvailable": (count: number) => `Zur Installation verfügbar (${count})`,
  "agentInstall.catalogRefresh": "Aktualisieren",
  "agentInstall.catalogRefreshing": "Wird aktualisiert…",
  "agentInstall.catalogConfigure": "Konfigurieren",
  "agentInstall.catalogHideConfig": "Fertig",
  "agentInstall.autoUpdateLabel": "Von VelaTerm installierte Agenten automatisch aktualisieren",
  "agentInstall.autoUpdateHint":
    "Lädt bei Verwendung eines von VelaTerm verwalteten Agenten neuere Versionen leise im Hintergrund herunter, ohne aktive Sitzungen zu unterbrechen.",
  "search.placeholder": "Im Terminal suchen", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "WYSIWYG", // WYSIWYG
  "doc.visual": "Visuell",
  "doc.source": "Quelltext",
  "doc.compare": "Vergleich",
  "doc.editorLoadFailed": "Der Markdown-Editor konnte nicht geladen werden.",
  "doc.imageOnly": "Hier können nur Bilddateien eingefügt werden.",
  "doc.searchPlaceholder": "Suchen", // Find
  "doc.searchReplacePlaceholder": "Ersetzen", // Replace
  "doc.searchReplace": "Ersetzen", // Replace
  "doc.searchReplaceAll": "Alle", // All
  "doc.searchNoMatch": "Keine Treffer", // No results
  "doc.searchCaseSensitive": "Groß-/Kleinschreibung", // Match case
  "doc.searchToggleReplace": "Ersetzen umschalten", // Toggle replace
  "doc.fileTree": "Dateibaum", // File tree
  "doc.treeUp": "Übergeordneter Ordner", // Parent folder
  "doc.sidebar": "Seitenleiste", // Sidebar
  "doc.unsaved": "Nicht gespeichert", // Unsaved
  "doc.saveAsTitle": "Speichern unter", // Save As
  "doc.saveAsName": "Dateiname", // File name
  "doc.outline": "Gliederung", // Outline
  "doc.outlineEmpty": "Keine Überschriften", // No headings
  "doc.saving": "Speichert…", // Saving…
  "doc.overwriteConfirm":
    "Eine Datei mit diesem Namen existiert bereits. Zum Ersetzen auf „Überschreiben“ klicken.", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "Speichern", // Save
  "doc.externalChanged":
    "Die Datei wurde auf der Festplatte geändert (Sie haben ungespeicherte lokale Änderungen).", // The file was modified on disk…
  "doc.reloadDiscard": "Neu laden (meine Änderungen verwerfen)", // Reload (discard my changes)
  "doc.externalChangedClean": "Die Datei wurde auf der Festplatte geändert.", // The file was modified on disk.
  "doc.reload": "Neu laden", // Reload
  "doc.ignore": "Ignorieren", // Ignore
  "doc.loadingFile": (title) => `${title} wird geladen…`, // Loading {title}…
  "doc.closeTitle": "Dokument schließen", // Close Document
  "doc.unsavedBody": (title) => `„${title}“ hat ungespeicherte Änderungen.`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "Speichern & schließen", // Save & Close
  "doc.closeNoSave": "Ohne Speichern schließen", // Close Without Saving
  "doc.conflictTitle": "Speicherkonflikt", // Save Conflict
  "doc.conflictBody":
    "Die Datei auf der Festplatte wurde extern geändert. Trotzdem mit dem aktuellen Inhalt überschreiben?", // The file on disk was modified externally…
  "doc.overwrite": "Überschreiben", // Overwrite
  "doc.saveFailed": (err) => `Speichern fehlgeschlagen: ${err}`, // Save failed: {err}
  "doc.closeTab": "Tab schließen", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `Schreibgeschützt: zeigt die ersten 10 MB von ${size}. Speichern ist deaktiviert, um den Rest der Datei nicht zu überschreiben.`,
  "doc.imgLoading": (title, size) => `${title} (${size}) wird geladen…`, // Loading {title} ({size})…
  "doc.imgBeingWritten":
    "Die Datei wird gerade geschrieben; sie wird automatisch neu geladen, sobald sie stabil ist.", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed":
    "Dieses Bild kann nicht angezeigt werden (nicht unterstütztes oder beschädigtes Format).", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "Einpassen", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed":
    "Diese Mediendatei konnte nicht geladen werden. Möglicherweise wurde sie verschoben oder entfernt.", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed":
    "Diese Mediendatei kann in VelaTerm nicht wiedergegeben werden (nicht unterstütztes Format oder nicht unterstützter Codec).", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview":
    "Dieser Dateityp kann in VelaTerm nicht in der Vorschau angezeigt werden.", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "Als PDF exportieren", // Export PDF
  "doc.diagramError": "Diagrammfehler", // Diagram error
  "doc.frontMatter": "YAML-Front-Matter", // Front matter
  "doc.focusMode": "Fokusmodus", // Focus Mode
  "doc.typewriterMode": "Schreibmaschinenmodus", // Typewriter Mode
  "doc.statsLabel": "Dokumentstatistik", // Document statistics
  "doc.statWords": (n: number, count: string) => (n === 1 ? "1 Wort" : `${count} Wörter`), // N words
  "doc.statCharacters": (_n: number, count: string) => `${count} Zeichen`, // N characters
  "doc.statLines": (n: number, count: string) => (n === 1 ? "1 Zeile" : `${count} Zeilen`), // N lines
  "doc.statMinutes": (_n: number, count: string) => `${count} Min. Lesezeit`, // N min read

  // ── Right information panel ──
  "panel.noSession": "Keine Sitzung ausgewählt", // No session selected
  "panel.collapseSection": "Abschnitt einklappen", // Collapse section
  "panel.expandSection": "Abschnitt ausklappen", // Collapse section
  "panel.openInEditor": "Im Editor öffnen", // Open in Editor
  "panel.openInEditorTooltip":
    "Im Dokumenteditor des mittleren Bereichs öffnen (wie der view-Befehl)", // Open in the document editor…
  "panel.preview": "Vorschau", // Preview
  "panel.cantRead": "(Datei kann nicht gelesen werden)", // (cannot read this file)
  "panel.binary": "(Binärdatei, keine Vorschau)", // (binary file, no preview)
  "panel.truncated": "\n…(Inhalt gekürzt)", // …(content truncated)
  "panel.showHidden": "Versteckte Dateien anzeigen", // Show hidden files
  "panel.hideHidden": "Versteckte Dateien ausblenden", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "Neue Datei", // New File
  "files.newFolder": "Neuer Ordner", // New Folder
  "files.addFolder": "Ordner zum Arbeitsbereich hinzufügen", // Add Folder to Workspace
  "files.addFolderConfirm": "Ordner hinzufügen", // Add Folder
  "files.removeFolder": "Ordner aus Arbeitsbereich entfernen", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "Dieser Ordner ist bereits im Dateibaum geöffnet.", // This folder is already open in the file tree.
  "files.folderMissing": "Fehlt", // Missing
  "files.nameLabel": "Name", // Name
  "files.newTooltip": "Neue Datei oder Ordner", // New file or folder
  "files.openInTerminal": "Open in Terminal",
  "files.collapseAll": "Alle einklappen", // Collapse All
  "files.openInBrowser": "Im Dateibrowser öffnen",
  "files.revealInFinder": "Show in File Manager",
  "files.copyPath": "Copy Path",
  "files.copyRelPath": "Copy Relative Path",
  "files.filterPlaceholder": "Filter files…",
  "files.filterTruncated": "Es werden nur die ersten Treffer angezeigt. Geben Sie mehr Zeichen ein, um die Suche einzugrenzen.",
  "files.dblClickOpen": "Zum Öffnen doppelklicken",
  "files.deleteConfirm": (name) =>
    `„${name}" löschen? Dies kann nicht rückgängig gemacht werden.`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) =>
    count === 1
      ? "1 Element löschen? Dies kann nicht rückgängig gemacht werden."
      : `${count} Elemente löschen? Dies kann nicht rückgängig gemacht werden.`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "Element bereits vorhanden", // Item already exists
  "files.pasteConflictBody": (name) =>
    `Im Zielordner ist bereits ein Element mit dem Namen „${name}" vorhanden.`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `${current} von ${total}`, // {current} of {total}
  "files.pasteConflictApplyAll": "Auf alle verbleibenden Konflikte anwenden", // Apply to all remaining conflicts
  "files.pasteReplace": "Ersetzen", // Replace
  "files.pasteSkip": "Überspringen", // Skip
  "files.pasteKeepBoth": "Beide behalten", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "Übertragungen", // Transfers
  "transfer.download": "Herunterladen", // Download
  "transfer.upload": "Dateien hochladen…", // Upload Files…
  "transfer.uploadTooltip": "Dateien in diesen Ordner hochladen", // Upload files to this folder
  "transfer.clear": "Leeren", // Clear
  "transfer.cancelled": "Abgebrochen", // Cancelled
  "transfer.failed": "Fehlgeschlagen", // Failed
  "transfer.stalled": "Verbindung wird wiederhergestellt…", // Reconnecting…
  "transfer.downloading": "Wird heruntergeladen…", // Downloading…
  "transfer.savedToDownloads": "Im Ordner „Downloads“ gespeichert", // Saved to Downloads
  "transfer.foldersUnsupported": "Ordner können nicht hochgeladen werden.", // Folders can't be uploaded.
  "drop.browserFilesHint": "Im Browser lassen sich hier nur Bilder ablegen. Laden Sie andere Dateien zuerst in das Projekt hoch.", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "Im Browser lassen sich hier nur Bilder einfügen. Laden Sie andere Dateien zuerst in das Projekt hoch.", // In the browser, only images can be pasted here. To use other files, upload them to the project first.
  "files.copyFailed": "Einige Dateien konnten nicht kopiert werden. Prüfen Sie, ob sie noch vorhanden sind und ob Sie in diesen Ordner schreiben dürfen.", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "Einige Elemente konnten nicht eingefügt werden. Prüfen Sie, ob die Quelle noch vorhanden ist und ob Sie in diesen Ordner schreiben dürfen.", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) => (n === 1 ? "1 Sitzung" : `${n} Sitzungen`), // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `Klicken, um in der Seitenleiste nur „${label}“-Sitzungen zu zeigen (erneut klicken zum Aufheben)`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `Hintergrund ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `Hintergrund-Tabs (Limit ${max}; bei Überschreitung wird der älteste inaktive Tab automatisch beendet)`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) =>
    `Hintergrund-Tab beendet: ${name} (Limit überschritten)`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) => `Browser-Fernzugriff aktiviert: ${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "Rechte: Fragen", // Perms: Ask
  "statusbar.permSkip": "Rechte: Überspringen", // Perms: Skip
  "statusbar.notifyOn": "Notify: On", // TODO translate
  "statusbar.notifyOff": "Notify: Off", // TODO translate
  "statusbar.zoomGroup": "Zoom der Oberfläche",
  "statusbar.zoomOut": "Verkleinern",
  "statusbar.zoomIn": "Vergrößern",
  "statusbar.zoomEdit": "Zoom der Oberfläche · Klicken, um einen Prozentwert einzugeben (80–200 %)",
  "statusbar.zoomInput": "Zoom der Oberfläche in Prozent, 80 bis 200",
  "statusbar.permTooltip":
    "Berechtigungsmodus dieser Sitzung · zum Ändern klicken (nur diese Sitzung)", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "Berechtigungen dieser Sitzung", // This session's permissions
  "statusbar.permOptAsk": "Jedes Mal fragen (Standard)", // Ask each time (default)
  "statusbar.permScopeHint":
    "Gilt nur für diese Sitzung. Für globale Standardwerte gehen Sie zu Einstellungen ▸ Agenten.", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "Berechtigung geändert. Die Sitzung muss neu gestartet werden, damit dies wirkt. Der Neustart setzt das aktuelle Gespräch fort, unterbricht aber laufende Aufgaben. Jetzt neu starten?", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "Jetzt neu starten", // Restart now
  "statusbar.permRestartLater": "Später", // Later
  "statusbar.permScopeTitle": "Anwenden auf?", // Apply to?
  "statusbar.permScopeSession": "Nur diese Sitzung", // This session only
  "statusbar.permScopeGlobal": "Globaler Standard", // Global default
  "statusbar.permScopeGlobalHint":
    "Gilt jetzt für diese Sitzung und wird zum Standard für künftige neue Sitzungen dieser Art (mit Einstellungen synchronisiert).", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ Arbeitet…", // ⏳ Working…
  "notify.asking": "❓ Ihre Bestätigung ist nötig", // ❓ Needs your confirmation
  "notify.waiting": "✅ Geantwortet", // ✅ Replied
  "store.subtask": "Teilaufgabe", // Subtask
  "store.splitPane": "Teilung", // Split
  "export.failedTitle": "Sitzungsexport fehlgeschlagen", // Failed to export session
  "export.contextSuffix": "Kontext", // context

  // ── Error panel ──
  "err.renderTitle": "Renderfehler", // Rendering Error
  "err.renderDesc":
    "Ein unerwarteter Fehler ist aufgetreten. Die folgenden Informationen helfen bei der Fehlersuche.", // An unexpected error occurred…
  "err.reload": "Neu laden", // Reload
  "err.uncaughtTitle": "Nicht abgefangener Fehler", // Uncaught Error
  "err.uncaughtDesc": "Die folgenden Informationen helfen bei der Fehlersuche.", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser":
    "Wiedergabe von Aufzeichnungen wird im Browser noch nicht unterstützt", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) =>
    `Bild-Upload fehlgeschlagen (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "Anzeigen",
  "login.hidePassword": "Ausblenden",
  "login.passwordSaveFailed": "Die Verbindung steht, aber das Passwort konnte nicht auf diesem Gerät gespeichert werden. Bitte erneut versuchen.",
  "login.connecting": "Verbinde…", // Connecting…
  "login.remoteAccess": "Fernzugriff", // Remote Access
  "login.desc":
    "Geben Sie das Zugangspasswort ein, um sich mit diesem Terminal zu verbinden.", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "Zugangspasswort", // Access password
  "login.connect": "Verbinden", // Connect
  "login.wrongPassword": "Falsches Passwort", // Wrong password
  "login.rateLimited":
    "Zu viele Versuche. Bitte eine Minute warten und erneut versuchen.", // Too many attempts. Please wait a minute and try again.
  "login.failed": "Anmeldung fehlgeschlagen, bitte erneut versuchen", // Login failed, please try again
  "login.pairingRequired":
    "Dieser Server erfordert einen Kopplungslink. Öffnen Sie den im Fernzugriff-Bereich der Desktop-App erzeugten Link.", // This server requires a pairing link
  "login.authFailed":
    "Authentifizierung fehlgeschlagen. Prüfen Sie das Zugangspasswort, oder öffnen Sie einen neuen Kopplungslink, falls der Link neu erstellt wurde.", // Authentication failed, check password or use a new pairing link
  "dir.title": "Projektverzeichnis wählen", // Choose Project Directory
  "dir.up": "Eine Ebene nach oben", // Up one level
  "dir.newFolder": "Neuer Ordner", // New Folder
  "dir.newFolderPlaceholder": "Ordnername", // Folder name
  "dir.empty": "(leerer Ordner)", // (empty folder)
  "dir.noMatch": "Keine passenden Elemente", // No matching items
  "dir.showHidden": "Versteckte Elemente anzeigen", // Show hidden items
  "dir.importing": "Importiere…", // Importing…
  "dir.choose": "Auswählen", // Choose
  "dir.back": "Zurück", // Back
  "dir.forward": "Vorwärts", // Forward
  "dir.editPath": "Pfad eingeben", // Type a Path
  "dir.pathLabel": "Ordnerpfad", // Folder path
  "dir.filter": "Filtern", // Filter
  "dir.places": "Orte", // Places
  "dir.sectionLocations": "Speicherorte", // Locations
  "dir.sectionDrives": "Dieser PC", // This PC
  "dir.sectionProjects": "Projekte", // Projects
  "dir.sectionRecent": "Zuletzt verwendet", // Recent
  "dir.placeHome": "Benutzerordner", // Home
  "dir.placeComputer": "Computer", // Computer
  "dir.placeFileSystem": "Dateisystem", // File System
  "dir.cantOpen": "Dieser Ordner kann nicht geöffnet werden.", // This folder cannot be opened.
  "dir.backTo": (path: string) => `Zurück zu ${path}`, // Back to ${path}
  "dir.goHome": "Zum Benutzerordner", // Go to Home
  "dir.folder": "Ordner", // Folder
  "location.label": "Speicherort", // Location
  "location.browse": "Durchsuchen…", // Browse…
  "location.pickerTitle": "Speicherort wählen", // Choose Location
  "location.ready": "Hier wird ein neuer Ordner erstellt.", // A new folder will be created here.
  "location.checking": "Wird geprüft…", // Checking…
  "location.missing": (path: string) => `${path} existiert nicht oder kann nicht geöffnet werden.`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "Geben Sie einen vollständigen Pfad ein.", // Enter a full path.
  "location.exists": "Eine Datei oder ein Ordner mit diesem Namen ist bereits vorhanden.", // A file or folder with this name already exists.
  "dir.go": "Öffnen", // Go
  "dir.pathPending": "Drücken Sie die Eingabetaste oder klicken Sie auf „Öffnen“, um diesen Pfad zu öffnen.", // Press Enter or Go to open this path.
  "dir.selectedFolder": "Ausgewählter Ordner", // Selected folder
  "dir.openFolder": "Ordner öffnen", // Open Folder
  "location.local": "Lokal", // Local
  "location.server": "Server", // Server
  "location.host": "Unbekannter Host", // Unknown host
  "location.unknownOs": "Unbekanntes System", // Unknown system
  "location.hostUnavailable": "Hostinformationen sind nicht verfügbar.", // Host information is unavailable.
  "location.invalidName": "Dieser Name kann nicht verwendet werden.", // This name cannot be used.
  "location.validationFailed": "Dieser Speicherort konnte nicht geprüft werden.", // This location could not be checked.
  "location.enterTarget": "Geben Sie einen Speicherort und einen Namen ein.", // Enter a location and a name.
  "location.createTo": "Erstellen in", // Create at
  "clone.destination": "Klonen nach", // Clone to
  "clone.ready": "Bereit zum Klonen", // Ready to clone
  "clone.defaultBranch": "Standard-Branch", // Default branch
  "createProject.createdRetry": "Der Ordner wurde erstellt, aber das Projekt konnte nicht importiert werden.", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "Erneut importieren", // Retry Import
  "doc.saveTo": "Speichern in", // Save to
  "doc.saveAsReopen": "Öffnen Sie „Speichern unter“ erneut im Dokument, um zu speichern.", // Open Save As again from the document to save it.
  "clone.cancelClone": "Klonen abbrechen", // Cancel Clone
  "conn.reconnecting": "Verbindung getrennt, verbinde erneut…", // Connection lost, reconnecting…
  "conn.reconnectNow": "Jetzt neu verbinden", // Reconnect now
  "conn.retrying": "Verbinde erneut…", // Reconnecting…
  "conn.sshReconnecting":
    "SSH-Verbindung unterbrochen, Tunnel wird neu aufgebaut…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown":
    "SSH-Verbindung getrennt — zum erneuten Versuch „Jetzt neu verbinden“ drücken", // SSH link is down — press Reconnect now to try again
  "reqerr.title": "Anfrage fehlgeschlagen", // Request failed
  "reqerr.dismiss": "Schließen", // Dismiss
  // ── Error Log panel ──
  "errlog.title": "Fehlerprotokoll", // Error Log
  "errlog.empty": "Keine Fehler aufgezeichnet.", // No errors recorded.
  "errlog.copyAll": "Alle kopieren", // Copy all
  "errlog.clear": "Löschen", // Clear
  "errlog.close": "Schließen", // Close

  // ── Mobile ──
  "agentPicker.title": "Neue Agentensitzung",
  "agentPicker.search": "Agenten und Vorlagen suchen",
  "agentPicker.sibling": "Gleiche Ebene",
  "agentPicker.child": "Untergeordnete Sitzung",
  "agentPicker.targetSibling": (session: string, location: string) => `Auf derselben Ebene wie „${session}“ in ${location} erstellen.`,
  "agentPicker.targetChild": (session: string, location: string) => `Unter „${session}“ in ${location} erstellen.`,
  "agentPicker.targetProject": (project: string) => `In ${project} erstellen.`,
  "agentPicker.noProject": "Wählen oder öffnen Sie ein Projekt, um eine Agentensitzung zu erstellen.",
  "agentPicker.selectProject": "Projekt auswählen",
  "agentPicker.recent": "Zuletzt verwendet",
  "agentPicker.noResults": (query: string) => `Keine Agenten oder Vorlagen für „${query}“ gefunden.`,
  "agentPicker.loadFailed": "Agenten und Vorlagen konnten nicht geladen werden. Bitte versuchen Sie es erneut.",
  "agentPicker.placementHint": "Im Suchfeld: Tab wechselt die Ebene; ↑/↓ wählt aus; Enter erstellt. Esc schließt.",
  "agentPicker.invalidTarget": "Die ausgewählte Gruppe oder übergeordnete Sitzung ist nicht mehr verfügbar. Wählen Sie das Projekt erneut aus.",
  "agentPicker.creating": "Wird erstellt…",
  "mobile.backConnections": "Zurück zu den Verbindungen",
  "mobile.loadSlow": "Das Laden dauert länger als erwartet. Sie können es erneut versuchen oder zu Ihren Verbindungen zurückkehren.",
  "mobile.connectionUnavailable": "Verbindung nicht verfügbar",
  "mobile.pushTitle": "Aufgabenbenachrichtigungen",
  "mobile.pushHint": "Benachrichtigungen zeigen den Sitzungsnamen und eine kurze Antwortvorschau – auch im Hintergrund oder bei gesperrtem Bildschirm. Dieser Text wird an velaterm.com und den Push-Dienst übermittelt. Verbindungspasswörter und private SSH-Schlüssel werden nicht gesendet.",
  "mobile.pushEnable": "Benachrichtigungen aktivieren",
  "mobile.pushDisable": "Benachrichtigungen deaktivieren",
  "mobile.pushTest": "Testbenachrichtigung senden",
  "mobile.pushTestSent": "Die Testbenachrichtigung wurde eingereiht. Prüfen Sie die Mitteilungszentrale des Systems.",
  "mobile.pushDisabled": "Hintergrundbenachrichtigungen sind deaktiviert.",
  "mobile.pushEnabled": "Hintergrundbenachrichtigungen sind aktiviert.",
  "mobile.pushNotConfigured": "Für diesen Build ist kein Push-Dienst konfiguriert.",
  "mobile.pushDenied": "Erlauben Sie Benachrichtigungen in den Systemeinstellungen.",
  "mobile.pushRegistrationFailed": "Die Geräteregistrierung ist fehlgeschlagen. Bitte versuchen Sie es erneut.",
  "mobile.pushRelayUnavailable": "Der Weiterleitungsdienst für Benachrichtigungen ist nicht verfügbar. Bitte versuchen Sie es erneut.",
  "mobile.pushHostUnavailable": "Auf dem entfernten Host sind Hintergrundbenachrichtigungen noch nicht aktiviert. Aktualisieren Sie den Host und stellen Sie die Verbindung erneut her.",
  "mobile.pushDisclosure": "Für Hintergrundbenachrichtigungen werden Getui und der Push-Dienst des Geräteherstellers verwendet. Zur Zustellung verarbeiten sie Gerätekennungen, Netzwerkinformationen, Sitzungsnamen und kurze Antwortvorschauen. Verbindungspasswörter und private SSH-Schlüssel werden nicht gesendet.",
  "mobile.pushConnectHint": "Öffnen Sie nach der Aktivierung jede gewünschte Verbindung einmal, um Benachrichtigungen zu abonnieren.",
  "mobile.pushTarget": "Verbindung für den Test",
  "mobile.copyConnection": "Kopieren und bearbeiten",
  "mobile.copyConnectionHint": "Bearbeiten Sie die Einstellungen auf Grundlage dieser Verbindung. Gespeicherte Zugangsdaten werden sicher übernommen. Die ursprüngliche Verbindung bleibt unverändert; bei identischen Einstellungen wird die vorhandene Verbindung beibehalten.",
  "mobile.copyConnectionReused": "Diese Einstellungen sind bereits gespeichert. Die vorhandene Verbindung wurde beibehalten.",
  "mobile.inputOptions": "Nachrichtenoptionen",
  "mobile.connections": "Verbindungen verwalten",
  "mobile.more": "Weitere Aktionen",
  "mobile.empty1": "Keine Sitzungen.", // No sessions.
  "mobile.noMatch": "Keine passenden Sitzungen", // No matching sessions
  "mobile.empty2":
    "Erstellen Sie eine Sitzung in der Desktop-App oder im Browser auf einem Computer. Sie erscheint hier automatisch.", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ Zurück", // ‹ Back
  "mobile.selCopy": "Kopieren", // Copy
  "mobile.selCancel": "Abbrechen", // Cancel
  "mobile.compose": "Nachricht verfassen",
  "mobile.composePlaceholder": "Nachricht an das Terminal verfassen",
  "mobile.showTranscript": "Transkript",
  "mobile.showTerminal": "Terminal",
  "mobile.newSession": "Neue Sitzung",
  "mobile.newTerminal": "Neues Terminal",
  "mobile.directInput": "Direkte Tastatureingabe",
  "mobile.workspaceTools": "Arbeitsbereich",
  "mobile.filesTab": "Dateien",
  "mobile.gitTab": "Versionskontrolle",
  "mobile.infoTab": "Sitzungsinfo",
  "mobile.switchServer": "Verbindungen",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "SSH-Verbindung wird aufgebaut…", // Connecting over SSH…
  "mobile.phaseConfirming": "Host-Fingerabdruck bestätigen", // Confirm the host fingerprint
  "mobile.phasePreparing": "Remote-Dienst wird geprüft oder vorbereitet…", // Checking or preparing the remote service…
  "mobile.phaseForwarding": "SSH-Tunnel wird aufgebaut…", // Opening the SSH tunnel…
  "mobile.phaseReady": "Verbunden", // Connected
  "mobile.phaseDisconnected": "Verbindung getrennt", // Disconnected
  "mobile.phaseError": "Verbindung fehlgeschlagen", // Connection failed
  "mobile.accountAndLogin": "Konto und Anmeldung", // Account and sign-in
  "mobile.connectionService": "Verbindungsdienst nicht verfügbar", // Connection service unavailable
  "mobile.nativeOnly": "Verbindungen sind nur in der iOS- oder Android-App möglich. Der Browser dient lediglich der Vorschau der Oberfläche.", // Connecting is only available in the iOS or Android app. The browser is only for previewing the interface.
  "mobile.managedRemotely": "Projekte und Sitzungen werden vom Remote-Dienst verwaltet.", // Projects and sessions are managed by the remote service.
  "mobile.buildInfo": (version: string, time: string) => `App v${version} · Build vom ${time}`,
  "mobile.myDevices": "Meine Geräte", // My devices
  "mobile.account": "Konto", // Account
  "mobile.signedInHint": "Angemeldet. Sie können die Arbeitsbereiche, Projekte und Sitzungen anzeigen, die Geräte dieses Kontos freigeben.", // Signed in. You can view the workspaces, projects, and sessions shared by devices on this account.
  "mobile.manageAccount": "Konto verwalten", // Manage account
  "mobile.signOut": "Abmelden", // Sign out
  "mobile.viewMyDevices": "Meine Geräte anzeigen", // View my devices
  "mobile.noDevices": "Mit diesem Konto ist noch kein Gerät angemeldet.", // No devices are signed in to this account yet.
  "mobile.online": "Online", // Online
  "mobile.offline": "Offline", // Offline
  "mobile.deviceNotSharing": "Dieses Gerät gibt noch keine Inhalte frei.", // The device is not sharing anything yet.
  "mobile.scopeMachine": "Gesamter Arbeitsbereich", // Entire workspace
  "mobile.scopeProject": "Projekt", // Project
  "mobile.scopeSession": "Sitzung", // Session
  "mobile.sharingNotReady": "Die freigegebenen Inhalte sind noch nicht bereit. Prüfen Sie die Freigabeeinstellungen auf dem betreffenden Gerät.", // Shared content is not ready yet. Check the sharing settings on that device.
  "mobile.deviceOffline": "Das Gerät ist offline. Öffnen Sie VelaTerm auf diesem Gerät und lassen Sie es mit dem Netzwerk verbunden.", // The device is offline. Open VelaTerm on that device and keep it connected to the network.
  "mobile.viewShared": "Freigegebene Inhalte anzeigen →", // View shared content →
  "mobile.devicesUnavailable": "Die Geräteliste konnte nicht geladen werden. Bitte versuchen Sie es erneut.", // Could not load the device list. Please try again.
  "mobile.accountUnavailable": "Der Kontostatus konnte nicht geladen werden. Prüfen Sie Ihre Netzwerkverbindung und versuchen Sie es erneut.", // Could not load the account status. Check your network and try again.
  "mobile.signInTitle": "Bei VelaTerm anmelden", // Sign in to VelaTerm
  "mobile.signInHint": "Melden Sie sich mit E-Mail und Passwort oder einem Drittanbieter-Konto an, um Ihre Geräte und freigegebenen Inhalte zu sehen.", // Sign in with your email and password or a third-party account to see your devices and shared content.
  "mobile.signIn": "Anmelden", // Sign in
  "mobile.checkSignIn": "Anmeldestatus prüfen", // Check sign-in status
  "mobile.waitingSignIn": "Warten auf Anmeldebestätigung…", // Waiting for sign-in confirmation…
  "mobile.workspaceTitle": "Ihr Arbeitsbereich", // Your workspace
  "mobile.workspaceHint": "Verbinden Sie sich mit einem Remote-Host und setzen Sie Ihre Arbeit fort.", // Connect to a remote host and pick up where you left off.
  "mobile.newSsh": "+ SSH-Verbindung", // + SSH connection
  "mobile.newUrl": "+ URL-Verbindung", // + URL connection
  "mobile.scanToConnect": "QR-Code zum Verbinden scannen", // Scan QR code to connect
  "mobile.noConnections": "Noch keine Verbindungen gespeichert. Fügen Sie eine SSH- oder URL-Verbindung hinzu oder öffnen Sie „Meine Geräte“, um Inhalte zu sehen, die Geräte Ihres Kontos freigeben.", // No saved connections yet. Add an SSH or URL connection, or open My devices to see content shared by devices on your account.
  "mobile.tapToConnect": "Zum Verbinden antippen →", // Tap to connect →
  "mobile.webPasswordSaved": "Zugangspasswort gespeichert", // Access password saved
  "mobile.deleteConnectionTitle": "Verbindung löschen", // Delete connection
  "mobile.deleteConnectionConfirm": (name: string) => `„${name}“ und die zugehörigen gespeicherten Zugangsdaten löschen? Remote-Projekte werden nicht gelöscht.`,
  "mobile.connectionMissing": "Verbindung nicht gefunden", // Connection not found
  "mobile.editConnection": "Verbindung bearbeiten", // Edit connection
  "mobile.addSshHost": "SSH-Verbindung hinzufügen", // Add SSH connection
  "mobile.addUrlConnection": "URL-Verbindung hinzufügen", // Add URL connection
  "mobile.connectionName": "Verbindungsname", // Connection name
  "mobile.serviceUrl": "Dienstadresse", // Service address
  "mobile.scanToFill": "Per QR-Code ausfüllen", // Fill in from QR code
  "mobile.openingCamera": "Kamera wird geöffnet…", // Opening the camera…
  "mobile.scanCancelled": "Scan abgebrochen", // Scan cancelled
  "mobile.scanDone": "Dienstadresse erkannt. Prüfen Sie die Adresse, speichern Sie die Verbindung und stellen Sie sie her.", // Service address detected. Check it, then save and connect.
  "mobile.scanNativeOnly": "Das Scannen von QR-Codes ist nur in der iOS- oder Android-App möglich.", // QR scanning is only available in the iOS or Android app.
  "mobile.webPasswordOptional": "Zugangspasswort (optional)", // Access password (optional)
  "mobile.keepPassword": "Leer lassen, um das aktuelle Passwort beizubehalten", // Leave empty to keep the current password
  "mobile.webPasswordLater": "Sie können es auch nach dem Verbinden eingeben", // You can also enter it after connecting
  "mobile.webPasswordSavedHint": "Das Zugangspasswort ist gespeichert und wird beim erneuten Verbinden automatisch verwendet. Wenn Sie das Feld leer lassen, bleibt das gespeicherte Passwort erhalten.", // The access password is saved and used automatically when you reconnect. Leaving the field empty keeps the saved password.
  "mobile.webPasswordStorageHint": "Das Passwort wird im sicheren Speicher des Smartphones abgelegt. Sie können es auch speichern lassen, wenn Sie es nach dem Verbinden eingeben.", // The password is kept in the phone’s secure storage. You can also choose to remember it when you enter it after connecting.
  "mobile.sshHost": "SSH-Host", // SSH host
  "mobile.sshHostPlaceholder": "Hostname oder IP-Adresse", // Hostname or IP address
  "mobile.sshPort": "SSH-Port", // SSH port
  "mobile.username": "Benutzername", // Username
  "mobile.authMethod": "Authentifizierung", // Authentication
  "mobile.authPassword": "Passwort", // Password
  "mobile.authKeyAndroid": "Privater Schlüssel (OpenSSH Ed25519 / RSA)", // Private key (OpenSSH Ed25519 / RSA)
  "mobile.authKey": "Privater Schlüssel (OpenSSH Ed25519)", // Private key (OpenSSH Ed25519)
  "mobile.sshPassword": "SSH-Passwort", // SSH password
  "mobile.privateKey": "Privater Schlüssel", // Private key
  "mobile.keepPrivateKey": "Leer lassen, um den gespeicherten privaten Schlüssel beizubehalten", // Leave empty to keep the saved private key
  "mobile.pastePrivateKey": "Privaten OpenSSH-Schlüssel einfügen", // Paste an OpenSSH private key
  "mobile.passphraseOptional": "Schlüssel-Passphrase (optional)", // Key passphrase (optional)
  "mobile.keepPassphrase": "Leer lassen, um die aktuelle Passphrase beizubehalten", // Leave empty to keep the current passphrase
  "mobile.sshSecretSavedHint": "Die SSH-Zugangsdaten sind im sicheren Speicher des Smartphones abgelegt. Lassen Sie die Felder beim Bearbeiten leer, um sie beizubehalten.", // SSH credentials are kept in the phone’s secure storage. Leave the fields empty while editing to keep them.
  "mobile.remoteService": "Remote-Dienst", // Remote service
  "mobile.serviceAuto": "VelaTerm-Dienst automatisch suchen", // Find the VelaTerm service automatically
  "mobile.serviceManual": "Port eines vorhandenen Dienstes verwenden", // Use an existing service port
  "mobile.remotePort": "Loopback-HTTP-Port des Remote-Dienstes", // Remote loopback HTTP port
  "mobile.webPasswordAutoHint": "Das Zugangspasswort ist gespeichert und wird beim erneuten Verbinden automatisch verwendet.", // The access password is saved and used automatically when you reconnect.
  "mobile.prepareService": "VelaTerm-Dienst herunterladen und starten, wenn keiner verfügbar ist", // Download and start the VelaTerm service when none is available
  "mobile.prepareServiceHint": "Die automatische Vorbereitung legt ein signaturgeprüftes Programm sowie Konfiguration und Protokolldateien unter ~/.velaterm/ auf dem Remote-Host ab und lässt den Dienst weiterlaufen. Dafür sind Python 3 und OpenSSL mit Ed25519-Unterstützung erforderlich. Wenn Sie einen vorhandenen Dienst verwenden oder dessen Port angeben, benötigen Sie diese Werkzeuge nicht.", // Automatic preparation writes a signature-verified binary, configuration, and logs to ~/.velaterm/ on the remote host and keeps the service running. It needs Python 3 and an OpenSSL with Ed25519 support; reusing an existing service or specifying its port does not.
  "mobile.saveConnection": "Verbindung speichern", // Save connection
  "mobile.saveAndConnect": "Speichern und verbinden", // Save and connect
  "mobile.loginOpening": "Anmeldeseite wird im Browser geöffnet…", // Opening the sign-in page in your browser…
  "mobile.loginFinishInBrowser": "Schließen Sie die Anmeldung im Browserfenster ab und kehren Sie dann zur App zurück.", // Complete the sign-in in the browser window, then return to the app.
  "mobile.loginChecking": "Anmeldestatus wird geprüft…", // Checking sign-in status…
  "mobile.loginSuccess": "Angemeldet.", // Signed in.
  "mobile.loginWaiting": "Warten auf die Anmeldebestätigung. Konto und Geräteliste werden nach erfolgreicher Anmeldung automatisch aktualisiert.", // Waiting for sign-in confirmation. Your account and device list update automatically once sign-in completes.
  "mobile.loginExpired": "Die Anmeldeanfrage ist abgelaufen. Bitte melden Sie sich erneut an.", // The sign-in request has expired. Please sign in again.
  "mobile.loginRetrying": "Der Kontodienst ist vorübergehend nicht erreichbar. Die Verbindung wird erneut versucht. Sie müssen sich nicht erneut anmelden.", // The account service is temporarily unreachable. Retrying. You do not need to sign in again.

  // ── Other shared components ──
  "splitter.dragToResize": "Zum Anpassen ziehen", // Drag to resize
  "transport.wsDisconnected": "WebSocket getrennt", // WebSocket disconnected
  "transport.wsConnectFailed": "WebSocket-Verbindung fehlgeschlagen", // WebSocket connection failed
  "transport.cmdFailed": "Befehl fehlgeschlagen", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `Befehl für Remote-Clients nicht verfügbar: ${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `Einstellungsschlüssel für Remote-Clients nicht schreibbar: ${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `Remote-Clients können nicht auf Dateien im App-Datenverzeichnis zugreifen: ${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe（WYSIWYG-Editor）──
  "crepe.placeholder": "Text eingeben oder / für das Einfügemenü drücken", // Type text, or press / for the insert menu
  "crepe.textGroup": "Text", // Text
  "crepe.paragraph": "Text", // Text
  "crepe.h1": "Überschrift 1", // Heading 1
  "crepe.h2": "Überschrift 2", // Heading 2
  "crepe.h3": "Überschrift 3", // Heading 3
  "crepe.h4": "Überschrift 4", // Heading 4
  "crepe.h5": "Überschrift 5", // Heading 5
  "crepe.h6": "Überschrift 6", // Heading 6
  "crepe.quote": "Zitat", // Quote
  "crepe.divider": "Trennlinie", // Divider
  "crepe.listGroup": "Liste", // List
  "crepe.bulletList": "Aufzählung", // Bullet List
  "crepe.orderedList": "Nummerierte Liste", // Ordered List
  "crepe.taskList": "Aufgabenliste", // Task List
  "crepe.advancedGroup": "Einfügen", // Insert
  "crepe.image": "Bild", // Image
  "crepe.codeBlock": "Codeblock", // Code Block
  "crepe.table": "Tabelle", // Table
  "crepe.math": "Formel", // Math
  "crepe.linkPlaceholder": "Link einfügen oder eingeben…", // Paste or type a link…
  "crepe.upload": "Hochladen", // Upload
  "crepe.uploadImage": "Bild hochladen", // Upload Image
  "crepe.orPasteImageLink": "oder Bildlink einfügen", // or paste an image link
  "crepe.imageCaption": "Bildunterschrift", // Image caption
  "crepe.confirm": "Bestätigen", // Confirm
  "crepe.searchLanguage": "Sprache suchen", // Search language
  "crepe.noResult": "Keine Treffer", // No results
  "crepe.edit": "Bearbeiten", // Edit
  "crepe.collapse": "Einklappen", // Collapse
  // ── Rechtes Panel / untere Leiste ──
  "info.project": "Projekt", // Project
  "info.collection": "Sammlung", // Collection
  "panel.sessionInfo": "Sitzungsinfo", // Session info
  "panel.gitTitle": "Git-Status", // Git status
  "panel.gitProbing": "Wird geprüft…", // Checking…
  "panel.gitNotRepo": "Kein Git-Repository", // Not a Git repository
  "panel.gitBranch": "Branch", // Branch
  "panel.gitStaged": "Bereitgestellt", // Staged
  "panel.gitUnstaged": "Geändert", // Changed
  "panel.gitUntracked": "Unverfolgt", // Untracked
  "bottombar.running": "Läuft", // Running
  "bottombar.collapseTasks": "Aufgaben einklappen", // Collapse tasks
  "bottombar.expandTasks": "Aufgaben ausklappen", // Expand tasks
  "bottombar.sound": "🔔 Ton", // 🔔 Sound
  "bottombar.muted": "🔕 Stumm", // 🔕 Muted
  "bottombar.overview": "Sitzungsübersicht", // Sessions overview
  "bottombar.noSessions": "Keine Sitzungen", // No sessions
  "doc.pdfFilter": "PDF-Datei", // PDF file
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
  "updater.downloadManually": "Manuell herunterladen",
  "updater.downloadManuallyHint": "Öffnet die Downloadseite im Browser.",
  "updater.windowsNotice":
    "VelaTerm will close while the installer runs, then reopen on its own.", // TODO translate
  "updater.portableNotice":
    "Diese portable Version aktualisiert sich nicht selbst. Laden Sie die neue Version herunter und ersetzen Sie diesen Ordner damit. Ihre Einstellungen und Sitzungen bleiben erhalten.",
  "updater.installingWindows":
    "Installing… VelaTerm is about to close. The installer will finish the update and reopen it.", // TODO translate
  "statusbar.updateAvailable": (version) => `Update ${version}`, // TODO translate
  "statusbar.updateDownloading": (pct) => `Updating… ${pct}%`, // TODO translate
  "statusbar.updateInstalling": "Installing…", // TODO translate
  "statusbar.updateReady": "Restart to update", // TODO translate
  "statusbar.updateFailed": "Update failed", // TODO translate
  "statusbar.updateTooltip": "Click for details", // TODO translate
  "statusbar.skillsAvailable": "Vela Skills installieren",
  "skills.title": "Vela Skills installieren",
  "skills.subtitle": "Nach der Installation können Claude Code und Codex die folgenden VelaTerm-Funktionen in einer Konversation nutzen, etwa mit /vspawn in Claude Code oder $vspawn in Codex.",
  "skills.vspawn": "Erstellt eine Untersitzung, die eine Aufgabe bearbeitet.",
  "skills.vspawnTree": "Erstellt eine Untersitzung mit eigenem Worktree.",
  "skills.vopen": "Öffnet eine Datei oder Webseite in VelaTerm.",
  "skills.vartifact": "Zeigt visuelle Ergebnisse als live aktualisierte HTML-Seite neben der Sitzung.", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "Liest die Konversation einer anderen Sitzung.",
  "skills.vask": "Stellt eine Frage zu einer anderen Sitzung und liefert eine knappe Antwort.",
  "skills.vsearch": "Durchsucht die Konversationen aller Sitzungen.",
  "skills.vstat": "Zeigt, welche Sitzungen arbeiten oder auf eine Eingabe warten.",
  "skills.vtell": "Sendet eine Nachricht an eine andere Sitzung.",
  "skills.vkb": "Fragt CodeGraph und die Wissensbasis des Projekts ab.",
  "skills.vapp": "Lässt den Agenten VelaTerm bedienen; jede Aktion bestätigen Sie selbst.",
  "skills.settingsHint": "Sie können sie auch später unter Einstellungen > Erweitert installieren.",
  "skills.installFailed": (err) => `Installation fehlgeschlagen: ${err}`,
  "skills.dontRemind": "Nicht mehr erinnern",
  "skills.later": "Später",
  "skills.install": "Installieren",
  "skills.installing": "Wird installiert…",

  // ── Gesprächsansicht (die Agenten-Sitzung als Unterhaltung gelesen) ──
  "session.showConversation": "Gesprächsansicht",
  "session.showTerminal": "Terminalansicht",
  "session.switchTitle": "Der Wechsel der Ansicht startet den Agenten neu",
  "session.switchBody": "Der laufende Zug wird abgebrochen. Das Gespräch bleibt erhalten.",
  "session.switchBodyBackground": "Vom Agenten gestartete Hintergrundaufgaben werden möglicherweise beendet, und der Agent erfährt nicht, wann sie fertig sind. Das Gespräch bleibt erhalten.",
  "session.switchConfirm": "Wechseln",
  "session.terminalViewHint": "Klicken Sie hier, um zur Terminalansicht zurückzukehren.",
  "session.loading": "Gespräch wird gelesen…",
  "session.unavailable": "Dieses Gespräch lässt sich noch nicht lesen",
  "session.working": "Arbeitet…",
  "session.thinking": "Überlegung",
  "session.toolRunning": "läuft",
  "session.toolUnknown": "Werkzeug",
  "session.toolFailed": "Fehlgeschlagen",
  "session.toolNoDetail": "Mehr wurde nicht aufgezeichnet",
  "session.showMore": (n: number) => `${n} weitere Zeichen anzeigen`,
  "session.showLess": "Weniger anzeigen",
  "session.composerHint": "Nachricht an den Agenten · Enter sendet, Umschalt+Enter fügt eine Zeile ein",
  "session.send": "Senden",

  // ── Gesprächs-Engine (eine über Protokoll gesteuerte Sitzung) ──
  "chat.empty": "Beginnen Sie das Gespräch über das Eingabefeld unten.",
  "chat.interrupt": "Stoppen",
  "chat.interruptTooltip": "Anhalten · Esc",
  "chat.allow": "Erlauben",
  "chat.deny": "Ablehnen",
  "chat.permissionAsk": (tool: string) => `${tool} möchte ausgeführt werden`,
  "chat.exited": (code: number) => `Der Agent hat sich beendet (Code ${code})`,
  "chat.modeNextTurn": "Ab nächster Runde",
  "chat.modePendingHint": (current: string, next: string) =>
    `Aktuelle Berechtigungen: ${current}. ${next} gilt ab der nächsten Runde; die aktuelle Runde wird unverändert fortgesetzt.`,
  "chat.modeTooltip": "Berechtigungsmodus",
  "chat.collaborationModeTooltip": "Zusammenarbeitsmodus",
  "chat.collaborationMode.default": "Standard",
  "chat.collaborationMode.defaultHint":
    "Arbeitet direkt und fragt nur, wenn eine Entscheidung erforderlich ist",
  "chat.collaborationMode.plan": "Planung",
  "chat.collaborationMode.planHint":
    "Analysiert die Aufgabe und erstellt einen Plan; Fragen können als interaktive Karten erscheinen",
  "chat.moreOptions": "Mehr",
  "chat.modelTooltip": "Modell",
  "chat.keepChoice": "Als Standard",
  "chat.keepChoiceFor": (model) => `Als Standard für ${model}`,
  "chat.followModelDefault": (agent: string) => `${agent}-Standard verwenden`,
  "chat.followModelDefaultHint": "Verwendet das in der Agentenkonfiguration festgelegte Modell.",
  "chat.savedModelDefault": "App-Standard",
  "chat.catalogWebsite": "Modellkatalog der Website",
  "chat.catalogCache": "Gespeicherter Modellkatalog",
  "chat.catalogBundled": "Mitgelieferter Modellkatalog",
  "chat.catalogChecked": (time: string) => `Zuletzt geprüft: ${time}`,
  "chat.catalogFailed": "Aktualisierung fehlgeschlagen. Der bisherige Katalog bleibt verfügbar.",
  "chat.catalogRefresh": "Aktualisieren",
  "chat.modelsCliOutdated": "Diese Version von Claude Code kann ihre Modelle nicht auflisten. Aktualisieren Sie Claude Code, um alle verfügbaren Modelle zu sehen.",
  "chat.modelsLoadFailed": "Die Modellliste konnte nicht geladen werden.",
  "chat.modelsEmpty": "Keine Modelle verfügbar.",
  "chat.modelDefault": "Standardmodell",
  "chat.mode.default": "Immer fragen",
  "chat.mode.agentDefault": "Agent-Standard",
  "chat.mode.acceptEdits": "Änderungen annehmen",
  "chat.mode.plan": "Planmodus",
  "chat.permissionRestart.unconfirmed": "Die Verbindung wurde unterbrochen. Die Berechtigungsänderung konnte nicht bestätigt werden. Stellen Sie die Verbindung wieder her, um die aktuellen Sitzungsberechtigungen zu prüfen.",
  "permission.stateUnavailable": "Berechtigungsstatus nicht verfügbar",
  "permission.currentUnknown": "Aktuelle Berechtigungen unbestätigt",
  "permission.notRunning": "Nicht gestartet",
  "permission.applied": "Angewendet",
  "permission.nextTurn": "Gilt ab der nächsten Nachricht",
  "permission.restart": "Gilt nach dem Neustart dieser Sitzung",
  "permission.nextStart": "Beim nächsten Start",
  "permission.defaultHint": "Standardberechtigung für neu erstellte Sitzungen. Bestehende Sitzungen behalten ihre eigenen Berechtigungseinstellungen.",
  "chat.permissionRestart.title": "Neu starten und Bestätigungen überspringen?",
  "chat.permissionRestart.body": "Claude muss neu gestartet werden, um Bestätigungen zu überspringen. Die aktuelle Antwort wird unterbrochen, der Gesprächsverlauf bleibt erhalten. Nach erfolgreicher Umstellung werden keine Berechtigungen mehr abgefragt.",
  "chat.permissionRestart.confirm": "Neu starten und anwenden",
  "chat.permissionRestart.busy": "Neustart läuft…",
  "chat.permissionRestart.failed": (detail: string) => "Die Berechtigung konnte nicht geändert werden. Der bisherige Modus bleibt erhalten. " + detail,
  "chat.permissionRestart.tasks": "Verarbeiten oder entfernen Sie zuerst die Nachrichten in der Warteschlange und beenden Sie die Hintergrundaufgaben.",
  "chat.permissionRestart.stale": "Der Sitzungsprozess hat sich geändert. Wählen Sie „Ohne Nachfrage“ erneut aus.",
  "chat.permissionRestart.noHistory": "Das Gespräch kann noch nicht fortgesetzt werden. Warten Sie, bis die Initialisierung abgeschlossen ist, und versuchen Sie es erneut.",
  "chat.mode.bypassPermissions": "Ohne Nachfrage",
  "chat.mode.readOnly": "Schreibgeschützt",
  "chat.mode.fullAccess": "Vollzugriff",
  "chat.placeholder": "Nachricht an den Agenten, oder /Befehle, /Skills und @Dateien nutzen",
  "chat.command.clearDescription": "Diese Sitzung archivieren und eine neue Unterhaltung beginnen",
  "chat.command.resumeDescription": "Eine frühere Claude-Unterhaltung in diesem Verzeichnis fortsetzen",
  "chat.resume.title": "Frühere Claude-Unterhaltung fortsetzen",
  "chat.resume.searchPlaceholder": "Nach Titel oder Unterhaltungs-ID filtern…",
  "chat.resume.empty": "Für dieses Verzeichnis wurden keine früheren Claude-Unterhaltungen gefunden.",
  "chat.resume.current": "Aktuell",
  "chat.resume.resuming": "Wird fortgesetzt…",
  "chat.command.renameDescription": "Diesen Sitzungs-Tab umbenennen",
  "chat.command.renameHint": "<neuer Name>",
  "chat.command.renameEmpty": "Geben Sie nach /rename einen neuen Namen an.",
  "chat.command.colorDescription": "Diesen Sitzungs-Tab farblich einfärben (default zum Zurücksetzen)",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "Wählen Sie eine der folgenden Farben: red, blue, green, yellow, purple, orange, pink, cyan oder default.",
  "chat.command.rewindDescription": "Auswählen, was ab der letzten Benutzernachricht zurückgesetzt wird",
  "chat.command.rewindUnavailable":
    "Zum Zurücksetzen muss eine Benutzernachricht abgeschlossen sein; außerdem dürfen keine Runde, Nachrichten oder Berechtigungsanfragen offen sein.",
  "chat.effortTooltip": "Denkaufwand",
  "chat.effortDefault": "Denken",
  "chat.effort.auto": "Automatisch",
  "chat.effort.low": "Niedrig",
  "chat.effort.medium": "Mittel",
  "chat.effort.high": "Hoch",
  "chat.effort.xhigh": "Sehr hoch",
  "chat.effort.max": "Maximal",
  "chat.effort.ultra": "Extrem",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "Agent",
  "chat.effort.minimal": "Minimal",
  "chat.filterPlaceholder": "Filtern",
  "chat.placeholderOpencode": "Nachricht an den Agenten; /Befehle und @Dateien möglich, mit ! wird ein Shell-Befehl ausgeführt",
  "chat.command.compactDescription": "Die Unterhaltung zusammenfassen, um Kontext freizugeben",
  "chat.command.undoDescription": "Die letzte Nachricht und die dadurch geänderten Dateien zurücknehmen",
  "chat.command.redoDescription": "Das zuletzt Zurückgenommene wiederherstellen",
  "chat.command.shareDescription": "Einen Link zum Teilen dieser Unterhaltung erstellen",
  "chat.command.unshareDescription": "Diese Unterhaltung nicht mehr teilen",
  "chat.mode.auto": "Automatik",

  // ── Eine Frage des Agenten, als Formular beantwortet ──
  "chat.question.heading": "Der Agent hat eine Frage",
  "chat.question.submit": "Absenden",
  "chat.question.next": "Weiter",
  "chat.question.dismiss": "Verwerfen",
  "chat.question.skip": "Überspringen",
  "chat.question.answerPlaceholder": "Antwort eingeben",
  "chat.question.otherPlaceholder": "Andere Antwort",
  "chat.question.answeredHeading": (n: number) =>
    n === 1 ? "1 Frage beantwortet" : `${n} Fragen beantwortet`,
  "chat.question.blankAnswer": "Leer gelassen",

  // ── Ein Plan wartet auf Freigabe ──
  "chat.plan.heading": "Plan wartet auf Freigabe",
  "chat.plan.tab": "Plan",
  "chat.plan.openTab": "In Tab öffnen",
  "chat.plan.implement": "Freigeben und ausführen",
  "chat.plan.reject": "Ablehnen",

  "chat.delegatedPermission.fromExecutor": (name: string) =>
    `Ausführungssitzung „${name}“ fordert Ausführungsberechtigung an`,
  "chat.delegatedPermission.fromReviewer": (name: string) =>
    `Prüfsitzung „${name}“ fordert Ausführungsberechtigung an`,
  "chat.delegatedPermission.openExecutor": "Ausführungssitzung öffnen",
  "chat.delegatedPermission.openReviewer": "Prüfsitzung öffnen",
  "chat.delegatedPermission.ruleScope": (name: string) =>
    `Dauerhafte Freigaberegeln gelten nur für die Sitzung „${name}“.`,
  "chat.orchestratedExecutorNotice":
    "Diese Ausführungssitzung wird zentral über die Leitungssitzung gesteuert. Senden Sie Anweisungen oder Bestätigungen in der Leitungssitzung.",
  "chat.goToPlanningSession": "Zur Leitungssitzung wechseln",
  "chat.unlockExecutorInput": "Eingabe vorübergehend entsperren",
  "chat.orchestratedExecutorUnlockedHint":
    "Die Eingabe wurde vorübergehend zur Fehlersuche entsperrt. Senden Sie reguläre Anweisungen in der Leitungssitzung.",
  "chat.backToPlanningSession": "Zurück zur Leitungssitzung",
  "chat.lockExecutorInput": "Eingabe sperren",

  // ── Nachrichten, die während der Arbeit getippt wurden ──
  "chat.placeholderBusy": "Nachricht eingeben; sie wird gesendet, sobald dieser Durchlauf endet",
  "chat.queueTooltip": (combo: string) => `Wird gesendet, sobald dieser Durchlauf endet · ${combo} sendet sofort`,
  "chat.queue.pending": "Ausstehende Nachrichten",
  "chat.queue.view": "Vollständige Nachricht anzeigen",
  "chat.queue.edit": "Bearbeiten",
  "chat.queue.remove": "Entfernen",

  // ── Bilder, die in das Eingabefeld eingefügt oder gezogen wurden ──
  "chat.attach.remove": "Dieses Bild entfernen",
  "chat.attach.tooMany": (max: number) => `Eine Nachricht kann bis zu ${max} Bilder enthalten`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name} überschreitet ${mb} MB und wurde nicht angehängt`,
  "chat.attach.unreadable": (name: string) => `${name} konnte nicht gelesen werden`,
  // ── Shell-Modus: `!` fuehrt einen Befehl in der Shell der Sitzung aus ──
  "chat.findings.count": (n: number) => (n === 1 ? "1 Problem gefunden" : `${n} Probleme gefunden`),
  "chat.findings.none": "Keine Probleme gefunden",
  "chat.shell.title": "Shell-Befehl",
  "chat.shell.running": "Läuft…",
  "chat.shell.cancel": "Abbrechen",
  "chat.shell.cancelled": "Abgebrochen",
  "chat.shell.exitCode": (code: number) => `Exit-Code ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "Frühere Ausgaben wurden abgeschnitten. Nur die neuesten Ausgaben bleiben erhalten.",
  "chat.shell.outputIncomplete": "Die Erfassung endete, bevor alle Ausgabeströme geschlossen waren. Die Ausgabe ist möglicherweise unvollständig.",
  "chat.shell.emptyCommand": "Geben Sie nach ! einen Befehl ein, um ihn in der Shell auszuführen.",
  "chat.shell.noImages": "Shell-Befehle können keine Bilder enthalten. Entfernen Sie den Anhang oder senden Sie ihn als Nachricht.",
  "chat.shell.alreadyRunning": "In dieser Unterhaltung läuft noch ein Shell-Befehl. Brechen Sie ihn ab oder warten Sie, bis er beendet ist.",
  "chat.shell.unsupported": "Das Ausführen von Shell-Befehlen mit ! ist unter Windows nicht verfügbar.",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "Unterhaltung wird komprimiert …",
  "chat.compaction.manual": "Kontext komprimiert",
  "chat.compaction.auto": "Kontext automatisch komprimiert",
  "chat.compaction.from": (tokens: string) => `von ${tokens} Tokens`,
  "chat.wake.label": "Hintergrundaufgabe beendet",
  // N steps
  "chat.subagent.steps": (n: number) => (n === 1 ? "1 Schritt" : `${n} Schritte`),
  "chat.subagent.tokens": (tokens: string) => `${tokens} Token`,
  "chat.rewind.edit": "Bearbeiten",
  "chat.rewind.editSend": "Prüfen und erneut senden",
  "chat.rewind.editConfirm": "Löschen und erneut senden",
  "chat.rewind.editWarning": "Die ursprüngliche Nachricht und alle nachfolgenden Nachrichten werden dauerhaft gelöscht. Die bearbeitete Nachricht wird ab dieser Stelle gesendet. Dateiänderungen werden nicht rückgängig gemacht.",
  "chat.rewind.inactive": "Der Konversationsprozess läuft nicht. Diese Aktionen sind nach dem Start verfügbar.",
  "chat.rewind.unsupported": "Der verbundene Agent bietet diese Aktion derzeit nicht an.",
  "chat.rewind.latestOnly": "Der verbundene Agent kann nur ab der letzten Nachricht zurückspulen.",
  "chat.rewind.appliesOnSend": "Der Agent führt das Zurückspulen erst aus, wenn Sie die nächste Nachricht senden. Bis dahin bleiben Konversation und Dateien unverändert.",
  "chat.rewind.title": "Ab hier zurückspulen",
  "chat.rewind.warning": "Diese Aktion lässt sich nicht rückgängig machen.",
  "chat.rewind.conversation": "Konversation zurückspulen",
  "chat.rewind.files": "Dateien wiederherstellen",
  "chat.rewind.both": "Konversation zurückspulen und Dateien wiederherstellen",
  "chat.rewind.confirm.conversation": "Diese Nachricht und alles danach entfernen?",
  "chat.rewind.confirm.files": "Dateien auf den Stand vor dieser Nachricht zurücksetzen?",
  "chat.rewind.confirm.both": "Diesen Durchlauf entfernen und seine Dateiänderungen zurücksetzen?",
  "chat.rewind.unavailable": "Für diese Nachricht ist kein Datei-Checkpoint vorhanden.",
  "chat.rewind.previewing": "Datei-Checkpoint wird geprüft…",
  "chat.rewind.cancel": "Unverändert lassen",
  "chat.rewind.apply": "Zurückspulen",
  "chat.rewind.applying": "Wird zurückgespult…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `${files} ${files === 1 ? "Datei wird" : "Dateien werden"} geändert: +${insertions} −${deletions}. Diese Aktion lässt sich nicht rückgängig machen.`,
  // ── Dauerregeln, die eine Berechtigungsfrage anbietet, mit einem Klick übernommen ──
  "chat.suggest.modeSession": (mode: string) => `${mode} für diese Sitzung`,
  "chat.suggest.mode": (mode: string) => `Auf ${mode} wechseln`,
  "chat.suggest.allowSession": (rule: string) => `${rule} für diese Sitzung erlauben`,
  "chat.suggest.allowAlways": (rule: string) => `${rule} immer erlauben`,
  "chat.suggest.dirSession": (dirs: string) => `Zugriff auf ${dirs} für diese Sitzung erlauben`,
  "chat.suggest.dirAlways": (dirs: string) => `Zugriff auf ${dirs} immer erlauben`,
  // ── Codex: dauerhafte Netzwerkregeln, Einwerfen, eigene Befehle sowie die Chips für Tempo und Tonfall ──
  "chat.suggest.networkAlways": (host: string) => `Netzwerkzugriff auf ${host} immer erlauben`,
  "chat.steer": "Ergänzen",
  "chat.stopping": "Aktueller Durchlauf wird angehalten…",
  "chat.stopped": "Aktueller Durchlauf angehalten",
  "chat.steerAccepted": "Ergänzung gesendet",
  "chat.steerTooltip": (combo: string) => `${combo} fügt es dem laufenden Durchlauf hinzu`,
  "chat.command.reviewDescription": "Code prüfen und melden, was Aufmerksamkeit braucht",
  "chat.command.reviewHint": "[branch <Name> | commit <SHA> | Anweisungen]",
  "chat.command.startTimeout": "Der Agent hat seine Sitzung nicht rechtzeitig geöffnet",
  "chat.serviceTierTooltip": "Tempo",
  "chat.serviceTier.default": "Standardtempo",
  "chat.personalityTooltip": "Tonfall",
  "chat.personality.default": "Standard-Tonfall",
  "chat.personality.none": "Neutral",
  "chat.personality.friendly": "Freundlich",
  "chat.personality.pragmatic": "Pragmatisch",
  // ── Langes Gespräch: Folgen von Tool-Aufrufen stehen in einer Zeile, dazu der Weg zurück ans Ende ──
  "chat.toolRun.count": (n: number) => `${n} Tool-Aufrufe`,
  "chat.toolRun.tooltip": "Jeden Aufruf anzeigen",
  "chat.backToEnd": "Zur neuesten Nachricht",
  "chat.turnFold.hide": "Zwischenschritte ausblenden",
  "chat.turnFold.show": (n: number) => (n === 1 ? "1 Zwischenschritt einblenden" : `${n} Zwischenschritte einblenden`),
  "chat.turnFold.hideAll": "Alle Zwischenschritte ausblenden",
  "chat.turnFold.showAll": "Alle Zwischenschritte einblenden",
  "chat.elicitation.heading": (server: string) => `${server} bittet um Eingaben`,
  "chat.elicitation.cancel": "Abbrechen",
  "chat.elicitation.decline": "Ablehnen",
  "chat.elicitation.submit": "Absenden",
  "chat.elicitation.done": "Fertig",
  "chat.elicitation.choose": "Auswählen …",
  "chat.effort.off": "Aus",
  "chat.effort.offHint": "Kein erweitertes Denken",
  "chat.fastMode.label": "Schnell",
  "chat.fastMode.on": "Schnellmodus ist aktiv",
  "chat.fastMode.off": "Schnellmodus ist aus",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "An",
  "chat.chrome.off": "Aus",
  "chat.chrome.tooltipOn": "Claude in Chrome ist aktiv",
  "chat.chrome.tooltipOff": "Claude in Chrome ist aus",
  "chat.auth.login": "Anmelden",
  "chat.auth.logout": "Abmelden",
  "chat.auth.confirmLogout": "Abmeldung bestätigen",
  "chat.auth.logoutConfirm": (provider: string) => `Auf diesem Host von ${provider} abmelden? Die gemeinsam verwendeten Zugangsdaten werden gelöscht. Dies betrifft auch andere Sitzungen, die diese Zugangsdaten verwenden. Der Gesprächsverlauf bleibt erhalten.`,
  "chat.auth.signingOut": "Abmeldung läuft…",
  "chat.auth.signedOut": (provider: string) => `Sie wurden von ${provider} abgemeldet. Melden Sie sich an, um diese Unterhaltung fortzusetzen.`,
  "chat.auth.logoutFailed": "Die Abmeldung konnte nicht bestätigt werden. Bitte versuchen Sie es erneut.",
  "chat.auth.wait": "Warten Sie, bis die aktuelle Aufgabe abgeschlossen ist, bevor Sie das Konto wechseln.",
  "chat.auth.title": (provider: string) => `${provider}-Konto`,
  "chat.auth.start": "Erneut anmelden",
  "chat.auth.required": (provider: string) => `Ihre ${provider}-Anmeldung ist nicht mehr gültig. Melden Sie sich erneut an, um fortzufahren.`,
  "chat.auth.starting": "Anmeldung wird vorbereitet…",
  "chat.auth.pending": "Öffnen Sie die Autorisierungsseite und geben Sie diesen Code ein. Diese Ansicht wird nach der Anmeldung automatisch aktualisiert.",
  "chat.auth.success": "Anmeldung erfolgreich. Sie können eine Nachricht senden, um diese Unterhaltung fortzusetzen.",
  "chat.auth.failed": "Die Anmeldung konnte nicht abgeschlossen werden. Versuchen Sie es erneut. Prüfen Sie, ob die Gerätecode-Authentifizierung in ChatGPT aktiviert ist und Ihre Codex CLI diese Funktion unterstützt.",
  "chat.auth.canceled": "Anmeldung abgebrochen. Sie können es jederzeit erneut versuchen.",
  "chat.auth.scope": (provider: string) => `Die Anmeldung aktualisiert das auf diesem Host verwendete ${provider}-Konto. Andere Sitzungen mit denselben Zugangsdaten verwenden ebenfalls dieses Konto.`,
  "chat.auth.canceling": "Anmeldung wird abgebrochen…",
  "chat.auth.submitting": "Autorisierungscode wird geprüft…",
  "chat.auth.claude.pending": "Öffnen Sie die Autorisierungsseite, melden Sie sich an und fügen Sie anschließend den dort angezeigten vollständigen Code ein.",
  "chat.auth.claude.failed": "Die Anmeldung konnte nicht abgeschlossen werden. Versuchen Sie es erneut und prüfen Sie, ob Ihre Claude CLI die Kontoautorisierung unterstützt.",
  "chat.auth.claude.code": "Autorisierungscode",
  "chat.auth.claude.submit": "Code senden",
  "chat.auth.claude.invalidCode": "Fügen Sie den vollständigen Code dieses Autorisierungsversuchs ein, einschließlich des Teils nach #.",
  "chat.auth.claude.externalAuth": "API-Schlüssel und andere konfigurierte Authentifizierungsmethoden bleiben unverändert.",
  "chat.auth.antigravity.pending": "Öffnen Sie die Autorisierungsseite, melden Sie sich mit Google an und fügen Sie anschließend den dort angezeigten Autorisierungscode oder die vollständige Callback-URL ein.",
  "chat.auth.antigravity.failed": "Die Anmeldung konnte nicht abgeschlossen werden. Versuchen Sie es erneut und prüfen Sie, ob Ihre Antigravity CLI die Kontoautorisierung unterstützt.",
  "chat.auth.antigravity.code": "Autorisierungscode oder Callback-URL",
  "chat.auth.antigravity.invalidCode": "Fügen Sie den Autorisierungscode oder die Callback-URL dieses Anmeldeversuchs ohne Leerzeichen ein.",
  "chat.auth.open": "Autorisierungsseite öffnen",
  "chat.auth.zcode.required": "Melden Sie sich mit Ihrem Z.ai- oder BigModel-Konto bei ZCode an, um diese Unterhaltung zu nutzen.",
  "chat.auth.zcode.pending": "Öffnen Sie die Autorisierungsseite und erlauben Sie den Zugriff. Diese Ansicht wird nach der Anmeldung automatisch aktualisiert.",
  "chat.auth.zcode.failed": "Die Anmeldung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.",
  "chat.auth.zcode.zai": "Mit Z.ai anmelden",
  "chat.auth.zcode.bigmodel": "Mit BigModel anmelden",
  "chat.auth.zcode.noPlan.zai": "Sie sind bei ZCode mit Z.ai angemeldet, aber für dieses Z.ai-Konto ist kein GLM Coding Plan verfügbar oder das Kontingent ist aufgebraucht. Wenn Sie Ihren Plan bei BigModel abgeschlossen haben, öffnen Sie das Menü „ZCode-Konto“ und wählen Sie „Mit BigModel anmelden“.",
  "chat.auth.zcode.noPlan.bigmodel": "Sie sind bei ZCode mit BigModel angemeldet, aber für dieses BigModel-Konto ist kein GLM Coding Plan verfügbar oder das Kontingent ist aufgebraucht. Wenn Sie Ihren Plan bei Z.ai abgeschlossen haben, öffnen Sie das Menü „ZCode-Konto“ und wählen Sie „Mit Z.ai anmelden“.",
  "chat.auth.zcode.noModels.zai": "ZCode hat für Ihre Anmeldung mit Z.ai keinen GLM Coding Plan gefunden, daher sind keine Modelle verfügbar. Öffnen Sie das Menü „ZCode-Konto“ und wählen Sie „Mit Z.ai anmelden“, um sich erneut anzumelden. Wenn Sie Ihren Plan bei BigModel abgeschlossen haben, wählen Sie stattdessen „Mit BigModel anmelden“.",
  "chat.auth.zcode.noModels.bigmodel": "ZCode hat für Ihre Anmeldung mit BigModel keinen GLM Coding Plan gefunden, daher sind keine Modelle verfügbar. Öffnen Sie das Menü „ZCode-Konto“ und wählen Sie „Mit BigModel anmelden“, um sich erneut anzumelden. Wenn Sie Ihren Plan bei Z.ai abgeschlossen haben, wählen Sie stattdessen „Mit Z.ai anmelden“.",
  "chat.resetCredits.label": (n: string) => `Zurücksetzungsguthaben: ${n}`,
  "chat.resetCredits.title": "Guthaben zum Zurücksetzen der Codex-Nutzungslimits",
  "chat.resetCredits.unknown": "Das Zurücksetzungsguthaben ist nicht verfügbar.",
  "chat.resetCredits.confirm": "Ein Guthaben verwenden, um berechtigte Codex-Nutzungslimits zurückzusetzen. Dies kann nicht rückgängig gemacht werden.",
  "chat.resetCredits.reset": "Nutzungslimits zurückgesetzt.",
  "chat.resetCredits.alreadyRedeemed": "Diese Anfrage wurde bereits erfolgreich ausgeführt.",
  "chat.resetCredits.nothingToReset": "Derzeit können keine Nutzungslimits zurückgesetzt werden.",
  "chat.resetCredits.noCredit": "Kein Zurücksetzungsguthaben verfügbar.",
  "chat.resetCredits.error": "Die Anfrage ist fehlgeschlagen oder das aktuelle Guthaben ist nicht verfügbar. Aktualisieren Sie das Guthaben oder wiederholen Sie die ausstehende Zurücksetzung.",
  "chat.resetCredits.busy": "Wird verarbeitet…",
  "chat.resetCredits.retry": "Zurücksetzung wiederholen",
  "chat.resetCredits.use": "Ein Guthaben verwenden",
  "chat.resetCredits.refresh": "Aktualisieren",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `Kontext: ${used} von ${max} Tokens (${pct} %)`,
  "chat.usage.cost": (usd: string) => `Sitzungskosten: $${usd}`,
  "chat.usage.rateLimited": (resets: string) => `Nutzungslimit erreicht; Zurücksetzung ${resets}`,
  "chat.usage.rateWarning": (pct: number, resets: string) =>
    `Nutzungslimit: ${pct} % verbraucht; Zurücksetzung ${resets}`,
  "chat.autoContinue.fiveHour": (time: string) => `5-Stunden-Nutzungslimit erreicht. Automatische Fortsetzung der Aufgabe: ${time}.`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `Wöchentliches Nutzungslimit erreicht. Automatische Fortsetzung der Aufgabe: ${time}.`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `Nutzungslimit erreicht. Automatische Fortsetzung der Aufgabe: ${time}.`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "Nutzungslimit erreicht. Der Zeitpunkt der Zurücksetzung ist unbekannt, daher wird die Aufgabe nicht automatisch fortgesetzt.", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "Das Nutzungslimit wurde erneut erreicht. Die Aufgabe wird nicht mehr automatisch fortgesetzt.", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "Die Aufgabe konnte nicht automatisch fortgesetzt werden. Senden Sie eine Nachricht, um fortzufahren.", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "Dadurch wird Ihre Codex-Benutzerkonfiguration geändert. Dies betrifft auch andere Unterhaltungen, die diese Konfiguration verwenden. Fortfahren?",
  "chat.mcp.tooltip": "MCP-Server",
  "chat.mcp.loading": "Serverliste wird gelesen …",
  "chat.mcp.backendUnsupported": "Das verbundene VelaTerm-Backend unterstützt die MCP-Verwaltung nicht. Aktualisieren Sie dieses Backend, starten Sie es neu und versuchen Sie es erneut.",
  "chat.mcp.none": "Keine MCP-Server konfiguriert",
  "chat.mcp.tools": (n: number) => (n === 1 ? "1 Werkzeug" : `${n} Werkzeuge`),
  "chat.mcp.reconnect": "Neu verbinden",
  "chat.mcp.disable": "Deaktivieren",
  "chat.mcp.enable": "Aktivieren",
  "chat.mcp.status.connected": "Verbunden",
  "chat.mcp.status.disabled": "Deaktiviert",
  "chat.mcp.status.failed": "Fehlgeschlagen",
  "chat.mcp.status.pending": "Verbindung wird hergestellt",
  "chat.mcp.status.disconnected": "Getrennt",
  "chat.mcp.status.other": "Unbekannt",
  "chat.tasks.label": "Aufgaben",
  "chat.tasks.tooltip": "Hintergrundaufgaben",
  "chat.tasks.backgroundAll": "Laufende Arbeit in den Hintergrund verschieben",
  "chat.tasks.none": "Keine Hintergrundaufgaben",
  "chat.tasks.stop": "Stoppen",
  "chat.chipAgentNotRunning": "Der Agentenprozess läuft nicht. Senden Sie eine Nachricht, um ihn zu starten.",
  "chat.tasks.open": "Aufgabe öffnen",
  "chat.tasks.tabTooltip": "Hintergrundaufgabe",
  "chat.tasks.status.running": "Läuft",
  "chat.tasks.status.completed": "Abgeschlossen",
  "chat.tasks.status.failed": "Fehlgeschlagen",
  "chat.tasks.status.canceled": "Gestoppt",
  "chat.tasks.status.ended": "Beendet",
  "chat.tasks.stale": "Vom Agenten nicht mehr gemeldet",
  "chat.tasks.elapsed": "Laufzeit",
  "chat.tasks.tokens": "Tokens",
  "chat.tasks.toolUses": "Tool-Aufrufe",
  "chat.tasks.lastTool": "Zuletzt gemeldetes Tool",
  "chat.tasks.lastUpdatedAgent": "Zuletzt gemeldeter Agent",
  "chat.tasks.started": "Gestartet um",
  "chat.tasks.finished": "Beendet um",
  "chat.tasks.summary": "Zusammenfassung",
  "chat.tasks.outputFile": "Ausgabedatei",
  "chat.tasks.command": "Befehl",
  "chat.tasks.output": "Ausgabe",
  "chat.tasks.noOutput": "Noch keine Ausgabe.",
  "chat.tasks.conversation": "Unterhaltung",
  "chat.tasks.noConversation": "Noch keine Einträge.",
  "chat.tasks.conversationUnavailable": "Diese Unterhaltung ist nicht verfügbar.",
  "chat.tasks.outputTruncated": "Nur die neueste Ausgabe wird angezeigt.",
  "chat.tasks.phases": "Phasen",
  "chat.tasks.noProgress": "Für diese Aufgabe wird kein Fortschritt der einzelnen Agenten gemeldet.",
  "chat.tasks.attempt": (n: number) => `Versuch ${n}`,
  "chat.tasks.prompt": "Prompt",
  "chat.tasks.result": "Ergebnis",
  "chat.tasks.agentState.start": "Läuft",
  "chat.tasks.agentState.done": "Fertig",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `Neuer Versuch (${attempt}/${max}) in ${seconds} s: ${message}`,
  "chat.notify.dismiss": "Schließen",
  "settings.completionMode": "Befehlsvorschläge",
  "settings.completionAuto": "Inline + Tab",
  "settings.completionTab": "Nur Tab",
  "settings.completionOff": "Aus",
  "settings.completionUnavailable": "Einstellungen konnten nicht geladen oder gespeichert werden.",
  "settings.completionHint": "Beim Tippen in Zsh erscheint der zuletzt verwendete passende Befehl aus dem Verlauf abgeblendet hinter dem Cursor; mit → oder Ende übernimmst du ihn. Bei Eingaben über eine Remote-Verbindung erscheint er nicht. Tab verhält sich wie in der Shell: Ein einzelner Treffer wird direkt eingefügt, ein gemeinsamer Anfang wird zuerst ergänzt, und bei mehreren verbleibenden Möglichkeiten öffnet sich die Liste. Gilt für neue Zsh-, Bash-4+-, Fish- und PowerShell-Terminals.",
  "settings.completionTabOnlyHint": "Beim Tippen erscheinen keine Vorschläge. Mit Tab ergänzt du wie in der Shell: Ein einzelner Treffer wird direkt eingefügt, ein gemeinsamer Anfang wird zuerst ergänzt, und bei mehreren verbleibenden Möglichkeiten öffnet sich die Liste. Gilt für neue Zsh-, Bash-4+-, Fish- und PowerShell-Terminals.",
  "settings.completionTabKey": "Tab-Taste",
  "settings.completionTabAccept": "Vorschlag übernehmen",
  "settings.completionTabComplete": "Befehl vervollständigen",
  "settings.completionTabAcceptHint": "Solange ein abgeblendeter Vorschlag angezeigt wird, übernimmt Tab ihn. Drückst du direkt danach noch einmal Tab, wird das rückgängig gemacht und die Trefferliste geöffnet. Auch mit → oder Ende übernimmst du einen Vorschlag.",
  "settings.completionTabCompleteHint": "Tab vervollständigt immer den Befehl, auch wenn ein abgeblendeter Vorschlag angezeigt wird. Mit → oder Ende übernimmst du den Vorschlag.",
  "term.completionTipAccept": "Vorschlag übernehmen",
  "term.completionTipComplete": "Befehl vervollständigen",
  "term.completionTipUndo": "Rückgängig und Treffer anzeigen",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "Remote-Fingerabdruck bestätigen",
  "mobile.native.trustChangedTitle": "Remote-Fingerabdruck hat sich geändert",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\nGleichen Sie diesen Fingerabdruck mit dem Administrator des Hosts ab, bevor Sie fortfahren.",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\nDieser Fingerabdruck unterscheidet sich vom bisher als vertrauenswürdig gespeicherten Fingerabdruck. Gleichen Sie ihn mit dem Administrator des Hosts ab, bevor Sie fortfahren. Der bisher gespeicherte Fingerabdruck wird ersetzt.",
  "mobile.native.trustAccept": "Vertrauen und fortfahren",
  "mobile.native.tlsIdentity": "HTTPS-Zertifikat · {identity}",
  "mobile.native.ok": "OK",
  "mobile.native.reconnect": "Erneut verbinden",
  "mobile.native.switchConnection": "Verbindung wechseln",
  "mobile.native.currentServer": "Aktueller Server",
  "mobile.native.navigationBlocked": "Der Wechsel zu einer Seite außerhalb des aktuellen Dienstes wurde blockiert: {host}",
  "mobile.native.pageUnavailable": "Die Remote-Seite ist vorübergehend nicht verfügbar (HTTP {code}). Versuchen Sie es erneut oder kehren Sie zur Verbindungsliste zurück.",
  "mobile.native.pageLoadFailed": "Die Remote-Seite konnte nicht geladen werden. Prüfen Sie Ihre Netzwerkverbindung und versuchen Sie es erneut, oder kehren Sie zur Verbindungsliste zurück.",
  "mobile.native.pageLoadFailedReason": "Die Remote-Seite konnte nicht geladen werden. Prüfen Sie Ihre Netzwerkverbindung und versuchen Sie es erneut, oder kehren Sie zur Verbindungsliste zurück.\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "Die Seite wurde beendet. Verbinden Sie sich erneut oder kehren Sie zur Verbindungsliste zurück.",
  "mobile.native.certificateRejected": "Das Remote-Zertifikat konnte nicht überprüft werden. Verbinden Sie sich erneut oder kehren Sie zur Verbindungsliste zurück.",
  "mobile.native.webViewOutdated": "Aktualisieren Sie Android System WebView und versuchen Sie es erneut, oder kehren Sie zur Verbindungsliste zurück.",
  "mobile.native.downloadFailedTitle": "Download fehlgeschlagen",
  "mobile.native.downloadRetry": "Der Download ist fehlgeschlagen. Bitte versuchen Sie es erneut.",
  "mobile.native.downloadTooLarge": "Auf Mobilgeräten können derzeit Dateien bis 64 MB exportiert werden.",
  "mobile.native.downloadFileFailed": "Die Datei konnte nicht heruntergeladen werden. Bitte versuchen Sie es erneut.",
  "mobile.native.downloadCreateFailed": "Die Datei für den Download konnte nicht erstellt werden.",
  "mobile.native.saveLocationFailed": "Der Speicherort konnte nicht geöffnet werden.",
  "mobile.native.fileSaved": "Datei gespeichert",
  "mobile.native.fileSaveFailed": "Die Datei konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
  "mobile.native.savePickerFailed": "Der Dialog zum Speichern der Datei konnte nicht geöffnet werden.",
  "mobile.native.scanHint": "Richten Sie die Kamera auf den QR-Code der URL",
  "mobile.native.scanPrompt": "Scannen Sie den QR-Code der Dienstadresse. Drücken Sie zum Abbrechen auf „Zurück“.",
  "mobile.native.scanBusy": "Ein Scan läuft bereits. Schließen Sie zuerst das aktuelle Scanfenster.",
  "mobile.native.scanUnavailable": "Der Scanner konnte nicht geöffnet werden. Kehren Sie zur Verbindungsliste zurück und versuchen Sie es erneut.",
  "mobile.native.scannerNotReady": "Der Scanner ist noch nicht bereit.",
  "mobile.native.scanCancelled": "Der Scan wurde abgebrochen.",
  "mobile.native.cameraPermissionDenied": "Der Kamerazugriff ist nicht erlaubt. Erlauben Sie VelaTerm in den Systemeinstellungen die Nutzung der Kamera.",
  "mobile.native.cameraUnavailable": "Die Kamera kann nicht verwendet werden. Prüfen Sie das Gerät und die Kameraberechtigung.",
  "mobile.native.cameraBusy": "Die Kamera ist nicht verfügbar. Schließen Sie andere Apps, die die Kamera verwenden, und versuchen Sie es erneut.",
  "mobile.native.qrOutputUnavailable": "Dieses Gerät kann keine QR-Codes lesen.",
  "mobile.native.qrTypeUnavailable": "Dieses Gerät unterstützt das Scannen von QR-Codes nicht.",
  "mobile.native.qrTooLong": "Die URL im QR-Code ist zu lang.",
  "mobile.native.qrInvalid": "Der QR-Code enthält keine gültige Dienstadresse. Scannen Sie eine HTTPS-URL ohne Benutzernamen oder Passwort.",
  "mobile.native.urlConnectionName": "URL-Verbindung",
  "mobile.native.keychainReadFailed": "Der Systemschlüsselbund konnte nicht gelesen werden ({code}).",
  "mobile.native.keychainWriteFailed": "Die Daten konnten nicht im Systemschlüsselbund gespeichert werden ({code}).",
  "mobile.native.secureStorageWriteFailed": "Die Daten konnten nicht im sicheren Speicher gespeichert werden.",
  "mobile.native.hostKeyUnreadable": "Der öffentliche Schlüssel des Hosts konnte nicht gelesen werden.",
  "mobile.native.portRange": "Der Port muss zwischen 1 und 65535 liegen.",
  "mobile.native.addressInvalid": "Geben Sie eine HTTP- oder HTTPS-Adresse ohne Benutzernamen oder Passwort ein.",
  "mobile.native.httpsRequired": "Verwenden Sie HTTPS für URL-Verbindungen. HTTP ist nur für einen lokalen SSH-Tunnel erlaubt.",
  "mobile.native.nameRequired": "Geben Sie einen Verbindungsnamen ein.",
  "mobile.native.sshHostInvalid": "Geben Sie einen gültigen SSH-Host und Benutzernamen ein.",
  "mobile.native.sshHostNameInvalid": "Geben Sie einen gültigen SSH-Hostnamen ein.",
  "mobile.native.sshUsernameRequired": "Geben Sie den SSH-Benutzernamen ein.",
  "mobile.native.sshCredentialsRequired": "Geben Sie das SSH-Passwort oder einen privaten Schlüssel ein.",
  "mobile.native.privateKeyRequired": "Geben Sie den privaten Schlüssel ein.",
  "mobile.native.sshPasswordRequired": "Geben Sie das SSH-Passwort ein.",
  "mobile.native.serviceModeRequired": "Wählen Sie, wie die Verbindung zum Dienst hergestellt wird.",
  "mobile.native.modeUnsupported": "Dieser Verbindungstyp wird nicht unterstützt.",
  "mobile.native.connectionMissing": "Diese Verbindung existiert nicht.",
  "mobile.native.connectionConfigMissing": "Die Verbindungseinstellungen fehlen.",
  "mobile.native.connectionIdMissing": "Die Verbindungs-ID fehlt.",
  "mobile.native.accountServiceUnavailable": "Der Kontodienst ist nicht verfügbar. Bitte versuchen Sie es erneut.",
  "mobile.native.loginRequestExpired": "Die Anmeldeanfrage ist abgelaufen. Bitte melden Sie sich erneut an.",
  "mobile.native.sessionExpired": "Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.",
  "mobile.authCodeTitle": "Mit Autorisierungscode anmelden",
  "mobile.authCodeHint": "Erstellen Sie einen einmaligen Code in VelaTerm auf dem Desktop oder unter velaterm.com/account und geben Sie ihn hier ein.",
  "mobile.authCodeSignIn": "Mit Code anmelden",
  "mobile.authCodeSigningIn": "Anmeldung läuft…",
  "mobile.native.authCodeInvalid": "Der Autorisierungscode ist ungültig oder abgelaufen. Prüfen Sie den Code oder erstellen Sie einen neuen.",
  "mobile.native.authCodeRateLimited": "Zu viele Versuche. Bitte warten Sie einen Moment und versuchen Sie es erneut.",
  "mobile.native.authCodeInvalidRequest": "Anmeldung von diesem Gerät derzeit nicht möglich. Bitte versuchen Sie es erneut.",
  "mobile.native.accountWindowBusy": "Das Kontofenster kann nicht geöffnet werden. Schließen Sie zuerst das aktuelle Fenster.",
  "mobile.native.loginResponseInvalid": "Ungültige Anmeldeantwort.",
  "mobile.native.loginRestart": "Bitte starten Sie die Anmeldung erneut.",
  "mobile.native.signInFirst": "Bitte melden Sie sich zuerst an.",
  "mobile.native.deviceInvalid": "Ungültige Geräte-ID.",
  "mobile.native.grantInvalid": "Ungültiger Freigabebereich.",
  "mobile.native.connectResponseInvalid": "Ungültige Verbindungsantwort.",
  "mobile.native.remoteWindowFailed": "Das Remote-Fenster konnte nicht geöffnet werden.",
  "mobile.native.accountActionInvalid": "Ungültige Kontoaktion.",
  "mobile.native.accountAddressInvalid": "Ungültige URL des Kontodienstes.",
  "mobile.native.loginRequestInvalid": "Ungültige Anmeldeanfrage.",
  "mobile.native.loginStateUpdateFailed": "Der Anmeldestatus konnte nicht aktualisiert werden.",
  "mobile.native.loginFailed": "Die Anmeldung ist fehlgeschlagen.",
  "mobile.native.connectionFailed": "Die Verbindung ist fehlgeschlagen.",
  "mobile.native.resourceMissing": "Eine Ressource für die Remote-Einrichtung fehlt.",
  "mobile.native.hostKeyRejected": "Der SSH-Host-Fingerabdruck wurde nicht als vertrauenswürdig bestätigt.",
  "mobile.native.rsaUnsupported": "Die iOS-SSH-Bibliothek unterstützt keine RSA-SHA-2-Authentifizierung. Verwenden Sie einen privaten Ed25519-Schlüssel oder ein Passwort.",
  "mobile.native.privateKeyUnreadable": "Der private Schlüssel konnte nicht gelesen werden. Prüfen Sie die Passphrase. Unterstützt werden OpenSSH-Ed25519-Schlüssel; verschlüsselte Schlüssel müssen AES-CTR verwenden.",
  "mobile.native.connectionCancelled": "Die Verbindung wurde abgebrochen.",
  "mobile.native.sourceConnectionMissing": "Die Quellverbindung ist nicht mehr verfügbar. Kehren Sie zur Verbindungsliste zurück und versuchen Sie es erneut.",
  "mobile.native.pythonRequired": "Die Remote-Einrichtung benötigt Python 3. Alternativ können Sie den Port eines bereits laufenden Dienstes angeben.",
  "mobile.native.localPortFailed": "Für SSH konnte kein lokaler Port zugewiesen werden.",
  "mobile.native.healthCheckFailed": "Der Remote-Dienst hat die Zustandsprüfung nicht bestanden.",
  "mobile.native.connectionClosed": "Die Verbindung wurde geschlossen.",
  "mobile.native.responseTooLarge": "Die Remote-Antwort ist zu groß.",
  "mobile.native.cameraUsageDescription": "VelaTerm verwendet die Kamera, um QR-Codes mit Dienstadressen zu scannen.",
  "mobile.native.localNetworkUsageDescription": "VelaTerm stellt Verbindungen zu VelaTerm-Diensten und SSH-Hosts in Ihrem lokalen Netzwerk her.",


  "term.runs.label": "Hintergrundbefehle",
  "term.runs.elapsed": (time) => `Läuft seit ${time}`,
  "term.runs.viewLog": "Protokoll",
  "term.runs.stop": "Stoppen",
  "term.runs.confirmStop": "Stoppen bestätigen",
  "term.runs.stopFailed": "Stoppen fehlgeschlagen",
  "term.runs.logTitle": (label) => `Protokoll: ${label}`,
  "term.runs.logRunning": "Läuft",
  "term.runs.logFinished": (code) => `Beendet mit Exit-Code ${code}`,
  "term.runs.logEnded": "Beendet",
  "term.runs.logEmpty": "Noch keine Ausgabe",
  "chat.antigravity.placeholder": "Nachricht an Antigravity; Dateien mit @Dateien referenzieren",
  "chat.antigravity.textOnly": "Die Konversationsansicht von Antigravity unterstützt derzeit nur Textnachrichten.",
  "chat.textOnly": (agent: string) => `Die Konversationsansicht von ${agent} unterstützt nur Textnachrichten.`,
  "chat.attach.modelTextOnly": "Das ausgewählte Modell unterstützt keine Bilder.",
  "chat.signInRequired": (agent: string) => `Melden Sie sich bei ${agent} an, um die Konversationsansicht zu verwenden. Wechseln Sie zur Anmeldung in die Terminalansicht und senden Sie Ihre Nachricht anschließend erneut.`,
  "chat.apiKeyRequired": "DeepSeek benötigt einen API-Schlüssel. Öffnen Sie „API“ neben dem Eingabefeld und tragen Sie ihn ein, oder setzen Sie die Umgebungsvariable `DEEPSEEK_API_KEY`. Senden Sie Ihre Nachricht anschließend erneut.",
  "chat.codex.activeWriter": "Ein anderer Codex-Prozess verwendet diese Konversation derzeit. Schließen Sie den anderen Terminal-Tab oder die andere Codex-Instanz, oder warten Sie einen Moment und versuchen Sie es erneut.",
  "chat.antigravity.permissionsHint": "Werkzeuge, die eine Genehmigung erfordern, müssen in den Antigravity-Einstellungen freigegeben oder in der Terminalansicht verwendet werden.",
  "chat.antigravity.settingsHint": "Ändern Sie Modell, Denkaufwand oder Berechtigungen zwischen den Gesprächsrunden.",
  "chat.antigravity.rewindTitle": "In der Terminalansicht zurückspulen",
  "chat.antigravity.rewindHint": "In der Konversationsansicht von Antigravity lassen sich gesendete Nachrichten derzeit weder zurückspulen noch bearbeiten. Wechseln Sie zur Terminalansicht und führen Sie /rewind aus; beim Zurückkehren wird der Stand übernommen.",
  "chat.antigravity.rewindGuide": "In der Konversationsansicht von Antigravity lassen sich gesendete Nachrichten derzeit nicht direkt zurückspulen oder bearbeiten. Wechseln Sie zur Terminalansicht und führen Sie /rewind aus, um die Konversation zurückzuspulen oder Dateien wiederherzustellen; beim Zurückkehren wird der aktuelle Stand automatisch geladen.",
  "chat.antigravity.rewindCommandDescription": "Zur Terminalansicht wechseln und mit /rewind zurückspulen",
  "chat.antigravity.switchToTerminal": "Zur Terminalansicht wechseln",
  "chat.history.imageDownloadRequired": "Dieses Bild kann hier nicht geöffnet werden. Laden Sie das Original herunter, um es anzusehen.",
  "chat.history.readBody": "Vollständigen Inhalt lesen",
  "chat.history.selectDetail": "Datei oder Feld auswählen",
  "chat.history.part": "Teil",
  "chat.history.copyPart": "Diesen Teil kopieren",

  "chat.history.searchMore": "Weitere Ergebnisse",
  "chat.history.indexing": "Unterhaltung wird geladen…",
  "chat.history.newer": "Neuere Nachrichten laden",

  "chat.history.copyComplete": "Vollständigen Inhalt kopieren",
  "chat.history.downloadComplete": "Vollständigen Inhalt herunterladen",
  "chat.history.unavailable": "Die Verlaufsdetails dieser Sitzung sind nicht verfügbar.",
  "chat.history.openViewer": "Öffnen Sie die Detailansicht, um den vollständigen Inhalt zu lesen.",
  "chat.history.copyBusy": "Der vollständige Inhalt wird bereits kopiert.",
  "chat.history.clipboardLimit": "Dieser Inhalt überschreitet die Kapazität der Zwischenablage. Laden Sie die vollständige Datei herunter.",
  "chat.history.contentChanged": "Der Inhalt hat sich während der Übertragung geändert. Laden Sie ihn erneut.",
  "export.preparing": "Sitzungsexport wird vorbereitet…",
  "chat.history.windowLimit": "Diese Nachricht überschreitet die Anzeigegrenze. Laden Sie den vollständigen Inhalt zum Lesen oder als Datei herunter.",

  "chat.history.incomplete": "Die Unterhaltung ist noch nicht vollständig geladen. Versuchen Sie es gleich noch einmal.",
  "chat.history.indexBusy": "Ein anderer Prozess verwendet den Verlaufsindex. Versuchen Sie es in Kürze erneut.",
  "chat.history.unsupported": "Einige Verlaufsformate werden nicht unterstützt. Die ursprünglichen Inhalte wurden aufbewahrt.",
  "chat.history.canceled": "Das Laden des Verlaufs wurde abgebrochen.",
  "chat.history.pagedRequired": "Lesen Sie diese Inhalte in der seitenweisen Verlaufsansicht oder im Detailbetrachter.",
  "chat.history.sourceMissing": "Eine Verlaufsquelle fehlt oder ist nicht zugänglich.",
  "chat.history.updateServer": "Aktualisieren Sie den Server, um den Gesprächsverlauf sicher zu laden.",
  "chat.history.storagePressure": "Der Speicher für den Verlauf ist voll oder nicht verfügbar. Schaffen Sie Platz und versuchen Sie es erneut. Der Agent lässt sich weiterhin steuern.",

  "artifact.preview": "Vorschau", // Preview
  "artifact.source": "Quelltext", // Source
  "artifact.split": "Geteilt", // Split
  "artifact.live": "Live", // Live
  "artifact.liveTitle": "Wird automatisch neu geladen, wenn sich die Datei ändert", // Reloads automatically when the file changes
  "artifact.offline": "Offline", // Offline
  "artifact.offlineTitle": "Diese Seite kann nichts aus dem Internet laden. Klicken Sie, um es für diese Datei zu erlauben.", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "Online", // Online
  "artifact.onlineTitle": "Diese Seite darf Dateien aus dem Internet laden. Klicken Sie, um sie wieder zu blockieren.", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => n === 1 ? "Diese Seite wollte eine Datei aus dem Internet laden. Sie wurde blockiert." : `Diese Seite wollte ${n} Dateien aus dem Internet laden. Sie wurden blockiert.`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "Für diese Datei erlauben", // Allow for this file
  "artifact.errorCount": (n: number) => `${n} Fehler`, // ${n} errors
  "artifact.warningCount": (n: number) => n === 1 ? "1 Warnung" : `${n} Warnungen`, // ${n} warnings
  "artifact.console": "Konsole", // Console
  "artifact.consoleEmpty": "Keine Fehler oder Warnungen.", // No errors or warnings.
  "artifact.clearConsole": "Leeren", // Clear
  "artifact.closeConsole": "Konsole schließen", // Close console
  "artifact.sendToSession": "An Sitzung senden", // Send to session
  "artifact.sendToSessionTitle": "Fügt diese Fehler in das Eingabefeld der Sitzung ein, die diese Seite geschrieben hat", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "Diese Datei ist nicht mehr verfügbar", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `${name} wurde verschoben oder gelöscht. Öffnen Sie die Datei am neuen Ort erneut oder schließen Sie diesen Tab.`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "Neu laden", // Reload
  "artifact.openInBrowser": "Im Browser öffnen", // Open in browser
  "artifact.viewportFit": "An Tab anpassen", // Fit to tab
  "artifact.viewportDesktop": "Desktop", // Desktop
  "artifact.viewportTablet": "Tablet", // Tablet
  "artifact.viewportPhone": "Smartphone", // Phone
  "artifact.goToSession": "Zur Sitzung", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `Version ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `Version ${n} wird angezeigt (gespeichert: ${time})`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "Diese Version wiederherstellen", // Restore this version
  "artifact.backToLatest": "Zur neuesten Version", // Back to latest
  "artifact.restoreBody": (n: number) => `Die Datei wird durch Version ${n} ersetzt. Der aktuelle Inhalt bleibt im Versionsverlauf erhalten.`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "Wiederherstellen", // Restore
  "artifact.restoreFailed": "Die Version konnte nicht wiederhergestellt werden. Bitte versuchen Sie es erneut.", // The version could not be restored. Please try again.
  "artifact.openAsTab": "Als Tab öffnen", // Open as tab
  "artifact.closePanel": "Vorschau schließen", // Close preview
  "artifact.cardOpen": "Öffnen", // Open
  "artifact.cardOpenTitle": "Neben dieser Sitzung öffnen", // Open beside this session
  "artifact.cardKind": "HTML-Seite", // HTML page
  "artifact.frameTitle": (name: string) => `Vorschau von ${name}`, // Preview of ${name}
  "newSession.menu": "Neue Sitzung…", // New Session…
  "newSession.heading": "Woran möchten Sie arbeiten?", // What should we work on?
  "newSession.terminalOnly": "Nur Terminalansicht", // Terminal view only
  "newSession.conversationOnly": "Nur Gesprächsansicht", // Conversation view only
  "newSession.noConversationView": "Dieser Agent hat keine Gesprächsansicht. Die Sitzung wird in der Terminalansicht geöffnet.", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "Dieser Agent hat keine Terminalansicht. Die Sitzung wird in der Gesprächsansicht geöffnet.", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "Erste Aufgabe", // First task
  "newSession.placeholder": "Aufgabe beschreiben oder Frage stellen", // Describe a task or ask a question
  "newSession.enterHint": "Eingabetaste zum Starten · Umschalt+Eingabetaste für neue Zeile", // Enter to start · Shift+Enter for a new line
  "newSession.start": "Starten", // Start
  "newSession.starting": "Wird gestartet…", // Starting…
  "newSession.viewLabel": "Ansicht", // View
  "newSession.worktreeHint": "Führt diese Sitzung auf einem eigenen Branch in einem separaten Ordner aus.", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "Ein separater Worktree erfordert ein Git-Repository.", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "Name des Worktrees (optional)", // Worktree name (optional)
  "newSession.worktreeNameHint": "Benennt den neuen Ordner und Branch. Leer lassen, um den Sitzungsnamen zu verwenden.", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "Sitzungstyp",
  "newSession.typeTask": "Aufgabe",
  "newSession.typeProject": "Projekt",
  "newSession.typeChat": "Chat",
  "newSession.typeTaskHint": "Erledigt etwas ohne Projekt, zum Beispiel den Import eines Projekts.",
  "newSession.typeProjectHint": "Arbeitet im Ordner eines Projekts.",
  "newSession.typeChatHint": "Ein reines Gespräch ohne Projekt und Dateien.",
  "newSession.location": "Projekt oder Sammlung",
  "newSession.locationSearch": "Projekte und Sammlungen filtern",
  "newSession.collectionOption": "Sammlung",
  "newSession.newTask": "Neue Aufgabensitzung",
  "newSession.newChat": "Neue Chatsitzung",
  "systemCollection.projects": "Projekte",
  "systemCollection.agents": "Agenten",
  "systemCollection.terminals": "Terminals",
  "systemCollection.tasks": "Aufgaben",
  "systemCollection.chat": "Chats",
  "systemCollection.projectsHint": "Alle Projekte. Fest eingebaut und nicht löschbar.",
  "systemCollection.agentsHint": "Agenten, die in Terminals laufen. Ein Agent verschwindet aus der Liste, sobald er beendet ist.",
  "systemCollection.terminalsHint": "Terminals, die gerade laufen.",
  "systemCollection.tasksHint": "Aufgabensitzungen, die zu keinem Projekt gehören.",
  "systemCollection.chatHint": "Chatsitzungen.",
  "sidebarSection.nav": "Seitenleistenbereiche",
  "sidebarSection.noTasks": "Noch keine Aufgabensitzungen.",
  "sidebarSection.noChats": "Noch keine Chatsitzungen.",
  "sidebarSection.setDefaultView": "Als Standardansicht festlegen",
  "sidebarSection.clearDefaultView": "Standardansicht aufheben",
  "sidebarSection.moveUp": "Nach oben verschieben",
  "sidebarSection.moveDown": "Nach unten verschieben",
  "sidebarSection.addDividerAbove": "Trennlinie darüber hinzufügen",
  "sidebarSection.removeDividerAbove": "Trennlinie darüber entfernen",
  "sidebarSection.addDividerBelow": "Trennlinie darunter hinzufügen",
  "sidebarSection.removeDividerBelow": "Trennlinie darunter entfernen",
  "artifact.comment": "Kommentieren", // Comment
  "artifact.commentTitle": "Elemente der Seite anklicken und Kommentare für den Agenten hinterlassen", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "Klicken Sie auf ein Element der Seite, um es zu kommentieren. Esc beendet die Auswahl.", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `Kommentar zu ${target}`, // Comment on ${target}
  "artifact.commentPlaceholder": "Was soll sich hier ändern?", // What should change here?
  "artifact.commentAdd": "Kommentar hinzufügen", // Add comment
  "artifact.commentMore": "Weiteres Element kommentieren", // Comment on another element
  "artifact.commentRemove": "Kommentar entfernen", // Remove comment
  "artifact.showInPage": "Auf der Seite zeigen", // Show in page
  "artifact.sendCommentsTitle": "Fügt diese Kommentare in das Eingabefeld der Sitzung ein, die diese Seite geschrieben hat", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "Kopiert diese Kommentare, um sie an einen Agenten zu senden", // Copy these comments to send to an agent
  "artifact.options": "Varianten", // Options
  "artifact.useOption": (id: string) => `${id} verwenden`, // Use ${id}
  "artifact.useOptionTitle": "Fügt eine Nachricht, diese Variante beizubehalten, in das Eingabefeld der Sitzung ein, die diese Seite geschrieben hat", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "Kopiert eine Nachricht, diese Variante beizubehalten", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "Übersicht",
  "kb.sources": "Quellen",
  "kb.searchAll": "Wissen und Notizen durchsuchen…",
  "kb.localHint": "Markdown-Ordner auf diesem Computer. Bearbeiten Sie sie hier oder in einem anderen Editor.",
  "kb.archiveHint": "Abgeschlossene Unterhaltungen. Was sich zu behalten lohnt, können Sie zur Wissensbasis hinzufügen.",
  "kb.recent": "Zuletzt aktualisiert",
  "kb.openArchived": "Archivierte Sitzung öffnen",
  "kb.editDetails": "Details bearbeiten",
  "kb.moreActions": "Weitere Aktionen",
  "archive.allSessions": "Alle Sitzungen",
  "archive.projects": "Projekte",
  "archive.allProjects": "Alle Projekte",
  "archive.allAgents": "Alle Agenten",
  "archive.anyKnowledge": "Mit oder ohne Wissen",
  "archive.withKnowledge": "In der Wissensbasis",
  "archive.withoutKnowledge": "Noch nicht hinzugefügt",
  "archive.view": "Ansicht",
  "archive.viewTree": "Baum",
  "archive.viewTime": "Nach Datum",
  "archive.newest": "Neueste zuerst",
  "archive.oldest": "Älteste zuerst",
  "archive.colSession": "Sitzung",
  "archive.colProject": "Projekt",
  "archive.colAgent": "Agent",
  "archive.colKnowledge": "Wissen",
  "archive.colArchived": "Archiviert",
  "archive.restoreShort": "Wiederherstellen",
  "kb.needsAttention": (count: string) => `${count} ${count === "1" ? "erfordert" : "erfordern"} Aufmerksamkeit`,
  "kb.statusAttention": "Aktion erforderlich",
  "kb.statusOrganized": "Aufbereitet",
  "kb.organizedCount": (count: string) => `${count} aufbereitet`,
  "kb.failedTimes": (count: string) => `${count}-mal fehlgeschlagen`,
  "kb.succeededAfter": (count: string) => `Nach ${count} ${count === "1" ? "Fehlversuch" : "Fehlversuchen"} erfolgreich`,
  "kb.fromSession": "Aus der Sitzung",
  "kb.showAllTags": "Alle Tags anzeigen",
  "kb.inKnowledgeBase": (count: string) => `${count} in der Wissensbasis`,
  "kb.entriesCount": (count: string) => `${count} ${count === "1" ? "Eintrag" : "Einträge"}`,
  "kb.entriesFrom": (count: string, sessions: string) => `${count === "1" ? "Eintrag" : "Einträge"} aus ${sessions} ${sessions === "1" ? "Sitzung" : "Sitzungen"}`,
  "kb.notesIn": (count: string, folders: string) => `${count === "1" ? "Notiz" : "Notizen"} in ${folders} ${folders === "1" ? "Ordner" : "Ordnern"}`,
  "kb.sessionsIn": (count: string, projects: string) => `${count === "1" ? "Sitzung" : "Sitzungen"} in ${projects} ${projects === "1" ? "Projekt" : "Projekten"}`,
  "kb.lastArchived": "Zuletzt archiviert",
  "nb.notesWord": (count: string) => count === "1" ? "Notiz" : "Notizen",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `${sessions} ${sessions === "1" ? "Sitzung" : "Sitzungen"} in ${projects} ${projects === "1" ? "Projekt" : "Projekten"}`,
  "archive.collapseAll": "Alle einklappen",
  "kb.andMore": (count: string) => `und ${count} weitere`,
  "kb.searchEntries": "Einträge suchen…",
  "kb.updatedOn": (date: string) => `Aktualisiert am ${date}`,
  "archive.sessionsCount": (count: string) => `${count} ${count === "1" ? "Sitzung" : "Sitzungen"}`,


  "gw.title": "Git-Arbeitsbereich",
  "gw.commitTemplate": "Commit-Vorlage laden",
  "gw.conflicts": "Konflikte lösen",
  ...assist,
  "plugins.title": "Plugins",
  "plugins.subtitle": "Externe VelaTerm-Plugins installieren, verknüpfen, aktivieren oder neu laden. Jedes Plugin läuft in einem eigenen Backend-Prozess und lädt seine Oberfläche dynamisch.",
  "plugins.installArchive": "Aus Archiv installieren…",
  "plugins.linkDev": "Lokales Plugin verknüpfen…",
  "plugins.localOnlyHint": "Das Installieren, Verknüpfen und Umschalten von Plugins ist nur auf dem lokalen Host möglich.",
  "plugins.archivePathPrompt": "Vollständigen Pfad zu einem .vlxplugin- oder .zip-Archiv eingeben:",
  "plugins.devPathPrompt": "Vollständigen Pfad zu einem lokalen Plugin-Verzeichnis mit manifest.json eingeben:",
  "plugins.empty": "Noch keine Plugins installiert. Installieren Sie ein .vlxplugin-Archiv oder verknüpfen Sie ein lokales Plugin-Verzeichnis.",
  "plugins.sourceInstalled": "Installiert",
  "plugins.sourceBuiltin": "Integriert",
  "plugins.sourceDev": "Lokal (Entw.)",
  "plugins.statusRunning": "Läuft",
  "plugins.statusStarting": "Wird gestartet…",
  "plugins.statusDisabled": "Deaktiviert",
  "plugins.statusStopped": "Angehalten",
  "plugins.statusError": "Fehler",
  "plugins.enable": "Aktivieren",
  "plugins.disable": "Deaktivieren",
  "plugins.reload": "Neu laden",
  "plugins.restoreBuiltin": "Integrierte Version wiederherstellen",
  "plugins.uninstall": "Deinstallieren",
  "plugins.uninstallConfirm": (name: string) => `Plugin „${name}“ deinstallieren?`,
  "plugins.removeData": "Lokales Datenverzeichnis dieses Plugins ebenfalls löschen",
  "plugins.loadFailed": "Plugin-Oberfläche konnte nicht geladen werden",
  "ports.title": "Ports", // Ports
  "ports.active": "Weitergeleitet", // Forwarded
  "ports.activeEmpty": "Keine weitergeleiteten Ports", // No forwarded ports
  "ports.detected": "Erkannt", // Detected
  "ports.detectedEmpty": "Keine lauschenden Ports gefunden", // No listening ports found
  "ports.selectDetected": "Port auswählen…", // Select a port…
  "ports.filterDetected": "Ports filtern…", // Filter ports…
  "ports.forwardDetected": "Erkannten Port weiterleiten", // Forward detected port
  "ports.detectionUnavailable": "Porterkennung ist auf diesem Host nicht verfügbar", // Port detection is not available on this host
  "ports.manual": "Port weiterleiten", // Forward a port
  "ports.portPlaceholder": "Remote-Port", // Remote port
  "ports.forward": "Weiterleiten", // Forward
  "ports.open": "Im Browser öffnen", // Open in browser
  "ports.stop": "Stoppen", // Stop
  "ports.localChanged": (port) => `Lokaler Port ${port} war belegt, daher wird ein anderer lokaler Port verwendet`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "Nicht verfügbar — VelaTerm aktualisieren", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `Ungültiger Port: ${port}`, // Invalid port: {port}
  "ports.missingPort": "Port eingeben", // Enter a port
  "ports.unknownAction": (action) => `Unbekannte Aktion: ${action}`, // Unknown action: {action}
  "ports.limit": (max) => `Pro Verbindung können höchstens ${max} Ports weitergeleitet werden`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `Port ${port} wird nicht weitergeleitet`, // Port {port} is not forwarded
  "statusbar.ports": (n) => (n === 1 ? "1 weitergeleiteter Port" : `${n} weitergeleitete Ports`), // {n} forwarded ports
  "settings.showMobileRail": "Mobile App in der Seitenleiste", // Mobile App in sidebar
  "settings.showMobileRailHint": "Verknüpfung zur Mobile App in der linken Aktivitätsleiste anzeigen.", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "„Gesehen“-Anzeige ausblenden", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "Blendet den lila Punkt bei gesehenen Sitzungen und den „Gesehen“-Zähler in der Statusleiste aus; der Filter „Gesehen“ bleibt verfügbar.",
  "settings.deleteNativeAgentSession": "Agenten-Konversation beim Löschen entfernen", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "Aktiviert im Löschdialog standardmäßig die Option, Codex-Threads zu archivieren bzw. Claude- und Antigravity-Konversationen zu löschen.",
  "tree.deleteNativeOption": (agents: string) =>
    `Konversation auch in ${agents} entfernen`,
  "tree.deleteNativeHintCodex":
    "Archiviert den Thread in Codex, sodass er aus der aktiven Liste verschwindet, aber wiederherstellbar bleibt. Ohne Haken wird er nur aus VelaTerm entfernt.",
  "tree.deleteNativeHintDelete":
    "Löscht die Konversation dauerhaft im Agenten. Ohne Haken wird sie nur aus VelaTerm entfernt.",
  "tree.deleteNativeHintMixed":
    "Archiviert Threads in Codex und löscht Konversationen in Claude und Antigravity dauerhaft. Ohne Haken werden sie nur aus VelaTerm entfernt.",
  "mobileApp.railTitle": "Mobile App", // Mobile App
  "mobileApp.eyebrow": "VELATERM MOBILE", // VELATERM MOBILE
  "mobileApp.headline": "Ihre Sitzungen immer dabei.", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "Steuern Sie VelaTerm vom Smartphone aus. Behalten Sie Agenten im Blick, prüfen Sie Antworten, geben Sie Aktionen frei und starten Sie Aufgaben von unterwegs.", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "Verfügbar für", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "Loslegen", // Get started
  "mobileApp.hideFromSidebar": "Aus Seitenleiste ausblenden", // Hide from sidebar
  "mobileApp.back": "Zurück", // Back
  "mobileApp.setupTitle": "Smartphone verbinden", // Connect your phone
  "mobileApp.setupSubtitle":
    "Installieren Sie die VelaTerm-App und verbinden Sie sie per LAN, VelaTerm-Konto oder SSH mit diesem Computer.", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "Schritt 1", // Step 1
  "mobileApp.step1Title": "VelaTerm-App herunterladen", // Get the VelaTerm app
  "mobileApp.step1Desc":
    "Laden Sie VelaTerm für iOS oder Android herunter oder scannen Sie den QR-Code mit der Smartphone-Kamera.", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "Download-Seite öffnen", // Open download page
  "mobileApp.scanToDownload": "Mit dem Smartphone scannen", // Scan with your phone
  "mobileApp.step2Badge": "Schritt 2", // Step 2
  "mobileApp.step2Title": "Mit diesem Computer verbinden", // Connect to this computer
  "mobileApp.step2Desc": "Wählen Sie aus, wie Ihr Smartphone auf Sitzungen dieses Rechners zugreift.", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "LAN & QR", // LAN & QR
  "mobileApp.methodAccount": "Konto-Fernzugriff", // Account Remote
  "mobileApp.methodSsh": "SSH", // SSH
  "mobileApp.lanDesktopOnly":
    "Der LAN-Fernzugriff wird in der VelaTerm-Desktop-App gestartet. Öffnen Sie VelaTerm auf Ihrem Computer, um den Dienst zu starten und einen Kopplungs-QR-Code zu erzeugen.", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "Die Freigabe über das VelaTerm-Konto wird in der Desktop-App verwaltet. Melden Sie sich auf Ihrem Computer an, um freigegebene Projekte oder Sitzungen auszuwählen.", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "Über SSH verbinden", // Connect over SSH
  "mobileApp.sshDesc":
    "Wählen Sie in der VelaTerm-App SSH und geben Sie Adresse und Zugangsdaten dieses Computers ein. Die App baut einen sicheren SSH-Tunnel auf, ohne einen HTTP-Port freizugeben.", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "Öffnen Sie die VelaTerm-App und tippen Sie auf Neue Verbindung → SSH.", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "Geben Sie Hostname oder IP-Adresse, SSH-Port und Benutzernamen dieses Computers ein.", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "Authentifizieren Sie sich mit Ihrem Passwort oder einem OpenSSH-Ed25519-Schlüssel.", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4":
    "Die App leitet den lokalen VelaTerm-Dienst sicher über SSH weiter und öffnet Ihren Arbeitsbereich.", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "Dieser Computer", // This Computer
  "mobileApp.previewSample": "Vorschau", // Preview
  "mobileApp.previewFilterAll": "Alle", // All
  "mobileApp.previewFilterActive": "Aktiv", // Active
  "mobileApp.previewFilterAttention": "Aktion nötig", // Attention
  "mobileApp.previewSectionAttention": "Aktion nötig", // Needs attention
  "mobileApp.previewSectionActive": "Aktiv", // Active
  "mobileApp.previewEmptyFilter": "Keine passenden Sitzungen", // No matching sessions
  "mobileApp.previewStatusWorking": "arbeitet", // working
  "mobileApp.previewStatusAsking": "wartet auf Eingabe", // awaiting input
  "mobileApp.previewStatusWaiting": "beantwortet", // replied
  "mobileApp.previewStatusBackground": "läuft im Hintergrund", // running in background
  "mobileApp.previewStatusRunning": "läuft", // running
  "mobileApp.previewStatusIdle": "bereit", // ready
  "mobile.sessionActions": "Sitzungsaktionen", // Session actions
  "mobile.sessionName": "Sitzungsname", // Session name
  "mobile.markRead": "Als gelesen markieren", // Mark as read
  "mobile.clearMark": "Markierung entfernen", // Clear mark
  "mobile.pullToRefresh": "Zum Aktualisieren ziehen", // Pull to refresh
  "mobile.releaseToRefresh": "Zum Aktualisieren loslassen", // Release to refresh
  "mobile.wordWrap": "Zeilenumbruch", // Wrap lines
  "mobile.copyPath": "Pfad kopieren", // Copy path
  "mobile.quickSwitch": "Sitzung wechseln", // Switch session
  "mobile.otherSessions": "Weitere Sitzungen", // Other sessions
  "mobile.currentSession": "Aktuell", // Current
  "changes.unifiedDiff": "Kombinierter Diff", // Unified diff
  "mobile.attachMedia": "Foto oder Datei hinzufügen", // Add photo or file
  "mobile.regionTitle": "Dienstregion", // Service region
  "mobile.regionGlobal": "Weltweit (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "Festlandchina (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "Weltweit", // Global
  "mobile.regionChinaShort": "China", // CN
  "mobile.passwordlessPairingDetected": "Passwortlose Ende-zu-Ende-verschlüsselte Kopplung erkannt", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "Ed25519-Schlüssel erzeugen", // Generate Ed25519 key
  "mobile.importKeyFile": "Schlüsseldatei importieren", // Import key file
  "mobile.keyGenerated": "Neues Ed25519-Schlüsselpaar erzeugt. Fügen Sie den öffentlichen Schlüssel vor dem Verbinden auf dem Server hinzu.", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "Privater Schlüssel importiert.", // Private key imported.
  "mobile.generatedPublicKeyHint": "Fügen Sie diesen öffentlichen Schlüssel zu ~/.ssh/authorized_keys auf dem Remote-Server hinzu:", // Add this public key...
  "mobile.copyPublicKey": "Öffentlichen Schlüssel kopieren", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "Einrichtungsbefehl kopieren", // Copy setup command
  "mobile.publicKeyCopied": "In die Zwischenablage kopiert.", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `Update v${version} ist bereit`, // Update vX is ready
  "mobile.otaApplyNow": "Neu starten & anwenden", // Restart to apply
  "mobile.showSessions": "Sitzungsliste anzeigen", // Show session list
  "mobile.hideSessions": "Sitzungsliste ausblenden", // Hide session list
  "mobile.selectSessionHint": "Wählen Sie eine Sitzung aus der Liste aus.", // Select a session from the list to begin.
  "mobile.needsAttention": "Erforderliche Aktion", // Needs attention
  "mobile.searchContent": "Unterhaltungen durchsuchen", // Search conversations
  "mobile.searchContentShort": "Inhalt", // Content
  "mobile.searchContentPlaceholder": "Alle Sitzungsnachrichten durchsuchen…", // Search across all session messages…
  "mobile.searchContentHint": "Geben Sie Stichwörter ein, um den Nachrichtenverlauf aller Sitzungen zu durchsuchen.", // Enter keywords...
  "mobile.searchScopeLive": "Aktive Sitzungen", // Active sessions
  "mobile.searchScopeAll": "Alle Sitzungen", // All sessions
  "mobile.searchFailed": "Die Suche ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.", // Search is temporarily unavailable.
  "mobile.noMatches": "Keine passenden Nachrichten gefunden.", // No matching messages found.
  "mobile.themeSwitchLight": "Zum hellen Design wechseln", // Switch to light theme
  "mobile.themeSwitchDark": "Zum dunklen Design wechseln", // Switch to dark theme
  "mobile.themeSwitchSystem": "Systemdesign verwenden", // Follow system theme
  "mobile.findInTerminal": "Im Terminal suchen", // Find in terminal
  "mobile.resetZoom": "Zurücksetzen", // Reset
  "mobile.symbolsKey": "Symbole", // Symbols
  "mobile.pasteKey": "Einfügen", // Paste
  "mobile.zoomIn": "Vergrößern", // Zoom in
  "mobile.termFontSize": "Terminal-Schriftgröße", // Terminal font size
  "mobile.termFontSmaller": "Terminal-Schriftgröße verkleinern", // Decrease terminal font size
  "mobile.termFontLarger": "Terminal-Schriftgröße vergrößern", // Increase terminal font size
  "mobile.termFontReset": "Zurücksetzen", // Reset
  "mobile.askingTerminalBanner": "Wartet im Terminal auf Ihre Bestätigung.", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "Terminal öffnen", // Open terminal
  "mobile.linkActions": "Link-Aktionen", // Link actions
  "mobile.linkOpen": "Öffnen", // Open
  "mobile.linkType": "Eingeben", // Type

  "explorer.view": "Ansicht",
  "explorer.new": "Neu",
  "explorer.more": "Weitere Aktionen",
  "explorer.editPath": "Pfad bearbeiten",
  "explorer.running": "In Bearbeitung",
  "explorer.dropMove": "Verschieben nach",
  "explorer.dropCopy": "Kopieren nach",
  "explorer.dropUpload": "Hochladen nach",
  "explorer.unavailable": "Dieser Ordner ist nicht verfügbar.",
  "explorer.selectItem": (name: string) => `${name} auswählen`,
  "explorer.title": "Dateimanager",
  "explorer.trash": "VelaTerm-Papierkorb",
  "explorer.newTab": "Neuer Tab",
  "explorer.operations": "Dateiaktivität",
  "explorer.up": "Übergeordneter Ordner",
  "explorer.address": "Speicherort",
  "explorer.search": "Diesen Ordner und Unterordner durchsuchen…",
  "explorer.favorites": "Favoriten",
  "explorer.favorite": "Aktuellen Ordner hinzufügen",
  "explorer.unfavorite": "Aus Favoriten entfernen",
  "explorer.locations": "Speicherorte",
  "explorer.home": "Persönlicher Ordner",
  "explorer.desktop": "Schreibtisch",
  "explorer.documents": "Dokumente",
  "explorer.downloads": "Downloads",
  "explorer.pictures": "Bilder",
  "explorer.music": "Musik",
  "explorer.videos": "Videos",
  "explorer.list": "Listenansicht",
  "explorer.icons": "Symbolansicht",
  "explorer.sort": "Sortieren nach",
  "explorer.name": "Name",
  "explorer.modified": "Geändert",
  "explorer.size": "Größe",
  "explorer.type": "Typ",
  "explorer.ascending": "Aufsteigend",
  "explorer.descending": "Absteigend",
  "explorer.link": "Symbolischer Link",
  "explorer.folder": "Ordner",
  "explorer.file": "Datei",
  "explorer.items": (n: number) => `${n.toLocaleString()} ${n === 1 ? "Element" : "Elemente"}`,
  "explorer.selected": (n: number) => `${n.toLocaleString()} ausgewählt`,
  "explorer.empty": "Dieser Ordner ist leer.",
  "explorer.noResults": "Keine passenden Dateien.",
  "explorer.skipped": "Übersprungen",
  "explorer.restore": "Wiederherstellen",
  "explorer.purge": "Endgültig löschen",
  "explorer.moveToTrash": "In den Papierkorb verschieben",
  "explorer.move": "Verschieben",
  "explorer.compress": "Als ZIP komprimieren",
  "explorer.extract": "Archiv entpacken",
  "explorer.properties": "Eigenschaften",
  "explorer.created": "Erstellt",
  "explorer.permissions": "Berechtigungen",
  "explorer.openSystem": "Mit Standardanwendung öffnen",
  "explorer.uploadFolder": "Ordner hochladen",
  "explorer.queued": "In Warteschlange",
  "explorer.completed": "Abgeschlossen",
  "explorer.noOperations": "Noch keine Dateiaktivitäten.",
  "explorer.conflict": "Bei vorhandenem Element",
  "explorer.conflict.error": "Konflikt melden",
  "explorer.conflict.skip": "Überspringen",
  "explorer.conflict.keepBoth": "Beide behalten",
  "explorer.conflict.replace": "Ersetzen",
  "explorer.trashHint": "Hier gelöschte Elemente werden im VelaTerm-Papierkorb aufbewahrt und können am ursprünglichen Speicherort wiederhergestellt werden.",
  "explorer.purgeHint": "Diese Elemente werden endgültig gelöscht. Dieser Vorgang kann nicht rückgängig gemacht werden.",
  "explorer.replaceHint": "Beim Ersetzen wird das vorhandene Element in den VelaTerm-Papierkorb verschoben. Ordner werden vollständig ersetzt, nicht zusammengeführt.",
  "explorer.incomplete": "Einige Elemente konnten nicht gelesen werden oder das Suchlimit wurde erreicht. Grenzen Sie die Suche ein oder öffnen Sie einen Unterordner.",
  "explorer.previewLimit": "Die Medienvorschau ist auf 32 MB begrenzt. Öffnen Sie die Datei oder laden Sie sie herunter.",
  "explorer.clipboardEmpty": "Kopieren Sie zunächst Dateien im Dateimanager oder schneiden Sie sie aus.",
  "explorer.folderConflict": "Eine Datei belegt bereits den Namen des Zielordners.",
  "explorer.sessions": "Sitzungen",
  "explorer.free": (size: string) => `${size} frei`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "Enthält Änderungen",
  "explorer.git.M": "Geändert",
  "explorer.git.A": "Hinzugefügt",
  "explorer.git.D": "Gelöscht",
  "explorer.git.R": "Umbenannt",
  "explorer.git.U": "Nicht verfolgt",
  "explorer.git.C": "Konflikt",
  "explorer.ahead": (n: number) => (n === 1 ? "1 Commit voraus" : `${n} Commits voraus`),
  "explorer.behind": (n: number) => (n === 1 ? "1 Commit zurück" : `${n} Commits zurück`),
  "explorer.inspector": "Inspektor",
  "explorer.changes": "Änderungen",
  "explorer.info": "Info",
  "explorer.noSelection": "Kein Element ausgewählt",
  "explorer.notRepository": "Diese Datei befindet sich in keinem Git-Repository.",
  "explorer.binaryChanges": "Diese Binärdatei hat nicht committete Änderungen.",
  "explorer.noChanges": "Keine nicht committeten Änderungen",
  "explorer.uncommitted": "Nicht committete Änderungen",
  "explorer.diffTruncated": "Es wird nur der Anfang der Änderungen angezeigt.",
  "explorer.viewOptions": "Ansichtsoptionen",
  "explorer.clearSelection": "Auswahl aufheben",
  "explorer.columnsView": "Spaltenansicht",
  "explorer.dualPane": "Zwei Bereiche",
  "explorer.paneLayout": "Bereichsaufteilung",
  "explorer.closePane": "Bereich schließen",
  "explorer.expandPane": "Bereich vergrößern",
  "explorer.restorePanes": "Geteilte Ansicht wiederherstellen",
  "explorer.fkey.view": "Vorschau",
  "explorer.fkey.edit": "Bearbeiten",
  "explorer.fkey.switch": "Bereich wechseln",
  "explorer.openInTerminal": "Aktuellen Ordner im Terminal öffnen",
  "explorer.link.button": "Mit Terminal verknüpfen",
  "explorer.link.none": "Keine laufenden Terminals",
  "explorer.link.unlink": "Terminal-Verknüpfung aufheben",
  "explorer.link.linked": (name: string) => `Verknüpft mit ${name}`,
  "explorer.link.follows": "Folgt dem Ordner des Terminals",
  "explorer.link.cdHere": "Terminal in diesen Ordner wechseln",
  "explorer.link.busy": "Das Terminal führt gerade einen Befehl aus.",
  "explorer.link.unavailable": "Der Ordner dieses Terminals kann auf diesem System nicht gelesen werden.",
  "explorer.activity": "Aktivität",
  "explorer.changes.others": "Weitere Änderungen",
  "explorer.changes.count": (n: number) => (n === 1 ? "1 geänderte Datei" : `${n.toLocaleString()} geänderte Dateien`),
  "explorer.changes.openSession": "Sitzung öffnen",
  "explorer.changes.discardTitle": "Änderungen verwerfen",
  "explorer.changes.discardHint": "Die ausgewählten Dateien werden auf den zuletzt committeten Stand zurückgesetzt, neue Dateien werden gelöscht. Dies kann nicht rückgängig gemacht werden.",
  "explorer.changes.notRepository": "Dieser Ordner befindet sich in keinem Git-Repository.",
  "explorer.search.names": "Namen",
  "explorer.search.contents": "Inhalte",
  "explorer.search.case": "Groß-/Kleinschreibung beachten",
  "explorer.search.word": "Nur ganzes Wort",
  "explorer.search.regex": "Regulären Ausdruck verwenden",
  "explorer.search.kind": "Art",
  "explorer.search.anyKind": "Alle Arten",
  "explorer.search.code": "Code",
  "explorer.search.documents": "Dokumente",
  "explorer.search.images": "Bilder",
  "explorer.search.media": "Audio und Video",
  "explorer.search.archives": "Archive",
  "explorer.search.anyTime": "Beliebige Zeit",
  "explorer.search.today": "Heute",
  "explorer.search.week": "Letzte 7 Tage",
  "explorer.search.month": "Letzte 30 Tage",
  "explorer.search.year": "Letztes Jahr",
  "explorer.search.skipDeps": "Abhängigkeitsordner überspringen",
  "explorer.search.searching": "Suche läuft …",
  "explorer.search.summary": (m: number, f: number, s: string) => `${m.toLocaleString()} Treffer in ${f.toLocaleString()} ${f === 1 ? "Datei" : "Dateien"} · ${s} s`,
  "explorer.search.save": "Suche speichern",
  "explorer.search.saved": "Gespeicherte Suchen",
  "explorer.search.remove": "Gespeicherte Suche entfernen",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()} Treffer`,
  "explorer.search.moreFiles": (n: number) => (n === 1 ? "1 weitere Datei wird nicht angezeigt." : `${n.toLocaleString()} weitere Dateien werden nicht angezeigt.`),

  "settings.setupWizard": "Einrichtungsassistent",
  "settings.setupWizardHint": "Geführte Einrichtung für Design, Schriftarten und den Import von Agenten-Projekten erneut öffnen.",
  "settings.setupWizardOpen": "Assistent öffnen",

  "onboarding.ariaLabel": "VelaTerm Einrichtungsassistent",
  "onboarding.stepsAria": "Einrichtungsschritte",
  "onboarding.skip": "Überspringen",
  "onboarding.stepTheme": "Design",
  "onboarding.stepTypography": "Typografie",
  "onboarding.stepProjects": "Projekte",
  "onboarding.stepReady": "Bereit",
  "onboarding.themeTitle": "Willkommen bei VelaTerm",
  "onboarding.themeSubtitle": "Ein fokussierter Arbeitsbereich für Ihre Terminals und KI-Programmieragenten. Wählen Sie ein Design für lange Sitzungen.",
  "onboarding.colorMode": "Farbmodus",
  "onboarding.modeSystem": "System",
  "onboarding.modeLight": "Hell",
  "onboarding.modeDark": "Dunkel",
  "onboarding.themePalette": "Farbpalette",
  "onboarding.accentColor": "Akzentfarbe",
  "onboarding.typographyTitle": "Schriftarten und Größen anpassen",
  "onboarding.typographySubtitle": "Passen Sie Schriftarten und Schriftgrößen für Oberfläche, Terminal und Konversationsansicht an.",
  "onboarding.densityCompactDesc": "Kompakte Schrift, Symbole und Leisten für mehr Inhalt auf einen Blick",
  "onboarding.densityRegularDesc": "Ausgewogene Größe für alltägliche Desktop-Bildschirme",
  "onboarding.densityComfyDesc": "Größere Schrift, Symbole und Bedienelemente für entspanntes Lesen",
  "onboarding.fontsHeading": "Schriftarten und Größen",
  "onboarding.uiFontHint": "Menüs, Seitenleiste, Tabs und Dialoge",
  "onboarding.monoFont": "Terminal- und Code-Schriftart",
  "onboarding.monoFontHint": "Terminalausgabe, Diffs und Codeblöcke",
  "onboarding.typographyFootnote": "Sie können Schriftarten für Oberfläche, Terminal und Konversation jederzeit getrennt in den Einstellungen feinabstimmen.",
  "onboarding.projectsTitle": "Agenten-Projekte importieren",
  "onboarding.projectsSubtitle": "Übernehmen Sie lokale Repositories aus anderen KI-Agenten, damit Sie nicht mit einem leeren Arbeitsbereich starten.",
  "onboarding.importSessionsToggle": "Native Agenten-Konversationen mitimportieren",
  "onboarding.importSessionsHint": "Setzen Sie frühere Gespräche nahtlos in VelaTerm fort.",
  "onboarding.sessionsScopeAria": "Konversationen pro Projekt",
  "onboarding.sessionsRecent10": "Letzte 10 pro Projekt",
  "onboarding.sessionsRecent5": "Letzte 5 pro Projekt",
  "onboarding.sessionsAll": "Alle Konversationen",
  "onboarding.discoveredCount": ({ count }: { count: number }) =>
    count === 1 ? "1 Projekt gefunden" : `${count} Projekte gefunden`,
  "onboarding.addLocalFolder": "Lokalen Ordner hinzufügen…",
  "onboarding.searchProjects": "Nach Name, Pfad oder Agent filtern",
  "onboarding.scanningProjects": "Lokale Agentenverläufe werden durchsucht…",
  "onboarding.noMatchingProjects": "Keine gefundenen Projekte entsprechen Ihrem Filter.",
  "onboarding.noDiscoveredProjects": "Auf diesem Gerät wurden keine vorhandenen Agenten-Projektverläufe gefunden. Fügen Sie einen beliebigen lokalen Ordner hinzu.",
  "onboarding.alreadyImported": "Importiert",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) =>
    count === 1 ? "1 Sitzung" : `${count} Sitzungen`,
  "onboarding.latestSessionPreview": (title: string) => `Zuletzt: ${title}`,
  "onboarding.discoveryBoundaryNote": "Die automatische Erkennung durchsucht native Verläufe von Claude Code, Codex, OpenCode, Kiro, Pi, OMP, ZCode und DeepSeek. Agenten ohne lokalen Arbeitsbereichsindex (wie Antigravity, Cursor und Copilot) funktionieren sofort mit jedem hinzugefügten Ordner.",
  "onboarding.readyTitle": "Ihr Arbeitsbereich ist bereit",
  "onboarding.readySubtitle": "Alle Einstellungen wurden gespeichert. Wählen Sie, wie Sie Ihre erste Sitzung starten möchten.",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `${projects} ${projects === 1 ? "Projekt" : "Projekte"} und ${sessions} ${sessions === 1 ? "Konversation" : "Konversationen"} wurden in die Seitenleiste importiert.`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `${projects} ${projects === 1 ? "Projekt" : "Projekte"} wurden zur Seitenleiste hinzugefügt.`,
  "onboarding.detectedAgentsTitle": "Erkannte KI-Agenten",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) => `${count} bereit`,
  "onboarding.noAgentsDetected": "Es wurden noch keine lokalen Agenten-CLIs erkannt.",
  "onboarding.agentsInstallHint": "Sie können Antigravity, Claude Code, Codex und weitere Agenten jederzeit unter Einstellungen → Agenten installieren oder aktualisieren.",
  "onboarding.launchpadTitle": "Startpunkt wählen",
  "onboarding.actionResumeLatest": "Zuletzt importierte Konversation fortsetzen",
  "onboarding.actionNewSession": "Neue KI-Sitzung starten",
  "onboarding.actionNewSessionDesc": "Agent und Modell wählen und direkt mit einer Aufgabe beginnen",
  "onboarding.actionEnterWorkspace": "Arbeitsbereich öffnen",
  "onboarding.actionEnterWorkspaceDesc": "Seitenleiste, Terminals und Panels in Ruhe erkunden",
  "onboarding.back": "Zurück",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `Schritt ${current} von ${total}`,
  "onboarding.nextTypography": "Weiter: Typografie",
  "onboarding.nextProjects": "Weiter: Projekte importieren",
  "onboarding.importing": "Importiere…",
  "onboarding.importAndContinue": ({ count }: { count: number }) =>
    count === 1 ? "1 Projekt importieren & weiter" : `${count} Projekte importieren & weiter`,
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `${projects} ${projects === 1 ? "Projekt" : "Projekte"} · ${sessions} ${sessions === 1 ? "Sitzung" : "Sitzungen"} importieren`,
  "onboarding.agentFilterLabel": "Nach KI-Agent auswählen",
  "onboarding.agentFilterAll": "Alle",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `${selected} / ${total} ${total === 1 ? "Sitzung" : "Sitzungen"}`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `Zu importierende Sitzungen (${selected} / ${total})`,
  "onboarding.selectAllSessions": "Alle auswählen",
  "onboarding.clearSessions": "Leeren",
  "onboarding.noAgentsSelected": "Wählen Sie oben mindestens einen KI-Agenten aus, um passende Projekte und Sitzungen anzuzeigen.",
  "onboarding.continueWithoutImport": "Weiter",
  "onboarding.finish": "VelaTerm starten",
  "onboarding.previewAria": "Live-Vorschau des Arbeitsbereichs",
  "onboarding.previewLabel": "Live-Vorschau",
  "onboarding.previewSearch": "Sitzungen und Befehle suchen…",
  "onboarding.previewProjectsHeading": "Projekte",
  "onboarding.previewSessionOne": "Auth-Middleware beheben",
  "onboarding.previewSessionTwo": "API-Schema prüfen",
  "onboarding.previewUserPrompt": "Fasse die fehlgeschlagenen Tests zusammen und schlage eine saubere Lösung vor.",
  "onboarding.previewAssistantReply": "Ursache in der Token-Aktualisierung gefunden. Nach dem Patch bestehen alle Prüfungen:",
  "onboarding.previewFootnote": "Änderungen gelten sofort in VelaTerm und bleiben fensterübergreifend synchron.",
  "scheduler.title": "Geplante Aufgaben",
  "scheduler.subtitle": "Führen Sie Shell-Befehle und KI-Agenten-Unterhaltungen automatisch nach lokalem Zeitplan aus.",
  "scheduler.overview": "Übersicht",
  "scheduler.back": "Zurück",
  "scheduler.saving": "Wird gespeichert…",
  "scheduler.searchPlaceholder": "Geplante Aufgaben filtern…",
  "scheduler.filterKind": "Nach Aufgabentyp filtern",
  "scheduler.filterAll": "Alle",
  "scheduler.kindCommand": "Befehl",
  "scheduler.kindCommandDesc": "Führt einen Shell-Befehl oder ein Skript in einem Projekt oder Verzeichnis aus und protokolliert die Ausgabe.",
  "scheduler.kindAgent": "KI-Agent",
  "scheduler.kindAgentDesc": "Führt eine Eingabeaufforderung mit Antigravity, Claude, Codex oder anderen Chat-Agenten in einer nativen Sitzung aus.",
  "scheduler.newTask": "Neue geplante Aufgabe",
  "scheduler.editTask": "Geplante Aufgabe bearbeiten",
  "scheduler.newCommandTask": "Neue Befehlsaufgabe",
  "scheduler.newAgentTask": "Neue Agentenaufgabe",
  "scheduler.emptyTitle": "Noch keine geplanten Aufgaben",
  "scheduler.emptyDesc": "Erstellen Sie eine Befehls- oder KI-Agentenaufgabe für Cron-, Intervall- oder einmalige Zeitpläne.",
  "scheduler.noMatches": "Keine passenden Aufgaben",
  "scheduler.kpiTotal": "Gesamt",
  "scheduler.kpiEnabled": "Aktiv",
  "scheduler.kpiRunning": "Läuft",
  "scheduler.kpiFailed": "Letzte Fehler",
  "scheduler.tasksHeading": "Aufgaben",
  "scheduler.recentRunsHeading": "Letzte Ausführungen",
  "scheduler.configHeading": "Konfiguration",
  "scheduler.historyHeading": "Ausführungsverlauf",
  "scheduler.noRunsYet": "Diese Aufgabe wurde noch nicht ausgeführt.",
  "scheduler.taskNotFound": "Geplante Aufgabe nicht gefunden.",
  "scheduler.runNow": "Jetzt ausführen",
  "scheduler.cancelRun": "Ausführung abbrechen",
  "scheduler.enable": "Aktivieren",
  "scheduler.disable": "Pausieren",
  "scheduler.confirmDelete": "Löschen bestätigen",
  "scheduler.nextRun": "Nächste Ausführung",
  "scheduler.lastRun": "Letzte Ausführung",
  "scheduler.runCount": "Ausführungen gesamt",
  "scheduler.openSession": "Sitzung öffnen",
  "scheduler.showOutput": "Ausgabe anzeigen",
  "scheduler.hideOutput": "Ausgabe ausblenden",
  "scheduler.outputLabel": "Ausgabe",
  "scheduler.sectionType": "Aufgabentyp",
  "scheduler.sectionBasic": "Details",
  "scheduler.sectionSchedule": "Zeitplan",
  "scheduler.sectionCommand": "Befehlseinstellungen",
  "scheduler.sectionAgent": "Agenteneinstellungen",
  "scheduler.fieldName": "Name",
  "scheduler.namePlaceholderCommand": "z. B. Nächtliche Backup-Prüfung",
  "scheduler.namePlaceholderAgent": "z. B. Tägliche PR-Zusammenfassung",
  "scheduler.fieldDescription": "Beschreibung",
  "scheduler.descriptionPlaceholder": "Optionale Hinweise zum Zweck dieser Aufgabe",
  "scheduler.fieldEnabled": "Zeitplan sofort aktivieren",
  "scheduler.scheduleCron": "Cron",
  "scheduler.scheduleInterval": "Intervall",
  "scheduler.scheduleOnce": "Einmalig",
  "scheduler.preset5m": "Alle 5 Min.",
  "scheduler.presetHourly": "Stündlich",
  "scheduler.presetDaily9": "Täglich 09:00",
  "scheduler.presetWeekdays9": "Werktags 09:00",
  "scheduler.presetWeeklyMon": "Wöchentlich Mo 09:00",
  "scheduler.fieldCronExpr": "Cron-Ausdruck",
  "scheduler.cronHint": "Standard-5-Feld-Format: Minute Stunde Tag Monat Wochentag (Ortszeit) oder @hourly / @daily / @weekly.",
  "scheduler.cronRequired": "Geben Sie einen 5-Feld-Cron-Ausdruck ein.",
  "scheduler.nextRunsPreview": "Nächste Ausführungen",
  "scheduler.fieldIntervalValue": "Ausführen alle",
  "scheduler.fieldIntervalUnit": "Einheit",
  "scheduler.unitMinutes": "Minuten",
  "scheduler.unitHours": "Stunden",
  "scheduler.unitDays": "Tage",
  "scheduler.fieldOnceAt": "Ausführungszeitpunkt",
  "scheduler.onceHint": "Wird einmal zum gewählten lokalen Zeitpunkt ausgeführt und danach automatisch pausiert.",
  "scheduler.fieldMissedPolicy": "Bei verpasstem Termin",
  "scheduler.missedPolicyHint": "Legt fest, was passiert, wenn der Computer im Ruhezustand oder VelaTerm geschlossen war.",
  "scheduler.missedSkip": "Verpasste Ausführungen überspringen",
  "scheduler.missedRunOnce": "Beim Aufwachen oder Start einmalig nachholen",
  "scheduler.fieldProject": "Projekt",
  "scheduler.noProject": "Keines",
  "scheduler.fieldCwd": "Arbeitsverzeichnis",
  "scheduler.cwdHint": "Leer lassen, um den Projektordner oder das Home-Verzeichnis zu verwenden.",
  "scheduler.fieldCommand": "Shell-Befehl",
  "scheduler.commandPlaceholder": "echo \"Systemprüfung erfolgreich\"",
  "scheduler.fieldShell": "Shell",
  "scheduler.defaultShell": "Standard-Shell",
  "scheduler.fieldTimeout": "Zeitlimit (Sekunden)",
  "scheduler.fieldAgent": "Agent",
  "scheduler.selectAgent": "Agent auswählen",
  "scheduler.fieldSessionMode": "Sitzungsmodus",
  "scheduler.sessionModeHint": "Für jede Ausführung eine neue Sitzung starten oder eine bestehende dauerhaft wiederverwenden.",
  "scheduler.sessionModeNew": "Neue Sitzung pro Ausführung",
  "scheduler.sessionModeReuse": "Dieselbe Sitzung wiederverwenden",
  "scheduler.fieldTargetSession": "Zielsitzung",
  "scheduler.autoCreateSession": "Bei erster Ausführung automatisch erstellen",
  "scheduler.fieldPrompt": "Eingabeaufforderung",
  "scheduler.promptPlaceholder": "Beschreiben Sie die Aufgabe, die der Agent bei Auslösung erledigen soll…",
  "scheduler.statusScheduled": "Geplant",
  "scheduler.statusPaused": "Pausiert",
  "scheduler.status.running": "Läuft",
  "scheduler.status.success": "Erfolgreich",
  "scheduler.status.error": "Fehlgeschlagen",
  "scheduler.status.cancelled": "Abgebrochen",
  "scheduler.status.timeout": "Zeitüberschreitung",
  "scheduler.trigger.schedule": "Zeitplan",
  "scheduler.trigger.manual": "Manuell",
  "scheduler.trigger.catchup": "Nachholung",
  "scheduler.trigger.cli": "CLI",
  "scheduler.everySeconds": (n: number) => `Alle ${n} s`,
  "scheduler.everyMinutes": (n: number) => `Alle ${n} Min.`,
  "scheduler.everyHours": (n: number) => `Alle ${n} Std.`,
  "scheduler.everyDays": (n: number) => `Alle ${n} Tage`,
  "scheduler.errorNameRequired": "Bitte geben Sie einen Aufgabennamen ein.",
  "scheduler.errorIntervalInvalid": "Bitte geben Sie ein gültiges positives Intervall ein.",
  "scheduler.errorOnceInvalid": "Bitte wählen Sie ein gültiges Datum und eine gültige Uhrzeit.",
  "scheduler.errorCommandRequired": "Bitte geben Sie einen Shell-Befehl ein.",
  "scheduler.errorAgentRequired": "Bitte wählen Sie einen KI-Agenten aus.",
  "scheduler.errorPromptRequired": "Bitte geben Sie eine Eingabeaufforderung für den Agenten ein.",
  "tree.gitOpenPanel": "Git-Bereich öffnen",
  "tree.gitSwitchBranchMenu": "Branch wechseln / erstellen…",
  "tree.gitSwitchBranchTitle": "Branch wechseln oder erstellen",
  "tree.gitCurrentBranch": (branch: string) => `Aktueller Branch: ${branch}`,
  "tree.gitDetachedHead": "Losgelöster HEAD",
  "tree.gitSwitchTab": "Branch wechseln",
  "tree.gitCreateBranchTab": "Neuer Branch",
  "tree.gitTargetBranchLabel": "Ziel-Branch",
  "tree.gitNewBranchNameLabel": "Branch-Name",
  "tree.gitBaseBranchLabel": "Basis-Branch",
  "tree.gitBranchCurrentTag": "Aktuell",
  "tree.gitBranchWorktreeTag": "In Worktree",
  "tree.gitNoOtherBranches": "Keine weiteren lokalen Branches zum Wechseln verfügbar.",
  "tree.gitSwitchConfirm": "Branch wechseln",
  "tree.gitCreateBranchConfirm": "Erstellen & wechseln",
  "tree.gitBranchExists": (branch: string) => `Der Branch „${branch}“ existiert bereits.`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `Der Branch „${branch}“ ist bereits in einem anderen Worktree ausgecheckt.`,
  "tree.gitBranchDirtyError": "Nicht committete Änderungen würden beim Branch-Wechsel überschrieben. Bitte committen oder verwerfen Sie diese zuerst.",
  "tree.gitBranchInvalidName": "Bitte geben Sie einen gültigen Branch-Namen ein.",
  "tree.gitBranchNotFound": "Der ausgewählte Branch wurde nicht gefunden.",
  "tree.gitBranchSwitchFailed": "Branch kann derzeit nicht gewechselt werden. Prüfen Sie ungespeicherte Änderungen oder laufende Git-Vorgänge und versuchen Sie es erneut.",
  "tree.gitFetchDone": "Aktuelle Änderungen vom Remote-Repository abgerufen.",
  "tree.gitPullDone": "Neueste Änderungen per Pull übernommen.",
  "tree.gitPushDone": "Commits zum Remote-Repository übertragen.",
  "tree.gitPullDiverged": "Lokaler und Remote-Branch sind voneinander abgewichen. Öffnen Sie den Git-Bereich, um mit Rebase oder Merge zu aktualisieren.",
  "tree.gitPushRejected": "Das Remote-Repository enthält neuere Commits. Führen Sie zuerst einen Pull aus und pushen Sie danach erneut.",
  "tree.gitNoRemote": "Es ist kein Remote-Repository oder Upstream-Branch konfiguriert.",
  "tree.gitSyncDirtyError": "Nicht committete Änderungen blockieren diesen Vorgang. Bitte committen oder verwerfen Sie diese zuerst im Git-Bereich.",
  "tree.gitSyncFailed": "Synchronisierung konnte nicht abgeschlossen werden. Prüfen Sie Ihre Netzwerkverbindung oder öffnen Sie den Git-Bereich.",
  "settings.chatPromptSuggestions": "Prompt-Vorschläge",
  "settings.chatPromptSuggestionsHint": "Vorschläge für deine nächste Nachricht in Claude Code anzeigen. Änderungen an der Generierung werden beim nächsten Start von Claude Code wirksam.",
  "chat.promptSuggestionHint": "Tab zum Einfügen",
  "plugins.uploadArchive": "Archiv hochladen…",
  "connect.passwordlessDetected": "Passwortloser Ende-zu-Ende-verschlüsselter Kopplungslink erkannt.",
  "remoteClose.title": (host: string) => `Verbindung zu ${host} trennen`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(agents === 1 ? "1 aktive Agenten-Sitzung" : `${agents} aktive Agenten-Sitzungen`);
    if (terminals > 0) parts.push(terminals === 1 ? "1 laufendes Terminal" : `${terminals} laufende Terminals`);
    return parts.length > 0 ? `Auf diesem Host laufen noch ${parts.join(" und ")}.` : "Auf diesem Host laufen noch aktive Sitzungen.";
  },
  "remoteClose.body": "„Server stoppen“ beendet den Remote-Dienst sowie alle aktiven Sitzungen in diesem Arbeitsbereich. „Weiterlaufen lassen“ schließt nur dieses Fenster und bewahrt Ihre Sitzungen für die nächste Verbindung.",
  "remoteClose.rememberKeep": "Diesen Host immer im Hintergrund weiterlaufen lassen",
  "remoteClose.rememberKeepHint": "Dieses Fenster beim nächsten Mal ohne Rückfrage schließen und den Remote-Server weiterlaufen lassen.",
  "remoteClose.stopServer": "Server stoppen",
  "remoteClose.keepRunning": "Weiterlaufen lassen",
  "conn.sshServerStopped": "Der Remote-Server wurde beendet (der Host wurde möglicherweise neu gestartet).",
  "conn.restartServer": "Server neu starten & verbinden",
};

export default de;
