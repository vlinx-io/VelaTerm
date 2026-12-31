//! Russian dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.
//! Russian nouns use three number-dependent forms (1, 2–4, and 5+), selected by the plural() helper.

import type en from "./en";
import assist from "../assist/ru.ts";

/** Select one of the Russian plural forms [1, 2–4, 5+] using ones and tens digit rules. */
function plural(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

const ru: typeof en = {
  "panel.turnStats": "Статистика хода",
  "panel.fileCount": (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "файл" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "файла" : "файлов"}`,
  "panel.showChangedFiles": "Показать файлы, изменённые за этот ход",
  "panel.noFilesChanged": "За этот ход файлы не редактировались.",
  "panel.shellEditsNotListed": "Изменения, сделанные командами оболочки, в список не попадают.",
  "panel.usageShowScope": (scope: string) => `Показать ${scope}`,
  "panel.usageHideScope": (scope: string) => `Скрыть ${scope}`,
  "panel.droid.sessionTitle": "Использование сессии",
  "panel.droid.credits": "кредиты",
  "panel.droid.tokens": "токены",
  "panel.droid.note": "Кредиты Factory и токены этого разговора, включая субагентов. Разговоры на ваших собственных (BYOK) моделях записывают 0 кредитов; токены всё равно учитываются.",
  "panel.droid.waiting": "Появится после первого ответа",
  "panel.amp.sessionTitle": "Расходы сессии",
  "panel.amp.cost": "стоимость",
  "panel.amp.tokens": "токены",
  "panel.amp.requests": "запросы",
  "panel.amp.costNote": "Учитывается только то, что выставила сама Amp; использование через привязанную подписку или ваш API-ключ не включено.",
  "panel.amp.waiting": "Появится после первого ответа",
  "translation.swap": "Поменять языки местами",
  "translation.openai": "Совместимый с OpenAI",
  "translation.bing": "Bing Переводчик (без ключа API)",
  "translation.bingHint": "Бесплатный перевод с помощью Bing. Ключ API и учётная запись Microsoft не требуются.",
  "translation.google": "Google Переводчик (без ключа API)",
  "translation.googleHint": "Бесплатный перевод с помощью Google. Ключ API и аккаунт Google не требуются.",
  "translation.rateLimited": "Слишком много запросов на перевод. Повторите попытку позже.",
  "translation.saved": "Настройки сохранены.",

  "translation.title": "Перевод",
  "translation.enable": "Включить перевод",
  "translation.visibility": "Элементы управления переводом появляются в диалогах только при включении этой функции.",
  "translation.defaultEnabled": "Включать перевод по умолчанию",
  "translation.defaultEnabledHint": "Применяется к диалогам без сохранённых настроек перевода. Изменения сохраняются автоматически.",
  "translation.conversationKinds": "Типы агентов для диалогов",
  "translation.conversationKindsHint": "Элементы управления переводом и автоматический перевод доступны только в диалогах с агентами выбранных типов. Изменения сохраняются автоматически.",
  "translation.chooseConversationKinds": "Выберите типы агентов",
  "translation.allConversationKinds": "Все типы агентов",
  "translation.kindSaveFailed": "Не удалось сохранить типы агентов. Ваш выбор ещё не сохранён.",
  "translation.noConversationKinds": "Типы агентов не выбраны. Параметры перевода скрыты во всех диалогах.",
  "translation.engine": "Средство перевода",
  "translation.api": "API-сервис",
  "translation.service": "Сохранённый сервис",
  "translation.newService": "Добавить сервис",
  "translation.editService": "Изменить сервис",
  "translation.name": "Название сервиса",
  "translation.protocol": "Протокол",
  "translation.apiKey": "Ключ API",
  "translation.copyKey": "Копировать ключ API",
  "translation.keyCopied": "Ключ API скопирован",
  "translation.showKey": "Показать ключ API",
  "translation.hideKey": "Скрыть ключ API",
  "translation.keyConfigured": "Ключ API настроен",
  "translation.keyNotConfigured": "Ключ API не настроен",
  "translation.deleteServiceConfirm": "Удалить этот сервис и его сохранённый ключ API?",
  "translation.saveConfig": "Сохранить настройки",
  "translation.test": "Проверить подключение",
  "translation.testHint": "Переводит английский пример «Connection test.» на немецкий с сохранёнными настройками.",
  "translation.testSuccess": "Подключение проверено успешно.",
  "translation.hostOnly": "Настройте сервисы перевода в настольном приложении на хосте.",
  "translation.configure": "Настройте перевод в настройках.",
  "translation.languages": "Языки перевода",
  "translation.moreSettings": "Дополнительные настройки",
  "translation.source": "Исходный язык",
 "translation.target": "Язык перевода",
  "translation.chooseTarget": "Перед переводом выберите язык перевода.",
  "translation.auto": "Определять автоматически",
  "translation.outgoing": "Переводить перед отправкой",
  "translation.replies": "Переводить ответы",
  "translation.replySource": "Исходный язык ответов",
  "translation.replyTarget": "Язык перевода ответов",
  "translation.replyDisplay": "Отображение ответов",
  "translation.original": "Оригинал",
  "translation.translation": "Перевод",
  "translation.both": "Оба текста",
  "translation.immersive": "Построчное сопоставление",
  "translation.copyBoth": "Копировать оригинал и перевод",
  "translation.copyTranslation": "Копировать перевод",
  "translation.copiedBoth": "Оригинал и перевод скопированы",
  "translation.copiedTranslation": "Перевод скопирован",
  "translation.duration": (time: string) => `Время перевода: ${time}`,
  "translation.translating": "Перевод…",
  "translation.failed": "Не удалось перевести. Сообщение не отправлено.",
  "translation.canceled": "Перевод отменён. Сообщение не отправлено.",
  "translation.cancel": "Отменить перевод",
  "translation.retry": "Повторить перевод",
  "translation.sendOriginal": "Отправить оригинал",
  "translation.sent": "Отправленный перевод",
  "translation.showSent": "Показать отправленный перевод",
  "translation.hideSent": "Скрыть отправленный перевод",
  "translation.stale": "Этот перевод относится к предыдущему тексту, языкам или настройкам средства перевода.",
  "translation.unavailable": "Перевод недоступен. Проверьте выбранного агента или сервис.",
  "translation.invalid": "Проверьте настройки перевода и выбранные языки.",
  "translation.structure": "Перевод не сохранил структуру сообщения. Повторите попытку.",
  "translation.network": "Сервис перевода недоступен. Повторите попытку.",
  "translation.paymentRequired": "Для использования сервиса перевода требуется оплата (HTTP 402). Проверьте баланс или статус оплаты в аккаунте API.",

  "tree.orchestrationMenu": "Сессия оркестрации",
  "tree.orchestrationInfo": "Сведения об оркестрации",
  "tree.newPlanExecuteSession": "Новая сессия оркестрации…",
  "tree.bindPlanExecuteWorkflow": "Назначить сессией оркестрации…",
  "tree.bindAsExecutorWorkflow": "Назначить сессией выполнения…",
  "tree.bindPlanExecuteSelected": "Назначить выбранные для оркестрации…",
  "tree.bindAsExecutorsSelected": "Назначить выбранные сессиями выполнения…",
  "bindPlanExecute.title": "Привязка процесса оркестрации",
  "bindPlanExecute.intro": "Назначьте существующий диалог командной сессией и при необходимости привяжите существующие диалоги как сессии выполнения.",
  "bindPlanExecute.planSessionLabel": "Командная сессия",
  "bindPlanExecute.planPlaceholder": "Выберите командную сессию…",
  "bindPlanExecute.planSessionHint": "Выберите сессию в режиме беседы, которая будет руководить оркестрацией и получать отчёты о выполнении.",
  "bindPlanExecute.execSessionsLabel": "Сессии выполнения",
  "bindPlanExecute.execPlaceholder": "Не выбраны (создать при отправке задачи)",
  "bindPlanExecute.execSummary": (n: number) => `Выбрано сессий выполнения: ${n}`,
  "bindPlanExecute.execHintNone": "Оставьте пустым, чтобы сессии выполнения создавались автоматически при постановке задач командной сессией.",
  "bindPlanExecute.execHintSingle": "Выбранная сессия выполнения будет напрямую использоваться для одной задачи.",
  "bindPlanExecute.execHintMultiple": (n: number) => `Выбранные сессии выполнения (${n}) будут привязаны как параллельные задачи под управлением этой командной сессии.`,
  "bindPlanExecute.execHintExtend": (n: number) => `Выберите не менее одной сессии выполнения для добавления в активную оркестрацию (сейчас доступно ещё до ${n} параллельных мест; завершённые задачи освобождают слоты).`,
  "bindPlanExecute.execLimitError": (n: number) => `Одновременно может быть активно не более ${n} сессий выполнения.`,
  "bindPlanExecute.tagChild": "Дочерняя",
  "bindPlanExecute.tagExtendable": "Добавить исполнителей",
  "bindPlanExecute.tagInWorkflow": "В активной оркестрации",
  "bindPlanExecute.tagNotChat": "Не режим беседы",
  "bindPlanExecute.tagUnsupported": "Агент не поддерживается",
  "bindPlanExecute.reparentLabel": "Переместить сессии выполнения внутрь командной сессии",
  "bindPlanExecute.reparentHint": "Размещает выбранные сессии выполнения из того же проекта как прямые дочерние узлы командной сессии в боковом дереве.",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `У этой командной сессии уже есть активная оркестрация (активных задач: ${tasks}, параллельно можно добавить ещё до ${remaining}).`,
  "bindPlanExecute.lockedReviewEnabled": "Для этой оркестрации независимая проверка включена и зафиксирована.",
  "bindPlanExecute.lockedReviewDisabled": "Для этой оркестрации независимая проверка отключена и зафиксирована.",
  "bindPlanExecute.lockedReviewLegacy": "Эта оркестрация использует прежний протокол командования и проверки.",
  "bindPlanExecute.promptLabel": "Задача или дополнительные указания (необязательно)",
  "bindPlanExecute.promptHint": "Необязательно. Оставьте пустым, чтобы продолжить работу с учётом текущего контекста командной сессии.",
  "bindPlanExecute.submit": "Привязать оркестрацию",
  "bindPlanExecute.submitExtend": "Добавить сессии выполнения",
  "bindPlanExecute.binding": "Привязка…",
  "bindPlanExecute.footerHint": "Существующие диалоги останутся без изменений и получат инструкции протокола оркестрации.",
  "bindPlanExecute.plannerRequired": "Выберите подходящую командную сессию.",
  "bindPlanExecute.extendExecRequired": "Выберите не менее одной сессии выполнения для добавления в активную оркестрацию.",
  "bindPlanExecute.deliveryBlocked": "Оркестрация сохранена, но уведомить командную сессию не удалось. Повторите отправку.",
  "orchInfo.title": "Сведения об оркестрации",
  "orchInfo.intro": "Просмотр командной сессии, сессии проверки и сессий выполнения в этой оркестрации.",
  "orchInfo.refresh": "Обновить",
  "orchInfo.loading": "Загрузка сведений об оркестрации…",
  "orchInfo.loadFailed": "Не удалось загрузить сведения об оркестрации. Повторите попытку.",
  "orchInfo.empty": "Эта сессия не относится ни к одному процессу оркестрации.",
  "orchInfo.workflowsLabel": "Процессы оркестрации",
  "orchInfo.workflowTab": (n: number) => `Процесс №${n}`,
  "orchInfo.workflowId": "ID процесса",
  "orchInfo.copyWorkflowId": "Копировать ID процесса",
  "orchInfo.copySessionId": "Копировать ID сессии",
  "orchInfo.round": (n: number) => `Раунд ${n}`,
  "orchInfo.currentSession": "Текущая",
  "orchInfo.archived": "В архиве",
  "orchInfo.sessionMissing": "Сессия больше недоступна.",
  "orchInfo.queuedCount": (n: number) => `${n} в очереди`,
  "orchInfo.worktreeLabel": (name: string) => `Worktree: ${name}`,
  "orchInfo.plannerRole": "Командная сессия",
  "orchInfo.reviewerRole": "Сессия проверки",
  "orchInfo.executorsRole": "Сессии выполнения",
  "orchInfo.ownerRole": "Инициирующая сессия",
  "orchInfo.executorCount": (n: number) => `Всего: ${n}`,
  "orchInfo.reviewerPending": "Ещё не создана. Создаётся автоматически при отправке отчёта о выполнении.",
  "orchInfo.reviewerDisabled": "Независимая проверка отключена для этой оркестрации.",
  "orchInfo.reviewerLegacy": "Устаревший режим: проверку выполняет командная сессия.",
  "orchInfo.executorPending": "Ещё не создана. Создаётся автоматически при постановке задачи командной сессией.",
  "orchInfo.taskLabel": "Задача",
  "orchInfo.summaryLabel": "Сводка",
  "orchInfo.footerHint": "Откройте любую активную сессию выше, чтобы перейти к её диалогу.",
  "orchInfo.state.planning": "Планирование",
  "orchInfo.state.executing": "Выполнение",
  "orchInfo.state.reported": "Отчёт отправлен",
  "orchInfo.state.reviewing": "Проверка",
  "orchInfo.state.summarizing": "Подведение итогов",
  "orchInfo.state.awaitingConfirmation": "Ожидает подтверждения",
  "orchInfo.state.blocked": "Заблокирован",
  "orchInfo.state.completed": "Завершён",
  "orchInfo.state.stopped": "Остановлен",
  "orchInfo.reviewMode.enabled": "Независимая проверка включена",
  "orchInfo.reviewMode.disabled": "Независимая проверка отключена",
  "orchInfo.reviewMode.legacy": "Устаревший режим командования и проверки",
  "orchInfo.reviewStatus.pending": "Ожидает проверки",
  "orchInfo.reviewStatus.passed": "Проверка пройдена",
  "orchInfo.reviewStatus.changesRequested": "Требуются правки",
  "orchInfo.reviewStatus.blocked": "Проверка заблокирована",
  "orchInfo.worktree.shared": "Общий worktree",
  "orchInfo.worktree.each": "Отдельные worktree",
  "launch.splitTasks": "Автоматически разделить на несколько задач",
  "launch.splitTasksHint": "Командная сессия предложит независимые задачи. Перед запуском проверьте инструкции, агентов, модели и глубину рассуждений.",
  "launch.splitReview": "Проверка задач для выполнения",
  "launch.splitReviewHint": "Командная сессия координирует все задачи. Независимая проверка определяется настройками оркестрации. Исполнение начинается после вашего подтверждения.",
  "launch.splitConfirmed": "Эти задачи уже подтверждены.",
  "launch.splitClosed": "Это предложение больше не ожидает подтверждения.",
  "launch.splitRetry": "Повторить отправку недоставленных сообщений",
  "launch.splitSharedDirectory": "Все сессии выполнения используют рабочий каталог командной сессии и её рабочее дерево, если оно включено.",
  "launch.createIn": "Создать в",
  "launch.workingDirectory": "Путь к рабочему каталогу",
  "launch.createAndStart": "Создать и запустить",
  "launch.planExecuteTaskHint": "Опишите задачу, требования и критерии приёмки для командной сессии.",
  "launch.planExecuteResult": "Сначала запускается командная сессия. Когда план готов, она создаёт сессию выполнения.",
  "launch.planExecuteWorktreeHint": "Новые рабочие деревья создаются из текущего коммита без незакоммиченных изменений. Если создать дерево не удалось, соответствующая сессия не запускается.",
  "launch.workflowDirectorySharedHint": "Все сессии оркестрации используют общий новый каталог и ветку.",
  "launch.workflowDirectoryEachHint": "Командная сессия и каждая сессия выполнения получают собственное рабочее дерево и отдельную ветку.",
  "launch.legacyPlanTitle": "Командование и проверка",
  "launch.planTitle": "Командование",
  "launch.reviewTitle": "Проверка",
  "launch.reviewEnabled": "Включить независимую проверку",
  "launch.reviewEnabledHint": "Отдельный проверяющий изучает отчёты и запрашивает исправления. Командная сессия отслеживает ход работы и подводит итоги.",
  "launch.reviewDisabledHint": "Отчёты об исполнении направляются напрямую в командную сессию для подведения итогов. Независимая проверка не проводится.",
  "chat.origin.review": "Проверка",
  "launch.execTitle": "Выполнение",
  "launch.legacyPlanExecuteIntro": "Отдельная командная сессия руководит выполнением, проверяет результат и запрашивает исправления.",
  "launch.planExecuteIntro": "Командная сессия организует работу и подводит итоги. Независимую проверку можно включить по желанию.",
  "chat.origin.plan": "Командование",
  "chat.origin.exec": "Выполнение",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "Вызывающие символы",
  "knowledge.callees": "Вызываемые символы",
  "knowledge.explore": "Исследование кода",
  "knowledge.exploreHint": "Опишите функцию или последовательность вызовов либо укажите файл или символ…",
  "knowledge.impact": "Анализ влияния",
  "knowledge.path": "Путь вызовов",
  "knowledge.target": "Найти целевой символ…",
  "knowledge.depth": "Глубина обхода",
  "knowledge.noPath": "В индексе не найден направленный путь вызовов.",
  "knowledge.watching": "Автосинхронизация включена",
  "knowledge.onDemand": "Синхронизация перед запросами",
  "knowledge.overview": "Обзор",
  "knowledge.uncertain": "Предполагаемая связь",
  "knowledge.kind": "Тип символа",
  "knowledge.language": "Язык",
  "knowledge.results": "Результаты",
  "knowledge.resultLarge": "Результат слишком велик для отображения. Сузьте запрос или уменьшите глубину обхода.",
  "knowledge.queryFailed": "Запрос кода завершился ошибкой. Повторите запрос или синхронизируйте индекс.",
  "knowledge.liveHelp": "Изменения файлов синхронизируются, пока работает процесс запросов. После его завершения из-за простоя следующий запрос сначала учтёт накопленные изменения.",
  "knowledge.startHelp": "Включите индексацию для поиска кода, отслеживания вызовов и анализа влияния изменений. Анализ выполняется на сервере без модели ИИ.",
  "knowledge.title": "Граф кода",
  "knowledge.intro": "Изучайте связи в коде и связывайте их с сохранёнными проектными решениями.",
  "knowledge.setup": "Установите CodeGraph на этом сервере, чтобы включить индексацию проектов.",
  "knowledge.downloadNotice": "Проверенная среда выполнения CodeGraph будет загружена с GitHub. Индексация выполняется на этом компьютере; телеметрия и проверка обновлений отключены.",
  "knowledge.install": "Скачать CodeGraph",
  "knowledge.installing": "Загрузка и установка…",
  "knowledge.directory": "Рабочий каталог",
  "knowledge.enable": "Включить индексацию",
  "knowledge.disable": "Отключить индексацию",
  "knowledge.sync": "Синхронизировать",
  "knowledge.ready": "Готово",
  "knowledge.disabled": "Отключено",
  "knowledge.indexing": "Индексация…",
  "knowledge.syncing": "Синхронизация…",
  "knowledge.failed": "Ошибка",
  "knowledge.symbols": "Символы",
  "knowledge.files": "Файлы",
  "knowledge.edges": "Связи",
  "knowledge.search": "Поиск символов или путей к файлам…",
  "knowledge.searchButton": "Найти",
  "knowledge.noResults": "Подходящих символов нет.",
  "knowledge.selectSymbol": "Выберите символ, чтобы увидеть исходный код, связи и связанные статьи базы знаний.",
  "knowledge.source": "Исходный код",
  "knowledge.incoming": "Входящие связи",
  "knowledge.outgoing": "Исходящие связи",
  "knowledge.noEdges": "В индексе нет связей.",
  "knowledge.analysisNote": "Связи получены статическим анализом и могут быть неполными или неточными.",
  "knowledge.changed": "Файл изменился во время запроса. Повторите синхронизацию, прежде чем использовать номера строк или подтверждать проверку.",
  "knowledge.truncated": "Объём отображаемых данных ограничен. Некоторые связи или строки кода пропущены.",
  "knowledge.linkMemory": "Связать со статьёй",
  "knowledge.chooseMemory": "Выберите статью базы знаний",
  "knowledge.noLinks": "Связей с кодом пока нет. Статью можно связать с кодом в представлении символа.",
  "knowledge.inspect": "Проверить код и статью",
  "knowledge.unlink": "Удалить связь",
  "knowledge.codeReferences": "Ссылки на код",
  "knowledge.refresh": "Обновить",
  "knowledge.current": "Без изменений",
  "knowledge.review": "Требуется проверка",
  "knowledge.unavailable": "Недоступно",
  "knowledge.reviewHelp": "Сопоставьте эту статью с показанным кодом. Подтверждение сохраняет текущую версию файла, не изменяя текст статьи.",
  "knowledge.confirmReview": "Подтвердить проверку",
  "knowledge.agentHint": "Агенты могут выполнять vkb search \"тема\" в этом каталоге. Запросы синхронизируют включённые индексы и возвращают код и статьи базы знаний отдельно.",
  "knowledge.busy": "Выполняется индексация. Можно закрыть эту страницу или отключить индексацию, чтобы остановить задачу.",
  "knowledge.disabledHelp": "Включите индексацию этого каталога для запросов к коду. При отключении индекс и связи со статьями сохраняются.",
  "knowledge.conflict": "Код или статья изменились. Загрузите их заново перед сохранением связи.",
  "knowledge.symbolMissing": "Символ или исходный код больше недоступны. Синхронизируйте индекс и повторите поиск.",
  "knowledge.directoryMissing": "Рабочий каталог отсутствует или изменился. Проверьте пути проекта и сеанса.",
  "knowledge.partial": "Индекс неполон. Повторите синхронизацию и проверьте доступность исходных файлов для чтения.",
  "knowledge.interrupted": "Предыдущая задача была прервана. Запустите синхронизацию для повторной попытки.",
  "knowledge.checksum": "Контрольная сумма загрузки не совпала. Среда выполнения не установлена.",
  "knowledge.downloadFailed": "Не удалось скачать CodeGraph. Проверьте подключение сервера к GitHub и повторите попытку.",
  "knowledge.timeout": "Время индексации истекло. Проверьте размер репозитория и повторите попытку.",
  "knowledge.error": "Операция не выполнена. Проверьте доступ сервера к каталогам и среду выполнения, затем повторите попытку.",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "Проекты и сеансы",
  "memory.up": "На уровень выше",
  "memory.manualGroup": "Создано вручную",
  "memory.legacyGroup": "Ранее объединённые записи",
  "memory.unknownProject": "Исходный проект неизвестен",
  "nb.addLink": "Вставить ссылку",
  "nb.attach": "Прикрепить файл",
  "nb.browse": "Обзор",
  "nb.chooseNote": "Начните с заметки",
  "nb.closeHint": "Убрать эту базу знаний из списка. Файлы останутся на диске.",
  "nb.closeVault": "Закрыть базу знаний",
  "nb.conflict": "Файл изменён вне этого редактора. Ваш черновик сохранён. Загрузите файл заново или сохраните черновик как новую заметку.",
  "nb.copyTo": "Копировать в локальную базу знаний",
  "nb.createVault": "Создать базу знаний",
  "nb.destination": "Путь назначения",
  "nb.download": "Скачать",
  "nb.downloadHint": "Скачайте вложение, чтобы открыть его в другом приложении.",
  "nb.empty": "Откройте папку или создайте базу знаний, чтобы начать писать.",
  "nb.emptyImport": "Не выбраны файлы, доступные для импорта.",
  "nb.emptyNotes": "Заметки сохраняются в формате Markdown.",
  "nb.emptyOutline": "Здесь появятся заголовки документа.",
  "nb.emptyTrash": "Корзина пуста.",
  "nb.error": "Не удалось получить доступ к базе знаний. Проверьте подключение и папку, затем повторите попытку.",
  "nb.exists": "Такой файл или папка уже существует. Выберите другое имя или папку.",
  "nb.favorites": "Избранное",
  "nb.files": "Файлы",
  "nb.folder": "Папка",
  "nb.generatedHint": "Знания, собранные из ваших сеансов, вместе с источниками и историей изменений.",
  "nb.homeHint": "Просматривайте базу знаний сеансов и локальные базы знаний.",
  "nb.homeSearch": "Поиск по знаниям сеансов и локальным заметкам…",
  "nb.layout": "Вид",
  "nb.layoutCards": "Карточки",
  "nb.layoutList": "Список",
  "nb.loadMore": "Загрузить ещё",
  "nb.import": "Импорт",
  "nb.importFiles": "Выбрать файлы",
  "nb.importFolder": "Выбрать папку",
  "nb.importHint": "Файлы копируются в выбранную папку. Существующие файлы не перезаписываются, а скрытые папки настроек пропускаются.",
  "nb.imported": "Импортировано",
  "nb.imports": "История импорта",
  "nb.importsEmpty": "Импорта пока не было.",
  "nb.importRoot": "Корень базы знаний",
  "nb.importBusy": "Для этой базы знаний импорт уже выполняется.",
  "nb.importDelete": "Удалить запись",
  "nb.importDeleteConfirm": "Удалить эту запись об импорте? Уже импортированные файлы останутся.",
  "nb.importDone": "Импорт завершён",
  "nb.importDuration": (seconds: string) => `${seconds} с`,
  "nb.importFailed": "Не удалось выполнить импорт",
  "nb.importFilePending": "Не импортировано",
  "nb.importHideFiles": "Скрыть файлы",
  "nb.importInterruptedHint": "Импорт остановился до завершения.",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total} файлов`,
  "nb.importShowFiles": (count: string) => `Файлы (${count})`,
  "nb.importSkipHidden": "Скрытый файл или папка",
  "nb.importStatusCancelled": "Отменён",
  "nb.importStatusCompleted": "Завершён",
  "nb.importStatusFailed": "Ошибка",
  "nb.importStatusInterrupted": "Прерван",
  "nb.importStatusRunning": "Импорт",
  "nb.incomplete": "Не удалось завершить операцию. Проверьте файлы и повторите попытку.",
  "nb.info": "Сведения о заметке",
  "nb.invalid": "Недопустимое имя или путь.",
  "nb.links": "Исходящие ссылки",
  "nb.local": "Локальные файлы",
  "nb.localVaults": "Локальные базы знаний",
  "nb.move": "Переименовать или переместить",
  "nb.moveHint": "Укажите путь относительно корня базы знаний. При перемещении файла или папки существующие ссылки в заметках обновляются.",
  "nb.name": "Имя",
  "nb.newFolder": "Новая папка",
  "nb.newNote": "Новая заметка",
  "nb.noLinks": "Связанных заметок пока нет.",
  "nb.tags": "Теги",
  "nb.notes": "Заметки",
  "nb.openVault": "Открыть базу знаний",
  "nb.outline": "Структура",
  "nb.quickOpen": "Быстрое открытие",
  "nb.readOnly": "Этот файл нельзя редактировать как заметку Markdown в кодировке UTF-8.",
  "nb.recent": "Недавние заметки",
  "nb.restore": "Восстановить",
  "nb.reload": "Загрузить с диска",
  "nb.root": "Путь к папке",
  "nb.rootHint": "Выберите папку на подключённом компьютере. Существующие файлы Markdown и вложения останутся на своих местах.",
  "nb.saveCopy": "Сохранить как новую заметку",
  "nb.saved": "Сохранено на диске",
  "nb.saving": "Сохранение…",
  "nb.search": "Поиск заметок…",
  "nb.searchAllVaults": "Все базы знаний",
  "nb.searchCount": (count: string) => `${count} результатов`,
  "nb.searchEmpty": "Нет заметок, соответствующих этому запросу.",
  "nb.searchEmptyAll": "Ничего не найдено по этому запросу.",
  "nb.searchFuzzy": "Точных совпадений нет. Показаны приблизительные результаты.",
  "nb.searchLine": (line: string) => `Строка ${line}`,
  "nb.searchMatches": (count: string) => `${count} совпадений`,
  "nb.searchMore": "Показаны только первые результаты. Уточните запрос, чтобы увидеть остальные.",
  "nb.searchRelated": "Связанные заметки",
  "nb.searchResults": "Результаты поиска",
  "nb.searchScope": "Область поиска",
  "nb.searchThisVault": "Эта база знаний",
  "nb.skipped": "Пропущено",
  "nb.split": "Раздельный вид",
  "nb.tooLarge": "Файл или выбранные данные превышают ограничения базы знаний.",
  "nb.trash": "Корзина",
  "nb.trashHint": "Переместить этот элемент в корзину базы знаний. Позже его можно будет восстановить.",
  "nb.unsaved": "Несохранённые изменения",
  "nb.vaults": "Базы знаний",
  "nb.view": "Режим просмотра",
  "nb.welcome": "Ваши базы знаний",
  "nb.welcomeText": "Записывайте мысли, связывайте идеи и храните заметки в обычных локальных файлах. Откройте существующую папку Markdown или импортируйте документы в новую базу знаний.",
  "memory.globalMemory": "База знаний сеансов",
  "memory.collections": "Архивные сессии",
  "memory.collectionConversation": "Диалог",
  "memory.collectionEmptyEntries": "В этом диалоге пока нет статей базы знаний.",
  "memory.collapseAllProjects": "Свернуть все проекты",
  "memory.expandAllProjects": "Развернуть все проекты",
  "memory.title": "База знаний",
  "memory.add": "Добавить в базу знаний",
  "memory.intro": "Упорядочивайте знания по проектам и сеансам. Сохранённые статьи не зависят от изменений источников и доступны для ручного редактирования.",
  "memory.entries": "Статьи базы знаний",
  "memory.emptyJobs": "История обработки пока пуста.",
  "memory.jobs": "История обработки",
  "memory.empty": "Подходящих статей нет. Создайте статьи из сеанса или добавьте статью вручную.",
  "memory.emptyDetail": "Выберите статью, чтобы прочитать её и просмотреть связи и источники.",
  "memory.new": "Новая статья",
  "memory.titleField": "Заголовок",
  "memory.summary": "Краткое описание",
  "memory.content": "Содержимое (Markdown)",
  "memory.tags": "Метки (через запятую)",
  "memory.related": "Связанные статьи",
  "memory.sources": "Источники",
  "memory.history": "История версий",
  "memory.restore": "Восстановить эту версию",
  "memory.restoreConfirm": "Восстановить эту редакцию как новую версию? Текущая версия останется в истории.",
  "memory.deleteConfirm": "Удалить эту статью и историю её версий? Исходные сеансы сохранятся.",
  "memory.groupDeleteConfirm": (count: string) => `Удалить все статьи базы знаний этой группы (${count} шт.)? Сам проект или сеанс сохранится.`,
  "memory.export": "Экспорт в Markdown",
  "memory.selectAgent": "Агент",
  "memory.model": "Модель (необязательно)",
  "memory.modelHint": "Оставьте поле пустым, чтобы использовать модель из настроек агента.",
  "memory.compile": "Упорядочить и сохранить",
  "memory.compileHelp": "Выбранный агент обработает этот сеанс. Повторное создание заменит ранее созданные для этого сеанса записи, включая ручные правки. Текст сеанса будет отправлен модели через настроенного агента.",
  "memory.unavailable": "Не установлен или не настроен",
  "memory.allTags": "Все метки",
  "memory.updated": "Недавно обновлённые",
  "memory.titleSort": "По заголовку",
  "memory.sourceNote": "Этот снимок сохраняет текст беседы, использованный при обработке, даже после удаления исходного сеанса.",
  "memory.noKnowledge": "Знания для повторного использования не найдены. Ранее созданные записи этого сеанса удалены.",
  "memory.queued": "Ожидает запуска",
  "memory.cancelling": "Отмена",
  "memory.schedulingHint": "Разные сеансы можно обрабатывать параллельно. Повторная отправка отменяет незавершённую задачу этого сеанса и заменяет её новой.",
  "memory.waitingHint": "Эта задача запустится автоматически после остановки предыдущей задачи этого сеанса.",
  "memory.running": "Выполняется",
  "memory.completed": "Завершено",
  "memory.failed": "Ошибка",
  "memory.cancelled": "Отменено",
  "memory.extract": "Извлечение тем",
  "memory.merge": "Объединение знаний",
  "memory.commit": "Сохранение статей",
  "memory.done": "Сохранено",
  "memory.closeHint": "Во время обработки окно можно закрыть. Следить за ходом работы можно в истории обработки.",
  "memory.conflict": "Статья изменилась во время операции. Загрузите её заново и повторите попытку. Ваши изменения не сохранены.",
  "memory.duplicate": "Статья с таким заголовком уже существует. Откройте её, чтобы объединить содержимое.",
  "memory.notFound": "Эта статья, источник или задача больше не существует.",
  "memory.noTranscript": "Для этого сеанса нет доступной для чтения беседы.",
  "memory.agentUnavailable": "Выбранный агент недоступен. Проверьте путь к его исполняемому файлу в настройках.",
  "memory.invalid": "Некоторые поля или ссылки недействительны. Проверьте заголовок, содержимое и связанные статьи.",
  "memory.processFailed": "Агент не смог завершить обработку. Проверьте авторизацию, модель и настройки CLI, затем повторите попытку.",
  "memory.timeout": "Время ожидания агента истекло. Выберите доступную модель или более короткую беседу и повторите попытку.",
  "memory.interrupted": "Обработка прервана. Её можно повторить, используя сохранённый снимок источника.",
  "memory.tooLarge": "Источник, контекст или ответ превышает допустимый размер. Содержимое не обрезано и не сохранено.",
  "memory.invalidOutput": "Агент вернул неверные структурированные данные. Ничего не сохранено. Повторите попытку или выберите другого агента.",
  "memory.loadError": "Не удалось загрузить базу знаний. Проверьте соединение и повторите попытку.",
  "memory.unsaved": "Отменить несохранённые изменения?",
  "memory.source": "Снимок источника",

  // ── Common ──
  "common.cancel": "Отмена", // Cancel
  "common.confirm": "ОК", // OK
  "common.delete": "Удалить", // Delete
  "common.save": "Сохранить", // Save
  "common.create": "Создать", // Create
  "common.close": "Закрыть", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "Копировать в формате Markdown",
  "chat.copyEntireMessage": "Копировать всё сообщение",
  "chat.quoteSelection": "Цитировать в ответе",
  "chat.imageViewOriginal": "Открыть исходное изображение",
  "chat.imageCopy": "Копировать изображение",
  "chat.imageSave": "Сохранить изображение",
  "chat.imageActionFailed": "Не удалось выполнить операцию с изображением. Повторите попытку.",
  "chat.openInVelaTerm": "Открыть в VelaTerm",
  "chat.openWithDefaultApp": "Открыть в приложении по умолчанию",
  "chat.openWithDefaultAppFailed": "Не удалось открыть этот файл в приложении по умолчанию.",
  "clipboard.unresponsive":
    "Приложение — источник содержимого буфера обмена не отвечает, поэтому вставка не выполнена. Повторите попытку чуть позже.",
  "service.restartedNotice":
    "Фоновая служба неожиданно перезапустилась, поэтому ранее запущенные сессии были остановлены.",
  "common.copy": "Копировать", // Copy
  "common.cut": "Вырезать", // Cut
  "common.paste": "Вставить", // Paste
  "common.selectAll": "Выделить все", // Select All
  "common.copied": "Скопировано", // Copied
  "common.copyFailed": "Не удалось скопировать. Повторите попытку.",
  "chat.sync.connecting": "Подключение к хосту…",
  "chat.sync.loading": "Синхронизация переписки…",
  "chat.sync.slow": "Ожидание ответа хоста",
  "chat.sync.retryingIn": (seconds: number) => `Повтор через ${seconds} с…`,
  "chat.sync.failed": "Не удалось синхронизировать. Загруженные сообщения по-прежнему доступны.",
  "chat.sync.history": "Загрузить более ранние сообщения",
  "chat.rail.title": "Ваши сообщения",
  "chat.rail.imageMessage": "Сообщение с изображением",
  "chat.rail.emptyMessage": "Пустое сообщение",
  "chat.rail.loading": "Загрузка предыдущих сообщений…",
  "chat.rail.unavailable": "Это сообщение больше недоступно.",
  "chat.rail.failed": "Не удалось загрузить сообщение.",
  "chat.submission.updateRequired": "Обновите сервер, прежде чем отправлять сообщения из этого клиента.",
  "chat.submission.sending": "Отправка…",
  "chat.submission.sent": "Отправлено",
  "chat.submission.queued": "В очереди",
  "chat.submission.failed": "Ошибка отправки",
  "chat.submission.unknown": "Доставка не подтверждена",
  "chat.submission.stopPreviousAndRetry": "Остановить предыдущего агента и повторить",
  "chat.submission.check": "Проверить статус",
  "common.retry": "Повторить", // Retry
  "common.experimental": "Экспериментальная функция",
  "common.refresh": "Обновить", // Refresh
  "common.loading": "Загрузка…", // Loading…
  "common.prev": "Назад", // Previous
  "common.next": "Далее", // Next
  "common.on": "Вкл", // On
  "common.off": "Выкл", // Off
  "common.gotIt": "Понятно", // Got it
  "common.rename": "Переименовать", // Rename
  "common.edit": "Изменить", // Edit
  "common.open": "Открыть", // Open
  "common.session": "Сессия", // Session

  // ── Session types and status ──
  "kind.terminal": "Терминал", // Terminal
  "kind.browser": "Браузер", // Browser
  "status.idle": "Простаивает", // Idle
  "status.running": "Выполняется", // Running
  "status.exited": "Завершено", // Exited
  "status.error": "Ошибка", // Error
  "status.working": "В работе", // Working
  "status.asking": "Нужно подтверждение", // Needs confirmation
  "status.waiting": "Просмотрено", // Viewed
  "status.awaitingParent": "Ожидает родительскую сессию", // Waiting for parent session
  "status.awaitingChildren": "Ожидает дочерние сессии", // Waiting for child sessions
  "status.reported": "Отчёт отправлен",
  "status.background": "Выполняются фоновые задачи", // Background tasks running
  "status.unavailable": "Статус недоступен",
  "indicator.unread": "Непрочитано · к просмотру", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `Сборка от ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `Несовпадение версий: фронтенд v${frontend} ≠ бэкенд v${backend} — пересоберите или разверните синхронно.`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `Горячая перезагрузка в ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) => `Как в системе (сейчас: ${resolved})`, // Follow system (currently {resolved})
  "titlebar.themeDark": "Тёмная", // Dark
  "titlebar.themeClassicDark": "Классическая тёмная", // Classic Dark
  "titlebar.themeLight": "Светлая", // Light
  "titlebar.browser": "Встроенный браузер", // Built-in Browser
  "titlebar.remoteAccess": "Удалённый доступ (браузер)", // Remote Access (Browser)
  "titlebar.connectRemote": "Подключиться к удалённому серверу", // Connect to Remote Server
  "titlebar.mirrored": "Зеркало", // Mirrored
  "titlebar.mirroredHint":
    "Зеркалирование включено: вкладки, разделения и активная сессия следуют за хостом. Переключатель находится на хосте.", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `Зеркалят: ${n}`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `Подключено удалённых клиентов: ${n}. Вкладки, разделения и активная сессия общие, менять их может любая сторона.`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "Подключённые клиенты", // Attached clients
  "titlebar.clientUnnamed": "Клиент без имени", // Unnamed client
  "titlebar.clientSince": (time: string) => `с ${time}`, // since {time}
  "titlebar.feedback": "Обратная связь", // Feedback
  "titlebar.share": "Поделиться", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "Файл", // File
  "menubar.terminal": "Терминал", // Terminal
  "menubar.help": "Справка", // Help
  "menubar.newTerminal": "Новый терминал", // New Terminal
  "menubar.visitWebsite": "Открыть сайт", // Visit Website
  "menubar.sendFeedback": "Отправить отзыв", // Send Feedback
  "menubar.clearBadges": "Очистить значки уведомлений", // Clear Notification Badges
  "share.title": "Поделиться VelaTerm", // Share VelaTerm
  "share.subtitle":
    "VelaTerm создаёт небольшая команда. Если вам нравится продукт, поделитесь им с другими. Для нас очень важно, чтобы больше людей узнали о VelaTerm и о нашей команде. Спасибо за поддержку! ❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "Копировать ссылку", // Copy link
  "share.openLinkFailed": "Не удалось открыть эту ссылку. Щёлкните её правой кнопкой, чтобы скопировать адрес.", // Could not open this link…
  "share.copied": "Скопировано!", // Copied!
  "share.wechatMoments": "WeChat Moments",
  "share.weibo": "Weibo",
  "share.xiaohongshu": "Xiaohongshu",
  "share.xiaohongshuAction":
    "Скопировать текст и ссылку и открыть Центр авторов Xiaohongshu",
  "share.wechatQrTitle": "Поделиться в WeChat Moments",
  "share.wechatQrHint":
    "Отсканируйте код в WeChat, откройте ссылку и выберите публикацию в Moments.",
  "share.backToPlatforms": "Вернуться к вариантам публикации",
  "titlebar.appearance": "Внешний вид", // Appearance
  "titlebar.showLeft": "Показать боковую панель", // Show sidebar
  "titlebar.hideLeft": "Скрыть боковую панель", // Hide sidebar
  "titlebar.showRight": "Показать панель информации", // Show info panel
  "titlebar.hideRight": "Скрыть панель информации", // Hide info panel
  "titlebar.searchPlaceholder": "Поиск сессий, истории и базы знаний…",
  "titlebar.searchTitle": (shortcut: string) => `Поиск сессий, истории и базы знаний (${shortcut})`,
  "titlebar.remoteConnectionTitle": "Удалённое подключение", // Remote connection
  "titlebar.remoteHostLabel": "Хост", // Host
  "titlebar.remoteBuildLabel": "Версия", // Version
  "titlebar.remoteMirrorLabel": "Зеркалирование", // Mirroring
  "titlebar.remoteMirrorOn": "Активно", // Active
  "titlebar.remoteMirrorOff": "Выключено", // Off
  "titlebar.copyAddress": "Копировать адрес", // Copy address
  "titlebar.addressCopied": "Скопировано", // Copied
  "titlebar.winMinimize": "Свернуть", // Minimize
  "titlebar.winMaximize": "Развернуть", // Maximize
  "titlebar.winRestore": "Восстановить", // Restore
  "titlebar.winClose": "Закрыть", // Close

  // ── Settings ──
  "settings.title": "Настройки", // Settings
  "settings.catTerminal": "Терминал", // Terminal
  "settings.catBehavior": "Поведение", // Behavior
  "settings.catAgents": "Агенты", // Agents
  "settings.catPlugins": "Плагины",
  "settings.agentDefaultsTitle": "Настройки новых сеансов по умолчанию",
  "settings.referSummaryTitle": "Контекст ссылок на сеансы",
  "settings.referSummaryMode": "Режим контекста",
  "settings.referSummaryFull": "Полная запись",
  "settings.referSummaryFirst": "Сначала резюме",
  "settings.referSummaryAgent": "Агент для резюме",
  "settings.referSummaryHint":
    "По умолчанию vrefer --ask передаёт отвечающему агенту полную запись. Режим «Сначала резюме» сжимает её с помощью выбранных здесь агента, модели и уровня рассуждения; итоговый ответ также получает релевантные фрагменты исходного текста.",
  "settings.permDefault": "По умолчанию", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `Запускается с ${flag}. Пропускает все подтверждения разрешений — используйте с осторожностью.`, // YOLO flag hint
  "settings.permViaEnvHint":
    "Пропускает все подтверждения разрешений через инъекцию конфига (без CLI флага). Применяется при запуске сессии.",
  "settings.permViaAnswerHint":
    "Автоматически одобряет все запросы разрешений в режиме диалога, включая команды, выходящие за пределы рабочей области. Используйте с осторожностью.",
  "settings.catGeneral": "Общие", // General
  "settings.cliLabel": "Команда оболочки",
  "settings.cliInstall": "Установить команду ‘vela’",
  "settings.cliUninstall": "Удалить команду ‘vela’",
  "settings.cliInstalledAt": (path: string) => `Установлена в ${path}`,
  "settings.cliConflict": (path: string) =>
    `В ${path} уже существует другая команда ‘vela’. VelaTerm не будет её перезаписывать.`,
  "settings.cliHint":
    "Добавляет `vela <путь-к-проекту>` в PATH, как команда `code` в VS Code.",
  "settings.agentArgsHint":
    "Аргументы запуска по умолчанию для новых сессий каждого типа агента. Аргументы, заданные для отдельной сессии при создании или редактировании, имеют приоритет. Оставьте пустым, чтобы не использовать.", // Agent default launch args hint
  "settings.agentPathLabel": "Путь к исполняемому файлу (необязательно)", // Executable path (optional)
  "settings.agentPathPlaceholder":
    "напр. ~/.local/bin/claude — пусто = искать в PATH", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "Если задан, сессии этого типа запускаются по этому полному пути вместо поиска команды в PATH. Полезно, когда агент установлен, но отсутствует в PATH оболочки. Заполняется автоматически после успешной установки в один клик, если место установки удалось определить.", // Agent executable path hint
  "settings.agentDefaultView": "Вид по умолчанию", // Default view
  "settings.agentDefaultViewHint":
    "Вид, в котором открываются новые сессии этого агента. Уже созданные сессии сохраняют вид, с которым были созданы.", // Agent default view hint
  "settings.agentShowInMenu": "Показывать в меню +",
  "settings.agentShowInMenuHint":
    "Отображать этого агента в меню создания сессии на боковой панели. При скрытии существующие сессии остаются видимыми и продолжают работать.",
  "envVars.label": "Переменные окружения (необязательно)",
  "envVars.keyPlaceholder": "ИМЯ_ПЕРЕМЕННОЙ",
  "envVars.valuePlaceholder": "Значение (пусто — сбросить)",
  "envVars.add": "Добавить переменную",
  "envVars.remove": "Удалить переменную",
  "envVars.hint":
    "Применяются при запуске агента или сессии (например, ANTHROPIC_BASE_URL или OPENAI_BASE_URL для локального AI-шлюза). Пустое значение удаляет унаследованную переменную из оболочки.",
  "envVars.invalidKey": (k: string) => `Недопустимое имя переменной: ${k}`,
  "envVars.protectedKey": (k: string) => `Переменная ${k} управляется VelaTerm и не может быть переопределена.`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "Диалоги DeepSeek работают через OpenCode. Укажите здесь адрес и ключ API, чтобы все диалоги использовали одни и те же учётные данные.",
  "settings.deepseekBaseUrl": "Адрес API",
  "settings.deepseekEndpointHint":
    "Оставьте адрес пустым, чтобы использовать официальную конечную точку. Изменения вступают в силу со следующего сообщения.",
  "settings.deepseekApiKey": "Ключ API",
  "settings.deepseekKeySaved": "Сохранён (оставьте поле пустым, чтобы сохранить)",
  "settings.deepseekKeyPlaceholder": "Введите ключ API DeepSeek",
  "settings.deepseekRemoveKey": "Удалить ключ",
  "settings.deepseekSaved": "Сохранено.",
  "settings.deepseekInvalid": "Укажите корректный адрес API http(s) и ключ API в одну строку.",
  "settings.deepseekLocalOnly": "Эти учётные данные хранятся на хост-устройстве, поэтому изменить их можно только там.",
  "settings.appearance": "Внешний вид", // Appearance
  "settings.darkTheme": "Тёмная тема", // Dark theme
  "settings.lightTheme": "Светлая тема", // Light theme
  "settings.themeClassic": "Классическая", // Classic
  "settings.accent": "Акцент", // Accent
  "settings.darkAccent": "Тёмный акцент", // Dark accent
  "settings.lightAccent": "Светлый акцент", // Light accent
  "settings.accentGreen": "Зелёный", // Green
  "settings.accentBlue": "Синий", // Blue
  "settings.accentAmber": "Янтарный", // Amber
  "settings.accentViolet": "Фиолетовый", // Violet
  "settings.accentAuto": "Как тема", // Follow theme
  "settings.density": "Плотность", // Density
  "settings.densityCompact": "Плотно", // Compact
  "settings.densityRegular": "Обычно", // Regular
  "settings.densityComfy": "Просторно", // Comfy
  "settings.pane": "Панели", // Panes
  "settings.paneFlush": "Вплотную", // Flush
  "settings.paneCard": "Карточка", // Card
  "settings.divider": "Разделитель", // Divider
  "settings.dividerSubtle": "Тонкий", // Subtle
  "settings.dividerVisible": "Видимый", // Visible
  "settings.nav": "Боковая панель", // Sidebar
  "settings.navTree": "Дерево", // Tree
  "settings.navCompact": "Компактно", // Compact
  "settings.tabs": "Вкладки", // Tabs
  "settings.tabsHint": "«Одна» переиспользует одну и ту же вкладку для каждой открываемой сессии, а остальные продолжают работать в фоне. «Несколько» даёт каждой сессии собственную вкладку.", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "Динамическое добавление в фильтр статуса",
  "settings.dynamicStatusFilterHint": "Фильтр статуса сохраняет сессии, которые подходили в момент его применения. Если включено, добавляются и те, что начали подходить позже. Сессии никогда не убираются из списка при смене статуса.", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "Одна", // Single
  "settings.tabMulti": "Несколько", // Multi
  "settings.maxLiveTabs": "Background limit", // Background limit
  "settings.maxLiveTabsHint": "Сколько сессий продолжают работать в фоне в режиме одной вкладки. Сверх лимита закрывается самая давняя неактивная сессия; работающие, ожидающие вашего ответа и с непрочитанным уведомлением сохраняются.", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "Shell по умолчанию", // Default shell
  "settings.gitbashMinimalHint": "Встроенный минимальный Git Bash не включает git, ssh и curl. Скачайте полную сборку, чтобы ими пользоваться.",
  "settings.spawnConfirm": "Confirm before spawn", // Confirm before spawn
  "settings.spawnConfirmHint": "Относится к сессиям, которые агент порождает через vspawn, а не к вкладкам, открытым вами. Если включено, запрос можно просмотреть и отредактировать до запуска сессии.", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "Подтверждать перед созданием PR",
  "settings.prConfirmBeforeCreateHint": "Если включено, автосоздание PR сначала открывает окно предпросмотра с заголовком и описанием от ИИ. Если выключено, PR или MR создаётся сразу без подтверждения.",
  "settings.usageAuto": "Usage auto-refresh", // Usage auto-refresh
  "settings.usageRefresh": "Usage refresh", // Usage refresh
  "settings.autoContinue": "Продолжать после сброса лимита", // Continue after limit resets
  "settings.autoContinueHint": "Если Claude или Codex останавливается из-за 5-часового или недельного лимита использования, задача автоматически продолжится после сброса лимита.", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "Автоочистка вставленных изображений",
  "settings.cleanImagesHint":
    "Изображения, вставленные или перетащенные в терминал, сначала сохраняются во временные файлы (путь передаётся агенту). Если включено, временные файлы этого сеанса удаляются при выходе, а остатки старше 24 ч очищаются при запуске. Изображения внутри документов не затрагиваются.",
  "settings.cleanImagesNow": "Очистить сейчас",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `Очищено временных изображений: ${n} (освобождено ${size}).`,
  "settings.cleanImagesEmpty": "Нет временных изображений для очистки.",
  "settings.imagePasteMode": "Вставка изображения",
  "settings.imagePasteUpload": "Вставить путь к файлу",
  "settings.imagePasteAgent": "Нативная вставка",
  "settings.imagePasteHint":
    "Выберите, что вставлять при вставке изображения (только локальный рабочий стол). Вставить путь к файлу: изображение временно сохраняется, а путь вставляется в Claude или Codex. Нативная вставка: Claude или Codex читает системный буфер обмена и показывает собственный маркер изображения.",
  "settings.imagePasteRemoteHint":
    "В удалённых сеансах всегда вставляется путь к файлу, чтобы агент мог прочитать изображение на своей машине. Нативная вставка доступна только локально.",
  "spawn.title": "Запуск дочерней сессии",
  "spawn.fromSession": "Исходная сессия",
  "spawn.promptLabel": "Описание задачи",
  "spawn.agentLabel": "Тип сессии",
  "spawn.worktreeLabel": "Отдельное рабочее дерево",
  "spawn.modelLabel": "Модель",
  "spawn.effortLabel": "Уровень рассуждения",
  "spawn.modelDefault": "По умолчанию у агента",
  "spawn.modelLoading": "Загрузка моделей…",
  "spawn.modelListUnavailable": "Список недоступен. Можно ввести идентификатор вручную.",
  "spawn.launch": "Запустить сессию",
  "spawn.remaining": (n: number) => `Других запросов на проверку: ${n}`,
  "spawn.notifyTitle": "Дочерняя сессия ожидает подтверждения",
  "spawn.requestUnavailable": "У этого запроса отсутствует идентификатор. Переподключитесь, чтобы восстановить запрос, прежде чем отвечать на него.",
  "spawn.deliveryUncertain": "Начальная задача, возможно, уже отправлена. Перед продолжением откройте существующую сессию и проверьте её состояние. Автоматической повторной отправки не будет.",
  "spawn.confirmedChoices": "Запуск уже подтверждён. При повторной попытке будут использованы та же сессия и те же параметры запуска.",
  "orch.title": "Запуск нескольких сессий",
  "orch.notifyTitle": "Запуск сессий ожидает подтверждения",
  "orch.coordinatorName": "Состояние сессий",
  "orch.sharedSettings": "Общие настройки",
  "orch.agentLabel": "Агент",
  "orch.modelLabel": "Модель",
  "orch.effortLabel": "Уровень рассуждения",
  "orch.nameLabel": "Название сессии",
  "orch.promptLabel": "Описание задачи",
  "orch.worktreeLabel": "Рабочее дерево Git",
  "orch.worktreeNone": "Текущий каталог",
  "orch.worktreeShared": "Общее рабочее дерево",
  "orch.worktreeEach": "Отдельное дерево для каждой сессии",
  "orch.follow": "Использовать общие настройки",
  "orch.overridden": "Индивидуальные настройки",
  "orch.remove": "Убрать задачу",
  "orch.launch": (n: number) => `Запустить сессии (${n})`,
  "orch.modelPlaceholder": "По умолчанию у агента",
  "orch.effortPlaceholder": "По умолчанию у агента",
  "launch.terminalHint": "Обычный терминал открывает рабочий каталог. Инструкции задачи не выполняются автоматически.",
  "launch.optionsError": "Не удалось загрузить параметры запуска. Повторите попытку перед запуском.",
  "launch.singleIntro": "Проверьте задачу и настройки перед запуском дочерней сессии.",
  "launch.taskHint": "Эти инструкции станут первым сообщением дочерней сессии.",
  "launch.runtime": "Параметры запуска",
  "launch.directory": "Рабочий каталог",
  "launch.directoryCurrentHint": "Сессии изменяют файлы в исходном каталоге.",
  "launch.directorySharedHint": "Все сессии используют один новый каталог и одну ветку.",
  "launch.directoryEachHint": "Каждая сессия получает собственный каталог и ветку.",
  "launch.worktreeHint": "Рабочие деревья создаются из текущего коммита без незакоммиченных изменений. При ошибке создания используется исходный каталог.",
  "launch.singleResult": "Дочерняя сессия появится под исходной сессией на боковой панели.",
  "launch.startError": "Не удалось запустить сессии. Проверьте настройки и повторите попытку.",
  "launch.starting": "Запуск…",
  "launch.batchIntro": "Проверьте общие настройки, затем выберите каждую задачу для редактирования инструкций.",
  "launch.sessionCount": (n: number) => `Сессий: ${n}`,
  "launch.batchName": "Название группы задач",
  "launch.sharedHint": "Применяется к сессиям без индивидуальных настроек.",
  "launch.tasks": "Задачи",
  "launch.incomplete": "Нужно дополнить",
  "launch.undoRemove": "Отменить удаление",
  "launch.taskNumber": (n: number) => `Задача ${n}`,
  "launch.taskSettings": "Настройки этой сессии",
  "launch.taskAgent": "Агент этой сессии",
  "launch.sharedDirectoryLocked": "Все сессии этой группы используют одно общее рабочее дерево.",
  "launch.resetSettings": "Восстановить общие настройки",
  "launch.monitorHint": "Терминал «Состояние сессий» покажет, какие сессии работают или ожидают ввода. Он не показывает процент выполнения задач.",
  "launch.taskIncomplete": (n: number) => `Заполните название и описание задачи ${n}.`,
  "launch.batchResult": "Каждая задача запускается в отдельной интерактивной сессии.",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "Показать изменения…",
  "changes.title": "Изменения",
  "changes.loading": "Загрузка…",
  "changes.loadingDiff": "Загрузка diff…",
  "changes.noChanges": "Нет изменений",
  "changes.unchangedLines": "Показать неизменённые строки: $",
  "changes.refresh": "Обновить",
  "changes.openFile": "Открыть файл",
  "changes.notRepo": "Не git-репозиторий",
  "changes.selectFile": "Выберите файл",
  "changes.binary": "Двоичный файл — построчный diff недоступен",
  "changes.commitTitle": (hash: string) => `Коммит ${hash}`,

  "git.staged": "В индексе",
  "git.changes": "Изменения",
  "git.untracked": "Неотслеживаемые файлы",
  "git.committed": "История коммитов",
  "git.conflicts": "Конфликты",
  "git.conflictNotice": "Разрешите конфликты перед созданием коммита.",
  "git.filterFiles": "Фильтр по имени файла или пути",
  "git.noMatchingFiles": "Нет подходящих файлов",
  "changes.compareAll": "HEAD → Рабочая директория",
  "changes.compareStaged": "HEAD → Индекс",
  "changes.compareUnstaged": "Индекс → Рабочая директория",
  "changes.compareCommit": "До коммита → После коммита",
  "changes.compareBranch": (base: string) => `База слияния с ${base} → HEAD`,
  "changes.ignoreWhitespace": "Игнорировать пробелы",
  "changes.collapseUnchanged": "Сворачивать неизменённые строки",
  "changes.tooLarge": "Этот файл превышает лимит предпросмотра в 2 МиБ.",
  "changes.review.addLine": (range: string) => `Комментировать ${range}`,
  "changes.review.addFile": "Добавить комментарий",
  "changes.review.gutterHint": (line: number) => `Добавить комментарий ревью к строке ${line}`,
  "changes.review.sideOriginal": "До изменений",
  "changes.review.sideModified": "После изменений",
  "changes.review.fieldLabel": "Комментарий ревью",
  "changes.review.placeholder": "Напишите замечание для агента (Enter — сохранить, Shift+Enter — новая строка)…",
  "changes.review.save": "Сохранить комментарий",
  "changes.review.cancel": "Отмена",
  "changes.review.edit": "Изменить",
  "changes.review.remove": "Удалить",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "1 комментарий ревью" : `Комментариев ревью: ${count} (файлов: ${files})`,
  "changes.review.showList": "Список комментариев",
  "changes.review.hideList": "Скрыть список",
  "changes.review.clearAll": "Очистить всё",
  "changes.review.targetAgent": "Целевая сессия",
  "changes.review.sendTo": (agent: string) => `Отправить в ${agent}`,
  "changes.review.pasteTo": (agent: string) => `Вставить в ${agent}`,
  "changes.review.sending": "Отправка…",
  "changes.review.copy": "Копировать ревью",
  "changes.review.copied": "Скопировано",
  "changes.review.noAgent": "Откройте или запустите сессию агента в этом репозитории, чтобы сразу отправить комментарии.",
  "changes.review.promptHeader": "Пожалуйста, учтите следующие комментарии ревью кода к текущим изменениям:",
  "changes.review.promptComment": "Комментарий:",
  "git.fileStatus.modified": "Изменён",
  "git.fileStatus.added": "Добавлен",
  "git.fileStatus.deleted": "Удалён",
  "git.fileStatus.renamed": "Переименован",
  "git.fileStatus.untracked": "Не отслеживается",
  "git.fileStatus.conflicted": "Конфликт",
  "git.changedFiles": (n: number) => `Изменённые файлы: ${n}`,
  "git.changedFilesOver": (n: number) => `Изменённые файлы: более ${n}`,
  "git.tooManyChanges": (n: number) => `Изменений слишком много, чтобы показать все. Показаны первые ${n} файлов, без подсчёта строк.`,
  "git.ignoreSuggestion": (folder: string) => `Многие из этих файлов находятся в ${folder}/.`,
  "git.addToGitignore": "Добавить в .gitignore",
  "git.stage": "Добавить в индекс",
  "git.unstage": "Убрать из индекса",
  "git.stageAll": "Добавить всё",
  "git.unstageAll": "Убрать всё",
  "git.discard": "Отменить изменения",
  "git.deleteFile": "Удалить",
  "git.viewAll": "Показать всё",
  "git.detached": "(отсоединённый HEAD)",
  "git.repository": "Репозиторий",
  "git.commitPlaceholder": "Сообщение коммита",
  "git.amend": "Изменить последний коммит",
  "git.amendCommit": "Изменить коммит",
  "git.commitCount": (n: number) => `Закоммитить файлов: ${n}`,
  "git.commitNoFiles": "В этом коммите нет изменений файлов",
  "git.noCommits": "Коммитов пока нет",
  "git.loadMore": "Загрузить ещё",
  "git.upstreamTitle": (u: string) => `Вышестоящая ветка: ${u}`,
  "git.fetch": "Получить",
  "git.pull": "Извлечь",
  "git.pullTitle": (u: string) => `Извлечь из ${u} (только перемотка вперёд)`,
  "git.pullRebase": "Извлечь с перебазированием",
  "git.pullMerge": "Извлечь со слиянием",
  "git.divergedHint": "И в локальной, и в вышестоящей ветке есть новые коммиты. Выберите способ их объединить:",
  "git.branchChanges": "Коммиты этой ветки",
  "git.compareBase": "Сравнение с",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `С момента ответвления от ${base}: в этой ветке ${ahead} коммитов, в ${base} — ${behind} новых`,
  "git.noBranchChanges": "С момента ответвления от базовой ветки файлы не менялись",
  "git.pr.open": "Создать pull request",
  "git.pr.opening": "Создание…",
  "git.pr.formTitle": "Создание pull request в Gitea",
  "git.pr.formDescription": (branch: string, base: string) => `Отправляет ${branch} в origin и создаёт pull request в ${base}.`,
  "git.pr.titleField": "Заголовок",
  "git.pr.bodyField": "Описание",
  "git.pr.noToken": "Чтобы создавать pull request здесь, добавьте токен Gitea в настройках.",
  "git.pr.unreachable": "Сервер Gitea сейчас недоступен.",
  "git.pr.opened": "Pull request создан",
  "git.pr.openMr": "Создать merge request",
  "git.pr.openedMr": "Merge request создан",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "Создание merge request в GitLab"
      : provider === "github"
        ? "Создание pull request в GitHub"
        : "Создание pull request в Gitea",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `Отправляет ${branch} в origin и создаёт merge request в ${base}.`,
  "git.pr.draftField": "Создать как черновик",
  "git.pr.noGhCli": "Установите GitHub CLI (gh), чтобы создавать pull request здесь.",
  "git.pr.noGhAuth": "Выполните gh auth login в терминале для входа в GitHub.",
  "git.pr.noGlabCli": "Установите GitLab CLI (glab), чтобы создавать merge request здесь.",
  "git.pr.noGlabAuth": "Выполните glab auth login в терминале для входа в GitLab.",
  "git.pr.state.open": "Открыт",
  "git.pr.state.draft": "Черновик",
  "git.pr.state.merged": "Влит",
  "git.pr.state.closed": "Закрыт",
  "git.pr.checks.passing": "Проверки пройдены",
  "git.pr.checks.failing": "Проверки не пройдены",
  "git.pr.checks.pending": "Проверки выполняются",
  "git.pr.refreshStatus": "Обновить статус",
  "git.pr.cleanupWorktree": "Очистить worktree…",
  "git.pr.cleanupTitle": "Очистка влитого worktree",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `Ветка ${branch} влита. Удалить рабочее дерево ${path}?`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `Удалить локальную ветку ${branch}`,
  "git.pr.cleanupArchiveSession": "Архивировать эту сессию",
  "git.pr.cleanupArchiveHint": "Снимите флажок, чтобы оставить сессию в основном каталоге репозитория.",
  "git.pr.cleanupForce": "Принудительно удалить незакоммиченные изменения",
  "git.pr.cleanupSubmit": "Очистить",
  "git.pr.cleanupSubmitting": "Очистка…",
  "git.pr.baseField": "Целевая ветка",
  "git.pr.generateAi": "Создать с ИИ",
  "git.pr.generating": "Генерация…",
  "git.pr.autoCreate": "Создать PR",
  "git.pr.autoCreateMr": "Создать MR",
  "git.pr.autoCreateTitle": "Индексирует изменения, делает коммит и push, готовит описание с ИИ и открывает предпросмотр перед созданием pull request",
  "git.pr.autoCreateMrTitle": "Индексирует изменения, делает коммит и push, готовит описание с ИИ и открывает предпросмотр перед созданием merge request",
  "git.pr.autoCreateDirectTitle": "Индексирует изменения, делает коммит и push, готовит описание с ИИ и сразу создаёт pull request",
  "git.pr.autoCreateDirectMrTitle": "Индексирует изменения, делает коммит и push, готовит описание с ИИ и сразу создаёт merge request",
  "git.pr.step.pull": "Обновление ветки…",
  "git.pr.step.stage": "Индексация изменений…",
  "git.pr.step.commitMessage": "Создание сообщения коммита…",
  "git.pr.step.commit": "Создание коммита…",
  "git.pr.step.push": "Отправка ветки…",
  "git.pr.step.draftPr": "Подготовка описания PR…",
  "git.pr.step.creating": "Создание pull request…",
  "git.pr.autoBranchChanged": "Текущая ветка изменилась во время подготовки. Повторите попытку.",
  "git.pr.autoOperationInProgress": "Завершите или отмените текущую операцию Git перед созданием pull request.",
  "git.pr.autoConflicts": "Разрешите конфликты слияния перед созданием pull request.",
  "git.pr.autoDiverged": "Ветка разошлась с удалённой. Выполните pull или rebase перед созданием pull request.",
  "git.pr.autoEmptyCommitMessage": "Не удалось сгенерировать сообщение коммита. Введите его вручную и повторите попытку.",
  "git.pr.autoNoCommits": "В этой ветке нет новых коммитов относительно целевой ветки.",
  "git.push": "Отправить",
  "git.pushTitle": (u: string) => `Отправить в ${u}`,
  "git.publish": "Опубликовать ветку",
  "git.publishTitle": "Отправить эту ветку в удалённый репозиторий и отслеживать её",
  "git.forcePush": "Принудительная отправка…",
  "git.forcePushAction": "Отправить принудительно",
  "git.forcePushConfirm": (u: string) => `Заменить ${u} локальной веткой? Принудительная отправка остановится, если в удалённом репозитории есть коммиты, которые ещё не получены сюда.`,
  "git.moreActions": "Другие действия Git",
  "git.running.fetch": "Получение…",
  "git.running.pull": "Извлечение…",
  "git.running.push": "Отправка…",
  "git.running.publish": "Публикация…",
  "git.operation.merge": "Выполняется слияние",
  "git.operation.rebase": "Выполняется перебазирование",
  "git.operation.cherry-pick": "Выполняется cherry-pick",
  "git.operation.revert": "Выполняется revert",
  "git.operationHint": (n: number) => `Разрешите конфликты в файлах (${n}), добавьте их в индекс и продолжите.`,
  "git.operationReady": "Все конфликты разрешены. Продолжите, чтобы завершить операцию, или прервите её, чтобы отменить.",
  "git.continue": "Продолжить",
  "git.abort": "Прервать",
  "git.abortConfirm": "Прервать и вернуться к состоянию до начала операции? Уже разрешённые конфликты будут потеряны.",
  "git.amendTarget": (hash: string, subject: string) => `Будет изменён ${hash}: ${subject}`,
  "git.amendUnavailable": "Пока нет коммита, который можно изменить",
  "git.conflictKind.both-modified": "Изменено с обеих сторон",
  "git.conflictKind.both-added": "Добавлено с обеих сторон",
  "git.conflictKind.both-deleted": "Удалено с обеих сторон",
  "git.conflictKind.added-by-us": "Добавлено нами",
  "git.conflictKind.added-by-them": "Добавлено ими",
  "git.conflictKind.deleted-by-us": "Удалено нами",
  "git.conflictKind.deleted-by-them": "Удалено ими",
  "git.markResolved": "Отметить как разрешённый",
  "git.openChanges": "Открыть изменения",
  "git.discardAll": "Отменить все изменения",
  "git.deleteAll": "Удалить все неотслеживаемые файлы",
  "git.discardConfirm": (n: number) => `Отменить изменения в файлах (${n})? Это действие нельзя отменить.`,
  "git.deleteConfirm": (n: number) => `Удалить неотслеживаемые файлы (${n})? Это действие нельзя отменить.`,
  "git.selectedCount": (n: number) => `Выбрано: ${n}`,
  "git.clearSelection": "Снять выделение",
  "git.viewAsTree": "Показать деревом",
  "git.viewAsList": "Показать списком",
  "git.copyCommitHash": "Копировать хеш коммита",
  "git.copyCommitMessage": "Копировать сообщение коммита",
  "git.ask.resolve": (agent: string) => `Попросить ${agent} разрешить`,
  "git.ask.resolvePrompt": (files: string) => `Разреши конфликты Git в этих файлах, сохранив замысел обеих сторон, затем добавь каждый разрешённый файл в индекс через git add. Не создавай коммит и не продолжай и не прерывай слияние, перебазирование или cherry-pick — я проверю результат и завершу операцию сам.\n\n${files}`,
  "git.ask.fix": (agent: string) => `Попросить ${agent} исправить`,
  "git.ask.fixPrompt": (error: string) => `Команда Git, запущенная из панели Git, завершилась с ошибкой:\n\n${error}\n\nВыясни причину и исправь её, если это безопасно. Прежде чем выполнять принудительную отправку, переписывать историю или отбрасывать изменения, спроси меня.`,
  "git.ask.commit": (agent: string) => `Попросить ${agent} написать сообщение и закоммитить изменения из индекса`,
  "git.ask.commitPrompt": "Просмотри изменения в индексе (git diff --cached) и закоммить их с понятным и кратким сообщением, соответствующим соглашениям этого репозитория. Коммить только то, что в индексе; не добавляй файлы в индекс, не убирай их оттуда и не редактируй.",
  "git.ask.explain": (agent: string) => `Попросить ${agent} объяснить`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `Объясни с помощью git show ${hash}, что меняет коммит ${hash} («${subject}») и зачем. Ничего не изменяй.`,
  "git.ask.session.resolve": "Разрешить конфликты",
  "git.ask.session.fix": "Исправить ошибку Git",
  "git.ask.session.commit": "Создать коммит",
  "git.ask.session.explain": (hash: string) => `Объяснить ${hash}`,
  "tree.merge": "Слить…",
  "tree.copyWorktreePath": "Копировать путь worktree",
  "tree.openWorktreeDir": "Открыть папку worktree",
  "tree.deleteWorktreeMenu": "Удалить worktree…",
  "tree.deleteWorktreeTitle": "Delete worktree", // TODO translate
  "tree.deleteWorktreeBody":
    "Choose a worktree to remove. This deletes its working directory from disk.", // TODO translate
  "tree.deleteWorktreePlaceholder": "Select a worktree…", // TODO translate
  "tree.deleteWorktreeForce": "Force delete (discard uncommitted changes)", // TODO translate
  "tree.convertToNormalSession": "Convert to normal session", // TODO translate
  "tree.moveGroupToWorktree": "Переместить в worktree…",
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
  "settings.renderer": "Отрисовщик терминала", // Terminal renderer
  "settings.redrawOnReveal": "Перерисовка при возврате к вкладке", // Redraw on tab switch
  "settings.catAdvanced": "Дополнительно", // Advanced
  "settings.outputScheduler": "Приоритет вывода активного терминала", // Foreground-priority output
  "settings.inputLatencyLog": "Журнал задержки ввода", // Input latency log
  "settings.inputLatencyThreshold": "Порог записи", // Logging threshold
  "settings.inputLatencyLogHint":
    "По умолчанию выключено. Когда включено, нажатия клавиш в виде беседы, текст которых появляется позже порога, записываются в журнал диагностики. Сохраняется только время, введённый текст не сохраняется.", // Input latency log hint
  "settings.recordSessions": "Запись журналов сессий", // Record session logs
  "settings.recordSessionsHint":
    "По умолчанию выключено. Когда включено, вывод терминала сохраняется в файл журнала для воспроизведения из архива и поиска. Обычные сессии терминала никогда не записываются; сессии агента читают собственную расшифровку.", // Record session logs hint
  "settings.fonts": "Шрифты",
  "settings.uiFontSize": "Размер шрифта интерфейса",
  "settings.termFont": "Шрифт терминала",
  "settings.termFontSize": "Размер шрифта терминала",
  "settings.termLineHeight": "Высота строки в терминале",
  "settings.optionKeyHint": "В Claude Code режим +Esc называется «Option as Meta». Оставьте одну клавишу Option в обычном режиме, чтобы вводить ею специальные символы.",
  "settings.leftOptionKey": "Левая клавиша Option",
  "settings.rightOptionKey": "Правая клавиша Option",
  "settings.optionKeyNormal": "Обычный режим",
  "settings.chatTypography": "Просмотр диалога",
  "settings.chatTypographyHint": "Эти настройки не зависят от терминала и применяются сразу. По умолчанию текст использует шрифт интерфейса, а код — моноширинный шрифт интерфейса.",
  "settings.chatFont": "Шрифт диалога",
  "settings.chatFontSize": "Размер шрифта диалога",
  "settings.chatLineHeight": "Высота строки диалога",
  "settings.chatCodeFont": "Шрифт кода в диалоге",
  "settings.chatLetterSpacing": "Межбуквенный интервал диалога",
  "settings.uiTypography": "Шрифты интерфейса",
  "settings.uiTypographyHint": "Применяются к меню, спискам, диалоговым окнам и документам. Моноширинный шрифт используется для кода, путей и сравнения изменений; у терминала собственные настройки шрифта.",
  "settings.uiFont": "Шрифт интерфейса",
  "settings.uiMonoFont": "Моноширинный шрифт",
  "settings.fontPreview": "Предпросмотр",
  "settings.fontPreviewText": "Съешь же ещё этих мягких французских булок да выпей чаю. 0123456789",
  "settings.fontPreviewChat": "Страница настроек обновлена. Каждый параметр шрифта применяется сразу, а значения по умолчанию можно восстановить в любой момент.",
  "settings.fontResetGroup": "Восстановить шрифты по умолчанию",
  "settings.collapseAgentSteps": "По умолчанию сворачивать шаги агента",
  "settings.chatImages": "Изображения",
  "settings.chatImageMaxMb": "Макс. размер изображения",
  "settings.chatImageMaxMbHint": "Перед отправкой изображения больше 1568 пикселей по длинной стороне или превышающие этот лимит автоматически уменьшаются и сжимаются. Пропускаются только файлы, которые не удаётся декодировать или которые всё равно превышают лимит.",
  "settings.chatImageSizeMb": (mb: number) => `${mb} МБ`,
  "settings.composerChips": "Панель инструментов ввода",
  "settings.composerChipsHint": "Включённые элементы отображаются рядом с сообщением в указанном порядке. Если функция временно недоступна (агент не запущен, нет фоновых задач или вход в аккаунт ещё не завершён), её элемент остаётся видимым, но пустым или неактивным. Функции, которые текущий агент не поддерживает, не отображаются. Элементы, для которых не хватает места, перемещаются в меню «Ещё». Выключенные здесь элементы нигде не отображаются, пока вы снова их не включите.",
  "settings.composerChipUp": (chip: string) => `Переместить «${chip}» вверх`,
  "settings.composerChipDown": (chip: string) => `Переместить «${chip}» вниз`,
  "settings.composerChip.model": "Модель",
  "settings.composerChip.effort": "Глубина рассуждения",
  "settings.composerChip.collaboration": "Режим совместной работы",
  "settings.composerChip.permission": "Режим разрешений",
  "settings.composerChip.fastMode": "Быстрый режим",
  "settings.composerChip.serviceTier": "Скорость",
  "settings.composerChip.personality": "Тон",
  "settings.composerChip.mcp": "Серверы MCP",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "Фоновые задачи",
  "settings.composerChip.account": "Аккаунт",
  "settings.composerChip.codexCredits": "Сбросы лимитов Codex",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Редактор Markdown (настольное приложение)",
  "settings.fontDefault": "По умолчанию",
  "settings.fontDefaultWithName": (name: string) => `${name} (по умолчанию)`,
  "settings.fontSearch": "Поиск шрифтов…",
  "settings.fontUseCustom": (query: string) => `Использовать «${query}»`,
  "settings.fontListUnavailable": "Не удалось получить список системных шрифтов. Название шрифта можно ввести вручную.",
  "settings.fontUnconfirmed": "Не удалось подтвердить доступность этого шрифта.",
  "settings.fontAuto": "Авто",
  "settings.fontAutoWithValue": (value: string) => `${value} (авто)`,
  "settings.fontSmaller": "Меньше",
  "settings.fontLarger": "Больше",
  "settings.fontReset": "Сбросить",
  "settings.sound": "Звук уведомлений", // Notification sound
  "settings.language": "Язык", // Language
  "settings.serverRegion": "Сервер", // Server
  "settings.serverRegionGlobal": "Международный", // International
  "settings.serverRegionChina": "Материковый Китай", // Mainland China
  "settings.serverRegionHint":
    "Используется для входа в учётную запись, удалённого доступа, проверки обновлений, загрузок и ссылок на сайт. При выборе «Материковый Китай» VelaTerm использует velaterm.cn: из Китая он доступен быстрее и работает с той же учётной записью и теми же версиями.",
  "settings.networkProxy": "HTTP/HTTPS-прокси",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890 (пусто — системные настройки)",
  "settings.networkNoProxy": "Исключения прокси",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "Применяется к исходящим запросам VelaTerm (обновления, загрузка агентов, каталог моделей и перевод). Если оставить пустым, используются переменные окружения или системный прокси. Локальные адреса всегда подключаются напрямую.",
  "settings.networkProxyInvalid": "Введите корректный URL прокси http:// или https:// либо оставьте поле пустым.",
  "settings.networkProxySaved": "Настройки прокси сохранены.",
  "settings.langAuto": "Авто (система)", // Auto (system)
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
  "settings.catShortcuts": "Горячие клавиши", // Shortcuts
  "settings.scOpenProject": "Открыть проект", // Open project
  "settings.scNewTab": "Новый терминал", // New terminal
  "settings.scNewBrowserTab": "Новая вкладка браузера", // New browser tab
  "settings.scNewAgentSession": "Новый сеанс агента",
  "settings.scClosePane": "Закрыть панель / вкладку", // Close pane / tab
  "settings.scSplitRight": "Разделить вправо", // Split right
  "settings.scSplitDown": "Разделить вниз", // Split down
  "settings.scSearch": "Поиск в терминале", // Find in terminal
  "settings.scGlobalSearch": "Поиск по всем сеансам", // Search all sessions
  "settings.scCopyTerminal": "Копировать выделение в терминале", // Copy terminal selection
  "settings.scSelectAllTerminal": "Выделить всё в терминале", // Select all in terminal
  "settings.scSaveDoc": "Сохранить документ", // Save document
  "settings.scFocusSidebar": "Фокус на боковой панели", // Focus sidebar
  "settings.scRecording": "Нажмите клавиши…", // Press keys…
  "settings.scHint":
    "Нажмите на сочетание, затем нажмите новую комбинацию (нужен Cmd/Ctrl).", // hint
  "settings.scScreenshotSection": "Снимок экрана",
  "settings.scScreenshot": "Сделать снимок экрана",
  "settings.scOff": "Выключено",
  "settings.scScreenshotHint":
    "Работает в любом приложении, даже когда VelaTerm в фоне. Чтобы отключить, нажмите на сочетание, а затем на клавишу Delete.",
  "settings.scConflictTabs": "Уже используется для переключения вкладок",
  "settings.scInUse": "Это сочетание уже занято другим приложением",
  "settings.scReset": "Сбросить по умолчанию", // Restore defaults
  "settings.scConflict": (label: string) => `Уже используется «${label}»`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "Выделите область перетаскиванием или щёлкните, чтобы снять весь экран",
  "screenshot.rect": "Прямоугольник",
  "screenshot.ellipse": "Эллипс",
  "screenshot.arrow": "Стрелка",
  "screenshot.pen": "Карандаш",
  "screenshot.mosaic": "Мозаика",
  "screenshot.text": "Текст",
  "screenshot.undo": "Отменить действие",
  "screenshot.save": "Сохранить",
  "screenshot.cancel": "Отмена",
  "screenshot.done": "Готово",
  "screenshot.doneTip": "Скопировать в буфер обмена (Enter)",
  "screenshot.small": "Мелкий",
  "screenshot.medium": "Средний",
  "screenshot.large": "Крупный",
  "screenshot.failed": (detail: string) => `Не удалось экспортировать снимок экрана: ${detail}`,

  // ── Remote access panel ──
  "remote.title": "Удалённый доступ (браузер)", // Remote Access (Browser)
  "remote.desc":
    "После включения устройства в той же локальной сети смогут открыть адрес ниже в браузере, ввести пароль и получить тот же интерфейс, что и на десктопе.", // Once enabled, devices on the same LAN…
  "remote.needPassword": "Сначала задайте пароль доступа", // Please set an access password first
  "remote.running": (port) => `Работает · порт ${port}`, // Running · port {port}
  "remote.urlsHint":
    "Откройте адрес из той же WiFi-сети / подсети, что и ваше устройство (при нескольких сетевых интерфейсах выберите нужный; адреса VPN/туннелей идут последними и обычно недоступны с других устройств):", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "Нажмите, чтобы скопировать адрес", // Click to copy address
  "remote.moreUrls": (n: number) => `Ещё ссылок: ${n}`, // N more urls
  "remote.lessUrls": "Свернуть", // Show less
  "remote.stop": "Остановить сервер", // Stop Server
  "remote.passwordPlaceholder": "Задайте пароль доступа", // Set access password
  "remote.starting": "Запуск…", // Starting…
  "remote.start": "Запустить сервер", // Start Server
  "remote.portLabel": "Порт", // Port
  "remote.portInvalid": "Порт должен быть от 1 до 65535", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "Автоматически (первый LAN-адрес)", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint":
    "Отсканируйте телефоном, чтобы открыть ссылку для сопряжения по выбранному адресу.", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "Отпечаток сертификата (SHA-256)", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "При первом подключении браузеры предупреждают, что сертификат не доверенный — это нормально для самоподписанного сертификата. Сравните этот отпечаток, чтобы убедиться, что это ваш компьютер.", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "Создать ссылку сопряжения", // Create pairing link
  "remote.pairingRegenerate": "Пересоздать ссылку (отключить всех)", // Regenerate link (disconnects all)
  "remote.pairingCreating": "Создание…", // Generating…
  "remote.pairingHint":
    "Откройте в браузере и введите пароль. Ссылка содержит учётные данные доступа — делитесь только со своими устройствами.", // Open in a browser, then enter the password…

  "remote.devicesLabel": "Сопряжённые устройства", // Paired devices
  "remote.lastSeen": "Последнее подключение", // Last seen
  "remote.revoke": "Отозвать", // Revoke
  "remote.deviceBlock": "Заблокировать", // Block
  "remote.deviceBlockConfirm": "Подтвердить блокировку", // Confirm block
  "remote.deviceBlockHint":
    "Заблокированные устройства отключаются и не могут переподключиться (нужна новая ссылка сопряжения). Другие устройства не затрагиваются.", // Block hint
  "remote.devicesEmpty": "Нет сопряжённых устройств", // No paired devices yet
  "remote.autoRestartHint":
    "Удалённый доступ автоматически возобновляется при повторном открытии приложения. «Остановить сервер» отключает это.", // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "Сбой автоматического запуска:", // Automatic start failed:
  "remote.mirror": "Зеркалировать раскладку на всех устройствах", // Mirror layout across devices
  "remote.mirrorHint":
    "Вкладки, разделения и активная сессия одинаковы на всех подключённых устройствах. Фокус клавиатуры на каждом остаётся на месте.", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "Прослушивать на", // Listen on
  "remote.listenAll": "Все сети", // All networks
  "remote.listenLoopback": "Только этот компьютер (туннель)", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip} (недоступно)`, // ${ip} (not available)
  "remote.reachAll": "Доступно из любой сети, к которой подключён этот компьютер.", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `Доступно только по адресу ${addr}.`, // Reachable only at ${addr}.
  "remote.reachTunnel": "Доступно только через туннель или прокси на этом компьютере, например tailscale serve или ssh -L.", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "Адрес для ссылок сопряжения", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "Клиенты подключаются к этому компьютеру через туннель. Укажите имя хоста или IP-адрес, которые они используют. Без этого ссылки сопряжения указывают на 127.0.0.1, что работает только с ssh -L.", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `«${value}» — недопустимый адрес прослушивания. Выберите все сети, только этот компьютер или IPv4-адрес этого компьютера.`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `Адрес ${ip} недоступен на этом компьютере. Подключите сеть или VPN либо выберите другой адрес. Удалённый доступ никогда не переключается на все сети.`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `«${value}» — недопустимый адрес для ссылок сопряжения. Укажите имя хоста или IPv4-адрес без схемы, порта и пути.`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "В этом рабочем пространстве запущена другая версия сервера. Перезапуск сервера завершит все активные сессии в этом рабочем пространстве WSL.",
  "connect.wslRestart": "Перезапустить сервер и подключиться",
  "connect.wsl": "WSL",
  "connect.wslTitle": "Подключение к WSL",
  "connect.wslHint": "Открывает отдельное рабочее пространство Linux от имени пользователя по умолчанию в этой системе WSL. Агенты, файлы и история остаются в WSL.",
  "connect.wslUnsupported": "Подключение к WSL доступно в приложении для Windows.",
  "connect.wslEmpty": "Дистрибутивы WSL не найдены. Установите и настройте дистрибутив, затем обновите список.",
  "connect.wslDistribution": "Дистрибутив Linux",
  "connect.wslSelect": "Выберите дистрибутив",
  "connect.wslMissing": "Этот дистрибутив больше недоступен. Выберите другой.",
  "connect.wslSetup": "При подключении нужная версия сервера VelaTerm при необходимости загружается и запускается в WSL. Настройка SSH не требуется.",
  "conn.wslReconnecting": "Повторное подключение к рабочему пространству WSL…",
  "conn.wslDown": "Рабочее пространство WSL недоступно. Нажмите «Переподключиться сейчас», чтобы повторить попытку.",
  "connect.title": "Подключиться к удалённому серверу", // Connect to Remote Server
  "connect.pairingPlaceholder": "Вставьте ссылку сопряжения", // Paste pairing link
  "connect.confirmConnect": "Отпечаток верный, подключиться", // Fingerprint matches, connect
  "connect.desc":
    "Введите адрес и пароль удалённого VelaTerm, чтобы подключиться и управлять им в новом окне.", // Enter the address and password…
  "connect.addressPlaceholder": "IP-адрес, напр. 192.168.1.100", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "Порт", // Port
  "connect.connecting": "Подключение…", // Connecting…
  "connect.connect": "Подключиться", // Connect
  "connect.stop": "Остановить",
  "connect.stagePreparing": "Подготовка сервера…",
  "connect.stageTransferring": "Передача сервера…",
  "connect.stageStarting": "Запуск сервера…",
  "connect.sshFingerprintLabel": (kt: string) =>
    `Отпечаток ключа хоста SSH (${kt})`,
  "connect.sshHostNew":
    "Первое подключение к этому хосту — проверьте отпечаток, прежде чем продолжить.",
  "connect.sshHostChanged":
    "⚠ Ключ этого хоста изменился — возможно, переустановка сервера или атака «человек посередине». Продолжайте, только если уверены.",
  "connect.urlCertChanged":
    "⚠ Отпечаток сертификата этого сервера изменился с момента последнего подтверждения — возможно, переустановка сервера или атака «человек посередине». Продолжайте, только если уверены.",
  "connect.sshPasswordLabel": "Пароль SSH",
  "connect.sshPasswordPlaceholder": "Пароль учётной записи",
  "connect.savedHosts": "Недавние хосты",
  "connect.savedHostsAll": "Все недавние хосты",
  "connect.showAllHosts": (n: number) => `Показать все (${n})`,
  "connect.forgetHost": "Забыть этот хост",
  "connect.savedHasPassword": "Пароль сохранён",
  "connect.rememberPassword": "Запомнить пароль",
  "connect.showPassword": "Показать пароль",
  "connect.hidePassword": "Скрыть пароль",
  "connect.urlPasswordPlaceholder": "Пароль для входа",
  "connect.mirror": "Зеркалировать удалённое настольное приложение", // Mirror the remote desktop app
  "connect.mirrorHint":
    "Вкладки, разделения и активная сессия совпадают с настольным приложением на удалённой машине; изменения с любой стороны видны на обеих. Если настольное приложение не запущено, это подключение открывает его базу данных напрямую, а при её отсутствии — отдельную базу данных.", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb":
    "Использовать базу данных настольного приложения на удалённой машине",
  "connect.shareDesktopDbHint":
    "Общая база данных с настольным приложением на удалённой машине (лучше, когда версии совпадают). Выкл. = отдельная база данных.",

  // ── Sidebar ──
  "tree.newSession": "Новая сессия", // New Session
  "tree.newTerminalSession": "Новый терминал", // New Terminal
  "tree.newBrowserPage": "Новая страница браузера", // New Browser Page
  "tree.newAgentSession": (agent) => `Новая сессия ${agent}`, // New {agent} Session
  "tree.newAgentSessionGroup": "Другие сессии агента", // More Agent Session
  "tree.newAgentSessionCustom": "Создать с аргументами…", // New with launch args…
  "tree.resumeSession": "Возобновить сессию…", // Resume Session…
  "tree.newGroup": "Новая группа", // New Group
  "tree.newSubgroup": "Новая подгруппа", // New Subgroup
  "tree.newChildSession": "Новая дочерняя сессия", // New Child Session
  "tree.openSelected": "Открыть выбранные сессии", // Open Selected Sessions
  "tree.archiveSelected": "Архивировать выбранные сессии", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) =>
    `Архивировать ${n} ${plural(n, "выбранный элемент", "выбранных элемента", "выбранных элементов")}`, // Archive {n} Selected Items
  "tree.moveSelected": "Переместить выбранное…", // Move Selected to…
  "tree.deleteSelected": (n) =>
    `Удалить ${n} ${plural(n, "выбранный элемент", "выбранных элемента", "выбранных элементов")}`, // Delete {n} Selected Items
  "tree.removeProject": "Убрать проект", // Remove Project
  "tree.deleteGroup": "Удалить группу", // Delete Group
  "tree.deleteSession": "Удалить сессию", // Delete Session
  "tree.projectRoot": "Корень проекта (без группы)", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name} (без группы)`,
  "tree.moveToSession": "Переместить под сессию (сделать дочерней)", // Move under a session (as child)
  "tree.moveTo": "Переместить в…", // Move to…
  "tree.openNewTab": "Открыть в новой вкладке", // Open in New Tab
  "tree.openInSplit": "Открыть в панели", // Open in Split
  "tree.openSplitRight": "Открыть в панели справа", // Open in Split Right
  "tree.openSplitDown": "Открыть в панели снизу", // Open in Split Down
  "tree.openInFocusedPane": "Открыть в активной панели", // Open in Focused Pane
  "tree.tileSelected": "Разложить выбранные сессии плиткой", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "Разложить плиткой (не больше 4 сессий)", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "Форкнуть сессию", // Fork Session
  "tree.exportSession": "Экспортировать сессию…", // Export Session…
  "sessionTitle.menu": "Переименовать с помощью ИИ…",
  "sessionTitle.rename": "Переименовать с помощью ИИ",
  "sessionTitle.confirmHint": "Выбранный агент прочитает весь диалог и заменит текущее имя сеанса новым заголовком. Проверьте агента, модель и уровень рассуждения, затем подтвердите действие.",
  "sessionTitle.invalidSelection": "Недопустимая модель или уровень рассуждения. Проверьте выбранные параметры и повторите попытку.",
  "sessionTitle.agentUnavailable": "Выбранный агент недоступен. Выберите другого агента или проверьте его настройки.",
  "sessionTitle.generating": "Создание заголовка…",
  "sessionTitle.unavailable": "Для этого сеанса нет доступной для чтения переписки.",
  "sessionTitle.noAgent": "Ни один поддерживаемый агент не установлен. Для создания заголовков установите Claude, Codex, OpenCode, Pi, OMP или Grok.",
  "sessionTitle.busy": "Для этого сеанса уже создаётся заголовок.",
  "sessionTitle.tooLarge": "Переписка слишком длинная для создания заголовка. Текущий заголовок сохранён.",
  "sessionTitle.timeout": "Время создания заголовка истекло. Повторите попытку.",
  "sessionTitle.invalid": "Агент вернул некорректный заголовок. Повторите попытку.",
  "sessionTitle.changed": "Сеанс изменился во время создания заголовка, поэтому заголовок не был обновлён.",
  "sessionTitle.failed": "Агенту не удалось создать заголовок. Повторите попытку.",
  "sessionTitle.menuSelected": (n) => `Переименовать выбранные сеансы (${n}) с помощью ИИ…`,
  "sessionTitle.menuGroup": (n) => `Переименовать сеансы группы (${n}) с помощью ИИ…`,
  "sessionTitle.batchRename": "Пакетное переименование с помощью ИИ",
  "sessionTitle.batchConfirmHint": "Выбранный агент прочитает каждый диалог целиком и заменит имя каждого сеанса новым заголовком. Проверьте список сеансов и параметры, затем подтвердите действие.",
  "sessionTitle.batchSessions": (selected, total) => `Сеансы (выбрано ${selected} из ${total})`,
  "sessionTitle.batchSelectAll": "Выбрать все",
  "sessionTitle.batchDeselectAll": "Снять выбор",
  "sessionTitle.batchSubmit": (n) => `Переименовать (${n})`,
  "sessionTitle.batchProgress": (done, total) => `Переименование (${done}/${total})…`,
  "sessionTitle.batchQueued": "В очереди",
  "sessionTitle.batchCancelled": "Отменено",
  "sessionTitle.batchSummary": (renamed, failed) => `Переименовано: ${renamed}, ошибок: ${failed}.`,
  "sessionTitle.batchRetryFailed": (n) => `Повторить неудавшиеся (${n})`,
  "tree.sessionInfo": "Сведения о сессии", // Session Info
  "tree.groupInfo": "Сведения о группе", // Group Info
  "tree.collectionInfo": "Сведения о коллекции", // Collection Info
  "tree.projectInfo": "Сведения о проекте", // Project Info
  "tree.codeAudit": "Аудит кода", // Code audit
  "info.branch": "Ветка", // Branch
  "info.path": "Путь", // Path
  "info.recentCommits": "Последние коммиты", // Recent Commits
  "info.noCommits": "Нет коммитов", // No commits
  "tree.killProcess": "Завершить процесс", // Kill Process
  "tree.killProcessSelected": (n: number) => `Завершить ${n} ${plural(n, "процесс", "процесса", "процессов")}`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `Завершить процесс сеанса «${name}»? Текущая задача будет прервана. Сохранённая история переписки и файлы останутся.`,
  "tree.killProcessConfirmMany": (n: number) => `Завершить процессы для ${n} ${plural(n, "запущенной сессии", "запущенных сессий", "запущенных сессий")}? Текущие задачи будут прерваны. Сохранённая история переписки и файлы останутся.`,
  "tree.confirmArchive": (count: number) => `В архив${count ? " " + count : ""}?`,
  "tree.confirmDelete": (count: number) => `Удалить${count ? " " + count : ""}?`,
  "tree.archiveFailed": "Не удалось архивировать сеанс.",
  "tree.deleteFailed": "Не удалось удалить сеанс.",
  "tree.chronological": "Сеансы по последней активности (ожидающие в начале)",
  "tree.archiveSession": "Архивировать сессию", // Archive Session
  "tree.archiveGroup": "Архивировать группу", // Archive Group
  "tree.archiveCollection": "Архивировать коллекцию", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "врем.", // scratch
  "tree.persistSession": "Сделать постоянной сессией…", // Make Permanent Session…
  "tree.persistDoc": "Сохранить на диск…", // Save to Disk…
  "tree.closeScratch": "Закрыть черновик", // Close Scratch
  "tree.importProject": "Импортировать проект", // Import Project
  "tree.createProject": "Создать проект",
  "tree.dropFoldersHint": "Перетащите папки сюда, чтобы добавить их как проекты",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "Новая коллекция",
  "tree.convertToCollection": "Преобразовать в коллекцию",
  "tree.deleteCollection": "Удалить коллекцию",
  "collection.title": "Новая коллекция",
  "collection.name": "Название коллекции",
  "collection.namePlaceholder": "research",
  "collection.submit": "Создать коллекцию",
  "collection.duplicateName": "Коллекция с таким названием уже существует.",
  "collection.tag": "Без каталога",
  "collection.deleteTitle": "Удалить коллекцию",
  "collection.deleteBody": (name) =>
    `Удалить коллекцию «${name}»? Её проекты будут перенесены на верхний уровень со всем содержимым. Группы и неархивированные сессии, относящиеся непосредственно к коллекции, будут удалены; архивированные сессии сохранятся.`,
  "collection.projectCount": (count) => `${count} ${plural(count, "проект", "проекта", "проектов")}`, // {count} projects
  "collection.renameTitle": "Переименовать коллекцию",
  "collection.convertTitle": "Преобразовать в коллекцию",
  "collection.convertDesc": "Преобразуйте эту группу в коллекцию, чтобы размещать в ней проекты и подгруппы. Существующие сеансы и подгруппы будут сохранены.",
  "collection.convertSubmit": "Преобразовать",
  "collection.moveTo": "Переместить в коллекцию",
  "collection.none": "Верхний уровень",
  "collection.setWorkingDir": "Задать рабочий каталог…",
  "collection.setWorkingDirTitle": "Рабочий каталог коллекции",
  "collection.workingDir": "Рабочий каталог",
  "collection.workingDirOptional": "Рабочий каталог (необязательно)",
  "collection.workingDirPlaceholder": "Оставьте пустым, чтобы не задавать каталог",
  "collection.workingDirDesc": "Новые сеансы в этой коллекции запускаются в этом каталоге. Дочерние коллекции без собственного каталога наследуют его.",
  "collection.workingDirHint": "Оставьте пустым, чтобы не привязывать каталог по умолчанию. Сеансы будут запускаться в домашнем каталоге.",
  "collection.workingDirInheritHint": (parentName, path) =>
    `Оставьте пустым, чтобы наследовать от «${parentName}» (${path}).`,
  "collection.inheritedFrom": (parentName) => `Наследуется от ${parentName}`,
  "group.setProject": "Задать проект…",
  "group.setProjectTitle": "Проект группы",
  "group.project": "Проект",
  "group.projectNone": "Нет",
  "group.projectDesc":
    "Новые сеансы в этой группе и во вложенных группах без собственного проекта запускаются в папке проекта и считаются его работой.",
  "group.projectInherit": (groupName, projectName) => `Наследовать от «${groupName}» (${projectName})`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName} (унаследовано от ${groupName})`,
  "collection.clearWorkingDir": "Очистить",
  "tree.cloneProject": "Клонировать из Git", // Clone from Git
  "createProject.title": "Создать проект",
  "createProject.name": "Название проекта",
  "createProject.namePlaceholder": "мой-проект",
  "createProject.choose": "Выбрать…",
  "createProject.invalidName": "Введите одно имя папки без / и \\.",
  "createProject.creating": "Создание…",
  "createProject.submit": "Создать проект",
  "clone.title": "Клонировать репозиторий Git", // Clone Git Repository
  "clone.url": "URL репозитория", // Repository URL
  "clone.urlPlaceholder": "https://… или git@…",
  "clone.branch": "Ветка (необязательно)", // Branch (optional)
  "clone.branchPlaceholder": "Пусто — ветка по умолчанию", // Default branch if empty
  "clone.folder": "Имя папки", // Folder name
  "clone.folderPlaceholder": "Автоматически из URL", // Auto from URL
  "clone.cloning": "Клонирование…", // Cloning…
  "clone.cancelling": "Отмена…",
  "clone.stageStarting": "Запуск Git…",
  "clone.stageConnecting": "Подключение к репозиторию…",
  "clone.stagePreparing": "Подготовка объектов…",
  "clone.stageReceiving": "Получение объектов…",
  "clone.stageResolving": "Разрешение дельт…",
  "clone.stageCheckout": "Извлечение файлов…",
  "clone.stageFinalizing": "Завершение…",
  "clone.stageImporting": "Импорт проекта…",
  "clone.elapsed": (seconds: number) => `Прошло ${seconds} с`,
  "clone.slowHint":
    "Нет прогресса в течение 30 секунд. Проверьте сеть или прокси удалённого компьютера; можно отменить и повторить попытку.",
  "clone.submit": "Клонировать", // Clone
  "tree.archivedSessions": "Архив сессий", // Archived Sessions
  "tree.searchPlaceholder": "Поиск сессий / групп…", // Search sessions / groups…
  "tree.clearSearch": "Очистить поиск", // Clear search
  "tree.filterWorking": "В работе", // Working
  "tree.filterAsking": "Ожидает", // Pending
  "tree.filterWaiting": "Просмотрено", // Viewed
  "tree.filterBackground": "Фоновые задачи", // Tasks running
  "tree.filterStatus": "Фильтр по статусу", // Filter by status
  "tree.refreshStatusFilter": "Обновить фильтр по статусу",
  "tree.refreshStatusMatch": "Обновить статус",
  "tree.setStatus": "Установить статус", // Set Status
  "tree.muteSession": "Тихий режим", // Mute
  "tree.unmuteSession": "Выключить тихий режим", // Unmute
  "tree.mutedHint": "Тихий режим · не переходит в статус «Ожидает»", // Muted · never enters Pending
  "tree.filterStatusSection": "Статус", // Status
  "tree.filterMarkSection": "Метка", // Mark
  "tree.sortSection": "Порядок", // Order
  "tree.sortByActivity": "Сортировать по активности", // Sort by activity
  "tree.newSessionsAtTop": "Добавлять новые сессии сверху",
  "tree.limitSidebarSessions": "Ограничить до 5 сессий",
  "tree.showMoreSessions": "Показать ещё",
  "tree.sortByActivityHint": "Отображает недавно активные проекты и сессии сверху; при выключении восстанавливается ручной порядок.", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "Основной",
  "tree.viewUntitled": "Безымянное представление",
  "tree.viewDefaultName": (n) => `Представление ${n}`,
  "tree.viewPrimary": "Основное представление",
  "tree.viewManage": "Управление представлением",
  "tree.viewSetPrimary": "Сделать основным",
  "tree.viewRename": "Переименовать представление",
  "tree.viewName": "Название представления",
  "tree.viewDelete": "Удалить представление",
  "tree.viewDeletePrimary": "Основное представление нельзя удалить",
  "tree.viewDeleteTitle": "Удалить представление дерева",
  "tree.viewDeleteConfirm": (name) =>
    `Удалить «${name}»? Сохранённые поиск и фильтры будут удалены; проекты и сеансы не изменятся.`,
  "tree.viewSplitRight": "Разделить представление дерева вправо",
  "tree.viewSplitDown": "Разделить представление дерева вниз",
  "tree.viewAdd": "Скопировать текущее представление в новую вкладку",
  "tree.viewCount": (n) => `Представлений дерева: ${n}`,
  "mark.menu": "Метка", // Mark
  "mark.urgent": "Срочно", // Urgent
  "mark.important": "Важно", // Important
  "mark.bug": "Ошибка", // Bug
  "mark.done": "Готово", // Done
  "mark.wip": "В работе", // In progress
  "mark.pinned": "Закреплено", // Pinned
  "mark.idea": "Идея", // Idea
  "mark.caution": "Внимание", // Caution
  "tree.clearAllNotifications":
    "Сбросить все индикаторы уведомлений (точки сессий и значок в Dock)", // Clear all notification badges…
  "tree.noProjectsPre":
    "Проектов пока нет. Нажмите на значок папки или клавиши ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": ", чтобы импортировать каталог.", // to import a directory.
  "tree.openProject": "Открыть проект", // Open Project
  "tree.noAttention": "Нет сессий, соответствующих фильтру статуса", // No sessions match the status filter
  "tree.noMatch": "Совпадений нет", // No matches
  "tree.otherProjects": "Другие проекты", // Other projects

  // Dialog fields
  "tree.groupName": "Название группы", // Group name
  "tree.sessionNameAuto": "Название сессии (пусто = автоматически)", // Session name (leave empty to auto-name)
  "tree.editSession": "Изменить сессию", // Edit Session
  "tree.sessionName": "Название сессии", // Session name
  "tree.shellLabel": "Shell (пусто = системный по умолчанию)", // Shell (leave empty for system default)
  "tree.shellMenu": "Shell",
  "tree.downloadFullGitbash": "Скачать полный Git Bash",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "Загрузка полного Git Bash…",
  "gitbash.extracting": "Распаковка полного Git Bash…",
  "gitbash.done": "Полный Git Bash готов.",
  "gitbash.failed": "Не удалось скачать Git Bash",
  "tree.shellSystemDefault": "Системный по умолчанию", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name} (по умолчанию)`,
  "form.customOption": "Другой…", // Custom…
  "tree.cwdLabel": "Рабочий каталог (пусто = корень проекта)", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "Команда запуска (необязательно)", // Startup command (optional)
  "tree.engineLabel": "Открывается в",
  "tree.engineTui": "Вид терминала",
  "tree.engineChat": "Вид беседы",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "Агент работает в собственном терминальном интерфейсе.",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "Представление в виде сообщений и карточек инструментов; запросы разрешений обрабатываются в интерфейсе.",
  "tree.agentArgsLabel": "Аргументы запуска (необязательно)", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "Рабочий каталог",
  "tree.workingDirPlaceholder": "Оставьте пустым для каталога по умолчанию",
  "preset.savedTitle": "Сохранённые пресеты",
  "preset.empty": "Нет сохранённых пресетов.",
  "preset.deleteHint": "При удалении пресета существующие сеансы сохраняются.",
  "preset.deleteNamed": (name: string) => `Удалить пресет «${name}»`,
  "preset.deleteConfirm": (name: string) => `Удалить пресет «${name}»?`,
  "preset.execPathLabel": "Исполняемый файл (необязательно)",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "Оставьте пустым, чтобы использовать команду, настроенную для агента. Укажите путь, и только этот сеанс запустится с совместимой заменой.",
  "preset.saveLabel": "Сохранить как пресет",
  "preset.namePlaceholder": "Название пресета",
  "preset.iconChoose": "Выбрать значок",
  "preset.iconClear": "Убрать",
  "preset.iconHint":
    "Лучше всего подходят квадратные изображения; остальные обрезаются и масштабируются до 64x64.",
  "tree.permissionSkipLabel": "Пропускать все подтверждения разрешений", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "Запускает с флагом обхода этого агента (напр. Claude --dangerously-skip-permissions; Codex также отключает песочницу). Применяется при каждом запуске — используйте с осторожностью.",
  "tree.permissionUnsupported":
    "OpenCode управляет разрешениями через файл конфигурации — флага запуска нет, поэтому опция неприменима.",
  "tree.permissionUnsupportedPi":
    "Pi по замыслу выполняет инструменты без запросов разрешений — опция неприменима.",

  // Диалог «Новая сессия агента»
  "newAgent.desc":
    "При желании задайте имя сессии и добавьте свои аргументы запуска (передаются команде агента, напр. --model opus). Оставьте оба поля пустыми и нажмите Enter, чтобы запустить как обычно.", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "Пакетное удаление", // Batch Delete
  "tree.deleteProjectTitle": "Удалить проект", // Delete Project
  "tree.deleteGroupTitle": "Удалить группу", // Delete Group
  "tree.deleteSessionTitle": "Удалить сессию", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `Удалить ${n} ${plural(n, "выбранный элемент", "выбранных элемента", "выбранных элементов")} (проекты/группы каскадно удаляют свои подгруппы и сессии)? Это действие необратимо.`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `Удалить проект «${name}»? Все его подгруппы и сессии тоже будут удалены. Это действие необратимо.`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `Удалить группу «${name}»? Все её подгруппы и сессии тоже будут удалены. Это действие необратимо.`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `Удалить сессию «${name}» (и все её дочерние сессии)? Это действие необратимо.`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "Название", // Name
  "info.type": "Тип", // Type
  "info.status": "Состояние", // Status
  "info.notYetCaptured": "Ещё не создан (фиксируется после первого запуска)", // Not yet generated (captured after first run)
  "info.sessionId": "ID сессии", // Session ID
  "info.projectId": "ID проекта", // Project ID
  "info.cwd": "Каталог", // Working dir
  "info.initCmd": "Команда", // Startup cmd
  "info.agentArgs": "Аргументы запуска", // Launch args
  "info.launchCmd": "Полная команда запуска", // Full launch command
  "info.permission": "Разрешения", // Permission
  "info.permissionSkip": "Пропускать все подтверждения", // Skip all confirmations
  "info.parentSessionId": "ID родителя", // Parent ID
  "info.termTitle": "Заголовок терминала", // Terminal title
  "info.notifications": "Уведомления", // Notifications
  "info.muted": "Тихий режим (не переходит в статус «Ожидает»)", // Muted (never enters Pending)
  "info.createdAt": "Создано", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `Результатов: ${count}`,
  "importSessions.selected": ({ count }: { count: number }) => `Выбрано: ${count}`,
  "importSessions.clearSelection": "Снять выделение",
  "importSessions.clearFilters": "Сбросить фильтры",
  "importSessions.agentFilter": "Фильтр по агенту",
  "importSessions.allAgents": "Все агенты",
  "importSessions.noHistory": "Для каталога этого проекта не найдено предыдущих сессий.",
  "importSessions.title": "Импорт сессий",
  "importSessions.description": "Найдите существующие сессии Codex, Claude, OpenCode, Pi, OMP, ZCode, DeepSeek и Kiro, рабочий каталог которых совпадает с каталогом проекта. Выберите сессии для добавления в проект, затем откройте нужную сессию, чтобы продолжить разговор. Просмотр истории Kiro пока поддерживается только для записей, содержащих исключительно текст.",
  "importSessions.search": "Поиск по названию, агенту или ID сессии",
  "importSessions.empty": "Подходящие сессии не найдены.",
  "importSessions.imported": "Уже импортирована",
  "importSessions.confirm": ({ count }: { count: number }) => `Импортировать (${count})`,
  "importSessions.success": ({ count }: { count: number }) => `Количество сессий, добавленных в проект: ${count}.`,
  "resume.title": "Возобновить сессию", // Resume Session
  "resume.desc":
    "Выберите тип агента и введите собственный session id агента; при открытии продолжится исходный диалог.", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "Тип агента", // Agent type
  "resume.sessionIdPlaceholder": "Session id диалога", // Conversation session id
  "resume.confirm": "Возобновить и открыть", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "Новая сессия worktree…", // New Worktree Session…
  "worktree.worktreeNameLabel": "Имя worktree", // Worktree name
  "worktree.worktreeNameHint":
    "Используется как имя каталога worktree и ветки.", // Used as the worktree directory and branch name.
  "worktree.createFailed": "Не удалось создать worktree", // Couldn't create the worktree
  "worktree.noRepoRoot":
    "У этого проекта нет пригодного пути к git-репозиторию.", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "Нет", // None
  "worktreeSel.modeNew": "Новый", // New
  "worktreeSel.modeExisting": "Существующий", // Existing
  "worktreeSel.loading": "Загрузка worktree…", // Loading worktrees…
  "worktreeSel.empty": "В этом репозитории нет существующих worktree.", // No existing worktrees in this repository.
  "worktreeSel.loadFailed":
    "Не удалось получить список worktree (не git-репозиторий?).", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint":
    "Сессии, созданные в этой группе, по умолчанию будут использовать это worktree.", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "Переместить группу в worktree",
  "worktree.moveGroupHint":
    "Сессии, созданные в этой группе с этого момента, будут использовать этот worktree. Уже существующие сохранят свой каталог.",

  // ── Archive panel ──
  "archive.title": "Архив сессий", // Archived Sessions
  "archive.empty1": "Архивных сессий нет.", // No archived sessions.
  "archive.empty2":
    "Щёлкните сессию в боковой панели правой кнопкой и выберите «Архивировать сессию», чтобы убрать её сюда.", // Right-click a session in the sidebar…
  "archive.restore": "Восстановить как обычную сессию", // Restore to normal session
  "archive.export": "Экспортировать полный контекст в Markdown", // Export full context as Markdown
  "archive.deleteForever": "Удалить навсегда (вместе с записью)", // Delete permanently (with recording)
  "archive.pickOne":
    "Выберите архивную сессию слева, чтобы посмотреть стенограмму", // Select an archived session on the left…
  "archive.recordingEnd": "--- Конец записи ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) => `Не удалось прочитать запись: ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "Поиск в записи…", // Search in recording…
  "archive.searchTranscript": "Поиск по стенограмме…", // Search transcript…
  "archive.searchPlaceholder": "Поиск по архиву…", // Search archived content…
  "archive.msgCountAll": (n) =>
    `${n} ${plural(n, "сообщение", "сообщения", "сообщений")}`, // {n} messages
  "archive.msgCountFiltered": (shown, total) =>
    `${shown} / ${total} ${plural(total, "сообщение", "сообщения", "сообщений")}`, // {shown} / {total} messages
  "archive.you": "Вы", // You
  "archive.toolsUsed": (tools) => `Инструменты: ${tools}`, // Tools: {tools}
  "archive.noMatch": "Совпадающих сообщений нет", // No matching messages
  "archive.emptyTranscript": "Стенограмма пуста", // Transcript is empty
  "archive.loadingTranscript": "Загрузка стенограммы…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "Поиск сессий, истории и базы знаний…",
  "search.inLocationPlaceholder": (name) => `Поиск в ${name}…`, // Search in {name}…
  "search.allLocations": "Все проекты и коллекции", // All projects & collections
  "search.filterLocation": "Фильтр по проекту или коллекции", // Filter by project or collection
  "search.hint":
    "Поиск по содержимому сессий. Архивные по умолчанию исключены — отметьте «Включая архив», чтобы добавить их.", // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "Включая архив", // Include archived
  "search.includeArchivedHint":
    "Искать также в архивных сессиях (по умолчанию выкл.)", // Also search archived sessions (off by default)
  "search.searching": "Поиск…", // Searching…
  "search.progress": (sessions, bytes) => `Поиск… Проверено сессий: ${sessions} · Прочитано: ${bytes}`,
  "search.noResults": "Совпадений не найдено", // No matches found
  "search.sessionCount": (n) =>
    `${n} ${plural(n, "сессия", "сессии", "сессий")}`, // n sessions
  "search.matchCount": (n) =>
    `${n} ${plural(n, "совпадение", "совпадения", "совпадений")}`, // n matches
  "search.pickSession": "Выберите сессию слева, чтобы увидеть совпадения", // Select a session on the left to see its matches
  "search.openSession": "Открыть сессию", // Open session
  "search.backToResults": "Назад к результатам", // Back to results
  "search.archivedBadge": "В архиве", // Archived
  "search.summary": (m, s) =>
    `${m} ${plural(m, "совпадение", "совпадения", "совпадений")} · ${s} ${plural(s, "сессия", "сессии", "сессий")}`, // X matches · N sessions
  "search.pending": (n) =>
    `Индексация ещё не завершена для ${n} ${plural(n, "сессии", "сессий", "сессий")}, поэтому результаты могут быть неполными.`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `${n} из ${total}`, // N of M
  "search.roleTerminal": "Терминал", // Terminal
  "search.collapseGroup": "Свернуть", // Collapse
  "search.expandGroup": "Развернуть", // Expand
  "search.cappedNote": (l, total) => `${l} из ${total} доступно для перехода`, // L of total locatable
  "search.resultCount": (n) => `${n} ${plural(n, "результат", "результата", "результатов")}`,
  "search.scopeAll": "Все",
  "search.scopeSessions": "Сессии",
  "search.scopeContent": "Содержимое",
  "search.scopeKnowledge": "Знания",
  "search.sectionAttention": "Требуют внимания",
  "search.sectionRecent": "Открытые и недавние",
  "search.sectionSessions": "Сессии",
  "search.sectionContent": "Содержимое сессий",
  "search.sectionKnowledge": "База знаний",
  "search.sectionNotes": "Заметки",
  "search.sectionMemories": "Знания сессий",
  "search.recentQueries": "Недавние запросы",
  "search.clearRecent": "Очистить",
  "search.clearInput": "Очистить поиск",
  "search.viewAll": (n) => `Показать все (${n})`,
  "search.filterAgent": "Фильтр по типу",
  "search.allAgents": "Все типы",
  "search.badgeOpen": "Открыта",
  "search.badgeAttention": "Внимание",
  "search.openInArchive": "Открыть в архиве",
  "search.openEntry": "Открыть запись",
  "search.openNote": "Открыть заметку",
  "search.keyNavigate": "Навигация",
  "search.keyOpen": "Открыть",
  "search.keyScope": "Раздел",
  "search.keyClose": "Закрыть",
  "search.emptyLandingTitle": "Быстрый переход по VelaTerm",
  "search.emptyLandingDesc":
    "Находите сессии по имени или пути, выполняйте полнотекстовый поиск по истории и просматривайте заметки базы знаний.",
  "search.sectionAllSessions": "Все сессии",
  "search.emptyContentTitle": "Поиск по содержимому сессий",
  "search.emptyContentDesc":
    "Введите ключевые слова для полнотекстового поиска по истории диалогов и выводу терминала.",
  "search.emptyKnowledgeTitle": "Записей и заметок пока нет",
  "search.emptyKnowledgeDesc":
    "Записи базы знаний сессий и локальные Markdown-заметки появятся здесь после создания.",
  "search.emptyKnowledge":
    "Введите запрос для поиска записей базы знаний и локальных заметок.",
  "search.noKnowledgeResults": "Подходящие записи или заметки не найдены.",
  "search.lineLabel": (line) => `Строка ${line}`,

  // ── Center pane ──
  "center.noSession": "Нет сессии", // No session
  "center.createTerminal": "Создать терминал", // Create Terminal
  "center.startTitle": "Начать сессию", // Start a session
  "center.startHint": "Выберите сессию в боковой панели или начните новую.", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "Несохранённые изменения", // Unsaved changes
  "tab.newTerminal": "Новый терминал", // New terminal
  "tab.listTabs": "Список открытых вкладок",
  "tab.filterPlaceholder": "Фильтр открытых вкладок…",
  "tab.noMatchingTabs": "Подходящих вкладок нет",
  "tab.newDocument": "Новый документ", // New document
  "tab.bgTitle": (n) => `Фоновые вкладки: ${n} (процессы продолжают работать)`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `Фон ${n}`, // Background {n}
  "tab.scratchFallback": "(временный терминал)", // (scratch terminal)
  "tab.killBgTab": "Завершить эту фоновую вкладку (её процессы завершатся)", // Kill this background tab…
  "tab.newBrowserTab": "Новая вкладка", // New Tab
  "tab.refreshFile": "Обновить файл", // Refresh File
  "tab.closeOthers": "Закрыть другие вкладки", // Close Other Tabs
  "tab.closeRight": "Закрыть вкладки справа", // Close Tabs to the Right
  "tab.closeAll": "Закрыть все вкладки", // Close All Tabs
  "tab.sendToBackground": "Свернуть в фоновый режим", // Send to Background

  // ── Встроенный браузер ──
  "browser.back": "Назад", // Back
  "browser.forward": "Вперёд", // Forward
  "browser.reload": "Обновить", // Reload
  "browser.desktopOnly":
    "Вкладки браузера открываются только в настольном приложении.", // Browser tabs open in the desktop app only.
  "browser.stop": "Остановить загрузку", // Stop loading
  "browser.openExternal": "Открыть в системном браузере", // Open in system browser
  "browser.addressPlaceholder": "Введите URL или поисковый запрос", // Enter URL or search terms
  "browser.quickAccess": "Быстрый доступ", // Quick access
  "browser.loading": "Загрузка…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "Закрыть VelaTerm?", // Quit VelaTerm?
  "quit.closeWindowTitle": "Закрыть главное окно?", // Close the main window?
  "quit.body": "Все запущенные сеансы терминала и агента будут остановлены.", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "Открытые окна удалённого подключения также будут закрыты.", // Open remote windows will also be closed.
  "quit.saveWorkspace": "Сохранить рабочее пространство", // Save workspace
  "quit.saveWorkspaceHint":
    "В следующий раз откроются те же вкладки и разделения. Терминалы восстанавливаются, но не запускаются заново.", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "Закрыть", // Quit
  "dormant.body":
    "Восстановлено из сохранённого рабочего пространства. Процесс ещё не запущен.", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "Запустить", // Start
  "overlimit.title": (max) => `Превышен лимит фоновых вкладок (${max})`, // Background keep-alive over limit ({max})
  "overlimit.body":
    "All background tabs are working or awaiting your reply. Choose one to end:", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "End Selected", // End Selected
  "overlimit.keep": "Keep for Now", // Keep for Now
  "overlimit.earliest": "earliest", // earliest
  "overlimit.statusWorking": "working", // working
  "overlimit.statusAsking": "awaiting reply", // awaiting reply
  "overlimit.statusWaiting": "waiting", // waiting

  // ── Terminal pane ──
  "term.paste": "Вставить", // Paste
  "term.pasteUseShortcut": "Вставить (нажмите ⌘V)", // Paste (press ⌘V)
  "term.selectAll": "Выделить всё", // Select All
  "term.autoCopied": (n: number) => `Скопировано ${n} симв. · ⌘V`,
  "term.clear": "Очистить", // Clear
  "term.searchMenu": "Поиск…", // Search…  ⌘F
  "term.splitRight": "Разделить вправо", // Split right (⌘D)
  "term.splitDown": "Разделить вниз", // Split down (⌘⇧D)
  "term.closePane": "Закрыть панель", // Close split
  "term.redraw": "Перерисовать", // Redraw
  "pane.chatFontSettings": "Настройки шрифта диалога", // Conversation font settings
  "pane.termFontSettings": "Настройки шрифта терминала", // Terminal font settings
  "term.mirrorTooltip":
    "Зеркальный режим (размером управляет другой клиент). Нажмите, чтобы подогнать PTY под это окно", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) =>
    `⤢ Зеркало${dims} · нажмите, чтобы подогнать под окно`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) => `⤢ Зеркало${dims} · подогнать под окно`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `Не удалось загрузить ${n} ${plural(n, "изображение", "изображения", "изображений")}${lastError ? `: ${lastError}` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "Не удалось прочитать изображение из буфера обмена. Скопируйте его ещё раз и повторите попытку.",
  "term.starting": (agent) => `Запуск ${agent}…`, // Starting {agent}…
  "term.startFailed": (err) => `Не удалось запустить: ${err}`, // Failed to start: {err}

  // ── Карточка помощи с установкой агента ──
  "agentVersion.label": "Версия агента",
  "agentVersion.loading": "Проверка версии…",
  "agentVersion.unavailable": "Версия недоступна",
  "agentVersion.running": (version) => `Запущенная версия: ${version}`,
  "agentVersion.installed": (version) => `Установленная версия: ${version}`,
  "agentVersion.update": (version) => `Обновление: v${version}`,
  "agentVersion.upgrade": (version) => `Доступна версия ${version}. Открыть официальные инструкции по обновлению.`,
  "agentVersion.checkFailed": "Не удалось проверить обновления.",
  "agentVersion.upgradeAction": (version) => `Доступна версия ${version}. Нажмите, чтобы обновить.`,
  "agentUpdate.title": (label) => `Обновление ${label}`,
  "agentUpdate.commandHint": "VelaTerm выполнит встроенную команду обновления агента:",
  "agentUpdate.confirm": "Обновить",
  "agentUpdate.docs": "Официальная инструкция",
  "agentUpdate.running": "Идёт обновление…",
  "agentUpdate.background": "Это окно можно закрыть — обновление продолжится.",
  "agentUpdate.waiting": "Ожидание вывода…",
  "agentUpdate.succeeded": (label, version) => `${label} обновлён до v${version}.`,
  "agentUpdate.unchanged": (version) => `Команда завершилась, но установленная версия по-прежнему v${version}. Проверьте вывод выше.`,
  "agentUpdate.finished": "Команда обновления завершилась. Проверьте вывод выше.",
  "agentUpdate.failed": "Обновление не завершено. Проверьте вывод выше или скопируйте команду и выполните её в терминале.",
  "agentUpdate.broken": (label) => `После обновления ${label} не запускается, значит обновление не завершено. Проверьте вывод выше или переустановите ${label}.`,
  "agentUpdate.timedOut": "Обновление остановлено через 15 минут. Скопируйте команду и выполните её в терминале.",
  "agentUpdate.restartHint": "Этот диалог всё ещё использует предыдущую версию. Перезапустите агента, чтобы перейти на новую: диалог сохранится, а новая версия запустится при следующем сообщении.",
  "agentUpdate.restart": "Перезапустить агента",
  "agentUpdate.startFailed": "Не удалось начать обновление. Повторите попытку.",
  "agentInstall.title": (label) => `${label} не установлен`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `VelaTerm не нашёл ${label} в PATH. Установите его, чтобы запустить эту сессию.`, // couldn't find {label} on PATH
  "agentInstall.install": "Установить", // Install now
  "agentInstall.retry": "Запустить снова", // Retry launch
  "agentInstall.dismiss": "Установлю сам", // I'll do it myself
  "agentInstall.docs": "Документация", // Install docs
  "agentInstall.needsNode": "Требуется Node.js / npm", // Requires Node.js / npm
  "agentInstall.runInTerminal": "Выполните эту команду в терминале, чтобы установить агента, затем отправьте сообщение ещё раз.",
  "agentInstall.installing": "Установка…", // Installing…
  "agentInstall.installingDesc": "Идёт загрузка и установка. Это может занять несколько минут.", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "Установка не завершилась. Выполните эту команду в терминале, чтобы узнать причину, затем отправьте сообщение ещё раз.", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "После установки:", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `Путь к исполняемому файлу ${label} сохранён в настройках:`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) => `${label} установлен`, // {label} is installed
  "agentInstall.doneDesc": "Перезапустите эту сессию, чтобы начать работу.", // Relaunch this session to start using it.
  "agentInstall.restartNow": "Перезапустить сейчас", // Relaunch now
  "agentInstall.later": "Позже", // Later
  "agentInstall.pathLabel": "Путь к исполняемому файлу", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "Установлено вне PATH? Укажите полный путь к исполняемому файлу.", // Already installed outside PATH?
  "agentInstall.pathSave": "Использовать этот путь", // Use this path
  "agentInstall.pathBrowse": "Обзор…", // Browse…
  "agentInstall.openTerminal": "Установить в терминале",
  "agentInstall.cancelling": "Отмена…",
  "agentInstall.phaseDownload": "Загрузка",
  "agentInstall.phaseExtract": "Распаковка",
  "agentInstall.phaseVerify": "Проверка",
  "agentInstall.phaseRemove": "Удаление…",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} МБ`,
  "agentInstall.progressDownloaded": (done: string) => `Загружено ${done} МБ`,
  "agentInstall.notInstalledBadge": "Не установлен",
  "agentInstall.statusInstalled": "Установлен",
  "agentInstall.statusManaged": "Установлен через VelaTerm",
  "agentInstall.statusCustom": "Особый путь",
  "agentInstall.statusBroken": "Не удаётся запустить",
  "agentInstall.reinstall": "Переустановить",
  "agentInstall.removeManaged": "Удалить",
  "agentInstall.managedReadyDesc": (label: string) =>
    `VelaTerm загрузил и проверил ${label}. Перезапустите эту сессию, чтобы начать работу.`,
  "agentInstall.errNetwork":
    "Не удалось загрузить установочный пакет. Проверьте подключение к сети и повторите попытку.",
  "agentInstall.errChecksum":
    "Загруженный пакет не прошёл проверку целостности. Повторите попытку.",
  "agentInstall.errCorrupt":
    "Не удалось распаковать загруженный установочный пакет. Повторите попытку.",
  "agentInstall.errBroken":
    "Установка завершена, но исполняемый файл не запустился. Попробуйте переустановить агента или обратитесь к официальной документации.",
  "agentInstall.errNodeMissing":
    "Для установки этого агента требуются Node.js и npm. Сначала установите Node.js, затем повторите попытку.",
  "agentInstall.errIo":
    "Не удалось записать файлы установки на диск. Проверьте свободное место и права доступа.",
  "agentInstall.errFailed":
    "Не удалось завершить установку. Повторите попытку или выполните приведённую ниже команду в терминале.",
  "agentInstall.errUnsupported":
    "Автоматическая установка этого агента недоступна в вашей системе.",
  "agentInstall.errBusy":
    "Другая операция установки для этого агента ещё завершается. Подождите немного.",
  "agentInstall.errRemoveFailed":
    "Не удалось удалить установленные файлы. Закройте запущенные сессии и повторите попытку.",
  "agentInstall.errInUse": (label: string) =>
    `Перед удалением этой установки закройте запущенные сессии ${label}.`,
  "agentInstall.errDiskFull": (mb: string) =>
    `Недостаточно свободного места на диске (требуется не менее ${mb} МБ). Освободите место и повторите попытку.`,
  "agentInstall.outdatedTitle": (label: string) => `Требуется обновление ${label}`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `Установленная версия ${label} (v${current}) ниже минимально поддерживаемой версии (v${minimum}) для режима диалога.`,
  "agentInstall.updateNow": "Обновить сейчас",
  "agentInstall.updateAvailable": "Обновить",
  "agentInstall.statusOutdated": "Нужно обновление",
  "agentInstall.catalogInstalled": (count: number) => `Установлено (${count})`,
  "agentInstall.catalogAvailable": (count: number) => `Доступно для установки (${count})`,
  "agentInstall.catalogRefresh": "Обновить",
  "agentInstall.catalogRefreshing": "Обновление…",
  "agentInstall.catalogConfigure": "Настроить",
  "agentInstall.catalogHideConfig": "Готово",
  "agentInstall.autoUpdateLabel": "Автоматически обновлять агенты, установленные VelaTerm",
  "agentInstall.autoUpdateHint":
    "Незаметно загружает новые версии в фоновом режиме при использовании агента, управляемого VelaTerm, не прерывая активные сессии.",
  "search.placeholder": "Поиск в терминале", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "Визуальный", // WYSIWYG
  "doc.visual": "Визуальный",
  "doc.source": "Исходный код",
  "doc.compare": "Сравнение",
  "doc.editorLoadFailed": "Не удалось загрузить редактор Markdown.",
  "doc.imageOnly": "Здесь можно вставлять только файлы изображений.",
  "doc.searchPlaceholder": "Поиск", // Find
  "doc.searchReplacePlaceholder": "Замена", // Replace
  "doc.searchReplace": "Заменить", // Replace
  "doc.searchReplaceAll": "Все", // All
  "doc.searchNoMatch": "Нет совпадений", // No results
  "doc.searchCaseSensitive": "Учитывать регистр", // Match case
  "doc.searchToggleReplace": "Переключить замену", // Toggle replace
  "doc.fileTree": "Дерево файлов", // File tree
  "doc.treeUp": "Родительская папка", // Parent folder
  "doc.sidebar": "Боковая панель", // Sidebar
  "doc.unsaved": "Не сохранено", // Unsaved
  "doc.saveAsTitle": "Сохранить как", // Save As
  "doc.saveAsName": "Имя файла", // File name
  "doc.outline": "Структура", // Outline
  "doc.outlineEmpty": "Нет заголовков", // No headings
  "doc.saving": "Сохранение…", // Saving…
  "doc.overwriteConfirm":
    "Файл с таким именем уже существует. Нажмите «Перезаписать», чтобы заменить его.", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "Сохранить", // Save
  "doc.externalChanged":
    "Файл изменён на диске (у вас есть несохранённые локальные изменения).", // The file was modified on disk…
  "doc.reloadDiscard": "Перезагрузить (отбросить мои изменения)", // Reload (discard my changes)
  "doc.externalChangedClean": "Файл изменён на диске.", // The file was modified on disk.
  "doc.reload": "Перезагрузить", // Reload
  "doc.ignore": "Игнорировать", // Ignore
  "doc.loadingFile": (title) => `Загрузка ${title}…`, // Loading {title}…
  "doc.closeTitle": "Закрыть документ", // Close Document
  "doc.unsavedBody": (title) => `В «${title}» есть несохранённые изменения.`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "Сохранить и закрыть", // Save & Close
  "doc.closeNoSave": "Закрыть без сохранения", // Close Without Saving
  "doc.conflictTitle": "Конфликт сохранения", // Save Conflict
  "doc.conflictBody":
    "Файл на диске был изменён извне. Всё равно перезаписать текущим содержимым?", // The file on disk was modified externally…
  "doc.overwrite": "Перезаписать", // Overwrite
  "doc.saveFailed": (err) => `Не удалось сохранить: ${err}`, // Save failed: {err}
  "doc.closeTab": "Закрыть вкладку", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `Только чтение: показаны первые 10 МБ из ${size}. Сохранение отключено, чтобы не перезаписать остальную часть файла.`,
  "doc.imgLoading": (title, size) => `Загрузка ${title} (${size})…`, // Loading {title} ({size})…
  "doc.imgBeingWritten":
    "Файл сейчас записывается; он будет перезагружен автоматически, как только запись завершится.", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed":
    "Не удаётся отобразить это изображение (неподдерживаемый или повреждённый формат).", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "Вписать", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed":
    "Не удалось загрузить этот медиафайл. Возможно, он был перемещён или удалён.", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed":
    "Невозможно воспроизвести этот медиафайл в VelaTerm (формат или кодек не поддерживается).", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview":
    "Файлы этого типа нельзя просмотреть в VelaTerm.", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "Экспорт в PDF", // Export PDF
  "doc.diagramError": "Ошибка диаграммы", // Diagram error
  "doc.frontMatter": "Метаданные YAML", // Front matter
  "doc.focusMode": "Режим фокусировки", // Focus Mode
  "doc.typewriterMode": "Режим печатной машинки", // Typewriter Mode
  "doc.statsLabel": "Статистика документа", // Document statistics
  "doc.statWords": (n: number, count: string) => `${count} ${plural(n, "слово", "слова", "слов")}`, // N words
  "doc.statCharacters": (n: number, count: string) => `${count} ${plural(n, "символ", "символа", "символов")}`, // N characters
  "doc.statLines": (n: number, count: string) => `${count} ${plural(n, "строка", "строки", "строк")}`, // N lines
  "doc.statMinutes": (_n: number, count: string) => `${count} мин чтения`, // N min read

  // ── Right information panel ──
  "panel.noSession": "Сессия не выбрана", // No session selected
  "panel.collapseSection": "Свернуть раздел", // Collapse section
  "panel.expandSection": "Развернуть раздел", // Collapse section
  "panel.openInEditor": "Открыть в редакторе", // Open in Editor
  "panel.openInEditorTooltip":
    "Открыть в редакторе документов в центральной панели (как команда view)", // Open in the document editor…
  "panel.preview": "Предпросмотр", // Preview
  "panel.cantRead": "(не удаётся прочитать этот файл)", // (cannot read this file)
  "panel.binary": "(двоичный файл, предпросмотра нет)", // (binary file, no preview)
  "panel.truncated": "\n…(содержимое обрезано)", // …(content truncated)
  "panel.showHidden": "Показать скрытые файлы", // Show hidden files
  "panel.hideHidden": "Скрыть скрытые файлы", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "Новый файл", // New File
  "files.newFolder": "Новая папка", // New Folder
  "files.addFolder": "Добавить папку в рабочее пространство", // Add Folder to Workspace
  "files.addFolderConfirm": "Добавить папку", // Add Folder
  "files.removeFolder": "Убрать папку из рабочего пространства", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "Эта папка уже открыта в дереве файлов.", // This folder is already open in the file tree.
  "files.folderMissing": "Отсутствует", // Missing
  "files.nameLabel": "Имя", // Name
  "files.newTooltip": "Новый файл или папка", // New file or folder
  "files.openInTerminal": "Open in Terminal",
  "files.collapseAll": "Свернуть все", // Collapse All
  "files.openInBrowser": "Открыть в файловом браузере",
  "files.revealInFinder": "Show in File Manager",
  "files.copyPath": "Copy Path",
  "files.copyRelPath": "Copy Relative Path",
  "files.filterPlaceholder": "Filter files…",
  "files.filterTruncated": "Показаны только первые совпадения. Введите больше символов, чтобы уточнить фильтр.",
  "files.dblClickOpen": "Двойной клик, чтобы открыть",
  "files.deleteConfirm": (name) =>
    `Удалить «${name}»? Это действие нельзя отменить.`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) =>
    `Удалить ${count} ${plural(count, "элемент", "элемента", "элементов")}? Это действие нельзя отменить.`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "Элемент уже существует", // Item already exists
  "files.pasteConflictBody": (name) =>
    `Элемент с именем «${name}» уже существует в целевой папке.`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `${current} из ${total}`, // {current} of {total}
  "files.pasteConflictApplyAll": "Применить ко всем оставшимся конфликтам", // Apply to all remaining conflicts
  "files.pasteReplace": "Заменить", // Replace
  "files.pasteSkip": "Пропустить", // Skip
  "files.pasteKeepBoth": "Оставить оба", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "Передача файлов", // Transfers
  "transfer.download": "Скачать", // Download
  "transfer.upload": "Загрузить файлы…", // Upload Files…
  "transfer.uploadTooltip": "Загрузить файлы в эту папку", // Upload files to this folder
  "transfer.clear": "Очистить", // Clear
  "transfer.cancelled": "Отменено", // Cancelled
  "transfer.failed": "Ошибка", // Failed
  "transfer.stalled": "Переподключение…", // Reconnecting…
  "transfer.downloading": "Скачивание…", // Downloading…
  "transfer.savedToDownloads": "Сохранено в папке «Загрузки»", // Saved to Downloads
  "transfer.foldersUnsupported": "Папки загрузить нельзя.", // Folders can't be uploaded.
  "drop.browserFilesHint": "В браузере сюда можно перетащить только изображения. Другие файлы сначала загрузите в проект.", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "В браузере сюда можно вставить только изображения. Другие файлы сначала загрузите в проект.", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "files.copyFailed": "Не удалось скопировать некоторые файлы. Убедитесь, что они ещё существуют и что у вас есть права на запись в эту папку.", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "Не удалось вставить некоторые элементы. Убедитесь, что исходные файлы существуют и у вас есть права на запись в эту папку.", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) =>
    `${n} ${plural(n, "сессия", "сессии", "сессий")}`, // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `Нажмите, чтобы показать в боковой панели только сессии «${label}» (нажмите ещё раз, чтобы сбросить)`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `Фон ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `Фоновые вкладки (лимит ${max}; при превышении автоматически завершается самая старая неактивная)`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) =>
    `Фоновая вкладка завершена: ${name} (превышен лимит)`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) =>
    `Удалённый доступ через браузер включён: ${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "Права: спрашивать", // Perms: Ask
  "statusbar.permSkip": "Права: пропускать", // Perms: Skip
  "statusbar.notifyOn": "Notify: On", // TODO translate
  "statusbar.notifyOff": "Notify: Off", // TODO translate
  "statusbar.zoomGroup": "Масштаб интерфейса",
  "statusbar.zoomOut": "Уменьшить",
  "statusbar.zoomIn": "Увеличить",
  "statusbar.zoomEdit": "Масштаб интерфейса · Нажмите, чтобы ввести процент (80–200 %)",
  "statusbar.zoomInput": "Масштаб интерфейса в процентах, от 80 до 200",
  "statusbar.permTooltip":
    "Режим прав этой сессии · нажмите, чтобы изменить (только эта сессия)", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "Права этой сессии", // This session's permissions
  "statusbar.permOptAsk": "Спрашивать каждый раз (по умолчанию)", // Ask each time (default)
  "statusbar.permScopeHint":
    "Применяется только к этой сессии. Для глобальных настроек перейдите в Настройки ▸ Агенты.", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "Права изменены. Чтобы применить, нужно перезапустить сессию. Перезапуск продолжит текущий диалог, но прервёт выполняемую задачу. Перезапустить сейчас?", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "Перезапустить", // Restart now
  "statusbar.permRestartLater": "Позже", // Later
  "statusbar.permScopeTitle": "Применить к?", // Apply to?
  "statusbar.permScopeSession": "Только эта сессия", // This session only
  "statusbar.permScopeGlobal": "Глобально по умолчанию", // Global default
  "statusbar.permScopeGlobalHint":
    "Применяется сейчас к этой сессии и становится значением по умолчанию для будущих новых сессий этого типа (синхронизировано с настройками).", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ В работе…", // ⏳ Working…
  "notify.asking": "❓ Требуется ваше подтверждение", // ❓ Needs your confirmation
  "notify.waiting": "✅ Ответ готов", // ✅ Replied
  "store.subtask": "Подзадача", // Subtask
  "store.splitPane": "Панель", // Split
  "export.failedTitle": "Не удалось экспортировать сессию", // Failed to export session
  "export.contextSuffix": "контекст", // context

  // ── Error panel ──
  "err.renderTitle": "Ошибка отрисовки", // Rendering Error
  "err.renderDesc":
    "Произошла непредвиденная ошибка. Сведения ниже помогут найти причину.", // An unexpected error occurred…
  "err.reload": "Перезагрузить", // Reload
  "err.uncaughtTitle": "Неперехваченная ошибка", // Uncaught Error
  "err.uncaughtDesc": "Сведения ниже помогут найти причину.", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser":
    "Воспроизведение записей в браузере пока не поддерживается", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) =>
    `Не удалось загрузить изображение (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "Показать",
  "login.hidePassword": "Скрыть",
  "login.passwordSaveFailed": "Соединение установлено, но не удалось сохранить пароль на этом устройстве. Повторите попытку.",
  "login.connecting": "Подключение…", // Connecting…
  "login.remoteAccess": "Удалённый доступ", // Remote Access
  "login.desc": "Введите пароль доступа, чтобы подключиться к этому терминалу.", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "Пароль доступа", // Access password
  "login.connect": "Подключиться", // Connect
  "login.wrongPassword": "Неверный пароль", // Wrong password
  "login.rateLimited":
    "Слишком много попыток. Подождите минуту и попробуйте снова.", // Too many attempts. Please wait a minute and try again.
  "login.failed": "Не удалось войти, попробуйте ещё раз", // Login failed, please try again
  "login.pairingRequired":
    "Этот сервер требует ссылку для сопряжения. Откройте ссылку, созданную в панели «Удалённый доступ» настольного приложения.", // This server requires a pairing link
  "login.authFailed":
    "Ошибка аутентификации. Проверьте пароль доступа или откройте новую ссылку для сопряжения, если её создали заново.", // Authentication failed, check password or use a new pairing link
  "dir.title": "Выбор каталога проекта", // Choose Project Directory
  "dir.up": "На уровень вверх", // Up one level
  "dir.newFolder": "Новая папка", // New Folder
  "dir.newFolderPlaceholder": "Имя папки", // Folder name
  "dir.empty": "(пустая папка)", // (empty folder)
  "dir.noMatch": "Нет совпадений", // No matching items
  "dir.showHidden": "Показать скрытые элементы", // Show hidden items
  "dir.importing": "Импорт…", // Importing…
  "dir.choose": "Выбрать", // Choose
  "dir.back": "Назад", // Back
  "dir.forward": "Вперёд", // Forward
  "dir.editPath": "Ввести путь", // Type a Path
  "dir.pathLabel": "Путь к папке", // Folder path
  "dir.filter": "Фильтр", // Filter
  "dir.places": "Быстрый доступ", // Places
  "dir.sectionLocations": "Расположения", // Locations
  "dir.sectionDrives": "Этот компьютер", // This PC
  "dir.sectionProjects": "Проекты", // Projects
  "dir.sectionRecent": "Недавние", // Recent
  "dir.placeHome": "Домашняя папка", // Home
  "dir.placeComputer": "Компьютер", // Computer
  "dir.placeFileSystem": "Файловая система", // File System
  "dir.cantOpen": "Не удаётся открыть эту папку.", // This folder cannot be opened.
  "dir.backTo": (path: string) => `Вернуться в ${path}`, // Back to ${path}
  "dir.goHome": "Перейти в домашнюю папку", // Go to Home
  "dir.folder": "Папка", // Folder
  "location.label": "Расположение", // Location
  "location.browse": "Обзор…", // Browse…
  "location.pickerTitle": "Выбор расположения", // Choose Location
  "location.ready": "Здесь будет создана новая папка.", // A new folder will be created here.
  "location.checking": "Проверка…", // Checking…
  "location.missing": (path: string) => `Путь ${path} не существует или недоступен.`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "Введите полный путь.", // Enter a full path.
  "location.exists": "Файл или папка с таким именем уже существует.", // A file or folder with this name already exists.
  "dir.go": "Перейти", // Go
  "dir.pathPending": "Нажмите Enter или «Перейти», чтобы открыть этот путь.", // Press Enter or Go to open this path.
  "dir.selectedFolder": "Выбранная папка", // Selected folder
  "dir.openFolder": "Открыть папку", // Open Folder
  "location.local": "Локально", // Local
  "location.server": "Сервер", // Server
  "location.host": "Неизвестный хост", // Unknown host
  "location.unknownOs": "Неизвестная система", // Unknown system
  "location.hostUnavailable": "Сведения о хосте недоступны.", // Host information is unavailable.
  "location.invalidName": "Это имя нельзя использовать.", // This name cannot be used.
  "location.validationFailed": "Не удалось проверить это расположение.", // This location could not be checked.
  "location.enterTarget": "Введите расположение и имя.", // Enter a location and a name.
  "location.createTo": "Создать в", // Create at
  "clone.destination": "Клонировать в", // Clone to
  "clone.ready": "Можно клонировать", // Ready to clone
  "clone.defaultBranch": "Ветка по умолчанию", // Default branch
  "createProject.createdRetry": "Папка создана, но импортировать проект не удалось.", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "Повторить импорт", // Retry Import
  "doc.saveTo": "Сохранить в", // Save to
  "doc.saveAsReopen": "Чтобы сохранить, снова откройте «Сохранить как» из документа.", // Open Save As again from the document to save it.
  "clone.cancelClone": "Отменить клонирование", // Cancel Clone
  "conn.reconnecting": "Соединение потеряно, переподключение…", // Connection lost, reconnecting…
  "conn.reconnectNow": "Переподключиться сейчас", // Reconnect now
  "conn.retrying": "Переподключение…", // Reconnecting…
  "conn.sshReconnecting": "SSH-соединение потеряно, туннель восстанавливается…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown":
    "SSH-соединение разорвано — нажмите «Переподключиться сейчас», чтобы повторить", // SSH link is down — press Reconnect now to try again
  "reqerr.title": "Ошибка запроса", // Request failed
  "reqerr.dismiss": "Закрыть", // Dismiss
  // ── Error Log panel ──
  "errlog.title": "Журнал ошибок", // Error Log
  "errlog.empty": "Нет записанных ошибок.", // No errors recorded.
  "errlog.copyAll": "Копировать всё", // Copy all
  "errlog.clear": "Очистить", // Clear
  "errlog.close": "Закрыть", // Close

  // ── Mobile ──
  "agentPicker.title": "Новый сеанс агента",
  "agentPicker.search": "Поиск агентов и пресетов",
  "agentPicker.sibling": "На том же уровне",
  "agentPicker.child": "Дочерний сеанс",
  "agentPicker.targetSibling": (session: string, location: string) => `Создать на одном уровне с «${session}» в ${location}.`,
  "agentPicker.targetChild": (session: string, location: string) => `Создать внутри «${session}» в ${location}.`,
  "agentPicker.targetProject": (project: string) => `Создать в ${project}.`,
  "agentPicker.noProject": "Выберите или откройте проект, чтобы создать сеанс агента.",
  "agentPicker.selectProject": "Выбрать проект",
  "agentPicker.recent": "Последний выбор",
  "agentPicker.noResults": (query: string) => `Агенты и пресеты по запросу «${query}» не найдены.`,
  "agentPicker.loadFailed": "Не удалось загрузить агентов и пресеты. Повторите попытку.",
  "agentPicker.placementHint": "В поле поиска: Tab — смена уровня; ↑/↓ — выбор; Enter — создание. Esc — закрытие.",
  "agentPicker.invalidTarget": "Выбранная группа или родительский сеанс больше недоступны. Выберите проект заново.",
  "agentPicker.creating": "Создание…",
  "mobile.backConnections": "К списку подключений",
  "mobile.loadSlow": "Загрузка занимает больше времени, чем ожидалось. Можно повторить попытку или вернуться к списку подключений.",
  "mobile.connectionUnavailable": "Подключение недоступно",
  "mobile.pushTitle": "Уведомления о задачах",
  "mobile.pushHint": "Уведомления показывают название сеанса и краткий фрагмент ответа, в том числе в фоновом режиме и при заблокированном экране. Этот текст передаётся на velaterm.com и в сервис push-уведомлений. Пароли подключения и закрытые ключи SSH не отправляются.",
  "mobile.pushEnable": "Включить уведомления",
  "mobile.pushDisable": "Выключить уведомления",
  "mobile.pushTest": "Отправить тестовое уведомление",
  "mobile.pushTestSent": "Тестовое уведомление добавлено в очередь. Проверьте центр уведомлений системы.",
  "mobile.pushDisabled": "Фоновые уведомления выключены.",
  "mobile.pushEnabled": "Фоновые уведомления включены.",
  "mobile.pushNotConfigured": "В этой сборке не настроен сервис push-уведомлений.",
  "mobile.pushDenied": "Разрешите уведомления в настройках системы.",
  "mobile.pushRegistrationFailed": "Не удалось зарегистрировать устройство. Повторите попытку.",
  "mobile.pushRelayUnavailable": "Сервис доставки уведомлений недоступен. Повторите попытку.",
  "mobile.pushHostUnavailable": "На удалённом хосте ещё не включены фоновые уведомления. Обновите хост и подключитесь заново.",
  "mobile.pushDisclosure": "Для фоновых уведомлений используются Getui и push-сервис производителя устройства. Для доставки они обрабатывают идентификаторы устройства, сведения о сети, названия сеансов и краткие фрагменты ответов. Пароли подключения и закрытые ключи SSH не отправляются.",
  "mobile.pushConnectHint": "После включения уведомлений откройте каждое нужное подключение один раз, чтобы оформить подписку.",
  "mobile.pushTarget": "Подключение для проверки",
  "mobile.copyConnection": "Копировать и изменить",
  "mobile.copyConnectionHint": "Измените настройки на основе этого подключения. Сохранённые учётные данные будут безопасно перенесены. Исходное подключение не изменится; при совпадении настроек будет использовано существующее подключение.",
  "mobile.copyConnectionReused": "Эти настройки уже сохранены. Существующее подключение оставлено без изменений.",
  "mobile.inputOptions": "Параметры сообщения",
  "mobile.connections": "Управление подключениями",
  "mobile.more": "Другие действия",
  "mobile.empty1": "Нет сеансов.", // No sessions.
  "mobile.noMatch": "Нет подходящих сеансов", // No matching sessions
  "mobile.empty2":
    "Создайте сеанс в настольном приложении или в браузере на компьютере. Он появится здесь автоматически.", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ Назад", // ‹ Back
  "mobile.selCopy": "Копировать", // Copy
  "mobile.selCancel": "Отмена", // Cancel
  "mobile.compose": "Написать сообщение",
  "mobile.composePlaceholder": "Введите сообщение для терминала",
  "mobile.showTranscript": "Стенограмма",
  "mobile.showTerminal": "Терминал",
  "mobile.newSession": "Новый сеанс",
  "mobile.newTerminal": "Новый терминал",
  "mobile.directInput": "Прямой ввод с клавиатуры",
  "mobile.workspaceTools": "Рабочая область",
  "mobile.filesTab": "Файлы",
  "mobile.gitTab": "Git",
  "mobile.infoTab": "Сведения",
  "mobile.switchServer": "Подключения",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "Подключение по SSH…",
  "mobile.phaseConfirming": "Подтвердите отпечаток хоста",
  "mobile.phasePreparing": "Проверка или подготовка удалённого сервиса…",
  "mobile.phaseForwarding": "Открытие SSH-туннеля…",
  "mobile.phaseReady": "Подключено",
  "mobile.phaseDisconnected": "Отключено",
  "mobile.phaseError": "Ошибка подключения",
  "mobile.accountAndLogin": "Аккаунт и вход",
  "mobile.connectionService": "Сервис подключений недоступен",
  "mobile.nativeOnly": "Подключение доступно только в приложении для iOS или Android. В браузере можно лишь просмотреть интерфейс.",
  "mobile.managedRemotely": "Проектами и сеансами управляет удалённый сервис.",
  "mobile.buildInfo": (version: string, time: string) => `Приложение v${version} · Сборка от ${time}`,
  "mobile.myDevices": "Мои устройства",
  "mobile.account": "Аккаунт",
  "mobile.signedInHint": "Вы вошли в аккаунт. Можно просматривать рабочие пространства, проекты и сеансы, которыми делятся устройства этого аккаунта.",
  "mobile.manageAccount": "Управление аккаунтом",
  "mobile.signOut": "Выйти",
  "mobile.viewMyDevices": "Мои устройства",
  "mobile.noDevices": "На устройствах ещё не выполнен вход в этот аккаунт.",
  "mobile.online": "В сети",
  "mobile.offline": "Не в сети",
  "mobile.deviceNotSharing": "Это устройство пока не предоставляет общий доступ к содержимому.",
  "mobile.scopeMachine": "Всё рабочее пространство",
  "mobile.scopeProject": "Проект",
  "mobile.scopeSession": "Сеанс",
  "mobile.sharingNotReady": "Общий доступ к содержимому ещё не готов. Проверьте настройки общего доступа на этом устройстве.",
  "mobile.deviceOffline": "Устройство не в сети. Откройте на нём VelaTerm и поддерживайте подключение к сети.",
  "mobile.viewShared": "Открыть общее содержимое →",
  "mobile.devicesUnavailable": "Не удалось загрузить список устройств. Повторите попытку.",
  "mobile.accountUnavailable": "Не удалось загрузить состояние аккаунта. Проверьте подключение к сети и повторите попытку.",
  "mobile.signInTitle": "Вход в VelaTerm",
  "mobile.signInHint": "Войдите с помощью электронной почты и пароля или стороннего аккаунта, чтобы видеть свои устройства и общее содержимое.",
  "mobile.signIn": "Войти",
  "mobile.checkSignIn": "Проверить статус входа",
  "mobile.waitingSignIn": "Ожидание подтверждения входа…",
  "mobile.workspaceTitle": "Ваше рабочее пространство",
  "mobile.workspaceHint": "Подключитесь к удалённому хосту и продолжите работу.",
  "mobile.newSsh": "+ SSH-подключение",
  "mobile.newUrl": "+ Подключение по URL",
  "mobile.scanToConnect": "Подключиться по QR-коду",
  "mobile.noConnections": "Сохранённых подключений пока нет. Добавьте подключение по SSH или URL либо откройте «Мои устройства», чтобы увидеть содержимое, которым делятся устройства вашего аккаунта.",
  "mobile.tapToConnect": "Нажмите для подключения →",
  "mobile.webPasswordSaved": "Пароль доступа сохранён",
  "mobile.deleteConnectionTitle": "Удалить подключение",
  "mobile.deleteConnectionConfirm": (name: string) => `Удалить «${name}» и сохранённые для него учётные данные? Удалённые проекты не будут удалены.`,
  "mobile.connectionMissing": "Подключение не найдено",
  "mobile.editConnection": "Изменить подключение",
  "mobile.addSshHost": "Добавить SSH-подключение",
  "mobile.addUrlConnection": "Добавить подключение по URL",
  "mobile.connectionName": "Название подключения",
  "mobile.serviceUrl": "Адрес сервиса",
  "mobile.scanToFill": "Заполнить по QR-коду",
  "mobile.openingCamera": "Открытие камеры…",
  "mobile.scanCancelled": "Сканирование отменено",
  "mobile.scanDone": "Адрес сервиса найден. Проверьте его, затем сохраните подключение и подключитесь.",
  "mobile.scanNativeOnly": "Сканирование QR-кодов доступно только в приложении для iOS или Android.",
  "mobile.webPasswordOptional": "Пароль доступа (необязательно)",
  "mobile.keepPassword": "Оставьте пустым, чтобы сохранить текущий пароль",
  "mobile.webPasswordLater": "Его можно ввести и после подключения",
  "mobile.webPasswordSavedHint": "Пароль доступа сохранён и используется автоматически при повторном подключении. Если оставить поле пустым, сохранённый пароль останется без изменений.",
  "mobile.webPasswordStorageHint": "Пароль хранится в защищённом хранилище телефона. Его также можно сохранить при вводе после подключения.",
  "mobile.sshHost": "SSH-хост",
  "mobile.sshHostPlaceholder": "Имя хоста или IP-адрес",
  "mobile.sshPort": "Порт SSH",
  "mobile.username": "Имя пользователя",
  "mobile.authMethod": "Аутентификация",
  "mobile.authPassword": "Пароль",
  "mobile.authKeyAndroid": "Закрытый ключ (OpenSSH Ed25519 / RSA)",
  "mobile.authKey": "Закрытый ключ (OpenSSH Ed25519)",
  "mobile.sshPassword": "Пароль SSH",
  "mobile.privateKey": "Закрытый ключ",
  "mobile.keepPrivateKey": "Оставьте пустым, чтобы сохранить закрытый ключ",
  "mobile.pastePrivateKey": "Вставьте закрытый ключ OpenSSH",
  "mobile.passphraseOptional": "Парольная фраза ключа (необязательно)",
  "mobile.keepPassphrase": "Оставьте пустым, чтобы сохранить текущую парольную фразу",
  "mobile.sshSecretSavedHint": "Учётные данные SSH находятся в защищённом хранилище телефона. Чтобы сохранить их, оставьте поля пустыми при редактировании.",
  "mobile.remoteService": "Удалённый сервис",
  "mobile.serviceAuto": "Найти сервис VelaTerm автоматически",
  "mobile.serviceManual": "Использовать порт существующего сервиса",
  "mobile.remotePort": "HTTP-порт на loopback-интерфейсе удалённого хоста",
  "mobile.webPasswordAutoHint": "Пароль доступа сохранён и используется автоматически при повторном подключении.",
  "mobile.prepareService": "Скачать и запустить сервис VelaTerm, если доступного сервиса нет",
  "mobile.prepareServiceHint": "При автоматической подготовке исполняемый файл с проверенной подписью, конфигурация и журналы записываются в ~/.velaterm/ на удалённом хосте, а сервис остаётся запущенным. Для этого нужны Python 3 и OpenSSL с поддержкой Ed25519. Для повторного использования существующего сервиса или указания его порта эти инструменты не требуются.",
  "mobile.saveConnection": "Сохранить подключение",
  "mobile.saveAndConnect": "Сохранить и подключиться",
  "mobile.loginOpening": "Открытие страницы входа в браузере…",
  "mobile.loginFinishInBrowser": "Завершите вход в окне браузера, затем вернитесь в приложение.",
  "mobile.loginChecking": "Проверка статуса входа…",
  "mobile.loginSuccess": "Вход выполнен.",
  "mobile.loginWaiting": "Ожидание подтверждения входа. После завершения входа сведения об аккаунте и список устройств обновятся автоматически.",
  "mobile.loginExpired": "Срок действия запроса на вход истёк. Войдите снова.",
  "mobile.loginRetrying": "Сервис аккаунтов временно недоступен. Выполняется повторная попытка. Входить заново не нужно.",

  // ── Other shared components ──
  "splitter.dragToResize": "Перетащите, чтобы изменить размер", // Drag to resize
  "transport.wsDisconnected": "WebSocket отключён", // WebSocket disconnected
  "transport.wsConnectFailed": "Не удалось подключиться по WebSocket", // WebSocket connection failed
  "transport.cmdFailed": "Команда не выполнена", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `Команда недоступна для удалённых клиентов: ${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `Ключ настроек недоступен для записи удалёнными клиентами: ${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `Удалённые клиенты не могут обращаться к файлам в каталоге данных приложения: ${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe（WYSIWYG-редактор）──
  "crepe.placeholder": "Введите текст или нажмите / для меню вставки", // Type text, or press / for the insert menu
  "crepe.textGroup": "Текст", // Text
  "crepe.paragraph": "Текст", // Text
  "crepe.h1": "Заголовок 1", // Heading 1
  "crepe.h2": "Заголовок 2", // Heading 2
  "crepe.h3": "Заголовок 3", // Heading 3
  "crepe.h4": "Заголовок 4", // Heading 4
  "crepe.h5": "Заголовок 5", // Heading 5
  "crepe.h6": "Заголовок 6", // Heading 6
  "crepe.quote": "Цитата", // Quote
  "crepe.divider": "Разделитель", // Divider
  "crepe.listGroup": "Список", // List
  "crepe.bulletList": "Маркированный список", // Bullet List
  "crepe.orderedList": "Нумерованный список", // Ordered List
  "crepe.taskList": "Список задач", // Task List
  "crepe.advancedGroup": "Вставка", // Insert
  "crepe.image": "Изображение", // Image
  "crepe.codeBlock": "Блок кода", // Code Block
  "crepe.table": "Таблица", // Table
  "crepe.math": "Формула", // Math
  "crepe.linkPlaceholder": "Вставьте или введите ссылку…", // Paste or type a link…
  "crepe.upload": "Загрузить", // Upload
  "crepe.uploadImage": "Загрузить изображение", // Upload Image
  "crepe.orPasteImageLink": "или вставьте ссылку на изображение", // or paste an image link
  "crepe.imageCaption": "Подпись к изображению", // Image caption
  "crepe.confirm": "Подтвердить", // Confirm
  "crepe.searchLanguage": "Поиск языка", // Search language
  "crepe.noResult": "Ничего не найдено", // No results
  "crepe.edit": "Редактировать", // Edit
  "crepe.collapse": "Свернуть", // Collapse
  // ── Правая панель / нижняя строка ──
  "info.project": "Проект", // Project
  "info.collection": "Коллекция", // Collection
  "panel.sessionInfo": "Сведения о сессии", // Session info
  "panel.gitTitle": "Статус Git", // Git status
  "panel.gitProbing": "Проверка…", // Checking…
  "panel.gitNotRepo": "Не репозиторий Git", // Not a Git repository
  "panel.gitBranch": "Ветка", // Branch
  "panel.gitStaged": "Подготовлено", // Staged
  "panel.gitUnstaged": "Изменено", // Changed
  "panel.gitUntracked": "Неотслеживаемые", // Untracked
  "bottombar.running": "Выполняется", // Running
  "bottombar.collapseTasks": "Свернуть задачи", // Collapse tasks
  "bottombar.expandTasks": "Развернуть задачи", // Expand tasks
  "bottombar.sound": "🔔 Звук", // 🔔 Sound
  "bottombar.muted": "🔕 Без звука", // 🔕 Muted
  "bottombar.overview": "Обзор сессий", // Sessions overview
  "bottombar.noSessions": "Нет сессий", // No sessions
  "doc.pdfFilter": "Файл PDF", // PDF file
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
  "updater.downloadManually": "Скачать вручную",
  "updater.downloadManuallyHint": "Открывает страницу загрузки в браузере.",
  "updater.windowsNotice":
    "VelaTerm will close while the installer runs, then reopen on its own.", // TODO translate
  "updater.portableNotice":
    "Портативная версия не обновляется автоматически. Скачайте новую версию и замените ею эту папку — настройки и сессии сохранятся.",
  "updater.installingWindows":
    "Installing… VelaTerm is about to close. The installer will finish the update and reopen it.", // TODO translate
  "statusbar.updateAvailable": (version) => `Update ${version}`, // TODO translate
  "statusbar.updateDownloading": (pct) => `Updating… ${pct}%`, // TODO translate
  "statusbar.updateInstalling": "Installing…", // TODO translate
  "statusbar.updateReady": "Restart to update", // TODO translate
  "statusbar.updateFailed": "Update failed", // TODO translate
  "statusbar.updateTooltip": "Click for details", // TODO translate
  "statusbar.skillsAvailable": "Установить Vela Skills",
  "skills.title": "Установить Vela Skills",
  "skills.subtitle": "После установки Claude Code и Codex смогут использовать в диалоге следующие функции VelaTerm, например /vspawn в Claude Code или $vspawn в Codex.",
  "skills.vspawn": "Создаёт дочернюю сессию для выполнения задачи.",
  "skills.vspawnTree": "Создаёт дочернюю сессию с собственным рабочим деревом.",
  "skills.vopen": "Открывает файл или веб-страницу в VelaTerm.",
  "skills.vartifact": "Показывает визуальный результат как HTML-страницу с автообновлением рядом с сессией.", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "Читает диалог другой сессии.",
  "skills.vask": "Задаёт вопрос о другой сессии и возвращает краткий ответ.",
  "skills.vsearch": "Ищет по диалогам всех сессий.",
  "skills.vstat": "Показывает, какие сессии работают или ожидают ввода.",
  "skills.vtell": "Отправляет сообщение другой сессии.",
  "skills.vkb": "Выполняет запросы к CodeGraph и базе знаний проекта.",
  "skills.vapp": "Позволяет агенту управлять VelaTerm; каждое действие подтверждаете вы.",
  "skills.settingsHint": "Их также можно установить позже в разделе «Настройки > Дополнительно».",
  "skills.installFailed": (err) => `Не удалось установить: ${err}`,
  "skills.dontRemind": "Больше не напоминать",
  "skills.later": "Позже",
  "skills.install": "Установить",
  "skills.installing": "Установка…",

  // ── Вид беседы (сессия агента, прочитанная как разговор) ──
  "session.showConversation": "Вид беседы",
  "session.showTerminal": "Вид терминала",
  "session.switchTitle": "Смена вида перезапускает агента",
  "session.switchBody": "Текущий ход будет прерван. Разговор сохранится.",
  "session.switchBodyBackground": "Фоновые задачи, запущенные агентом, могут остановиться, и агент не узнает об их завершении. Разговор сохранится.",
  "session.switchConfirm": "Переключить",
  "session.terminalViewHint": "Нажмите здесь, чтобы вернуться к виду терминала.",
  "session.loading": "Читаем беседу…",
  "session.unavailable": "Эту беседу пока не удаётся прочитать",
  "session.working": "Работает…",
  "session.thinking": "Рассуждение",
  "session.toolRunning": "выполняется",
  "session.toolUnknown": "Инструмент",
  "session.toolFailed": "Не удалось",
  "session.toolNoDetail": "Больше ничего не записано",
  "session.showMore": (n: number) => `Показать ещё ${n} символов`,
  "session.showLess": "Свернуть",
  "session.composerHint": "Сообщение агенту · Enter отправляет, Shift+Enter переносит строку",
  "session.send": "Отправить",

  // ── Движок беседы (сессия, управляемая по протоколу) ──
  "chat.empty": "Введите сообщение в поле ниже, чтобы начать разговор.",
  "chat.interrupt": "Остановить",
  "chat.interruptTooltip": "Остановить · Esc",
  "chat.allow": "Разрешить",
  "chat.deny": "Отклонить",
  "chat.permissionAsk": (tool: string) => `${tool} просит разрешения на запуск`,
  "chat.exited": (code: number) => `Агент завершился (код ${code})`,
  "chat.modeNextTurn": "Со следующего хода",
  "chat.modePendingHint": (current: string, next: string) =>
    `Текущие разрешения: ${current}. Режим ${next} будет применён со следующего хода; текущий ход продолжится без изменений.`,
  "chat.modeTooltip": "Режим разрешений",
  "chat.collaborationModeTooltip": "Режим взаимодействия",
  "chat.collaborationMode.default": "Обычный",
  "chat.collaborationMode.defaultHint":
    "Сразу выполняет задачу и задаёт вопросы только при необходимости принять решение",
  "chat.collaborationMode.plan": "Планирование",
  "chat.collaborationMode.planHint":
    "Сначала изучает задачу и составляет план; вопросы могут отображаться как интерактивные карточки",
  "chat.moreOptions": "Ещё",
  "chat.modelTooltip": "Модель",
  "chat.keepChoice": "По умолчанию",
  "chat.keepChoiceFor": (model) => `По умолчанию для ${model}`,
  "chat.followModelDefault": (agent: string) => `Использовать модель по умолчанию ${agent}`,
  "chat.followModelDefaultHint": "Модель определяется настройками агента.",
  "chat.savedModelDefault": "По умолчанию в приложении",
  "chat.catalogWebsite": "Каталог моделей с сайта",
  "chat.catalogCache": "Каталог моделей из кеша",
  "chat.catalogBundled": "Встроенный каталог моделей",
  "chat.catalogChecked": (time: string) => `Последняя проверка: ${time}`,
  "chat.catalogFailed": "Не удалось обновить каталог. Предыдущий каталог остаётся доступным.",
  "chat.catalogRefresh": "Обновить",
  "chat.modelsCliOutdated": "Эта версия Claude Code не предоставляет список моделей. Обновите Claude Code, чтобы увидеть все доступные модели.",
  "chat.modelsLoadFailed": "Не удалось загрузить список моделей.",
  "chat.modelsEmpty": "Нет доступных моделей.",
  "chat.modelDefault": "Модель по умолчанию",
  "chat.mode.default": "Всегда спрашивать",
  "chat.mode.agentDefault": "По умолчанию агента",
  "chat.mode.acceptEdits": "Принимать правки",
  "chat.mode.plan": "Режим плана",
  "chat.permissionRestart.unconfirmed": "Соединение потеряно. Не удалось подтвердить изменение разрешений. Подключитесь снова, чтобы проверить текущие разрешения сеанса.",
  "permission.stateUnavailable": "Статус разрешений недоступен",
  "permission.currentUnknown": "Текущие разрешения не подтверждены",
  "permission.notRunning": "Не запущено",
  "permission.applied": "Применено",
  "permission.nextTurn": "Применится к следующему сообщению",
  "permission.restart": "Применится после перезапуска этой сессии",
  "permission.nextStart": "При следующем запуске",
  "permission.defaultHint": "Права по умолчанию для новых сеансов. Существующие сеансы сохраняют собственные настройки разрешений.",
  "chat.permissionRestart.title": "Перезапустить и отключить подтверждения?",
  "chat.permissionRestart.body": "Для отключения подтверждений нужно перезапустить Claude. Текущий ответ будет прерван, история разговора сохранится. После успешного переключения разрешения будут предоставляться без подтверждения.",
  "chat.permissionRestart.confirm": "Перезапустить и применить",
  "chat.permissionRestart.busy": "Перезапуск…",
  "chat.permissionRestart.failed": (detail: string) => "Не удалось изменить разрешения. Сохранён предыдущий режим. " + detail,
  "chat.permissionRestart.tasks": "Перед перезапуском обработайте или удалите сообщения из очереди и остановите фоновые задачи.",
  "chat.permissionRestart.stale": "Процесс сеанса изменился. Снова выберите «Без вопросов».",
  "chat.permissionRestart.noHistory": "Этот разговор пока нельзя возобновить. Дождитесь завершения инициализации и повторите попытку.",
  "chat.mode.bypassPermissions": "Без вопросов",
  "chat.mode.readOnly": "Только чтение",
  "chat.mode.fullAccess": "Полный доступ",
  "chat.placeholder": "Сообщение агенту, доступны /команды, /навыки и @файлы",
  "chat.command.clearDescription": "Архивировать эту сессию и начать новый диалог",
  "chat.command.resumeDescription": "Возобновить предыдущий диалог Claude в этом каталоге",
  "chat.resume.title": "Возобновить предыдущий диалог Claude",
  "chat.resume.searchPlaceholder": "Фильтр по названию или ID диалога…",
  "chat.resume.empty": "Предыдущие диалоги Claude для этого каталога не найдены.",
  "chat.resume.current": "Текущий",
  "chat.resume.resuming": "Возобновление…",
  "chat.command.renameDescription": "Переименовать вкладку этой сессии",
  "chat.command.renameHint": "<новое имя>",
  "chat.command.renameEmpty": "Укажите новое имя после /rename.",
  "chat.command.colorDescription": "Окрасить вкладку этой сессии (default — сбросить)",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "Выберите один из вариантов: red, blue, green, yellow, purple, orange, pink, cyan или default.",
  "chat.command.rewindDescription": "Выбрать, что откатить от последнего сообщения пользователя",
  "chat.command.rewindUnavailable":
    "Для отката нужно завершённое сообщение пользователя; не должно быть активного хода, сообщений в очереди или запросов разрешений.",
  "chat.effortTooltip": "Глубина рассуждения",
  "chat.effortDefault": "Рассуждение",
  "chat.effort.auto": "Автоматически",
  "chat.effort.low": "Низкая",
  "chat.effort.medium": "Средняя",
  "chat.effort.high": "Высокая",
  "chat.effort.xhigh": "Очень высокая",
  "chat.effort.max": "Максимальная",
  "chat.effort.ultra": "Предельная",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "Агент",
  "chat.effort.minimal": "Минимальный",
  "chat.filterPlaceholder": "Фильтр",
  "chat.placeholderOpencode": "Напишите агенту; доступны /команды и @файлы, а сообщение, начинающееся с !, выполняется как команда оболочки",
  "chat.command.compactDescription": "Сжать беседу, чтобы освободить контекст",
  "chat.command.undoDescription": "Отменить последнее сообщение и вызванные им изменения файлов",
  "chat.command.redoDescription": "Вернуть то, что отменила последняя отмена",
  "chat.command.shareDescription": "Создать ссылку для доступа к этой беседе",
  "chat.command.unshareDescription": "Закрыть доступ к этой беседе",
  "chat.mode.auto": "Автоматически",

  // ── Вопрос агента, на который отвечают формой ──
  "chat.question.heading": "У агента есть вопрос",
  "chat.question.submit": "Отправить",
  "chat.question.next": "Далее",
  "chat.question.dismiss": "Закрыть",
  "chat.question.skip": "Пропустить",
  "chat.question.answerPlaceholder": "Введите ответ",
  "chat.question.otherPlaceholder": "Другой ответ",
  "chat.question.answeredHeading": (n: number) =>
    `Отвечено на ${n} ${plural(n, "вопрос", "вопроса", "вопросов")}`, // N questions answered
  "chat.question.blankAnswer": "Без ответа", // Left blank

  // ── План, ожидающий одобрения ──
  "chat.plan.heading": "План ожидает одобрения",
  "chat.plan.tab": "План",
  "chat.plan.openTab": "Открыть во вкладке",
  "chat.plan.implement": "Одобрить и выполнить",
  "chat.plan.reject": "Отклонить",

  "chat.delegatedPermission.fromExecutor": (name: string) =>
    `Сессия выполнения «${name}» запрашивает разрешение на выполнение`,
  "chat.delegatedPermission.fromReviewer": (name: string) =>
    `Сессия проверки «${name}» запрашивает разрешение на выполнение`,
  "chat.delegatedPermission.openExecutor": "Открыть сессию выполнения",
  "chat.delegatedPermission.openReviewer": "Открыть сессию проверки",
  "chat.delegatedPermission.ruleScope": (name: string) =>
    `Постоянные правила разрешения действуют только для сессии «${name}».`,
  "chat.orchestratedExecutorNotice":
    "Эта сессия выполнения координируется командной сессией. Отправляйте указания и подтверждения в командной сессии.",
  "chat.goToPlanningSession": "Перейти в командную сессию",
  "chat.unlockExecutorInput": "Временно разблокировать ввод",
  "chat.orchestratedExecutorUnlockedHint":
    "Ввод временно разблокирован для диагностики. Отправляйте указания по оркестрации в командной сессии.",
  "chat.backToPlanningSession": "Вернуться в командную сессию",
  "chat.lockExecutorInput": "Заблокировать ввод",

  // ── Сообщения, написанные во время работы агента ──
  "chat.placeholderBusy": "Введите сообщение; оно будет отправлено по завершении текущего хода",
  "chat.queueTooltip": (combo: string) => `Будет отправлено по завершении хода · ${combo} — отправить сейчас`,
  "chat.queue.pending": "Сообщения в очереди",
  "chat.queue.view": "Показать сообщение полностью",
  "chat.queue.edit": "Изменить",
  "chat.queue.remove": "Удалить",

  // ── Изображения, вставленные или перетащенные в поле ввода ──
  "chat.attach.remove": "Удалить это изображение",
  "chat.attach.tooMany": (max: number) => `К одному сообщению можно приложить не более ${max} изображений`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name} превышает ${mb} МБ и не был приложен`,
  "chat.attach.unreadable": (name: string) => `Не удалось прочитать ${name}`,
  // ── Shell mode: `!` runs a command in the session's shell ──
  "chat.findings.count": (n: number) => `Найдено проблем: ${n}`,
  "chat.findings.none": "Проблем не найдено",
  "chat.shell.title": "Команда оболочки",
  "chat.shell.running": "Выполняется…",
  "chat.shell.cancel": "Отменить",
  "chat.shell.cancelled": "Отменено",
  "chat.shell.exitCode": (code: number) => `Код завершения ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "Начало вывода обрезано. Сохранена только последняя часть.",
  "chat.shell.outputIncomplete": "Сбор вывода завершился до закрытия всех потоков. Часть вывода может отсутствовать.",
  "chat.shell.emptyCommand": "Введите команду после !, чтобы выполнить её в оболочке.",
  "chat.shell.noImages": "К командам оболочки нельзя прикреплять изображения. Удалите вложение или отправьте его сообщением.",
  "chat.shell.alreadyRunning": "В этом диалоге ещё выполняется команда оболочки. Отмените её или дождитесь завершения.",
  "chat.shell.unsupported": "Выполнение команд оболочки через ! в Windows недоступно.",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "Сжимаем диалог…",
  "chat.compaction.manual": "Контекст сжат",
  "chat.compaction.auto": "Контекст сжат автоматически",
  "chat.compaction.from": (tokens: string) => `было ${tokens} токенов`,
  "chat.wake.label": "Фоновая задача завершена",
  // N steps
  "chat.subagent.steps": (n: number) => {
    const tail = n % 100 >= 11 && n % 100 <= 14 ? 0 : n % 10;
    const word = tail === 1 ? "шаг" : tail >= 2 && tail <= 4 ? "шага" : "шагов";
    return `${n} ${word}`;
  },
  "chat.subagent.tokens": (tokens: string) => `${tokens} токенов`,
  "chat.rewind.edit": "Редактировать",
  "chat.rewind.editSend": "Проверить и отправить повторно",
  "chat.rewind.editConfirm": "Удалить и отправить повторно",
  "chat.rewind.editWarning": "Исходное сообщение и все последующие сообщения будут удалены без возможности восстановления. Изменённое сообщение будет отправлено с этого места. Изменения в файлах не будут отменены.",
  "chat.rewind.inactive": "Процесс диалога не запущен. Эти действия станут доступны после его запуска.",
  "chat.rewind.unsupported": "Подключённый агент пока не предоставляет это действие.",
  "chat.rewind.latestOnly": "Подключённый агент может выполнить откат только с последнего сообщения.",
  "chat.rewind.appliesOnSend": "Откат будет выполнен, когда вы отправите следующее сообщение. До этого диалог и файлы останутся без изменений.",
  "chat.rewind.title": "Откатить отсюда",
  "chat.rewind.warning": "Это действие нельзя отменить.",
  "chat.rewind.conversation": "Откатить диалог",
  "chat.rewind.files": "Восстановить файлы",
  "chat.rewind.both": "Откатить диалог и восстановить файлы",
  "chat.rewind.confirm.conversation": "Удалить это сообщение и всё, что следует за ним?",
  "chat.rewind.confirm.files": "Восстановить файлы до состояния перед этим сообщением?",
  "chat.rewind.confirm.both": "Удалить этот ход и восстановить изменённые им файлы?",
  "chat.rewind.unavailable": "Для этого сообщения нет контрольной точки файлов.",
  "chat.rewind.previewing": "Проверка контрольной точки файлов…",
  "chat.rewind.cancel": "Оставить как есть",
  "chat.rewind.apply": "Откатить",
  "chat.rewind.applying": "Выполняется откат…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `Будет изменено файлов: ${files} (+${insertions} −${deletions}). Это действие нельзя отменить.`,
  // ── Постоянные правила, которые предлагает запрос разрешения; принимаются одним нажатием ──
  "chat.suggest.modeSession": (mode: string) => `${mode} в этой сессии`,
  "chat.suggest.mode": (mode: string) => `Переключить на «${mode}»`,
  "chat.suggest.allowSession": (rule: string) => `Разрешить ${rule} в этой сессии`,
  "chat.suggest.allowAlways": (rule: string) => `Всегда разрешать ${rule}`,
  "chat.suggest.dirSession": (dirs: string) => `Разрешить доступ к ${dirs} в этой сессии`,
  "chat.suggest.dirAlways": (dirs: string) => `Всегда разрешать доступ к ${dirs}`,
  // ── Codex: постоянные сетевые правила, вмешательство, собственные команды и чипы скорости и тона ──
  "chat.suggest.networkAlways": (host: string) => `Всегда разрешать сетевой доступ к ${host}`,
  "chat.steer": "Дополнить",
  "chat.stopping": "Остановка текущего хода…",
  "chat.stopped": "Текущий ход остановлен",
  "chat.steerAccepted": "Дополнительное указание отправлено",
  "chat.steerTooltip": (combo: string) => `${combo} — добавить к текущему ходу`,
  "chat.command.reviewDescription": "Проверить код и сообщить, что требует внимания",
  "chat.command.reviewHint": "[branch <имя> | commit <sha> | указания]",
  "chat.command.startTimeout": "Агент не открыл сеанс вовремя",
  "chat.serviceTierTooltip": "Скорость",
  "chat.serviceTier.default": "Обычная скорость",
  "chat.personalityTooltip": "Тон",
  "chat.personality.default": "Тон по умолчанию",
  "chat.personality.none": "Нейтральный",
  "chat.personality.friendly": "Дружелюбный",
  "chat.personality.pragmatic": "Прагматичный",
  // ── Длинный разговор: серия вызовов инструментов сворачивается в строку, плюс возврат в конец ──
  "chat.toolRun.count": (n: number) => `Вызовов инструментов: ${n}`,
  "chat.toolRun.tooltip": "Показать каждый вызов",
  "chat.backToEnd": "К последнему сообщению",
  "chat.turnFold.hide": "Скрыть шаги",
  "chat.turnFold.show": (n: number) => `Показать шаги (${n})`,
  "chat.turnFold.hideAll": "Скрыть все шаги",
  "chat.turnFold.showAll": "Показать все шаги",
  "chat.elicitation.heading": (server: string) => `${server} запрашивает данные`,
  "chat.elicitation.cancel": "Отмена",
  "chat.elicitation.decline": "Отклонить",
  "chat.elicitation.submit": "Отправить",
  "chat.elicitation.done": "Готово",
  "chat.elicitation.choose": "Выберите…",
  "chat.effort.off": "Выключено",
  "chat.effort.offHint": "Без расширенного размышления",
  "chat.fastMode.label": "Быстро",
  "chat.fastMode.on": "Быстрый режим включён",
  "chat.fastMode.off": "Быстрый режим выключен",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "Включено",
  "chat.chrome.off": "Выключено",
  "chat.chrome.tooltipOn": "Claude in Chrome включён",
  "chat.chrome.tooltipOff": "Claude in Chrome выключен",
  "chat.auth.login": "Войти",
  "chat.auth.logout": "Выйти",
  "chat.auth.confirmLogout": "Подтвердить выход",
  "chat.auth.logoutConfirm": (provider: string) => `Выйти из ${provider} на этом хосте? Общие учётные данные будут удалены. Это повлияет на другие сеансы, которые их используют. История разговоров сохранится.`,
  "chat.auth.signingOut": "Выход из аккаунта…",
  "chat.auth.signedOut": (provider: string) => `Вы вышли из ${provider}. Войдите, чтобы продолжить этот разговор.`,
  "chat.auth.logoutFailed": "Не удалось подтвердить выход. Попробуйте ещё раз.",
  "chat.auth.wait": "Дождитесь завершения текущей задачи, прежде чем менять учётную запись.",
  "chat.auth.title": (provider: string) => `Учётная запись ${provider}`,
  "chat.auth.start": "Войти снова",
  "chat.auth.required": (provider: string) => `Авторизация в ${provider} больше не действительна. Войдите снова, чтобы продолжить.`,
  "chat.auth.starting": "Подготовка к входу…",
  "chat.auth.pending": "Откройте страницу авторизации и введите этот код. После завершения входа это представление обновится автоматически.",
  "chat.auth.success": "Вход выполнен. Отправьте сообщение, чтобы продолжить этот разговор.",
  "chat.auth.failed": "Не удалось завершить вход. Попробуйте ещё раз. Убедитесь, что в ChatGPT включена авторизация по коду устройства и ваша версия Codex CLI поддерживает эту функцию.",
  "chat.auth.canceled": "Вход отменён. Вы можете повторить попытку в любое время.",
  "chat.auth.scope": (provider: string) => `При входе обновится учётная запись ${provider}, используемая на этом хосте. Другие сеансы с теми же учётными данными также будут использовать эту запись.`,
  "chat.auth.canceling": "Отмена входа…",
  "chat.auth.submitting": "Проверка кода авторизации…",
  "chat.auth.claude.pending": "Откройте страницу авторизации, войдите в аккаунт и вставьте показанный код целиком.",
  "chat.auth.claude.failed": "Не удалось завершить вход. Повторите попытку и убедитесь, что ваша версия Claude CLI поддерживает авторизацию аккаунта.",
  "chat.auth.claude.code": "Код авторизации",
  "chat.auth.claude.submit": "Отправить код",
  "chat.auth.claude.invalidCode": "Вставьте полный код текущей попытки авторизации, включая часть после #.",
  "chat.auth.claude.externalAuth": "Ключи API и другие настроенные способы аутентификации не изменятся.",
  "chat.auth.antigravity.pending": "Откройте страницу авторизации, войдите через Google и вставьте показанный код авторизации или полный URL перенаправления.",
  "chat.auth.antigravity.failed": "Не удалось завершить вход. Повторите попытку и убедитесь, что ваша версия Antigravity CLI поддерживает авторизацию аккаунта.",
  "chat.auth.antigravity.code": "Код авторизации или URL перенаправления",
  "chat.auth.antigravity.invalidCode": "Вставьте код авторизации или URL перенаправления из этой попытки входа без пробелов.",
  "chat.auth.open": "Открыть страницу авторизации",
  "chat.auth.zcode.required": "Чтобы пользоваться этим разговором, войдите в ZCode с учётной записью Z.ai или BigModel.",
  "chat.auth.zcode.pending": "Откройте страницу авторизации и разрешите доступ. После завершения входа это представление обновится автоматически.",
  "chat.auth.zcode.failed": "Не удалось завершить вход. Попробуйте ещё раз.",
  "chat.auth.zcode.zai": "Войти через Z.ai",
  "chat.auth.zcode.bigmodel": "Войти через BigModel",
  "chat.auth.zcode.noPlan.zai": "Вы вошли в ZCode через Z.ai, но у этой учётной записи Z.ai нет доступного GLM Coding Plan или лимит тарифа исчерпан. Если тариф оформлен в BigModel, откройте меню «Учётная запись ZCode» и выберите «Войти через BigModel».",
  "chat.auth.zcode.noPlan.bigmodel": "Вы вошли в ZCode через BigModel, но у этой учётной записи BigModel нет доступного GLM Coding Plan или лимит тарифа исчерпан. Если тариф оформлен в Z.ai, откройте меню «Учётная запись ZCode» и выберите «Войти через Z.ai».",
  "chat.auth.zcode.noModels.zai": "ZCode не нашёл GLM Coding Plan для текущего входа через Z.ai, поэтому модели недоступны. Откройте меню «Учётная запись ZCode» и выберите «Войти через Z.ai», чтобы войти заново. Если тариф оформлен в BigModel, выберите «Войти через BigModel».",
  "chat.auth.zcode.noModels.bigmodel": "ZCode не нашёл GLM Coding Plan для текущего входа через BigModel, поэтому модели недоступны. Откройте меню «Учётная запись ZCode» и выберите «Войти через BigModel», чтобы войти заново. Если тариф оформлен в Z.ai, выберите «Войти через Z.ai».",
  "chat.resetCredits.label": (n: string) => `Сбросов лимита: ${n}`,
  "chat.resetCredits.title": "Доступные сбросы лимитов Codex",
  "chat.resetCredits.unknown": "Не удалось получить количество доступных сбросов.",
  "chat.resetCredits.confirm": "Использовать один сброс для подходящих лимитов Codex. Это действие нельзя отменить.",
  "chat.resetCredits.reset": "Лимиты использования сброшены.",
  "chat.resetCredits.alreadyRedeemed": "Этот запрос уже выполнен успешно.",
  "chat.resetCredits.nothingToReset": "Нет лимитов, которые можно сбросить сейчас.",
  "chat.resetCredits.noCredit": "Доступных сбросов лимита нет.",
  "chat.resetCredits.error": "Запрос не выполнен или текущий остаток недоступен. Обновите остаток или повторите запрос на сброс, результат которого ещё не подтверждён.",
  "chat.resetCredits.busy": "Обработка…",
  "chat.resetCredits.retry": "Повторить сброс",
  "chat.resetCredits.use": "Использовать один сброс",
  "chat.resetCredits.refresh": "Обновить",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `Контекст: ${used} из ${max} токенов (${pct} %)`,
  "chat.usage.cost": (usd: string) => `Стоимость сеанса: $${usd}`,
  "chat.usage.rateLimited": (resets: string) => `Лимит использования исчерпан; сброс ${resets}`,
  "chat.usage.rateWarning": (pct: number, resets: string) =>
    `Лимит использования: израсходовано ${pct} %; сброс ${resets}`,
  "chat.autoContinue.fiveHour": (time: string) => `Исчерпан 5-часовой лимит использования. Автоматическое продолжение задачи: ${time}.`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `Исчерпан недельный лимит использования. Автоматическое продолжение задачи: ${time}.`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `Лимит использования исчерпан. Автоматическое продолжение задачи: ${time}.`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "Лимит использования исчерпан. Время сброса неизвестно, поэтому задача не продолжится автоматически.", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "Лимит использования снова исчерпан. Задача больше не будет продолжаться автоматически.", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "Не удалось автоматически продолжить задачу. Отправьте сообщение, чтобы продолжить.", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "Это изменит пользовательскую конфигурацию Codex и затронет другие беседы, использующие её. Продолжить?",
  "chat.mcp.tooltip": "Серверы MCP",
  "chat.mcp.loading": "Чтение списка серверов…",
  "chat.mcp.backendUnsupported": "Сервер VelaTerm, к которому установлено подключение, не поддерживает управление MCP. Обновите и перезапустите этот сервер, затем повторите попытку.",
  "chat.mcp.none": "Серверы MCP не настроены",
  "chat.mcp.tools": (n: number) => `Инструментов: ${n}`,
  "chat.mcp.reconnect": "Переподключить",
  "chat.mcp.disable": "Отключить",
  "chat.mcp.enable": "Включить",
  "chat.mcp.status.connected": "Подключён",
  "chat.mcp.status.disabled": "Отключён",
  "chat.mcp.status.failed": "Ошибка",
  "chat.mcp.status.pending": "Подключение",
  "chat.mcp.status.disconnected": "Соединение разорвано",
  "chat.mcp.status.other": "Неизвестно",
  "chat.tasks.label": "Задачи",
  "chat.tasks.tooltip": "Фоновые задачи",
  "chat.tasks.backgroundAll": "Перевести текущую работу в фон",
  "chat.tasks.none": "Фоновых задач нет",
  "chat.tasks.stop": "Остановить",
  "chat.chipAgentNotRunning": "Процесс агента не запущен. Отправьте сообщение, чтобы запустить его.",
  "chat.tasks.open": "Открыть задачу",
  "chat.tasks.tabTooltip": "Фоновая задача",
  "chat.tasks.status.running": "Выполняется",
  "chat.tasks.status.completed": "Завершена",
  "chat.tasks.status.failed": "Ошибка",
  "chat.tasks.status.canceled": "Остановлена",
  "chat.tasks.status.ended": "Выполнение окончено",
  "chat.tasks.stale": "Агент больше не сообщает об этой задаче",
  "chat.tasks.elapsed": "Прошло времени",
  "chat.tasks.tokens": "Токены",
  "chat.tasks.toolUses": "Вызовы инструментов",
  "chat.tasks.lastTool": "Последний инструмент в отчёте",
  "chat.tasks.lastUpdatedAgent": "Последний агент в отчёте",
  "chat.tasks.started": "Время начала",
  "chat.tasks.finished": "Время окончания",
  "chat.tasks.summary": "Сводка",
  "chat.tasks.outputFile": "Файл вывода",
  "chat.tasks.command": "Команда",
  "chat.tasks.output": "Вывод",
  "chat.tasks.noOutput": "Вывода пока нет.",
  "chat.tasks.conversation": "Диалог",
  "chat.tasks.noConversation": "Записей пока нет.",
  "chat.tasks.conversationUnavailable": "Этот диалог недоступен.",
  "chat.tasks.outputTruncated": "Показана только последняя часть вывода.",
  "chat.tasks.phases": "Этапы",
  "chat.tasks.noProgress": "Для этой задачи нет данных о ходе работы отдельных агентов.",
  "chat.tasks.attempt": (n: number) => `Попытка ${n}`,
  "chat.tasks.prompt": "Запрос",
  "chat.tasks.result": "Результат",
  "chat.tasks.agentState.start": "Выполняется",
  "chat.tasks.agentState.done": "Готово",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `Повторная попытка (${attempt}/${max}) через ${seconds} с: ${message}`,
  "chat.notify.dismiss": "Закрыть",
  "settings.completionMode": "Подсказки команд",
  "settings.completionAuto": "В строке + Tab",
  "settings.completionTab": "Только Tab",
  "settings.completionOff": "Выключены",
  "settings.completionUnavailable": "Не удалось загрузить или сохранить настройки.",
  "settings.completionHint": "При вводе в Zsh после курсора бледным текстом показывается последняя подходящая команда из истории; нажмите → или End, чтобы принять её. При вводе через удалённое подключение она не показывается. Tab работает так же, как в самой оболочке: единственный вариант вставляется сразу, общая часть дополняется первой, а список открывается, если вариантов остаётся несколько. Применяется к новым терминалам Zsh, Bash 4+, Fish и PowerShell.",
  "settings.completionTabOnlyHint": "Во время ввода подсказки не показываются. Нажмите Tab, чтобы дополнить так же, как в самой оболочке: единственный вариант вставляется сразу, общая часть дополняется первой, а список открывается, если вариантов остаётся несколько. Применяется к новым терминалам Zsh, Bash 4+, Fish и PowerShell.",
  "settings.completionTabKey": "Клавиша Tab",
  "settings.completionTabAccept": "Принять подсказку",
  "settings.completionTabComplete": "Дополнить команду",
  "settings.completionTabAcceptHint": "Пока показана бледная подсказка, Tab принимает её. Если сразу нажать Tab ещё раз, действие отменится и откроется список вариантов. Принять подсказку можно и клавишами → или End.",
  "settings.completionTabCompleteHint": "Tab всегда дополняет команду, даже когда показана бледная подсказка. Чтобы принять подсказку, нажмите → или End.",
  "term.completionTipAccept": "Принять подсказку",
  "term.completionTipComplete": "Дополнить команду",
  "term.completionTipUndo": "Отменить и показать варианты",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "Подтверждение отпечатка удалённого узла",
  "mobile.native.trustChangedTitle": "Отпечаток удалённого узла изменился",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\nПрежде чем продолжить, сверьте этот отпечаток с администратором узла.",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\nЭтот отпечаток отличается от того, которому вы доверяли ранее. Прежде чем продолжить, сверьте его с администратором узла. Ранее сохранённый доверенный отпечаток будет заменён.",
  "mobile.native.trustAccept": "Доверять и продолжить",
  "mobile.native.tlsIdentity": "Сертификат HTTPS · {identity}",
  "mobile.native.ok": "ОК",
  "mobile.native.reconnect": "Подключиться снова",
  "mobile.native.switchConnection": "Выбрать другое подключение",
  "mobile.native.currentServer": "Текущий сервер",
  "mobile.native.navigationBlocked": "Переход за пределы текущего сервиса заблокирован: {host}",
  "mobile.native.pageUnavailable": "Удалённая страница временно недоступна (HTTP {code}). Повторите попытку или вернитесь к списку подключений.",
  "mobile.native.pageLoadFailed": "Не удалось загрузить удалённую страницу. Проверьте подключение к сети и повторите попытку или вернитесь к списку подключений.",
  "mobile.native.pageLoadFailedReason": "Не удалось загрузить удалённую страницу. Проверьте подключение к сети и повторите попытку или вернитесь к списку подключений.\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "Работа страницы остановлена. Подключитесь снова или вернитесь к списку подключений.",
  "mobile.native.certificateRejected": "Не удалось проверить сертификат удалённого узла. Подключитесь снова или вернитесь к списку подключений.",
  "mobile.native.webViewOutdated": "Обновите Android System WebView и повторите попытку или вернитесь к списку подключений.",
  "mobile.native.downloadFailedTitle": "Ошибка загрузки",
  "mobile.native.downloadRetry": "Не удалось загрузить файл. Повторите попытку.",
  "mobile.native.downloadTooLarge": "На мобильных устройствах сейчас можно экспортировать файлы размером до 64 МБ.",
  "mobile.native.downloadFileFailed": "Не удалось загрузить файл. Повторите попытку.",
  "mobile.native.downloadCreateFailed": "Не удалось создать файл для загрузки.",
  "mobile.native.saveLocationFailed": "Не удалось открыть место сохранения.",
  "mobile.native.fileSaved": "Файл сохранён",
  "mobile.native.fileSaveFailed": "Не удалось сохранить файл. Повторите попытку.",
  "mobile.native.savePickerFailed": "Не удалось открыть диалог сохранения файла.",
  "mobile.native.scanHint": "Наведите камеру на QR-код с URL",
  "mobile.native.scanPrompt": "Отсканируйте QR-код с адресом сервиса. Нажмите «Назад» для отмены.",
  "mobile.native.scanBusy": "Сканирование уже выполняется. Сначала закройте текущее окно сканирования.",
  "mobile.native.scanUnavailable": "Не удалось открыть сканер. Вернитесь к списку подключений и повторите попытку.",
  "mobile.native.scannerNotReady": "Сканер ещё не готов.",
  "mobile.native.scanCancelled": "Сканирование отменено.",
  "mobile.native.cameraPermissionDenied": "Доступ к камере запрещён. Разрешите VelaTerm использовать камеру в настройках системы.",
  "mobile.native.cameraUnavailable": "Камера недоступна. Проверьте устройство и разрешение на доступ к камере.",
  "mobile.native.cameraBusy": "Камера недоступна. Закройте другие приложения, использующие камеру, и повторите попытку.",
  "mobile.native.qrOutputUnavailable": "Это устройство не может считывать QR-коды.",
  "mobile.native.qrTypeUnavailable": "Это устройство не поддерживает сканирование QR-кодов.",
  "mobile.native.qrTooLong": "URL в QR-коде слишком длинный.",
  "mobile.native.qrInvalid": "QR-код не содержит допустимого адреса сервиса. Отсканируйте URL с HTTPS без имени пользователя и пароля.",
  "mobile.native.urlConnectionName": "Подключение по URL",
  "mobile.native.keychainReadFailed": "Не удалось прочитать данные из системной связки ключей ({code}).",
  "mobile.native.keychainWriteFailed": "Не удалось сохранить данные в системной связке ключей ({code}).",
  "mobile.native.secureStorageWriteFailed": "Не удалось сохранить данные в защищённом хранилище.",
  "mobile.native.hostKeyUnreadable": "Не удалось прочитать открытый ключ узла.",
  "mobile.native.portRange": "Номер порта должен быть от 1 до 65535.",
  "mobile.native.addressInvalid": "Введите адрес HTTP или HTTPS без имени пользователя и пароля.",
  "mobile.native.httpsRequired": "Для подключения по URL используйте HTTPS. HTTP разрешён только для локального SSH-туннеля.",
  "mobile.native.nameRequired": "Введите название подключения.",
  "mobile.native.sshHostInvalid": "Укажите допустимый SSH-узел и имя пользователя.",
  "mobile.native.sshHostNameInvalid": "Введите допустимое имя SSH-узла.",
  "mobile.native.sshUsernameRequired": "Введите имя пользователя SSH.",
  "mobile.native.sshCredentialsRequired": "Введите пароль SSH или закрытый ключ.",
  "mobile.native.privateKeyRequired": "Введите закрытый ключ.",
  "mobile.native.sshPasswordRequired": "Введите пароль SSH.",
  "mobile.native.serviceModeRequired": "Выберите способ подключения к сервису.",
  "mobile.native.modeUnsupported": "Этот тип подключения не поддерживается.",
  "mobile.native.connectionMissing": "Такого подключения нет.",
  "mobile.native.connectionConfigMissing": "Отсутствуют настройки подключения.",
  "mobile.native.connectionIdMissing": "Отсутствует идентификатор подключения.",
  "mobile.native.accountServiceUnavailable": "Сервис аккаунтов недоступен. Повторите попытку.",
  "mobile.native.loginRequestExpired": "Срок действия запроса на вход истёк. Войдите снова.",
  "mobile.native.sessionExpired": "Срок действия авторизации истёк. Войдите снова.",
  "mobile.authCodeTitle": "Вход по коду авторизации",
  "mobile.authCodeHint": "Создайте одноразовый код в настольном приложении VelaTerm или на velaterm.com/account и введите его здесь.",
  "mobile.authCodeSignIn": "Войти по коду",
  "mobile.authCodeSigningIn": "Выполняется вход…",
  "mobile.native.authCodeInvalid": "Код авторизации недействителен или срок его действия истёк. Проверьте код или создайте новый.",
  "mobile.native.authCodeRateLimited": "Слишком много попыток. Подождите немного и повторите попытку.",
  "mobile.native.authCodeInvalidRequest": "Не удалось выполнить вход с этого устройства. Повторите попытку.",
  "mobile.native.accountWindowBusy": "Не удалось открыть окно аккаунта. Сначала закройте текущее окно.",
  "mobile.native.loginResponseInvalid": "Некорректный ответ на запрос входа.",
  "mobile.native.loginRestart": "Начните процесс входа заново.",
  "mobile.native.signInFirst": "Сначала войдите в аккаунт.",
  "mobile.native.deviceInvalid": "Недопустимый идентификатор устройства.",
  "mobile.native.grantInvalid": "Недопустимая область общего доступа.",
  "mobile.native.connectResponseInvalid": "Некорректный ответ на запрос подключения.",
  "mobile.native.remoteWindowFailed": "Не удалось открыть окно удалённого подключения.",
  "mobile.native.accountActionInvalid": "Недопустимое действие с аккаунтом.",
  "mobile.native.accountAddressInvalid": "Недопустимый URL сервиса аккаунтов.",
  "mobile.native.loginRequestInvalid": "Некорректный запрос на вход.",
  "mobile.native.loginStateUpdateFailed": "Не удалось обновить состояние авторизации.",
  "mobile.native.loginFailed": "Не удалось войти в аккаунт.",
  "mobile.native.connectionFailed": "Не удалось подключиться.",
  "mobile.native.resourceMissing": "Отсутствует ресурс, необходимый для настройки удалённого узла.",
  "mobile.native.hostKeyRejected": "Отпечаток SSH-узла не был подтверждён как доверенный.",
  "mobile.native.rsaUnsupported": "Библиотека SSH для iOS не поддерживает аутентификацию RSA SHA-2. Используйте закрытый ключ Ed25519 или пароль.",
  "mobile.native.privateKeyUnreadable": "Не удалось прочитать закрытый ключ. Проверьте парольную фразу. Поддерживаются ключи OpenSSH Ed25519; для зашифрованных ключей требуется AES-CTR.",
  "mobile.native.connectionCancelled": "Подключение отменено.",
  "mobile.native.sourceConnectionMissing": "Исходное подключение больше недоступно. Вернитесь к списку подключений и повторите попытку.",
  "mobile.native.pythonRequired": "Для настройки удалённого узла требуется Python 3. Вместо этого можно указать порт уже работающего сервиса.",
  "mobile.native.localPortFailed": "Не удалось выделить локальный порт для SSH.",
  "mobile.native.healthCheckFailed": "Удалённый сервис не прошёл проверку работоспособности.",
  "mobile.native.connectionClosed": "Подключение закрыто.",
  "mobile.native.responseTooLarge": "Ответ удалённого узла слишком большой.",
  "mobile.native.cameraUsageDescription": "VelaTerm использует камеру для сканирования QR-кодов с адресами сервисов.",
  "mobile.native.localNetworkUsageDescription": "VelaTerm подключается к сервисам VelaTerm и SSH-узлам в вашей локальной сети.",


  "term.runs.label": "Фоновые команды",
  "term.runs.elapsed": (time) => `Выполняется: ${time}`,
  "term.runs.viewLog": "Журнал",
  "term.runs.stop": "Остановить",
  "term.runs.confirmStop": "Подтвердить остановку",
  "term.runs.stopFailed": "Не удалось остановить",
  "term.runs.logTitle": (label) => `Журнал: ${label}`,
  "term.runs.logRunning": "Выполняется",
  "term.runs.logFinished": (code) => `Завершено, код завершения ${code}`,
  "term.runs.logEnded": "Завершено",
  "term.runs.logEmpty": "Вывода пока нет",
  "chat.antigravity.placeholder": "Напишите Antigravity или укажите файлы через @файлы",
  "chat.antigravity.textOnly": "В режиме диалога Antigravity пока поддерживаются только текстовые сообщения.",
  "chat.textOnly": (agent: string) => `В режиме диалога ${agent} поддерживаются только текстовые сообщения.`,
  "chat.attach.modelTextOnly": "Выбранная модель не поддерживает изображения.",
  "chat.signInRequired": (agent: string) => `Чтобы пользоваться режимом диалога, войдите в ${agent}. Перейдите в режим терминала, выполните вход и отправьте сообщение ещё раз.`,
  "chat.apiKeyRequired": "Для DeepSeek нужен ключ API. Откройте «API» рядом с полем сообщения и укажите его либо задайте переменную окружения `DEEPSEEK_API_KEY`, затем отправьте сообщение ещё раз.",
  "chat.codex.activeWriter": "Этот диалог сейчас используется другим процессом Codex. Закройте другую вкладку терминала или экземпляр Codex, удерживающий его, либо подождите немного и повторите попытку.",
  "chat.antigravity.permissionsHint": "Инструменты, требующие одобрения, необходимо заранее разрешить в настройках Antigravity или использовать в режиме терминала.",
  "chat.antigravity.settingsHint": "Изменяйте модель, уровень рассуждений или разрешения между ходами.",
  "chat.antigravity.rewindTitle": "Откат в виде терминала",
  "chat.antigravity.rewindHint": "Откат и редактирование отправленных сообщений для Antigravity пока недоступны в этом виде. Переключитесь в вид терминала и выполните /rewind — при возврате состояние обновится автоматически.",
  "chat.antigravity.rewindGuide": "Прямой откат и редактирование отправленных сообщений для Antigravity пока недоступны в виде беседы. Переключитесь в вид терминала и выполните /rewind, чтобы откатить диалог или восстановить файлы; при возврате актуальное состояние загрузится автоматически.",
  "chat.antigravity.rewindCommandDescription": "Переключиться в вид терминала для отката через /rewind",
  "chat.antigravity.switchToTerminal": "Переключиться в вид терминала",
  "chat.history.imageDownloadRequired": "Это изображение нельзя открыть здесь. Скачайте оригинал, чтобы просмотреть его.",
  "chat.history.readBody": "Прочитать полностью",
  "chat.history.selectDetail": "Выберите файл или поле",
  "chat.history.part": "Часть",
  "chat.history.copyPart": "Копировать эту часть",

  "chat.history.searchMore": "Другие результаты",
  "chat.history.indexing": "Загрузка разговора…",
  "chat.history.newer": "Загрузить более новые сообщения",

  "chat.history.copyComplete": "Копировать полное содержимое",
  "chat.history.downloadComplete": "Скачать полное содержимое",
  "chat.history.unavailable": "Подробные данные истории этой сессии недоступны.",
  "chat.history.openViewer": "Откройте подробный просмотр, чтобы прочитать полное содержимое.",
  "chat.history.copyBusy": "Копирование полного содержимого уже выполняется.",
  "chat.history.clipboardLimit": "Содержимое превышает лимит буфера обмена. Скачайте файл целиком.",
  "chat.history.contentChanged": "Содержимое изменилось во время передачи. Загрузите его заново.",
  "export.preparing": "Подготовка экспорта сеанса…",
  "chat.history.windowLimit": "Это сообщение превышает предел отображения. Загрузите полный текст для чтения или скачайте его в виде файла.",

  "chat.history.incomplete": "Разговор ещё не загрузился полностью. Повторите попытку чуть позже.",
  "chat.history.indexBusy": "Индекс истории используется другим процессом. Повторите попытку через некоторое время.",
  "chat.history.unsupported": "Формат некоторых записей истории не поддерживается. Их исходное содержимое сохранено.",
  "chat.history.canceled": "Чтение истории отменено.",
  "chat.history.pagedRequired": "Откройте это содержимое в постраничной истории или в просмотрщике подробностей.",
  "chat.history.sourceMissing": "Источник истории отсутствует или недоступен.",
  "chat.history.updateServer": "Обновите сервер, чтобы безопасно загружать историю разговоров.",
  "chat.history.storagePressure": "Хранилище истории заполнено или недоступно. Освободите место и повторите попытку. Управление агентом остаётся доступным.",

  "artifact.preview": "Просмотр", // Preview
  "artifact.source": "Исходный код", // Source
  "artifact.split": "Рядом", // Split
  "artifact.live": "Автообновление", // Live
  "artifact.liveTitle": "Перезагружается автоматически при изменении файла", // Reloads automatically when the file changes
  "artifact.offline": "Офлайн", // Offline
  "artifact.offlineTitle": "Эта страница не может ничего загружать из интернета. Нажмите, чтобы разрешить для этого файла.", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "Онлайн", // Online
  "artifact.onlineTitle": "Эта страница может загружать файлы из интернета. Нажмите, чтобы снова заблокировать.", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => `Страница пыталась загрузить файлы из интернета (${n}). Они заблокированы.`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "Разрешить для этого файла", // Allow for this file
  "artifact.errorCount": (n: number) => `Ошибок: ${n}`, // ${n} errors
  "artifact.warningCount": (n: number) => `Предупреждений: ${n}`, // ${n} warnings
  "artifact.console": "Консоль", // Console
  "artifact.consoleEmpty": "Нет ошибок и предупреждений.", // No errors or warnings.
  "artifact.clearConsole": "Очистить", // Clear
  "artifact.closeConsole": "Закрыть консоль", // Close console
  "artifact.sendToSession": "Отправить в сессию", // Send to session
  "artifact.sendToSessionTitle": "Вставляет эти ошибки в поле ввода сессии, которая создала эту страницу", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "Этот файл больше недоступен", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `Файл ${name} перемещён или удалён. Откройте его снова из нового места или закройте эту вкладку.`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "Перезагрузить", // Reload
  "artifact.openInBrowser": "Открыть в браузере", // Open in browser
  "artifact.viewportFit": "По размеру вкладки", // Fit to tab
  "artifact.viewportDesktop": "Компьютер", // Desktop
  "artifact.viewportTablet": "Планшет", // Tablet
  "artifact.viewportPhone": "Телефон", // Phone
  "artifact.goToSession": "Перейти к сессии", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `Версия ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `Просмотр версии ${n} (сохранена: ${time})`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "Восстановить эту версию", // Restore this version
  "artifact.backToLatest": "К последней версии", // Back to latest
  "artifact.restoreBody": (n: number) => `Файл будет заменён версией ${n}. Текущее содержимое останется в истории версий.`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "Восстановить", // Restore
  "artifact.restoreFailed": "Не удалось восстановить версию. Попробуйте ещё раз.", // The version could not be restored. Please try again.
  "artifact.openAsTab": "Открыть во вкладке", // Open as tab
  "artifact.closePanel": "Закрыть просмотр", // Close preview
  "artifact.cardOpen": "Открыть", // Open
  "artifact.cardOpenTitle": "Открыть рядом с этой сессией", // Open beside this session
  "artifact.cardKind": "HTML-страница", // HTML page
  "artifact.frameTitle": (name: string) => `Просмотр: ${name}`, // Preview of ${name}
  "newSession.menu": "Новая сессия…", // New Session…
  "newSession.heading": "Над чем будем работать?", // What should we work on?
  "newSession.terminalOnly": "Только вид терминала", // Terminal view only
  "newSession.conversationOnly": "Только вид беседы", // Conversation view only
  "newSession.noConversationView": "У этого агента нет вида беседы, поэтому сессия откроется в виде терминала.", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "У этого агента нет вида терминала, поэтому сессия откроется в виде беседы.", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "Первая задача", // First task
  "newSession.placeholder": "Опишите задачу или задайте вопрос", // Describe a task or ask a question
  "newSession.enterHint": "Enter — начать · Shift+Enter — новая строка", // Enter to start · Shift+Enter for a new line
  "newSession.start": "Начать", // Start
  "newSession.starting": "Запуск…", // Starting…
  "newSession.viewLabel": "Вид", // View
  "newSession.worktreeHint": "Сессия работает в собственной ветке в отдельной папке.", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "Для отдельного рабочего дерева нужен Git-репозиторий.", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "Имя рабочего дерева (необязательно)", // Worktree name (optional)
  "newSession.worktreeNameHint": "Задаёт имя новой папки и ветки. Оставьте пустым, чтобы использовать имя сессии.", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "Тип сессии",
  "newSession.typeTask": "Задача",
  "newSession.typeProject": "Проект",
  "newSession.typeChat": "Чат",
  "newSession.typeTaskHint": "Выполняет задачу без проекта, например импорт проекта.",
  "newSession.typeProjectHint": "Работает в папке проекта.",
  "newSession.typeChatHint": "Обычная беседа без проекта и файлов.",
  "newSession.location": "Проект или коллекция",
  "newSession.locationSearch": "Фильтр проектов и коллекций",
  "newSession.collectionOption": "Коллекция",
  "newSession.newTask": "Новая сессия задачи",
  "newSession.newChat": "Новая сессия чата",
  "systemCollection.projects": "Проекты",
  "systemCollection.agents": "Агенты",
  "systemCollection.terminals": "Терминалы",
  "systemCollection.tasks": "Задачи",
  "systemCollection.chat": "Чаты",
  "systemCollection.projectsHint": "Все проекты. Встроенная коллекция, её нельзя удалить.",
  "systemCollection.agentsHint": "Агенты, запущенные в терминалах. Агент исчезает из списка после завершения.",
  "systemCollection.terminalsHint": "Терминалы, которые сейчас работают.",
  "systemCollection.tasksHint": "Сессии задач, не относящиеся ни к одному проекту.",
  "systemCollection.chatHint": "Сессии чата.",
  "sidebarSection.nav": "Разделы боковой панели",
  "sidebarSection.noTasks": "Сессий задач пока нет.",
  "sidebarSection.noChats": "Сессий чата пока нет.",
  "sidebarSection.setDefaultView": "Сделать видом по умолчанию",
  "sidebarSection.clearDefaultView": "Снять вид по умолчанию",
  "sidebarSection.moveUp": "Переместить вверх",
  "sidebarSection.moveDown": "Переместить вниз",
  "sidebarSection.addDividerAbove": "Добавить разделитель выше",
  "sidebarSection.removeDividerAbove": "Удалить разделитель выше",
  "sidebarSection.addDividerBelow": "Добавить разделитель ниже",
  "sidebarSection.removeDividerBelow": "Удалить разделитель ниже",
  "artifact.comment": "Комментировать", // Comment
  "artifact.commentTitle": "Выберите элементы страницы, чтобы оставить комментарии для агента", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "Нажмите на элемент страницы, чтобы прокомментировать его. Esc — завершить.", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `Комментарий к ${target}`, // Comment on ${target}
  "artifact.commentPlaceholder": "Что здесь изменить?", // What should change here?
  "artifact.commentAdd": "Добавить комментарий", // Add comment
  "artifact.commentMore": "Прокомментировать другой элемент", // Comment on another element
  "artifact.commentRemove": "Удалить комментарий", // Remove comment
  "artifact.showInPage": "Показать на странице", // Show in page
  "artifact.sendCommentsTitle": "Вставляет эти комментарии в поле ввода сессии, которая создала эту страницу", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "Копирует эти комментарии, чтобы отправить их агенту", // Copy these comments to send to an agent
  "artifact.options": "Варианты", // Options
  "artifact.useOption": (id: string) => `Выбрать ${id}`, // Use ${id}
  "artifact.useOptionTitle": "Вставляет в поле ввода сессии, которая создала эту страницу, сообщение с просьбой оставить этот вариант", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "Копирует сообщение с просьбой оставить этот вариант", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "Обзор",
  "kb.sources": "Источники",
  "kb.searchAll": "Поиск по знаниям и заметкам…",
  "kb.localHint": "Папки Markdown на этом компьютере. Редактируйте их здесь или в любом другом редакторе.",
  "kb.archiveHint": "Завершённые беседы. Те, что стоит сохранить, можно добавить в базу знаний.",
  "kb.recent": "Недавно обновлённые",
  "kb.openArchived": "Открыть архивную сессию",
  "kb.editDetails": "Изменить сведения",
  "kb.moreActions": "Другие действия",
  "archive.allSessions": "Все сессии",
  "archive.projects": "Проекты",
  "archive.allProjects": "Все проекты",
  "archive.allAgents": "Все агенты",
  "archive.anyKnowledge": "С знаниями и без",
  "archive.withKnowledge": "Добавлена в базу знаний",
  "archive.withoutKnowledge": "Ещё не добавлена",
  "archive.view": "Вид",
  "archive.viewTree": "Дерево",
  "archive.viewTime": "По дате",
  "archive.newest": "Сначала новые",
  "archive.oldest": "Сначала старые",
  "archive.colSession": "Сессия",
  "archive.colProject": "Проект",
  "archive.colAgent": "Агент",
  "archive.colKnowledge": "Знания",
  "archive.colArchived": "В архиве с",
  "archive.restoreShort": "Восстановить",
  "kb.needsAttention": (count: string) => `Требуют внимания: ${count}`,
  "kb.statusAttention": "Требует внимания",
  "kb.statusOrganized": "Упорядочено",
  "kb.organizedCount": (count: string) => `Упорядочено: ${count}`,
  "kb.failedTimes": (count: string) => `Неудачных попыток: ${count}`,
  "kb.succeededAfter": (count: string) => `Успешно после неудачных попыток: ${count}`,
  "kb.fromSession": "Из сессии",
  "kb.showAllTags": "Показать все теги",
  "kb.inKnowledgeBase": (count: string) => `В базе знаний: ${count}`,
  "kb.entriesCount": (count: string) => `Статей: ${count}`,
  "kb.entriesFrom": (_count: string, sessions: string) => `статей · сессий: ${sessions}`,
  "kb.notesIn": (_count: string, folders: string) => `заметок · папок: ${folders}`,
  "kb.sessionsIn": (_count: string, projects: string) => `сессий · проектов: ${projects}`,
  "kb.lastArchived": "Последнее архивирование",
  "nb.notesWord": (_count: string) => "заметок",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `Сессий: ${sessions} · проектов: ${projects}`,
  "archive.collapseAll": "Свернуть все",
  "kb.andMore": (count: string) => `и ещё ${count}`,
  "kb.searchEntries": "Поиск по статьям…",
  "kb.updatedOn": (date: string) => `Обновлено ${date}`,
  "archive.sessionsCount": (count: string) => `Сессий: ${count}`,


  "gw.title": "Рабочая область Git",
  "gw.commitTemplate": "Загрузить шаблон коммита",
  "gw.conflicts": "Разрешить конфликты",
  ...assist,
  "plugins.title": "Плагины",
  "plugins.subtitle": "Устанавливайте, подключайте, включайте и перезагружайте внешние плагины VelaTerm. Каждый плагин работает в изолированном фоновом процессе и динамически загружает интерфейс.",
  "plugins.installArchive": "Установить из архива…",
  "plugins.linkDev": "Подключить локальный плагин…",
  "plugins.localOnlyHint": "Установка, подключение и переключение плагинов доступны только на локальном хосте.",
  "plugins.archivePathPrompt": "Введите полный путь к архиву .vlxplugin или .zip:",
  "plugins.devPathPrompt": "Введите полный путь к локальной папке плагина с файлом manifest.json:",
  "plugins.empty": "Плагины ещё не установлены. Установите архив .vlxplugin или подключите локальный каталог плагина.",
  "plugins.sourceInstalled": "Установлен",
  "plugins.sourceBuiltin": "Встроенный",
  "plugins.sourceDev": "Локальная разработка",
  "plugins.statusRunning": "Работает",
  "plugins.statusStarting": "Запуск…",
  "plugins.statusDisabled": "Отключён",
  "plugins.statusStopped": "Остановлен",
  "plugins.statusError": "Ошибка",
  "plugins.enable": "Включить",
  "plugins.disable": "Отключить",
  "plugins.reload": "Перезагрузить",
  "plugins.restoreBuiltin": "Восстановить встроенную",
  "plugins.uninstall": "Удалить",
  "plugins.uninstallConfirm": (name: string) => `Удалить плагин «${name}»?`,
  "plugins.removeData": "Также удалить локальный каталог данных этого плагина",
  "plugins.loadFailed": "Не удалось загрузить интерфейс плагина",
  "ports.title": "Порты", // Ports
  "ports.active": "Перенаправленные", // Forwarded
  "ports.activeEmpty": "Нет перенаправленных портов", // No forwarded ports
  "ports.detected": "Обнаруженные", // Detected
  "ports.detectedEmpty": "Прослушиваемые порты не найдены", // No listening ports found
  "ports.selectDetected": "Выберите порт…", // Select a port…
  "ports.filterDetected": "Фильтр портов…", // Filter ports…
  "ports.forwardDetected": "Перенаправить обнаруженный порт", // Forward detected port
  "ports.detectionUnavailable": "Обнаружение портов недоступно на этом хосте", // Port detection is not available on this host
  "ports.manual": "Перенаправить порт", // Forward a port
  "ports.portPlaceholder": "Удалённый порт", // Remote port
  "ports.forward": "Перенаправить", // Forward
  "ports.open": "Открыть в браузере", // Open in browser
  "ports.stop": "Остановить", // Stop
  "ports.localChanged": (port) => `Локальный порт ${port} был занят, поэтому используется другой локальный порт`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "Недоступно — обновите VelaTerm", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `Недопустимый порт: ${port}`, // Invalid port: {port}
  "ports.missingPort": "Введите порт", // Enter a port
  "ports.unknownAction": (action) => `Неизвестное действие: ${action}`, // Unknown action: {action}
  "ports.limit": (max) => `Для одного подключения можно перенаправить не более ${max} портов`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `Порт ${port} не перенаправлен`, // Port {port} is not forwarded
  "statusbar.ports": (n) => `Перенаправлено портов: ${n}`, // {n} forwarded ports
  "settings.showMobileRail": "Мобильное приложение в боковой панели", // Mobile App in sidebar
  "settings.showMobileRailHint": "Показывать значок мобильного приложения в левой панели действий.", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "Скрывать индикатор «Просмотрено»", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "Скрывает фиолетовую точку у просмотренных сессий и счётчик «Просмотрено» в строке состояния, сохраняя фильтр «Просмотрено».",
  "settings.deleteNativeAgentSession": "Удалять беседу агента при удалении сессии", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "По умолчанию включает в диалоге удаления опцию архивирования веток Codex или удаления бесед Claude и Antigravity.",
  "tree.deleteNativeOption": (agents: string) =>
    `Также удалить беседу в ${agents}`,
  "tree.deleteNativeHintCodex":
    "Архивирует ветку в Codex: она исчезнет из активного списка, но останется доступной для восстановления. Без флажка сессия будет удалена только из VelaTerm.",
  "tree.deleteNativeHintDelete":
    "Безвозвратно удаляет беседу в агенте. Без флажка сессия будет удалена только из VelaTerm.",
  "tree.deleteNativeHintMixed":
    "Архивирует ветки в Codex и безвозвратно удаляет беседы в Claude и Antigravity. Без флажка сессии будут удалены только из VelaTerm.",
  "mobileApp.railTitle": "Мобильное приложение", // Mobile App
  "mobileApp.eyebrow": "VELATERM MOBILE", // VELATERM MOBILE
  "mobileApp.headline": "Ваши сессии всегда под рукой.", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "Управляйте VelaTerm со смартфона: следите за агентами, проверяйте ответы, подтверждайте действия и запускайте задачи вдали от рабочего места.", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "Доступно для", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "Начать", // Get started
  "mobileApp.hideFromSidebar": "Скрыть с боковой панели", // Hide from sidebar
  "mobileApp.back": "Назад", // Back
  "mobileApp.setupTitle": "Подключение смартфона", // Connect your phone
  "mobileApp.setupSubtitle":
    "Установите мобильное приложение VelaTerm и подключите его к этому компьютеру по локальной сети, через учётную запись VelaTerm или по SSH.", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "Шаг 1", // Step 1
  "mobileApp.step1Title": "Установите приложение VelaTerm", // Get the VelaTerm app
  "mobileApp.step1Desc":
    "Скачайте VelaTerm для iOS или Android либо отсканируйте QR-код камерой смартфона.", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "Открыть страницу загрузки", // Open download page
  "mobileApp.scanToDownload": "Отсканируйте смартфоном", // Scan with your phone
  "mobileApp.step2Badge": "Шаг 2", // Step 2
  "mobileApp.step2Title": "Подключите этот компьютер", // Connect to this computer
  "mobileApp.step2Desc": "Выберите способ подключения смартфона к сессиям на этом компьютере.", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "Локальная сеть и QR", // LAN & QR
  "mobileApp.methodAccount": "Удалённый доступ по аккаунту", // Account Remote
  "mobileApp.methodSsh": "SSH", // SSH
  "mobileApp.lanDesktopOnly":
    "Удалённый доступ по локальной сети запускается из настольного приложения VelaTerm. Откройте его на компьютере, чтобы запустить службу и создать QR-код для сопряжения.", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "Доступ через учётную запись настраивается в настольном приложении VelaTerm. Войдите на компьютере и выберите проекты или сессии, доступные со смартфона.", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "Подключение по SSH", // Connect over SSH
  "mobileApp.sshDesc":
    "Выберите SSH в мобильном приложении VelaTerm и введите адрес и учётные данные этого компьютера. Приложение откроет защищённый SSH-туннель без открытия HTTP-порта.", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "Откройте мобильное приложение VelaTerm и нажмите «Новое подключение → SSH».", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "Введите имя хоста или IP-адрес, порт SSH и имя пользователя этого компьютера.", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "Выполните вход с помощью пароля или закрытого ключа OpenSSH Ed25519.", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4":
    "Приложение безопасно перенаправит локальную службу VelaTerm через SSH и откроет рабочее пространство.", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "Этот компьютер", // This Computer
  "mobileApp.previewSample": "Предпросмотр", // Preview
  "mobileApp.previewFilterAll": "Все", // All
  "mobileApp.previewFilterActive": "Активные", // Active
  "mobileApp.previewFilterAttention": "Требуют внимания", // Attention
  "mobileApp.previewSectionAttention": "Требуют внимания", // Needs attention
  "mobileApp.previewSectionActive": "Активные", // Active
  "mobileApp.previewEmptyFilter": "Подходящих сессий нет", // No matching sessions
  "mobileApp.previewStatusWorking": "выполняется", // working
  "mobileApp.previewStatusAsking": "ожидает ввода", // awaiting input
  "mobileApp.previewStatusWaiting": "есть ответ", // replied
  "mobileApp.previewStatusBackground": "работает в фоне", // running in background
  "mobileApp.previewStatusRunning": "запущена", // running
  "mobileApp.previewStatusIdle": "готова", // ready
  "mobile.sessionActions": "Действия с сессией", // Session actions
  "mobile.sessionName": "Название сессии", // Session name
  "mobile.markRead": "Отметить как прочитанную", // Mark as read
  "mobile.clearMark": "Убрать метку", // Clear mark
  "mobile.pullToRefresh": "Потяните для обновления", // Pull to refresh
  "mobile.releaseToRefresh": "Отпустите для обновления", // Release to refresh
  "mobile.wordWrap": "Перенос строк", // Wrap lines
  "mobile.copyPath": "Копировать путь", // Copy path
  "mobile.quickSwitch": "Переключить сессию", // Switch session
  "mobile.otherSessions": "Другие сессии", // Other sessions
  "mobile.currentSession": "Текущая", // Current
  "changes.unifiedDiff": "Единый diff", // Unified diff
  "mobile.attachMedia": "Добавить фото или файл", // Add photo or file
  "mobile.regionTitle": "Регион сервиса", // Service region
  "mobile.regionGlobal": "Глобальный (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "Материковый Китай (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "Global", // Global
  "mobile.regionChinaShort": "CN", // CN
  "mobile.passwordlessPairingDetected": "Обнаружено беспарольное сквозное шифрованное сопряжение", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "Создать ключ Ed25519", // Generate Ed25519 key
  "mobile.importKeyFile": "Импортировать файл ключа", // Import key file
  "mobile.keyGenerated": "Создана новая пара ключей Ed25519. Добавьте открытый ключ на сервер перед подключением.", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "Закрытый ключ импортирован.", // Private key imported.
  "mobile.generatedPublicKeyHint": "Добавьте этот открытый ключ в ~/.ssh/authorized_keys на удалённом сервере:", // Add this public key...
  "mobile.copyPublicKey": "Копировать открытый ключ", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "Копировать команду настройки", // Copy setup command
  "mobile.publicKeyCopied": "Скопировано в буфер обмена.", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `Обновление v${version} готово`, // Update vX is ready
  "mobile.otaApplyNow": "Перезапустить и применить", // Restart to apply
  "mobile.showSessions": "Показать список сессий", // Show session list
  "mobile.hideSessions": "Скрыть список сессий", // Hide session list
  "mobile.selectSessionHint": "Выберите сессию из списка, чтобы начать.", // Select a session from the list to begin.
  "mobile.needsAttention": "Требуют внимания", // Needs attention
  "mobile.searchContent": "Поиск по переписке", // Search conversations
  "mobile.searchContentShort": "Текст", // Content
  "mobile.searchContentPlaceholder": "Поиск по сообщениям всех сессий…", // Search across all session messages…
  "mobile.searchContentHint": "Введите ключевые слова для поиска по истории всех сессий.", // Enter keywords...
  "mobile.searchScopeLive": "Активные сессии", // Active sessions
  "mobile.searchScopeAll": "Все сессии", // All sessions
  "mobile.searchFailed": "Поиск временно недоступен. Попробуйте позже.", // Search is temporarily unavailable.
  "mobile.noMatches": "Совпадающие сообщения не найдены.", // No matching messages found.
  "mobile.themeSwitchLight": "Переключить на светлую тему", // Switch to light theme
  "mobile.themeSwitchDark": "Переключить на тёмную тему", // Switch to dark theme
  "mobile.themeSwitchSystem": "Как в системе", // Follow system theme
  "mobile.findInTerminal": "Найти в терминале", // Find in terminal
  "mobile.resetZoom": "Сбросить", // Reset
  "mobile.symbolsKey": "Символы", // Symbols
  "mobile.pasteKey": "Вставить", // Paste
  "mobile.zoomIn": "Увеличить", // Zoom in
  "mobile.termFontSize": "Размер шрифта терминала", // Terminal font size
  "mobile.termFontSmaller": "Уменьшить размер шрифта терминала", // Decrease terminal font size
  "mobile.termFontLarger": "Увеличить размер шрифта терминала", // Increase terminal font size
  "mobile.termFontReset": "Сбросить", // Reset
  "mobile.askingTerminalBanner": "Ожидается ваше подтверждение в терминале.", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "Открыть терминал", // Open terminal
  "mobile.linkActions": "Действия со ссылкой", // Link actions
  "mobile.linkOpen": "Открыть", // Open
  "mobile.linkType": "Ввести", // Type

  "explorer.view": "Вид",
  "explorer.new": "Создать",
  "explorer.more": "Другие действия",
  "explorer.editPath": "Изменить путь",
  "explorer.running": "Выполняется",
  "explorer.dropMove": "Переместить в",
  "explorer.dropCopy": "Копировать в",
  "explorer.dropUpload": "Загрузить в",
  "explorer.unavailable": "Эта папка недоступна.",
  "explorer.selectItem": (name: string) => `Выбрать ${name}`,
  "explorer.title": "Файловый менеджер",
  "explorer.trash": "Корзина VelaTerm",
  "explorer.newTab": "Новая вкладка",
  "explorer.operations": "Задачи с файлами",
  "explorer.up": "Родительская папка",
  "explorer.address": "Расположение",
  "explorer.search": "Поиск в этой папке и вложенных папках…",
  "explorer.favorites": "Избранное",
  "explorer.favorite": "Добавить текущую папку",
  "explorer.unfavorite": "Удалить из избранного",
  "explorer.locations": "Расположения",
  "explorer.home": "Домашняя папка",
  "explorer.desktop": "Рабочий стол",
  "explorer.documents": "Документы",
  "explorer.downloads": "Загрузки",
  "explorer.pictures": "Изображения",
  "explorer.music": "Музыка",
  "explorer.videos": "Видео",
  "explorer.list": "Список",
  "explorer.icons": "Значки",
  "explorer.sort": "Сортировать по",
  "explorer.name": "Имя",
  "explorer.modified": "Изменён",
  "explorer.size": "Размер",
  "explorer.type": "Тип",
  "explorer.ascending": "По возрастанию",
  "explorer.descending": "По убыванию",
  "explorer.link": "Символическая ссылка",
  "explorer.folder": "Папка",
  "explorer.file": "Файл",
  "explorer.items": (n: number) => `${n.toLocaleString()} ${n % 10 === 1 && n % 100 !== 11 ? "элемент" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "элемента" : "элементов"}`,
  "explorer.selected": (n: number) => `Выбрано: ${n.toLocaleString()}`,
  "explorer.empty": "Эта папка пуста.",
  "explorer.noResults": "Подходящих файлов нет.",
  "explorer.skipped": "Пропущено",
  "explorer.restore": "Восстановить",
  "explorer.purge": "Удалить безвозвратно",
  "explorer.moveToTrash": "Переместить в корзину",
  "explorer.move": "Переместить",
  "explorer.compress": "Сжать в ZIP",
  "explorer.extract": "Распаковать архив",
  "explorer.properties": "Свойства",
  "explorer.created": "Создан",
  "explorer.permissions": "Права доступа",
  "explorer.openSystem": "Открыть в приложении по умолчанию",
  "explorer.uploadFolder": "Загрузить папку",
  "explorer.queued": "В очереди",
  "explorer.completed": "Завершено",
  "explorer.noOperations": "Задач с файлами пока нет.",
  "explorer.conflict": "Если элемент уже существует",
  "explorer.conflict.error": "Сообщить о конфликте",
  "explorer.conflict.skip": "Пропустить",
  "explorer.conflict.keepBoth": "Сохранить оба",
  "explorer.conflict.replace": "Заменить",
  "explorer.trashHint": "Удалённые здесь элементы сохраняются в корзине VelaTerm. Их можно восстановить в исходном расположении.",
  "explorer.purgeHint": "Эти элементы будут удалены безвозвратно. Отменить это действие нельзя.",
  "explorer.replaceHint": "Перед заменой существующий элемент перемещается в корзину VelaTerm. Папки заменяются целиком, без объединения.",
  "explorer.incomplete": "Некоторые элементы не удалось прочитать или достигнут предел поиска. Уточните запрос или откройте вложенную папку.",
  "explorer.previewLimit": "Предпросмотр медиафайлов доступен для файлов до 32 МБ. Откройте или скачайте файл для просмотра.",
  "explorer.clipboardEmpty": "Сначала скопируйте или вырежьте файлы в файловом менеджере.",
  "explorer.folderConflict": "Имя целевой папки уже занято файлом.",
  "explorer.sessions": "Сессии",
  "explorer.free": (size: string) => `Свободно: ${size}`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "Содержит изменения",
  "explorer.git.M": "Изменён",
  "explorer.git.A": "Добавлен",
  "explorer.git.D": "Удалён",
  "explorer.git.R": "Переименован",
  "explorer.git.U": "Не отслеживается",
  "explorer.git.C": "Конфликт",
  "explorer.ahead": (n: number) => `Впереди на ${n} ${plural(n, "коммит", "коммита", "коммитов")}`,
  "explorer.behind": (n: number) => `Позади на ${n} ${plural(n, "коммит", "коммита", "коммитов")}`,
  "explorer.inspector": "Инспектор",
  "explorer.changes": "Изменения",
  "explorer.info": "Сведения",
  "explorer.noSelection": "Элемент не выбран",
  "explorer.notRepository": "Этот файл не находится в репозитории Git.",
  "explorer.binaryChanges": "В этом двоичном файле есть незафиксированные изменения.",
  "explorer.noChanges": "Нет незафиксированных изменений",
  "explorer.uncommitted": "Незафиксированные изменения",
  "explorer.diffTruncated": "Показано только начало изменений.",
  "explorer.viewOptions": "Параметры вида",
  "explorer.clearSelection": "Снять выделение",
  "explorer.columnsView": "Столбцы",
  "explorer.dualPane": "Две панели",
  "explorer.paneLayout": "Расположение панелей",
  "explorer.closePane": "Закрыть панель",
  "explorer.expandPane": "Развернуть панель",
  "explorer.restorePanes": "Вернуть разделённый вид",
  "explorer.fkey.view": "Просмотр",
  "explorer.fkey.edit": "Изменить",
  "explorer.fkey.switch": "Сменить панель",
  "explorer.openInTerminal": "Открыть текущую папку в терминале",
  "explorer.link.button": "Связать с терминалом",
  "explorer.link.none": "Нет запущенных терминалов",
  "explorer.link.unlink": "Отвязать терминал",
  "explorer.link.linked": (name: string) => `Связано с ${name}`,
  "explorer.link.follows": "Следует за папкой терминала",
  "explorer.link.cdHere": "Перейти в терминале в эту папку",
  "explorer.link.busy": "Терминал выполняет команду.",
  "explorer.link.unavailable": "В этой системе нельзя определить папку этого терминала.",
  "explorer.activity": "Активность",
  "explorer.changes.others": "Прочие изменения",
  "explorer.changes.count": (n: number) => `Изменено: ${n.toLocaleString()} ${plural(n, "файл", "файла", "файлов")}`,
  "explorer.changes.openSession": "Открыть сессию",
  "explorer.changes.discardTitle": "Отменить изменения",
  "explorer.changes.discardHint": "Выбранные файлы вернутся к последнему зафиксированному состоянию, а новые файлы будут удалены. Это действие нельзя отменить.",
  "explorer.changes.notRepository": "Эта папка не находится в репозитории Git.",
  "explorer.search.names": "Имена",
  "explorer.search.contents": "Содержимое",
  "explorer.search.case": "С учётом регистра",
  "explorer.search.word": "Слово целиком",
  "explorer.search.regex": "Регулярное выражение",
  "explorer.search.kind": "Тип",
  "explorer.search.anyKind": "Любой тип",
  "explorer.search.code": "Код",
  "explorer.search.documents": "Документы",
  "explorer.search.images": "Изображения",
  "explorer.search.media": "Аудио и видео",
  "explorer.search.archives": "Архивы",
  "explorer.search.anyTime": "За всё время",
  "explorer.search.today": "Сегодня",
  "explorer.search.week": "За 7 дней",
  "explorer.search.month": "За 30 дней",
  "explorer.search.year": "За год",
  "explorer.search.skipDeps": "Пропускать папки зависимостей",
  "explorer.search.searching": "Поиск…",
  "explorer.search.summary": (m: number, f: number, s: string) => `${m.toLocaleString()} ${plural(m, "совпадение", "совпадения", "совпадений")} в ${f.toLocaleString()} ${plural(f, "файле", "файлах", "файлах")} · ${s} с`,
  "explorer.search.save": "Сохранить поиск",
  "explorer.search.saved": "Сохранённые поиски",
  "explorer.search.remove": "Удалить сохранённый поиск",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()} ${plural(n, "совпадение", "совпадения", "совпадений")}`,
  "explorer.search.moreFiles": (n: number) => `Не показано ещё ${n.toLocaleString()} ${plural(n, "файл", "файла", "файлов")}.`,

  "settings.setupWizard": "Мастер начальной настройки",
  "settings.setupWizardHint": "Повторно открыть пошаговую настройку темы, шрифтов и импорта проектов агентов.",
  "settings.setupWizardOpen": "Открыть мастер",

  "onboarding.ariaLabel": "Мастер настройки VelaTerm",
  "onboarding.stepsAria": "Шаги настройки",
  "onboarding.skip": "Пропустить",
  "onboarding.stepTheme": "Тема",
  "onboarding.stepTypography": "Шрифты",
  "onboarding.stepProjects": "Проекты",
  "onboarding.stepReady": "Готово",
  "onboarding.themeTitle": "Добро пожаловать в VelaTerm",
  "onboarding.themeSubtitle": "Единое рабочее пространство для терминалов и ИИ-агентов разработки. Выберите оформление, комфортное для долгой работы.",
  "onboarding.colorMode": "Цветовой режим",
  "onboarding.modeSystem": "Системный",
  "onboarding.modeLight": "Светлый",
  "onboarding.modeDark": "Тёмный",
  "onboarding.themePalette": "Палитра темы",
  "onboarding.accentColor": "Акцентный цвет",
  "onboarding.typographyTitle": "Настройте шрифты и размеры",
  "onboarding.typographySubtitle": "Подберите удобные шрифты и размеры текста для интерфейса, терминала и режима диалога.",
  "onboarding.densityCompactDesc": "Компактные текст, значки и панели, чтобы на экране помещалось больше",
  "onboarding.densityRegularDesc": "Сбалансированный масштаб для большинства настольных экранов",
  "onboarding.densityComfyDesc": "Крупные текст, значки и элементы управления для комфортного чтения",
  "onboarding.fontsHeading": "Шрифты и размеры",
  "onboarding.uiFontHint": "Меню, боковая панель, вкладки и диалоги",
  "onboarding.monoFont": "Шрифт терминала и кода",
  "onboarding.monoFontHint": "Вывод терминала, diff и блоки кода",
  "onboarding.typographyFootnote": "Шрифты интерфейса, терминала и диалога можно в любой момент отдельно настроить в разделе «Настройки».",
  "onboarding.projectsTitle": "Импорт проектов агентов",
  "onboarding.projectsSubtitle": "Перенесите локальные репозитории, с которыми вы уже работаете в других ИИ-агентах, чтобы не начинать с пустого окна.",
  "onboarding.importSessionsToggle": "Также импортировать нативные диалоги агентов",
  "onboarding.importSessionsHint": "Продолжайте прошлые обсуждения прямо в VelaTerm без потери контекста.",
  "onboarding.sessionsScopeAria": "Количество диалогов на проект",
  "onboarding.sessionsRecent10": "10 последних на проект",
  "onboarding.sessionsRecent5": "5 последних на проект",
  "onboarding.sessionsAll": "Все диалоги",
  "onboarding.discoveredCount": ({ count }: { count: number }) =>
    `${plural(count, "Найден", "Найдено", "Найдено")} ${count} ${plural(count, "проект", "проекта", "проектов")}`,
  "onboarding.addLocalFolder": "Добавить локальную папку…",
  "onboarding.searchProjects": "Фильтр по названию, пути или агенту",
  "onboarding.scanningProjects": "Сканирование локальной истории агентов…",
  "onboarding.noMatchingProjects": "Подходящие проекты не найдены.",
  "onboarding.noDiscoveredProjects": "На этом устройстве не найдено локальной истории проектов агентов. Добавьте любую папку, чтобы начать работу.",
  "onboarding.alreadyImported": "Импортирован",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) =>
    `${count} ${plural(count, "сессия", "сессии", "сессий")}`,
  "onboarding.latestSessionPreview": (title: string) => `Последняя: ${title}`,
  "onboarding.discoveryBoundaryNote": "Автопоиск сканирует локальные истории Claude Code, Codex, OpenCode, Kiro, Pi, OMP, ZCode и DeepSeek. Агенты без локального индекса рабочих областей (например, Antigravity, Cursor и Copilot) работают сразу с любой добавленной папкой.",
  "onboarding.readyTitle": "Рабочее пространство готово",
  "onboarding.readySubtitle": "Все параметры сохранены. Выберите, как начать первую сессию.",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `В боковую панель импортировано ${projects} ${plural(projects, "проект", "проекта", "проектов")} и ${sessions} ${plural(sessions, "диалог", "диалога", "диалогов")}.`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `В боковую панель добавлено ${projects} ${plural(projects, "проект", "проекта", "проектов")}.`,
  "onboarding.detectedAgentsTitle": "Обнаруженные ИИ-агенты",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) =>
    `${count} ${plural(count, "готов", "готовы", "готовы")}`,
  "onboarding.noAgentsDetected": "Локальные CLI-агенты пока не обнаружены.",
  "onboarding.agentsInstallHint": "Вы можете в любой момент установить, обновить или настроить Antigravity, Claude Code, Codex и других агентов в разделе Настройки → Агенты.",
  "onboarding.launchpadTitle": "С чего начать",
  "onboarding.actionResumeLatest": "Продолжить последний импортированный диалог",
  "onboarding.actionNewSession": "Начать новую ИИ-сессию",
  "onboarding.actionNewSessionDesc": "Выберите агента, модель и задачу, чтобы сразу приступить к работе",
  "onboarding.actionEnterWorkspace": "Перейти в рабочее пространство",
  "onboarding.actionEnterWorkspaceDesc": "Изучите дерево проектов, терминалы и панели в удобном темпе",
  "onboarding.back": "Назад",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `Шаг ${current} из ${total}`,
  "onboarding.nextTypography": "Далее: Шрифты",
  "onboarding.nextProjects": "Далее: Импорт проектов",
  "onboarding.importing": "Импорт…",
  "onboarding.importAndContinue": ({ count }: { count: number }) =>
    `Импортировать ${count} ${plural(count, "проект", "проекта", "проектов")} и продолжить`,
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `Импортировать ${projects} ${plural(projects, "проект", "проекта", "проектов")} · ${sessions} ${plural(sessions, "сессию", "сессии", "сессий")}`,
  "onboarding.agentFilterLabel": "Выбор по типу агента",
  "onboarding.agentFilterAll": "Все",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `${selected} / ${total} ${plural(total, "сессия", "сессии", "сессий")}`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `Сессии для импорта (${selected} / ${total})`,
  "onboarding.selectAllSessions": "Выбрать все",
  "onboarding.clearSessions": "Очистить",
  "onboarding.noAgentsSelected": "Выберите выше хотя бы одного ИИ-агента, чтобы увидеть соответствующие проекты и сессии.",
  "onboarding.continueWithoutImport": "Продолжить",
  "onboarding.finish": "Открыть VelaTerm",
  "onboarding.previewAria": "Предпросмотр рабочего пространства",
  "onboarding.previewLabel": "Предпросмотр",
  "onboarding.previewSearch": "Поиск сессий и команд…",
  "onboarding.previewProjectsHeading": "Проекты",
  "onboarding.previewSessionOne": "Исправить auth middleware",
  "onboarding.previewSessionTwo": "Проверить схему API",
  "onboarding.previewUserPrompt": "Собери сводку по упавшим тестам и предложи аккуратное исправление.",
  "onboarding.previewAssistantReply": "Причина найдена в обновлении токена. После правки все проверки проходят:",
  "onboarding.previewFootnote": "Изменения применяются сразу и автоматически синхронизируются между окнами.",
  "scheduler.title": "Запланированные задачи",
  "scheduler.subtitle": "Автоматический запуск команд оболочки и сессий ИИ-агентов по локальному расписанию.",
  "scheduler.overview": "Обзор",
  "scheduler.back": "Назад",
  "scheduler.saving": "Сохранение…",
  "scheduler.searchPlaceholder": "Фильтр запланированных задач…",
  "scheduler.filterKind": "Фильтр по типу задачи",
  "scheduler.filterAll": "Все",
  "scheduler.kindCommand": "Команда",
  "scheduler.kindCommandDesc": "Выполняет команду или скрипт оболочки в выбранном проекте или каталоге и сохраняет журнал.",
  "scheduler.kindAgent": "ИИ-агент",
  "scheduler.kindAgentDesc": "Отправляет запрос Antigravity, Claude, Codex или другому поддерживаемому агенту в нативной сессии.",
  "scheduler.newTask": "Новая задача по расписанию",
  "scheduler.editTask": "Редактировать задачу",
  "scheduler.newCommandTask": "Новая командная задача",
  "scheduler.newAgentTask": "Новая задача агента",
  "scheduler.emptyTitle": "Запланированных задач пока нет",
  "scheduler.emptyDesc": "Создайте командную задачу или задачу ИИ-агента с расписанием cron, интервалом или разовым запуском.",
  "scheduler.noMatches": "Подходящих задач не найдено",
  "scheduler.kpiTotal": "Всего задач",
  "scheduler.kpiEnabled": "Активные",
  "scheduler.kpiRunning": "Выполняются",
  "scheduler.kpiFailed": "Ошибки",
  "scheduler.tasksHeading": "Задачи",
  "scheduler.recentRunsHeading": "Недавние запуски",
  "scheduler.configHeading": "Конфигурация",
  "scheduler.historyHeading": "История запусков",
  "scheduler.noRunsYet": "Эта задача ещё не запускалась.",
  "scheduler.taskNotFound": "Запланированная задача не найдена.",
  "scheduler.runNow": "Запустить сейчас",
  "scheduler.cancelRun": "Отменить запуск",
  "scheduler.enable": "Включить",
  "scheduler.disable": "Приостановить",
  "scheduler.confirmDelete": "Подтвердить удаление",
  "scheduler.nextRun": "Следующий запуск",
  "scheduler.lastRun": "Последний запуск",
  "scheduler.runCount": "Всего запусков",
  "scheduler.openSession": "Открыть сессию",
  "scheduler.showOutput": "Показать вывод",
  "scheduler.hideOutput": "Скрыть вывод",
  "scheduler.outputLabel": "Вывод",
  "scheduler.sectionType": "Тип задачи",
  "scheduler.sectionBasic": "Основные сведения",
  "scheduler.sectionSchedule": "Расписание",
  "scheduler.sectionCommand": "Параметры команды",
  "scheduler.sectionAgent": "Параметры агента",
  "scheduler.fieldName": "Название",
  "scheduler.namePlaceholderCommand": "например: Ночная проверка резервных копий",
  "scheduler.namePlaceholderAgent": "например: Ежедневный обзор PR",
  "scheduler.fieldDescription": "Описание",
  "scheduler.descriptionPlaceholder": "Необязательное примечание о назначении задачи",
  "scheduler.fieldEnabled": "Включить расписание сразу",
  "scheduler.scheduleCron": "Cron",
  "scheduler.scheduleInterval": "Интервал",
  "scheduler.scheduleOnce": "Однократно",
  "scheduler.preset5m": "Каждые 5 мин",
  "scheduler.presetHourly": "Каждый час",
  "scheduler.presetDaily9": "Ежедневно в 09:00",
  "scheduler.presetWeekdays9": "По будням в 09:00",
  "scheduler.presetWeeklyMon": "По понедельникам в 09:00",
  "scheduler.fieldCronExpr": "Выражение Cron",
  "scheduler.cronHint": "Стандартный формат из 5 полей: минута час день месяц день-недели (локальное время), либо @hourly / @daily / @weekly.",
  "scheduler.cronRequired": "Введите выражение cron из 5 полей.",
  "scheduler.nextRunsPreview": "Ближайшие запуски",
  "scheduler.fieldIntervalValue": "Запускать каждые",
  "scheduler.fieldIntervalUnit": "Единица",
  "scheduler.unitMinutes": "Минуты",
  "scheduler.unitHours": "Часы",
  "scheduler.unitDays": "Дни",
  "scheduler.fieldOnceAt": "Время запуска",
  "scheduler.onceHint": "Выполняется один раз в указанное локальное время, затем автоматически приостанавливается.",
  "scheduler.fieldMissedPolicy": "При пропуске в офлайне",
  "scheduler.missedPolicyHint": "Определяет действие, если компьютер спал или VelaTerm был закрыт во время запуска.",
  "scheduler.missedSkip": "Пропускать пропущенные запуски",
  "scheduler.missedRunOnce": "Выполнить один раз после пробуждения или запуска",
  "scheduler.fieldProject": "Проект",
  "scheduler.noProject": "Нет",
  "scheduler.fieldCwd": "Рабочий каталог",
  "scheduler.cwdHint": "Оставьте пустым, чтобы использовать каталог выбранного проекта или домашний каталог.",
  "scheduler.fieldCommand": "Команда оболочки",
  "scheduler.commandPlaceholder": "echo \"Проверка пройдена\"",
  "scheduler.fieldShell": "Оболочка",
  "scheduler.defaultShell": "Оболочка по умолчанию",
  "scheduler.fieldTimeout": "Тайм-аут (секунды)",
  "scheduler.fieldAgent": "Агент",
  "scheduler.selectAgent": "Выберите агента",
  "scheduler.fieldSessionMode": "Режим сессии",
  "scheduler.sessionModeHint": "Создавать новую сессию при каждом запуске или продолжать в одной постоянной сессии.",
  "scheduler.sessionModeNew": "Новая сессия на каждый запуск",
  "scheduler.sessionModeReuse": "Повторно использовать одну сессию",
  "scheduler.fieldTargetSession": "Целевая сессия",
  "scheduler.autoCreateSession": "Создать автоматически при первом запуске",
  "scheduler.fieldPrompt": "Запрос",
  "scheduler.promptPlaceholder": "Опишите задачу, которую агент должен выполнить по расписанию…",
  "scheduler.statusScheduled": "Запланировано",
  "scheduler.statusPaused": "Приостановлено",
  "scheduler.status.running": "Выполняется",
  "scheduler.status.success": "Успешно",
  "scheduler.status.error": "Ошибка",
  "scheduler.status.cancelled": "Отменено",
  "scheduler.status.timeout": "Тайм-аут",
  "scheduler.trigger.schedule": "По расписанию",
  "scheduler.trigger.manual": "Вручную",
  "scheduler.trigger.catchup": "Догоняющий",
  "scheduler.trigger.cli": "CLI",
  "scheduler.everySeconds": (n: number) => `Каждые ${n} с`,
  "scheduler.everyMinutes": (n: number) => `Каждые ${n} мин`,
  "scheduler.everyHours": (n: number) => `Каждые ${n} ч`,
  "scheduler.everyDays": (n: number) => `Каждые ${n} дн`,
  "scheduler.errorNameRequired": "Введите название задачи.",
  "scheduler.errorIntervalInvalid": "Введите корректный положительный интервал.",
  "scheduler.errorOnceInvalid": "Выберите корректные дату и время.",
  "scheduler.errorCommandRequired": "Введите команду оболочки.",
  "scheduler.errorAgentRequired": "Выберите ИИ-агента.",
  "scheduler.errorPromptRequired": "Введите запрос для агента.",
  "tree.gitOpenPanel": "Открыть панель Git",
  "tree.gitSwitchBranchMenu": "Переключить / создать ветку…",
  "tree.gitSwitchBranchTitle": "Переключение или создание ветки",
  "tree.gitCurrentBranch": (branch: string) => `Текущая ветка: ${branch}`,
  "tree.gitDetachedHead": "Отделённый HEAD",
  "tree.gitSwitchTab": "Переключить ветку",
  "tree.gitCreateBranchTab": "Новая ветка",
  "tree.gitTargetBranchLabel": "Целевая ветка",
  "tree.gitNewBranchNameLabel": "Имя ветки",
  "tree.gitBaseBranchLabel": "Базовая ветка",
  "tree.gitBranchCurrentTag": "Текущая",
  "tree.gitBranchWorktreeTag": "В worktree",
  "tree.gitNoOtherBranches": "Других локальных веток для переключения нет.",
  "tree.gitSwitchConfirm": "Переключить",
  "tree.gitCreateBranchConfirm": "Создать и перейти",
  "tree.gitBranchExists": (branch: string) => `Ветка «${branch}» уже существует.`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `Ветка «${branch}» уже открыта в другом worktree.`,
  "tree.gitBranchDirtyError": "Незафиксированные изменения будут перезаписаны при переключении ветки. Сначала зафиксируйте или отмените их.",
  "tree.gitBranchInvalidName": "Введите корректное имя ветки.",
  "tree.gitBranchNotFound": "Выбранная ветка не найдена.",
  "tree.gitBranchSwitchFailed": "Сейчас не удалось переключить ветку. Проверьте незафиксированные изменения или активные операции Git и повторите попытку.",
  "tree.gitFetchDone": "Получены последние обновления из удалённого репозитория.",
  "tree.gitPullDone": "Последние изменения извлечены.",
  "tree.gitPushDone": "Коммиты отправлены в удалённый репозиторий.",
  "tree.gitPullDiverged": "Локальная и удалённая ветки разошлись. Откройте панель Git, чтобы получить изменения с перебазированием или слиянием.",
  "tree.gitPushRejected": "В удалённом репозитории есть более новые коммиты. Сначала получите изменения, затем отправьте снова.",
  "tree.gitNoRemote": "Удалённый репозиторий или отслеживаемая ветка не настроены.",
  "tree.gitSyncDirtyError": "Незафиксированные изменения препятствуют выполнению операции. Сначала зафиксируйте или отмените их на панели Git.",
  "tree.gitSyncFailed": "Не удалось завершить синхронизацию. Проверьте подключение к сети или откройте панель Git.",
  "settings.chatPromptSuggestions": "Предложения сообщений",
  "settings.chatPromptSuggestionsHint": "Показывать подсказки для следующего сообщения в Claude Code. Изменения настроек генерации подсказок вступят в силу при следующем запуске Claude Code.",
  "chat.promptSuggestionHint": "Tab — вставить",
  "plugins.uploadArchive": "Загрузить архив…",
  "connect.passwordlessDetected": "Обнаружена беспарольная ссылка сопряжения со сквозным шифрованием.",
  "remoteClose.title": (host: string) => `Отключиться от ${host}`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(`активных сессий агентов: ${agents}`);
    if (terminals > 0) parts.push(`работающих терминалов: ${terminals}`);
    return parts.length > 0 ? `На этом узле работают сессии (${parts.join(", ")}).` : "На этом узле есть активные сессии.";
  },
  "remoteClose.body": "«Остановить сервер» завершает удалённую службу и все активные сессии в этом рабочем пространстве. «Оставить работать» закрывает только это окно и сохраняет сессии до следующего подключения.",
  "remoteClose.rememberKeep": "Всегда оставлять этот узел работать в фоне",
  "remoteClose.rememberKeepHint": "В следующий раз закрывать окно без подтверждения, не останавливая удалённый сервер.",
  "remoteClose.stopServer": "Остановить сервер",
  "remoteClose.keepRunning": "Оставить работать",
  "conn.sshServerStopped": "Удалённый сервер остановлен (возможно, узел был перезагружен).",
  "conn.restartServer": "Перезапустить сервер и подключиться",
};

export default ru;
