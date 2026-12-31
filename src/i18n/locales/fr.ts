//! French dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.

import type en from "./en";
import assist from "../assist/fr.ts";

const fr: typeof en = {
  "panel.turnStats": "Statistiques du tour",
  "panel.fileCount": (n: number) => n <= 1 ? `${n} fichier` : `${n} fichiers`,
  "panel.showChangedFiles": "Afficher les fichiers modifiés pendant ce tour",
  "panel.noFilesChanged": "Aucun fichier n’a été modifié pendant ce tour.",
  "panel.shellEditsNotListed": "Les modifications effectuées par des commandes shell ne sont pas répertoriées.",
  "panel.usageShowScope": (scope: string) => `Afficher ${scope}`,
  "panel.usageHideScope": (scope: string) => `Masquer ${scope}`,
  "panel.droid.sessionTitle": "Utilisation de la session",
  "panel.droid.credits": "crédits",
  "panel.droid.tokens": "jetons",
  "panel.droid.note": "Crédits Factory et jetons de cette conversation, sous-agents compris. Les conversations sur vos propres modèles (BYOK) enregistrent 0 crédit ; les jetons restent comptés.",
  "panel.droid.waiting": "Apparaît après la première réponse",
  "panel.amp.sessionTitle": "Facturation de la session",
  "panel.amp.cost": "coût",
  "panel.amp.tokens": "jetons",
  "panel.amp.requests": "requêtes",
  "panel.amp.costNote": "Uniquement ce qu'Amp a facturé ; l'usage via un abonnement lié ou votre propre clé d'API n'est pas inclus.",
  "panel.amp.waiting": "Apparaît après la première réponse",
  "translation.swap": "Inverser les langues",
  "translation.openai": "Compatible OpenAI",
  "translation.bing": "Bing Traducteur (sans clé API)",
  "translation.bingHint": "Traduction gratuite avec Bing. Aucune clé API ni aucun compte Microsoft n’est nécessaire.",
  "translation.google": "Google Traduction (sans clé API)",
  "translation.googleHint": "Traduction gratuite avec Google. Aucune clé API ni aucun compte Google n’est nécessaire.",
  "translation.rateLimited": "Trop de demandes de traduction. Veuillez réessayer plus tard.",
  "translation.saved": "Configuration enregistrée.",

  "translation.title": "Traduction",
  "translation.enable": "Activer la traduction",
  "translation.visibility": "Les commandes de traduction apparaissent dans les conversations lorsque cette fonction est activée.",
  "translation.defaultEnabled": "Activer la traduction par défaut",
  "translation.defaultEnabledHint": "S’applique aux conversations sans préférences de traduction enregistrées. Les modifications sont enregistrées automatiquement.",
  "translation.conversationKinds": "Types d’agents des conversations",
  "translation.conversationKindsHint": "Les commandes de traduction et la traduction automatique ne sont disponibles que dans les conversations avec les types d’agents sélectionnés. Les modifications sont enregistrées automatiquement.",
  "translation.chooseConversationKinds": "Sélectionner les types d’agents",
  "translation.allConversationKinds": "Tous les types d’agents",
  "translation.kindSaveFailed": "Impossible d’enregistrer les types d’agents. Votre sélection n’est pas encore enregistrée.",
  "translation.noConversationKinds": "Aucun type d’agent sélectionné. Les options de traduction sont masquées dans toutes les conversations.",
  "translation.engine": "Moteur de traduction",
  "translation.api": "Service API",
  "translation.service": "Service enregistré",
  "translation.newService": "Ajouter un service",
  "translation.editService": "Modifier le service",
  "translation.name": "Nom du service",
  "translation.protocol": "Protocole",
  "translation.apiKey": "Clé API",
  "translation.copyKey": "Copier la clé API",
  "translation.keyCopied": "Clé API copiée",
  "translation.showKey": "Afficher la clé API",
  "translation.hideKey": "Masquer la clé API",
  "translation.keyConfigured": "Clé API configurée",
  "translation.keyNotConfigured": "Aucune clé API configurée",
  "translation.deleteServiceConfirm": "Supprimer ce service et sa clé API enregistrée ?",
  "translation.saveConfig": "Enregistrer la configuration",
  "translation.test": "Tester la connexion",
  "translation.testHint": "Traduit l’exemple anglais « Connection test. » en allemand avec la configuration enregistrée.",
  "translation.testSuccess": "Test de connexion réussi.",
  "translation.hostOnly": "Configurez les services de traduction sur l’application de bureau de l’hôte.",
  "translation.configure": "Configurez la traduction dans les paramètres.",
  "translation.languages": "Langues de traduction",
  "translation.moreSettings": "Plus de paramètres",
  "translation.source": "Langue source",
 "translation.target": "Langue cible",
  "translation.chooseTarget": "Sélectionnez une langue cible avant de traduire.",
  "translation.auto": "Détection automatique",
  "translation.outgoing": "Traduire avant l’envoi",
  "translation.replies": "Traduire les réponses",
  "translation.replySource": "Langue source des réponses",
  "translation.replyTarget": "Langue cible des réponses",
  "translation.replyDisplay": "Affichage des réponses",
  "translation.original": "Original",
  "translation.translation": "Traduction",
  "translation.both": "Les deux",
  "translation.immersive": "Affichage alterné",
  "translation.copyBoth": "Copier l’original et la traduction",
  "translation.copyTranslation": "Copier la traduction",
  "translation.copiedBoth": "Original et traduction copiés",
  "translation.copiedTranslation": "Traduction copiée",
  "translation.duration": (time: string) => `Durée de traduction : ${time}`,
  "translation.translating": "Traduction en cours…",
  "translation.failed": "La traduction a échoué. Le message n’a pas été envoyé.",
  "translation.canceled": "Traduction annulée. Le message n’a pas été envoyé.",
  "translation.cancel": "Annuler la traduction",
  "translation.retry": "Réessayer la traduction",
  "translation.sendOriginal": "Envoyer l’original",
  "translation.sent": "Traduction envoyée",
  "translation.showSent": "Afficher la traduction envoyée",
  "translation.hideSent": "Masquer la traduction envoyée",
  "translation.stale": "Cette traduction correspond à un texte, à des langues ou à une configuration antérieurs.",
  "translation.unavailable": "Traduction indisponible. Vérifiez l’agent ou le service sélectionné.",
  "translation.invalid": "Vérifiez la configuration et les langues sélectionnées.",
  "translation.structure": "La traduction n’a pas conservé la structure du message. Veuillez réessayer.",
  "translation.network": "Le service de traduction est indisponible. Réessayez.",
  "translation.paymentRequired": "Le service de traduction requiert un paiement (HTTP 402). Vérifiez le solde de votre compte API ou l’état de vos paiements.",

  "tree.orchestrationMenu": "Session d’orchestration",
  "tree.orchestrationInfo": "Infos d’orchestration",
  "tree.newPlanExecuteSession": "Nouvelle session d’orchestration…",
  "tree.bindPlanExecuteWorkflow": "Définir comme session d’orchestration…",
  "tree.bindAsExecutorWorkflow": "Définir comme session d’exécution…",
  "tree.bindPlanExecuteSelected": "Définir la sélection comme orchestration…",
  "tree.bindAsExecutorsSelected": "Définir la sélection comme sessions d’exécution…",
  "bindPlanExecute.title": "Associer un flux d’orchestration",
  "bindPlanExecute.intro": "Désignez une conversation existante comme session de pilotage et associez éventuellement des conversations existantes comme sessions d’exécution.",
  "bindPlanExecute.planSessionLabel": "Session de pilotage",
  "bindPlanExecute.planPlaceholder": "Sélectionner une session de pilotage…",
  "bindPlanExecute.planSessionHint": "Choisissez une session en vue conversation pour diriger l’orchestration et recevoir les rapports d’exécution.",
  "bindPlanExecute.execSessionsLabel": "Sessions d’exécution",
  "bindPlanExecute.execPlaceholder": "Aucune (créer à l’attribution)",
  "bindPlanExecute.execSummary": (n: number) => `${n} sessions d’exécution sélectionnées`,
  "bindPlanExecute.execHintNone": "Laissez vide pour créer les sessions d’exécution lorsque la session de pilotage attribuera des tâches.",
  "bindPlanExecute.execHintSingle": "La session d’exécution sélectionnée sera réutilisée directement comme exécuteur d’une tâche unique.",
  "bindPlanExecute.execHintMultiple": (n: number) => `${n} sessions d’exécution seront associées en tant que flux de tâches parallèles sous cette session de pilotage.`,
  "bindPlanExecute.execHintExtend": (n: number) => `Sélectionnez au moins une session d’exécution à ajouter à cette orchestration active (jusqu’à ${n} de plus en parallèle ; les tâches terminées libèrent leur place).`,
  "bindPlanExecute.execLimitError": (n: number) => `Il ne peut y avoir que ${n} sessions d’exécution actives simultanément au maximum.`,
  "bindPlanExecute.tagChild": "Sous-session",
  "bindPlanExecute.tagExtendable": "Ajouter des exécuteurs",
  "bindPlanExecute.tagInWorkflow": "Dans une orchestration active",
  "bindPlanExecute.tagNotChat": "Hors vue conversation",
  "bindPlanExecute.tagUnsupported": "Agent non pris en charge",
  "bindPlanExecute.reparentLabel": "Déplacer les sessions d’exécution sous la session de pilotage",
  "bindPlanExecute.reparentHint": "Place dans l’arborescence latérale les sessions d’exécution du même projet directement sous la session de pilotage.",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `Cette session de pilotage possède déjà une orchestration active (${tasks} tâches actives, jusqu’à ${remaining} de plus en parallèle).`,
  "bindPlanExecute.lockedReviewEnabled": "La révision indépendante est activée et verrouillée pour cette orchestration.",
  "bindPlanExecute.lockedReviewDisabled": "La révision indépendante est désactivée et verrouillée pour cette orchestration.",
  "bindPlanExecute.lockedReviewLegacy": "Cette orchestration utilise l’ancien protocole de pilotage et de validation.",
  "bindPlanExecute.promptLabel": "Tâche ou consignes complémentaires (facultatif)",
  "bindPlanExecute.promptHint": "Facultatif. Laissez vide pour poursuivre à partir du contexte actuel de la session de pilotage.",
  "bindPlanExecute.submit": "Associer l’orchestration",
  "bindPlanExecute.submitExtend": "Ajouter des sessions d’exécution",
  "bindPlanExecute.binding": "Association…",
  "bindPlanExecute.footerHint": "Les conversations existantes restent intactes et reçoivent les instructions du protocole d’orchestration.",
  "bindPlanExecute.plannerRequired": "Sélectionnez une session de pilotage éligible.",
  "bindPlanExecute.extendExecRequired": "Sélectionnez au moins une session d’exécution à ajouter à l’orchestration active.",
  "bindPlanExecute.deliveryBlocked": "L’orchestration a été enregistrée, mais l’envoi à la session de pilotage a échoué. Réessayez.",
  "orchInfo.title": "Détails de l’orchestration",
  "orchInfo.intro": "Consultez les sessions de pilotage, de révision et d’exécution participant à cette orchestration.",
  "orchInfo.refresh": "Actualiser",
  "orchInfo.loading": "Chargement des détails de l’orchestration…",
  "orchInfo.loadFailed": "Impossible de charger les détails de l’orchestration pour le moment. Veuillez réessayer.",
  "orchInfo.empty": "Cette session ne participe à aucun flux d’orchestration.",
  "orchInfo.workflowsLabel": "Flux d’orchestration",
  "orchInfo.workflowTab": (n: number) => `Flux n° ${n}`,
  "orchInfo.workflowId": "ID du flux",
  "orchInfo.copyWorkflowId": "Copier l’ID du flux",
  "orchInfo.copySessionId": "Copier l’ID de session",
  "orchInfo.round": (n: number) => `Tour ${n}`,
  "orchInfo.currentSession": "Actuelle",
  "orchInfo.archived": "Archivée",
  "orchInfo.sessionMissing": "Cette session n’est plus disponible.",
  "orchInfo.queuedCount": (n: number) => `${n} en attente`,
  "orchInfo.worktreeLabel": (name: string) => `Worktree : ${name}`,
  "orchInfo.plannerRole": "Session de pilotage",
  "orchInfo.reviewerRole": "Session de révision",
  "orchInfo.executorsRole": "Sessions d’exécution",
  "orchInfo.ownerRole": "Session initiatrice",
  "orchInfo.executorCount": (n: number) => `${n} au total`,
  "orchInfo.reviewerPending": "Pas encore créée. Créée automatiquement lors de l’envoi d’un rapport d’exécution.",
  "orchInfo.reviewerDisabled": "La révision indépendante est désactivée pour cette orchestration.",
  "orchInfo.reviewerLegacy": "Mode hérité : la révision est assurée directement par la session de pilotage.",
  "orchInfo.executorPending": "Pas encore créée. Créée automatiquement lorsque la session de pilotage attribue une tâche.",
  "orchInfo.taskLabel": "Tâche",
  "orchInfo.summaryLabel": "Résumé",
  "orchInfo.footerHint": "Ouvrez n’importe quelle session active ci-dessus pour consulter sa conversation.",
  "orchInfo.state.planning": "Planification",
  "orchInfo.state.executing": "Exécution",
  "orchInfo.state.reported": "Rapport transmis",
  "orchInfo.state.reviewing": "Révision",
  "orchInfo.state.summarizing": "Synthèse",
  "orchInfo.state.awaitingConfirmation": "En attente de confirmation",
  "orchInfo.state.blocked": "Bloquée",
  "orchInfo.state.completed": "Terminée",
  "orchInfo.state.stopped": "Arrêtée",
  "orchInfo.reviewMode.enabled": "Révision indépendante activée",
  "orchInfo.reviewMode.disabled": "Révision indépendante désactivée",
  "orchInfo.reviewMode.legacy": "Pilotage et révision hérités",
  "orchInfo.reviewStatus.pending": "Révision en attente",
  "orchInfo.reviewStatus.passed": "Révision validée",
  "orchInfo.reviewStatus.changesRequested": "Modifications demandées",
  "orchInfo.reviewStatus.blocked": "Révision bloquée",
  "orchInfo.worktree.shared": "Worktree partagé",
  "orchInfo.worktree.each": "Worktrees séparés",
  "launch.splitTasks": "Diviser automatiquement en plusieurs tâches",
  "launch.splitTasksHint": "La session de pilotage propose des tâches indépendantes. Vérifiez les instructions, les agents, les modèles et l’effort de raisonnement avant de lancer l’exécution.",
  "launch.splitReview": "Vérifier les tâches à exécuter",
  "launch.splitReviewHint": "La session de pilotage coordonne toutes les tâches. La révision indépendante dépend des paramètres d’orchestration. L’exécution commence après votre confirmation.",
  "launch.splitConfirmed": "Ces tâches ont été confirmées.",
  "launch.splitClosed": "Cette proposition n’est plus en attente de confirmation.",
  "launch.splitRetry": "Réessayer les envois en attente",
  "launch.splitSharedDirectory": "Toutes les sessions d’exécution utilisent le répertoire de travail de la session de pilotage et partagent son arbre de travail si cette option est activée.",
  "launch.createIn": "Créer dans",
  "launch.workingDirectory": "Chemin du dossier de travail",
  "launch.createAndStart": "Créer et démarrer",
  "launch.planExecuteTaskHint": "Décrivez la tâche, les exigences et les critères de validation pour la session de pilotage.",
  "launch.planExecuteResult": "La session de pilotage démarre en premier et crée la session d’exécution une fois le plan prêt.",
  "launch.planExecuteWorktreeHint": "Les nouveaux worktrees partent du commit actuel, sans les modifications non validées. En cas d’échec de création, la session concernée ne démarre pas.",
  "launch.workflowDirectorySharedHint": "Toutes les sessions d’orchestration partagent un nouveau répertoire et une nouvelle branche.",
  "launch.workflowDirectoryEachHint": "La session de pilotage et chaque session d’exécution disposent de leur propre worktree et de leur propre branche.",
  "launch.legacyPlanTitle": "Pilotage et validation",
  "launch.planTitle": "Pilotage",
  "launch.reviewTitle": "Révision",
  "launch.reviewEnabled": "Activer une révision indépendante",
  "launch.reviewEnabledHint": "Un réviseur distinct vérifie les rapports et demande les corrections. La session de pilotage suit la progression et résume les livrables.",
  "launch.reviewDisabledHint": "Les rapports d’exécution sont transmis directement à la session de pilotage pour la synthèse des livrables. Aucune révision indépendante n’est effectuée.",
  "chat.origin.review": "Révision",
  "launch.execTitle": "Exécution",
  "launch.legacyPlanExecuteIntro": "Une session de pilotage distincte dirige le travail, vérifie le résultat et demande les corrections nécessaires.",
  "launch.planExecuteIntro": "La session de pilotage organise le travail et résume les livrables. La révision indépendante est facultative.",
  "chat.origin.plan": "Pilotage",
  "chat.origin.exec": "Exécution",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "Appelants",
  "knowledge.callees": "Symboles appelés",
  "knowledge.explore": "Explorer le code",
  "knowledge.exploreHint": "Décrivez une fonctionnalité ou un enchaînement, ou indiquez un fichier ou un symbole…",
  "knowledge.impact": "Analyse des impacts",
  "knowledge.path": "Chemin d’appel",
  "knowledge.target": "Rechercher un symbole cible…",
  "knowledge.depth": "Profondeur de parcours",
  "knowledge.noPath": "Aucun chemin d’appel orienté trouvé dans l’index.",
  "knowledge.watching": "Synchronisation automatique active",
  "knowledge.onDemand": "Synchronisation avant les requêtes",
  "knowledge.overview": "Vue d’ensemble",
  "knowledge.uncertain": "Relation déduite",
  "knowledge.kind": "Type de symbole",
  "knowledge.language": "Langage",
  "knowledge.results": "Résultats",
  "knowledge.resultLarge": "Le résultat est trop volumineux pour être affiché. Précisez la requête ou réduisez la profondeur de parcours.",
  "knowledge.queryFailed": "La requête de code a échoué. Réessayez ou synchronisez l’index.",
  "knowledge.liveHelp": "Les modifications sont synchronisées tant que le processus de requête est actif. Après son arrêt pour inactivité, la requête suivante rattrape les changements.",
  "knowledge.startHelp": "Activez l’indexation pour rechercher du code, suivre les appels et analyser les impacts d’une modification. L’analyse s’exécute sur le serveur sans modèle d’IA.",
  "knowledge.title": "Graphe du code",
  "knowledge.intro": "Explorez les relations du code et associez-les aux décisions de conception enregistrées.",
  "knowledge.setup": "Installez CodeGraph sur ce serveur pour activer l’indexation des projets.",
  "knowledge.downloadNotice": "Télécharge le moteur CodeGraph vérifié depuis GitHub. L’indexation reste sur cette machine ; la télémétrie et la recherche de mises à jour sont désactivées.",
  "knowledge.install": "Télécharger CodeGraph",
  "knowledge.installing": "Téléchargement et installation…",
  "knowledge.directory": "Répertoire de travail",
  "knowledge.enable": "Activer l’indexation",
  "knowledge.disable": "Désactiver l’indexation",
  "knowledge.sync": "Synchroniser",
  "knowledge.ready": "Prêt",
  "knowledge.disabled": "Désactivé",
  "knowledge.indexing": "Indexation…",
  "knowledge.syncing": "Synchronisation…",
  "knowledge.failed": "Échec",
  "knowledge.symbols": "Symboles",
  "knowledge.files": "Fichiers",
  "knowledge.edges": "Relations",
  "knowledge.search": "Rechercher un symbole ou un chemin de fichier…",
  "knowledge.searchButton": "Rechercher",
  "knowledge.noResults": "Aucun symbole correspondant.",
  "knowledge.selectSymbol": "Sélectionnez un symbole pour consulter sa source, ses relations et les articles associés.",
  "knowledge.source": "Source",
  "knowledge.incoming": "Relations entrantes",
  "knowledge.outgoing": "Relations sortantes",
  "knowledge.noEdges": "Aucune relation indexée.",
  "knowledge.analysisNote": "Les relations proviennent d’une analyse statique et peuvent être incomplètes ou incertaines.",
  "knowledge.changed": "Le fichier a changé pendant la requête. Synchronisez à nouveau avant d’utiliser les numéros de ligne ou de confirmer la vérification.",
  "knowledge.truncated": "Cet affichage est limité. Certaines relations ou lignes de code sont omises.",
  "knowledge.linkMemory": "Associer un article",
  "knowledge.chooseMemory": "Choisir un article",
  "knowledge.noLinks": "Aucune association au code. Vous pouvez associer un article depuis le détail d’un symbole.",
  "knowledge.inspect": "Vérifier le code et l’article",
  "knowledge.unlink": "Supprimer l’association",
  "knowledge.codeReferences": "Références au code",
  "knowledge.refresh": "Actualiser",
  "knowledge.current": "Inchangé",
  "knowledge.review": "À vérifier",
  "knowledge.unavailable": "Indisponible",
  "knowledge.reviewHelp": "Comparez cet article au code affiché. La confirmation enregistre la version actuelle du fichier sans modifier le texte de l’article.",
  "knowledge.confirmReview": "Confirmer la vérification",
  "knowledge.agentHint": "Les agents peuvent utiliser vkb search \"sujet\" dans ce répertoire. Les requêtes synchronisent les index activés et renvoient séparément le code et les articles de la base de connaissances.",
  "knowledge.busy": "Une tâche d’indexation est en cours. Vous pouvez fermer cette page ou désactiver l’indexation pour arrêter la tâche.",
  "knowledge.disabledHelp": "Activez l’indexation de ce répertoire pour interroger le code. La désactivation conserve l’index et les associations aux articles.",
  "knowledge.conflict": "Le code ou l’article a changé. Rechargez les deux avant d’enregistrer cette association.",
  "knowledge.symbolMissing": "Le symbole ou la source n’est plus disponible. Synchronisez et relancez la recherche.",
  "knowledge.directoryMissing": "Ce répertoire de travail est introuvable ou a changé. Vérifiez les chemins du projet et de la session.",
  "knowledge.partial": "L’index est incomplet. Synchronisez à nouveau et vérifiez que les fichiers source sont lisibles.",
  "knowledge.interrupted": "La tâche précédente a été interrompue. Synchronisez pour réessayer.",
  "knowledge.checksum": "La somme de contrôle du téléchargement ne correspond pas. Le moteur n’a pas été installé.",
  "knowledge.downloadFailed": "Impossible de télécharger CodeGraph. Vérifiez la connexion du serveur à GitHub et réessayez.",
  "knowledge.timeout": "Le délai d’indexation a été dépassé. Vérifiez la taille du dépôt et réessayez.",
  "knowledge.error": "L’opération a échoué. Vérifiez les droits d’accès aux répertoires et le moteur sur le serveur, puis réessayez.",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "Projets et sessions",
  "memory.up": "Remonter d’un niveau",
  "memory.manualGroup": "Création manuelle",
  "memory.legacyGroup": "Entrées fusionnées précédemment",
  "memory.unknownProject": "Projet source inconnu",
  "nb.addLink": "Insérer un lien",
  "nb.attach": "Joindre un fichier",
  "nb.browse": "Parcourir",
  "nb.chooseNote": "Commencez par une note",
  "nb.closeHint": "Retirer cette base de connaissances de la liste. Ses fichiers restent sur le disque.",
  "nb.closeVault": "Fermer la base de connaissances",
  "nb.conflict": "Le fichier a été modifié dans une autre application. Votre brouillon est conservé. Rechargez le fichier ou enregistrez le brouillon dans une nouvelle note.",
  "nb.copyTo": "Copier dans une base de connaissances locale",
  "nb.createVault": "Créer une base de connaissances",
  "nb.destination": "Chemin de destination",
  "nb.download": "Télécharger",
  "nb.downloadHint": "Téléchargez cette pièce jointe pour l’ouvrir dans une autre application.",
  "nb.empty": "Ouvrez un dossier pour commencer à écrire, ou créez une base de connaissances.",
  "nb.emptyImport": "Aucun fichier pouvant être importé n’a été sélectionné.",
  "nb.emptyNotes": "Les notes sont enregistrées au format Markdown.",
  "nb.emptyOutline": "Les titres du document apparaîtront ici.",
  "nb.emptyTrash": "La corbeille est vide.",
  "nb.error": "Impossible d’accéder à la base de connaissances. Vérifiez la connexion et le dossier, puis réessayez.",
  "nb.exists": "La destination existe déjà. Choisissez un autre nom ou dossier.",
  "nb.favorites": "Favoris",
  "nb.files": "Fichiers",
  "nb.folder": "Dossier",
  "nb.generatedHint": "Des connaissances organisées à partir de vos sessions, avec leurs sources et leur historique de révision.",
  "nb.homeHint": "Parcourez la base de connaissances des sessions et les bases de connaissances locales.",
  "nb.homeSearch": "Rechercher dans les connaissances des sessions et les notes locales…",
  "nb.layout": "Affichage",
  "nb.layoutCards": "Cartes",
  "nb.layoutList": "Liste",
  "nb.loadMore": "Charger la suite",
  "nb.import": "Importer",
  "nb.importFiles": "Choisir des fichiers",
  "nb.importFolder": "Choisir un dossier",
  "nb.importHint": "Les fichiers sont copiés dans le dossier choisi. Les fichiers existants ne sont jamais écrasés ; les dossiers de configuration masqués sont ignorés.",
  "nb.imported": "Importés",
  "nb.imports": "Historique des importations",
  "nb.importsEmpty": "Aucune importation pour le moment.",
  "nb.importRoot": "Racine de la base de connaissances",
  "nb.importBusy": "Une importation est déjà en cours pour cette base de connaissances.",
  "nb.importDelete": "Supprimer l’entrée",
  "nb.importDeleteConfirm": "Supprimer cette entrée d’importation ? Les fichiers déjà importés ne sont pas supprimés.",
  "nb.importDone": "Importation terminée",
  "nb.importDuration": (seconds: string) => `${seconds} s`,
  "nb.importFailed": "Échec de l’importation",
  "nb.importFilePending": "Non importé",
  "nb.importHideFiles": "Masquer les fichiers",
  "nb.importInterruptedHint": "L’importation s’est arrêtée avant la fin.",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total} fichiers`,
  "nb.importShowFiles": (count: string) => `Fichiers (${count})`,
  "nb.importSkipHidden": "Fichier ou dossier masqué",
  "nb.importStatusCancelled": "Annulée",
  "nb.importStatusCompleted": "Terminée",
  "nb.importStatusFailed": "Échouée",
  "nb.importStatusInterrupted": "Interrompue",
  "nb.importStatusRunning": "Importation en cours",
  "nb.incomplete": "L’opération n’a pas pu aboutir. Vérifiez les fichiers et réessayez.",
  "nb.info": "Détails de la note",
  "nb.invalid": "Le nom ou le chemin n’est pas valide.",
  "nb.links": "Liens sortants",
  "nb.local": "Fichiers locaux",
  "nb.localVaults": "Bases de connaissances locales",
  "nb.move": "Renommer ou déplacer",
  "nb.moveHint": "Indiquez un chemin relatif à la racine de la base de connaissances. Les liens existants sont mis à jour lors du déplacement du fichier ou du dossier.",
  "nb.name": "Nom",
  "nb.newFolder": "Nouveau dossier",
  "nb.newNote": "Nouvelle note",
  "nb.noLinks": "Aucune note liée pour le moment.",
  "nb.tags": "Étiquettes",
  "nb.notes": "Notes",
  "nb.openVault": "Ouvrir une base de connaissances",
  "nb.outline": "Plan",
  "nb.quickOpen": "Ouverture rapide",
  "nb.readOnly": "Ce fichier ne peut pas être modifié comme une note Markdown en UTF-8.",
  "nb.recent": "Notes récentes",
  "nb.restore": "Restaurer",
  "nb.reload": "Recharger depuis le disque",
  "nb.root": "Chemin du dossier",
  "nb.rootHint": "Choisissez un dossier sur l’ordinateur connecté. Les fichiers Markdown et les pièces jointes restent à leur emplacement actuel.",
  "nb.saveCopy": "Enregistrer comme nouvelle note",
  "nb.saved": "Enregistré sur le disque",
  "nb.saving": "Enregistrement…",
  "nb.search": "Rechercher des notes…",
  "nb.searchAllVaults": "Toutes les bases de connaissances",
  "nb.searchCount": (count: string) => `${count} résultats`,
  "nb.searchEmpty": "Aucune note ne correspond à cette recherche.",
  "nb.searchEmptyAll": "Aucun résultat ne correspond à cette recherche.",
  "nb.searchFuzzy": "Aucune correspondance exacte. Voici des résultats approximatifs.",
  "nb.searchLine": (line: string) => `Ligne ${line}`,
  "nb.searchMatches": (count: string) => `${count} occurrences`,
  "nb.searchMore": "Seuls les premiers résultats sont listés. Affinez la recherche pour voir les suivants.",
  "nb.searchRelated": "Notes liées",
  "nb.searchResults": "Résultats de recherche",
  "nb.searchScope": "Portée de la recherche",
  "nb.searchThisVault": "Cette base de connaissances",
  "nb.skipped": "Ignorés",
  "nb.split": "Vue partagée",
  "nb.tooLarge": "Le fichier ou la sélection dépasse les limites de la base de connaissances.",
  "nb.trash": "Corbeille",
  "nb.trashHint": "Déplacer cet élément dans la corbeille de la base de connaissances. Vous pourrez le restaurer ultérieurement.",
  "nb.unsaved": "Modifications non enregistrées",
  "nb.vaults": "Bases de connaissances",
  "nb.view": "Mode d’affichage",
  "nb.welcome": "Vos bases de connaissances",
  "nb.welcomeText": "Écrivez librement, reliez vos idées et conservez vos notes dans des fichiers locaux ordinaires. Ouvrez un dossier Markdown existant ou importez vos documents dans une nouvelle base de connaissances.",
  "memory.globalMemory": "Base de connaissances des sessions",
  "memory.collections": "Sessions archivées",
  "memory.collectionConversation": "Conversation",
  "memory.collectionEmptyEntries": "Cette conversation n'a pas encore d'articles de connaissance.",
  "memory.collapseAllProjects": "Réduire tous les projets",
  "memory.expandAllProjects": "Développer tous les projets",
  "memory.title": "Base de connaissances",
  "memory.add": "Ajouter à la base de connaissances",
  "memory.intro": "Organisez les connaissances par projet et par session. Les articles enregistrés restent indépendants de leurs sources et peuvent être modifiés manuellement.",
  "memory.entries": "Articles de connaissance",
  "memory.emptyJobs": "Aucune synthèse pour le moment.",
  "memory.jobs": "Historique des synthèses",
  "memory.empty": "Aucun article correspondant. Générez des articles à partir d’une session ou créez-en un manuellement.",
  "memory.emptyDetail": "Sélectionnez un article pour consulter son contenu, ses liens et ses sources.",
  "memory.new": "Nouvel article",
  "memory.titleField": "Titre",
  "memory.summary": "Résumé",
  "memory.content": "Contenu (Markdown)",
  "memory.tags": "Étiquettes (séparées par des virgules)",
  "memory.related": "Articles associés",
  "memory.sources": "Sources",
  "memory.history": "Historique des révisions",
  "memory.restore": "Restaurer cette révision",
  "memory.restoreConfirm": "Restaurer cette révision en créant une nouvelle version ? La version actuelle restera dans l’historique.",
  "memory.deleteConfirm": "Supprimer cet article et ses révisions ? Les sessions sources seront conservées.",
  "memory.groupDeleteConfirm": (count: string) => `Supprimer les ${count} articles de connaissance de ce groupe ? Le projet ou la session est conservé.`,
  "memory.export": "Exporter en Markdown",
  "memory.selectAgent": "Agent",
  "memory.model": "Modèle (facultatif)",
  "memory.modelHint": "Laissez ce champ vide pour utiliser le modèle configuré dans l’agent.",
  "memory.compile": "Organiser et enregistrer",
  "memory.compileHelp": "L’agent sélectionné traitera cette session. Une nouvelle génération remplacera les entrées déjà générées pour cette session, y compris les modifications manuelles. Le texte de la session sera envoyé au modèle par l’intermédiaire de l’agent configuré.",
  "memory.unavailable": "Non installé ou non configuré",
  "memory.allTags": "Toutes les étiquettes",
  "memory.updated": "Mise à jour récente",
  "memory.titleSort": "Titre",
  "memory.sourceNote": "Cet instantané conserve le texte utilisé pour la synthèse, même si la session d’origine est supprimée.",
  "memory.noKnowledge": "Aucune connaissance réutilisable n’a été extraite. Les entrées précédemment générées pour cette session ont été supprimées.",
  "memory.queued": "En attente de démarrage",
  "memory.cancelling": "Annulation en cours",
  "memory.schedulingHint": "Différentes sessions peuvent être traitées en parallèle. Une nouvelle demande annule toute tâche inachevée pour cette session et la remplace.",
  "memory.waitingHint": "Cette tâche démarrera automatiquement une fois la tâche précédente de cette session arrêtée.",
  "memory.running": "En cours",
  "memory.completed": "Terminé",
  "memory.failed": "Échec",
  "memory.cancelled": "Annulé",
  "memory.extract": "Extraction des thèmes",
  "memory.merge": "Fusion des connaissances",
  "memory.commit": "Enregistrement des articles",
  "memory.done": "Enregistré",
  "memory.closeHint": "Vous pouvez fermer cette fenêtre pendant le traitement et suivre sa progression dans l’historique des synthèses.",
  "memory.conflict": "Cet article a changé pendant l’opération. Rechargez-le avant de réessayer ; vos modifications n’ont pas été enregistrées.",
  "memory.duplicate": "Un article porte déjà ce titre. Ouvrez-le pour y intégrer le contenu.",
  "memory.notFound": "Cet article, cette source ou cette tâche n’existe plus.",
  "memory.noTranscript": "Aucune conversation lisible n’est disponible pour cette session.",
  "memory.agentUnavailable": "L’agent choisi est indisponible. Vérifiez le chemin de son exécutable dans les paramètres.",
  "memory.invalid": "Certains champs ou liens sont invalides. Vérifiez le titre, le contenu et les articles associés.",
  "memory.processFailed": "L’agent n’a pas pu terminer. Vérifiez sa connexion, son modèle et ses paramètres CLI, puis réessayez.",
  "memory.timeout": "Le délai de l’agent est dépassé. Réessayez avec un modèle disponible ou une conversation plus courte.",
  "memory.interrupted": "La synthèse a été interrompue. Réessayez à partir de l’instantané source enregistré.",
  "memory.tooLarge": "La source, le contexte ou la sortie dépasse la taille prise en charge. Aucun contenu n’a été tronqué ni enregistré.",
  "memory.invalidOutput": "L’agent a renvoyé des données structurées invalides. Rien n’a été enregistré ; réessayez ou choisissez un autre agent.",
  "memory.loadError": "Impossible de charger la base de connaissances. Vérifiez la connexion et réessayez.",
  "memory.unsaved": "Abandonner les modifications non enregistrées ?",
  "memory.source": "Instantané source",

  // ── Common ──
  "common.cancel": "Annuler", // Cancel
  "common.confirm": "OK", // OK
  "common.delete": "Supprimer", // Delete
  "common.save": "Enregistrer", // Save
  "common.create": "Créer", // Create
  "common.close": "Fermer", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "Copier au format Markdown",
  "chat.copyEntireMessage": "Copier tout le message",
  "chat.quoteSelection": "Citer dans la réponse",
  "chat.imageViewOriginal": "Afficher l’image originale",
  "chat.imageCopy": "Copier l’image",
  "chat.imageSave": "Enregistrer l’image",
  "chat.imageActionFailed": "Impossible d’effectuer cette opération sur l’image. Veuillez réessayer.",
  "chat.openInVelaTerm": "Ouvrir dans VelaTerm",
  "chat.openWithDefaultApp": "Ouvrir avec l’application par défaut",
  "chat.openWithDefaultAppFailed": "Impossible d’ouvrir ce fichier avec l’application par défaut.",
  "clipboard.unresponsive":
    "L'application source du presse-papiers ne répond pas : rien n'a été collé. Veuillez réessayer dans un instant.",
  "service.restartedNotice":
    "Le service d’arrière-plan a redémarré de manière inattendue ; les sessions précédemment en cours ont été arrêtées.",
  "common.copy": "Copier", // Copy
  "common.cut": "Couper", // Cut
  "common.paste": "Coller", // Paste
  "common.selectAll": "Tout sélectionner", // Select All
  "common.copied": "Copié", // Copied
  "common.copyFailed": "La copie a échoué. Veuillez réessayer.",
  "chat.sync.connecting": "Connexion à l'hôte…",
  "chat.sync.loading": "Synchronisation de la conversation…",
  "chat.sync.slow": "En attente de la réponse de l'hôte",
  "chat.sync.retryingIn": (seconds: number) => `Nouvelle tentative dans ${seconds} s…`,
  "chat.sync.failed": "Échec de la synchronisation. Les messages déjà chargés restent disponibles.",
  "chat.sync.history": "Charger les messages précédents",
  "chat.rail.title": "Vos messages",
  "chat.rail.imageMessage": "Message avec image",
  "chat.rail.emptyMessage": "Message vide",
  "chat.rail.loading": "Chargement des messages précédents…",
  "chat.rail.unavailable": "Ce message n’est plus disponible.",
  "chat.rail.failed": "Impossible de charger ce message.",
  "chat.submission.updateRequired": "Mettez le serveur à jour avant d’envoyer des messages depuis ce client.",
  "chat.submission.sending": "Envoi en cours…",
  "chat.submission.sent": "Envoyé",
  "chat.submission.queued": "En attente",
  "chat.submission.failed": "Échec de l’envoi",
  "chat.submission.unknown": "Envoi non confirmé",
  "chat.submission.stopPreviousAndRetry": "Arrêter l’agent précédent et réessayer",
  "chat.submission.check": "Vérifier l’état",
  "common.retry": "Réessayer", // Retry
  "common.experimental": "Expérimental",
  "common.refresh": "Actualiser", // Refresh
  "common.loading": "Chargement…", // Loading…
  "common.prev": "Précédent", // Previous
  "common.next": "Suivant", // Next
  "common.on": "Activé", // On
  "common.off": "Désactivé", // Off
  "common.gotIt": "Compris", // Got it
  "common.rename": "Renommer", // Rename
  "common.edit": "Modifier", // Edit
  "common.open": "Ouvrir", // Open
  "common.session": "Session", // Session

  // ── Session types and status ──
  "kind.terminal": "Terminal", // Terminal
  "kind.browser": "Navigateur", // Browser
  "status.idle": "Inactif", // Idle
  "status.running": "En cours", // Running
  "status.exited": "Terminé", // Exited
  "status.error": "Erreur", // Error
  "status.working": "En traitement", // Working
  "status.asking": "Confirmation requise", // Needs confirmation
  "status.waiting": "Consulté", // Viewed
  "status.awaitingParent": "En attente de la session parente", // Waiting for parent session
  "status.awaitingChildren": "En attente des sessions enfants", // Waiting for child sessions
  "status.reported": "Rapport transmis",
  "status.background": "Tâches en arrière-plan en cours", // Background tasks running
  "status.unavailable": "État indisponible",
  "indicator.unread": "Non lu · à consulter", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `Compilé le ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `Versions incohérentes : frontend v${frontend} ≠ backend v${backend} — recompilez ou redéployez de façon synchronisée.`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `Rechargement à chaud à ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) =>
    `Suivre le système (actuellement ${resolved})`, // Follow system (currently {resolved})
  "titlebar.themeDark": "Sombre", // Dark
  "titlebar.themeClassicDark": "Sombre classique", // Classic Dark
  "titlebar.themeLight": "Clair", // Light
  "titlebar.browser": "Navigateur intégré", // Built-in Browser
  "titlebar.remoteAccess": "Accès distant (navigateur)", // Remote Access (Browser)
  "titlebar.connectRemote": "Se connecter à un serveur distant", // Connect to Remote Server
  "titlebar.mirrored": "Miroir", // Mirrored
  "titlebar.mirroredHint":
    "La duplication est activée : onglets, volets et session active suivent l'hôte. Le commutateur se trouve sur l'hôte.", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `Miroir par ${n}`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `${n} client${n === 1 ? "" : "s"} distant${n === 1 ? " est connecté" : "s sont connectés"}. Les onglets, les divisions et la session active sont partagés, et chaque côté peut les réorganiser.`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "Clients connectés", // Attached clients
  "titlebar.clientUnnamed": "Client sans nom", // Unnamed client
  "titlebar.clientSince": (time: string) => `depuis ${time}`, // since {time}
  "titlebar.feedback": "Votre avis", // Feedback
  "titlebar.share": "Partager", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "Fichier", // File
  "menubar.terminal": "Terminal",
  "menubar.help": "Aide", // Help
  "menubar.newTerminal": "Nouveau terminal", // New Terminal
  "menubar.visitWebsite": "Visiter le site web", // Visit Website
  "menubar.sendFeedback": "Envoyer un commentaire", // Send Feedback
  "menubar.clearBadges": "Effacer les pastilles de notification", // Clear Notification Badges
  "share.title": "Partager VelaTerm", // Share VelaTerm
  "share.subtitle":
    "Nous sommes une petite équipe derrière VelaTerm. Si vous l’appréciez, partagez VelaTerm autour de vous. Nous aider à nous faire connaître compte énormément pour notre équipe. Merci pour votre soutien ! ❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "Copier le lien", // Copy link
  "share.openLinkFailed": "Impossible d’ouvrir ce lien. Faites un clic droit dessus pour copier l’adresse.", // Could not open this link…
  "share.copied": "Copié !", // Copied!
  "share.wechatMoments": "Moments WeChat",
  "share.weibo": "Weibo",
  "share.xiaohongshu": "Xiaohongshu",
  "share.xiaohongshuAction":
    "Copier le texte et le lien, puis ouvrir le Centre des créateurs Xiaohongshu",
  "share.wechatQrTitle": "Partager dans les Moments WeChat",
  "share.wechatQrHint":
    "Scannez le code avec WeChat, ouvrez le lien, puis choisissez de le partager dans les Moments.",
  "share.backToPlatforms": "Retour aux options de partage",
  "titlebar.appearance": "Apparence", // Appearance
  "titlebar.showLeft": "Afficher la barre latérale", // Show sidebar
  "titlebar.hideLeft": "Masquer la barre latérale", // Hide sidebar
  "titlebar.showRight": "Afficher le panneau d'infos", // Show info panel
  "titlebar.hideRight": "Masquer le panneau d'infos", // Hide info panel
  "titlebar.searchPlaceholder": "Rechercher sessions, contenus et connaissances…",
  "titlebar.searchTitle": (shortcut: string) => `Rechercher sessions, contenus et connaissances (${shortcut})`,
  "titlebar.remoteConnectionTitle": "Connexion distante", // Remote connection
  "titlebar.remoteHostLabel": "Hôte", // Host
  "titlebar.remoteBuildLabel": "Version", // Version
  "titlebar.remoteMirrorLabel": "Mode miroir", // Mirroring
  "titlebar.remoteMirrorOn": "Actif", // Active
  "titlebar.remoteMirrorOff": "Désactivé", // Off
  "titlebar.copyAddress": "Copier l'adresse", // Copy address
  "titlebar.addressCopied": "Copié", // Copied
  "titlebar.winMinimize": "Réduire", // Minimize
  "titlebar.winMaximize": "Agrandir", // Maximize
  "titlebar.winRestore": "Restaurer", // Restore
  "titlebar.winClose": "Fermer", // Close

  // ── Settings ──
  "settings.title": "Paramètres", // Settings
  "settings.catTerminal": "Terminal", // Terminal
  "settings.catBehavior": "Comportement", // Behavior
  "settings.catAgents": "Agents", // Agents
  "settings.catPlugins": "Extensions",
  "settings.agentDefaultsTitle": "Valeurs par défaut des nouvelles sessions",
  "settings.referSummaryTitle": "Contexte des références de session",
  "settings.referSummaryMode": "Mode de contexte",
  "settings.referSummaryFull": "Transcription intégrale",
  "settings.referSummaryFirst": "Résumer d’abord",
  "settings.referSummaryAgent": "Agent de synthèse",
  "settings.referSummaryHint":
    "Par défaut, vrefer --ask transmet la transcription intégrale à l’agent qui répond. « Résumer d’abord » utilise l’unique agent, modèle et niveau de réflexion choisis ici pour la compresser ; la réponse finale reçoit aussi des extraits pertinents du texte original.",
  "settings.permDefault": "Défaut", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `Lance avec ${flag}. Ignore toutes les confirmations de permission — à utiliser avec prudence.`, // YOLO flag hint
  "settings.permViaEnvHint":
    "Ignore toutes les confirmations de permission via injection de config (pas de flag CLI). S'applique au lancement de cette session.",
  "settings.permViaAnswerHint":
    "Approuve toutes les demandes d'autorisation dans la vue de conversation, y compris les commandes qui dépassent l'espace de travail. À utiliser avec prudence.",
  "settings.catGeneral": "Général", // General
  "settings.cliLabel": "Commande shell",
  "settings.cliInstall": "Installer la commande ‘vela’",
  "settings.cliUninstall": "Désinstaller la commande ‘vela’",
  "settings.cliInstalledAt": (path: string) => `Installée dans ${path}`,
  "settings.cliConflict": (path: string) =>
    `Une autre commande ‘vela’ existe déjà dans ${path}. VelaTerm ne la remplacera pas.`,
  "settings.cliHint":
    "Ajoute `vela <chemin-du-projet>` au PATH, comme la commande `code` de VS Code.",
  "settings.agentArgsHint":
    "Arguments de lancement par défaut appliqués aux nouvelles sessions de chaque type d'agent. Les arguments définis par session lors de la création ou de la modification les remplacent. Laisser vide pour aucun.", // Agent default launch args hint
  "settings.agentPathLabel": "Chemin de l'exécutable (facultatif)", // Executable path (optional)
  "settings.agentPathPlaceholder":
    "ex. ~/.local/bin/claude — vide = recherche dans le PATH", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "Si défini, les sessions de ce type se lancent via ce chemin complet au lieu de chercher la commande dans le PATH. Utile quand l'agent est installé mais absent du PATH du shell. Rempli automatiquement après une installation en un clic si l'emplacement est détecté.", // Agent executable path hint
  "settings.agentDefaultView": "Vue par défaut", // Default view
  "settings.agentDefaultViewHint":
    "Vue dans laquelle s'ouvrent les nouvelles sessions de cet agent. Les sessions existantes gardent la vue avec laquelle elles ont été créées.", // Agent default view hint
  "settings.agentShowInMenu": "Afficher dans le menu +",
  "settings.agentShowInMenuHint":
    "Inclure cet agent dans le menu de nouvelle session de la barre latérale. Lorsqu'il est masqué, les sessions existantes restent visibles et continuent de fonctionner.",
  "envVars.label": "Variables d’environnement (facultatif)",
  "envVars.keyPlaceholder": "NOM_VARIABLE",
  "envVars.valuePlaceholder": "Valeur (vide = désactiver l’héritage)",
  "envVars.add": "Ajouter une variable",
  "envVars.remove": "Supprimer la variable",
  "envVars.hint":
    "Appliquées au lancement de cet agent ou de cette session (par exemple ANTHROPIC_BASE_URL ou OPENAI_BASE_URL pour une passerelle IA locale). Laisser une valeur vide supprime la variable héritée du shell.",
  "envVars.invalidKey": (k: string) => `Nom de variable invalide : ${k}`,
  "envVars.protectedKey": (k: string) => `${k} est gérée par VelaTerm et ne peut pas être remplacée.`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "Les conversations DeepSeek passent par OpenCode. Saisissez ici l'adresse et la clé de l'API pour utiliser la même connexion dans toutes les conversations.",
  "settings.deepseekBaseUrl": "Adresse de l'API",
  "settings.deepseekEndpointHint":
    "Laissez l'adresse vide pour utiliser le point de terminaison officiel. Les modifications s'appliquent dès le prochain message.",
  "settings.deepseekApiKey": "Clé API",
  "settings.deepseekKeySaved": "Enregistrée (laisser vide pour la conserver)",
  "settings.deepseekKeyPlaceholder": "Saisissez votre clé API DeepSeek",
  "settings.deepseekRemoveKey": "Supprimer la clé",
  "settings.deepseekSaved": "Enregistré.",
  "settings.deepseekInvalid": "Saisissez une adresse d'API http(s) valide et une clé API sur une seule ligne.",
  "settings.deepseekLocalOnly": "Ces identifiants sont stockés sur l'appareil hôte ; ils ne peuvent donc être modifiés que là.",
  "settings.appearance": "Apparence", // Appearance
  "settings.darkTheme": "Thème sombre", // Dark theme
  "settings.lightTheme": "Thème clair", // Light theme
  "settings.themeClassic": "Classique", // Classic
  "settings.accent": "Accent", // Accent
  "settings.darkAccent": "Accent sombre", // Dark accent
  "settings.lightAccent": "Accent clair", // Light accent
  "settings.accentGreen": "Vert", // Green
  "settings.accentBlue": "Bleu", // Blue
  "settings.accentAmber": "Ambre", // Amber
  "settings.accentViolet": "Violet", // Violet
  "settings.accentAuto": "Suivre le thème", // Follow theme
  "settings.density": "Densité", // Density
  "settings.densityCompact": "Compacte", // Compact
  "settings.densityRegular": "Normale", // Regular
  "settings.densityComfy": "Aérée", // Comfy
  "settings.pane": "Volets", // Panes
  "settings.paneFlush": "Sans bord", // Flush
  "settings.paneCard": "Carte", // Card
  "settings.divider": "Séparateur", // Divider
  "settings.dividerSubtle": "Fin", // Subtle
  "settings.dividerVisible": "Visible", // Visible
  "settings.nav": "Barre latérale", // Sidebar
  "settings.navTree": "Arbre", // Tree
  "settings.navCompact": "Compacte", // Compact
  "settings.tabs": "Onglets", // Tabs
  "settings.tabsHint": "« Unique » réutilise le même onglet pour chaque session ouverte et laisse les autres tourner en arrière-plan. « Multiples » donne à chaque session son propre onglet.", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "Ajout dynamique au filtre d’état",
  "settings.dynamicStatusFilterHint": "Un filtre d’état conserve les sessions qui correspondaient au moment où vous l’avez appliqué. Activé, il ajoute aussi celles qui se mettent à correspondre ensuite. Aucune session n’est retirée lorsque son état change.", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "Unique", // Single
  "settings.tabMulti": "Multiples", // Multi
  "settings.maxLiveTabs": "Background limit", // Background limit
  "settings.maxLiveTabsHint": "Nombre de sessions maintenues en arrière-plan en mode onglet unique. Au-delà de la limite, la session inactive la plus ancienne est fermée ; celles qui travaillent, attendent une action de votre part ou ont une notification non lue sont conservées.", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "Shell par défaut", // Default shell
  "settings.gitbashMinimalHint": "La version minimale intégrée de Git Bash n’inclut pas git, ssh ni curl. Téléchargez le package complet pour en disposer.",
  "settings.spawnConfirm": "Confirm before spawn", // Confirm before spawn
  "settings.spawnConfirmHint": "S’applique aux sessions qu’un agent dérive via vspawn, pas aux onglets que vous ouvrez vous-même. Activé, vous pouvez relire et modifier l’invite avant le démarrage.", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "Confirmer avant de créer la PR",
  "settings.prConfirmBeforeCreateHint": "Activé, la création automatique affiche un aperçu du titre et de la description rédigés par l’IA avant l’envoi. Désactivé, la pull ou merge request est créée directement.",
  "settings.usageAuto": "Usage auto-refresh", // Usage auto-refresh
  "settings.usageRefresh": "Usage refresh", // Usage refresh
  "settings.autoContinue": "Reprendre après réinitialisation", // Continue after limit resets
  "settings.autoContinueHint": "Lorsqu’une limite d’utilisation de 5 heures ou hebdomadaire interrompt Claude ou Codex, la tâche reprend automatiquement après la réinitialisation de la limite.", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "Nettoyer automatiquement les images collées",
  "settings.cleanImagesHint":
    "Les images collées ou déposées dans le terminal sont d'abord enregistrées comme fichiers temporaires (le chemin est envoyé à l'agent). Si activé, les fichiers temporaires de cette session sont supprimés à la fermeture, et les restes de plus de 24 h sont nettoyés au démarrage. Les images des documents ne sont jamais touchées.",
  "settings.cleanImagesNow": "Nettoyer maintenant",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `${n} image(s) temporaire(s) nettoyée(s) (${size} libéré).`,
  "settings.cleanImagesEmpty": "Aucune image temporaire à nettoyer.",
  "settings.imagePasteMode": "Collage d'image",
  "settings.imagePasteUpload": "Coller le chemin",
  "settings.imagePasteAgent": "Collage natif",
  "settings.imagePasteHint":
    "Choisissez ce qui est inséré lors du collage d'une image (bureau local uniquement). Coller le chemin : l'image est enregistrée temporairement et son chemin est inséré dans Claude ou Codex. Collage natif : Claude ou Codex lit le presse-papiers système et affiche son propre repère d'image.",
  "settings.imagePasteRemoteHint":
    "Les sessions distantes collent toujours le chemin du fichier afin que l'agent puisse lire l'image sur sa machine. Le collage natif est réservé au bureau local.",
  "spawn.title": "Démarrer une session enfant",
  "spawn.fromSession": "Session à l’origine de la demande",
  "spawn.promptLabel": "Instructions de la tâche",
  "spawn.agentLabel": "Type de session",
  "spawn.worktreeLabel": "Worktree distinct",
  "spawn.modelLabel": "Modèle",
  "spawn.effortLabel": "Effort de raisonnement",
  "spawn.modelDefault": "Valeur par défaut de l’agent",
  "spawn.modelLoading": "Chargement des modèles…",
  "spawn.modelListUnavailable": "Liste indisponible. Vous pouvez saisir un identifiant.",
  "spawn.launch": "Démarrer la session",
  "spawn.remaining": (n: number) => `${n} autres demandes à examiner`,
  "spawn.notifyTitle": "Session enfant en attente de confirmation",
  "spawn.requestUnavailable": "Cette demande n’a pas d’identifiant. Reconnectez-vous pour la récupérer avant d’y répondre.",
  "spawn.deliveryUncertain": "La tâche initiale a peut-être déjà été envoyée. Ouvrez la session existante pour vérifier son état avant de continuer. Elle ne sera pas renvoyée automatiquement.",
  "spawn.confirmedChoices": "Ce démarrage a déjà été confirmé. Une nouvelle tentative utilisera la même session et les mêmes paramètres de démarrage.",
  "orch.title": "Démarrer plusieurs sessions",
  "orch.notifyTitle": "Démarrage groupé en attente de confirmation",
  "orch.coordinatorName": "État des sessions",
  "orch.sharedSettings": "Paramètres communs",
  "orch.agentLabel": "Agent",
  "orch.modelLabel": "Modèle",
  "orch.effortLabel": "Effort de raisonnement",
  "orch.nameLabel": "Nom de la session",
  "orch.promptLabel": "Instructions de la tâche",
  "orch.worktreeLabel": "Worktree Git",
  "orch.worktreeNone": "Dossier actuel",
  "orch.worktreeShared": "Worktree partagé",
  "orch.worktreeEach": "Un worktree par session",
  "orch.follow": "Utiliser les paramètres communs",
  "orch.overridden": "Paramètres individuels",
  "orch.remove": "Retirer la tâche",
  "orch.launch": (n: number) => `Démarrer ${n} sessions`,
  "orch.modelPlaceholder": "Valeur par défaut de l’agent",
  "orch.effortPlaceholder": "Valeur par défaut de l’agent",
  "launch.terminalHint": "Un terminal classique ouvre le dossier de travail. Il n’exécute pas automatiquement les instructions de la tâche.",
  "launch.optionsError": "Impossible de charger les options. Réessayez avant de démarrer.",
  "launch.singleIntro": "Vérifiez la tâche et les paramètres avant de démarrer une session enfant.",
  "launch.taskHint": "Ces instructions constituent le premier message envoyé à la session enfant.",
  "launch.runtime": "Paramètres d’exécution",
  "launch.directory": "Dossier de travail",
  "launch.directoryCurrentHint": "Les sessions modifient les fichiers dans le dossier d’origine.",
  "launch.directorySharedHint": "Toutes les sessions utilisent le même nouveau dossier et la même branche.",
  "launch.directoryEachHint": "Chaque session dispose de son propre dossier et de sa propre branche.",
  "launch.worktreeHint": "Les worktrees partent du commit actuel, sans les modifications non validées. En cas d’échec de création, le dossier d’origine est utilisé.",
  "launch.singleResult": "La session enfant apparaît sous sa session parente dans la barre latérale.",
  "launch.startError": "Le démarrage a échoué. Vérifiez les paramètres et réessayez.",
  "launch.starting": "Démarrage…",
  "launch.batchIntro": "Vérifiez les paramètres communs, puis sélectionnez chaque tâche pour modifier ses instructions.",
  "launch.sessionCount": (n: number) => `Sessions : ${n}`,
  "launch.batchName": "Nom du groupe de tâches",
  "launch.sharedHint": "S’applique aux sessions sans paramètres individuels.",
  "launch.tasks": "Tâches",
  "launch.incomplete": "À compléter",
  "launch.undoRemove": "Annuler le retrait",
  "launch.taskNumber": (n: number) => `Tâche ${n}`,
  "launch.taskSettings": "Paramètres de cette session",
  "launch.taskAgent": "Agent de cette session",
  "launch.sharedDirectoryLocked": "Toutes les sessions de ce groupe utilisent un même worktree.",
  "launch.resetSettings": "Rétablir les paramètres communs",
  "launch.monitorHint": "Un terminal « État des sessions » indique quelles sessions travaillent ou attendent une saisie. Il ne mesure pas le taux d’achèvement des tâches.",
  "launch.taskIncomplete": (n: number) => `Complétez le nom et les instructions de la tâche ${n}.`,
  "launch.batchResult": "Chaque tâche démarre dans une session interactive distincte.",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "Voir les modifications…",
  "changes.title": "Modifications",
  "changes.loading": "Chargement…",
  "changes.loadingDiff": "Chargement du diff…",
  "changes.noChanges": "Aucune modification",
  "changes.unchangedLines": "Afficher les $ lignes inchangées",
  "changes.refresh": "Actualiser",
  "changes.openFile": "Ouvrir le fichier",
  "changes.notRepo": "Pas un dépôt git",
  "changes.selectFile": "Sélectionnez un fichier",
  "changes.binary": "Fichier binaire — diff par ligne indisponible",
  "changes.commitTitle": (hash: string) => `Commit ${hash}`,

  "git.staged": "Indexé",
  "git.changes": "Modifications",
  "git.untracked": "Fichiers non suivis",
  "git.committed": "Historique des commits",
  "git.conflicts": "Conflits",
  "git.conflictNotice": "Résolvez les conflits avant de créer un commit.",
  "git.filterFiles": "Filtrer par nom de fichier ou chemin",
  "git.noMatchingFiles": "Aucun fichier correspondant",
  "changes.compareAll": "HEAD → Répertoire de travail",
  "changes.compareStaged": "HEAD → Index",
  "changes.compareUnstaged": "Index → Répertoire de travail",
  "changes.compareCommit": "Avant le commit → Après le commit",
  "changes.compareBranch": (base: string) => `Base de fusion avec ${base} → HEAD`,
  "changes.ignoreWhitespace": "Ignorer les espaces",
  "changes.collapseUnchanged": "Replier les lignes inchangées",
  "changes.tooLarge": "Ce fichier dépasse la limite de prévisualisation de 2 MiB.",
  "changes.review.addLine": (range: string) => `Commenter ${range}`,
  "changes.review.addFile": "Ajouter un commentaire",
  "changes.review.gutterHint": (line: number) => `Ajouter un commentaire de revue à la ligne ${line}`,
  "changes.review.sideOriginal": "Avant",
  "changes.review.sideModified": "Après",
  "changes.review.fieldLabel": "Commentaire de revue",
  "changes.review.placeholder": "Rédigez vos retours pour l'agent (Entrée pour enregistrer, Maj+Entrée pour une nouvelle ligne)…",
  "changes.review.save": "Enregistrer le commentaire",
  "changes.review.cancel": "Annuler",
  "changes.review.edit": "Modifier",
  "changes.review.remove": "Supprimer",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "1 commentaire de revue" : `${count} commentaires de revue sur ${files} fichiers`,
  "changes.review.showList": "Liste des commentaires",
  "changes.review.hideList": "Masquer la liste",
  "changes.review.clearAll": "Tout effacer",
  "changes.review.targetAgent": "Session cible",
  "changes.review.sendTo": (agent: string) => `Envoyer à ${agent}`,
  "changes.review.pasteTo": (agent: string) => `Coller dans ${agent}`,
  "changes.review.sending": "Envoi…",
  "changes.review.copy": "Copier la revue",
  "changes.review.copied": "Copié",
  "changes.review.noAgent": "Ouvrez ou démarrez une session d'agent dans ce dépôt pour envoyer les commentaires directement.",
  "changes.review.promptHeader": "Veuillez traiter les commentaires de revue de code suivants sur les modifications actuelles :",
  "changes.review.promptComment": "Commentaire :",
  "git.fileStatus.modified": "Modifié",
  "git.fileStatus.added": "Ajouté",
  "git.fileStatus.deleted": "Supprimé",
  "git.fileStatus.renamed": "Renommé",
  "git.fileStatus.untracked": "Non suivi",
  "git.fileStatus.conflicted": "En conflit",
  "git.changedFiles": (n: number) => `Fichiers modifiés : ${n}`,
  "git.changedFilesOver": (n: number) => `Fichiers modifiés : plus de ${n}`,
  "git.tooManyChanges": (n: number) => `Trop de modifications pour tout afficher. Seuls les ${n} premiers fichiers sont affichés, sans le nombre de lignes.`,
  "git.ignoreSuggestion": (folder: string) => `Une grande partie de ces fichiers se trouve dans ${folder}/.`,
  "git.addToGitignore": "Ajouter à .gitignore",
  "git.stage": "Indexer",
  "git.unstage": "Désindexer",
  "git.stageAll": "Tout indexer",
  "git.unstageAll": "Tout désindexer",
  "git.discard": "Abandonner",
  "git.deleteFile": "Supprimer",
  "git.viewAll": "Tout afficher",
  "git.detached": "(détaché)",
  "git.repository": "Dépôt",
  "git.commitPlaceholder": "Message de commit",
  "git.amend": "Modifier le dernier commit",
  "git.amendCommit": "Modifier le commit",
  "git.commitCount": (n: number) =>
    n === 1 ? "Valider 1 fichier" : `Valider ${n} fichiers`,
  "git.commitNoFiles": "Aucun changement de fichier dans ce commit",
  "git.noCommits": "Aucun commit",
  "git.loadMore": "Charger plus",
  "git.upstreamTitle": (u: string) => `Branche amont : ${u}`,
  "git.fetch": "Récupérer",
  "git.pull": "Tirer",
  "git.pullTitle": (u: string) => `Tirer depuis ${u} (avance rapide uniquement)`,
  "git.pullRebase": "Tirer (rebaser)",
  "git.pullMerge": "Tirer (fusionner)",
  "git.divergedHint": "Votre branche et sa branche amont ont toutes deux de nouveaux commits. Choisissez comment les combiner :",
  "git.branchChanges": "Validé sur cette branche",
  "git.compareBase": "Comparée à",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `${ahead} commits depuis la séparation d'avec ${base} ; ${base} a ${behind} nouveaux commits`,
  "git.noBranchChanges": "Aucun fichier modifié depuis que cette branche s'est séparée de la base",
  "git.pr.open": "Créer une pull request",
  "git.pr.opening": "Création…",
  "git.pr.formTitle": "Créer une pull request Gitea",
  "git.pr.formDescription": (branch: string, base: string) => `Pousse ${branch} vers origin et crée une pull request vers ${base}.`,
  "git.pr.titleField": "Titre",
  "git.pr.bodyField": "Description",
  "git.pr.noToken": "Ajoutez un jeton Gitea dans les Réglages pour créer des pull requests ici.",
  "git.pr.unreachable": "Le serveur Gitea est injoignable pour le moment.",
  "git.pr.opened": "Pull request créée",
  "git.pr.openMr": "Créer une merge request",
  "git.pr.openedMr": "Merge request créée",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "Créer une merge request GitLab"
      : provider === "github"
        ? "Créer une pull request GitHub"
        : "Créer une pull request Gitea",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `Pousse ${branch} vers origin et crée une merge request vers ${base}.`,
  "git.pr.draftField": "Créer comme brouillon",
  "git.pr.noGhCli": "Installez GitHub CLI (gh) pour créer des pull requests ici.",
  "git.pr.noGhAuth": "Exécutez gh auth login dans un terminal pour connecter GitHub.",
  "git.pr.noGlabCli": "Installez GitLab CLI (glab) pour créer des merge requests ici.",
  "git.pr.noGlabAuth": "Exécutez glab auth login dans un terminal pour connecter GitLab.",
  "git.pr.state.open": "Ouverte",
  "git.pr.state.draft": "Brouillon",
  "git.pr.state.merged": "Fusionnée",
  "git.pr.state.closed": "Fermée",
  "git.pr.checks.passing": "Vérifications réussies",
  "git.pr.checks.failing": "Vérifications échouées",
  "git.pr.checks.pending": "Vérifications en cours",
  "git.pr.refreshStatus": "Actualiser l'état",
  "git.pr.cleanupWorktree": "Nettoyer le worktree…",
  "git.pr.cleanupTitle": "Nettoyer le worktree fusionné",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `La branche ${branch} a été fusionnée. Supprimer le worktree ${path} ?`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `Supprimer la branche locale ${branch}`,
  "git.pr.cleanupArchiveSession": "Archiver cette session",
  "git.pr.cleanupArchiveHint": "Décochez pour conserver la session dans le répertoire principal du dépôt.",
  "git.pr.cleanupForce": "Forcer la suppression des modifications non validées",
  "git.pr.cleanupSubmit": "Nettoyer",
  "git.pr.cleanupSubmitting": "Nettoyage…",
  "git.pr.baseField": "Branche cible",
  "git.pr.generateAi": "Générer avec l’IA",
  "git.pr.generating": "Génération…",
  "git.pr.autoCreate": "Créer PR",
  "git.pr.autoCreateMr": "Créer MR",
  "git.pr.autoCreateTitle": "Indexe, valide, pousse, rédige le contenu avec l’IA et affiche un aperçu avant d’ouvrir la pull request",
  "git.pr.autoCreateMrTitle": "Indexe, valide, pousse, rédige le contenu avec l’IA et affiche un aperçu avant d’ouvrir la merge request",
  "git.pr.autoCreateDirectTitle": "Indexe, valide, pousse, rédige le contenu avec l’IA et ouvre directement la pull request",
  "git.pr.autoCreateDirectMrTitle": "Indexe, valide, pousse, rédige le contenu avec l’IA et ouvre directement la merge request",
  "git.pr.step.pull": "Mise à jour de la branche…",
  "git.pr.step.stage": "Indexation des modifications…",
  "git.pr.step.commitMessage": "Rédaction du message de commit…",
  "git.pr.step.commit": "Validation des modifications…",
  "git.pr.step.push": "Envoi de la branche…",
  "git.pr.step.draftPr": "Rédaction de la PR…",
  "git.pr.step.creating": "Création de la pull request…",
  "git.pr.autoBranchChanged": "La branche active a changé pendant la préparation. Veuillez réessayer.",
  "git.pr.autoOperationInProgress": "Terminez ou annulez l’opération Git en cours avant de créer une pull request.",
  "git.pr.autoConflicts": "Résolvez les conflits de fusion avant de créer une pull request.",
  "git.pr.autoDiverged": "Cette branche a divergé de sa branche distante. Effectuez un pull ou un rebase avant de créer une pull request.",
  "git.pr.autoEmptyCommitMessage": "Impossible de générer un message de commit. Saisissez-en un manuellement et réessayez.",
  "git.pr.autoNoCommits": "Aucun nouveau commit sur cette branche par rapport à la branche cible.",
  "git.push": "Pousser",
  "git.pushTitle": (u: string) => `Pousser vers ${u}`,
  "git.publish": "Publier la branche",
  "git.publishTitle": "Pousser cette branche vers le dépôt distant et la suivre",
  "git.forcePush": "Pousser en force…",
  "git.forcePushAction": "Pousser en force",
  "git.forcePushConfirm": (u: string) => `Remplacer ${u} par votre branche locale ? La poussée forcée s'arrête si le dépôt distant contient des commits qui n'ont pas encore été récupérés ici.`,
  "git.moreActions": "Autres actions Git",
  "git.running.fetch": "Récupération en cours…",
  "git.running.pull": "Tirage en cours…",
  "git.running.push": "Poussée en cours…",
  "git.running.publish": "Publication en cours…",
  "git.operation.merge": "Fusion en cours",
  "git.operation.rebase": "Rebasage en cours",
  "git.operation.cherry-pick": "Cherry-pick en cours",
  "git.operation.revert": "Revert en cours",
  "git.operationHint": (n: number) => n === 1 ? "Résolvez le conflit du fichier, indexez-le, puis continuez." : `Résolvez les conflits des ${n} fichiers, indexez-les, puis continuez.`,
  "git.operationReady": "Tous les conflits sont résolus. Continuez pour terminer, ou interrompez l'opération pour l'annuler.",
  "git.continue": "Continuer",
  "git.abort": "Interrompre",
  "git.abortConfirm": "Interrompre et revenir à l'état d'avant l'opération ? Les conflits résolus jusqu'ici seront perdus.",
  "git.amendTarget": (hash: string, subject: string) => `Modifie ${hash} : ${subject}`,
  "git.amendUnavailable": "Aucun commit à modifier pour l'instant",
  "git.conflictKind.both-modified": "Modifié des deux côtés",
  "git.conflictKind.both-added": "Ajouté des deux côtés",
  "git.conflictKind.both-deleted": "Supprimé des deux côtés",
  "git.conflictKind.added-by-us": "Ajouté de notre côté",
  "git.conflictKind.added-by-them": "Ajouté de leur côté",
  "git.conflictKind.deleted-by-us": "Supprimé de notre côté",
  "git.conflictKind.deleted-by-them": "Supprimé de leur côté",
  "git.markResolved": "Marquer comme résolu",
  "git.openChanges": "Ouvrir les modifications",
  "git.discardAll": "Abandonner toutes les modifications",
  "git.deleteAll": "Supprimer tous les fichiers non suivis",
  "git.discardConfirm": (n: number) => n === 1 ? "Abandonner les modifications d'1 fichier ? Cette action est irréversible." : `Abandonner les modifications de ${n} fichiers ? Cette action est irréversible.`,
  "git.deleteConfirm": (n: number) => n === 1 ? "Supprimer 1 fichier non suivi ? Cette action est irréversible." : `Supprimer ${n} fichiers non suivis ? Cette action est irréversible.`,
  "git.selectedCount": (n: number) => n === 1 ? "1 sélectionné" : `${n} sélectionnés`,
  "git.clearSelection": "Effacer la sélection",
  "git.viewAsTree": "Afficher en arborescence",
  "git.viewAsList": "Afficher en liste",
  "git.copyCommitHash": "Copier le hash du commit",
  "git.copyCommitMessage": "Copier le message du commit",
  "git.ask.resolve": (agent: string) => `Demander à ${agent} de résoudre`,
  "git.ask.resolvePrompt": (files: string) => `Résous les conflits Git dans ces fichiers en conservant l'intention des deux côtés, puis indexe chaque fichier résolu avec git add. Ne crée pas de commit et ne poursuis ni n'interromps la fusion, le rebasage ou le cherry-pick ; je vérifierai le résultat et terminerai moi-même.\n\n${files}`,
  "git.ask.fix": (agent: string) => `Demander à ${agent} de corriger`,
  "git.ask.fixPrompt": (error: string) => `Une commande Git lancée depuis le panneau Git a échoué avec cette erreur :\n\n${error}\n\nTrouve la cause et corrige-la si c'est sans risque. Demande-moi avant de pousser en force, de réécrire l'historique ou d'abandonner des modifications.`,
  "git.ask.commit": (agent: string) => `Demander à ${agent} de rédiger le message et de valider les modifications indexées`,
  "git.ask.commitPrompt": "Examine les modifications indexées (git diff --cached) et valide-les avec un message de commit clair et concis qui respecte les conventions de ce dépôt. Ne valide que ce qui est indexé ; n’indexe, ne désindexe ni ne modifie aucun fichier.",
  "git.ask.explain": (agent: string) => `Demander à ${agent} d'expliquer`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `Explique ce que change le commit ${hash} (« ${subject} ») et pourquoi, à l'aide de git show ${hash}. Ne modifie rien.`,
  "git.ask.session.resolve": "Résoudre les conflits",
  "git.ask.session.fix": "Corriger l'erreur Git",
  "git.ask.session.commit": "Valider les modifications",
  "git.ask.session.explain": (hash: string) => `Expliquer ${hash}`,
  "tree.merge": "Fusionner…",
  "tree.copyWorktreePath": "Copier le chemin du worktree",
  "tree.openWorktreeDir": "Ouvrir le dossier du worktree",
  "tree.deleteWorktreeMenu": "Supprimer le worktree…",
  "tree.deleteWorktreeTitle": "Delete worktree", // TODO translate
  "tree.deleteWorktreeBody":
    "Choose a worktree to remove. This deletes its working directory from disk.", // TODO translate
  "tree.deleteWorktreePlaceholder": "Select a worktree…", // TODO translate
  "tree.deleteWorktreeForce": "Force delete (discard uncommitted changes)", // TODO translate
  "tree.convertToNormalSession": "Convert to normal session", // TODO translate
  "tree.moveGroupToWorktree": "Déplacer vers un worktree…",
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
  "settings.renderer": "Moteur de rendu du terminal", // Terminal renderer
  "settings.redrawOnReveal": "Redessiner au changement d'onglet", // Redraw on tab switch
  "settings.catAdvanced": "Avancé", // Advanced
  "settings.outputScheduler": "Sortie prioritaire au premier plan", // Foreground-priority output
  "settings.inputLatencyLog": "Journaliser la latence de saisie", // Input latency log
  "settings.inputLatencyThreshold": "Seuil d'enregistrement", // Logging threshold
  "settings.inputLatencyLogHint":
    "Désactivé par défaut. Une fois activé, les frappes dans la vue conversation dont le texte s'affiche après le seuil sont consignées dans le journal de diagnostic. Seules les durées sont enregistrées, jamais le texte saisi.", // Input latency log hint
  "settings.recordSessions": "Enregistrer les journaux de session", // Record session logs
  "settings.recordSessionsHint":
    "Désactivé par défaut. Une fois activé, la sortie du terminal est enregistrée dans un fichier journal pour la relecture d'archive et la recherche. Les sessions de terminal simples ne sont jamais enregistrées ; les sessions d'agent lisent leur propre transcription.", // Record session logs hint
  "settings.fonts": "Polices",
  "settings.uiFontSize": "Taille de police de l'interface",
  "settings.termFont": "Police du terminal",
  "settings.termFontSize": "Taille de police du terminal",
  "settings.termLineHeight": "Interligne du terminal",
  "settings.optionKeyHint": "Claude Code appelle le mode +Esc « Option as Meta ». Laissez une touche Option en mode Normal pour saisir des caractères spéciaux avec celle-ci.",
  "settings.leftOptionKey": "Option gauche",
  "settings.rightOptionKey": "Option droite",
  "settings.optionKeyNormal": "Normal",
  "settings.chatTypography": "Vue de conversation",
  "settings.chatTypographyHint": "Ces paramètres sont indépendants du terminal et prennent effet immédiatement. Par défaut, le texte utilise la police de l'interface et le code sa police à chasse fixe.",
  "settings.chatFont": "Police de la conversation",
  "settings.chatFontSize": "Taille de police de la conversation",
  "settings.chatLineHeight": "Interligne de la conversation",
  "settings.chatCodeFont": "Police du code dans la conversation",
  "settings.chatLetterSpacing": "Espacement des lettres de la conversation",
  "settings.uiTypography": "Polices de l'interface",
  "settings.uiTypographyHint": "S'applique aux menus, aux listes, aux boîtes de dialogue et aux documents. La police à chasse fixe sert au code, aux chemins et aux comparaisons ; le terminal a ses propres réglages de police.",
  "settings.uiFont": "Police de l'interface",
  "settings.uiMonoFont": "Police à chasse fixe",
  "settings.fontPreview": "Aperçu",
  "settings.fontPreviewText": "Portez ce vieux whisky au juge blond qui fume. 0123456789",
  "settings.fontPreviewChat": "J'ai mis à jour la page des paramètres. Chaque réglage de police prend effet immédiatement, et vous pouvez rétablir les valeurs par défaut à tout moment.",
  "settings.fontResetGroup": "Rétablir les polices par défaut",
  "settings.collapseAgentSteps": "Replier les étapes de l’agent par défaut",
  "settings.chatImages": "Images",
  "settings.chatImageMaxMb": "Taille max. d’image",
  "settings.chatImageMaxMbHint": "Avant l’envoi, les images dépassant 1568 pixels de côté ou cette limite sont automatiquement redimensionnées et compressées. Seules celles impossibles à décoder ou qui dépassent encore la limite après compression sont ignorées.",
  "settings.chatImageSizeMb": (mb: number) => `${mb} Mo`,
  "settings.composerChips": "Barre d’outils de saisie",
  "settings.composerChipsHint": "Les éléments activés s’affichent à côté du message dans l’ordre indiqué. Si une fonction est temporairement indisponible (agent arrêté, aucune tâche en arrière-plan ou connexion au compte en attente), son élément reste visible, mais vide ou désactivé. Les fonctions non prises en charge par l’agent actuel sont omises. Les éléments qui ne tiennent pas dans la barre passent dans le menu Plus. Les éléments désactivés ici ne s’affichent nulle part tant que vous ne les réactivez pas.",
  "settings.composerChipUp": (chip: string) => `Monter ${chip}`,
  "settings.composerChipDown": (chip: string) => `Descendre ${chip}`,
  "settings.composerChip.model": "Modèle",
  "settings.composerChip.effort": "Effort de réflexion",
  "settings.composerChip.collaboration": "Mode de collaboration",
  "settings.composerChip.permission": "Mode d’autorisation",
  "settings.composerChip.fastMode": "Mode rapide",
  "settings.composerChip.serviceTier": "Vitesse",
  "settings.composerChip.personality": "Ton",
  "settings.composerChip.mcp": "Serveurs MCP",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "Tâches en arrière-plan",
  "settings.composerChip.account": "Compte",
  "settings.composerChip.codexCredits": "Crédits de réinitialisation Codex",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Éditeur Markdown (ordinateur)",
  "settings.fontDefault": "Par défaut",
  "settings.fontDefaultWithName": (name: string) => `${name} (par défaut)`,
  "settings.fontSearch": "Rechercher une police…",
  "settings.fontUseCustom": (query: string) => `Utiliser « ${query} »`,
  "settings.fontListUnavailable": "Impossible de récupérer la liste des polices système. Vous pouvez saisir un nom de police manuellement.",
  "settings.fontUnconfirmed": "Impossible de confirmer la disponibilité de cette police.",
  "settings.fontAuto": "Auto",
  "settings.fontAutoWithValue": (value: string) => `${value} (auto)`,
  "settings.fontSmaller": "Plus petit",
  "settings.fontLarger": "Plus grand",
  "settings.fontReset": "Réinitialiser",
  "settings.sound": "Son de notification", // Notification sound
  "settings.language": "Langue", // Language
  "settings.serverRegion": "Serveur", // Server
  "settings.serverRegionGlobal": "International", // International
  "settings.serverRegionChina": "Chine continentale", // Mainland China
  "settings.serverRegionHint":
    "Utilisé pour la connexion au compte, le partage à distance, la recherche de mises à jour, les téléchargements et les liens vers le site web. Avec « Chine continentale », VelaTerm utilise velaterm.cn, plus rapide depuis la Chine et relié au même compte et aux mêmes versions.",
  "settings.networkProxy": "Proxy HTTP/HTTPS",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890 (vide = paramètre système)",
  "settings.networkNoProxy": "Contourner le proxy pour",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "S’applique aux requêtes sortantes de VelaTerm (mises à jour, téléchargements d’agents, catalogue de modèles et traduction). Laissez vide pour suivre les variables d’environnement ou le proxy système. Les connexions locales contournent toujours le proxy.",
  "settings.networkProxyInvalid": "Saisissez une URL de proxy http:// ou https:// valide, ou laissez le champ vide.",
  "settings.networkProxySaved": "Paramètres de proxy enregistrés.",
  "settings.langAuto": "Auto (système)", // Auto (system)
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
  "settings.catShortcuts": "Raccourcis", // Shortcuts
  "settings.scOpenProject": "Ouvrir un projet", // Open project
  "settings.scNewTab": "Nouveau terminal", // New terminal
  "settings.scNewBrowserTab": "Nouvel onglet navigateur", // New browser tab
  "settings.scNewAgentSession": "Nouvelle session d’agent",
  "settings.scClosePane": "Fermer le volet / l'onglet", // Close pane / tab
  "settings.scSplitRight": "Diviser à droite", // Split right
  "settings.scSplitDown": "Diviser en bas", // Split down
  "settings.scSearch": "Rechercher dans le terminal", // Find in terminal
  "settings.scGlobalSearch": "Rechercher dans toutes les sessions", // Search all sessions
  "settings.scCopyTerminal": "Copier la sélection du terminal", // Copy terminal selection
  "settings.scSelectAllTerminal": "Tout sélectionner dans le terminal", // Select all in terminal
  "settings.scSaveDoc": "Enregistrer le document", // Save document
  "settings.scFocusSidebar": "Mettre le focus sur la barre latérale", // Focus sidebar
  "settings.scRecording": "Appuyez sur les touches…", // Press keys…
  "settings.scHint":
    "Cliquez sur un raccourci, puis appuyez sur une nouvelle combinaison (Cmd/Ctrl requis).", // hint
  "settings.scScreenshotSection": "Capture d’écran",
  "settings.scScreenshot": "Prendre une capture d’écran",
  "settings.scOff": "Désactivé",
  "settings.scScreenshotHint":
    "Fonctionne dans toutes les apps, même lorsque VelaTerm est en arrière-plan. Pour le désactiver, cliquez dessus puis appuyez sur Suppr.",
  "settings.scConflictTabs": "Déjà utilisé pour changer d’onglet",
  "settings.scInUse": "Ce raccourci est déjà utilisé par une autre app",
  "settings.scReset": "Rétablir les valeurs par défaut", // Restore defaults
  "settings.scConflict": (label: string) => `Déjà utilisé par « ${label} »`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "Faites glisser pour sélectionner une zone, ou cliquez pour capturer tout l’écran",
  "screenshot.rect": "Rectangle",
  "screenshot.ellipse": "Ellipse",
  "screenshot.arrow": "Flèche",
  "screenshot.pen": "Crayon",
  "screenshot.mosaic": "Mosaïque",
  "screenshot.text": "Texte",
  "screenshot.undo": "Annuler la dernière action",
  "screenshot.save": "Enregistrer",
  "screenshot.cancel": "Annuler",
  "screenshot.done": "Terminé",
  "screenshot.doneTip": "Copier dans le presse-papiers (Entrée)",
  "screenshot.small": "Petit",
  "screenshot.medium": "Moyen",
  "screenshot.large": "Grand",
  "screenshot.failed": (detail: string) => `Impossible d’exporter la capture d’écran : ${detail}`,

  // ── Remote access panel ──
  "remote.title": "Accès distant (navigateur)", // Remote Access (Browser)
  "remote.desc":
    "Une fois activé, les appareils du même réseau local peuvent ouvrir l'adresse ci-dessous dans un navigateur, saisir le mot de passe et obtenir la même interface que le bureau.", // Once enabled, devices on the same LAN…
  "remote.needPassword": "Veuillez d'abord définir un mot de passe d'accès", // Please set an access password first
  "remote.running": (port) => `En cours · port ${port}`, // Running · port {port}
  "remote.urlsHint":
    "Ouvrez l'adresse sur le même WiFi / sous-réseau que votre appareil (en cas de plusieurs interfaces réseau, choisissez la bonne ; les adresses VPN/tunnel sont listées en dernier et sont généralement inaccessibles depuis d'autres appareils) :", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "Cliquer pour copier l'adresse", // Click to copy address
  "remote.moreUrls": (n: number) =>
    `${n} autre${n > 1 ? "s" : ""} lien${n > 1 ? "s" : ""}`, // N more urls
  "remote.lessUrls": "Réduire", // Show less
  "remote.stop": "Arrêter le serveur", // Stop Server
  "remote.passwordPlaceholder": "Définir le mot de passe d'accès", // Set access password
  "remote.starting": "Démarrage…", // Starting…
  "remote.start": "Démarrer le serveur", // Start Server
  "remote.portLabel": "Port", // Port
  "remote.portInvalid": "Le port doit être compris entre 1 et 65535", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "Automatique (première adresse LAN)", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint":
    "Scannez avec votre téléphone pour ouvrir le lien d'appairage sur l'adresse sélectionnée.", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "Empreinte du certificat (SHA-256)", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "Lors de la première connexion, les navigateurs signalent un certificat non approuvé — normal pour un certificat auto-signé. Comparez cette empreinte pour confirmer qu'il s'agit de cette machine.", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "Créer un lien d'appairage", // Create pairing link
  "remote.pairingRegenerate": "Régénérer le lien (déconnecte tout)", // Regenerate link (disconnects all)
  "remote.pairingCreating": "Génération…", // Generating…
  "remote.pairingHint":
    "Ouvrez-le dans un navigateur puis saisissez le mot de passe. Ce lien contient des identifiants d'accès ; ne le partagez qu'avec vos appareils.", // Open in a browser, then enter the password…

  "remote.devicesLabel": "Appareils appairés", // Paired devices
  "remote.lastSeen": "Dernière connexion", // Last seen
  "remote.revoke": "Révoquer", // Revoke
  "remote.deviceBlock": "Bloquer", // Block
  "remote.deviceBlockConfirm": "Confirmer le blocage", // Confirm block
  "remote.deviceBlockHint":
    "Les appareils bloqués sont déconnectés et ne peuvent pas se reconnecter (un nouveau lien d'appairage est nécessaire). Les autres appareils ne sont pas affectés.", // Block hint
  "remote.devicesEmpty": "Aucun appareil appairé", // No paired devices yet
  "remote.autoRestartHint":
    "L'accès distant redémarre automatiquement à la réouverture de l'application. « Arrêter le serveur » le désactive.", // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "Échec du démarrage automatique :", // Automatic start failed:
  "remote.mirror": "Refléter la disposition sur tous les appareils", // Mirror layout across devices
  "remote.mirrorHint":
    "Les onglets, les divisions et la session active restent identiques sur tous les appareils connectés. Le focus clavier ne bouge pas.", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "Écouter sur", // Listen on
  "remote.listenAll": "Tous les réseaux", // All networks
  "remote.listenLoopback": "Cet ordinateur uniquement (tunnel)", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip} (indisponible)`, // ${ip} (not available)
  "remote.reachAll": "Accessible depuis tous les réseaux auxquels cet ordinateur est connecté.", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `Accessible uniquement à l'adresse ${addr}.`, // Reachable only at ${addr}.
  "remote.reachTunnel": "Accessible uniquement via un tunnel ou un proxy sur cet ordinateur, par exemple tailscale serve ou ssh -L.", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "Adresse des liens d’appairage", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "Les clients joignent cet ordinateur via un tunnel. Saisissez le nom d’hôte ou l’IP qu’ils utilisent. Sans cela, les liens d’appairage pointent vers 127.0.0.1, ce qui ne fonctionne qu’avec ssh -L.", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `« ${value} » n’est pas une adresse d’écoute valide. Choisissez tous les réseaux, cet ordinateur uniquement, ou une adresse IPv4 de cet ordinateur.`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `L’adresse ${ip} n’est pas disponible sur cet ordinateur. Connectez le réseau ou le VPN, ou choisissez une autre adresse. L’accès distant ne bascule jamais sur tous les réseaux.`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `« ${value} » n’est pas une adresse valide pour les liens d’appairage. Saisissez un nom d’hôte ou une adresse IPv4, sans schéma, port ni chemin.`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "Cet espace de travail utilise une autre version du serveur. Le redémarrage du serveur met fin à toutes les sessions actives de cet espace de travail WSL.",
  "connect.wslRestart": "Redémarrer le serveur et se connecter",
  "connect.wsl": "WSL",
  "connect.wslTitle": "Se connecter à WSL",
  "connect.wslHint": "Ouvre un espace de travail Linux distinct avec l’utilisateur par défaut de cette distribution. Les agents, les fichiers et l’historique restent dans WSL.",
  "connect.wslUnsupported": "Les connexions WSL sont disponibles dans l’application de bureau Windows.",
  "connect.wslEmpty": "Aucune distribution WSL trouvée. Installez et initialisez une distribution, puis actualisez la liste.",
  "connect.wslDistribution": "Distribution Linux",
  "connect.wslSelect": "Sélectionner une distribution",
  "connect.wslMissing": "Cette distribution n’est plus disponible. Sélectionnez-en une autre.",
  "connect.wslSetup": "Lors de la connexion, la version correspondante du serveur VelaTerm est téléchargée et démarrée dans WSL si nécessaire. Aucune configuration SSH n’est requise.",
  "conn.wslReconnecting": "Reconnexion à l’espace de travail WSL…",
  "conn.wslDown": "L’espace de travail WSL est indisponible. Cliquez sur « Reconnecter maintenant » pour réessayer.",
  "connect.title": "Se connecter à un serveur distant", // Connect to Remote Server
  "connect.pairingPlaceholder": "Coller le lien d'appairage", // Paste pairing link
  "connect.confirmConnect": "Empreinte correcte, connecter", // Fingerprint matches, connect
  "connect.desc":
    "Saisissez l'adresse et le mot de passe d'un VelaTerm distant pour vous y connecter et le contrôler dans une nouvelle fenêtre.", // Enter the address and password…
  "connect.addressPlaceholder": "Adresse IP, ex. 192.168.1.100", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "Port", // Port
  "connect.connecting": "Connexion…", // Connecting…
  "connect.connect": "Se connecter", // Connect
  "connect.stop": "Arrêter",
  "connect.stagePreparing": "Préparation du serveur…",
  "connect.stageTransferring": "Transfert du serveur…",
  "connect.stageStarting": "Démarrage du serveur…",
  "connect.sshFingerprintLabel": (kt: string) =>
    `Empreinte de la clé d'hôte SSH (${kt})`,
  "connect.sshHostNew":
    "Première connexion à cet hôte — vérifiez l'empreinte avant de continuer.",
  "connect.sshHostChanged":
    "⚠ La clé de cet hôte a changé — il peut s'agir d'une réinstallation du serveur ou d'une attaque de l'homme du milieu. Ne continuez que si vous êtes sûr.",
  "connect.urlCertChanged":
    "⚠ L'empreinte du certificat de ce serveur a changé depuis votre dernière confirmation — il peut s'agir d'une réinstallation du serveur ou d'une attaque de l'homme du milieu. Ne continuez que si vous êtes sûr.",
  "connect.sshPasswordLabel": "Mot de passe SSH",
  "connect.sshPasswordPlaceholder": "Mot de passe du compte",
  "connect.savedHosts": "Hôtes récents",
  "connect.savedHostsAll": "Tous les hôtes récents",
  "connect.showAllHosts": (n: number) => `Tout afficher (${n})`,
  "connect.forgetHost": "Oublier cet hôte",
  "connect.savedHasPassword": "Mot de passe enregistré",
  "connect.rememberPassword": "Se souvenir du mot de passe",
  "connect.showPassword": "Afficher le mot de passe",
  "connect.hidePassword": "Masquer le mot de passe",
  "connect.urlPasswordPlaceholder": "Mot de passe de connexion",
  "connect.mirror": "Refléter l'application de bureau distante", // Mirror the remote desktop app
  "connect.mirrorHint":
    "Les onglets, les divisions et la session active sont les mêmes que dans l'application de bureau de la machine distante ; toute modification d'un côté apparaît des deux côtés. Si l'application de bureau n'est pas lancée, cette connexion ouvre directement sa base de données, ou une base de données séparée s'il n'y en a pas.", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb":
    "Utiliser la base de données de l'app de bureau distante",
  "connect.shareDesktopDbHint":
    "Partage une base de données avec l'app de bureau de la machine distante (idéalement même version des deux côtés). Désactivé = base de données isolée.",

  // ── Sidebar ──
  "tree.newSession": "Nouvelle session", // New Session
  "tree.newTerminalSession": "Nouveau terminal", // New Terminal
  "tree.newBrowserPage": "Nouvelle page de navigateur", // New Browser Page
  "tree.newAgentSession": (agent) => `Nouvelle session ${agent}`, // New {agent} Session
  "tree.newAgentSessionGroup": "Plus de sessions agent", // More Agent Session
  "tree.newAgentSessionCustom": "Nouveau avec arguments…", // New with launch args…
  "tree.resumeSession": "Reprendre une session…", // Resume Session…
  "tree.newGroup": "Nouveau groupe", // New Group
  "tree.newSubgroup": "Nouveau sous-groupe", // New Subgroup
  "tree.newChildSession": "Nouvelle session enfant", // New Child Session
  "tree.openSelected": "Ouvrir les sessions sélectionnées", // Open Selected Sessions
  "tree.archiveSelected": "Archiver les sessions sélectionnées", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) => `Archiver les ${n} éléments sélectionnés`, // Archive {n} Selected Items
  "tree.moveSelected": "Déplacer la sélection vers…", // Move Selected to…
  "tree.deleteSelected": (n) => `Supprimer les ${n} éléments sélectionnés`, // Delete {n} Selected Items
  "tree.removeProject": "Retirer le projet", // Remove Project
  "tree.deleteGroup": "Supprimer le groupe", // Delete Group
  "tree.deleteSession": "Supprimer la session", // Delete Session
  "tree.projectRoot": "Racine du projet (sans groupe)", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name} (sans groupe)`,
  "tree.moveToSession": "Déplacer sous une session (en enfant)", // Move under a session (as child)
  "tree.moveTo": "Déplacer vers…", // Move to…
  "tree.openNewTab": "Ouvrir dans un nouvel onglet", // Open in New Tab
  "tree.openInSplit": "Ouvrir dans un volet", // Open in Split
  "tree.openSplitRight": "Ouvrir dans un volet à droite", // Open in Split Right
  "tree.openSplitDown": "Ouvrir dans un volet en bas", // Open in Split Down
  "tree.openInFocusedPane": "Ouvrir dans le volet actif", // Open in Focused Pane
  "tree.tileSelected": "Disposer les sessions sélectionnées en mosaïque", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "Disposer en mosaïque (4 sessions max.)", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "Forker la session", // Fork Session
  "tree.exportSession": "Exporter la session…", // Export Session…
  "sessionTitle.menu": "Renommer avec l’IA…",
  "sessionTitle.rename": "Renommer avec l’IA",
  "sessionTitle.confirmHint": "L’agent sélectionné lira toute la conversation et remplacera le nom actuel de la session par un nouveau titre. Vérifiez l’agent, le modèle et l’effort de raisonnement, puis confirmez pour continuer.",
  "sessionTitle.invalidSelection": "Le modèle ou l’effort de raisonnement n’est pas valide. Vérifiez votre sélection et réessayez.",
  "sessionTitle.agentUnavailable": "L’agent sélectionné n’est pas disponible. Choisissez un autre agent ou vérifiez sa configuration.",
  "sessionTitle.generating": "Génération du titre…",
  "sessionTitle.unavailable": "Aucune conversation lisible n’est disponible pour cette session.",
  "sessionTitle.noAgent": "Aucun agent compatible n’est installé. Installez Claude, Codex, OpenCode, Pi, OMP ou Grok pour générer des titres.",
  "sessionTitle.busy": "Un titre est déjà en cours de génération pour cette session.",
  "sessionTitle.tooLarge": "La conversation est trop longue pour générer un titre. Le titre actuel a été conservé.",
  "sessionTitle.timeout": "La génération du titre a dépassé le délai imparti. Réessayez.",
  "sessionTitle.invalid": "L’agent a renvoyé un titre invalide. Réessayez.",
  "sessionTitle.changed": "La session a été modifiée pendant la génération du titre. Le titre n’a donc pas été mis à jour.",
  "sessionTitle.failed": "L’agent n’a pas pu générer de titre. Réessayez.",
  "sessionTitle.menuSelected": (n) => `Renommer ${n} sessions sélectionnées avec l’IA…`,
  "sessionTitle.menuGroup": (n) => `Renommer ${n} sessions du groupe avec l’IA…`,
  "sessionTitle.batchRename": "Renommer en lot avec l’IA",
  "sessionTitle.batchConfirmHint": "L’agent sélectionné lira chaque conversation en entier et remplacera chaque nom de session par un nouveau titre. Vérifiez les sessions et les paramètres, puis confirmez pour lancer l’opération.",
  "sessionTitle.batchSessions": (selected, total) => `Sessions (${selected} sur ${total} sélectionnées)`,
  "sessionTitle.batchSelectAll": "Tout sélectionner",
  "sessionTitle.batchDeselectAll": "Effacer la sélection",
  "sessionTitle.batchSubmit": (n) => (n === 1 ? "Renommer 1 session" : `Renommer ${n} sessions`),
  "sessionTitle.batchProgress": (done, total) => `Renommage (${done}/${total})…`,
  "sessionTitle.batchQueued": "En file d’attente",
  "sessionTitle.batchCancelled": "Annulé",
  "sessionTitle.batchSummary": (renamed, failed) => `${renamed} renommée(s), ${failed} en échec.`,
  "sessionTitle.batchRetryFailed": (n) => (n === 1 ? "Réessayer 1 échec" : `Réessayer ${n} échecs`),
  "tree.sessionInfo": "Infos de session", // Session Info
  "tree.groupInfo": "Infos du groupe", // Group Info
  "tree.collectionInfo": "Infos de la collection", // Collection Info
  "tree.projectInfo": "Infos du projet", // Project Info
  "tree.codeAudit": "Audit de code", // Code audit
  "info.branch": "Branche", // Branch
  "info.path": "Chemin", // Path
  "info.recentCommits": "Commits récents", // Recent Commits
  "info.noCommits": "Aucun commit", // No commits
  "tree.killProcess": "Tuer le processus", // Kill Process
  "tree.killProcessSelected": (n: number) => `Tuer ${n} processus`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `Terminer le processus de « ${name} » ? La tâche en cours sera interrompue. L’historique de conversation et les fichiers enregistrés seront conservés.`,
  "tree.killProcessConfirmMany": (n: number) => `Terminer les processus de ${n} sessions en cours d’exécution ? Les tâches en cours seront interrompues. L’historique de conversation et les fichiers enregistrés seront conservés.`,
  "tree.confirmArchive": (count: number) => `Archiver${count ? " " + count : ""} ?`,
  "tree.confirmDelete": (count: number) => `Supprimer${count ? " " + count : ""} ?`,
  "tree.archiveFailed": "Impossible d’archiver la session.",
  "tree.deleteFailed": "Impossible de supprimer la session.",
  "tree.chronological": "Sessions par dernière activité (en attente en premier)",
  "tree.archiveSession": "Archiver la session", // Archive Session
  "tree.archiveGroup": "Archiver le groupe", // Archive Group
  "tree.archiveCollection": "Archiver la collection", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "temp", // scratch
  "tree.persistSession": "Convertir en session permanente…", // Make Permanent Session…
  "tree.persistDoc": "Enregistrer sur le disque…", // Save to Disk…
  "tree.closeScratch": "Fermer le brouillon", // Close Scratch
  "tree.importProject": "Importer un projet", // Import Project
  "tree.createProject": "Créer un projet",
  "tree.dropFoldersHint": "Déposez des dossiers ici pour les ajouter en tant que projets",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "Nouvelle collection",
  "tree.convertToCollection": "Convertir en collection",
  "tree.deleteCollection": "Supprimer la collection",
  "collection.title": "Nouvelle collection",
  "collection.name": "Nom de la collection",
  "collection.namePlaceholder": "research",
  "collection.submit": "Créer la collection",
  "collection.duplicateName": "Une collection portant ce nom existe déjà.",
  "collection.tag": "Aucun répertoire",
  "collection.deleteTitle": "Supprimer la collection",
  "collection.deleteBody": (name) =>
    `Supprimer la collection « ${name} » ? Ses projets seront déplacés au niveau supérieur avec tout leur contenu. Les groupes et les sessions non archivées rattachés directement à la collection seront supprimés ; les sessions archivées seront conservées.`,
  "collection.projectCount": (count) => (count <= 1 ? `${count} projet` : `${count} projets`), // {count} projects
  "collection.renameTitle": "Renommer la collection",
  "collection.convertTitle": "Convertir en collection",
  "collection.convertDesc": "Convertissez ce groupe en collection pour y organiser des projets et des sous-groupes. Les sessions et sous-groupes existants sont conservés.",
  "collection.convertSubmit": "Convertir",
  "collection.moveTo": "Déplacer vers une collection",
  "collection.none": "Niveau supérieur",
  "collection.setWorkingDir": "Définir le répertoire de travail…",
  "collection.setWorkingDirTitle": "Répertoire de travail de la collection",
  "collection.workingDir": "Répertoire de travail",
  "collection.workingDirOptional": "Répertoire de travail (facultatif)",
  "collection.workingDirPlaceholder": "Laisser vide pour aucun répertoire par défaut",
  "collection.workingDirDesc": "Les nouvelles sessions créées dans cette collection démarrent dans ce répertoire. Les sous-collections sans répertoire propre en héritent.",
  "collection.workingDirHint": "Laisser vide pour ne définir aucun répertoire par défaut. Les sessions démarreront dans votre dossier personnel.",
  "collection.workingDirInheritHint": (parentName, path) =>
    `Laisser vide pour hériter de « ${parentName} » (${path}).`,
  "collection.inheritedFrom": (parentName) => `Hérité de ${parentName}`,
  "group.setProject": "Définir le projet…",
  "group.setProjectTitle": "Projet du groupe",
  "group.project": "Projet",
  "group.projectNone": "Aucun",
  "group.projectDesc":
    "Les nouvelles sessions de ce groupe, et des sous-groupes sans projet propre, démarrent dans le dossier du projet et comptent comme son travail.",
  "group.projectInherit": (groupName, projectName) => `Hériter de « ${groupName} » (${projectName})`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName} (hérité de ${groupName})`,
  "collection.clearWorkingDir": "Effacer",
  "tree.cloneProject": "Cloner depuis Git", // Clone from Git
  "createProject.title": "Créer un projet",
  "createProject.name": "Nom du projet",
  "createProject.namePlaceholder": "mon-projet",
  "createProject.choose": "Choisir…",
  "createProject.invalidName": "Saisissez un seul nom de dossier sans / ni \\.",
  "createProject.creating": "Création…",
  "createProject.submit": "Créer le projet",
  "clone.title": "Cloner un dépôt Git", // Clone Git Repository
  "clone.url": "URL du dépôt", // Repository URL
  "clone.urlPlaceholder": "https://… ou git@…",
  "clone.branch": "Branche (facultatif)", // Branch (optional)
  "clone.branchPlaceholder": "Branche par défaut si vide", // Default branch if empty
  "clone.folder": "Nom du dossier", // Folder name
  "clone.folderPlaceholder": "Auto depuis l’URL", // Auto from URL
  "clone.cloning": "Clonage…", // Cloning…
  "clone.cancelling": "Annulation…",
  "clone.stageStarting": "Démarrage de Git…",
  "clone.stageConnecting": "Connexion au dépôt…",
  "clone.stagePreparing": "Préparation des objets…",
  "clone.stageReceiving": "Réception des objets…",
  "clone.stageResolving": "Résolution des deltas…",
  "clone.stageCheckout": "Extraction des fichiers…",
  "clone.stageFinalizing": "Finalisation…",
  "clone.stageImporting": "Importation du projet…",
  "clone.elapsed": (seconds: number) => `${seconds} s écoulées`,
  "clone.slowHint":
    "Aucune progression depuis 30 secondes. Vérifiez le réseau ou le proxy de la machine distante ; vous pouvez annuler puis réessayer.",
  "clone.submit": "Cloner", // Clone
  "tree.archivedSessions": "Sessions archivées", // Archived Sessions
  "tree.searchPlaceholder": "Rechercher sessions / groupes…", // Search sessions / groups…
  "tree.clearSearch": "Effacer la recherche", // Clear search
  "tree.filterWorking": "En cours", // Working
  "tree.filterAsking": "À traiter", // Pending
  "tree.filterWaiting": "Consulté", // Viewed
  "tree.filterBackground": "Tâches actives", // Tasks running
  "tree.filterStatus": "Filtrer par état", // Filter by status
  "tree.refreshStatusFilter": "Actualiser le filtre d’état",
  "tree.refreshStatusMatch": "Actualiser l’état",
  "tree.setStatus": "Définir l’état", // Set Status
  "tree.muteSession": "Mettre en sourdine", // Mute
  "tree.unmuteSession": "Désactiver la sourdine", // Unmute
  "tree.mutedHint": "En sourdine · ne passe jamais en « À traiter »", // Muted · never enters Pending
  "tree.filterStatusSection": "État", // Status
  "tree.filterMarkSection": "Repère", // Mark
  "tree.sortSection": "Ordre", // Order
  "tree.sortByActivity": "Trier par activité", // Sort by activity
  "tree.newSessionsAtTop": "Insérer les nouvelles sessions en haut",
  "tree.limitSidebarSessions": "Limiter à 5 sessions",
  "tree.showMoreSessions": "Afficher plus",
  "tree.sortByActivityHint": "Place en haut les projets et sessions les plus récemment actifs ; désactivé, l’ordre manuel est rétabli.", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "Principale",
  "tree.viewUntitled": "Vue sans nom",
  "tree.viewDefaultName": (n) => `Vue ${n}`,
  "tree.viewPrimary": "Vue principale",
  "tree.viewManage": "Gérer la vue",
  "tree.viewSetPrimary": "Définir comme principale",
  "tree.viewRename": "Renommer la vue",
  "tree.viewName": "Nom de la vue",
  "tree.viewDelete": "Supprimer la vue",
  "tree.viewDeletePrimary": "La vue principale ne peut pas être supprimée",
  "tree.viewDeleteTitle": "Supprimer la vue arborescente",
  "tree.viewDeleteConfirm": (name) =>
    `Supprimer « ${name} » ? Ses recherches et filtres enregistrés seront supprimés, sans affecter les projets ni les sessions.`,
  "tree.viewSplitRight": "Scinder la vue de l’arbre vers la droite",
  "tree.viewSplitDown": "Scinder la vue de l’arbre vers le bas",
  "tree.viewAdd": "Copier la vue actuelle dans un nouvel onglet",
  "tree.viewCount": (n) =>
    `${n} vue${n > 1 ? "s" : ""} arborescente${n > 1 ? "s" : ""}`,
  "mark.menu": "Repère", // Mark
  "mark.urgent": "Urgent", // Urgent
  "mark.important": "Important", // Important
  "mark.bug": "Bogue", // Bug
  "mark.done": "Terminé", // Done
  "mark.wip": "En cours", // In progress
  "mark.pinned": "Épinglé", // Pinned
  "mark.idea": "Idée", // Idea
  "mark.caution": "Attention", // Caution
  "tree.clearAllNotifications":
    "Effacer tous les badges de notification (points de session et badge du Dock)", // Clear all notification badges…
  "tree.noProjectsPre":
    "Aucun projet pour l'instant. Cliquez sur l'icône de dossier ou appuyez sur ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": " pour importer un répertoire.", // to import a directory.
  "tree.openProject": "Ouvrir un projet", // Open Project
  "tree.noAttention": "Aucune session ne correspond au filtre d'état", // No sessions match the status filter
  "tree.noMatch": "Aucun résultat", // No matches
  "tree.otherProjects": "Autres projets", // Other projects

  // Dialog fields
  "tree.groupName": "Nom du groupe", // Group name
  "tree.sessionNameAuto": "Nom de session (vide = nommage auto)", // Session name (leave empty to auto-name)
  "tree.editSession": "Modifier la session", // Edit Session
  "tree.sessionName": "Nom de session", // Session name
  "tree.shellLabel": "Shell (vide = défaut système)", // Shell (leave empty for system default)
  "tree.shellMenu": "Shell",
  "tree.downloadFullGitbash": "Télécharger Git Bash complet",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "Téléchargement de Git Bash complet…",
  "gitbash.extracting": "Extraction de Git Bash complet…",
  "gitbash.done": "Git Bash complet est prêt.",
  "gitbash.failed": "Échec du téléchargement de Git Bash",
  "tree.shellSystemDefault": "Défaut système", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name} (par défaut)`,
  "form.customOption": "Personnalisé…", // Custom…
  "tree.cwdLabel": "Répertoire de travail (vide = racine du projet)", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "Commande de démarrage (optionnel)", // Startup command (optional)
  "tree.engineLabel": "S'ouvre en",
  "tree.engineTui": "Vue terminal",
  "tree.engineChat": "Vue conversation",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "L'agent s'exécute dans sa propre interface de terminal.",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "Présentation sous forme de messages et de cartes d'outils ; les demandes d'autorisation sont traitées dans l'interface.",
  "tree.agentArgsLabel": "Arguments de lancement (optionnel)", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "Répertoire de travail",
  "tree.workingDirPlaceholder": "Laisser vide pour le répertoire par défaut",
  "preset.savedTitle": "Préréglages enregistrés",
  "preset.empty": "Aucun préréglage enregistré.",
  "preset.deleteHint": "La suppression d’un préréglage ne supprime pas les sessions existantes.",
  "preset.deleteNamed": (name: string) => `Supprimer le préréglage « ${name} »`,
  "preset.deleteConfirm": (name: string) => `Supprimer le préréglage « ${name} » ?`,
  "preset.execPathLabel": "Exécutable (facultatif)",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "Laissez vide pour utiliser la commande configurée de l'agent. Renseignez-le pour que cette session seule utilise un remplaçant compatible.",
  "preset.saveLabel": "Enregistrer comme préréglage",
  "preset.namePlaceholder": "Nommer ce préréglage",
  "preset.iconChoose": "Choisir une icône",
  "preset.iconClear": "Retirer",
  "preset.iconHint":
    "Les images carrées conviennent le mieux ; les autres sont recadrées et réduites en 64x64.",
  "tree.permissionSkipLabel": "Ignorer toutes les confirmations de permission", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "Lance avec le drapeau de contournement de cet agent (p. ex. Claude --dangerously-skip-permissions ; Codex désactive aussi son bac à sable). Appliqué à chaque lancement — à utiliser avec prudence.",
  "tree.permissionUnsupported":
    "OpenCode gère les permissions via son fichier de configuration — aucun drapeau de lancement, donc cette option ne s'applique pas.",
  "tree.permissionUnsupportedPi":
    "Pi exécute les outils sans demandes d'autorisation par conception — cette option ne s'applique pas.",

  // Boîte de dialogue « Nouvelle session agent »
  "newAgent.desc":
    "Vous pouvez nommer la session et ajouter des arguments de lancement personnalisés (transmis à la commande de l'agent, par ex. --model opus). Laissez les deux vides et appuyez sur Entrée pour la démarrer normalement.", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "Suppression groupée", // Batch Delete
  "tree.deleteProjectTitle": "Supprimer le projet", // Delete Project
  "tree.deleteGroupTitle": "Supprimer le groupe", // Delete Group
  "tree.deleteSessionTitle": "Supprimer la session", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `Supprimer les ${n} éléments sélectionnés (les projets/groupes suppriment en cascade leurs sous-groupes et sessions). Action irréversible.`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `Supprimer le projet « ${name} » ? Tous ses sous-groupes et sessions seront aussi supprimés. Action irréversible.`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `Supprimer le groupe « ${name} » ? Tous ses sous-groupes et sessions seront aussi supprimés. Action irréversible.`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `Supprimer la session « ${name} » (et toutes ses sessions enfants) ? Action irréversible.`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "Nom", // Name
  "info.type": "Type", // Type
  "info.status": "État", // Status
  "info.notYetCaptured":
    "Pas encore généré (capturé après la première exécution)", // Not yet generated (captured after first run)
  "info.sessionId": "ID de session", // Session ID
  "info.projectId": "ID du projet", // Project ID
  "info.cwd": "Répertoire", // Working dir
  "info.initCmd": "Commande", // Startup cmd
  "info.agentArgs": "Arguments", // Launch args
  "info.launchCmd": "Commande complète", // Full launch command
  "info.permission": "Permission", // Permission
  "info.permissionSkip": "Ignorer toutes les confirmations", // Skip all confirmations
  "info.parentSessionId": "ID parent", // Parent ID
  "info.termTitle": "Titre du terminal", // Terminal title
  "info.notifications": "Notifications", // Notifications
  "info.muted": "En sourdine (ne passe jamais en « À traiter »)", // Muted (never enters Pending)
  "info.createdAt": "Créé le", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `Résultats : ${count}`,
  "importSessions.selected": ({ count }: { count: number }) => `Sélection : ${count}`,
  "importSessions.clearSelection": "Désélectionner tout",
  "importSessions.clearFilters": "Effacer les filtres",
  "importSessions.agentFilter": "Filtrer par agent",
  "importSessions.allAgents": "Tous les agents",
  "importSessions.noHistory": "Aucune session antérieure trouvée pour le répertoire de ce projet.",
  "importSessions.title": "Importer des sessions",
  "importSessions.description": "Recherchez les sessions Codex, Claude, OpenCode, Pi, OMP, ZCode, DeepSeek et Kiro dont le répertoire de travail correspond à ce projet. Sélectionnez les sessions à ajouter au projet, puis ouvrez-en une pour reprendre la conversation. Pour Kiro, seuls les historiques contenant uniquement du texte peuvent être affichés pour le moment.",
  "importSessions.search": "Rechercher par titre, agent ou ID de session",
  "importSessions.empty": "Aucune session correspondante.",
  "importSessions.imported": "Déjà importée",
  "importSessions.confirm": ({ count }: { count: number }) => `Importer (${count})`,
  "importSessions.success": ({ count }: { count: number }) => `Sessions ajoutées au projet : ${count}.`,
  "resume.title": "Reprendre une session", // Resume Session
  "resume.desc":
    "Choisissez le type d'agent et saisissez le session id propre à l'agent ; l'ouverture reprend la conversation d'origine.", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "Type d'agent", // Agent type
  "resume.sessionIdPlaceholder": "Session id de la conversation", // Conversation session id
  "resume.confirm": "Reprendre et ouvrir", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "Nouvelle session worktree…", // New Worktree Session…
  "worktree.worktreeNameLabel": "Nom du worktree", // Worktree name
  "worktree.worktreeNameHint":
    "Sert de nom de répertoire et de branche du worktree.", // Used as the worktree directory and branch name.
  "worktree.createFailed": "Impossible de créer le worktree", // Couldn't create the worktree
  "worktree.noRepoRoot": "Ce projet n'a pas de chemin de dépôt git utilisable.", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "Aucun", // None
  "worktreeSel.modeNew": "Nouveau", // New
  "worktreeSel.modeExisting": "Existant", // Existing
  "worktreeSel.loading": "Chargement des worktrees…", // Loading worktrees…
  "worktreeSel.empty": "Aucun worktree existant dans ce dépôt.", // No existing worktrees in this repository.
  "worktreeSel.loadFailed":
    "Impossible de lister les worktrees (pas un dépôt git ?).", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint":
    "Les sessions créées dans ce groupe utiliseront ce worktree par défaut.", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "Déplacer le groupe vers un worktree",
  "worktree.moveGroupHint":
    "Les sessions créées désormais dans ce groupe utiliseront ce worktree. Celles qui existent déjà conservent leur répertoire actuel.",

  // ── Archive panel ──
  "archive.title": "Sessions archivées", // Archived Sessions
  "archive.empty1": "Aucune session archivée.", // No archived sessions.
  "archive.empty2":
    "Faites un clic droit sur une session dans la barre latérale et choisissez « Archiver la session » pour la ranger ici.", // Right-click a session in the sidebar…
  "archive.restore": "Restaurer en session normale", // Restore to normal session
  "archive.export": "Exporter le contexte complet en Markdown", // Export full context as Markdown
  "archive.deleteForever": "Supprimer définitivement (avec l'enregistrement)", // Delete permanently (with recording)
  "archive.pickOne":
    "Sélectionnez une session archivée à gauche pour voir sa transcription", // Select an archived session on the left…
  "archive.recordingEnd": "--- Fin de l'enregistrement ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) =>
    `Échec de lecture de l'enregistrement : ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "Rechercher dans l'enregistrement…", // Search in recording…
  "archive.searchTranscript": "Rechercher dans la transcription…", // Search transcript…
  "archive.searchPlaceholder": "Rechercher dans les archives…", // Search archived content…
  "archive.msgCountAll": (n) => (n === 1 ? "1 message" : `${n} messages`), // {n} messages
  "archive.msgCountFiltered": (shown, total) => `${shown} / ${total} messages`, // {shown} / {total} messages
  "archive.you": "Vous", // You
  "archive.toolsUsed": (tools) => `Outils : ${tools}`, // Tools: {tools}
  "archive.noMatch": "Aucun message correspondant", // No matching messages
  "archive.emptyTranscript": "Transcription vide", // Transcript is empty
  "archive.loadingTranscript": "Chargement de la transcription…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "Rechercher sessions, contenus et connaissances…",
  "search.inLocationPlaceholder": (name) => `Rechercher dans ${name}…`, // Search in {name}…
  "search.allLocations": "Tous les projets et collections", // All projects & collections
  "search.filterLocation": "Filtrer par projet ou collection", // Filter by project or collection
  "search.hint":
    "Recherchez le contenu des sessions. Les sessions archivées sont exclues par défaut — cochez « Inclure les archives » pour les ajouter.", // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "Inclure les archives", // Include archived
  "search.includeArchivedHint":
    "Rechercher aussi dans les sessions archivées (désactivé par défaut)", // Also search archived sessions (off by default)
  "search.searching": "Recherche…", // Searching…
  "search.progress": (sessions, bytes) => `Recherche… ${sessions} sessions vérifiées · ${bytes} lus`,
  "search.noResults": "Aucune correspondance", // No matches found
  "search.sessionCount": (n) => (n === 1 ? "1 session" : `${n} sessions`), // n sessions
  "search.matchCount": (n) =>
    n === 1 ? "1 correspondance" : `${n} correspondances`, // n matches
  "search.pickSession":
    "Sélectionnez une session à gauche pour voir ses correspondances", // Select a session on the left to see its matches
  "search.openSession": "Ouvrir la session", // Open session
  "search.backToResults": "Retour aux résultats", // Back to results
  "search.archivedBadge": "Archivée", // Archived
  "search.summary": (m, s) =>
    `${m} ${m === 1 ? "correspondance" : "correspondances"} · ${s} ${s === 1 ? "session" : "sessions"}`, // X matches · N sessions
  "search.pending": (n) =>
    n === 1 ? "1 session est encore en cours d’indexation ; les résultats peuvent être incomplets." : `${n} sessions sont encore en cours d’indexation ; les résultats peuvent être incomplets.`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `${n} sur ${total}`, // N of M
  "search.roleTerminal": "Terminal", // Terminal
  "search.collapseGroup": "Réduire", // Collapse
  "search.expandGroup": "Développer", // Expand
  "search.cappedNote": (l, total) => `${l} sur ${total} localisables`, // L of total locatable
  "search.resultCount": (n) => (n === 1 ? "1 résultat" : `${n} résultats`),
  "search.scopeAll": "Tout",
  "search.scopeSessions": "Sessions",
  "search.scopeContent": "Contenu",
  "search.scopeKnowledge": "Connaissances",
  "search.sectionAttention": "À consulter",
  "search.sectionRecent": "Ouvertes et récentes",
  "search.sectionSessions": "Sessions",
  "search.sectionContent": "Contenu des sessions",
  "search.sectionKnowledge": "Base de connaissances",
  "search.sectionNotes": "Notes",
  "search.sectionMemories": "Connaissances de session",
  "search.recentQueries": "Recherches récentes",
  "search.clearRecent": "Effacer",
  "search.clearInput": "Effacer la recherche",
  "search.viewAll": (n) => `Tout afficher (${n})`,
  "search.filterAgent": "Filtrer par type",
  "search.allAgents": "Tous les types",
  "search.badgeOpen": "Ouverte",
  "search.badgeAttention": "Attention",
  "search.openInArchive": "Ouvrir dans l'archive",
  "search.openEntry": "Ouvrir l'entrée",
  "search.openNote": "Ouvrir la note",
  "search.keyNavigate": "Naviguer",
  "search.keyOpen": "Ouvrir",
  "search.keyScope": "Portée",
  "search.keyClose": "Fermer",
  "search.emptyLandingTitle": "Accéder partout dans VelaTerm",
  "search.emptyLandingDesc":
    "Retrouvez des sessions par nom ou chemin, recherchez dans tout l'historique ou consultez vos notes de la base de connaissances.",
  "search.sectionAllSessions": "Toutes les sessions",
  "search.emptyContentTitle": "Rechercher dans le contenu des sessions",
  "search.emptyContentDesc":
    "Saisissez des mots-clés pour rechercher dans l'historique des conversations et la sortie du terminal.",
  "search.emptyKnowledgeTitle": "Aucune entrée ni note pour le moment",
  "search.emptyKnowledgeDesc":
    "Les connaissances de session et les notes Markdown locales s'afficheront ici dès qu'elles seront créées.",
  "search.emptyKnowledge":
    "Saisissez un terme pour rechercher dans les connaissances de session et les notes locales.",
  "search.noKnowledgeResults": "Aucune entrée ni note correspondante.",
  "search.lineLabel": (line) => `Ligne ${line}`,

  // ── Center pane ──
  "center.noSession": "Aucune session", // No session
  "center.createTerminal": "Créer un terminal", // Create Terminal
  "center.startTitle": "Démarrer une session", // Start a session
  "center.startHint": "Choisissez une session dans la barre latérale ou démarrez-en une nouvelle.", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "Modifications non enregistrées", // Unsaved changes
  "tab.newTerminal": "Nouveau terminal", // New terminal
  "tab.listTabs": "Liste des onglets ouverts",
  "tab.filterPlaceholder": "Filtrer les onglets ouverts…",
  "tab.noMatchingTabs": "Aucun onglet correspondant",
  "tab.newDocument": "Nouveau document", // New document
  "tab.bgTitle": (n) =>
    `Onglets maintenus en arrière-plan : ${n} (processus toujours actifs)`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `Arrière-plan ${n}`, // Background {n}
  "tab.scratchFallback": "(terminal temporaire)", // (scratch terminal)
  "tab.killBgTab":
    "Fermer cet onglet d'arrière-plan (ses processus se termineront)", // Kill this background tab…
  "tab.newBrowserTab": "Nouvel onglet", // New Tab
  "tab.refreshFile": "Recharger le fichier", // Refresh File
  "tab.closeOthers": "Fermer les autres onglets", // Close Other Tabs
  "tab.closeRight": "Fermer les onglets à droite", // Close Tabs to the Right
  "tab.closeAll": "Fermer tous les onglets", // Close All Tabs
  "tab.sendToBackground": "Passer en arrière-plan", // Send to Background

  // ── Navigateur intégré ──
  "browser.back": "Retour", // Back
  "browser.forward": "Avancer", // Forward
  "browser.reload": "Recharger", // Reload
  "browser.desktopOnly":
    "Les onglets de navigateur s'ouvrent uniquement dans l'application de bureau.", // Browser tabs open in the desktop app only.
  "browser.stop": "Arrêter le chargement", // Stop loading
  "browser.openExternal": "Ouvrir dans le navigateur système", // Open in system browser
  "browser.addressPlaceholder": "Saisir une URL ou des termes de recherche", // Enter URL or search terms
  "browser.quickAccess": "Accès rapide", // Quick access
  "browser.loading": "Chargement…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "Quitter VelaTerm ?", // Quit VelaTerm?
  "quit.closeWindowTitle": "Fermer la fenêtre principale ?", // Close the main window?
  "quit.body":
    "Toutes les sessions de terminal et d'agent en cours seront arrêtées.", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "Les fenêtres distantes ouvertes seront également fermées.", // Open remote windows will also be closed.
  "quit.saveWorkspace": "Enregistrer l'espace de travail", // Save workspace
  "quit.saveWorkspaceHint":
    "Rouvrir les mêmes onglets et divisions la prochaine fois. Les terminaux sont restaurés, mais pas redémarrés.", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "Quitter", // Quit
  "dormant.body":
    "Restauré depuis l'espace de travail enregistré. Aucun processus n'est encore en cours.", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "Démarrer", // Start
  "overlimit.title": (max) => `Limite d'arrière-plan dépassée (${max})`, // Background keep-alive over limit ({max})
  "overlimit.body":
    "All background tabs are working or awaiting your reply. Choose one to end:", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "End Selected", // End Selected
  "overlimit.keep": "Keep for Now", // Keep for Now
  "overlimit.earliest": "earliest", // earliest
  "overlimit.statusWorking": "working", // working
  "overlimit.statusAsking": "awaiting reply", // awaiting reply
  "overlimit.statusWaiting": "waiting", // waiting

  // ── Terminal pane ──
  "term.paste": "Coller", // Paste
  "term.pasteUseShortcut": "Coller (appuyez sur ⌘V)", // Paste (press ⌘V)
  "term.selectAll": "Tout sélectionner", // Select All
  "term.autoCopied": (n: number) => `${n} caractères copiés · ⌘V pour coller`,
  "term.clear": "Effacer", // Clear
  "term.searchMenu": "Rechercher…", // Search…  ⌘F
  "term.splitRight": "Diviser à droite", // Split right (⌘D)
  "term.splitDown": "Diviser en bas", // Split down (⌘⇧D)
  "term.closePane": "Fermer le volet", // Close split
  "term.redraw": "Redessiner", // Redraw
  "pane.chatFontSettings": "Paramètres de police de la conversation", // Conversation font settings
  "pane.termFontSettings": "Paramètres de police du terminal", // Terminal font settings
  "term.mirrorTooltip":
    "Affichage miroir (taille contrôlée par un autre client). Cliquez pour adapter le PTY à cette fenêtre", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) =>
    `⤢ Miroir${dims} · cliquer pour adapter à cette fenêtre`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) =>
    `⤢ Miroir${dims} · adapter à cette fenêtre`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `Échec d'envoi de ${n} image${n === 1 ? "" : "s"}${lastError ? ` : ${lastError}` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "Impossible de lire l'image du presse-papiers. Copiez-la de nouveau puis réessayez.",
  "term.starting": (agent) => `Démarrage de ${agent}…`, // Starting {agent}…
  "term.startFailed": (err) => `Échec du démarrage : ${err}`, // Failed to start: {err}

  // ── Carte d'aide à l'installation d'un agent ──
  "agentVersion.label": "Version de l’agent",
  "agentVersion.loading": "Vérification de la version…",
  "agentVersion.unavailable": "Version indisponible",
  "agentVersion.running": (version) => `Version en cours d’exécution : ${version}`,
  "agentVersion.installed": (version) => `Version installée : ${version}`,
  "agentVersion.update": (version) => `Mise à jour : v${version}`,
  "agentVersion.upgrade": (version) => `La version ${version} est disponible. Ouvrir les instructions officielles de mise à jour.`,
  "agentVersion.checkFailed": "Impossible de vérifier les mises à jour.",
  "agentVersion.upgradeAction": (version) => `La version ${version} est disponible. Cliquer pour mettre à jour.`,
  "agentUpdate.title": (label) => `Mettre à jour ${label}`,
  "agentUpdate.commandHint": "VelaTerm va exécuter la commande de mise à jour fournie par l’agent :",
  "agentUpdate.confirm": "Mettre à jour",
  "agentUpdate.docs": "Instructions officielles",
  "agentUpdate.running": "Mise à jour en cours…",
  "agentUpdate.background": "Vous pouvez fermer cette fenêtre ; la mise à jour se poursuivra.",
  "agentUpdate.waiting": "En attente de la sortie…",
  "agentUpdate.succeeded": (label, version) => `${label} a été mis à jour vers la v${version}.`,
  "agentUpdate.unchanged": (version) => `La commande est terminée, mais la version installée est toujours la v${version}. Consultez la sortie ci-dessus.`,
  "agentUpdate.finished": "La commande de mise à jour est terminée. Consultez la sortie ci-dessus.",
  "agentUpdate.failed": "La mise à jour n’a pas abouti. Consultez la sortie ci-dessus, ou copiez la commande et exécutez-la dans un terminal.",
  "agentUpdate.broken": (label) => `${label} ne démarre plus après la mise à jour, qui est donc incomplète. Consultez la sortie ci-dessus, ou réinstallez ${label}.`,
  "agentUpdate.timedOut": "La mise à jour a été interrompue au bout de 15 minutes. Copiez la commande et exécutez-la dans un terminal.",
  "agentUpdate.restartHint": "Cette conversation utilise encore la version précédente. Redémarrez l’agent pour passer à la nouvelle : la conversation est conservée et la nouvelle version démarrera à votre prochain message.",
  "agentUpdate.restart": "Redémarrer l’agent",
  "agentUpdate.startFailed": "Impossible de lancer la mise à jour. Veuillez réessayer.",
  "agentInstall.title": (label) => `${label} n'est pas installé`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `VelaTerm n'a pas trouvé ${label} dans votre PATH. Installez-le pour lancer cette session.`, // couldn't find {label} on PATH
  "agentInstall.install": "Installer", // Install now
  "agentInstall.retry": "Relancer", // Retry launch
  "agentInstall.dismiss": "Je m'en occupe", // I'll do it myself
  "agentInstall.docs": "Documentation", // Install docs
  "agentInstall.needsNode": "Nécessite Node.js / npm", // Requires Node.js / npm
  "agentInstall.runInTerminal": "Exécutez cette commande dans un terminal pour l'installer, puis renvoyez votre message.",
  "agentInstall.installing": "Installation…", // Installing…
  "agentInstall.installingDesc": "Téléchargement et installation en cours. Cela peut prendre quelques minutes.", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "L'installation n'a pas abouti. Exécutez cette commande dans un terminal pour en voir la cause, puis renvoyez votre message.", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "Après l'installation :", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `Chemin de l'exécutable de ${label} enregistré dans les réglages :`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) => `${label} est installé`, // {label} is installed
  "agentInstall.doneDesc":
    "Relancez cette session pour commencer à l'utiliser.", // Relaunch this session to start using it.
  "agentInstall.restartNow": "Relancer maintenant", // Relaunch now
  "agentInstall.later": "Plus tard", // Later
  "agentInstall.pathLabel": "Chemin de l'exécutable", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "Déjà installé en dehors du PATH ? Indiquez le chemin complet de l'exécutable.", // Already installed outside PATH?
  "agentInstall.pathSave": "Utiliser ce chemin", // Use this path
  "agentInstall.pathBrowse": "Parcourir…", // Browse…
  "agentInstall.openTerminal": "Installer dans le terminal",
  "agentInstall.cancelling": "Annulation…",
  "agentInstall.phaseDownload": "Téléchargement",
  "agentInstall.phaseExtract": "Extraction",
  "agentInstall.phaseVerify": "Vérification",
  "agentInstall.phaseRemove": "Suppression…",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} Mo`,
  "agentInstall.progressDownloaded": (done: string) => `${done} Mo téléchargés`,
  "agentInstall.notInstalledBadge": "Non installé",
  "agentInstall.statusInstalled": "Installé",
  "agentInstall.statusManaged": "Installé par VelaTerm",
  "agentInstall.statusCustom": "Chemin personnalisé",
  "agentInstall.statusBroken": "Démarrage impossible",
  "agentInstall.reinstall": "Réinstaller",
  "agentInstall.removeManaged": "Supprimer",
  "agentInstall.managedReadyDesc": (label: string) =>
    `VelaTerm a téléchargé et vérifié ${label}. Relancez cette session pour commencer à l'utiliser.`,
  "agentInstall.errNetwork":
    "Impossible de télécharger le paquet d'installation. Vérifiez votre connexion réseau et réessayez.",
  "agentInstall.errChecksum":
    "La vérification d'intégrité du paquet téléchargé a échoué. Veuillez réessayer.",
  "agentInstall.errCorrupt":
    "Impossible de décompresser le paquet d'installation téléchargé. Veuillez réessayer.",
  "agentInstall.errBroken":
    "L'installation est terminée, mais l'exécutable n'a pas pu démarrer. Réinstallez-le ou consultez la documentation officielle.",
  "agentInstall.errNodeMissing":
    "Node.js et npm sont requis pour installer cet agent. Installez d'abord Node.js, puis réessayez.",
  "agentInstall.errIo":
    "Impossible d'écrire les fichiers d'installation sur le disque. Vérifiez l'espace disponible et les autorisations.",
  "agentInstall.errFailed":
    "L'installation n'a pas pu aboutir. Réessayez ou exécutez la commande ci-dessous dans un terminal.",
  "agentInstall.errUnsupported":
    "L'installation automatique n'est pas disponible pour cet agent sur votre système.",
  "agentInstall.errBusy":
    "Une autre opération d'installation pour cet agent est encore en cours. Veuillez patienter un instant.",
  "agentInstall.errRemoveFailed":
    "Impossible de supprimer les fichiers installés. Fermez les sessions en cours et réessayez.",
  "agentInstall.errInUse": (label: string) =>
    `Fermez les sessions ${label} en cours avant de supprimer cette installation.`,
  "agentInstall.errDiskFull": (mb: string) =>
    `Espace disque insuffisant (au moins ${mb} Mo requis). Libérez de l'espace puis réessayez.`,
  "agentInstall.outdatedTitle": (label: string) => `${label} doit être mis à jour`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `La version installée de ${label} (v${current}) est antérieure à la version minimale prise en charge (v${minimum}) pour la vue conversation.`,
  "agentInstall.updateNow": "Mettre à jour",
  "agentInstall.updateAvailable": "Mettre à jour",
  "agentInstall.statusOutdated": "Mise à jour requise",
  "agentInstall.catalogInstalled": (count: number) => `Installés (${count})`,
  "agentInstall.catalogAvailable": (count: number) => `Disponibles à l'installation (${count})`,
  "agentInstall.catalogRefresh": "Actualiser",
  "agentInstall.catalogRefreshing": "Actualisation…",
  "agentInstall.catalogConfigure": "Configurer",
  "agentInstall.catalogHideConfig": "Terminer",
  "agentInstall.autoUpdateLabel": "Mettre à jour automatiquement les agents installés par VelaTerm",
  "agentInstall.autoUpdateHint":
    "Télécharge discrètement les nouvelles versions en arrière-plan lors de l'utilisation d'un agent géré par VelaTerm, sans interrompre les sessions actives.",
  "search.placeholder": "Rechercher dans le terminal", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "WYSIWYG", // WYSIWYG
  "doc.visual": "Visuel",
  "doc.source": "Code source",
  "doc.compare": "Comparaison",
  "doc.editorLoadFailed": "Impossible de charger l’éditeur Markdown.",
  "doc.imageOnly": "Seuls les fichiers image peuvent être insérés ici.",
  "doc.searchPlaceholder": "Rechercher", // Find
  "doc.searchReplacePlaceholder": "Remplacer", // Replace
  "doc.searchReplace": "Remplacer", // Replace
  "doc.searchReplaceAll": "Tout", // All
  "doc.searchNoMatch": "Aucun résultat", // No results
  "doc.searchCaseSensitive": "Respecter la casse", // Match case
  "doc.searchToggleReplace": "Afficher le remplacement", // Toggle replace
  "doc.fileTree": "Arborescence", // File tree
  "doc.treeUp": "Dossier parent", // Parent folder
  "doc.sidebar": "Panneau latéral", // Sidebar
  "doc.unsaved": "Non enregistré", // Unsaved
  "doc.saveAsTitle": "Enregistrer sous", // Save As
  "doc.saveAsName": "Nom du fichier", // File name
  "doc.outline": "Plan", // Outline
  "doc.outlineEmpty": "Aucun titre", // No headings
  "doc.saving": "Enregistrement…", // Saving…
  "doc.overwriteConfirm":
    "Un fichier portant ce nom existe déjà. Cliquez sur « Remplacer » pour le remplacer.", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "Enregistrer", // Save
  "doc.externalChanged":
    "Le fichier a été modifié sur le disque (vous avez des modifications locales non enregistrées).", // The file was modified on disk…
  "doc.reloadDiscard": "Recharger (abandonner mes modifications)", // Reload (discard my changes)
  "doc.externalChangedClean": "Le fichier a été modifié sur le disque.", // The file was modified on disk.
  "doc.reload": "Recharger", // Reload
  "doc.ignore": "Ignorer", // Ignore
  "doc.loadingFile": (title) => `Chargement de ${title}…`, // Loading {title}…
  "doc.closeTitle": "Fermer le document", // Close Document
  "doc.unsavedBody": (title) =>
    `« ${title} » a des modifications non enregistrées.`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "Enregistrer et fermer", // Save & Close
  "doc.closeNoSave": "Fermer sans enregistrer", // Close Without Saving
  "doc.conflictTitle": "Conflit d'enregistrement", // Save Conflict
  "doc.conflictBody":
    "Le fichier sur le disque a été modifié de l'extérieur. L'écraser quand même avec le contenu actuel ?", // The file on disk was modified externally…
  "doc.overwrite": "Écraser", // Overwrite
  "doc.saveFailed": (err) => `Échec de l'enregistrement : ${err}`, // Save failed: {err}
  "doc.closeTab": "Fermer l'onglet", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `Lecture seule : affichage des 10 premiers Mo sur ${size}. L'enregistrement est désactivé pour ne pas écraser le reste du fichier.`,
  "doc.imgLoading": (title, size) => `Chargement de ${title} (${size})…`, // Loading {title} ({size})…
  "doc.imgBeingWritten":
    "Le fichier est en cours d'écriture ; il sera rechargé automatiquement une fois stabilisé.", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed":
    "Impossible d'afficher cette image (format non pris en charge ou fichier corrompu).", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "Ajuster", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed":
    "Impossible de charger ce fichier multimédia. Il a peut-être été déplacé ou supprimé.", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed":
    "Impossible de lire ce fichier multimédia dans VelaTerm (format ou codec non pris en charge).", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview":
    "Ce type de fichier ne peut pas être prévisualisé dans VelaTerm.", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "Exporter en PDF", // Export PDF
  "doc.diagramError": "Erreur de diagramme", // Diagram error
  "doc.frontMatter": "En-tête YAML", // Front matter
  "doc.focusMode": "Mode concentration", // Focus Mode
  "doc.typewriterMode": "Mode machine à écrire", // Typewriter Mode
  "doc.statsLabel": "Statistiques du document", // Document statistics
  "doc.statWords": (n: number, count: string) => (n <= 1 ? `${count} mot` : `${count} mots`), // N words
  "doc.statCharacters": (n: number, count: string) => (n <= 1 ? `${count} caractère` : `${count} caractères`), // N characters
  "doc.statLines": (n: number, count: string) => (n <= 1 ? `${count} ligne` : `${count} lignes`), // N lines
  "doc.statMinutes": (_n: number, count: string) => `${count} min de lecture`, // N min read

  // ── Right information panel ──
  "panel.noSession": "Aucune session sélectionnée", // No session selected
  "panel.collapseSection": "Réduire la section", // Collapse section
  "panel.expandSection": "Développer la section", // Collapse section
  "panel.openInEditor": "Ouvrir dans l'éditeur", // Open in Editor
  "panel.openInEditorTooltip":
    "Ouvrir dans l'éditeur de documents du volet central (comme la commande view)", // Open in the document editor…
  "panel.preview": "Aperçu", // Preview
  "panel.cantRead": "(impossible de lire ce fichier)", // (cannot read this file)
  "panel.binary": "(fichier binaire, pas d'aperçu)", // (binary file, no preview)
  "panel.truncated": "\n…(contenu tronqué)", // …(content truncated)
  "panel.showHidden": "Afficher les fichiers cachés", // Show hidden files
  "panel.hideHidden": "Masquer les fichiers cachés", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "Nouveau fichier", // New File
  "files.newFolder": "Nouveau dossier", // New Folder
  "files.addFolder": "Ajouter un dossier à l'espace de travail", // Add Folder to Workspace
  "files.addFolderConfirm": "Ajouter le dossier", // Add Folder
  "files.removeFolder": "Retirer le dossier de l'espace de travail", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "Ce dossier est déjà ouvert dans l'arborescence des fichiers.", // This folder is already open in the file tree.
  "files.folderMissing": "Introuvable", // Missing
  "files.nameLabel": "Nom", // Name
  "files.newTooltip": "Nouveau fichier ou dossier", // New file or folder
  "files.openInTerminal": "Open in Terminal",
  "files.collapseAll": "Tout réduire", // Collapse All
  "files.openInBrowser": "Ouvrir dans l’explorateur de fichiers",
  "files.revealInFinder": "Show in File Manager",
  "files.copyPath": "Copy Path",
  "files.copyRelPath": "Copy Relative Path",
  "files.filterPlaceholder": "Filter files…",
  "files.filterTruncated": "Seuls les premiers résultats sont affichés. Saisissez davantage de caractères pour affiner.",
  "files.dblClickOpen": "Double-cliquer pour ouvrir",
  "files.deleteConfirm": (name) =>
    `Supprimer « ${name} » ? Cette action est irréversible.`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) =>
    count === 1
      ? "Supprimer 1 élément ? Cette action est irréversible."
      : `Supprimer ${count} éléments ? Cette action est irréversible.`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "L'élément existe déjà", // Item already exists
  "files.pasteConflictBody": (name) =>
    `Un élément nommé « ${name} » existe déjà dans le dossier de destination.`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `${current} sur ${total}`, // {current} of {total}
  "files.pasteConflictApplyAll": "Appliquer à tous les conflits restants", // Apply to all remaining conflicts
  "files.pasteReplace": "Remplacer", // Replace
  "files.pasteSkip": "Ignorer", // Skip
  "files.pasteKeepBoth": "Conserver les deux", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "Transferts", // Transfers
  "transfer.download": "Télécharger", // Download
  "transfer.upload": "Envoyer des fichiers…", // Upload Files…
  "transfer.uploadTooltip": "Envoyer des fichiers dans ce dossier", // Upload files to this folder
  "transfer.clear": "Effacer", // Clear
  "transfer.cancelled": "Annulé", // Cancelled
  "transfer.failed": "Échec", // Failed
  "transfer.stalled": "Reconnexion…", // Reconnecting…
  "transfer.downloading": "Téléchargement…", // Downloading…
  "transfer.savedToDownloads": "Enregistré dans Téléchargements", // Saved to Downloads
  "transfer.foldersUnsupported": "Les dossiers ne peuvent pas être envoyés.", // Folders can't be uploaded.
  "drop.browserFilesHint": "Dans le navigateur, seules les images peuvent être déposées ici. Pour utiliser d'autres fichiers, envoyez-les d'abord dans le projet.", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "Dans le navigateur, seules les images peuvent être collées ici. Pour utiliser d'autres fichiers, envoyez-les d'abord dans le projet.", // In the browser, only images can be pasted here. To use other files, upload them to the project first.
  "files.copyFailed": "Certains fichiers n'ont pas pu être copiés. Vérifiez qu'ils existent toujours et que vous pouvez écrire dans ce dossier.", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "Certains éléments n'ont pas pu être collés. Vérifiez que la source existe toujours et que vous pouvez écrire dans ce dossier.", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) => (n === 1 ? "1 session" : `${n} sessions`), // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `Cliquez pour n'afficher que les sessions « ${label} » dans la barre latérale (cliquez à nouveau pour annuler)`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `Arrière-plan ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `Onglets maintenus en arrière-plan (limite ${max} ; au-delà, le plus ancien onglet inactif est fermé automatiquement)`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) =>
    `Onglet d'arrière-plan fermé : ${name} (limite dépassée)`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) => `Accès distant navigateur activé : ${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "Droits : Demander", // Perms: Ask
  "statusbar.permSkip": "Droits : Ignorer", // Perms: Skip
  "statusbar.notifyOn": "Notify: On", // TODO translate
  "statusbar.notifyOff": "Notify: Off", // TODO translate
  "statusbar.zoomGroup": "Zoom de l’interface",
  "statusbar.zoomOut": "Zoom arrière",
  "statusbar.zoomIn": "Zoom avant",
  "statusbar.zoomEdit": "Zoom de l’interface · Cliquez pour saisir un pourcentage (80–200 %)",
  "statusbar.zoomInput": "Pourcentage de zoom de l’interface, de 80 à 200",
  "statusbar.permTooltip":
    "Mode d'autorisation de cette session · cliquez pour changer (cette session uniquement)", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "Autorisations de cette session", // This session's permissions
  "statusbar.permOptAsk": "Demander à chaque fois (par défaut)", // Ask each time (default)
  "statusbar.permScopeHint":
    "S'applique uniquement à cette session. Pour les réglages globaux, rendez-vous dans Réglages ▸ Agents.", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "Autorisation modifiée. La session doit redémarrer pour l'appliquer. Le redémarrage reprend la conversation en cours mais interrompt toute tâche en cours. Redémarrer maintenant ?", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "Redémarrer", // Restart now
  "statusbar.permRestartLater": "Plus tard", // Later
  "statusbar.permScopeTitle": "Appliquer à ?", // Apply to?
  "statusbar.permScopeSession": "Cette session uniquement", // This session only
  "statusbar.permScopeGlobal": "Valeur par défaut globale", // Global default
  "statusbar.permScopeGlobalHint":
    "S'applique maintenant à cette session et devient la valeur par défaut pour les futures sessions de ce type (synchronisé avec les Réglages).", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ En traitement…", // ⏳ Working…
  "notify.asking": "❓ Votre confirmation est requise", // ❓ Needs your confirmation
  "notify.waiting": "✅ Répondu", // ✅ Replied
  "store.subtask": "Sous-tâche", // Subtask
  "store.splitPane": "Volet", // Split
  "export.failedTitle": "Échec de l'export de session", // Failed to export session
  "export.contextSuffix": "contexte", // context

  // ── Error panel ──
  "err.renderTitle": "Erreur de rendu", // Rendering Error
  "err.renderDesc":
    "Une erreur inattendue s'est produite. Les informations ci-dessous peuvent aider à localiser le problème.", // An unexpected error occurred…
  "err.reload": "Recharger", // Reload
  "err.uncaughtTitle": "Erreur non interceptée", // Uncaught Error
  "err.uncaughtDesc":
    "Les informations ci-dessous peuvent aider à localiser le problème.", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser":
    "La relecture des enregistrements n'est pas encore prise en charge dans le navigateur", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) => `Échec d'envoi de l'image (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "Afficher",
  "login.hidePassword": "Masquer",
  "login.passwordSaveFailed": "La connexion est établie, mais le mot de passe n’a pas pu être enregistré sur cet appareil. Réessayez.",
  "login.connecting": "Connexion…", // Connecting…
  "login.remoteAccess": "Accès distant", // Remote Access
  "login.desc":
    "Saisissez le mot de passe d'accès pour vous connecter à ce terminal.", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "Mot de passe d'accès", // Access password
  "login.connect": "Se connecter", // Connect
  "login.wrongPassword": "Mot de passe incorrect", // Wrong password
  "login.rateLimited":
    "Trop de tentatives. Veuillez patienter une minute avant de réessayer.", // Too many attempts. Please wait a minute and try again.
  "login.failed": "Échec de connexion, veuillez réessayer", // Login failed, please try again
  "login.pairingRequired":
    "Ce serveur nécessite un lien d'association. Ouvrez le lien généré dans le panneau Accès distant de l'application de bureau.", // This server requires a pairing link
  "login.authFailed":
    "Échec de l'authentification. Vérifiez le mot de passe d'accès, ou ouvrez un nouveau lien d'association s'il a été régénéré.", // Authentication failed, check password or use a new pairing link
  "dir.title": "Choisir le répertoire du projet", // Choose Project Directory
  "dir.up": "Dossier parent", // Up one level
  "dir.newFolder": "Nouveau dossier", // New Folder
  "dir.newFolderPlaceholder": "Nom du dossier", // Folder name
  "dir.empty": "(dossier vide)", // (empty folder)
  "dir.noMatch": "Aucun élément correspondant", // No matching items
  "dir.showHidden": "Afficher les éléments masqués", // Show hidden items
  "dir.importing": "Import…", // Importing…
  "dir.choose": "Choisir", // Choose
  "dir.back": "Précédent", // Back
  "dir.forward": "Suivant", // Forward
  "dir.editPath": "Saisir un chemin", // Type a Path
  "dir.pathLabel": "Chemin du dossier", // Folder path
  "dir.filter": "Filtrer", // Filter
  "dir.places": "Raccourcis", // Places
  "dir.sectionLocations": "Emplacements", // Locations
  "dir.sectionDrives": "Ce PC", // This PC
  "dir.sectionProjects": "Projets", // Projects
  "dir.sectionRecent": "Récents", // Recent
  "dir.placeHome": "Dossier personnel", // Home
  "dir.placeComputer": "Ordinateur", // Computer
  "dir.placeFileSystem": "Système de fichiers", // File System
  "dir.cantOpen": "Impossible d’ouvrir ce dossier.", // This folder cannot be opened.
  "dir.backTo": (path: string) => `Revenir à ${path}`, // Back to ${path}
  "dir.goHome": "Aller au dossier personnel", // Go to Home
  "dir.folder": "Dossier", // Folder
  "location.label": "Emplacement", // Location
  "location.browse": "Parcourir…", // Browse…
  "location.pickerTitle": "Choisir un emplacement", // Choose Location
  "location.ready": "Un nouveau dossier sera créé ici.", // A new folder will be created here.
  "location.checking": "Vérification…", // Checking…
  "location.missing": (path: string) => `${path} n’existe pas ou ne peut pas être ouvert.`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "Saisissez un chemin complet.", // Enter a full path.
  "location.exists": "Un fichier ou un dossier portant ce nom existe déjà.", // A file or folder with this name already exists.
  "dir.go": "Ouvrir", // Go
  "dir.pathPending": "Appuyez sur Entrée ou cliquez sur Ouvrir pour accéder à ce chemin.", // Press Enter or Go to open this path.
  "dir.selectedFolder": "Dossier sélectionné", // Selected folder
  "dir.openFolder": "Ouvrir le dossier", // Open Folder
  "location.local": "Local", // Local
  "location.server": "Serveur", // Server
  "location.host": "Hôte inconnu", // Unknown host
  "location.unknownOs": "Système inconnu", // Unknown system
  "location.hostUnavailable": "Les informations sur l’hôte ne sont pas disponibles.", // Host information is unavailable.
  "location.invalidName": "Ce nom ne peut pas être utilisé.", // This name cannot be used.
  "location.validationFailed": "Impossible de vérifier cet emplacement.", // This location could not be checked.
  "location.enterTarget": "Saisissez un emplacement et un nom.", // Enter a location and a name.
  "location.createTo": "Créer dans", // Create at
  "clone.destination": "Cloner dans", // Clone to
  "clone.ready": "Prêt pour le clonage", // Ready to clone
  "clone.defaultBranch": "Branche par défaut", // Default branch
  "createProject.createdRetry": "Le dossier a été créé, mais le projet n’a pas pu être importé.", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "Réessayer l’importation", // Retry Import
  "doc.saveTo": "Enregistrer dans", // Save to
  "doc.saveAsReopen": "Rouvrez Enregistrer sous depuis le document pour l’enregistrer.", // Open Save As again from the document to save it.
  "clone.cancelClone": "Annuler le clonage", // Cancel Clone
  "conn.reconnecting": "Connexion perdue, reconnexion…", // Connection lost, reconnecting…
  "conn.reconnectNow": "Reconnecter maintenant", // Reconnect now
  "conn.retrying": "Reconnexion…", // Reconnecting…
  "conn.sshReconnecting": "Liaison SSH perdue, reconstruction du tunnel…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown":
    "Liaison SSH interrompue — appuyez sur « Reconnecter maintenant » pour réessayer", // SSH link is down — press Reconnect now to try again
  "reqerr.title": "Échec de la requête", // Request failed
  "reqerr.dismiss": "Fermer", // Dismiss
  // ── Error Log panel ──
  "errlog.title": "Journal des erreurs", // Error Log
  "errlog.empty": "Aucune erreur enregistrée.", // No errors recorded.
  "errlog.copyAll": "Tout copier", // Copy all
  "errlog.clear": "Effacer", // Clear
  "errlog.close": "Fermer", // Close

  // ── Mobile ──
  "agentPicker.title": "Nouvelle session d’agent",
  "agentPicker.search": "Rechercher des agents et des préréglages",
  "agentPicker.sibling": "Même niveau",
  "agentPicker.child": "Session enfant",
  "agentPicker.targetSibling": (session: string, location: string) => `Créer au même niveau que « ${session} » dans ${location}.`,
  "agentPicker.targetChild": (session: string, location: string) => `Créer sous « ${session} » dans ${location}.`,
  "agentPicker.targetProject": (project: string) => `Créer dans ${project}.`,
  "agentPicker.noProject": "Sélectionnez ou ouvrez un projet pour créer une session d’agent.",
  "agentPicker.selectProject": "Sélectionner un projet",
  "agentPicker.recent": "Dernier choix",
  "agentPicker.noResults": (query: string) => `Aucun agent ni préréglage ne correspond à « ${query} ».`,
  "agentPicker.loadFailed": "Impossible de charger les agents et les préréglages. Réessayez.",
  "agentPicker.placementHint": "Dans la recherche : Tab change le niveau ; ↑/↓ sélectionne ; Enter crée. Esc ferme.",
  "agentPicker.invalidTarget": "Le groupe ou la session parente sélectionnés ne sont plus disponibles. Sélectionnez à nouveau un projet.",
  "agentPicker.creating": "Création en cours…",
  "mobile.backConnections": "Retour aux connexions",
  "mobile.loadSlow": "Le chargement prend plus de temps que prévu. Vous pouvez réessayer ou revenir à vos connexions.",
  "mobile.connectionUnavailable": "Connexion indisponible",
  "mobile.pushTitle": "Notifications de tâches",
  "mobile.pushHint": "Les notifications affichent le nom de la session et un court aperçu de la réponse, y compris en arrière-plan ou lorsque l’écran est verrouillé. Ce texte est transmis à velaterm.com et au service de notifications push. Les mots de passe de connexion et les clés privées SSH ne sont pas envoyés.",
  "mobile.pushEnable": "Activer les notifications",
  "mobile.pushDisable": "Désactiver les notifications",
  "mobile.pushTest": "Envoyer une notification de test",
  "mobile.pushTestSent": "La notification de test est en attente d’envoi. Consultez le centre de notifications du système.",
  "mobile.pushDisabled": "Les notifications en arrière-plan sont désactivées.",
  "mobile.pushEnabled": "Les notifications en arrière-plan sont activées.",
  "mobile.pushNotConfigured": "Aucun service de notifications push n’est configuré dans cette version.",
  "mobile.pushDenied": "Autorisez les notifications dans les paramètres du système.",
  "mobile.pushRegistrationFailed": "L’enregistrement de l’appareil a échoué. Veuillez réessayer.",
  "mobile.pushRelayUnavailable": "Le relais de notifications est indisponible. Veuillez réessayer.",
  "mobile.pushHostUnavailable": "Les notifications en arrière-plan ne sont pas activées sur l’hôte distant. Mettez-le à jour, puis reconnectez-vous.",
  "mobile.pushDisclosure": "Les notifications en arrière-plan utilisent Getui et le service push du fabricant de votre appareil. Pour les acheminer, ces services traitent les identifiants de l’appareil, les informations réseau, les noms des sessions et de courts aperçus des réponses. Les mots de passe de connexion et les clés privées SSH ne sont pas envoyés.",
  "mobile.pushConnectHint": "Après l’activation, ouvrez une fois chaque connexion pour vous abonner aux notifications.",
  "mobile.pushTarget": "Connexion à tester",
  "mobile.copyConnection": "Copier et modifier",
  "mobile.copyConnectionHint": "Modifiez les paramètres à partir de cette connexion. Les identifiants enregistrés sont repris de manière sécurisée. La connexion d’origine reste inchangée ; si les paramètres sont identiques, la connexion existante est conservée.",
  "mobile.copyConnectionReused": "Ces paramètres sont déjà enregistrés. La connexion existante a été conservée.",
  "mobile.inputOptions": "Options du message",
  "mobile.connections": "Gérer les connexions",
  "mobile.more": "Autres actions",
  "mobile.empty1": "Aucune session.", // No sessions.
  "mobile.noMatch": "Aucune session correspondante", // No matching sessions
  "mobile.empty2":
    "Créez une session dans l’application de bureau ou dans le navigateur d’un ordinateur. Elle apparaîtra ici automatiquement.", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ Retour", // ‹ Back
  "mobile.selCopy": "Copier", // Copy
  "mobile.selCancel": "Annuler", // Cancel
  "mobile.compose": "Rédiger un message",
  "mobile.composePlaceholder": "Rédigez un message à envoyer au terminal",
  "mobile.showTranscript": "Transcription",
  "mobile.showTerminal": "Terminal",
  "mobile.newSession": "Nouvelle session",
  "mobile.newTerminal": "Nouveau terminal",
  "mobile.directInput": "Saisie directe au clavier",
  "mobile.workspaceTools": "Espace de travail",
  "mobile.filesTab": "Fichiers",
  "mobile.gitTab": "Git",
  "mobile.infoTab": "Détails",
  "mobile.switchServer": "Connexions",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "Connexion SSH en cours…",
  "mobile.phaseConfirming": "Confirmez l’empreinte de l’hôte",
  "mobile.phasePreparing": "Vérification ou préparation du service distant…",
  "mobile.phaseForwarding": "Ouverture du tunnel SSH…",
  "mobile.phaseReady": "Connecté",
  "mobile.phaseDisconnected": "Déconnecté",
  "mobile.phaseError": "Échec de la connexion",
  "mobile.accountAndLogin": "Compte et connexion",
  "mobile.connectionService": "Service de connexion indisponible",
  "mobile.nativeOnly": "Les connexions sont disponibles uniquement dans l’application iOS ou Android. Le navigateur permet seulement de prévisualiser l’interface.",
  "mobile.managedRemotely": "Les projets et les sessions sont gérés par le service distant.",
  "mobile.buildInfo": (version: string, time: string) => `Application v${version} · Compilée le ${time}`,
  "mobile.myDevices": "Mes appareils",
  "mobile.account": "Compte",
  "mobile.signedInHint": "Vous êtes connecté. Vous pouvez consulter les espaces de travail, projets et sessions partagés par les appareils de ce compte.",
  "mobile.manageAccount": "Gérer le compte",
  "mobile.signOut": "Se déconnecter",
  "mobile.viewMyDevices": "Voir mes appareils",
  "mobile.noDevices": "Aucun appareil n’est encore connecté à ce compte.",
  "mobile.online": "En ligne",
  "mobile.offline": "Hors ligne",
  "mobile.deviceNotSharing": "Cet appareil ne partage encore aucun contenu.",
  "mobile.scopeMachine": "Tout l’espace de travail",
  "mobile.scopeProject": "Projet",
  "mobile.scopeSession": "Session",
  "mobile.sharingNotReady": "Le contenu partagé n’est pas encore disponible. Vérifiez les paramètres de partage sur l’appareil concerné.",
  "mobile.deviceOffline": "L’appareil est hors ligne. Ouvrez VelaTerm sur cet appareil et maintenez sa connexion au réseau.",
  "mobile.viewShared": "Voir le contenu partagé →",
  "mobile.devicesUnavailable": "Impossible de charger la liste des appareils. Réessayez.",
  "mobile.accountUnavailable": "Impossible de charger l’état du compte. Vérifiez votre connexion réseau et réessayez.",
  "mobile.signInTitle": "Se connecter à VelaTerm",
  "mobile.signInHint": "Connectez-vous avec votre adresse e-mail et votre mot de passe ou avec un compte tiers pour voir vos appareils et le contenu partagé.",
  "mobile.signIn": "Se connecter",
  "mobile.checkSignIn": "Vérifier la connexion au compte",
  "mobile.waitingSignIn": "En attente de confirmation de connexion…",
  "mobile.workspaceTitle": "Votre espace de travail",
  "mobile.workspaceHint": "Connectez-vous à un hôte distant pour poursuivre votre travail.",
  "mobile.newSsh": "+ Connexion SSH",
  "mobile.newUrl": "+ Connexion par URL",
  "mobile.scanToConnect": "Scanner un code QR pour se connecter",
  "mobile.noConnections": "Aucune connexion enregistrée pour le moment. Ajoutez une connexion SSH ou par URL, ou ouvrez Mes appareils pour voir le contenu partagé par les appareils de votre compte.",
  "mobile.tapToConnect": "Toucher pour se connecter →",
  "mobile.webPasswordSaved": "Mot de passe d’accès enregistré",
  "mobile.deleteConnectionTitle": "Supprimer la connexion",
  "mobile.deleteConnectionConfirm": (name: string) => `Supprimer « ${name} » et ses identifiants enregistrés ? Les projets distants ne seront pas supprimés.`,
  "mobile.connectionMissing": "Connexion introuvable",
  "mobile.editConnection": "Modifier la connexion",
  "mobile.addSshHost": "Ajouter une connexion SSH",
  "mobile.addUrlConnection": "Ajouter une connexion par URL",
  "mobile.connectionName": "Nom de la connexion",
  "mobile.serviceUrl": "Adresse du service",
  "mobile.scanToFill": "Remplir à partir d’un code QR",
  "mobile.openingCamera": "Ouverture de l’appareil photo…",
  "mobile.scanCancelled": "Scan annulé",
  "mobile.scanDone": "Adresse du service détectée. Vérifiez-la, puis enregistrez la connexion et connectez-vous.",
  "mobile.scanNativeOnly": "Le scan de codes QR est disponible uniquement dans l’application iOS ou Android.",
  "mobile.webPasswordOptional": "Mot de passe d’accès (facultatif)",
  "mobile.keepPassword": "Laisser vide pour conserver le mot de passe actuel",
  "mobile.webPasswordLater": "Vous pouvez aussi le saisir après la connexion",
  "mobile.webPasswordSavedHint": "Le mot de passe d’accès est enregistré et sera utilisé automatiquement lors de la reconnexion. Laissez le champ vide pour conserver le mot de passe enregistré.",
  "mobile.webPasswordStorageHint": "Le mot de passe est conservé dans le stockage sécurisé du téléphone. Vous pouvez aussi choisir de le mémoriser lorsque vous le saisissez après la connexion.",
  "mobile.sshHost": "Hôte SSH",
  "mobile.sshHostPlaceholder": "Nom d’hôte ou adresse IP",
  "mobile.sshPort": "Port SSH",
  "mobile.username": "Nom d’utilisateur",
  "mobile.authMethod": "Authentification",
  "mobile.authPassword": "Mot de passe",
  "mobile.authKeyAndroid": "Clé privée (OpenSSH Ed25519 / RSA)",
  "mobile.authKey": "Clé privée (OpenSSH Ed25519)",
  "mobile.sshPassword": "Mot de passe SSH",
  "mobile.privateKey": "Clé privée",
  "mobile.keepPrivateKey": "Laisser vide pour conserver la clé privée enregistrée",
  "mobile.pastePrivateKey": "Coller une clé privée OpenSSH",
  "mobile.passphraseOptional": "Phrase secrète de la clé (facultatif)",
  "mobile.keepPassphrase": "Laisser vide pour conserver la phrase secrète actuelle",
  "mobile.sshSecretSavedHint": "Les identifiants SSH sont conservés dans le stockage sécurisé du téléphone. Laissez les champs vides lors de la modification pour les conserver.",
  "mobile.remoteService": "Service distant",
  "mobile.serviceAuto": "Rechercher automatiquement le service VelaTerm",
  "mobile.serviceManual": "Utiliser le port d’un service existant",
  "mobile.remotePort": "Port HTTP de boucle locale de l’hôte distant",
  "mobile.webPasswordAutoHint": "Le mot de passe d’accès est enregistré et sera utilisé automatiquement lors de la reconnexion.",
  "mobile.prepareService": "Télécharger et démarrer le service VelaTerm si aucun n’est disponible",
  "mobile.prepareServiceHint": "La préparation automatique écrit un exécutable dont la signature a été vérifiée, la configuration et les journaux dans ~/.velaterm/ sur l’hôte distant, puis maintient le service en cours d’exécution. Elle nécessite Python 3 et OpenSSL avec prise en charge d’Ed25519 ; la réutilisation d’un service existant ou la spécification de son port ne nécessite pas ces outils.",
  "mobile.saveConnection": "Enregistrer la connexion",
  "mobile.saveAndConnect": "Enregistrer et se connecter",
  "mobile.loginOpening": "Ouverture de la page de connexion dans le navigateur…",
  "mobile.loginFinishInBrowser": "Terminez la connexion au compte dans la fenêtre du navigateur, puis revenez à l’application.",
  "mobile.loginChecking": "Vérification de la connexion au compte…",
  "mobile.loginSuccess": "Connexion au compte réussie.",
  "mobile.loginWaiting": "En attente de confirmation de connexion. Votre compte et la liste des appareils seront mis à jour automatiquement une fois la connexion au compte terminée.",
  "mobile.loginExpired": "La demande de connexion a expiré. Veuillez vous reconnecter.",
  "mobile.loginRetrying": "Le service de comptes est temporairement inaccessible. Nouvelle tentative en cours. Vous n’avez pas besoin de vous reconnecter.",

  // ── Other shared components ──
  "splitter.dragToResize": "Glisser pour redimensionner", // Drag to resize
  "transport.wsDisconnected": "WebSocket déconnecté", // WebSocket disconnected
  "transport.wsConnectFailed": "Échec de connexion WebSocket", // WebSocket connection failed
  "transport.cmdFailed": "Échec de la commande", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `Commande non disponible pour les clients distants : ${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `Clé de paramètre non modifiable par les clients distants : ${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `Les clients distants ne peuvent pas accéder aux fichiers du répertoire de données de l'application : ${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe（éditeur WYSIWYG）──
  "crepe.placeholder":
    "Saisissez du texte, ou tapez / pour le menu d'insertion", // Type text, or press / for the insert menu
  "crepe.textGroup": "Texte", // Text
  "crepe.paragraph": "Texte", // Text
  "crepe.h1": "Titre 1", // Heading 1
  "crepe.h2": "Titre 2", // Heading 2
  "crepe.h3": "Titre 3", // Heading 3
  "crepe.h4": "Titre 4", // Heading 4
  "crepe.h5": "Titre 5", // Heading 5
  "crepe.h6": "Titre 6", // Heading 6
  "crepe.quote": "Citation", // Quote
  "crepe.divider": "Séparateur", // Divider
  "crepe.listGroup": "Liste", // List
  "crepe.bulletList": "Liste à puces", // Bullet List
  "crepe.orderedList": "Liste numérotée", // Ordered List
  "crepe.taskList": "Liste de tâches", // Task List
  "crepe.advancedGroup": "Insérer", // Insert
  "crepe.image": "Image", // Image
  "crepe.codeBlock": "Bloc de code", // Code Block
  "crepe.table": "Tableau", // Table
  "crepe.math": "Formule", // Math
  "crepe.linkPlaceholder": "Collez ou saisissez un lien…", // Paste or type a link…
  "crepe.upload": "Téléverser", // Upload
  "crepe.uploadImage": "Téléverser une image", // Upload Image
  "crepe.orPasteImageLink": "ou collez un lien d'image", // or paste an image link
  "crepe.imageCaption": "Légende de l'image", // Image caption
  "crepe.confirm": "Confirmer", // Confirm
  "crepe.searchLanguage": "Rechercher un langage", // Search language
  "crepe.noResult": "Aucun résultat", // No results
  "crepe.edit": "Modifier", // Edit
  "crepe.collapse": "Replier", // Collapse
  // ── Panneau droit / barre inférieure ──
  "info.project": "Projet", // Project
  "info.collection": "Collection", // Collection
  "panel.sessionInfo": "Infos de session", // Session info
  "panel.gitTitle": "État Git", // Git status
  "panel.gitProbing": "Vérification…", // Checking…
  "panel.gitNotRepo": "Pas un dépôt Git", // Not a Git repository
  "panel.gitBranch": "Branche", // Branch
  "panel.gitStaged": "Indexé", // Staged
  "panel.gitUnstaged": "Modifié", // Changed
  "panel.gitUntracked": "Non suivi", // Untracked
  "bottombar.running": "En cours", // Running
  "bottombar.collapseTasks": "Réduire les tâches", // Collapse tasks
  "bottombar.expandTasks": "Développer les tâches", // Expand tasks
  "bottombar.sound": "🔔 Son", // 🔔 Sound
  "bottombar.muted": "🔕 Muet", // 🔕 Muted
  "bottombar.overview": "Aperçu des sessions", // Sessions overview
  "bottombar.noSessions": "Aucune session", // No sessions
  "doc.pdfFilter": "Fichier PDF", // PDF file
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
  "updater.downloadManually": "Télécharger manuellement",
  "updater.downloadManuallyHint": "Ouvre la page de téléchargement dans le navigateur.",
  "updater.windowsNotice":
    "VelaTerm will close while the installer runs, then reopen on its own.", // TODO translate
  "updater.portableNotice":
    "Cette version portable ne se met pas à jour automatiquement. Téléchargez la nouvelle version et remplacez ce dossier par celle-ci ; vos paramètres et vos sessions sont conservés.",
  "updater.installingWindows":
    "Installing… VelaTerm is about to close. The installer will finish the update and reopen it.", // TODO translate
  "statusbar.updateAvailable": (version) => `Update ${version}`, // TODO translate
  "statusbar.updateDownloading": (pct) => `Updating… ${pct}%`, // TODO translate
  "statusbar.updateInstalling": "Installing…", // TODO translate
  "statusbar.updateReady": "Restart to update", // TODO translate
  "statusbar.updateFailed": "Update failed", // TODO translate
  "statusbar.updateTooltip": "Click for details", // TODO translate
  "statusbar.skillsAvailable": "Installer les Vela Skills",
  "skills.title": "Installer les Vela Skills",
  "skills.subtitle": "Une fois installées, Claude Code et Codex peuvent utiliser les fonctionnalités VelaTerm suivantes dans une conversation, par exemple /vspawn dans Claude Code ou $vspawn dans Codex.",
  "skills.vspawn": "Crée une session enfant chargée d’une tâche.",
  "skills.vspawnTree": "Crée une session enfant avec son propre worktree.",
  "skills.vopen": "Ouvre un fichier ou une page web dans VelaTerm.",
  "skills.vartifact": "Affiche un rendu visuel sous forme de page HTML en direct, à côté de la session.", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "Lit la conversation d’une autre session.",
  "skills.vask": "Pose une question sur une autre session et obtient une réponse concise.",
  "skills.vsearch": "Recherche dans les conversations de toutes les sessions.",
  "skills.vstat": "Indique quelles sessions travaillent ou attendent une saisie.",
  "skills.vtell": "Envoie un message à une autre session.",
  "skills.vkb": "Interroge CodeGraph et la base de connaissances du projet.",
  "skills.vapp": "Permet à l’agent d’utiliser VelaTerm, chaque action étant soumise à votre confirmation.",
  "skills.settingsHint": "Vous pourrez aussi les installer plus tard dans Paramètres > Avancé.",
  "skills.installFailed": (err) => `Échec de l’installation : ${err}`,
  "skills.dontRemind": "Ne plus me le rappeler",
  "skills.later": "Plus tard",
  "skills.install": "Installer",
  "skills.installing": "Installation…",

  // ── Vue conversation (la session de l'agent lue comme un échange) ──
  "session.showConversation": "Vue conversation",
  "session.showTerminal": "Vue terminal",
  "session.switchTitle": "Changer de vue redémarre l'agent",
  "session.switchBody": "Le tour en cours sera interrompu. La conversation est conservée.",
  "session.switchBodyBackground": "Les tâches en arrière-plan lancées par l'agent peuvent s'arrêter, et l'agent ne sera pas averti de leur fin. La conversation est conservée.",
  "session.switchConfirm": "Basculer",
  "session.terminalViewHint": "Cliquez ici pour revenir à la vue terminal.",
  "session.loading": "Lecture de la conversation…",
  "session.unavailable": "Cette conversation n'est pas encore lisible",
  "session.working": "En cours…",
  "session.thinking": "Raisonnement",
  "session.toolRunning": "en cours",
  "session.toolUnknown": "Outil",
  "session.toolFailed": "Échec",
  "session.toolNoDetail": "Rien d'autre n'a été enregistré",
  "session.showMore": (n: number) => `Afficher ${n} caractères de plus`,
  "session.showLess": "Réduire",
  "session.composerHint": "Écrire à l'agent · Entrée pour envoyer, Maj+Entrée pour aller à la ligne",
  "session.send": "Envoyer",

  // ── Moteur conversationnel (une session pilotée par protocole) ──
  "chat.empty": "Saisissez un message ci-dessous pour commencer la conversation.",
  "chat.interrupt": "Arrêter",
  "chat.interruptTooltip": "Arrêter · Esc",
  "chat.allow": "Autoriser",
  "chat.deny": "Refuser",
  "chat.permissionAsk": (tool: string) => `${tool} demande à s'exécuter`,
  "chat.exited": (code: number) => `L'agent s'est arrêté (code ${code})`,
  "chat.modeNextTurn": "Au prochain tour",
  "chat.modePendingHint": (current: string, next: string) =>
    `Autorisations actuelles : ${current}. ${next} s’appliquera au prochain tour ; le tour en cours se poursuivra sans changement.`,
  "chat.modeTooltip": "Mode d'autorisation",
  "chat.collaborationModeTooltip": "Mode de collaboration",
  "chat.collaborationMode.default": "Par défaut",
  "chat.collaborationMode.defaultHint":
    "Avance directement et ne pose une question que lorsqu’une décision est requise",
  "chat.collaborationMode.plan": "Planification",
  "chat.collaborationMode.planHint":
    "Analyse la demande et prépare un plan ; les questions peuvent utiliser des cartes interactives",
  "chat.moreOptions": "Plus",
  "chat.modelTooltip": "Modèle",
  "chat.keepChoice": "Par défaut",
  "chat.keepChoiceFor": (model) => `Par défaut pour ${model}`,
  "chat.followModelDefault": (agent: string) => `Utiliser le modèle par défaut de ${agent}`,
  "chat.followModelDefaultHint": "Utilise le modèle défini dans la configuration de l’agent.",
  "chat.savedModelDefault": "Par défaut dans l’application",
  "chat.catalogWebsite": "Catalogue de modèles du site",
  "chat.catalogCache": "Catalogue de modèles en cache",
  "chat.catalogBundled": "Catalogue de modèles intégré",
  "chat.catalogChecked": (time: string) => `Dernière vérification : ${time}`,
  "chat.catalogFailed": "Échec de la mise à jour. Le catalogue précédent reste disponible.",
  "chat.catalogRefresh": "Actualiser",
  "chat.modelsCliOutdated": "Cette version de Claude Code ne peut pas fournir la liste de ses modèles. Mettez à jour Claude Code pour afficher tous les modèles disponibles.",
  "chat.modelsLoadFailed": "Impossible de charger la liste des modèles.",
  "chat.modelsEmpty": "Aucun modèle disponible.",
  "chat.modelDefault": "Modèle par défaut",
  "chat.mode.default": "Toujours demander",
  "chat.mode.agentDefault": "Par défaut de l'agent",
  "chat.mode.acceptEdits": "Accepter les modifications",
  "chat.mode.plan": "Mode plan",
  "chat.permissionRestart.unconfirmed": "La connexion a été interrompue. Le changement d’autorisation n’a pas pu être confirmé. Reconnectez-vous pour vérifier les autorisations actuelles de la session.",
  "permission.stateUnavailable": "État des autorisations indisponible",
  "permission.currentUnknown": "Autorisations actuelles non confirmées",
  "permission.notRunning": "À l’arrêt",
  "permission.applied": "Appliqué",
  "permission.nextTurn": "S’applique au prochain message",
  "permission.restart": "S’applique après le redémarrage de cette session",
  "permission.nextStart": "Au prochain lancement",
  "permission.defaultHint": "Autorisation par défaut pour les nouvelles sessions. Les sessions existantes conservent leurs propres autorisations.",
  "chat.permissionRestart.title": "Redémarrer pour désactiver les confirmations ?",
  "chat.permissionRestart.body": "Claude doit redémarrer pour désactiver les confirmations. La réponse en cours sera interrompue, mais l’historique de la conversation sera conservé. Une fois le changement effectué, les confirmations d’autorisation seront ignorées.",
  "chat.permissionRestart.confirm": "Redémarrer et appliquer",
  "chat.permissionRestart.busy": "Redémarrage…",
  "chat.permissionRestart.failed": (detail: string) => "Le changement d’autorisation a échoué. Le mode précédent est conservé. " + detail,
  "chat.permissionRestart.tasks": "Traitez ou retirez les messages en attente et arrêtez les tâches en arrière-plan avant de redémarrer.",
  "chat.permissionRestart.stale": "Le processus de la session a changé. Sélectionnez à nouveau « Sans confirmation ».",
  "chat.permissionRestart.noHistory": "Cette conversation ne peut pas encore reprendre. Attendez la fin de l’initialisation, puis réessayez.",
  "chat.mode.bypassPermissions": "Sans confirmation",
  "chat.mode.readOnly": "Lecture seule",
  "chat.mode.fullAccess": "Accès complet",
  "chat.placeholder": "Écrire à l'agent, ou utiliser /commandes, /compétences et @fichiers",
  "chat.command.clearDescription": "Archiver cette session et démarrer une nouvelle conversation",
  "chat.command.resumeDescription": "Reprendre une conversation Claude précédente dans ce répertoire",
  "chat.resume.title": "Reprendre une conversation Claude",
  "chat.resume.searchPlaceholder": "Filtrer par titre ou ID de conversation…",
  "chat.resume.empty": "Aucune conversation Claude précédente trouvée pour ce répertoire.",
  "chat.resume.current": "Actuelle",
  "chat.resume.resuming": "Reprise…",
  "chat.command.renameDescription": "Renommer cet onglet de session",
  "chat.command.renameHint": "<nouveau nom>",
  "chat.command.renameEmpty": "Indiquez un nouveau nom après /rename.",
  "chat.command.colorDescription": "Colorer cet onglet de session (default pour réinitialiser)",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "Choisissez parmi : red, blue, green, yellow, purple, orange, pink, cyan ou default.",
  "chat.command.rewindDescription": "Choisir quoi rétablir depuis le dernier message utilisateur",
  "chat.command.rewindUnavailable":
    "Le rétablissement nécessite un message utilisateur terminé, sans tour actif, message en attente ni demande d’autorisation.",
  "chat.effortTooltip": "Effort de réflexion",
  "chat.effortDefault": "Réflexion",
  "chat.effort.auto": "Automatique",
  "chat.effort.low": "Faible",
  "chat.effort.medium": "Moyen",
  "chat.effort.high": "Élevé",
  "chat.effort.xhigh": "Très élevé",
  "chat.effort.max": "Maximum",
  "chat.effort.ultra": "Extrême",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "Agent",
  "chat.effort.minimal": "Minimal",
  "chat.filterPlaceholder": "Filtrer",
  "chat.placeholderOpencode": "Écrivez à l'agent ; /commandes et @fichiers sont disponibles, et un message commençant par ! exécute une commande shell",
  "chat.command.compactDescription": "Résumer la conversation pour libérer du contexte",
  "chat.command.undoDescription": "Annuler le dernier message et les modifications de fichiers qu'il a entraînées",
  "chat.command.redoDescription": "Rétablir ce que la dernière annulation a retiré",
  "chat.command.shareDescription": "Créer un lien de partage pour cette conversation",
  "chat.command.unshareDescription": "Ne plus partager cette conversation",
  "chat.mode.auto": "Mode auto",

  // ── Une question de l'agent, posée sous forme de formulaire ──
  "chat.question.heading": "L'agent a une question",
  "chat.question.submit": "Envoyer",
  "chat.question.next": "Suivant",
  "chat.question.dismiss": "Ignorer",
  "chat.question.skip": "Passer",
  "chat.question.answerPlaceholder": "Tapez votre réponse",
  "chat.question.otherPlaceholder": "Autre réponse",
  "chat.question.answeredHeading": (n: number) =>
    n === 1 ? "1 question répondue" : `${n} questions répondues`,
  "chat.question.blankAnswer": "Laissé vide",

  // ── Un plan en attente d'approbation ──
  "chat.plan.heading": "Plan en attente d'approbation",
  "chat.plan.tab": "Plan",
  "chat.plan.openTab": "Ouvrir dans un onglet",
  "chat.plan.implement": "Approuver et exécuter",
  "chat.plan.reject": "Rejeter",

  "chat.delegatedPermission.fromExecutor": (name: string) =>
    `La session d’exécution « ${name} » demande une autorisation d’exécution`,
  "chat.delegatedPermission.fromReviewer": (name: string) =>
    `La session de révision « ${name} » demande une autorisation d’exécution`,
  "chat.delegatedPermission.openExecutor": "Ouvrir la session d’exécution",
  "chat.delegatedPermission.openReviewer": "Ouvrir la session de révision",
  "chat.delegatedPermission.ruleScope": (name: string) =>
    `Les règles d’autorisation permanentes s’appliquent uniquement à la session « ${name} ».`,
  "chat.orchestratedExecutorNotice":
    "Cette session d’exécution est coordonnée par la session de pilotage. Envoyez vos instructions ou confirmations dans la session de pilotage.",
  "chat.goToPlanningSession": "Aller à la session de pilotage",
  "chat.unlockExecutorInput": "Déverrouiller temporairement la saisie",
  "chat.orchestratedExecutorUnlockedHint":
    "La saisie est déverrouillée temporairement pour le dépannage. Envoyez les instructions d’orchestration dans la session de pilotage.",
  "chat.backToPlanningSession": "Retour à la session de pilotage",
  "chat.lockExecutorInput": "Verrouiller la saisie",

  // ── Messages écrits pendant que l'agent travaille ──
  "chat.placeholderBusy": "Saisissez un message ; il sera envoyé à la fin de ce tour",
  "chat.queueTooltip": (combo: string) => `Sera envoyé à la fin de ce tour · ${combo} l'envoie immédiatement`,
  "chat.queue.pending": "Messages en attente",
  "chat.queue.view": "Afficher le message complet",
  "chat.queue.edit": "Modifier",
  "chat.queue.remove": "Supprimer",

  // ── Images collées ou déposées dans la zone de saisie ──
  "chat.attach.remove": "Retirer cette image",
  "chat.attach.tooMany": (max: number) => `Un message peut contenir jusqu’à ${max} images`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name} dépasse ${mb} Mo et n’a pas été joint`,
  "chat.attach.unreadable": (name: string) => `Impossible de lire ${name}`,
  // ── Shell mode: `!` runs a command in the session's shell ──
  "chat.findings.count": (n: number) => (n === 1 ? "1 problème détecté" : `${n} problèmes détectés`),
  "chat.findings.none": "Aucun problème détecté",
  "chat.shell.title": "Commande shell",
  "chat.shell.running": "En cours…",
  "chat.shell.cancel": "Annuler",
  "chat.shell.cancelled": "Annulée",
  "chat.shell.exitCode": (code: number) => `Code de sortie ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "Le début de la sortie a été tronqué. Seule la sortie la plus récente est conservée.",
  "chat.shell.outputIncomplete": "La collecte s’est arrêtée avant la fermeture de tous les flux de sortie. La sortie peut être incomplète.",
  "chat.shell.emptyCommand": "Saisissez une commande après ! pour l’exécuter dans le shell.",
  "chat.shell.noImages": "Les commandes shell ne peuvent pas contenir d’images. Retirez la pièce jointe ou envoyez-la dans un message.",
  "chat.shell.alreadyRunning": "Une commande shell est encore en cours dans cette conversation. Annulez-la ou attendez qu’elle se termine.",
  "chat.shell.unsupported": "L’exécution de commandes shell avec ! n’est pas disponible sous Windows.",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "Compactage de la conversation…",
  "chat.compaction.manual": "Contexte compacté",
  "chat.compaction.auto": "Contexte compacté automatiquement",
  "chat.compaction.from": (tokens: string) => `depuis ${tokens} tokens`,
  "chat.wake.label": "Tâche en arrière-plan terminée",
  // N steps
  "chat.subagent.steps": (n: number) => (n === 1 ? "1 étape" : `${n} étapes`),
  "chat.subagent.tokens": (tokens: string) => `${tokens} jetons`,
  "chat.rewind.edit": "Modifier",
  "chat.rewind.editSend": "Vérifier et renvoyer",
  "chat.rewind.editConfirm": "Supprimer et renvoyer",
  "chat.rewind.editWarning": "Le message original et tous les messages suivants seront définitivement supprimés. Le message modifié sera envoyé à partir de cet endroit. Les modifications des fichiers ne seront pas annulées.",
  "chat.rewind.inactive": "Le processus de conversation n’est pas démarré. Ces actions seront disponibles après son démarrage.",
  "chat.rewind.unsupported": "L’agent connecté ne propose pas cette action pour le moment.",
  "chat.rewind.latestOnly": "L’agent connecté ne peut revenir en arrière qu’à partir du dernier message.",
  "chat.rewind.appliesOnSend": "L’agent n’applique le retour en arrière qu’à l’envoi de votre prochain message. D’ici là, la conversation et les fichiers restent inchangés.",
  "chat.rewind.title": "Revenir à ce point",
  "chat.rewind.warning": "Cette action est irréversible.",
  "chat.rewind.conversation": "Revenir sur la conversation",
  "chat.rewind.files": "Restaurer les fichiers",
  "chat.rewind.both": "Revenir sur la conversation et restaurer les fichiers",
  "chat.rewind.confirm.conversation": "Supprimer ce message et tout ce qui suit ?",
  "chat.rewind.confirm.files": "Restaurer les fichiers à leur état antérieur à ce message ?",
  "chat.rewind.confirm.both": "Supprimer ce tour et restaurer les fichiers qu’il a modifiés ?",
  "chat.rewind.unavailable": "Aucun point de restauration de fichiers n’existe pour ce message.",
  "chat.rewind.previewing": "Vérification du point de restauration…",
  "chat.rewind.cancel": "Ne rien changer",
  "chat.rewind.apply": "Revenir",
  "chat.rewind.applying": "Retour en cours…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `${files} ${files === 1 ? "fichier sera modifié" : "fichiers seront modifiés"} : +${insertions} −${deletions}. Cette action est irréversible.`,
  // ── Règles permanentes proposées par une demande d'autorisation, adoptées d'un clic ──
  "chat.suggest.modeSession": (mode: string) => `${mode} pour cette session`,
  "chat.suggest.mode": (mode: string) => `Passer en ${mode}`,
  "chat.suggest.allowSession": (rule: string) => `Autoriser ${rule} pour cette session`,
  "chat.suggest.allowAlways": (rule: string) => `Toujours autoriser ${rule}`,
  "chat.suggest.dirSession": (dirs: string) => `Autoriser l'accès à ${dirs} pour cette session`,
  "chat.suggest.dirAlways": (dirs: string) => `Toujours autoriser l'accès à ${dirs}`,
  // ── Codex : règles réseau permanentes, intervention, commandes propres et puces de vitesse et de ton ──
  "chat.suggest.networkAlways": (host: string) => `Toujours autoriser l'accès réseau à ${host}`,
  "chat.steer": "Ajouter une consigne",
  "chat.stopping": "Arrêt du tour en cours…",
  "chat.stopped": "Tour en cours arrêté",
  "chat.steerAccepted": "Consigne envoyée",
  "chat.steerTooltip": (combo: string) => `${combo} l'ajoute au tour en cours`,
  "chat.command.reviewDescription": "Relire le code et signaler ce qui demande attention",
  "chat.command.reviewHint": "[branch <nom> | commit <sha> | consignes]",
  "chat.command.startTimeout": "L'agent n'a pas ouvert sa session à temps",
  "chat.serviceTierTooltip": "Vitesse",
  "chat.serviceTier.default": "Vitesse standard",
  "chat.personalityTooltip": "Ton",
  "chat.personality.default": "Ton par défaut",
  "chat.personality.none": "Neutre",
  "chat.personality.friendly": "Cordial",
  "chat.personality.pragmatic": "Pragmatique",
  // ── Conversation longue : les séries d'appels d'outils tiennent sur une ligne, avec un retour à la fin ──
  "chat.toolRun.count": (n: number) => `${n} appels d'outils`,
  "chat.toolRun.tooltip": "Afficher chaque appel",
  "chat.backToEnd": "Revenir au message le plus récent",
  "chat.turnFold.hide": "Masquer les étapes",
  "chat.turnFold.show": (n: number) => (n === 1 ? "Afficher 1 étape" : `Afficher ${n} étapes`),
  "chat.turnFold.hideAll": "Masquer toutes les étapes",
  "chat.turnFold.showAll": "Afficher toutes les étapes",
  "chat.elicitation.heading": (server: string) => `${server} demande des informations`,
  "chat.elicitation.cancel": "Annuler",
  "chat.elicitation.decline": "Refuser",
  "chat.elicitation.submit": "Envoyer",
  "chat.elicitation.done": "Terminé",
  "chat.elicitation.choose": "Choisir…",
  "chat.effort.off": "Désactivée",
  "chat.effort.offHint": "Sans réflexion approfondie",
  "chat.fastMode.label": "Rapide",
  "chat.fastMode.on": "Le mode rapide est activé",
  "chat.fastMode.off": "Le mode rapide est désactivé",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "Activé",
  "chat.chrome.off": "Désactivé",
  "chat.chrome.tooltipOn": "Claude in Chrome est activé",
  "chat.chrome.tooltipOff": "Claude in Chrome est désactivé",
  "chat.auth.login": "Se connecter",
  "chat.auth.logout": "Se déconnecter",
  "chat.auth.confirmLogout": "Confirmer la déconnexion",
  "chat.auth.logoutConfirm": (provider: string) => `Se déconnecter de ${provider} sur cet hôte ? Les identifiants partagés seront supprimés, ce qui affectera les autres sessions qui les utilisent. L’historique des conversations sera conservé.`,
  "chat.auth.signingOut": "Déconnexion en cours…",
  "chat.auth.signedOut": (provider: string) => `Déconnexion de ${provider} effectuée. Connectez-vous pour poursuivre cette conversation.`,
  "chat.auth.logoutFailed": "Impossible de confirmer la déconnexion. Veuillez réessayer.",
  "chat.auth.wait": "Attendez la fin de la tâche en cours avant de changer de compte.",
  "chat.auth.title": (provider: string) => `Compte ${provider}`,
  "chat.auth.start": "Se reconnecter",
  "chat.auth.required": (provider: string) => `Votre connexion à ${provider} n’est plus valide. Reconnectez-vous pour continuer.`,
  "chat.auth.starting": "Préparation de la connexion…",
  "chat.auth.pending": "Ouvrez la page d’autorisation et saisissez ce code. Cette vue sera mise à jour une fois la connexion terminée.",
  "chat.auth.success": "Connexion réussie. Vous pouvez envoyer un message pour poursuivre cette conversation.",
  "chat.auth.failed": "La connexion n’a pas pu aboutir. Réessayez. Vérifiez que l’authentification par code d’appareil est activée dans ChatGPT et que votre version de Codex CLI la prend en charge.",
  "chat.auth.canceled": "Connexion annulée. Vous pouvez réessayer à tout moment.",
  "chat.auth.scope": (provider: string) => `La connexion met à jour le compte ${provider} utilisé sur cet hôte. Les autres sessions partageant ces identifiants utiliseront également ce compte.`,
  "chat.auth.canceling": "Annulation de la connexion…",
  "chat.auth.submitting": "Vérification du code d’autorisation…",
  "chat.auth.claude.pending": "Ouvrez la page d’autorisation, connectez-vous, puis collez le code complet qui s’affiche.",
  "chat.auth.claude.failed": "La connexion n’a pas pu aboutir. Réessayez et vérifiez que votre version de Claude CLI prend en charge l’autorisation du compte.",
  "chat.auth.claude.code": "Code d’autorisation",
  "chat.auth.claude.submit": "Envoyer le code",
  "chat.auth.claude.invalidCode": "Collez le code complet de cette tentative d’autorisation, y compris la partie après #.",
  "chat.auth.claude.externalAuth": "Les clés API et les autres méthodes d’authentification configurées restent inchangées.",
  "chat.auth.antigravity.pending": "Ouvrez la page d’autorisation, connectez-vous avec Google, puis collez le code d’autorisation ou l’URL de redirection affichée.",
  "chat.auth.antigravity.failed": "La connexion n’a pas pu aboutir. Réessayez et vérifiez que votre version d’Antigravity CLI prend en charge l’autorisation du compte.",
  "chat.auth.antigravity.code": "Code d’autorisation ou URL de redirection",
  "chat.auth.antigravity.invalidCode": "Collez le code d’autorisation ou l’URL de redirection de cette tentative de connexion, sans espaces.",
  "chat.auth.open": "Ouvrir la page d’autorisation",
  "chat.auth.zcode.required": "Connectez-vous à ZCode avec votre compte Z.ai ou BigModel pour utiliser cette conversation.",
  "chat.auth.zcode.pending": "Ouvrez la page d’autorisation et accordez l’accès. Cette vue sera mise à jour une fois la connexion terminée.",
  "chat.auth.zcode.failed": "La connexion n’a pas pu aboutir. Veuillez réessayer.",
  "chat.auth.zcode.zai": "Se connecter avec Z.ai",
  "chat.auth.zcode.bigmodel": "Se connecter avec BigModel",
  "chat.auth.zcode.noPlan.zai": "Vous êtes connecté à ZCode avec Z.ai, mais ce compte Z.ai ne dispose d’aucun GLM Coding Plan, ou son quota est épuisé. Si vous avez souscrit votre forfait sur BigModel, ouvrez le menu « Compte ZCode » et choisissez « Se connecter avec BigModel ».",
  "chat.auth.zcode.noPlan.bigmodel": "Vous êtes connecté à ZCode avec BigModel, mais ce compte BigModel ne dispose d’aucun GLM Coding Plan, ou son quota est épuisé. Si vous avez souscrit votre forfait sur Z.ai, ouvrez le menu « Compte ZCode » et choisissez « Se connecter avec Z.ai ».",
  "chat.auth.zcode.noModels.zai": "ZCode n’a trouvé aucun GLM Coding Plan pour votre connexion Z.ai ; aucun modèle n’est donc disponible. Ouvrez le menu « Compte ZCode » et choisissez « Se connecter avec Z.ai » pour vous reconnecter. Si vous avez souscrit votre forfait sur BigModel, choisissez plutôt « Se connecter avec BigModel ».",
  "chat.auth.zcode.noModels.bigmodel": "ZCode n’a trouvé aucun GLM Coding Plan pour votre connexion BigModel ; aucun modèle n’est donc disponible. Ouvrez le menu « Compte ZCode » et choisissez « Se connecter avec BigModel » pour vous reconnecter. Si vous avez souscrit votre forfait sur Z.ai, choisissez plutôt « Se connecter avec Z.ai ».",
  "chat.resetCredits.label": (n: string) => `Crédits de réinitialisation : ${n}`,
  "chat.resetCredits.title": "Crédits de réinitialisation des limites Codex",
  "chat.resetCredits.unknown": "Le nombre de crédits de réinitialisation est indisponible.",
  "chat.resetCredits.confirm": "Utiliser un crédit pour réinitialiser les limites Codex admissibles. Cette action est irréversible.",
  "chat.resetCredits.reset": "Limites réinitialisées.",
  "chat.resetCredits.alreadyRedeemed": "Cette demande a déjà abouti.",
  "chat.resetCredits.nothingToReset": "Aucune limite ne peut être réinitialisée actuellement.",
  "chat.resetCredits.noCredit": "Aucun crédit de réinitialisation disponible.",
  "chat.resetCredits.error": "La demande a échoué ou le solde actuel est indisponible. Actualisez le solde ou réessayez la réinitialisation en attente.",
  "chat.resetCredits.busy": "Traitement…",
  "chat.resetCredits.retry": "Réessayer la réinitialisation",
  "chat.resetCredits.use": "Utiliser un crédit",
  "chat.resetCredits.refresh": "Actualiser",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `Contexte : ${used} sur ${max} jetons (${pct} %)`,
  "chat.usage.cost": (usd: string) => `Coût de la session : $${usd}`,
  "chat.usage.rateLimited": (resets: string) => `Limite d’utilisation atteinte ; réinitialisation ${resets}`,
  "chat.usage.rateWarning": (pct: number, resets: string) =>
    `Limite d’utilisation : ${pct} % consommés ; réinitialisation ${resets}`,
  "chat.autoContinue.fiveHour": (time: string) => `Limite d’utilisation de 5 heures atteinte. Reprise automatique de la tâche : ${time}.`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `Limite d’utilisation hebdomadaire atteinte. Reprise automatique de la tâche : ${time}.`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `Limite d’utilisation atteinte. Reprise automatique de la tâche : ${time}.`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "Limite d’utilisation atteinte. L’heure de réinitialisation est inconnue ; la tâche ne reprendra pas automatiquement.", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "La limite d’utilisation a de nouveau été atteinte. La tâche ne reprendra plus automatiquement.", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "La tâche n’a pas pu reprendre automatiquement. Envoyez un message pour continuer.", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "Cette action modifie votre configuration utilisateur Codex et affecte les autres conversations qui l’utilisent. Continuer ?",
  "chat.mcp.tooltip": "Serveurs MCP",
  "chat.mcp.loading": "Lecture de la liste des serveurs…",
  "chat.mcp.backendUnsupported": "Le serveur VelaTerm connecté ne prend pas en charge la gestion MCP. Mettez-le à jour et redémarrez-le, puis réessayez.",
  "chat.mcp.none": "Aucun serveur MCP configuré",
  "chat.mcp.tools": (n: number) => (n === 1 ? "1 outil" : `${n} outils`),
  "chat.mcp.reconnect": "Reconnecter",
  "chat.mcp.disable": "Désactiver",
  "chat.mcp.enable": "Activer",
  "chat.mcp.status.connected": "Connecté",
  "chat.mcp.status.disabled": "Désactivé",
  "chat.mcp.status.failed": "En échec",
  "chat.mcp.status.pending": "Connexion en cours",
  "chat.mcp.status.disconnected": "Déconnecté",
  "chat.mcp.status.other": "Inconnu",
  "chat.tasks.label": "Tâches",
  "chat.tasks.tooltip": "Tâches en arrière-plan",
  "chat.tasks.backgroundAll": "Passer le travail en cours en arrière-plan",
  "chat.tasks.none": "Aucune tâche en arrière-plan",
  "chat.tasks.stop": "Arrêter",
  "chat.chipAgentNotRunning": "Le processus de l’agent n’est pas en cours d’exécution. Envoyez un message pour le démarrer.",
  "chat.tasks.open": "Ouvrir la tâche",
  "chat.tasks.tabTooltip": "Tâche en arrière-plan",
  "chat.tasks.status.running": "En cours",
  "chat.tasks.status.completed": "Terminée",
  "chat.tasks.status.failed": "Échec",
  "chat.tasks.status.canceled": "Arrêtée",
  "chat.tasks.status.ended": "Fin d’exécution",
  "chat.tasks.stale": "L’agent ne transmet plus d’informations sur cette tâche",
  "chat.tasks.elapsed": "Temps écoulé",
  "chat.tasks.tokens": "Tokens",
  "chat.tasks.toolUses": "Appels d’outils",
  "chat.tasks.lastTool": "Dernier outil signalé",
  "chat.tasks.lastUpdatedAgent": "Dernier agent signalé",
  "chat.tasks.started": "Début",
  "chat.tasks.finished": "Fin",
  "chat.tasks.summary": "Résumé",
  "chat.tasks.outputFile": "Fichier de sortie",
  "chat.tasks.command": "Commande",
  "chat.tasks.output": "Sortie",
  "chat.tasks.noOutput": "Aucune sortie pour le moment.",
  "chat.tasks.conversation": "Conversation",
  "chat.tasks.noConversation": "Rien n’a encore été enregistré.",
  "chat.tasks.conversationUnavailable": "Cette conversation n’est pas disponible.",
  "chat.tasks.outputTruncated": "Seule la sortie la plus récente est affichée.",
  "chat.tasks.phases": "Phases",
  "chat.tasks.noProgress": "Cette tâche ne fournit pas la progression de chaque agent.",
  "chat.tasks.attempt": (n: number) => `Tentative ${n}`,
  "chat.tasks.prompt": "Instructions",
  "chat.tasks.result": "Résultat",
  "chat.tasks.agentState.start": "En cours",
  "chat.tasks.agentState.done": "Terminé",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `Nouvelle tentative (${attempt}/${max}) dans ${seconds} s : ${message}`,
  "chat.notify.dismiss": "Fermer",
  "settings.completionMode": "Suggestions de commandes",
  "settings.completionAuto": "En ligne + Tab",
  "settings.completionTab": "Tab uniquement",
  "settings.completionOff": "Désactivées",
  "settings.completionUnavailable": "Impossible de charger ou d’enregistrer les paramètres.",
  "settings.completionHint": "Pendant la saisie dans Zsh, la commande la plus récente de l’historique qui correspond s’affiche en grisé après le curseur ; appuyez sur → ou Fin pour l’accepter. Elle n’apparaît pas lors d’une saisie depuis une connexion distante. Tab se comporte comme dans le shell : une correspondance unique est insérée directement, la partie commune est complétée d’abord, et la liste s’ouvre lorsque plusieurs choix subsistent. S’applique aux nouveaux terminaux Zsh, Bash 4+, Fish et PowerShell.",
  "settings.completionTabOnlyHint": "Aucune suggestion ne s’affiche pendant la saisie. Appuyez sur Tab pour compléter comme dans le shell : une correspondance unique est insérée directement, la partie commune est complétée d’abord, et la liste s’ouvre lorsque plusieurs choix subsistent. S’applique aux nouveaux terminaux Zsh, Bash 4+, Fish et PowerShell.",
  "settings.completionTabKey": "Touche Tab",
  "settings.completionTabAccept": "Accepter la suggestion",
  "settings.completionTabComplete": "Compléter la commande",
  "settings.completionTabAcceptHint": "Lorsqu’une suggestion grisée est affichée, Tab l’accepte. Appuyez de nouveau sur Tab juste après pour annuler et afficher la liste des correspondances. Vous pouvez aussi l’accepter avec → ou Fin.",
  "settings.completionTabCompleteHint": "Tab complète toujours la commande, même lorsqu’une suggestion grisée est affichée. Appuyez sur → ou Fin pour accepter la suggestion.",
  "term.completionTipAccept": "Accepter la suggestion",
  "term.completionTipComplete": "Compléter la commande",
  "term.completionTipUndo": "Annuler et lister les correspondances",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "Confirmer l’empreinte distante",
  "mobile.native.trustChangedTitle": "L’empreinte distante a changé",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\nVérifiez cette empreinte auprès de l’administrateur de l’hôte avant de continuer.",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\nCette empreinte diffère de celle que vous aviez approuvée. Vérifiez-la auprès de l’administrateur de l’hôte avant de continuer. L’empreinte précédemment approuvée sera remplacée.",
  "mobile.native.trustAccept": "Approuver et continuer",
  "mobile.native.tlsIdentity": "Certificat HTTPS · {identity}",
  "mobile.native.ok": "OK",
  "mobile.native.reconnect": "Reconnecter",
  "mobile.native.switchConnection": "Changer de connexion",
  "mobile.native.currentServer": "Serveur actuel",
  "mobile.native.navigationBlocked": "La navigation en dehors du service actuel a été bloquée : {host}",
  "mobile.native.pageUnavailable": "La page distante est temporairement indisponible (HTTP {code}). Réessayez ou revenez à la liste des connexions.",
  "mobile.native.pageLoadFailed": "Impossible de charger la page distante. Vérifiez votre connexion réseau et réessayez, ou revenez à la liste des connexions.",
  "mobile.native.pageLoadFailedReason": "Impossible de charger la page distante. Vérifiez votre connexion réseau et réessayez, ou revenez à la liste des connexions.\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "La page a cessé de fonctionner. Reconnectez-vous ou revenez à la liste des connexions.",
  "mobile.native.certificateRejected": "Le certificat distant n’a pas pu être vérifié. Reconnectez-vous ou revenez à la liste des connexions.",
  "mobile.native.webViewOutdated": "Mettez à jour Android System WebView et réessayez, ou revenez à la liste des connexions.",
  "mobile.native.downloadFailedTitle": "Échec du téléchargement",
  "mobile.native.downloadRetry": "Le téléchargement a échoué. Veuillez réessayer.",
  "mobile.native.downloadTooLarge": "L’exportation sur mobile prend actuellement en charge les fichiers de 64 Mo maximum.",
  "mobile.native.downloadFileFailed": "Impossible de télécharger le fichier. Veuillez réessayer.",
  "mobile.native.downloadCreateFailed": "Impossible de créer le fichier à télécharger.",
  "mobile.native.saveLocationFailed": "Impossible d’ouvrir l’emplacement de sauvegarde.",
  "mobile.native.fileSaved": "Fichier enregistré",
  "mobile.native.fileSaveFailed": "Impossible d’enregistrer le fichier. Veuillez réessayer.",
  "mobile.native.savePickerFailed": "Impossible d’ouvrir la boîte de dialogue d’enregistrement du fichier.",
  "mobile.native.scanHint": "Pointez la caméra vers le code QR de l’URL",
  "mobile.native.scanPrompt": "Scannez le code QR de l’adresse du service. Appuyez sur Retour pour annuler.",
  "mobile.native.scanBusy": "Un scan est déjà en cours. Fermez d’abord la fenêtre de scan actuelle.",
  "mobile.native.scanUnavailable": "Impossible d’ouvrir le scanner. Revenez à la page des connexions et réessayez.",
  "mobile.native.scannerNotReady": "Le scanner n’est pas encore prêt.",
  "mobile.native.scanCancelled": "Scan annulé.",
  "mobile.native.cameraPermissionDenied": "L’accès à la caméra n’est pas autorisé. Autorisez VelaTerm à utiliser la caméra dans les réglages du système.",
  "mobile.native.cameraUnavailable": "La caméra ne peut pas être utilisée. Vérifiez l’appareil et l’autorisation d’accès à la caméra.",
  "mobile.native.cameraBusy": "La caméra est indisponible. Fermez les autres applications qui l’utilisent et réessayez.",
  "mobile.native.qrOutputUnavailable": "Cet appareil ne peut pas lire les codes QR.",
  "mobile.native.qrTypeUnavailable": "Cet appareil ne prend pas en charge le scan de codes QR.",
  "mobile.native.qrTooLong": "L’URL du code QR est trop longue.",
  "mobile.native.qrInvalid": "Le code QR ne contient pas d’adresse de service valide. Scannez une URL HTTPS sans nom d’utilisateur ni mot de passe.",
  "mobile.native.urlConnectionName": "Connexion par URL",
  "mobile.native.keychainReadFailed": "Impossible de lire le trousseau du système ({code}).",
  "mobile.native.keychainWriteFailed": "Impossible d’enregistrer les données dans le trousseau du système ({code}).",
  "mobile.native.secureStorageWriteFailed": "Impossible d’enregistrer les données dans le stockage sécurisé.",
  "mobile.native.hostKeyUnreadable": "Impossible de lire la clé publique de l’hôte.",
  "mobile.native.portRange": "Le port doit être compris entre 1 et 65535.",
  "mobile.native.addressInvalid": "Saisissez une adresse HTTP ou HTTPS sans nom d’utilisateur ni mot de passe.",
  "mobile.native.httpsRequired": "Utilisez HTTPS pour les connexions par URL. HTTP n’est autorisé que pour un tunnel SSH local.",
  "mobile.native.nameRequired": "Saisissez un nom de connexion.",
  "mobile.native.sshHostInvalid": "Saisissez un hôte SSH et un nom d’utilisateur valides.",
  "mobile.native.sshHostNameInvalid": "Saisissez un nom d’hôte SSH valide.",
  "mobile.native.sshUsernameRequired": "Saisissez le nom d’utilisateur SSH.",
  "mobile.native.sshCredentialsRequired": "Saisissez le mot de passe SSH ou une clé privée.",
  "mobile.native.privateKeyRequired": "Saisissez la clé privée.",
  "mobile.native.sshPasswordRequired": "Saisissez le mot de passe SSH.",
  "mobile.native.serviceModeRequired": "Choisissez le mode de connexion au service.",
  "mobile.native.modeUnsupported": "Ce type de connexion n’est pas pris en charge.",
  "mobile.native.connectionMissing": "Cette connexion n’existe pas.",
  "mobile.native.connectionConfigMissing": "Les paramètres de connexion sont manquants.",
  "mobile.native.connectionIdMissing": "L’identifiant de connexion est manquant.",
  "mobile.native.accountServiceUnavailable": "Le service de gestion des comptes est indisponible. Veuillez réessayer.",
  "mobile.native.loginRequestExpired": "La demande de connexion a expiré. Veuillez vous reconnecter.",
  "mobile.native.sessionExpired": "Votre session a expiré. Veuillez vous reconnecter.",
  "mobile.authCodeTitle": "Se connecter avec un code d’autorisation",
  "mobile.authCodeHint": "Générez un code à usage unique dans VelaTerm sur ordinateur ou sur velaterm.com/account, puis saisissez-le ici.",
  "mobile.authCodeSignIn": "Se connecter avec le code",
  "mobile.authCodeSigningIn": "Connexion…",
  "mobile.native.authCodeInvalid": "Le code d’autorisation est invalide ou expiré. Vérifiez-le ou générez-en un nouveau.",
  "mobile.native.authCodeRateLimited": "Trop de tentatives. Veuillez patienter quelques instants puis réessayer.",
  "mobile.native.authCodeInvalidRequest": "Impossible de vous connecter depuis cet appareil pour le moment. Veuillez réessayer.",
  "mobile.native.accountWindowBusy": "Impossible d’ouvrir la fenêtre du compte. Fermez d’abord la fenêtre actuelle.",
  "mobile.native.loginResponseInvalid": "Réponse de connexion non valide.",
  "mobile.native.loginRestart": "Veuillez relancer la connexion au compte.",
  "mobile.native.signInFirst": "Veuillez d’abord vous connecter.",
  "mobile.native.deviceInvalid": "Identifiant d’appareil non valide.",
  "mobile.native.grantInvalid": "Périmètre de partage non valide.",
  "mobile.native.connectResponseInvalid": "Réponse de connexion au service non valide.",
  "mobile.native.remoteWindowFailed": "Impossible d’ouvrir la fenêtre distante.",
  "mobile.native.accountActionInvalid": "Action de compte non valide.",
  "mobile.native.accountAddressInvalid": "URL du service de gestion des comptes non valide.",
  "mobile.native.loginRequestInvalid": "Demande de connexion non valide.",
  "mobile.native.loginStateUpdateFailed": "Impossible de mettre à jour l’état de connexion au compte.",
  "mobile.native.loginFailed": "Échec de la connexion au compte.",
  "mobile.native.connectionFailed": "Échec de la connexion.",
  "mobile.native.resourceMissing": "Une ressource nécessaire à la configuration distante est manquante.",
  "mobile.native.hostKeyRejected": "L’empreinte de l’hôte SSH n’a pas été approuvée.",
  "mobile.native.rsaUnsupported": "La bibliothèque SSH d’iOS ne prend pas en charge l’authentification RSA SHA-2. Utilisez une clé privée Ed25519 ou un mot de passe.",
  "mobile.native.privateKeyUnreadable": "Impossible de lire la clé privée. Vérifiez la phrase secrète. Les clés OpenSSH Ed25519 sont prises en charge ; les clés chiffrées doivent utiliser AES-CTR.",
  "mobile.native.connectionCancelled": "La connexion a été annulée.",
  "mobile.native.sourceConnectionMissing": "La connexion d’origine n’est plus disponible. Revenez à la liste des connexions et réessayez.",
  "mobile.native.pythonRequired": "La configuration distante nécessite Python 3. Vous pouvez aussi saisir le port d’un service déjà en cours d’exécution.",
  "mobile.native.localPortFailed": "Impossible d’allouer un port local pour SSH.",
  "mobile.native.healthCheckFailed": "Le service distant a échoué au contrôle de disponibilité.",
  "mobile.native.connectionClosed": "La connexion a été fermée.",
  "mobile.native.responseTooLarge": "La réponse distante est trop volumineuse.",
  "mobile.native.cameraUsageDescription": "VelaTerm utilise la caméra pour scanner les codes QR contenant des adresses de services.",
  "mobile.native.localNetworkUsageDescription": "VelaTerm se connecte aux services VelaTerm et aux hôtes SSH de votre réseau local.",


  "term.runs.label": "Commandes en arrière-plan",
  "term.runs.elapsed": (time) => `En cours depuis ${time}`,
  "term.runs.viewLog": "Journal",
  "term.runs.stop": "Arrêter",
  "term.runs.confirmStop": "Confirmer l’arrêt",
  "term.runs.stopFailed": "Arrêt impossible",
  "term.runs.logTitle": (label) => `Journal : ${label}`,
  "term.runs.logRunning": "En cours",
  "term.runs.logFinished": (code) => `Terminé avec le code de sortie ${code}`,
  "term.runs.logEnded": "Terminé",
  "term.runs.logEmpty": "Aucune sortie pour le moment",
  "chat.antigravity.placeholder": "Écrivez à Antigravity ou utilisez @fichiers pour référencer des fichiers",
  "chat.antigravity.textOnly": "La vue de conversation d’Antigravity ne prend actuellement en charge que les messages texte.",
  "chat.textOnly": (agent: string) => `La vue de conversation de ${agent} ne prend en charge que les messages texte.`,
  "chat.attach.modelTextOnly": "Le modèle sélectionné n’accepte pas les images.",
  "chat.signInRequired": (agent: string) => `Connectez-vous à ${agent} pour utiliser la vue de conversation. Passez à la vue terminal pour vous connecter, puis renvoyez votre message.`,
  "chat.apiKeyRequired": "DeepSeek a besoin d'une clé API. Ouvrez « API » à côté du champ de message et saisissez-la, ou définissez la variable d'environnement `DEEPSEEK_API_KEY`, puis renvoyez votre message.",
  "chat.codex.activeWriter": "Un autre processus Codex utilise actuellement cette conversation. Fermez l’autre onglet de terminal ou l’autre instance Codex qui l’occupe, ou patientez un instant avant de réessayer.",
  "chat.antigravity.permissionsHint": "Les outils nécessitant une autorisation doivent être autorisés dans les paramètres d’Antigravity ou utilisés dans la vue terminal.",
  "chat.antigravity.settingsHint": "Modifiez le modèle, le niveau de raisonnement ou les autorisations entre les tours.",
  "chat.antigravity.rewindTitle": "Revenir en arrière dans la vue terminal",
  "chat.antigravity.rewindHint": "La vue de conversation d’Antigravity ne permet pas encore de revenir en arrière ni de modifier les messages envoyés. Basculez vers la vue terminal et exécutez /rewind ; l’état sera synchronisé à votre retour.",
  "chat.antigravity.rewindGuide": "La vue de conversation d’Antigravity ne permet pas encore de revenir directement en arrière ni de modifier un message envoyé. Basculez vers la vue terminal et exécutez /rewind pour rétablir la conversation ou restaurer les fichiers ; le nouvel état sera chargé automatiquement à votre retour.",
  "chat.antigravity.rewindCommandDescription": "Basculer vers la vue terminal pour exécuter /rewind",
  "chat.antigravity.switchToTerminal": "Basculer vers la vue terminal",
  "chat.history.imageDownloadRequired": "Cette image ne peut pas être ouverte ici. Téléchargez l’original pour la consulter.",
  "chat.history.readBody": "Lire le contenu intégral",
  "chat.history.selectDetail": "Choisir un fichier ou un champ",
  "chat.history.part": "Partie",
  "chat.history.copyPart": "Copier cette partie",

  "chat.history.searchMore": "Autres résultats",
  "chat.history.indexing": "Chargement de la conversation…",
  "chat.history.newer": "Charger les messages plus récents",

  "chat.history.copyComplete": "Copier le contenu complet",
  "chat.history.downloadComplete": "Télécharger le contenu complet",
  "chat.history.unavailable": "Les détails de l’historique de cette session ne sont pas disponibles.",
  "chat.history.openViewer": "Ouvrez la vue détaillée pour lire le contenu complet.",
  "chat.history.copyBusy": "La copie du contenu complet est déjà en cours.",
  "chat.history.clipboardLimit": "Ce contenu dépasse la capacité du presse-papiers. Téléchargez le fichier complet.",
  "chat.history.contentChanged": "Le contenu a changé pendant le transfert. Chargez-le à nouveau.",
  "export.preparing": "Préparation de l’exportation de la session…",
  "chat.history.windowLimit": "Ce message dépasse la limite d’affichage. Chargez ou téléchargez son contenu complet.",

  "chat.history.incomplete": "La conversation n’est pas encore entièrement chargée. Réessayez dans un instant.",
  "chat.history.indexBusy": "L’index de l’historique est utilisé par un autre processus. Réessayez dans quelques instants.",
  "chat.history.unsupported": "Le format de certaines entrées de l’historique n’est pas pris en charge. Leur contenu original a été conservé.",
  "chat.history.canceled": "La lecture de l’historique a été annulée.",
  "chat.history.pagedRequired": "Consultez ce contenu dans l’historique paginé ou la visionneuse de détails.",
  "chat.history.sourceMissing": "Une source de l’historique est introuvable ou inaccessible.",
  "chat.history.updateServer": "Mettez le serveur à jour pour consulter l’historique des conversations en toute sécurité.",
  "chat.history.storagePressure": "Le stockage de l’historique est plein ou indisponible. Libérez de l’espace et réessayez. Vous pouvez toujours contrôler l’agent.",

  "artifact.preview": "Aperçu", // Preview
  "artifact.source": "Code source", // Source
  "artifact.split": "Côte à côte", // Split
  "artifact.live": "En direct", // Live
  "artifact.liveTitle": "Se recharge automatiquement quand le fichier change", // Reloads automatically when the file changes
  "artifact.offline": "Hors ligne", // Offline
  "artifact.offlineTitle": "Cette page ne peut rien charger depuis Internet. Cliquez pour l’autoriser pour ce fichier.", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "En ligne", // Online
  "artifact.onlineTitle": "Cette page peut charger des fichiers depuis Internet. Cliquez pour les bloquer à nouveau.", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => n === 1 ? "Cette page a tenté de charger un fichier depuis Internet. Il a été bloqué." : `Cette page a tenté de charger ${n} fichiers depuis Internet. Ils ont été bloqués.`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "Autoriser pour ce fichier", // Allow for this file
  "artifact.errorCount": (n: number) => n === 1 ? "1 erreur" : `${n} erreurs`, // ${n} errors
  "artifact.warningCount": (n: number) => n === 1 ? "1 avertissement" : `${n} avertissements`, // ${n} warnings
  "artifact.console": "Console", // Console
  "artifact.consoleEmpty": "Aucune erreur ni aucun avertissement.", // No errors or warnings.
  "artifact.clearConsole": "Effacer", // Clear
  "artifact.closeConsole": "Fermer la console", // Close console
  "artifact.sendToSession": "Envoyer à la session", // Send to session
  "artifact.sendToSessionTitle": "Place ces erreurs dans la zone de message de la session qui a écrit cette page", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "Ce fichier n’est plus disponible", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `${name} a été déplacé ou supprimé. Rouvrez-le depuis son nouvel emplacement ou fermez cet onglet.`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "Recharger", // Reload
  "artifact.openInBrowser": "Ouvrir dans le navigateur", // Open in browser
  "artifact.viewportFit": "Adapter à l’onglet", // Fit to tab
  "artifact.viewportDesktop": "Ordinateur", // Desktop
  "artifact.viewportTablet": "Tablette", // Tablet
  "artifact.viewportPhone": "Téléphone", // Phone
  "artifact.goToSession": "Aller à la session", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `Version ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `Affichage de la version ${n} (enregistrée : ${time})`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "Restaurer cette version", // Restore this version
  "artifact.backToLatest": "Revenir à la dernière version", // Back to latest
  "artifact.restoreBody": (n: number) => `Le fichier sera remplacé par la version ${n}. Son contenu actuel reste dans l’historique des versions.`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "Restaurer", // Restore
  "artifact.restoreFailed": "Impossible de restaurer cette version. Veuillez réessayer.", // The version could not be restored. Please try again.
  "artifact.openAsTab": "Ouvrir dans un onglet", // Open as tab
  "artifact.closePanel": "Fermer l’aperçu", // Close preview
  "artifact.cardOpen": "Ouvrir", // Open
  "artifact.cardOpenTitle": "Ouvrir à côté de cette session", // Open beside this session
  "artifact.cardKind": "Page HTML", // HTML page
  "artifact.frameTitle": (name: string) => `Aperçu de ${name}`, // Preview of ${name}
  "newSession.menu": "Nouvelle session…", // New Session…
  "newSession.heading": "Sur quoi voulez-vous travailler ?", // What should we work on?
  "newSession.terminalOnly": "Vue terminal uniquement", // Terminal view only
  "newSession.conversationOnly": "Vue conversation uniquement", // Conversation view only
  "newSession.noConversationView": "Cet agent n’a pas de vue conversation : la session s’ouvrira en vue terminal.", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "Cet agent n’a pas de vue terminal : la session s’ouvrira en vue conversation.", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "Première tâche", // First task
  "newSession.placeholder": "Décrire une tâche ou poser une question", // Describe a task or ask a question
  "newSession.enterHint": "Entrée pour démarrer · Maj+Entrée pour aller à la ligne", // Enter to start · Shift+Enter for a new line
  "newSession.start": "Démarrer", // Start
  "newSession.starting": "Démarrage…", // Starting…
  "newSession.viewLabel": "Vue", // View
  "newSession.worktreeHint": "Exécute cette session sur sa propre branche, dans un dossier distinct.", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "Un worktree distinct nécessite un dépôt Git.", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "Nom du worktree (facultatif)", // Worktree name (optional)
  "newSession.worktreeNameHint": "Nomme le nouveau dossier et la nouvelle branche. Laissez vide pour utiliser le nom de la session.", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "Type de session",
  "newSession.typeTask": "Tâche",
  "newSession.typeProject": "Projet",
  "newSession.typeChat": "Discussion",
  "newSession.typeTaskHint": "Accomplit une tâche sans projet, par exemple l’importation d’un projet.",
  "newSession.typeProjectHint": "Travaille dans le dossier d’un projet.",
  "newSession.typeChatHint": "Une simple conversation, sans projet ni fichiers.",
  "newSession.location": "Projet ou collection",
  "newSession.locationSearch": "Filtrer les projets et collections",
  "newSession.collectionOption": "Collection",
  "newSession.newTask": "Nouvelle session de tâche",
  "newSession.newChat": "Nouvelle session de discussion",
  "systemCollection.projects": "Projets",
  "systemCollection.agents": "Agents",
  "systemCollection.terminals": "Terminaux",
  "systemCollection.tasks": "Tâches",
  "systemCollection.chat": "Discussions",
  "systemCollection.projectsHint": "Tous les projets. Collection intégrée, impossible à supprimer.",
  "systemCollection.agentsHint": "Agents lancés dans des terminaux. Un agent disparaît de la liste lorsqu’il se termine.",
  "systemCollection.terminalsHint": "Terminaux en cours d’exécution.",
  "systemCollection.tasksHint": "Sessions de tâche, rattachées à aucun projet.",
  "systemCollection.chatHint": "Sessions de discussion.",
  "sidebarSection.nav": "Sections de la barre latérale",
  "sidebarSection.noTasks": "Aucune session de tâche pour le moment.",
  "sidebarSection.noChats": "Aucune session de discussion pour le moment.",
  "sidebarSection.setDefaultView": "Définir comme vue par défaut",
  "sidebarSection.clearDefaultView": "Retirer la vue par défaut",
  "sidebarSection.moveUp": "Déplacer vers le haut",
  "sidebarSection.moveDown": "Déplacer vers le bas",
  "sidebarSection.addDividerAbove": "Ajouter un séparateur au-dessus",
  "sidebarSection.removeDividerAbove": "Supprimer le séparateur au-dessus",
  "sidebarSection.addDividerBelow": "Ajouter un séparateur en dessous",
  "sidebarSection.removeDividerBelow": "Supprimer le séparateur en dessous",
  "artifact.comment": "Commenter", // Comment
  "artifact.commentTitle": "Cliquer sur des éléments de la page pour laisser des commentaires à l'agent", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "Cliquez sur un élément de la page pour le commenter. Appuyez sur Échap pour arrêter.", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `Commentaire sur ${target}`, // Comment on ${target}
  "artifact.commentPlaceholder": "Que faut-il changer ici ?", // What should change here?
  "artifact.commentAdd": "Ajouter le commentaire", // Add comment
  "artifact.commentMore": "Commenter un autre élément", // Comment on another element
  "artifact.commentRemove": "Supprimer le commentaire", // Remove comment
  "artifact.showInPage": "Afficher dans la page", // Show in page
  "artifact.sendCommentsTitle": "Place ces commentaires dans la zone de message de la session qui a écrit cette page", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "Copie ces commentaires pour les envoyer à un agent", // Copy these comments to send to an agent
  "artifact.options": "Variantes", // Options
  "artifact.useOption": (id: string) => `Retenir ${id}`, // Use ${id}
  "artifact.useOptionTitle": "Place dans la zone de message de la session qui a écrit cette page un message demandant de garder cette variante", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "Copie un message demandant de garder cette variante", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "Vue d’ensemble",
  "kb.sources": "Sources",
  "kb.searchAll": "Rechercher dans les connaissances et les notes…",
  "kb.localHint": "Dossiers Markdown de cet ordinateur. Modifiez-les ici ou dans un autre éditeur.",
  "kb.archiveHint": "Conversations terminées. Ajoutez à la base de connaissances celles qui méritent d’être conservées.",
  "kb.recent": "Mises à jour récentes",
  "kb.openArchived": "Ouvrir la session archivée",
  "kb.editDetails": "Modifier les détails",
  "kb.moreActions": "Plus d’actions",
  "archive.allSessions": "Toutes les sessions",
  "archive.projects": "Projets",
  "archive.allProjects": "Tous les projets",
  "archive.allAgents": "Tous les agents",
  "archive.anyKnowledge": "Avec ou sans connaissances",
  "archive.withKnowledge": "Ajoutée à la base de connaissances",
  "archive.withoutKnowledge": "Pas encore ajoutée",
  "archive.view": "Vue",
  "archive.viewTree": "Arborescence",
  "archive.viewTime": "Par date",
  "archive.newest": "Plus récentes d’abord",
  "archive.oldest": "Plus anciennes d’abord",
  "archive.colSession": "Session",
  "archive.colProject": "Projet",
  "archive.colAgent": "Agent",
  "archive.colKnowledge": "Connaissances",
  "archive.colArchived": "Archivée",
  "archive.restoreShort": "Restaurer",
  "kb.needsAttention": (count: string) => `${count} à traiter`,
  "kb.statusAttention": "À traiter",
  "kb.statusOrganized": "Organisée",
  "kb.organizedCount": (count: string) => `${count} ${count === "1" ? "organisée" : "organisées"}`,
  "kb.failedTimes": (count: string) => `Échec à ${count} reprises`,
  "kb.succeededAfter": (count: string) => `Réussie après ${count} ${count === "1" ? "échec" : "échecs"}`,
  "kb.fromSession": "Issu de la session",
  "kb.showAllTags": "Afficher toutes les étiquettes",
  "kb.inKnowledgeBase": (count: string) => `${count} dans la base de connaissances`,
  "kb.entriesCount": (count: string) => `${count} ${count === "1" ? "article" : "articles"}`,
  "kb.entriesFrom": (count: string, sessions: string) => `${count === "1" ? "article" : "articles"} issus de ${sessions} ${sessions === "1" ? "session" : "sessions"}`,
  "kb.notesIn": (count: string, folders: string) => `${count === "1" ? "note" : "notes"} dans ${folders} ${folders === "1" ? "dossier" : "dossiers"}`,
  "kb.sessionsIn": (count: string, projects: string) => `${count === "1" ? "session" : "sessions"} dans ${projects} ${projects === "1" ? "projet" : "projets"}`,
  "kb.lastArchived": "Dernier archivage",
  "nb.notesWord": (count: string) => count === "1" ? "note" : "notes",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `${sessions} ${sessions === "1" ? "session" : "sessions"} dans ${projects} ${projects === "1" ? "projet" : "projets"}`,
  "archive.collapseAll": "Tout réduire",
  "kb.andMore": (count: string) => `et ${count} de plus`,
  "kb.searchEntries": "Rechercher des articles…",
  "kb.updatedOn": (date: string) => `Mise à jour le ${date}`,
  "archive.sessionsCount": (count: string) => `${count} ${count === "1" ? "session" : "sessions"}`,


  "gw.title": "Espace Git",
  "gw.commitTemplate": "Charger le modèle de commit",
  "gw.conflicts": "Résoudre les conflits",
  ...assist,
  "plugins.title": "Extensions",
  "plugins.subtitle": "Installez, liez, activez ou rechargez des extensions VelaTerm externes. Chaque extension s’exécute dans un processus backend isolé et charge son interface dynamiquement.",
  "plugins.installArchive": "Installer depuis une archive…",
  "plugins.linkDev": "Lier une extension locale…",
  "plugins.localOnlyHint": "L’installation, la liaison et l’activation des extensions sont réservées à l’hôte local.",
  "plugins.archivePathPrompt": "Saisissez le chemin complet vers une archive .vlxplugin ou .zip :",
  "plugins.devPathPrompt": "Saisissez le chemin complet d’un dossier d’extension local contenant manifest.json :",
  "plugins.empty": "Aucune extension installée. Installez une archive .vlxplugin ou liez un dossier d’extension local pour commencer.",
  "plugins.sourceInstalled": "Installée",
  "plugins.sourceBuiltin": "Intégré",
  "plugins.sourceDev": "Dév. local",
  "plugins.statusRunning": "En cours",
  "plugins.statusStarting": "Démarrage…",
  "plugins.statusDisabled": "Désactivée",
  "plugins.statusStopped": "Arrêtée",
  "plugins.statusError": "Erreur",
  "plugins.enable": "Activer",
  "plugins.disable": "Désactiver",
  "plugins.reload": "Recharger",
  "plugins.restoreBuiltin": "Rétablir la version intégrée",
  "plugins.uninstall": "Désinstaller",
  "plugins.uninstallConfirm": (name: string) => `Désinstaller l’extension « ${name} » ?`,
  "plugins.removeData": "Supprimer également le dossier de données local de cette extension",
  "plugins.loadFailed": "Échec du chargement de l’interface de l’extension",
  "ports.title": "Ports", // Ports
  "ports.active": "Transférés", // Forwarded
  "ports.activeEmpty": "Aucun port transféré", // No forwarded ports
  "ports.detected": "Détectés", // Detected
  "ports.detectedEmpty": "Aucun port en écoute trouvé", // No listening ports found
  "ports.selectDetected": "Sélectionner un port…", // Select a port…
  "ports.filterDetected": "Filtrer les ports…", // Filter ports…
  "ports.forwardDetected": "Transférer le port détecté", // Forward detected port
  "ports.detectionUnavailable": "La détection des ports n’est pas disponible sur cet hôte", // Port detection is not available on this host
  "ports.manual": "Transférer un port", // Forward a port
  "ports.portPlaceholder": "Port distant", // Remote port
  "ports.forward": "Transférer", // Forward
  "ports.open": "Ouvrir dans le navigateur", // Open in browser
  "ports.stop": "Arrêter", // Stop
  "ports.localChanged": (port) => `Le port local ${port} était occupé, un autre port local est utilisé`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "Indisponible — mettez à jour VelaTerm", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `Port non valide : ${port}`, // Invalid port: {port}
  "ports.missingPort": "Saisissez un port", // Enter a port
  "ports.unknownAction": (action) => `Action inconnue : ${action}`, // Unknown action: {action}
  "ports.limit": (max) => `Au maximum ${max} ports peuvent être transférés par connexion`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `Le port ${port} n'est pas transféré`, // Port {port} is not forwarded
  "statusbar.ports": (n) => (n === 1 ? "1 port transféré" : `${n} ports transférés`), // {n} forwarded ports
  "settings.showMobileRail": "Application mobile dans la barre latérale", // Mobile App in sidebar
  "settings.showMobileRailHint": "Afficher le raccourci de l'application mobile dans la barre d'activité à gauche.", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "Masquer l'indicateur « Consulté »", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "Masque le point violet des sessions consultées et le compteur « Consulté » dans la barre d'état tout en conservant le filtre « Consulté ».",
  "settings.deleteNativeAgentSession": "Supprimer la conversation native de l'agent", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "Coche par défaut dans la fenêtre de suppression l'option permettant d'archiver les fils Codex ou de supprimer les conversations Claude et Antigravity.",
  "tree.deleteNativeOption": (agents: string) =>
    `Supprimer également la conversation dans ${agents}`,
  "tree.deleteNativeHintCodex":
    "Archive le fil dans Codex afin qu'il quitte la liste active tout en restant récupérable. Décochez pour le retirer uniquement de VelaTerm.",
  "tree.deleteNativeHintDelete":
    "Supprime définitivement la conversation dans l'agent. Décochez pour la retirer uniquement de VelaTerm.",
  "tree.deleteNativeHintMixed":
    "Archive les fils dans Codex et supprime définitivement les conversations dans Claude et Antigravity. Décochez pour les retirer uniquement de VelaTerm.",
  "mobileApp.railTitle": "Application mobile", // Mobile App
  "mobileApp.eyebrow": "VELATERM MOBILE", // VELATERM MOBILE
  "mobileApp.headline": "Vos sessions, dans votre poche.", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "Pilotez VelaTerm depuis votre téléphone. Suivez vos agents, consultez leurs réponses, validez les actions et lancez des tâches à distance.", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "Disponible sur", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "Commencer", // Get started
  "mobileApp.hideFromSidebar": "Masquer de la barre latérale", // Hide from sidebar
  "mobileApp.back": "Retour", // Back
  "mobileApp.setupTitle": "Connecter votre téléphone", // Connect your phone
  "mobileApp.setupSubtitle":
    "Installez l'application mobile VelaTerm puis associez-la à cet ordinateur via le réseau local, votre compte VelaTerm ou SSH.", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "Étape 1", // Step 1
  "mobileApp.step1Title": "Télécharger l'application VelaTerm", // Get the VelaTerm app
  "mobileApp.step1Desc":
    "Téléchargez VelaTerm pour iOS ou Android, ou scannez le code QR avec l'appareil photo de votre téléphone.", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "Ouvrir la page de téléchargement", // Open download page
  "mobileApp.scanToDownload": "Scanner avec votre téléphone", // Scan with your phone
  "mobileApp.step2Badge": "Étape 2", // Step 2
  "mobileApp.step2Title": "Connecter cet ordinateur", // Connect to this computer
  "mobileApp.step2Desc": "Choisissez comment votre téléphone accède aux sessions de cette machine.", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "Réseau local et QR", // LAN & QR
  "mobileApp.methodAccount": "Compte à distance", // Account Remote
  "mobileApp.methodSsh": "SSH", // SSH
  "mobileApp.lanDesktopOnly":
    "L'accès distant sur le réseau local se démarre depuis l'application de bureau VelaTerm. Ouvrez VelaTerm sur votre ordinateur pour lancer le service et générer un code QR d'appairage.", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "Le partage par compte se gère depuis l'application de bureau VelaTerm. Connectez-vous sur votre ordinateur pour choisir les projets ou sessions accessibles depuis votre téléphone.", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "Connexion via SSH", // Connect over SSH
  "mobileApp.sshDesc":
    "Dans l'application mobile VelaTerm, choisissez SSH puis saisissez l'adresse et les identifiants de cet ordinateur. Un tunnel SSH sécurisé est ouvert sans exposer de port HTTP.", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "Ouvrez l'application mobile VelaTerm et appuyez sur Nouvelle connexion → SSH.", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "Saisissez le nom d'hôte ou l'adresse IP, le port SSH et le nom d'utilisateur.", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "Authentifiez-vous avec votre mot de passe ou une clé privée OpenSSH Ed25519.", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4":
    "L'application redirige de manière sécurisée le service local VelaTerm via SSH et ouvre votre espace de travail.", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "Cet ordinateur", // This Computer
  "mobileApp.previewSample": "Aperçu", // Preview
  "mobileApp.previewFilterAll": "Toutes", // All
  "mobileApp.previewFilterActive": "Actives", // Active
  "mobileApp.previewFilterAttention": "À traiter", // Attention
  "mobileApp.previewSectionAttention": "Action requise", // Needs attention
  "mobileApp.previewSectionActive": "Actives", // Active
  "mobileApp.previewEmptyFilter": "Aucune session correspondante", // No matching sessions
  "mobileApp.previewStatusWorking": "en cours", // working
  "mobileApp.previewStatusAsking": "en attente de saisie", // awaiting input
  "mobileApp.previewStatusWaiting": "réponse reçue", // replied
  "mobileApp.previewStatusBackground": "en arrière-plan", // running in background
  "mobileApp.previewStatusRunning": "en exécution", // running
  "mobileApp.previewStatusIdle": "prête", // ready
  "mobile.sessionActions": "Actions de la session", // Session actions
  "mobile.sessionName": "Nom de la session", // Session name
  "mobile.markRead": "Marquer comme lu", // Mark as read
  "mobile.clearMark": "Effacer le repère", // Clear mark
  "mobile.pullToRefresh": "Tirer pour actualiser", // Pull to refresh
  "mobile.releaseToRefresh": "Relâcher pour actualiser", // Release to refresh
  "mobile.wordWrap": "Retour à la ligne", // Wrap lines
  "mobile.copyPath": "Copier le chemin", // Copy path
  "mobile.quickSwitch": "Changer de session", // Switch session
  "mobile.otherSessions": "Autres sessions", // Other sessions
  "mobile.currentSession": "Actuelle", // Current
  "changes.unifiedDiff": "Diff unifié", // Unified diff
  "mobile.attachMedia": "Ajouter une photo ou un fichier", // Add photo or file
  "mobile.regionTitle": "Région du service", // Service region
  "mobile.regionGlobal": "International (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "Chine continentale (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "Global", // Global
  "mobile.regionChinaShort": "CN", // CN
  "mobile.passwordlessPairingDetected": "Appairage chiffré de bout en bout sans mot de passe détecté", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "Générer une clé Ed25519", // Generate Ed25519 key
  "mobile.importKeyFile": "Importer un fichier de clé", // Import key file
  "mobile.keyGenerated": "Nouvelle paire de clés Ed25519 générée. Ajoutez la clé publique sur le serveur avant de vous connecter.", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "Clé privée importée.", // Private key imported.
  "mobile.generatedPublicKeyHint": "Ajoutez cette clé publique à ~/.ssh/authorized_keys sur le serveur distant :", // Add this public key...
  "mobile.copyPublicKey": "Copier la clé publique", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "Copier la commande", // Copy setup command
  "mobile.publicKeyCopied": "Copié dans le presse-papiers.", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `La mise à jour v${version} est prête`, // Update vX is ready
  "mobile.otaApplyNow": "Redémarrer pour appliquer", // Restart to apply
  "mobile.showSessions": "Afficher les sessions", // Show session list
  "mobile.hideSessions": "Masquer les sessions", // Hide session list
  "mobile.selectSessionHint": "Sélectionnez une session dans la liste pour commencer.", // Select a session from the list to begin.
  "mobile.needsAttention": "Attention requise", // Needs attention
  "mobile.searchContent": "Rechercher dans les conversations", // Search conversations
  "mobile.searchContentShort": "Contenu", // Content
  "mobile.searchContentPlaceholder": "Rechercher dans tous les messages…", // Search across all session messages…
  "mobile.searchContentHint": "Saisissez des mots-clés pour rechercher dans l'historique des sessions.", // Enter keywords...
  "mobile.searchScopeLive": "Sessions actives", // Active sessions
  "mobile.searchScopeAll": "Toutes les sessions", // All sessions
  "mobile.searchFailed": "La recherche est temporairement indisponible. Veuillez réessayer.", // Search is temporarily unavailable.
  "mobile.noMatches": "Aucun message correspondant trouvé.", // No matching messages found.
  "mobile.themeSwitchLight": "Passer au thème clair", // Switch to light theme
  "mobile.themeSwitchDark": "Passer au thème sombre", // Switch to dark theme
  "mobile.themeSwitchSystem": "Suivre le thème système", // Follow system theme
  "mobile.findInTerminal": "Rechercher dans le terminal", // Find in terminal
  "mobile.resetZoom": "Réinitialiser", // Reset
  "mobile.symbolsKey": "Symboles", // Symbols
  "mobile.pasteKey": "Coller", // Paste
  "mobile.zoomIn": "Zoomer", // Zoom in
  "mobile.termFontSize": "Taille de police du terminal", // Terminal font size
  "mobile.termFontSmaller": "Réduire la taille de police du terminal", // Decrease terminal font size
  "mobile.termFontLarger": "Augmenter la taille de police du terminal", // Increase terminal font size
  "mobile.termFontReset": "Réinitialiser", // Reset
  "mobile.askingTerminalBanner": "En attente de votre confirmation dans le terminal.", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "Ouvrir le terminal", // Open terminal
  "mobile.linkActions": "Actions du lien", // Link actions
  "mobile.linkOpen": "Ouvrir", // Open
  "mobile.linkType": "Saisir", // Type

  "explorer.view": "Affichage",
  "explorer.new": "Nouveau",
  "explorer.more": "Autres actions",
  "explorer.editPath": "Modifier le chemin",
  "explorer.running": "En cours",
  "explorer.dropMove": "Déplacer vers",
  "explorer.dropCopy": "Copier vers",
  "explorer.dropUpload": "Téléverser vers",
  "explorer.unavailable": "Ce dossier est inaccessible.",
  "explorer.selectItem": (name: string) => `Sélectionner ${name}`,
  "explorer.title": "Gestionnaire de fichiers",
  "explorer.trash": "Corbeille VelaTerm",
  "explorer.newTab": "Nouvel onglet",
  "explorer.operations": "Tâches sur les fichiers",
  "explorer.up": "Dossier parent",
  "explorer.address": "Emplacement",
  "explorer.search": "Rechercher dans ce dossier et ses sous-dossiers…",
  "explorer.favorites": "Favoris",
  "explorer.favorite": "Ajouter le dossier actuel",
  "explorer.unfavorite": "Retirer des favoris",
  "explorer.locations": "Emplacements",
  "explorer.home": "Dossier personnel",
  "explorer.desktop": "Bureau",
  "explorer.documents": "Documents",
  "explorer.downloads": "Téléchargements",
  "explorer.pictures": "Images",
  "explorer.music": "Musique",
  "explorer.videos": "Vidéos",
  "explorer.list": "Vue liste",
  "explorer.icons": "Vue par icônes",
  "explorer.sort": "Trier par",
  "explorer.name": "Nom",
  "explorer.modified": "Modifié le",
  "explorer.size": "Taille",
  "explorer.type": "Type",
  "explorer.ascending": "Ordre croissant",
  "explorer.descending": "Ordre décroissant",
  "explorer.link": "Lien symbolique",
  "explorer.folder": "Dossier",
  "explorer.file": "Fichier",
  "explorer.items": (n: number) => `${n.toLocaleString()} ${n > 1 ? "éléments" : "élément"}`,
  "explorer.selected": (n: number) => `${n.toLocaleString()} ${n > 1 ? "sélectionnés" : "sélectionné"}`,
  "explorer.empty": "Ce dossier est vide.",
  "explorer.noResults": "Aucun fichier correspondant.",
  "explorer.skipped": "Ignorés",
  "explorer.restore": "Restaurer",
  "explorer.purge": "Supprimer définitivement",
  "explorer.moveToTrash": "Mettre à la corbeille",
  "explorer.move": "Déplacer",
  "explorer.compress": "Compresser en ZIP",
  "explorer.extract": "Extraire l’archive",
  "explorer.properties": "Propriétés",
  "explorer.created": "Créé le",
  "explorer.permissions": "Autorisations",
  "explorer.openSystem": "Ouvrir avec l’application par défaut",
  "explorer.uploadFolder": "Importer un dossier",
  "explorer.queued": "En attente",
  "explorer.completed": "Terminé",
  "explorer.noOperations": "Aucune tâche sur les fichiers pour le moment.",
  "explorer.conflict": "Si un élément existe déjà",
  "explorer.conflict.error": "Signaler le conflit",
  "explorer.conflict.skip": "Ignorer",
  "explorer.conflict.keepBoth": "Conserver les deux",
  "explorer.conflict.replace": "Remplacer",
  "explorer.trashHint": "Les éléments supprimés ici sont conservés dans la corbeille VelaTerm et peuvent être restaurés à leur emplacement d’origine.",
  "explorer.purgeHint": "Ces éléments seront supprimés définitivement. Cette opération est irréversible.",
  "explorer.replaceHint": "Le remplacement déplace l’élément existant dans la corbeille VelaTerm. Les dossiers sont remplacés intégralement, sans fusion.",
  "explorer.incomplete": "Certains éléments sont illisibles ou la limite de recherche a été atteinte. Affinez la recherche ou ouvrez un sous-dossier.",
  "explorer.previewLimit": "L’aperçu multimédia est limité à 32 Mo. Ouvrez ou téléchargez le fichier pour le consulter.",
  "explorer.clipboardEmpty": "Copiez ou coupez d’abord des fichiers dans le gestionnaire de fichiers.",
  "explorer.folderConflict": "Un fichier porte déjà le nom du dossier de destination.",
  "explorer.sessions": "Sessions",
  "explorer.free": (size: string) => `${size} disponibles`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "Contient des modifications",
  "explorer.git.M": "Modifié",
  "explorer.git.A": "Ajouté",
  "explorer.git.D": "Supprimé",
  "explorer.git.R": "Renommé",
  "explorer.git.U": "Non suivi",
  "explorer.git.C": "En conflit",
  "explorer.ahead": (n: number) => (n === 1 ? "1 commit d’avance" : `${n} commits d’avance`),
  "explorer.behind": (n: number) => (n === 1 ? "1 commit de retard" : `${n} commits de retard`),
  "explorer.inspector": "Inspecteur",
  "explorer.changes": "Modifications",
  "explorer.info": "Infos",
  "explorer.noSelection": "Aucun élément sélectionné",
  "explorer.notRepository": "Ce fichier ne se trouve pas dans un dépôt Git.",
  "explorer.binaryChanges": "Ce fichier binaire comporte des modifications non validées.",
  "explorer.noChanges": "Aucune modification non validée",
  "explorer.uncommitted": "Modifications non validées",
  "explorer.diffTruncated": "Seul le début des modifications est affiché.",
  "explorer.viewOptions": "Options d’affichage",
  "explorer.clearSelection": "Annuler la sélection",
  "explorer.columnsView": "Vue en colonnes",
  "explorer.dualPane": "Vue double volet",
  "explorer.paneLayout": "Disposition des volets",
  "explorer.closePane": "Fermer ce volet",
  "explorer.expandPane": "Agrandir ce volet",
  "explorer.restorePanes": "Rétablir la vue fractionnée",
  "explorer.fkey.view": "Aperçu",
  "explorer.fkey.edit": "Modifier",
  "explorer.fkey.switch": "Changer de volet",
  "explorer.openInTerminal": "Ouvrir le dossier actuel dans le terminal",
  "explorer.link.button": "Lier à un terminal",
  "explorer.link.none": "Aucun terminal en cours d’exécution",
  "explorer.link.unlink": "Délier le terminal",
  "explorer.link.linked": (name: string) => `Lié à ${name}`,
  "explorer.link.follows": "Suit le dossier du terminal",
  "explorer.link.cdHere": "Placer le terminal dans ce dossier",
  "explorer.link.busy": "Le terminal exécute une commande.",
  "explorer.link.unavailable": "Le dossier de ce terminal ne peut pas être lu sur ce système.",
  "explorer.activity": "Activité",
  "explorer.changes.others": "Autres modifications",
  "explorer.changes.count": (n: number) => (n === 1 ? "1 fichier modifié" : `${n.toLocaleString()} fichiers modifiés`),
  "explorer.changes.openSession": "Ouvrir la session",
  "explorer.changes.discardTitle": "Abandonner les modifications",
  "explorer.changes.discardHint": "Les fichiers sélectionnés reviennent à leur dernier état validé et les nouveaux fichiers sont supprimés. Cette action est irréversible.",
  "explorer.changes.notRepository": "Ce dossier ne se trouve pas dans un dépôt Git.",
  "explorer.search.names": "Noms",
  "explorer.search.contents": "Contenu",
  "explorer.search.case": "Respecter la casse",
  "explorer.search.word": "Mot entier",
  "explorer.search.regex": "Utiliser une expression régulière",
  "explorer.search.kind": "Type",
  "explorer.search.anyKind": "Tous les types",
  "explorer.search.code": "Code",
  "explorer.search.documents": "Documents",
  "explorer.search.images": "Images",
  "explorer.search.media": "Audio et vidéo",
  "explorer.search.archives": "Archives",
  "explorer.search.anyTime": "N’importe quand",
  "explorer.search.today": "Aujourd’hui",
  "explorer.search.week": "7 derniers jours",
  "explorer.search.month": "30 derniers jours",
  "explorer.search.year": "Dernière année",
  "explorer.search.skipDeps": "Ignorer les dossiers de dépendances",
  "explorer.search.searching": "Recherche en cours…",
  "explorer.search.summary": (m: number, f: number, s: string) => `${m.toLocaleString()} ${m > 1 ? "résultats" : "résultat"} dans ${f.toLocaleString()} ${f > 1 ? "fichiers" : "fichier"} · ${s} s`,
  "explorer.search.save": "Enregistrer la recherche",
  "explorer.search.saved": "Recherches enregistrées",
  "explorer.search.remove": "Supprimer la recherche enregistrée",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()} ${n > 1 ? "résultats" : "résultat"}`,
  "explorer.search.moreFiles": (n: number) => (n > 1 ? `${n.toLocaleString()} autres fichiers ne sont pas affichés.` : "1 autre fichier n’est pas affiché."),

  "settings.setupWizard": "Assistant de configuration",
  "settings.setupWizardHint": "Rouvrir la configuration guidée du thème, des polices et de l’importation de projets d’agents.",
  "settings.setupWizardOpen": "Ouvrir l’assistant",

  "onboarding.ariaLabel": "Assistant de configuration VelaTerm",
  "onboarding.stepsAria": "Étapes de configuration",
  "onboarding.skip": "Ignorer",
  "onboarding.stepTheme": "Thème",
  "onboarding.stepTypography": "Typographie",
  "onboarding.stepProjects": "Projets",
  "onboarding.stepReady": "Prêt",
  "onboarding.themeTitle": "Bienvenue dans VelaTerm",
  "onboarding.themeSubtitle": "Un espace de travail unifié pour vos terminaux et vos agents de développement IA. Choisissez un style agréable pour de longues sessions.",
  "onboarding.colorMode": "Mode d’affichage",
  "onboarding.modeSystem": "Système",
  "onboarding.modeLight": "Clair",
  "onboarding.modeDark": "Sombre",
  "onboarding.themePalette": "Palette de thème",
  "onboarding.accentColor": "Couleur d’accentuation",
  "onboarding.typographyTitle": "Ajuster les polices et tailles",
  "onboarding.typographySubtitle": "Réglez les polices et tailles de lecture dans l’interface, le terminal et la vue conversation.",
  "onboarding.densityCompactDesc": "Texte, icônes et barres compacts pour afficher davantage de contenu",
  "onboarding.densityRegularDesc": "Échelle équilibrée pour les écrans de bureau courants",
  "onboarding.densityComfyDesc": "Texte, icônes et contrôles plus grands pour un meilleur confort de lecture",
  "onboarding.fontsHeading": "Polices et tailles",
  "onboarding.uiFontHint": "Menus, barre latérale, onglets et boîtes de dialogue",
  "onboarding.monoFont": "Police du terminal et du code",
  "onboarding.monoFontHint": "Sortie terminal, différences et blocs de code",
  "onboarding.typographyFootnote": "Vous pourrez affiner séparément les polices de l’interface, du terminal et des conversations à tout moment dans les Paramètres.",
  "onboarding.projectsTitle": "Importer vos projets d’agents",
  "onboarding.projectsSubtitle": "Retrouvez les dépôts que vous utilisez déjà avec d’autres agents de code IA afin de ne pas repartir d’un espace vide.",
  "onboarding.importSessionsToggle": "Importer aussi les conversations natives des agents",
  "onboarding.importSessionsHint": "Reprenez vos échanges existants directement dans VelaTerm sans perdre le contexte.",
  "onboarding.sessionsScopeAria": "Conversations à importer par projet",
  "onboarding.sessionsRecent10": "10 plus récentes par projet",
  "onboarding.sessionsRecent5": "5 plus récentes par projet",
  "onboarding.sessionsAll": "Toutes les conversations",
  "onboarding.discoveredCount": ({ count }: { count: number }) =>
    count > 1 ? `${count} projets détectés` : `${count} projet détecté`,
  "onboarding.addLocalFolder": "Ajouter un dossier local…",
  "onboarding.searchProjects": "Filtrer par nom, chemin ou agent",
  "onboarding.scanningProjects": "Analyse des historiques locaux des agents…",
  "onboarding.noMatchingProjects": "Aucun projet détecté ne correspond au filtre.",
  "onboarding.noDiscoveredProjects": "Aucun historique de projet d’agent n’a été détecté sur cette machine. Ajoutez un dossier local pour commencer.",
  "onboarding.alreadyImported": "Importé",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) =>
    count > 1 ? `${count} sessions` : `${count} session`,
  "onboarding.latestSessionPreview": (title: string) => `Dernière : ${title}`,
  "onboarding.discoveryBoundaryNote": "La détection automatique analyse les historiques natifs de Claude Code, Codex, OpenCode, Kiro, Pi, OMP, ZCode et DeepSeek. Les agents sans index local d’espace de travail (comme Antigravity, Cursor et Copilot) fonctionnent immédiatement avec tout dossier ajouté.",
  "onboarding.readyTitle": "Votre espace de travail est prêt",
  "onboarding.readySubtitle": "Tout est configuré et enregistré. Choisissez comment lancer votre première session.",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `${projects} ${projects > 1 ? "projets" : "projet"} et ${sessions} ${sessions > 1 ? "conversations" : "conversation"} importés dans votre barre latérale.`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `${projects} ${projects > 1 ? "projets ajoutés" : "projet ajouté"} dans votre barre latérale.`,
  "onboarding.detectedAgentsTitle": "Agents IA détectés",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) =>
    count > 1 ? `${count} prêts` : `${count} prêt`,
  "onboarding.noAgentsDetected": "Aucune CLI d’agent local n’a encore été détectée.",
  "onboarding.agentsInstallHint": "Vous pouvez installer, mettre à jour ou configurer Antigravity, Claude Code, Codex et d’autres agents à tout moment dans Paramètres → Agents.",
  "onboarding.launchpadTitle": "Choisir votre point de départ",
  "onboarding.actionResumeLatest": "Reprendre la dernière conversation importée",
  "onboarding.actionNewSession": "Démarrer une nouvelle session IA",
  "onboarding.actionNewSessionDesc": "Choisissez un agent, un modèle et une tâche pour commencer aussitôt",
  "onboarding.actionEnterWorkspace": "Accéder à l’espace de travail",
  "onboarding.actionEnterWorkspaceDesc": "Explorez vos projets, terminaux et panneaux à votre rythme",
  "onboarding.back": "Retour",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `Étape ${current} sur ${total}`,
  "onboarding.nextTypography": "Suivant : Typographie",
  "onboarding.nextProjects": "Suivant : Importer des projets",
  "onboarding.importing": "Importation…",
  "onboarding.importAndContinue": ({ count }: { count: number }) =>
    count > 1 ? `Importer ${count} projets et continuer` : "Importer 1 projet et continuer",
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `Importer ${projects} ${projects > 1 ? "projets" : "projet"} · ${sessions} ${sessions > 1 ? "sessions" : "session"}`,
  "onboarding.agentFilterLabel": "Sélectionner par agent IA",
  "onboarding.agentFilterAll": "Tous",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `${selected} / ${total} ${total > 1 ? "sessions" : "session"}`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `Sessions à importer (${selected} / ${total})`,
  "onboarding.selectAllSessions": "Tout sélectionner",
  "onboarding.clearSessions": "Effacer",
  "onboarding.noAgentsSelected": "Sélectionnez au moins un agent IA ci-dessus pour afficher les projets et sessions associés.",
  "onboarding.continueWithoutImport": "Continuer",
  "onboarding.finish": "Entrer dans VelaTerm",
  "onboarding.previewAria": "Aperçu en direct de l’espace de travail",
  "onboarding.previewLabel": "Aperçu en direct",
  "onboarding.previewSearch": "Rechercher des sessions et commandes…",
  "onboarding.previewProjectsHeading": "Projets",
  "onboarding.previewSessionOne": "Corriger le middleware auth",
  "onboarding.previewSessionTwo": "Vérifier le schéma API",
  "onboarding.previewUserPrompt": "Résume les tests en échec et propose un correctif propre.",
  "onboarding.previewAssistantReply": "Cause identifiée dans le renouvellement du jeton. Tous les tests passent après correction :",
  "onboarding.previewFootnote": "Les modifications s’appliquent instantanément dans VelaTerm et restent synchronisées entre les fenêtres.",
  "scheduler.title": "Tâches planifiées",
  "scheduler.subtitle": "Automatisez l’exécution de commandes shell et de conversations d’agents IA selon un calendrier local.",
  "scheduler.overview": "Vue d’ensemble",
  "scheduler.back": "Retour",
  "scheduler.saving": "Enregistrement…",
  "scheduler.searchPlaceholder": "Filtrer les tâches planifiées…",
  "scheduler.filterKind": "Filtrer par type de tâche",
  "scheduler.filterAll": "Toutes",
  "scheduler.kindCommand": "Commande",
  "scheduler.kindCommandDesc": "Exécute une commande ou un script shell dans un projet ou répertoire et conserve ses journaux.",
  "scheduler.kindAgent": "Agent IA",
  "scheduler.kindAgentDesc": "Exécute une consigne avec Antigravity, Claude, Codex ou tout agent compatible en conversation native.",
  "scheduler.newTask": "Nouvelle tâche planifiée",
  "scheduler.editTask": "Modifier la tâche planifiée",
  "scheduler.newCommandTask": "Nouvelle tâche commande",
  "scheduler.newAgentTask": "Nouvelle tâche agent",
  "scheduler.emptyTitle": "Aucune tâche planifiée",
  "scheduler.emptyDesc": "Créez une tâche shell ou agent IA exécutée automatiquement par cron, intervalle ou date unique.",
  "scheduler.noMatches": "Aucune tâche correspondante",
  "scheduler.kpiTotal": "Total",
  "scheduler.kpiEnabled": "Actives",
  "scheduler.kpiRunning": "En cours",
  "scheduler.kpiFailed": "Erreurs récentes",
  "scheduler.tasksHeading": "Tâches",
  "scheduler.recentRunsHeading": "Exécutions récentes",
  "scheduler.configHeading": "Configuration",
  "scheduler.historyHeading": "Historique d’exécution",
  "scheduler.noRunsYet": "Cette tâche n’a pas encore été exécutée.",
  "scheduler.taskNotFound": "Tâche planifiée introuvable.",
  "scheduler.runNow": "Exécuter maintenant",
  "scheduler.cancelRun": "Annuler l’exécution",
  "scheduler.enable": "Activer",
  "scheduler.disable": "Mettre en pause",
  "scheduler.confirmDelete": "Confirmer la suppression",
  "scheduler.nextRun": "Prochaine exécution",
  "scheduler.lastRun": "Dernière exécution",
  "scheduler.runCount": "Exécutions totales",
  "scheduler.openSession": "Ouvrir la session",
  "scheduler.showOutput": "Afficher la sortie",
  "scheduler.hideOutput": "Masquer la sortie",
  "scheduler.outputLabel": "Sortie",
  "scheduler.sectionType": "Type de tâche",
  "scheduler.sectionBasic": "Informations générales",
  "scheduler.sectionSchedule": "Planification",
  "scheduler.sectionCommand": "Paramètres de commande",
  "scheduler.sectionAgent": "Paramètres de l’agent",
  "scheduler.fieldName": "Nom",
  "scheduler.namePlaceholderCommand": "ex. Vérification nocturne des sauvegardes",
  "scheduler.namePlaceholderAgent": "ex. Synthèse quotidienne des PR",
  "scheduler.fieldDescription": "Description",
  "scheduler.descriptionPlaceholder": "Notes facultatives sur le rôle de cette tâche",
  "scheduler.fieldEnabled": "Activer la planification immédiatement",
  "scheduler.scheduleCron": "Cron",
  "scheduler.scheduleInterval": "Intervalle",
  "scheduler.scheduleOnce": "Unique",
  "scheduler.preset5m": "Toutes les 5 min",
  "scheduler.presetHourly": "Toutes les heures",
  "scheduler.presetDaily9": "Chaque jour à 09:00",
  "scheduler.presetWeekdays9": "Jours ouvrés à 09:00",
  "scheduler.presetWeeklyMon": "Chaque lundi à 09:00",
  "scheduler.fieldCronExpr": "Expression Cron",
  "scheduler.cronHint": "Format standard à 5 champs : minute heure jour mois jour-semaine (heure locale), ou @hourly / @daily / @weekly.",
  "scheduler.cronRequired": "Saisissez une expression cron à 5 champs.",
  "scheduler.nextRunsPreview": "Prochaines exécutions",
  "scheduler.fieldIntervalValue": "Exécuter tous les",
  "scheduler.fieldIntervalUnit": "Unité",
  "scheduler.unitMinutes": "Minutes",
  "scheduler.unitHours": "Heures",
  "scheduler.unitDays": "Jours",
  "scheduler.fieldOnceAt": "Date et heure",
  "scheduler.onceHint": "S’exécute une seule fois à l’heure locale choisie, puis se met en pause automatiquement.",
  "scheduler.fieldMissedPolicy": "En cas d’échéance manquée",
  "scheduler.missedPolicyHint": "Définit le comportement si l’ordinateur était en veille ou VelaTerm fermé à l’heure prévue.",
  "scheduler.missedSkip": "Ignorer les exécutions manquées",
  "scheduler.missedRunOnce": "Exécuter une fois au réveil ou au démarrage",
  "scheduler.fieldProject": "Projet",
  "scheduler.noProject": "Aucun",
  "scheduler.fieldCwd": "Répertoire de travail",
  "scheduler.cwdHint": "Laissez vide pour utiliser le dossier du projet sélectionné ou votre dossier personnel.",
  "scheduler.fieldCommand": "Commande shell",
  "scheduler.commandPlaceholder": "echo \"Vérification réussie\"",
  "scheduler.fieldShell": "Shell",
  "scheduler.defaultShell": "Shell par défaut",
  "scheduler.fieldTimeout": "Délai d’expiration (secondes)",
  "scheduler.fieldAgent": "Agent",
  "scheduler.selectAgent": "Sélectionner un agent",
  "scheduler.fieldSessionMode": "Mode de session",
  "scheduler.sessionModeHint": "Créez une nouvelle session à chaque exécution ou réutilisez une même session persistante.",
  "scheduler.sessionModeNew": "Nouvelle session à chaque exécution",
  "scheduler.sessionModeReuse": "Réutiliser la même session",
  "scheduler.fieldTargetSession": "Session cible",
  "scheduler.autoCreateSession": "Créer automatiquement à la première exécution",
  "scheduler.fieldPrompt": "Consigne",
  "scheduler.promptPlaceholder": "Décrivez la tâche que l’agent doit accomplir lors du déclenchement…",
  "scheduler.statusScheduled": "Planifiée",
  "scheduler.statusPaused": "En pause",
  "scheduler.status.running": "En cours",
  "scheduler.status.success": "Réussie",
  "scheduler.status.error": "Échec",
  "scheduler.status.cancelled": "Annulée",
  "scheduler.status.timeout": "Expirée",
  "scheduler.trigger.schedule": "Planifiée",
  "scheduler.trigger.manual": "Manuelle",
  "scheduler.trigger.catchup": "Rattrapage",
  "scheduler.trigger.cli": "CLI",
  "scheduler.everySeconds": (n: number) => `Toutes les ${n} s`,
  "scheduler.everyMinutes": (n: number) => `Toutes les ${n} min`,
  "scheduler.everyHours": (n: number) => `Toutes les ${n} h`,
  "scheduler.everyDays": (n: number) => `Tous les ${n} j`,
  "scheduler.errorNameRequired": "Veuillez saisir un nom de tâche.",
  "scheduler.errorIntervalInvalid": "Veuillez saisir un intervalle positif valide.",
  "scheduler.errorOnceInvalid": "Veuillez choisir une date et une heure valides.",
  "scheduler.errorCommandRequired": "Veuillez saisir une commande shell.",
  "scheduler.errorAgentRequired": "Veuillez sélectionner un agent IA.",
  "scheduler.errorPromptRequired": "Veuillez saisir une consigne pour l’agent.",
  "tree.gitOpenPanel": "Ouvrir le panneau Git",
  "tree.gitSwitchBranchMenu": "Changer / Créer une branche…",
  "tree.gitSwitchBranchTitle": "Changer ou créer une branche",
  "tree.gitCurrentBranch": (branch: string) => `Branche actuelle : ${branch}`,
  "tree.gitDetachedHead": "HEAD détachée",
  "tree.gitSwitchTab": "Changer de branche",
  "tree.gitCreateBranchTab": "Nouvelle branche",
  "tree.gitTargetBranchLabel": "Branche cible",
  "tree.gitNewBranchNameLabel": "Nom de la branche",
  "tree.gitBaseBranchLabel": "Branche de base",
  "tree.gitBranchCurrentTag": "Actuelle",
  "tree.gitBranchWorktreeTag": "Dans un worktree",
  "tree.gitNoOtherBranches": "Aucune autre branche locale n’est disponible.",
  "tree.gitSwitchConfirm": "Changer de branche",
  "tree.gitCreateBranchConfirm": "Créer et basculer",
  "tree.gitBranchExists": (branch: string) => `La branche « ${branch} » existe déjà.`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `La branche « ${branch} » est déjà extraite dans un autre worktree.`,
  "tree.gitBranchDirtyError": "Des modifications non validées seraient écrasées lors du changement de branche. Validez-les ou annulez-les d’abord.",
  "tree.gitBranchInvalidName": "Veuillez saisir un nom de branche valide.",
  "tree.gitBranchNotFound": "La branche sélectionnée est introuvable.",
  "tree.gitBranchSwitchFailed": "Impossible de changer de branche pour le moment. Vérifiez vos modifications en cours ou les opérations Git actives, puis réessayez.",
  "tree.gitFetchDone": "Dernières mises à jour récupérées depuis le dépôt distant.",
  "tree.gitPullDone": "Dernières modifications tirées.",
  "tree.gitPushDone": "Commits poussés vers le dépôt distant.",
  "tree.gitPullDiverged": "Les branches locale et distante ont divergé. Ouvrez le panneau Git pour tirer avec rebasage ou fusion.",
  "tree.gitPushRejected": "Le dépôt distant contient des commits plus récents. Tirez d’abord les modifications, puis poussez à nouveau.",
  "tree.gitNoRemote": "Aucun dépôt distant ni branche amont n’est configuré.",
  "tree.gitSyncDirtyError": "Des modifications non validées bloquent cette opération. Validez-les ou annulez-les d’abord dans le panneau Git.",
  "tree.gitSyncFailed": "Impossible de terminer la synchronisation. Vérifiez votre connexion réseau ou ouvrez le panneau Git.",
  "settings.chatPromptSuggestions": "Suggestions de messages",
  "settings.chatPromptSuggestionsHint": "Afficher des suggestions pour votre prochain message dans Claude Code. Les modifications de la génération des suggestions prennent effet au prochain démarrage de Claude Code.",
  "chat.promptSuggestionHint": "Tab pour insérer",
  "plugins.uploadArchive": "Téléverser une archive…",
  "connect.passwordlessDetected": "Lien d’appairage chiffré de bout en bout sans mot de passe détecté.",
  "remoteClose.title": (host: string) => `Se déconnecter de ${host}`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(agents === 1 ? "1 session d’agent active" : `${agents} sessions d’agent actives`);
    if (terminals > 0) parts.push(terminals === 1 ? "1 terminal actif" : `${terminals} terminaux actifs`);
    return parts.length > 0 ? `${parts.join(" et ")} sur cet hôte.` : "Des sessions actives sont en cours sur cet hôte.";
  },
  "remoteClose.body": "« Arrêter le serveur » arrête le service distant et termine toutes les sessions actives de cet espace de travail. « Laisser actif » ferme uniquement cette fenêtre et conserve vos sessions pour la prochaine connexion.",
  "remoteClose.rememberKeep": "Toujours laisser cet hôte actif en arrière-plan",
  "remoteClose.rememberKeepHint": "La prochaine fois, fermer cette fenêtre sans confirmation tout en conservant le serveur distant.",
  "remoteClose.stopServer": "Arrêter le serveur",
  "remoteClose.keepRunning": "Laisser actif",
  "conn.sshServerStopped": "Le serveur distant s’est arrêté (l’hôte a peut-être redémarré).",
  "conn.restartServer": "Redémarrer le serveur et reconnecter",
};

export default fr;
