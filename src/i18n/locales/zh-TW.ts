//! Traditional Chinese dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.

import type en from "./en";
import assist from "../assist/zh-TW.ts";

const zhTW: typeof en = {
  "panel.turnStats": "本輪統計",
  "panel.fileCount": (n: number) => `${n} 個檔案`,
  "panel.showChangedFiles": "檢視本輪修改的檔案",
  "panel.noFilesChanged": "本輪沒有編輯任何檔案。",
  "panel.shellEditsNotListed": "透過 Shell 指令所做的修改不會列出。",
  "panel.usageShowScope": (scope: string) => `顯示 ${scope}`,
  "panel.usageHideScope": (scope: string) => `隱藏 ${scope}`,
  "panel.droid.sessionTitle": "會話用量",
  "panel.droid.credits": "額度",
  "panel.droid.tokens": "Token",
  "panel.droid.note": "本次對話的 Factory 額度與 Token 用量（含子智慧體）。使用自備（BYOK）模型的對話額度記為 0，Token 仍會統計。",
  "panel.droid.waiting": "首次回覆後顯示",
  "panel.amp.sessionTitle": "會話計費",
  "panel.amp.cost": "費用",
  "panel.amp.tokens": "Token",
  "panel.amp.requests": "請求",
  "panel.amp.costNote": "僅包含 Amp 自身計費的部分；透過已連結的訂閱或你自己的 API 金鑰產生的用量不計入。",
  "panel.amp.waiting": "首次回覆後顯示",
  "translation.swap": "交換語言",
  "translation.openai": "OpenAI 相容介面",
  "translation.bing": "Bing 翻譯（免 API 金鑰）",
  "translation.bingHint": "使用 Bing 免費翻譯，無需 API 金鑰或 Microsoft 帳戶。",
  "translation.google": "Google 翻譯（免 API 金鑰）",
  "translation.googleHint": "使用 Google 免費翻譯，無需 API 金鑰或 Google 帳戶。",
  "translation.rateLimited": "翻譯請求過於頻繁，請稍後再試。",
  "translation.saved": "設定已儲存。",

  "translation.title": "翻譯",
  "translation.enable": "啟用翻譯",
  "translation.visibility": "啟用此功能後，工作階段才會顯示翻譯控制項。",
  "translation.defaultEnabled": "預設開啟翻譯",
  "translation.defaultEnabledHint": "尚未個別儲存翻譯設定的工作階段會使用此預設值。變更會自動儲存。",
  "translation.conversationKinds": "適用的智慧體類型",
  "translation.conversationKindsHint": "僅在所選智慧體類型的工作階段中顯示翻譯控制項並啟用自動翻譯。變更會自動儲存。",
  "translation.chooseConversationKinds": "請選擇智慧體類型",
  "translation.allConversationKinds": "全部智慧體類型",
  "translation.kindSaveFailed": "智慧體類型儲存失敗，目前的選擇尚未儲存。",
  "translation.noConversationKinds": "尚未選擇智慧體類型，所有工作階段均隱藏翻譯選項。",
  "translation.engine": "翻譯引擎",
  "translation.api": "API 服務",
  "translation.service": "已儲存的服務",
  "translation.newService": "新增服務",
  "translation.editService": "編輯服務",
  "translation.name": "服務名稱",
  "translation.protocol": "通訊協定",
  "translation.apiKey": "API 金鑰",
  "translation.copyKey": "複製 API 金鑰",
  "translation.keyCopied": "已複製 API 金鑰",
  "translation.showKey": "顯示 API 金鑰",
  "translation.hideKey": "隱藏 API 金鑰",
  "translation.keyConfigured": "已設定 API 金鑰",
  "translation.keyNotConfigured": "尚未設定 API 金鑰",
  "translation.deleteServiceConfirm": "刪除此服務及其已儲存的 API 金鑰？",
  "translation.saveConfig": "儲存設定",
  "translation.test": "測試連線",
  "translation.testHint": "使用已儲存的設定，將英文範例「Connection test.」翻譯為德文。",
  "translation.testSuccess": "連線測試成功。",
  "translation.hostOnly": "請在主機桌面端設定翻譯服務。",
  "translation.configure": "請先在設定中配置翻譯。",
  "translation.languages": "翻譯語言",
  "translation.moreSettings": "更多設定",
  "translation.source": "來源語言",
 "translation.target": "目標語言",
  "translation.chooseTarget": "請先選擇目標語言。",
  "translation.auto": "自動偵測",
  "translation.outgoing": "傳送前翻譯",
  "translation.replies": "翻譯回覆",
  "translation.replySource": "回覆來源語言",
  "translation.replyTarget": "回覆目標語言",
  "translation.replyDisplay": "回覆顯示方式",
  "translation.original": "原文",
  "translation.translation": "譯文",
  "translation.both": "全文雙語",
  "translation.immersive": "沉浸式",
  "translation.copyBoth": "複製原文與譯文",
  "translation.copyTranslation": "複製譯文",
  "translation.copiedBoth": "已複製原文與譯文",
  "translation.copiedTranslation": "已複製譯文",
  "translation.duration": (time: string) => `翻譯耗時 ${time}`,
  "translation.translating": "正在翻譯…",
  "translation.failed": "翻譯失敗，訊息尚未傳送。",
  "translation.canceled": "翻譯已取消，訊息尚未傳送。",
  "translation.cancel": "取消翻譯",
  "translation.retry": "重試翻譯",
  "translation.sendOriginal": "傳送原文",
  "translation.sent": "已傳送的譯文",
  "translation.showSent": "顯示已傳送的譯文",
  "translation.hideSent": "收合已傳送的譯文",
  "translation.stale": "此譯文對應先前的原文、語言設定或引擎設定。",
  "translation.unavailable": "翻譯無法使用，請檢查所選智慧代理或服務。",
  "translation.invalid": "請檢查翻譯設定和語言選項。",
  "translation.structure": "譯文未能保留訊息結構，請重試。",
  "translation.network": "翻譯服務無法使用，請重試。",
  "translation.paymentRequired": "翻譯服務要求付款（HTTP 402），請檢查 API 帳戶餘額或付款狀態。",

  "tree.orchestrationMenu": "編排會話",
  "tree.orchestrationInfo": "編排資訊",
  "tree.newPlanExecuteSession": "新增編排會話…",
  "tree.bindPlanExecuteWorkflow": "設為編排會話…",
  "tree.bindAsExecutorWorkflow": "設為執行會話…",
  "tree.bindPlanExecuteSelected": "將所選設為編排會話…",
  "tree.bindAsExecutorsSelected": "將所選設為執行會話…",
  "bindPlanExecute.title": "綁定編排會話",
  "bindPlanExecute.intro": "將既有對話會話設為指揮會話，並可選擇將既有對話會話綁定為執行會話。",
  "bindPlanExecute.planSessionLabel": "指揮會話",
  "bindPlanExecute.planPlaceholder": "選擇指揮會話…",
  "bindPlanExecute.planSessionHint": "選擇一個對話檢視會話，用於統籌編排並接收執行報告。",
  "bindPlanExecute.execSessionsLabel": "執行會話",
  "bindPlanExecute.execPlaceholder": "暫不綁定（派發時建立）",
  "bindPlanExecute.execSummary": (n: number) => `已選擇 ${n} 個執行會話`,
  "bindPlanExecute.execHintNone": "留空時，將在指揮會話派發任務時依需求建立執行會話。",
  "bindPlanExecute.execHintSingle": "所選執行會話將直接重複使用為單一任務執行者。",
  "bindPlanExecute.execHintMultiple": (n: number) => `所選 ${n} 個執行會話將綁定為該指揮會話下的並行任務工作流程。`,
  "bindPlanExecute.execHintExtend": (n: number) => `請至少選擇 1 個執行會話追加至此進行中的編排（目前最多還可並行追加 ${n} 個，任務完成或停止後會自動釋放名額）。`,
  "bindPlanExecute.execLimitError": (n: number) => `同一時間最多只能有 ${n} 個進行中的執行會話。`,
  "bindPlanExecute.tagChild": "子會話",
  "bindPlanExecute.tagExtendable": "可追加執行會話",
  "bindPlanExecute.tagInWorkflow": "已在進行中編排",
  "bindPlanExecute.tagNotChat": "非對話檢視",
  "bindPlanExecute.tagUnsupported": "不支援的智慧體",
  "bindPlanExecute.reparentLabel": "將執行會話移至指揮會話子層",
  "bindPlanExecute.reparentHint": "在側欄樹中將同專案的所選執行會話整理為指揮會話的直接子會話。",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `此指揮會話已有進行中的編排（目前 ${tasks} 個進行中任務，最多還可並行追加 ${remaining} 個）。`,
  "bindPlanExecute.lockedReviewEnabled": "此編排已鎖定啟用獨立審核。",
  "bindPlanExecute.lockedReviewDisabled": "此編排已鎖定停用獨立審核。",
  "bindPlanExecute.lockedReviewLegacy": "此編排採用舊版指揮驗收協議。",
  "bindPlanExecute.promptLabel": "任務或補充說明（選填）",
  "bindPlanExecute.promptHint": "選填。留空時將依指揮會話目前的對話脈絡繼續整理並派發。",
  "bindPlanExecute.submit": "綁定編排",
  "bindPlanExecute.submitExtend": "追加執行會話",
  "bindPlanExecute.binding": "正在綁定…",
  "bindPlanExecute.footerHint": "既有對話內容將完整保留，系統會向指揮會話傳送編排協議說明。",
  "bindPlanExecute.plannerRequired": "請選擇一個符合條件的指揮會話。",
  "bindPlanExecute.extendExecRequired": "請至少選擇一個執行會話以追加至進行中的編排。",
  "bindPlanExecute.deliveryBlocked": "編排已儲存，但通知指揮會話失敗，請重試傳送。",
  "orchInfo.title": "編排詳情",
  "orchInfo.intro": "檢視參與本次編排的指揮會話、審核會話與執行會話。",
  "orchInfo.refresh": "重新整理",
  "orchInfo.loading": "正在載入編排詳情…",
  "orchInfo.loadFailed": "暫時無法載入編排詳情，請重試。",
  "orchInfo.empty": "目前會話未參與任何編排工作流。",
  "orchInfo.workflowsLabel": "編排清單",
  "orchInfo.workflowTab": (n: number) => `編排 #${n}`,
  "orchInfo.workflowId": "編排 ID",
  "orchInfo.copyWorkflowId": "複製編排 ID",
  "orchInfo.copySessionId": "複製會話 ID",
  "orchInfo.round": (n: number) => `第 ${n} 輪`,
  "orchInfo.currentSession": "目前會話",
  "orchInfo.archived": "已封存",
  "orchInfo.sessionMissing": "該會話已不存在。",
  "orchInfo.queuedCount": (n: number) => `${n} 則待傳送`,
  "orchInfo.worktreeLabel": (name: string) => `工作樹：${name}`,
  "orchInfo.plannerRole": "指揮會話",
  "orchInfo.reviewerRole": "審核會話",
  "orchInfo.executorsRole": "執行會話",
  "orchInfo.ownerRole": "發起會話",
  "orchInfo.executorCount": (n: number) => `共 ${n} 個`,
  "orchInfo.reviewerPending": "尚未建立，將於執行會話提交執行報告時自動建立。",
  "orchInfo.reviewerDisabled": "此編排未啟用獨立審核。",
  "orchInfo.reviewerLegacy": "舊版模式：由指揮會話直接驗收。",
  "orchInfo.executorPending": "尚未建立，將於指揮會話派發任務時自動建立。",
  "orchInfo.taskLabel": "任務說明",
  "orchInfo.summaryLabel": "目前摘要",
  "orchInfo.footerHint": "點擊上方任一活躍會話的「開啟」按鈕即可直接跳轉檢視對話。",
  "orchInfo.state.planning": "規劃中",
  "orchInfo.state.executing": "執行中",
  "orchInfo.state.reported": "已回報",
  "orchInfo.state.reviewing": "審核中",
  "orchInfo.state.summarizing": "彙整中",
  "orchInfo.state.awaitingConfirmation": "待確認任務",
  "orchInfo.state.blocked": "已阻塞",
  "orchInfo.state.completed": "已完成",
  "orchInfo.state.stopped": "已停止",
  "orchInfo.reviewMode.enabled": "已啟用獨立審核",
  "orchInfo.reviewMode.disabled": "未啟用獨立審核",
  "orchInfo.reviewMode.legacy": "舊版指揮驗收",
  "orchInfo.reviewStatus.pending": "待審核",
  "orchInfo.reviewStatus.passed": "審核通過",
  "orchInfo.reviewStatus.changesRequested": "待修正",
  "orchInfo.reviewStatus.blocked": "審核阻塞",
  "orchInfo.worktree.shared": "共用工作樹",
  "orchInfo.worktree.each": "獨立工作樹",
  "launch.splitTasks": "自動拆分多個任務",
  "launch.splitTasksHint": "由指揮會話拆分獨立任務；執行前可逐項確認任務說明、智慧體、模型和推理強度。",
  "launch.splitReview": "確認執行任務",
  "launch.splitReviewHint": "指揮會話協調所有任務，是否進行獨立審核取決於編排設定。確認後才開始執行。",
  "launch.splitConfirmed": "這些任務已經確認。",
  "launch.splitClosed": "此方案已不再等待確認。",
  "launch.splitRetry": "重試尚未送達的任務訊息",
  "launch.splitSharedDirectory": "所有執行會話使用指揮會話的工作目錄；啟用工作樹時共同使用該工作樹。",
  "launch.createIn": "建立位置",
  "launch.workingDirectory": "工作目錄路徑",
  "launch.createAndStart": "建立並啟動",
  "launch.planExecuteTaskHint": "請說明任務目標、要求與驗收標準，供指揮會話擬定方案。",
  "launch.planExecuteResult": "先啟動指揮會話，再由指揮會話建立執行會話。",
  "launch.planExecuteWorktreeHint": "新工作樹以目前的提交建立，不包含尚未提交的修改；建立失敗時不啟動對應會話。",
  "launch.workflowDirectorySharedHint": "所有編排會話共用一個新目錄和分支。",
  "launch.workflowDirectoryEachHint": "指揮會話與每個執行會話分別使用獨立的工作樹和分支。",
  "launch.legacyPlanTitle": "指揮與驗收",
  "launch.planTitle": "指揮",
  "launch.reviewTitle": "審核",
  "launch.reviewEnabled": "啟用獨立審核",
  "launch.reviewEnabledHint": "獨立審核會話檢查執行報告並提出修正要求，指揮會話收集進度並彙整交付結果。",
  "launch.reviewDisabledHint": "執行報告直接交給指揮會話彙整交付結果，不進行獨立審核。",
  "chat.origin.review": "審核",
  "launch.execTitle": "執行",
  "launch.legacyPlanExecuteIntro": "建立獨立指揮會話，負責制定方案、驗收結果，並向執行會話提出修改要求。",
  "launch.planExecuteIntro": "指揮會話負責安排工作並彙整交付結果，可選擇啟用獨立審核。",
  "chat.origin.plan": "指揮",
  "chat.origin.exec": "執行",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "呼叫者",
  "knowledge.callees": "被呼叫者",
  "knowledge.explore": "程式碼探索",
  "knowledge.exploreHint": "描述功能或呼叫流程，或輸入檔案、符號名稱…",
  "knowledge.impact": "影響分析",
  "knowledge.path": "呼叫路徑",
  "knowledge.target": "搜尋目標符號…",
  "knowledge.depth": "遍歷深度",
  "knowledge.noPath": "索引中找不到有向呼叫路徑。",
  "knowledge.watching": "自動同步已啟用",
  "knowledge.onDemand": "查詢前同步",
  "knowledge.overview": "概覽",
  "knowledge.uncertain": "推斷關係",
  "knowledge.kind": "符號類型",
  "knowledge.language": "語言",
  "knowledge.results": "結果",
  "knowledge.resultLarge": "結果過大，無法顯示。請縮小查詢範圍或降低遍歷深度。",
  "knowledge.queryFailed": "程式碼查詢失敗，請重試或同步索引。",
  "knowledge.liveHelp": "查詢程序執行期間會同步檔案變更；程序閒置結束後，下次查詢會先補齊變更。",
  "knowledge.startHelp": "啟用索引後，即可搜尋程式碼、追蹤呼叫和分析變更影響。分析在後端執行，無須呼叫 AI 模型。",
  "knowledge.title": "程式碼圖譜",
  "knowledge.intro": "查看程式碼關係，並連結已儲存的設計決策。",
  "knowledge.setup": "在目前後端安裝 CodeGraph 後，即可啟用專案索引。",
  "knowledge.downloadNotice": "從 GitHub 下載經過驗證的 CodeGraph 執行環境。程式碼索引在本機完成，遙測和更新檢查均已停用。",
  "knowledge.install": "下載 CodeGraph",
  "knowledge.installing": "正在下載並安裝…",
  "knowledge.directory": "工作目錄",
  "knowledge.enable": "啟用索引",
  "knowledge.disable": "停用索引",
  "knowledge.sync": "同步索引",
  "knowledge.ready": "可用",
  "knowledge.disabled": "已停用",
  "knowledge.indexing": "正在建立索引…",
  "knowledge.syncing": "正在同步…",
  "knowledge.failed": "失敗",
  "knowledge.symbols": "符號",
  "knowledge.files": "檔案",
  "knowledge.edges": "關係",
  "knowledge.search": "搜尋符號或檔案路徑…",
  "knowledge.searchButton": "搜尋",
  "knowledge.noResults": "沒有符合的符號。",
  "knowledge.selectSymbol": "選擇一個符號，查看原始碼、關係和相關知識條目。",
  "knowledge.source": "原始碼",
  "knowledge.incoming": "傳入關係",
  "knowledge.outgoing": "傳出關係",
  "knowledge.noEdges": "索引中沒有相關關係。",
  "knowledge.analysisNote": "關係來自靜態分析，可能不完整或存在不確定性。",
  "knowledge.changed": "查詢期間檔案已變更。請再次同步，再使用行號或確認檢閱結果。",
  "knowledge.truncated": "目前檢視已限制顯示數量，部分關係或原始碼行未顯示。",
  "knowledge.linkMemory": "連結知識條目",
  "knowledge.chooseMemory": "選擇知識條目",
  "knowledge.noLinks": "尚無程式碼連結。可在符號詳細資料中連結知識條目。",
  "knowledge.inspect": "核對程式碼與條目",
  "knowledge.unlink": "移除連結",
  "knowledge.codeReferences": "程式碼參照",
  "knowledge.refresh": "重新整理",
  "knowledge.current": "未變更",
  "knowledge.review": "需要檢閱",
  "knowledge.unavailable": "無法使用",
  "knowledge.reviewHelp": "請將此條目與顯示的程式碼核對。確認後僅記錄目前檔案版本，不修改條目內文。",
  "knowledge.confirmReview": "確認已檢閱",
  "knowledge.agentHint": "代理程式可在此工作目錄執行 vkb search \"主題\"。查詢會同步已啟用的索引，並分別傳回程式碼和知識條目。",
  "knowledge.busy": "索引工作正在執行。可以關閉此頁面，或停用索引以停止工作。",
  "knowledge.disabledHelp": "啟用此目錄的索引後即可查詢程式碼。停用會保留索引和知識條目連結。",
  "knowledge.conflict": "程式碼或條目已變更。請重新載入後再儲存連結。",
  "knowledge.symbolMissing": "符號或原始碼已無法使用。請同步索引後重新搜尋。",
  "knowledge.directoryMissing": "工作目錄不存在或已變更。請檢查專案和工作階段的路徑。",
  "knowledge.partial": "索引不完整。請再次同步，並確認原始碼檔案可以讀取。",
  "knowledge.interrupted": "上一次工作已中斷。請同步索引以重試。",
  "knowledge.checksum": "下載檔案的校驗值不符，未安裝執行環境。",
  "knowledge.downloadFailed": "無法下載 CodeGraph。請檢查後端與 GitHub 的連線後重試。",
  "knowledge.timeout": "索引工作逾時。請檢查儲存庫大小後重試。",
  "knowledge.error": "操作失敗。請檢查後端的目錄存取權限和執行環境後重試。",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "專案與工作階段",
  "memory.up": "返回上一層",
  "memory.manualGroup": "手動建立",
  "memory.legacyGroup": "歷史合併條目",
  "memory.unknownProject": "來源專案不明",
  "nb.addLink": "插入連結",
  "nb.attach": "加入附件",
  "nb.browse": "瀏覽",
  "nb.chooseNote": "從一篇筆記開始",
  "nb.closeHint": "僅從清單中移除此知識庫，磁碟上的檔案會保留。",
  "nb.closeVault": "關閉知識庫",
  "nb.conflict": "檔案已被外部修改，目前的草稿已保留。請重新讀取檔案，或將草稿另存為新筆記。",
  "nb.copyTo": "複製到本機知識庫",
  "nb.createVault": "新增知識庫",
  "nb.destination": "目標路徑",
  "nb.download": "下載",
  "nb.downloadHint": "下載此附件後，可使用其他應用程式開啟。",
  "nb.empty": "開啟一個資料夾開始記錄，或新增知識庫。",
  "nb.emptyImport": "所選內容中沒有可匯入的檔案。",
  "nb.emptyNotes": "筆記以 Markdown 檔案儲存。",
  "nb.emptyOutline": "文件標題會顯示在這裡。",
  "nb.emptyTrash": "回收站是空的。",
  "nb.error": "無法存取知識庫，請檢查連線及資料夾後再試一次。",
  "nb.exists": "目標已存在，請更換名稱或資料夾。",
  "nb.favorites": "收藏",
  "nb.files": "檔案",
  "nb.folder": "資料夾",
  "nb.generatedHint": "儲存由工作階段整理出的知識，並保留來源與修訂歷程。",
  "nb.homeHint": "瀏覽工作階段知識庫與本機知識庫。",
  "nb.homeSearch": "搜尋工作階段知識與本機筆記…",
  "nb.layout": "版面",
  "nb.layoutCards": "卡片",
  "nb.layoutList": "清單",
  "nb.loadMore": "載入更多",
  "nb.import": "匯入",
  "nb.importFiles": "選擇檔案",
  "nb.importFolder": "選擇資料夾",
  "nb.importHint": "檔案會複製到所選目錄，不會覆寫既有檔案；隱藏的設定目錄會略過。",
  "nb.imported": "已匯入",
  "nb.imports": "匯入記錄",
  "nb.importsEmpty": "還沒有匯入記錄。",
  "nb.importRoot": "知識庫根目錄",
  "nb.importBusy": "此知識庫已有匯入正在進行。",
  "nb.importDelete": "刪除記錄",
  "nb.importDeleteConfirm": "刪除這筆匯入記錄？已匯入的檔案不會被刪除。",
  "nb.importDone": "匯入完成",
  "nb.importDuration": (seconds: string) => `${seconds} 秒`,
  "nb.importFailed": "匯入失敗",
  "nb.importFilePending": "未匯入",
  "nb.importHideFiles": "收合檔案清單",
  "nb.importInterruptedHint": "匯入在完成前中斷了。",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total} 個檔案`,
  "nb.importShowFiles": (count: string) => `檔案清單（${count}）`,
  "nb.importSkipHidden": "隱藏檔案或目錄",
  "nb.importStatusCancelled": "已取消",
  "nb.importStatusCompleted": "已完成",
  "nb.importStatusFailed": "失敗",
  "nb.importStatusInterrupted": "已中斷",
  "nb.importStatusRunning": "正在匯入",
  "nb.incomplete": "操作未能完成，請檢查檔案後再試一次。",
  "nb.info": "筆記資訊",
  "nb.invalid": "名稱或路徑無效。",
  "nb.links": "引用的筆記",
  "nb.local": "本機檔案",
  "nb.localVaults": "本機知識庫",
  "nb.move": "重新命名或移動",
  "nb.moveHint": "填寫相對於知識庫根目錄的路徑。移動檔案或資料夾時，會更新既有的筆記連結。",
  "nb.name": "名稱",
  "nb.newFolder": "新增資料夾",
  "nb.newNote": "新增筆記",
  "nb.noLinks": "尚無相關筆記。",
  "nb.tags": "標籤",
  "nb.notes": "筆記",
  "nb.openVault": "開啟知識庫",
  "nb.outline": "大綱",
  "nb.quickOpen": "快速開啟",
  "nb.readOnly": "此檔案無法作為 UTF-8 Markdown 筆記編輯。",
  "nb.recent": "最近的筆記",
  "nb.restore": "還原",
  "nb.reload": "重新讀取檔案",
  "nb.root": "資料夾路徑",
  "nb.rootHint": "選擇目前連線電腦上的資料夾，既有 Markdown 檔案及附件會保留在原處。",
  "nb.saveCopy": "另存為新筆記",
  "nb.saved": "已儲存至檔案",
  "nb.saving": "儲存中…",
  "nb.search": "搜尋筆記…",
  "nb.searchAllVaults": "全部知識庫",
  "nb.searchCount": (count: string) => `${count} 筆結果`,
  "nb.searchEmpty": "沒有符合的筆記。",
  "nb.searchEmptyAll": "沒有符合的內容。",
  "nb.searchFuzzy": "沒有精確符合的結果，以下為近似結果。",
  "nb.searchLine": (line: string) => `第 ${line} 行`,
  "nb.searchMatches": (count: string) => `${count} 處命中`,
  "nb.searchMore": "僅列出前面的結果，縮小關鍵字即可看到其餘命中。",
  "nb.searchRelated": "相關筆記",
  "nb.searchResults": "搜尋結果",
  "nb.searchScope": "搜尋範圍",
  "nb.searchThisVault": "目前知識庫",
  "nb.skipped": "已略過",
  "nb.split": "分欄",
  "nb.tooLarge": "檔案或所選內容超出知識庫限制。",
  "nb.trash": "回收站",
  "nb.trashHint": "將此內容移至知識庫回收站，之後可以還原。",
  "nb.unsaved": "尚未儲存",
  "nb.vaults": "知識庫",
  "nb.view": "檢視模式",
  "nb.welcome": "個人知識庫",
  "nb.welcomeText": "自由記錄、連結想法，以一般本機檔案儲存筆記。開啟既有 Markdown 資料夾，或將資料匯入新的知識庫。",
  "memory.globalMemory": "工作階段知識庫",
  "memory.collections": "已封存會話",
  "memory.collectionConversation": "對話",
  "memory.collectionEmptyEntries": "這段對話還沒有知識條目。",
  "memory.collapseAllProjects": "收合所有專案",
  "memory.expandAllProjects": "展開所有專案",
  "memory.title": "知識庫",
  "memory.add": "整理至知識庫",
  "memory.intro": "依專案和工作階段整理知識。條目產生後獨立儲存，不隨來源變更自動更新，可手動編輯。",
  "memory.entries": "知識條目",
  "memory.emptyJobs": "尚無整理紀錄。",
  "memory.jobs": "整理紀錄",
  "memory.empty": "沒有符合條件的條目。可從工作階段產生知識條目，或手動新增條目。",
  "memory.emptyDetail": "選擇一個條目，查閱知識內容、關聯與來源。",
  "memory.new": "新增條目",
  "memory.titleField": "標題",
  "memory.summary": "摘要",
  "memory.content": "內文（Markdown）",
  "memory.tags": "標籤（以逗號分隔）",
  "memory.related": "相關條目",
  "memory.sources": "來源",
  "memory.history": "修訂紀錄",
  "memory.restore": "還原此版本",
  "memory.restoreConfirm": "將此修訂還原為新版本？目前版本仍會保留在歷史紀錄中。",
  "memory.deleteConfirm": "刪除此條目及其修訂紀錄？來源工作階段不受影響。",
  "memory.groupDeleteConfirm": (count: string) => `刪除該群組內全部 ${count} 條知識條目？專案或工作階段本身保留。`,
  "memory.export": "匯出 Markdown",
  "memory.selectAgent": "代理程式",
  "memory.model": "模型（選填）",
  "memory.modelHint": "留空時使用代理程式已設定的模型。",
  "memory.compile": "整理並儲存",
  "memory.compileHelp": "所選代理程式會整理此工作階段。再次產生將覆寫該工作階段先前產生的條目，包括手動修改。工作階段文字將透過你設定的代理程式傳送給模型。",
  "memory.unavailable": "尚未安裝或設定",
  "memory.allTags": "所有標籤",
  "memory.updated": "最近更新",
  "memory.titleSort": "依標題排序",
  "memory.sourceNote": "此快照保留整理時使用的對話文字；即使原工作階段已刪除，仍可查閱。",
  "memory.noKnowledge": "本次未擷取到可重複運用的知識，此工作階段既有的產生條目已清空。",
  "memory.queued": "等待開始",
  "memory.cancelling": "正在取消",
  "memory.schedulingHint": "不同工作階段可同時整理。再次提交會取消此工作階段尚未完成的整理，並由新工作取代。",
  "memory.waitingHint": "等待此工作階段的上一項整理停止後，將自動開始。",
  "memory.running": "進行中",
  "memory.completed": "已完成",
  "memory.failed": "失敗",
  "memory.cancelled": "已取消",
  "memory.extract": "擷取主題",
  "memory.merge": "合併知識",
  "memory.commit": "儲存條目",
  "memory.done": "已儲存",
  "memory.closeHint": "整理期間可關閉此視窗，稍後在整理紀錄中查看進度。",
  "memory.conflict": "操作期間此條目已變更。請重新載入後再試；本次修改尚未儲存。",
  "memory.duplicate": "已有同名條目，請開啟該條目合併內容。",
  "memory.notFound": "此條目、來源或工作已不存在。",
  "memory.noTranscript": "此工作階段目前沒有可讀取的對話內容。",
  "memory.agentUnavailable": "所選代理程式無法使用，請在設定中檢查其執行檔路徑。",
  "memory.invalid": "部分欄位或連結無效，請檢查標題、內文及相關條目。",
  "memory.processFailed": "代理程式未能完成整理。請檢查登入狀態、模型及 CLI 設定後重試。",
  "memory.timeout": "代理程式呼叫逾時，請更換可用模型或縮短對話後重試。",
  "memory.interrupted": "整理工作已中斷，可重試處理已儲存的來源快照。",
  "memory.tooLarge": "來源、上下文或輸出超出支援的大小，未截斷內容，也未儲存條目。",
  "memory.invalidOutput": "代理程式傳回的結構化資料無效，未儲存條目。請重試或更換代理程式。",
  "memory.loadError": "無法載入知識庫資料，請檢查連線後重試。",
  "memory.unsaved": "放棄尚未儲存的修改？",
  "memory.source": "來源快照",

  // ── Common ──
  "common.cancel": "取消", // Cancel
  "common.confirm": "確定", // OK
  "common.delete": "刪除", // Delete
  "common.save": "儲存", // Save
  "common.create": "建立", // Create
  "common.close": "關閉", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "複製為 Markdown",
  "chat.copyEntireMessage": "複製整則訊息",
  "chat.quoteSelection": "引用至回覆",
  "chat.imageViewOriginal": "檢視原圖",
  "chat.imageCopy": "複製圖片",
  "chat.imageSave": "儲存圖片",
  "chat.imageActionFailed": "圖片操作失敗，請重試。",
  "chat.openInVelaTerm": "在 VelaTerm 中開啟",
  "chat.openWithDefaultApp": "以系統預設應用程式開啟",
  "chat.openWithDefaultAppFailed": "無法以系統預設應用程式開啟此檔案。",
  "clipboard.unresponsive":
    "剪貼簿內容的來源應用程式沒有回應，本次未貼上。請稍後再試。",
  "service.restartedNotice":
    "背景服務意外重新啟動，先前執行中的工作階段已停止。",
  "common.copy": "複製", // Copy
  "common.cut": "剪下", // Cut
  "common.paste": "貼上", // Paste
  "common.selectAll": "全選", // Select All
  "common.copied": "已複製", // Copied
  "common.copyFailed": "複製失敗，請重試。",
  "chat.sync.connecting": "正在連線至主機…",
  "chat.sync.loading": "正在同步對話…",
  "chat.sync.slow": "正在等待主機回應",
  "chat.sync.retryingIn": (seconds: number) => `${seconds} 秒後重試…`,
  "chat.sync.failed": "同步失敗，仍可查看已載入的訊息。",
  "chat.sync.history": "載入更早的訊息",
  "chat.rail.title": "使用者訊息",
  "chat.rail.imageMessage": "圖片訊息",
  "chat.rail.emptyMessage": "空白訊息",
  "chat.rail.loading": "正在載入較早的訊息…",
  "chat.rail.unavailable": "此訊息已無法使用。",
  "chat.rail.failed": "無法載入此訊息。",
  "chat.submission.updateRequired": "請先更新伺服器，再使用此用戶端傳送訊息。",
  "chat.submission.sending": "傳送中…",
  "chat.submission.sent": "已傳送",
  "chat.submission.queued": "已排入佇列",
  "chat.submission.failed": "傳送失敗",
  "chat.submission.unknown": "傳送結果待確認",
  "chat.submission.stopPreviousAndRetry": "停止上一個智慧體並重試",
  "chat.submission.check": "確認狀態",
  "common.retry": "重試", // Retry
  "common.experimental": "實驗性功能",
  "common.refresh": "重新整理", // Refresh
  "common.loading": "載入中…", // Loading…
  "common.prev": "上一個", // Previous
  "common.next": "下一個", // Next
  "common.on": "開", // On
  "common.off": "關", // Off
  "common.gotIt": "知道了", // Got it
  "common.rename": "重新命名", // Rename
  "common.edit": "編輯", // Edit
  "common.open": "開啟", // Open
  "common.session": "會話", // Session

  // ── Session types and status ──
  "kind.terminal": "終端機", // Terminal
  "kind.browser": "瀏覽器", // Browser
  "status.idle": "閒置", // Idle
  "status.running": "執行中", // Running
  "status.exited": "已結束", // Exited
  "status.error": "異常", // Error
  "status.working": "處理中", // Working
  "status.asking": "待確認", // Needs confirmation
  "status.waiting": "已查看", // Viewed
  "status.awaitingParent": "等待父會話", // Waiting for parent session
  "status.awaitingChildren": "等待子會話", // Waiting for child sessions
  "status.reported": "已回報",
  "status.background": "背景工作執行中", // Background tasks running
  "status.unavailable": "狀態無法取得",
  "indicator.unread": "未讀 · 待查看", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `建置於 ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `版本不一致：前端 v${frontend} ≠ 後端 v${backend}，請重新建置或同步部署。`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `熱更新於 ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) => `跟隨系統（目前${resolved}）`, // Follow system (currently {resolved})
  "titlebar.themeDark": "深色", // Dark
  "titlebar.themeClassicDark": "經典深色", // Classic Dark
  "titlebar.themeLight": "淺色", // Light
  "titlebar.browser": "內建瀏覽器", // Built-in Browser
  "titlebar.remoteAccess": "遠端存取（瀏覽器）", // Remote Access (Browser)
  "titlebar.connectRemote": "連線到遠端服務", // Connect to Remote Server
  "titlebar.mirrored": "鏡像中", // Mirrored
  "titlebar.mirroredHint":
    "鏡像已開啟：分頁、分割與目前會話跟隨主機。開關在主機端。", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `被 ${n} 端鏡像`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `有 ${n} 個遠端連著。分頁、分割和目前的會話是共用的，兩邊都能改。`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "已連線的用戶端", // Attached clients
  "titlebar.clientUnnamed": "未命名用戶端", // Unnamed client
  "titlebar.clientSince": (time: string) => `${time} 起`, // since {time}
  "titlebar.feedback": "意見回饋", // Feedback
  "titlebar.share": "分享", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "檔案", // File
  "menubar.terminal": "終端機", // Terminal
  "menubar.help": "說明", // Help
  "menubar.newTerminal": "新增終端機", // New Terminal
  "menubar.visitWebsite": "造訪官網", // Visit Website
  "menubar.sendFeedback": "傳送意見回饋", // Send Feedback
  "menubar.clearBadges": "清除通知標識", // Clear Notification Badges
  "share.title": "分享 VelaTerm", // Share VelaTerm
  "share.subtitle":
    "我們是 VelaTerm 背後的一個小團隊。如果你喜歡它，歡迎把 VelaTerm 分享給更多人。讓更多人知道我們，對我們真的很重要。謝謝你的支持！❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "複製連結", // Copy link
  "share.openLinkFailed": "無法開啟此連結，可按右鍵複製連結位址。", // Could not open this link…
  "share.copied": "已複製！", // Copied!
  "share.wechatMoments": "微信朋友圈",
  "share.weibo": "微博",
  "share.xiaohongshu": "小紅書",
  "share.xiaohongshuAction": "複製分享文案和連結，然後開啟小紅書創作中心",
  "share.wechatQrTitle": "分享到微信朋友圈",
  "share.wechatQrHint": "請使用微信掃碼開啟連結，再選擇「分享到朋友圈」。",
  "share.backToPlatforms": "返回分享平台",
  "titlebar.appearance": "外觀設定", // Appearance
  "titlebar.showLeft": "顯示左欄", // Show sidebar
  "titlebar.hideLeft": "隱藏左欄", // Hide sidebar
  "titlebar.showRight": "顯示資訊面板", // Show info panel
  "titlebar.hideRight": "隱藏資訊面板", // Hide info panel
  "titlebar.searchPlaceholder": "搜尋會話、內容與知識庫…",
  "titlebar.searchTitle": (shortcut: string) => `搜尋會話、內容與知識庫（${shortcut}）`,
  "titlebar.remoteConnectionTitle": "遠端連線", // Remote connection
  "titlebar.remoteHostLabel": "主機", // Host
  "titlebar.remoteBuildLabel": "版本", // Version
  "titlebar.remoteMirrorLabel": "介面鏡像", // Mirroring
  "titlebar.remoteMirrorOn": "已啟用", // Active
  "titlebar.remoteMirrorOff": "未啟用", // Off
  "titlebar.copyAddress": "複製位址", // Copy address
  "titlebar.addressCopied": "已複製", // Copied
  "titlebar.winMinimize": "最小化", // Minimize
  "titlebar.winMaximize": "最大化", // Maximize
  "titlebar.winRestore": "還原", // Restore
  "titlebar.winClose": "關閉", // Close

  // ── Settings ──
  "settings.title": "設定", // Settings
  "settings.catTerminal": "終端機", // Terminal
  "settings.catBehavior": "行為", // Behavior
  "settings.catAgents": "智慧體", // Agents
  "settings.catPlugins": "外掛",
  "settings.agentDefaultsTitle": "新工作階段預設值",
  "settings.referSummaryTitle": "工作階段引用內容",
  "settings.referSummaryMode": "內容處理方式",
  "settings.referSummaryFull": "使用完整記錄",
  "settings.referSummaryFirst": "先摘要",
  "settings.referSummaryAgent": "摘要智慧體",
  "settings.referSummaryHint":
    "預設情況下，vrefer --ask 會將完整記錄交給回答智慧體。啟用「先摘要」後，會統一使用此處選擇的智慧體、模型與思考程度進行壓縮；最終回答也會結合相關的原始內容搜尋片段。",
  "settings.permDefault": "預設", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `啟動時附加 ${flag}，跳過全部權限確認，請謹慎使用。`,
  "settings.permViaEnvHint":
    "透過設定檔注入跳過全部權限確認（無命令列旗標）。僅影響該會話啟動時的行為。", // YOLO flag hint
  "settings.permViaAnswerHint":
    "在會話檢視中自動同意所有權限請求，包括超出工作區範圍的指令，請謹慎使用。",
  "settings.catGeneral": "一般", // General
  "settings.cliLabel": "Shell 指令",
  "settings.cliInstall": "安裝 ‘vela’ 指令",
  "settings.cliUninstall": "解除安裝 ‘vela’ 指令",
  "settings.cliInstalledAt": (path: string) => `已安裝至 ${path}`,
  "settings.cliConflict": (path: string) =>
    `${path} 已存在其他 ‘vela’ 指令，VelaTerm 不會覆寫它。`,
  "settings.cliHint":
    "像 VS Code 的 `code` 一樣，將 `vela <專案路徑>` 加入 PATH。",
  "settings.agentArgsHint":
    "各類型智慧體新建會話時套用的預設啟動參數。新建或編輯單個會話時設定的參數會覆寫此處的預設。留空表示不帶參數。", // Agent default launch args hint
  "settings.agentPathLabel": "可執行檔路徑（可選）", // Executable path (optional)
  "settings.agentPathPlaceholder": "如 ~/.local/bin/claude——留空則從 PATH 尋找", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "設定後，該類型會話一律按這條完整路徑啟動，不再從 PATH 尋找命令。適用於「已安裝但不在 shell PATH 上」的情況。一鍵安裝成功且能偵測到安裝位置時會自動填入。", // Agent executable path hint
  "settings.agentDefaultView": "預設檢視", // Default view
  "settings.agentDefaultViewHint":
    "該智慧體新增會話時開啟的檢視。既有會話維持建立時的檢視。", // Agent default view hint
  "settings.agentShowInMenu": "在 + 選單中顯示",
  "settings.agentShowInMenuHint":
    "在側邊欄新增會話選單中列出此智慧體。關閉後隱藏，既有會話仍會保留並正常運作。",
  "envVars.label": "環境變數（選填）",
  "envVars.keyPlaceholder": "變數名稱",
  "envVars.valuePlaceholder": "變數值（留空表示取消繼承）",
  "envVars.add": "新增變數",
  "envVars.remove": "移除變數",
  "envVars.hint":
    "在啟動此智慧體或會話時套用（例如設定本機 AI 閘道的 ANTHROPIC_BASE_URL 或 OPENAI_BASE_URL）。值留空會明確取消從 Shell 繼承的同名變數。",
  "envVars.invalidKey": (k: string) => `無效的環境變數名稱：${k}`,
  "envVars.protectedKey": (k: string) => `${k} 由 VelaTerm 管理，無法覆寫。`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "DeepSeek 會話由 OpenCode 驅動。在這裡填入 API 位址與金鑰，所有會話即可共用同一份登入資訊。",
  "settings.deepseekBaseUrl": "API 位址",
  "settings.deepseekEndpointHint":
    "位址留空則使用官方端點。修改後從下一則訊息開始生效。",
  "settings.deepseekApiKey": "API 金鑰",
  "settings.deepseekKeySaved": "已儲存（留空維持不變）",
  "settings.deepseekKeyPlaceholder": "輸入 DeepSeek API 金鑰",
  "settings.deepseekRemoveKey": "刪除金鑰",
  "settings.deepseekSaved": "已儲存。",
  "settings.deepseekInvalid": "請輸入有效的 http(s) API 位址與單行 API 金鑰。",
  "settings.deepseekLocalOnly": "這些憑據保存在執行主機上，因此只能在主機上修改。",
  "settings.appearance": "外觀", // Appearance
  "settings.darkTheme": "深色主題", // Dark theme
  "settings.lightTheme": "淺色主題", // Light theme
  "settings.themeClassic": "經典", // Classic
  "settings.accent": "強調色", // Accent
  "settings.darkAccent": "深色強調色", // Dark accent
  "settings.lightAccent": "淺色強調色", // Light accent
  "settings.accentGreen": "綠色", // Green
  "settings.accentBlue": "藍色", // Blue
  "settings.accentAmber": "琥珀色", // Amber
  "settings.accentViolet": "紫色", // Violet
  "settings.accentAuto": "跟隨明暗", // Follow theme
  "settings.density": "密度", // Density
  "settings.densityCompact": "緊湊", // Compact
  "settings.densityRegular": "標準", // Regular
  "settings.densityComfy": "寬鬆", // Comfy
  "settings.pane": "分割窗格", // Panes
  "settings.paneFlush": "無縫", // Flush
  "settings.paneCard": "卡片", // Card
  "settings.divider": "分隔線", // Divider
  "settings.dividerSubtle": "極細", // Subtle
  "settings.dividerVisible": "可見", // Visible
  "settings.nav": "左欄", // Sidebar
  "settings.navTree": "標準", // Tree
  "settings.navCompact": "緊湊", // Compact
  "settings.tabs": "分頁", // Tabs
  "settings.tabsHint": "「單分頁」會為你開啟的每個工作階段重複使用同一個分頁，其餘則在背景繼續執行。「多分頁」則為每個工作階段各開一個分頁。", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "狀態篩選動態增加",
  "settings.dynamicStatusFilterHint": "狀態篩選會保留套用當下符合的工作階段。開啟後，之後才開始符合的工作階段也會加入。工作階段的狀態改變時不會被移出清單。", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "單分頁", // Single
  "settings.tabMulti": "多分頁", // Multi
  "settings.maxLiveTabs": "背景保活上限", // Background limit
  "settings.maxLiveTabsHint": "單一分頁模式下可在背景保持執行的工作階段數量。超過上限時會關閉閒置最久的工作階段；正在執行、等待你處理或有未讀通知者則會保留。", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "預設 Shell", // Default shell
  "settings.gitbashMinimalHint": "目前內建的精簡版 Git Bash 不包含 git、ssh 與 curl，下載完整版即可使用。",
  "settings.spawnConfirm": "派生前確認", // Confirm before spawn
  "settings.spawnConfirmHint": "適用於代理透過 vspawn 衍生的工作階段，而非你自己開啟的分頁。開啟後，可在工作階段啟動前檢視並編輯提示。", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "建立 PR 前確認",
  "settings.prConfirmBeforeCreateHint": "開啟後，自動建立 PR 會先開啟預覽視窗，供你檢視並調整 AI 產生的標題與說明；關閉則略過視窗直接建立。",
  "settings.usageAuto": "額度自動刷新", // Usage auto-refresh
  "settings.usageRefresh": "額度刷新", // Usage refresh
  "settings.autoContinue": "額度重設後自動繼續", // Continue after limit resets
  "settings.autoContinueHint": "Claude 或 Codex 因 5 小時或每週用量上限中斷時，額度重設後自動繼續執行任務。", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "自動清理貼上的圖片",
  "settings.cleanImagesHint":
    "貼上或拖入終端的圖片會先存成暫存檔（把路徑傳給 agent）。開啟後：結束時刪除本次會話產生的這些暫存圖，啟動時清理超過 24 小時的殘留。文件內的圖片不受影響。",
  "settings.cleanImagesNow": "立即清理",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `已清理 ${n} 個暫存圖片（釋放 ${size}）。`,
  "settings.cleanImagesEmpty": "沒有需要清理的暫存圖片。",
  "settings.imagePasteMode": "圖片貼上",
  "settings.imagePasteUpload": "貼上檔案路徑",
  "settings.imagePasteAgent": "原生圖片貼上",
  "settings.imagePasteHint":
    "選擇貼上圖片時寫入的內容（僅本機桌面端）。貼上檔案路徑：把圖片存成暫存檔，在輸入框顯示可讀路徑（Codex 顯示 image_path: …）。原生圖片貼上：觸發 Claude 或 Codex 讀取系統剪貼簿並顯示自身的圖片預留位置。",
  "settings.imagePasteRemoteHint":
    "遠端會話固定貼上檔案路徑，讓智慧體能在其所在機器讀取圖片；原生圖片貼上僅在本機桌面端可用。",
  "spawn.title": "啟動子會話",
  "spawn.fromSession": "發起會話",
  "spawn.promptLabel": "任務說明",
  "spawn.agentLabel": "會話類型",
  "spawn.worktreeLabel": "獨立工作樹",
  "spawn.modelLabel": "模型",
  "spawn.effortLabel": "推理強度",
  "spawn.modelDefault": "使用智慧體預設值",
  "spawn.modelLoading": "正在取得模型…",
  "spawn.modelListUnavailable": "目前沒有模型清單，可手動輸入模型識別碼。",
  "spawn.launch": "啟動子會話",
  "spawn.remaining": (n: number) => `另有 ${n} 項待確認`,
  "spawn.notifyTitle": "子會話啟動待確認",
  "spawn.requestUnavailable": "此請求缺少識別碼。請重新連線以還原請求，再進行確認或取消。",
  "spawn.deliveryUncertain": "初始任務可能已經傳送。請先開啟既有會話檢查狀態，再繼續操作。系統不會自動重新傳送。",
  "spawn.confirmedChoices": "此啟動請求已經確認。重試將沿用同一會話和啟動設定。",
  "orch.title": "批次啟動子會話",
  "orch.notifyTitle": "批次啟動待確認",
  "orch.coordinatorName": "會話狀態",
  "orch.sharedSettings": "共用設定",
  "orch.agentLabel": "智慧體",
  "orch.modelLabel": "模型",
  "orch.effortLabel": "推理強度",
  "orch.nameLabel": "會話名稱",
  "orch.promptLabel": "任務說明",
  "orch.worktreeLabel": "Git 工作樹",
  "orch.worktreeNone": "使用目前目錄",
  "orch.worktreeShared": "共用一個工作樹",
  "orch.worktreeEach": "各用一個工作樹",
  "orch.follow": "使用共用設定",
  "orch.overridden": "個別設定",
  "orch.remove": "移除任務",
  "orch.launch": (n: number) => `啟動 ${n} 個子會話`,
  "orch.modelPlaceholder": "使用智慧體預設值",
  "orch.effortPlaceholder": "使用智慧體預設值",
  "launch.terminalHint": "一般終端會開啟工作目錄，不會自動執行任務說明中的內容。",
  "launch.optionsError": "無法載入啟動選項，請重試後再啟動。",
  "launch.singleIntro": "啟動前，請檢查子會話的任務和執行設定。",
  "launch.taskHint": "這些內容將作為子會話收到的第一則訊息。",
  "launch.runtime": "執行設定",
  "launch.directory": "工作目錄",
  "launch.directoryCurrentHint": "直接在原目錄中修改檔案。",
  "launch.directorySharedHint": "所有子會話在同一個新目錄和分支中工作。",
  "launch.directoryEachHint": "每個子會話使用各自的目錄和分支。",
  "launch.worktreeHint": "工作樹以目前的提交建立，不包含尚未提交的變更；建立失敗時會使用原目錄。",
  "launch.singleResult": "子會話將顯示在左欄的發起會話下。",
  "launch.startError": "啟動失敗，請檢查設定後重試。",
  "launch.starting": "正在啟動…",
  "launch.batchIntro": "先檢查共用設定，再逐項選取任務並編輯說明。",
  "launch.sessionCount": (n: number) => `${n} 個子會話`,
  "launch.batchName": "任務群組名稱",
  "launch.sharedHint": "未個別設定的子會話將使用這些選項。",
  "launch.tasks": "任務清單",
  "launch.incomplete": "待補充",
  "launch.undoRemove": "復原移除",
  "launch.taskNumber": (n: number) => `任務 ${n}`,
  "launch.taskSettings": "此會話的設定",
  "launch.taskAgent": "此會話的智慧體",
  "launch.sharedDirectoryLocked": "此任務群組中的所有子會話將共用一個工作樹。",
  "launch.resetSettings": "還原共用設定",
  "launch.monitorHint": "啟動後會開啟「會話狀態」終端，顯示各會話正在工作或等待輸入；它不代表任務完成百分比。",
  "launch.taskIncomplete": (n: number) => `請補上任務 ${n} 的名稱和任務說明。`,
  "launch.batchResult": "每項任務將啟動一個可獨立互動的子會話。",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "查看變更…",
  "changes.title": "變更",
  "changes.loading": "載入中…",
  "changes.loadingDiff": "載入 diff…",
  "changes.noChanges": "沒有變更",
  "changes.unchangedLines": "展開 $ 行未修改內容",
  "changes.refresh": "重新整理",
  "changes.openFile": "開啟檔案",
  "changes.notRepo": "不是 git 儲存庫",
  "changes.selectFile": "選擇檔案查看",
  "changes.binary": "二進位檔案，無法逐行 diff",
  "changes.commitTitle": (hash: string) => `提交 ${hash}`,

  "git.staged": "已暫存",
  "git.changes": "變更",
  "git.untracked": "未追蹤檔案",
  "git.committed": "提交歷史",
  "git.conflicts": "衝突",
  "git.conflictNotice": "請先解決衝突，再提交變更。",
  "git.filterFiles": "依檔案名稱或路徑篩選",
  "git.noMatchingFiles": "沒有符合條件的檔案",
  "changes.compareAll": "HEAD → 工作目錄",
  "changes.compareStaged": "HEAD → 暫存區",
  "changes.compareUnstaged": "暫存區 → 工作目錄",
  "changes.compareCommit": "提交前 → 提交後",
  "changes.compareBranch": (base: string) => `與 ${base} 的合併基礎 → HEAD`,
  "changes.ignoreWhitespace": "忽略空白",
  "changes.collapseUnchanged": "摺疊未變更的行",
  "changes.tooLarge": "此檔案超過 2 MiB 的預覽上限。",
  "changes.review.addLine": (range: string) => `註解 ${range}`,
  "changes.review.addFile": "新增註解",
  "changes.review.gutterHint": (line: number) => `在第 ${line} 行新增審查註解`,
  "changes.review.sideOriginal": "變更前",
  "changes.review.sideModified": "變更後",
  "changes.review.fieldLabel": "審查註解",
  "changes.review.placeholder": "輸入給智慧體的修改意見（Enter 儲存，Shift+Enter 換行）…",
  "changes.review.save": "儲存註解",
  "changes.review.cancel": "取消",
  "changes.review.edit": "編輯",
  "changes.review.remove": "移除",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "1 則審查註解" : `共 ${files} 個檔案、${count} 則審查註解`,
  "changes.review.showList": "註解清單",
  "changes.review.hideList": "收合清單",
  "changes.review.clearAll": "全部清除",
  "changes.review.targetAgent": "目標會話",
  "changes.review.sendTo": (agent: string) => `傳送給 ${agent}`,
  "changes.review.pasteTo": (agent: string) => `貼到 ${agent}`,
  "changes.review.sending": "正在傳送…",
  "changes.review.copy": "複製審查內容",
  "changes.review.copied": "已複製",
  "changes.review.noAgent": "請先在此儲存庫開啟或啟動智慧體會話，即可直接傳送註解。",
  "changes.review.promptHeader": "請根據以下針對目前變更的審查註解進行修改：",
  "changes.review.promptComment": "註解：",
  "git.fileStatus.modified": "已修改",
  "git.fileStatus.added": "已新增",
  "git.fileStatus.deleted": "已刪除",
  "git.fileStatus.renamed": "已重新命名",
  "git.fileStatus.untracked": "未追蹤",
  "git.fileStatus.conflicted": "有衝突",
  "git.changedFiles": (n: number) => `變更的檔案：${n}`,
  "git.changedFilesOver": (n: number) => `變更的檔案：超過 ${n} 個`,
  "git.tooManyChanges": (n: number) => `變更過多，僅顯示前 ${n} 個檔案，且不統計行數。`,
  "git.ignoreSuggestion": (folder: string) => `其中許多檔案位於 ${folder}/。`,
  "git.addToGitignore": "加入 .gitignore",
  "git.stage": "暫存",
  "git.unstage": "取消暫存",
  "git.stageAll": "全部暫存",
  "git.unstageAll": "全部取消暫存",
  "git.discard": "捨棄變更",
  "git.deleteFile": "刪除",
  "git.viewAll": "檢視全部",
  "git.detached": "（分離 HEAD）",
  "git.repository": "儲存庫",
  "git.commitPlaceholder": "提交說明",
  "git.amend": "修改上一次提交",
  "git.amendCommit": "修改提交",
  "git.commitCount": (n: number) => `提交 ${n} 個檔案`,
  "git.commitNoFiles": "這個提交沒有檔案變更",
  "git.noCommits": "尚未有提交",
  "git.loadMore": "載入更多",
  "git.upstreamTitle": (u: string) => `上游分支：${u}`,
  "git.fetch": "擷取",
  "git.pull": "提取",
  "git.pullTitle": (u: string) => `從 ${u} 提取（僅快轉）`,
  "git.pullRebase": "提取（重訂基底）",
  "git.pullMerge": "提取（合併）",
  "git.divergedHint": "本機分支與上游分支都有新的提交。請選擇整合方式：",
  "git.branchChanges": "本分支已提交",
  "git.compareBase": "比較",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `自與 ${base} 分開後本分支有 ${ahead} 個提交，${base} 有 ${behind} 個新提交`,
  "git.noBranchChanges": "本分支自與基準分開後沒有檔案變更",
  "git.pr.open": "建立提取要求",
  "git.pr.opening": "正在建立…",
  "git.pr.formTitle": "建立 Gitea 提取要求",
  "git.pr.formDescription": (branch: string, base: string) => `將 ${branch} 推送到 origin，並建立合併到 ${base} 的提取要求。`,
  "git.pr.titleField": "標題",
  "git.pr.bodyField": "說明",
  "git.pr.noToken": "請先在設定中加入 Gitea 權杖，才能在這裡建立提取要求。",
  "git.pr.unreachable": "目前無法連線到 Gitea 伺服器。",
  "git.pr.opened": "已建立提取要求",
  "git.pr.openMr": "建立合併要求",
  "git.pr.openedMr": "已建立合併要求",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "建立 GitLab 合併要求"
      : provider === "github"
        ? "建立 GitHub 提取要求"
        : "建立 Gitea 提取要求",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `將 ${branch} 推送到 origin，並建立合併到 ${base} 的合併要求。`,
  "git.pr.draftField": "建立為草稿（Draft）",
  "git.pr.noGhCli": "請先安裝 GitHub CLI（gh），才能在這裡建立提取要求。",
  "git.pr.noGhAuth": "請在終端機執行 gh auth login 登入 GitHub。",
  "git.pr.noGlabCli": "請先安裝 GitLab CLI（glab），才能在這裡建立合併要求。",
  "git.pr.noGlabAuth": "請在終端機執行 glab auth login 登入 GitLab。",
  "git.pr.state.open": "開啟中",
  "git.pr.state.draft": "草稿",
  "git.pr.state.merged": "已合併",
  "git.pr.state.closed": "已關閉",
  "git.pr.checks.passing": "檢查通過",
  "git.pr.checks.failing": "檢查失敗",
  "git.pr.checks.pending": "檢查執行中",
  "git.pr.refreshStatus": "重新整理狀態",
  "git.pr.cleanupWorktree": "清理工作樹…",
  "git.pr.cleanupTitle": "清理已合併的工作樹",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `分支 ${branch} 已合併，是否移除工作樹目錄 ${path}？`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `同時刪除本機分支 ${branch}`,
  "git.pr.cleanupArchiveSession": "封存此會話",
  "git.pr.cleanupArchiveHint": "取消勾選則保留此會話，並切回主儲存庫目錄。",
  "git.pr.cleanupForce": "強制刪除未提交的變更",
  "git.pr.cleanupSubmit": "立即清理",
  "git.pr.cleanupSubmitting": "正在清理…",
  "git.pr.baseField": "目標分支",
  "git.pr.generateAi": "AI 產生",
  "git.pr.generating": "正在產生…",
  "git.pr.autoCreate": "建立 PR",
  "git.pr.autoCreateMr": "建立 MR",
  "git.pr.autoCreateTitle": "自動暫存、提交、推送並由 AI 產生內容，預覽確認後建立提取要求",
  "git.pr.autoCreateMrTitle": "自動暫存、提交、推送並由 AI 產生內容，預覽確認後建立合併要求",
  "git.pr.autoCreateDirectTitle": "自動暫存、提交、推送並由 AI 產生內容，直接建立提取要求",
  "git.pr.autoCreateDirectMrTitle": "自動暫存、提交、推送並由 AI 產生內容，直接建立合併要求",
  "git.pr.step.pull": "正在更新分支…",
  "git.pr.step.stage": "正在暫存變更…",
  "git.pr.step.commitMessage": "正在產生提交說明…",
  "git.pr.step.commit": "正在提交變更…",
  "git.pr.step.push": "正在推送分支…",
  "git.pr.step.draftPr": "正在產生 PR 內容…",
  "git.pr.step.creating": "正在建立 PR…",
  "git.pr.autoBranchChanged": "準備期間目前分支已切換，請重試。",
  "git.pr.autoOperationInProgress": "請先完成或中止目前進行中的 Git 操作，再建立 PR。",
  "git.pr.autoConflicts": "請先解決合併衝突，再建立 PR。",
  "git.pr.autoDiverged": "目前分支與上游已分歧，請先拉取或變基後再建立 PR。",
  "git.pr.autoEmptyCommitMessage": "無法產生提交說明，請手動輸入後重試。",
  "git.pr.autoNoCommits": "目前分支相對於目標分支沒有新的提交。",
  "git.push": "推送",
  "git.pushTitle": (u: string) => `推送到 ${u}`,
  "git.publish": "發佈分支",
  "git.publishTitle": "將此分支推送到遠端存放庫並追蹤它",
  "git.forcePush": "強制推送…",
  "git.forcePushAction": "強制推送",
  "git.forcePushConfirm": (u: string) => `以本機分支覆寫 ${u}？若遠端有尚未擷取到本機的提交，強制推送會停止。`,
  "git.moreActions": "更多 Git 操作",
  "git.running.fetch": "正在擷取…",
  "git.running.pull": "正在提取…",
  "git.running.push": "正在推送…",
  "git.running.publish": "正在發佈…",
  "git.operation.merge": "合併進行中",
  "git.operation.rebase": "重訂基底進行中",
  "git.operation.cherry-pick": "揀選進行中",
  "git.operation.revert": "還原進行中",
  "git.operationHint": (n: number) => `請解決 ${n} 個衝突檔案並暫存，然後繼續。`,
  "git.operationReady": "衝突已全部解決。可以繼續完成操作，或中止以復原。",
  "git.continue": "繼續",
  "git.abort": "中止",
  "git.abortConfirm": "中止並回到操作開始前的狀態？目前已解決的衝突將會遺失。",
  "git.amendTarget": (hash: string, subject: string) => `將修改 ${hash}：${subject}`,
  "git.amendUnavailable": "尚無可修改的提交",
  "git.conflictKind.both-modified": "雙方修改",
  "git.conflictKind.both-added": "雙方新增",
  "git.conflictKind.both-deleted": "雙方刪除",
  "git.conflictKind.added-by-us": "我方新增",
  "git.conflictKind.added-by-them": "對方新增",
  "git.conflictKind.deleted-by-us": "我方刪除",
  "git.conflictKind.deleted-by-them": "對方刪除",
  "git.markResolved": "標記為已解決",
  "git.openChanges": "檢視變更",
  "git.discardAll": "捨棄全部變更",
  "git.deleteAll": "刪除全部未追蹤檔案",
  "git.discardConfirm": (n: number) => `捨棄 ${n} 個檔案中的變更？此操作無法復原。`,
  "git.deleteConfirm": (n: number) => `刪除 ${n} 個未追蹤檔案？此操作無法復原。`,
  "git.selectedCount": (n: number) => `已選取 ${n} 項`,
  "git.clearSelection": "取消選取",
  "git.viewAsTree": "以樹狀檢視",
  "git.viewAsList": "以清單檢視",
  "git.copyCommitHash": "複製提交雜湊",
  "git.copyCommitMessage": "複製提交說明",
  "git.ask.resolve": (agent: string) => `請 ${agent} 解決衝突`,
  "git.ask.resolvePrompt": (files: string) => `請解決下列檔案中的 Git 衝突，保留雙方修改的意圖，再以 git add 暫存每個已解決的檔案。不要提交，也不要繼續或中止合併、重訂基底或揀選；我會檢查結果後自行完成。\n\n${files}`,
  "git.ask.fix": (agent: string) => `請 ${agent} 修正`,
  "git.ask.fixPrompt": (error: string) => `從 Git 面板執行的 Git 命令失敗，錯誤如下：\n\n${error}\n\n請找出原因，並在安全的前提下修正。強制推送、改寫歷史或捨棄任何變更之前，請先徵求我的同意。`,
  "git.ask.commit": (agent: string) => `請 ${agent} 撰寫提交說明並提交已暫存的變更`,
  "git.ask.commitPrompt": "請檢查已暫存的變更（git diff --cached），並以清楚、簡潔且符合本存放庫慣例的提交說明提交。只提交已暫存的內容，不要暫存、取消暫存或修改任何檔案。",
  "git.ask.explain": (agent: string) => `請 ${agent} 解釋`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `請使用 git show ${hash} 解釋提交 ${hash}（「${subject}」）改了什麼、為什麼這樣改。不要修改任何內容。`,
  "git.ask.session.resolve": "解決衝突",
  "git.ask.session.fix": "修復 Git 錯誤",
  "git.ask.session.commit": "提交變更",
  "git.ask.session.explain": (hash: string) => `解釋提交 ${hash}`,
  "tree.merge": "合併…",
  "tree.copyWorktreePath": "複製 worktree 路徑",
  "tree.openWorktreeDir": "開啟 worktree 目錄",
  "tree.deleteWorktreeMenu": "刪除 worktree…",
  "tree.deleteWorktreeTitle": "刪除 worktree",
  "tree.deleteWorktreeBody":
    "選擇要刪除的 worktree，會從磁碟上刪掉它的工作目錄。",
  "tree.deleteWorktreePlaceholder": "選擇一個 worktree…",
  "tree.deleteWorktreeForce": "強制刪除（捨棄未提交的變更）",
  "tree.convertToNormalSession": "轉為普通會話",
  "tree.moveGroupToWorktree": "轉移到 Worktree…",
  "tree.convertToNormalGroup": "轉為普通群組",
  "merge.title": "合併分支",
  "merge.desc":
    "選好來源分支與目標分支，把來源合併進目標；方向可用中間按鈕調換。",
  "merge.notRepo": "該會話目錄不是 git 倉庫。",
  "merge.loadingBranches": "正在讀取分支…",
  "merge.loadingDiff": "正在載入差異…",
  "merge.sourceLabel": "來源分支",
  "merge.targetLabel": "目標分支",
  "merge.selectBranch": "選擇分支…",
  "merge.swap": "調換方向",
  "merge.pickHint": "選好來源與目標分支後，這裡會顯示合併將帶入的變更。",
  "merge.changes": (target: string) => `將帶入「${target}」的變更`,
  "merge.noChanges": "沒有檔案變更。",
  "merge.sameBranch": "來源與目標是同一條分支。",
  "merge.branchGone": "所選分支已不存在，請重新選擇。",
  "merge.upToDate": "目標分支已包含來源分支的變更，無需合併。",
  "merge.targetNotCheckedOut": (target: string) =>
    `目標分支「${target}」沒有被任何工作樹 checkout，無法本機合併。請先在某個工作樹切到該分支。`,
  "merge.targetDirty": "目標分支所在工作樹有未提交變更，合併可能受阻。",
  "merge.sourceDirtyNote": "來源分支所在工作樹有未提交變更，會先提交再合併。",
  "merge.commitMsgLabel": "提交訊息",
  "merge.commitMsgPlaceholder": "描述這次變更（作為提交訊息）",
  "merge.apply": "合併",
  "merge.commitAndApply": "提交並合併",
  "merge.working": "正在合併…",
  "merge.doneMsg": (source: string, target: string) =>
    `已把「${source}」合併進「${target}」。`,
  "merge.conflictMsg": (target: string) =>
    `合併出現衝突，請到「${target}」所在工作樹的終端機裡解決後提交：`,
  "merge.close": "關閉",
  "gitea.title": "Gitea 整合",
  "gitea.desc":
    "設定 Gitea 伺服器後，可用「開 PR」的方式落地 worktree。token 存進系統鑰匙圈（不可用時退回明文）。",
  "gitea.baseUrl": "伺服器位址",
  "gitea.token": "存取 token",
  "gitea.tokenSet": "已儲存（留空則保留）",
  "gitea.tokenPlaceholder": "個人存取 token",
  "gitea.test": "測試連線",
  "gitea.saved": "已儲存。",
  "settings.renderer": "終端算繪器", // Terminal renderer
  "settings.redrawOnReveal": "切回分頁時重繪", // Redraw on tab switch
  "settings.catAdvanced": "進階", // Advanced
  "settings.outputScheduler": "前台優先輸出", // Foreground-priority output
  "settings.inputLatencyLog": "輸入延遲記錄", // Input latency log
  "settings.inputLatencyThreshold": "記錄門檻", // Logging threshold
  "settings.inputLatencyLogHint":
    "預設關閉。開啟後，會話檢視中按鍵後文字顯示慢於門檻的情況會寫入診斷日誌。只記錄耗時，不記錄輸入的內容。", // Input latency log hint
  "settings.recordSessions": "記錄會話日誌", // Record session logs
  "settings.recordSessionsHint":
    "預設關。開啟後會把會話的終端輸出存成日誌檔，供歸檔回放與搜尋。普通終端會話一律不錄；agent 會話歸檔讀自己的對話記錄。", // Record session logs hint
  "settings.fonts": "字型", // Fonts
  "settings.uiFontSize": "介面字級", // Interface size
  "settings.termFont": "終端機字型", // Terminal font
  "settings.termFontSize": "終端機字級", // Terminal size
  "settings.termLineHeight": "終端機行高",
  "settings.optionKeyHint": "Claude Code 將 +Esc 模式稱為「Option as Meta」。將任一 Option 鍵保留在一般模式，即可用它輸入特殊字元。",
  "settings.leftOptionKey": "左 Option 鍵",
  "settings.rightOptionKey": "右 Option 鍵",
  "settings.optionKeyNormal": "一般",
  "settings.chatTypography": "對話檢視",
  "settings.chatTypographyHint": "這些設定與終端機分開儲存，變更後立即生效。預設情況下，內文使用介面字型，程式碼使用介面等寬字型。",
  "settings.chatFont": "對話字型",
  "settings.chatFontSize": "對話字級",
  "settings.chatLineHeight": "對話行高",
  "settings.chatCodeFont": "對話程式碼字型",
  "settings.chatLetterSpacing": "對話字距",
  "settings.uiTypography": "介面字型",
  "settings.uiTypographyHint": "套用於選單、清單、對話方塊與文件。等寬字型用於程式碼、路徑與差異比對；終端機字型請在「終端機」中另行設定。",
  "settings.uiFont": "一般字型",
  "settings.uiMonoFont": "等寬字型",
  "settings.fontPreview": "預覽",
  "settings.fontPreviewText": "敏捷的棕色狐狸跳過了那隻懶狗。The quick brown fox 0123456789",
  "settings.fontPreviewChat": "設定頁面已更新。每項字型設定都會立即生效，你也可以隨時恢復預設值。",
  "settings.fontResetGroup": "恢復預設字型",
  "settings.collapseAgentSteps": "預設摺疊代理程式步驟",
  "settings.chatImages": "圖片",
  "settings.chatImageMaxMb": "圖片大小上限",
  "settings.chatImageMaxMbHint": "傳送前會將長邊超過 1568 像素或大小超過此上限的圖片自動縮放並壓縮。僅當圖片無法解碼或壓縮後仍超過上限時才會略過。",
  "settings.chatImageSizeMb": (mb: number) => `${mb} MB`,
  "settings.composerChips": "輸入工具列",
  "settings.composerChipsHint": "已開啟的項目會依此處順序顯示在訊息旁。功能暫時無法使用時，例如智慧代理未執行、沒有背景工作或尚未完成登入，項目仍會顯示，但為空白或無法操作。目前智慧代理不支援的功能不顯示。空間不足時，無法容納的項目會移至「更多」選單。在此關閉的項目在重新開啟前不會顯示於任何位置。",
  "settings.composerChipUp": (chip: string) => `將${chip}上移`,
  "settings.composerChipDown": (chip: string) => `將${chip}下移`,
  "settings.composerChip.model": "模型",
  "settings.composerChip.effort": "思考程度",
  "settings.composerChip.collaboration": "協作模式",
  "settings.composerChip.permission": "權限模式",
  "settings.composerChip.fastMode": "快速模式",
  "settings.composerChip.serviceTier": "速度",
  "settings.composerChip.personality": "語氣",
  "settings.composerChip.mcp": "MCP 伺服器",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "背景工作",
  "settings.composerChip.account": "帳戶",
  "settings.composerChip.codexCredits": "Codex 額度重設券",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Markdown 編輯器（桌面版）",
  "settings.fontDefault": "預設", // Default
  "settings.fontDefaultWithName": (name: string) => `${name}（預設）`,
  "settings.fontSearch": "搜尋字型…",
  "settings.fontUseCustom": (query: string) => `使用「${query}」`,
  "settings.fontListUnavailable": "無法取得系統字型清單，可手動輸入字型名稱。",
  "settings.fontUnconfirmed": "無法確認此字型是否可用。",
  "settings.fontAuto": "自動", // Auto
  "settings.fontAutoWithValue": (value: string) => `${value}（自動）`,
  "settings.fontSmaller": "縮小", // Smaller
  "settings.fontLarger": "放大", // Larger
  "settings.fontReset": "重設", // Reset
  "settings.sound": "通知提示音", // Notification sound
  "settings.language": "語言", // Language
  "settings.serverRegion": "伺服器", // Server
  "settings.serverRegionGlobal": "國際", // International
  "settings.serverRegionChina": "中國大陸", // Mainland China
  "settings.serverRegionHint":
    "用於帳號登入、遠端共享、檢查更新、下載及開啟官網。選擇「中國大陸」後改用 velaterm.cn，在中國大陸境內連線更快，並與國際伺服器互通同一帳號與相同版本。",
  "settings.networkProxy": "HTTP/HTTPS 代理",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890（留空則跟隨系統或環境變數）",
  "settings.networkNoProxy": "略過代理的位址",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "套用於 VelaTerm 自身的對外網路請求（更新檢查、智慧體下載、模型目錄與翻譯等）。留空時會自動跟隨環境變數或系統代理；本機迴路連線一律直連。",
  "settings.networkProxyInvalid": "請輸入有效的 http:// 或 https:// 代理位址，或留空。",
  "settings.networkProxySaved": "代理設定已儲存。",
  "settings.langAuto": "自動（跟隨系統）", // Auto (system)
  "settings.skillLabel": "Vela 技能",
  "settings.skillInstall": "安裝", // Install
  "settings.skillInstalled": "重新安裝", // Reinstall
  "settings.skillInvokeHint":
    "Claude：/vspawn <任務>；Codex：$vspawn <任務>。安裝後若 Codex 未列出技能，請建立新的 Codex 會話。",
  // Notification permission guidance
  "settings.notify": "系統通知", // System notifications
  "settings.notifyGranted": "已開啟", // Enabled
  "settings.notifyAllow": "允許通知", // Allow notifications
  "settings.notifyOffHint":
    "允許 VelaTerm 在智慧體需要你輸入或任務完成時通知你。", // Allow VelaTerm to alert you when an agent needs your input or finishes a task.
  "settings.notifyDeniedHint": "通知已被系統封鎖。開啟方法：", // Notifications are blocked. To turn them on:
  "settings.notifyStepsMac":
    "開啟「系統設定 ▸ 通知 ▸ VelaTerm」，開啟「允許通知」（建議樣式選橫幅或提醒）。", // open System Settings ▸ Notifications ▸ VelaTerm and turn on Allow Notifications (Banners or Alerts recommended).
  "settings.notifyStepsWin":
    "開啟「設定 ▸ 系統 ▸ 通知」，啟用 VelaTerm，並確認「專注輔助 / 勿擾」沒有封鎖它。", // open Settings ▸ System ▸ Notifications, enable VelaTerm, and make sure Focus assist / Do not disturb isn't blocking it.
  "settings.notifyStepsLinux": "在桌面環境的「設定 ▸ 通知」裡允許 VelaTerm。", // open your desktop's Settings ▸ Notifications and allow VelaTerm.
  "settings.notifyStepsBrowser":
    "點擊網址列的站點權限圖示，把通知設為「允許」。", // click the site-permission icon in the address bar and set Notifications to Allow.
  "settings.notifyUnsupported": "目前環境不支援系統通知。", // Notifications aren't available in this environment.
  "settings.notifyOpenSettings": "開啟系統設定", // Open System Settings
  // Shortcut categories
  "settings.catShortcuts": "快捷鍵", // Shortcuts
  "settings.scOpenProject": "開啟專案", // Open project
  "settings.scNewTab": "新增終端機", // New terminal
  "settings.scNewBrowserTab": "新增瀏覽器分頁", // New browser tab
  "settings.scNewAgentSession": "建立智慧代理工作階段",
  "settings.scClosePane": "關閉窗格／分頁", // Close pane / tab
  "settings.scSplitRight": "向右分割", // Split right
  "settings.scSplitDown": "向下分割", // Split down
  "settings.scSearch": "在終端機中搜尋", // Find in terminal
  "settings.scGlobalSearch": "搜尋所有會話", // Search all sessions
  "settings.scCopyTerminal": "複製終端機選取內容", // Copy terminal selection
  "settings.scSelectAllTerminal": "全選終端機內容", // Select all in terminal
  "settings.scSaveDoc": "儲存文件", // Save document
  "settings.scFocusSidebar": "聚焦側邊欄", // Focus sidebar
  "settings.scRecording": "請按下按鍵…", // Press keys…
  "settings.scHint": "點一下快捷鍵，再按下新的組合鍵（需含 Cmd/Ctrl）。", // hint
  "settings.scScreenshotSection": "截圖",
  "settings.scScreenshot": "擷取螢幕",
  "settings.scOff": "已關閉",
  "settings.scScreenshotHint":
    "在任何應用程式中都能使用，VelaTerm 在背景執行時同樣有效。如需關閉，點一下快捷鍵後按 Delete 鍵。",
  "settings.scConflictTabs": "已用於切換分頁",
  "settings.scInUse": "此快捷鍵已被其他應用程式使用",
  "settings.scReset": "還原為預設", // Restore defaults
  "settings.scConflict": (label: string) => `已被「${label}」使用`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "拖曳滑鼠選取區域，按一下擷取整個螢幕",
  "screenshot.rect": "矩形",
  "screenshot.ellipse": "橢圓",
  "screenshot.arrow": "箭頭",
  "screenshot.pen": "畫筆",
  "screenshot.mosaic": "馬賽克",
  "screenshot.text": "文字",
  "screenshot.undo": "復原",
  "screenshot.save": "儲存",
  "screenshot.cancel": "取消",
  "screenshot.done": "完成",
  "screenshot.doneTip": "拷貝到剪貼簿（Enter）",
  "screenshot.small": "小",
  "screenshot.medium": "中",
  "screenshot.large": "大",
  "screenshot.failed": (detail: string) => `截圖匯出失敗：${detail}`,

  // ── Remote access panel ──
  "remote.title": "遠端存取（瀏覽器）", // Remote Access (Browser)
  "remote.desc":
    "啟用後，同一區域網路的裝置用瀏覽器開啟下方位址、輸入密碼，即可獲得與桌面一致的介面。", // Once enabled, devices on the same LAN…
  "remote.needPassword": "請先設定存取密碼", // Please set an access password first
  "remote.running": (port) => `執行中 · 連接埠 ${port}`, // Running · port {port}
  "remote.urlsHint":
    "用瀏覽器開啟下面與你裝置同一 WiFi / 網段的位址（多張網卡時挑對的那個；VPN/隧道位址排在最後，外部裝置多半連不上）：", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "點擊複製位址", // Click to copy address
  "remote.moreUrls": (n: number) => `其它 ${n} 個連結`, // N more urls
  "remote.lessUrls": "收起", // Show less
  "remote.stop": "停止服務", // Stop Server
  "remote.passwordPlaceholder": "設定存取密碼", // Set access password
  "remote.starting": "啟動中…", // Starting…
  "remote.start": "啟動服務", // Start Server
  "remote.portLabel": "連接埠", // Port
  "remote.portInvalid": "連接埠必須是 1 到 65535 之間的數字", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "自動（第一個區域網路位址）", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint": "用手機掃描即可在所選位址上開啟配對連結。", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "憑證指紋（SHA-256）", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "首次連線時瀏覽器會提示憑證不受信任，這是自簽憑證的正常現象；核對此指紋可確認連線的是本機。", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "產生配對連結", // Create pairing link
  "remote.pairingRegenerate": "重新產生連結（踢掉全部裝置）", // Regenerate link (disconnects all)
  "remote.pairingCreating": "產生中…", // Generating…
  "remote.pairingHint":
    "用瀏覽器開啟後輸入密碼。連結含存取憑證，只分享給自己的裝置。", // Open in a browser, then enter the password…

  "remote.devicesLabel": "已配對裝置", // Paired devices
  "remote.lastSeen": "最後連線", // Last seen
  "remote.revoke": "撤銷", // Revoke
  "remote.deviceBlock": "禁止存取", // Block
  "remote.deviceBlockConfirm": "確認禁止", // Confirm block
  "remote.deviceBlockHint":
    "被禁裝置會被中斷且無法重連（需重新用配對連結），其他裝置不受影響。", // Block hint
  "remote.devicesEmpty": "尚無已配對裝置", // No paired devices yet
  "remote.autoRestartHint":
    "重新開啟應用程式時遠端存取會自動恢復，「停止伺服器」可關閉此功能。", // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "自動啟動失敗：", // Automatic start failed:
  "remote.mirror": "多端介面鏡像", // Mirror layout across devices
  "remote.mirrorHint":
    "分頁、分割與目前會話在所有已連線裝置上保持一致，各端的鍵盤焦點互不打擾。", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "監聽位址", // Listen on
  "remote.listenAll": "所有網路", // All networks
  "remote.listenLoopback": "僅限本機（通道）", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip}（無法使用）`, // ${ip} (not available)
  "remote.reachAll": "可透過此電腦連線的任一網路存取。", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `僅可透過 ${addr} 存取。`, // Reachable only at ${addr}.
  "remote.reachTunnel": "僅可透過此電腦上的通道或代理存取，例如 tailscale serve 或 ssh -L。", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "配對連結使用的位址", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "用戶端透過通道存取此電腦。請輸入它們使用的主機名稱或 IP。未填寫時，配對連結會指向 127.0.0.1，僅在使用 ssh -L 時有效。", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `「${value}」不是有效的監聽位址。請選擇所有網路、僅限本機，或此電腦上的一個 IPv4 位址。`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `位址 ${ip} 在此電腦上無法使用。請連線對應網路或 VPN，或選擇其他位址。遠端存取不會退回所有網路。`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `「${value}」不是有效的配對連結位址。請輸入主機名稱或 IPv4 位址，不要包含通訊協定、連接埠或路徑。`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "此工作區正在執行其他版本的伺服器。重新啟動伺服器將結束此 WSL 工作區中所有執行中的會話。",
  "connect.wslRestart": "重新啟動伺服器並連線",
  "connect.wsl": "WSL",
  "connect.wslTitle": "連線至 WSL",
  "connect.wslHint": "以此發行版的預設使用者開啟獨立的 Linux 工作區。智慧體、檔案與歷史記錄均保留在 WSL 內。",
  "connect.wslUnsupported": "WSL 連線僅適用於 Windows 桌面版。",
  "connect.wslEmpty": "找不到 WSL 發行版。請先安裝並初始化發行版，再重新整理。",
  "connect.wslDistribution": "Linux 發行版",
  "connect.wslSelect": "選擇發行版",
  "connect.wslMissing": "此發行版已無法使用，請選擇其他發行版。",
  "connect.wslSetup": "連線時會視需要下載並啟動相符版本的 VelaTerm 伺服器，無須設定 SSH。",
  "conn.wslReconnecting": "正在重新連線至 WSL 工作區…",
  "conn.wslDown": "WSL 工作區無法使用，請按「立即重新連線」再試一次。",
  "connect.title": "連線到遠端服務", // Connect to Remote Server
  "connect.pairingPlaceholder": "貼上配對連結", // Paste pairing link
  "connect.confirmConnect": "指紋無誤，連線", // Fingerprint matches, connect
  "connect.desc": "輸入遠端 VelaTerm 的位址和密碼，在新視窗中連線並操控。", // Enter the address and password…
  "connect.addressPlaceholder": "IP 位址，如 192.168.1.100", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "連接埠", // Port
  "connect.connecting": "連線中…", // Connecting…
  "connect.connect": "連線", // Connect
  "connect.stop": "停止",
  "connect.stagePreparing": "準備伺服器…",
  "connect.stageTransferring": "傳輸伺服器…",
  "connect.stageStarting": "啟動伺服器…",
  "connect.sshFingerprintLabel": (kt: string) => `SSH 主機指紋（${kt}）`,
  "connect.sshHostNew": "首次連線這台主機，請核對指紋一致後再繼續。",
  "connect.sshHostChanged":
    "⚠ 這台主機的金鑰變了：可能是伺服器重裝，也可能是中間人攻擊。確認無誤再繼續。",
  "connect.urlCertChanged":
    "⚠ 這台伺服器的憑證指紋自你上次確認後變了：可能是伺服器重裝，也可能是中間人攻擊。確認無誤再繼續。",
  "connect.sshPasswordLabel": "SSH 密碼",
  "connect.sshPasswordPlaceholder": "帳戶密碼",
  "connect.savedHosts": "最近連線",
  "connect.savedHostsAll": "全部最近主機",
  "connect.showAllHosts": (n: number) => `檢視全部 (${n})`,
  "connect.forgetHost": "忘記此主機",
  "connect.savedHasPassword": "已儲存密碼",
  "connect.rememberPassword": "記住密碼",
  "connect.showPassword": "顯示密碼",
  "connect.hidePassword": "隱藏密碼",
  "connect.urlPasswordPlaceholder": "登入密碼",
  "connect.mirror": "鏡像遠端桌面版", // Mirror the remote desktop app
  "connect.mirrorHint":
    "分頁、分割與目前會話均與遠端機器上的桌面版保持一致，任一邊的變更兩邊同時可見。桌面版未執行時，本次連線會直接開啟它的資料庫；沒有資料庫則使用獨立資料庫。", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb": "共用遠端桌面版的資料庫",
  "connect.shareDesktopDbHint":
    "與遠端機器的桌面版共用同一資料庫（建議兩邊同版本）。不勾則使用獨立資料庫。",

  // ── Sidebar (project tree, menus, and dialogs) ──
  "tree.newSession": "新增會話", // New Session
  "tree.newTerminalSession": "新增終端機", // New Terminal
  "tree.newBrowserPage": "新增瀏覽器頁面", // New Browser Page
  "tree.newAgentSession": (agent) => `新增 ${agent} 會話`, // New {agent} Session
  "tree.newAgentSessionGroup": "更多 Agent 會話", // More Agent Session
  "tree.newAgentSessionCustom": "自訂參數新增…", // New with launch args…
  "tree.resumeSession": "恢復會話…", // Resume Session…
  "tree.newGroup": "新增群組", // New Group
  "tree.newSubgroup": "新增子群組", // New Subgroup
  "tree.newChildSession": "新增子會話", // New Child Session
  "tree.openSelected": "開啟選取的會話", // Open Selected Sessions
  "tree.archiveSelected": "封存選取的會話", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) => `封存選取的 ${n} 項`, // Archive {n} Selected Items
  "tree.moveSelected": "移動所選到…", // Move Selected to…
  "tree.deleteSelected": (n) => `刪除選取的 ${n} 項`, // Delete {n} Selected Items
  "tree.removeProject": "移除專案", // Remove Project
  "tree.deleteGroup": "刪除群組", // Delete Group
  "tree.deleteSession": "刪除會話", // Delete Session
  "tree.projectRoot": "專案根（無群組）", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name}（無群組）`,
  "tree.moveToSession": "移到會話下（成為子會話）", // Move under a session (as child)
  "tree.moveTo": "移動到…", // Move to…
  "tree.openNewTab": "在新分頁開啟", // Open in New Tab
  "tree.openInSplit": "在分割窗格開啟", // Open in Split
  "tree.openSplitRight": "在右側分割開啟", // Open in Split Right
  "tree.openSplitDown": "在下方分割開啟", // Open in Split Down
  "tree.openInFocusedPane": "在目前窗格開啟", // Open in Focused Pane
  "tree.tileSelected": "並排選取的會話", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "並排選取的會話（最多 4 個）", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "Fork 會話", // Fork Session
  "tree.exportSession": "匯出會話…", // Export Session…
  "sessionTitle.menu": "使用 AI 重新命名…",
  "sessionTitle.rename": "使用 AI 重新命名",
  "sessionTitle.confirmHint": "所選智慧體將完整閱讀對話，產生新標題並取代目前的工作階段名稱。請確認智慧體、模型與推理強度後再執行。",
  "sessionTitle.invalidSelection": "模型或推理強度無效。請檢查所選設定後重試。",
  "sessionTitle.agentUnavailable": "所選智慧代理無法使用。請選擇其他智慧代理或檢查其設定。",
  "sessionTitle.generating": "正在產生標題…",
  "sessionTitle.unavailable": "此工作階段沒有可讀取的對話內容。",
  "sessionTitle.noAgent": "尚未安裝支援此功能的智慧代理。請安裝 Claude、Codex、OpenCode、Pi、OMP 或 Grok 後產生標題。",
  "sessionTitle.busy": "此工作階段正在產生標題，請稍候。",
  "sessionTitle.tooLarge": "對話內容過長，無法產生標題。已保留目前的標題。",
  "sessionTitle.timeout": "產生標題逾時，請重試。",
  "sessionTitle.invalid": "智慧代理傳回的標題無效，請重試。",
  "sessionTitle.changed": "產生標題期間工作階段已變更，因此未更新標題。",
  "sessionTitle.failed": "智慧代理未能產生標題，請重試。",
  "sessionTitle.menuSelected": (n) => `使用 AI 重新命名選取的 ${n} 個工作階段…`,
  "sessionTitle.menuGroup": (n) => `使用 AI 重新命名群組內 ${n} 個工作階段…`,
  "sessionTitle.batchRename": "使用 AI 批次重新命名",
  "sessionTitle.batchConfirmHint": "所選智慧代理將分別完整閱讀每段對話，產生新標題並取代目前的工作階段名稱。請確認工作階段清單與設定後再執行。",
  "sessionTitle.batchSessions": (selected, total) => `工作階段（已選 ${selected} / ${total}）`,
  "sessionTitle.batchSelectAll": "全選",
  "sessionTitle.batchDeselectAll": "清除選取",
  "sessionTitle.batchSubmit": (n) => `重新命名 ${n} 個工作階段`,
  "sessionTitle.batchProgress": (done, total) => `正在重新命名（${done}/${total}）…`,
  "sessionTitle.batchQueued": "排隊中",
  "sessionTitle.batchCancelled": "已取消",
  "sessionTitle.batchSummary": (renamed, failed) => `已完成 ${renamed} 個，失敗 ${failed} 個。`,
  "sessionTitle.batchRetryFailed": (n) => `重試失敗的 ${n} 個`,
  "tree.sessionInfo": "會話資訊", // Session Info
  "tree.groupInfo": "分組資訊", // Group Info
  "tree.collectionInfo": "集合資訊", // Collection Info
  "tree.projectInfo": "專案資訊", // Project Info
  "tree.codeAudit": "程式碼稽核", // Code audit
  "info.branch": "分支", // Branch
  "info.path": "路徑", // Path
  "info.recentCommits": "最近提交", // Recent Commits
  "info.noCommits": "無提交", // No commits
  "tree.killProcess": "結束處理程序", // Kill Process
  "tree.killProcessSelected": (n: number) => `結束 ${n} 個處理程序`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `結束「${name}」的處理程序？目前的工作將中斷，已儲存的對話紀錄和檔案會保留。`,
  "tree.killProcessConfirmMany": (n: number) => `結束 ${n} 個執行中會話的處理程序？目前的工作將中斷，已儲存的對話紀錄和檔案會保留。`,
  "tree.confirmArchive": (count: number) => `${count ? "×" + count + " " : ""}封存?`,
  "tree.confirmDelete": (count: number) => `${count ? "×" + count + " " : ""}刪除?`,
  "tree.archiveFailed": "無法封存會話。",
  "tree.deleteFailed": "無法刪除會話。",
  "tree.chronological": "依最近活動排列會話（待處理優先）",
  "tree.archiveSession": "封存會話", // Archive Session
  "tree.archiveGroup": "封存分組", // Archive Group
  "tree.archiveCollection": "封存集合", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "臨時", // scratch
  "tree.persistSession": "轉為永久會話…", // Make Permanent Session…
  "tree.persistDoc": "儲存到磁碟…", // Save to Disk…
  "tree.closeScratch": "關閉草稿", // Close Scratch
  "tree.importProject": "匯入專案", // Import Project
  "tree.createProject": "建立專案",
  "tree.dropFoldersHint": "將資料夾拖放到此處，即可新增為專案",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "新增集合",
  "tree.convertToCollection": "轉換為集合",
  "tree.deleteCollection": "刪除集合",
  "collection.title": "新增集合",
  "collection.name": "集合名稱",
  "collection.namePlaceholder": "research",
  "collection.submit": "建立集合",
  "collection.duplicateName": "已有同名的集合。",
  "collection.tag": "無目錄",
  "collection.deleteTitle": "刪除集合",
  "collection.deleteBody": (name) =>
    `刪除集合「${name}」？所屬專案將移回最上層，內容會完整保留。直屬群組與未封存的會話將被刪除，封存的會話會保留。`,
  "collection.projectCount": (count) => `${count} 個專案`, // {count} projects
  "collection.renameTitle": "重新命名集合",
  "collection.convertTitle": "轉換為集合",
  "collection.convertDesc": "將此群組轉換為集合後，即可在其下新增專案與子群組，原有會話與子群組都會完整保留。",
  "collection.convertSubmit": "轉換",
  "collection.moveTo": "移至集合",
  "collection.none": "最上層",
  "collection.setWorkingDir": "設定工作目錄…",
  "collection.setWorkingDirTitle": "集合工作目錄",
  "collection.workingDir": "工作目錄",
  "collection.workingDirOptional": "工作目錄（選填）",
  "collection.workingDirPlaceholder": "留空則不綁定目錄",
  "collection.workingDirDesc": "在此集合下新建的會話都會以此路徑作為工作目錄；未綁定目錄的子集合會自動向上繼承。",
  "collection.workingDirHint": "留空則不綁定目錄，新建會話將預設從家目錄啟動。",
  "collection.workingDirInheritHint": (parentName, path) =>
    `留空將繼承「${parentName}」的路徑（${path}）。`,
  "collection.inheritedFrom": (parentName) => `繼承自 ${parentName}`,
  "group.setProject": "設定專案…",
  "group.setProjectTitle": "分組專案",
  "group.project": "專案",
  "group.projectNone": "無",
  "group.projectDesc":
    "在此分組以及未設定專案的子分組下新建的會話，都會在該專案的資料夾中啟動，並計為該專案的工作。",
  "group.projectInherit": (groupName, projectName) => `繼承自「${groupName}」（${projectName}）`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName}（繼承自 ${groupName}）`,
  "collection.clearWorkingDir": "清除",
  "tree.cloneProject": "從 Git 複製", // Clone from Git
  "createProject.title": "建立專案",
  "createProject.name": "專案名稱",
  "createProject.namePlaceholder": "我的專案",
  "createProject.choose": "選擇…",
  "createProject.invalidName": "請輸入不含 / 或 \\ 的單一資料夾名稱。",
  "createProject.creating": "正在建立…",
  "createProject.submit": "建立專案",
  "clone.title": "複製 Git 儲存庫", // Clone Git Repository
  "clone.url": "儲存庫網址", // Repository URL
  "clone.urlPlaceholder": "https://… 或 git@…",
  "clone.branch": "分支（選填）", // Branch (optional)
  "clone.branchPlaceholder": "留空則用預設分支", // Default branch if empty
  "clone.folder": "資料夾名稱", // Folder name
  "clone.folderPlaceholder": "留空則自動取儲存庫名稱", // Auto from URL
  "clone.cloning": "複製中…", // Cloning…
  "clone.cancelling": "正在取消…",
  "clone.stageStarting": "正在啟動 Git…",
  "clone.stageConnecting": "正在連線至儲存庫…",
  "clone.stagePreparing": "正在準備物件…",
  "clone.stageReceiving": "正在接收物件…",
  "clone.stageResolving": "正在解析差異…",
  "clone.stageCheckout": "正在簽出檔案…",
  "clone.stageFinalizing": "正在完成複製…",
  "clone.stageImporting": "正在匯入專案…",
  "clone.elapsed": (seconds: number) => `已用時 ${seconds} 秒`,
  "clone.slowHint":
    "已連續 30 秒沒有進度，請檢查遠端機器的網路或 Proxy；你也可以取消後重試。",
  "clone.submit": "複製", // Clone
  "tree.archivedSessions": "已封存會話", // Archived Sessions
  "tree.searchPlaceholder": "搜尋會話 / 群組…", // Search sessions / groups…
  "tree.clearSearch": "清空搜尋", // Clear search
  "tree.filterWorking": "工作中", // Working
  "tree.filterAsking": "等待處理", // Pending
  "tree.filterWaiting": "已查看", // Viewed
  "tree.filterBackground": "背景工作執行中", // Tasks running
  "tree.filterStatus": "狀態篩選", // Filter by status
  "tree.refreshStatusFilter": "重新整理狀態篩選",
  "tree.refreshStatusMatch": "重新整理狀態",
  "tree.setStatus": "設定狀態", // Set Status
  "tree.muteSession": "靜音", // Mute
  "tree.unmuteSession": "取消靜音", // Unmute
  "tree.mutedHint": "已靜音 · 不會進入等待處理狀態", // Muted · never enters Pending
  "tree.filterStatusSection": "狀態", // Status
  "tree.filterMarkSection": "標記", // Mark
  "tree.sortSection": "排序", // Order
  "tree.sortByActivity": "按活躍度排序", // Sort by activity
  "tree.newSessionsAtTop": "將新會話加到頂端",
  "tree.limitSidebarSessions": "僅顯示 5 個會話",
  "tree.showMoreSessions": "顯示更多",
  "tree.sortByActivityHint": "將最近活躍的專案和會話置於頂端；關閉後恢復手動順序。", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "主分身",
  "tree.viewUntitled": "未命名分身",
  "tree.viewDefaultName": (n) => `分身 ${n}`,
  "tree.viewPrimary": "主分身",
  "tree.viewManage": "管理分身",
  "tree.viewSetPrimary": "設為主分身",
  "tree.viewRename": "重新命名分身",
  "tree.viewName": "分身名稱",
  "tree.viewDelete": "刪除分身",
  "tree.viewDeletePrimary": "主分身不能刪除",
  "tree.viewDeleteTitle": "刪除樹分身",
  "tree.viewDeleteConfirm": (name) =>
    `確定刪除「${name}」嗎？其儲存的搜尋與篩選條件會被移除，專案和會話不受影響。`,
  "tree.viewSplitRight": "向右切分樹分身",
  "tree.viewSplitDown": "向下切分樹分身",
  "tree.viewAdd": "複製目前的樹分身到新分頁",
  "tree.viewCount": (n) => `${n} 個樹分身`,
  "mark.menu": "標記", // Mark
  "mark.urgent": "緊急", // Urgent
  "mark.important": "重要", // Important
  "mark.bug": "缺陷", // Bug
  "mark.done": "已完成", // Done
  "mark.wip": "進行中", // In progress
  "mark.pinned": "置頂關注", // Pinned
  "mark.idea": "想法", // Idea
  "mark.caution": "注意", // Caution
  "tree.clearAllNotifications": "清除全部通知標識（會話小點與 Dock 角標）", // Clear all notification badges…
  "tree.noProjectsPre": "還沒有專案。點擊資料夾圖示，或按 ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": " 匯入一個目錄開始。", // to import a directory.
  "tree.openProject": "開啟專案", // Open Project
  "tree.noAttention": "沒有符合狀態篩選的會話", // No sessions match the status filter
  "tree.noMatch": "無符合結果", // No matches
  "tree.otherProjects": "其他專案", // Other projects

  // Dialog fields
  "tree.groupName": "群組名稱", // Group name
  "tree.sessionNameAuto": "會話名稱（留空自動命名）", // Session name (leave empty to auto-name)
  "tree.editSession": "編輯會話", // Edit Session
  "tree.sessionName": "會話名稱", // Session name
  "tree.shellLabel": "Shell（留空用系統預設）", // Shell (leave empty for system default)
  "tree.shellMenu": "Shell",
  "tree.downloadFullGitbash": "下載完整 Git Bash",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "正在下載完整 Git Bash…",
  "gitbash.extracting": "正在解壓完整 Git Bash…",
  "gitbash.done": "完整 Git Bash 已就緒。",
  "gitbash.failed": "下載 Git Bash 失敗",
  "tree.shellSystemDefault": "系統預設", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name}（預設）`,
  "form.customOption": "自訂…", // Custom…
  "tree.cwdLabel": "工作目錄（留空用專案根）", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "啟動命令（可選）", // Startup command (optional)
  // Run as / Terminal / Conversation
  "tree.engineLabel": "開啟方式",
  "tree.engineTui": "終端機檢視",
  "tree.engineChat": "會話檢視",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "執行智慧體自帶的終端介面。",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "以訊息和工具卡片呈現，權限請求可直接在介面中確認。",
  "tree.agentArgsLabel": "啟動參數（可選）", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "工作目錄",
  "tree.workingDirPlaceholder": "留空則使用預設目錄",
  "preset.savedTitle": "已儲存的預設組合",
  "preset.empty": "尚未儲存預設組合。",
  "preset.deleteHint": "刪除預設組合不會刪除現有會話。",
  "preset.deleteNamed": (name: string) => `刪除預設組合「${name}」`,
  "preset.deleteConfirm": (name: string) => `確定要刪除預設組合「${name}」？`,
  "preset.execPathLabel": "可執行檔（選填）",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "留空則使用該智慧體已設定的指令。填了就只有這個會話用它，可以跑相容的替代程式。",
  "preset.saveLabel": "儲存為預設組合",
  "preset.namePlaceholder": "為這個預設組合命名",
  "preset.iconChoose": "選擇圖示",
  "preset.iconClear": "移除",
  "preset.iconHint": "方形圖片效果最好，其他圖片會裁切並縮放到 64x64。",
  "tree.permissionSkipLabel": "跳過全部權限確認", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "啟動時帶上該 agent 的「跳過確認」flag（如 Claude 的 --dangerously-skip-permissions；Codex 還會一併關閉沙箱）。每次啟動都生效，請謹慎使用。",
  "tree.permissionUnsupported":
    "OpenCode 經設定檔控制權限、沒有對應的啟動參數，此選項不適用。",
  "tree.permissionUnsupportedPi":
    "Pi 刻意不設權限確認彈窗（工具直接執行），此選項不適用。",

  // New agent-session dialog
  "newAgent.desc":
    "可選填會話名稱與自訂啟動參數（傳給 agent 命令，如 --model opus）。兩個都留空直接按 Enter 即可照常啟動。", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "批次刪除", // Batch Delete
  "tree.deleteProjectTitle": "刪除專案", // Delete Project
  "tree.deleteGroupTitle": "刪除群組", // Delete Group
  "tree.deleteSessionTitle": "刪除會話", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `確認刪除選取的 ${n} 項（專案/群組會連帶刪除其下的子群組與會話）。此操作不可復原。`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `確認刪除專案「${name}」，其下所有子群組與會話也會一併刪除。此操作不可復原。`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `確認刪除群組「${name}」，其下所有子群組與會話也會一併刪除。此操作不可復原。`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `確認刪除會話「${name}」（及其下所有子會話）。此操作不可復原。`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "名稱", // Name
  "info.type": "類型", // Type
  "info.status": "狀態", // Status
  "info.notYetCaptured": "尚未產生（首次執行後擷取）", // Not yet generated (captured after first run)
  "info.sessionId": "會話 ID", // Session ID
  "info.projectId": "專案 ID", // Project ID
  "info.cwd": "工作目錄", // Working dir
  "info.initCmd": "啟動命令", // Startup cmd
  "info.agentArgs": "啟動參數", // Launch args
  "info.launchCmd": "完整啟動命令", // Full launch command
  "info.permission": "權限", // Permission
  "info.permissionSkip": "跳過全部確認", // Skip all confirmations
  "info.parentSessionId": "父會話 ID", // Parent ID
  "info.termTitle": "終端機標題", // Terminal title
  "info.notifications": "通知", // Notifications
  "info.muted": "已靜音（不會進入等待處理狀態）", // Muted (never enters Pending)
  "info.createdAt": "建立時間", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `${count} 筆結果`,
  "importSessions.selected": ({ count }: { count: number }) => `已選取 ${count} 筆`,
  "importSessions.clearSelection": "清除選取",
  "importSessions.clearFilters": "清除篩選",
  "importSessions.agentFilter": "依智慧體篩選",
  "importSessions.allAgents": "全部智慧體",
  "importSessions.noHistory": "此專案目錄下沒有可匯入的歷史會話。",
  "importSessions.title": "匯入會話",
  "importSessions.description": "尋找工作目錄與本專案一致的 Codex、Claude、OpenCode、Pi、OMP、ZCode、DeepSeek 和 Kiro 歷史會話。選取會話並加入專案後，即可開啟並繼續對話。目前僅支援檢視純文字的 Kiro 歷史記錄。",
  "importSessions.search": "搜尋標題、Agent 名稱或會話 ID",
  "importSessions.empty": "找不到符合條件的會話。",
  "importSessions.imported": "已匯入",
  "importSessions.confirm": ({ count }: { count: number }) => `匯入（${count}）`,
  "importSessions.success": ({ count }: { count: number }) => `已將 ${count} 個會話加入專案。`,
  "resume.title": "恢復會話", // Resume Session
  "resume.desc":
    "選 agent 類型並填入該 agent 自身的 session id，開啟後續接原對話。", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "Agent 類型", // Agent type
  "resume.sessionIdPlaceholder": "對話 session id", // Conversation session id
  "resume.confirm": "恢復並開啟", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "新增 worktree 會話…", // New Worktree Session…
  "worktree.worktreeNameLabel": "worktree 名稱", // Worktree name
  "worktree.worktreeNameHint": "用作 worktree 目錄名與分支名。", // Used as the worktree directory and branch name.
  "worktree.createFailed": "建立 worktree 失敗", // Couldn't create the worktree
  "worktree.noRepoRoot": "此專案沒有可用的 git 倉庫路徑。", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "不使用", // None
  "worktreeSel.modeNew": "建立新的", // New
  "worktreeSel.modeExisting": "選取現有", // Existing
  "worktreeSel.loading": "正在載入 worktree…", // Loading worktrees…
  "worktreeSel.empty": "此儲存庫沒有現有的 worktree。", // No existing worktrees in this repository.
  "worktreeSel.loadFailed": "無法列出 worktree（不是 git 儲存庫？）。", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint": "在此分組下新建的會話將預設使用此 worktree。", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "把分組轉移到 Worktree",
  "worktree.moveGroupHint":
    "之後在這個分組裡新建的會話會用這個 worktree；已有的則留在原來的目錄。",

  // ── Archive panel ──
  "archive.title": "已封存會話", // Archived Sessions
  "archive.empty1": "暫無封存會話。", // No archived sessions.
  "archive.empty2": "在左欄會話上按右鍵「封存會話」即可把它收進這裡。", // Right-click a session in the sidebar…
  "archive.restore": "恢復為正常會話", // Restore to normal session
  "archive.export": "匯出完整上下文為 Markdown", // Export full context as Markdown
  "archive.deleteForever": "徹底刪除（連帶錄製）", // Delete permanently (with recording)
  "archive.pickOne": "選擇左側一個封存會話查看其對話記錄", // Select an archived session on the left…
  "archive.recordingEnd": "--- 錄製結束 ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) => `讀取錄製失敗: ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "在錄製中搜尋…", // Search in recording…
  "archive.searchTranscript": "搜尋對話內容…", // Search transcript…
  "archive.searchPlaceholder": "搜尋封存內容…", // Search archived content…
  "archive.msgCountAll": (n) => `${n} 則`, // {n} messages
  "archive.msgCountFiltered": (shown, total) => `${shown} / ${total} 則`, // {shown} / {total} messages
  "archive.you": "你", // You
  "archive.toolsUsed": (tools) => `工具：${tools}`, // Tools: {tools}
  "archive.noMatch": "沒有符合的訊息", // No matching messages
  "archive.emptyTranscript": "對話記錄為空", // Transcript is empty
  "archive.loadingTranscript": "載入對話記錄…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "搜尋會話、內容與知識庫…",
  "search.inLocationPlaceholder": (name) => `在 ${name} 中搜尋…`, // Search in {name}…
  "search.allLocations": "所有專案與集合", // All projects & collections
  "search.filterLocation": "依專案或集合篩選", // Filter by project or collection
  "search.hint":
    "搜尋會話內容。預設不含已封存會話，勾選「同時搜尋封存」可納入。", // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "同時搜尋封存", // Include archived
  "search.includeArchivedHint": "把已封存會話也納入搜尋（預設不搜）", // Also search archived sessions (off by default)
  "search.searching": "搜尋中…", // Searching…
  "search.progress": (sessions, bytes) => `搜尋中… 已檢查 ${sessions} 個會話 · 已讀取 ${bytes}`,
  "search.noResults": "找不到符合項目", // No matches found
  "search.sessionCount": (n) => `${n} 個會話`, // n sessions
  "search.matchCount": (n) => `${n} 處符合`, // n matches
  "search.pickSession": "在左側選擇一個會話以檢視符合片段", // Select a session on the left to see its matches
  "search.openSession": "開啟會話", // Open session
  "search.backToResults": "返回結果", // Back to results
  "search.archivedBadge": "已封存", // Archived
  "search.summary": (m, s) => `命中 ${m} 處 · ${s} 個會話`, // X matches · N sessions
  "search.pending": (n) => `還有 ${n} 個會話正在建立索引，結果可能不完整。`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `第 ${n} / 共 ${total}`, // N of M
  "search.roleTerminal": "終端", // Terminal
  "search.collapseGroup": "收合", // Collapse
  "search.expandGroup": "展開", // Expand
  "search.cappedNote": (l, total) => `可定位 ${l} / 共命中 ${total}`, // L of total locatable
  "search.resultCount": (n) => `${n} 筆結果`,
  "search.scopeAll": "全部",
  "search.scopeSessions": "會話",
  "search.scopeContent": "內容",
  "search.scopeKnowledge": "知識庫",
  "search.sectionAttention": "需要關注",
  "search.sectionRecent": "已開啟與最近",
  "search.sectionSessions": "會話",
  "search.sectionContent": "會話內容",
  "search.sectionKnowledge": "知識庫",
  "search.sectionNotes": "筆記",
  "search.sectionMemories": "會話知識",
  "search.recentQueries": "最近搜尋",
  "search.clearRecent": "清除",
  "search.clearInput": "清除搜尋",
  "search.viewAll": (n) => `檢視全部 ${n} 項`,
  "search.filterAgent": "依類型篩選",
  "search.allAgents": "全部類型",
  "search.badgeOpen": "已開啟",
  "search.badgeAttention": "待處理",
  "search.openInArchive": "在封存中檢視",
  "search.openEntry": "開啟條目",
  "search.openNote": "開啟筆記",
  "search.keyNavigate": "切換",
  "search.keyOpen": "開啟",
  "search.keyScope": "切換範圍",
  "search.keyClose": "關閉",
  "search.emptyLandingTitle": "快速前往工作區任意位置",
  "search.emptyLandingDesc":
    "依名稱或路徑直達會話，全文搜尋對話與終端機歷程，或查找知識庫條目與本機筆記。",
  "search.sectionAllSessions": "全部會話",
  "search.emptyContentTitle": "搜尋會話內容",
  "search.emptyContentDesc": "輸入關鍵字，全文搜尋對話記錄與終端機輸出。",
  "search.emptyKnowledgeTitle": "尚無知識條目或筆記",
  "search.emptyKnowledgeDesc": "建立會話知識條目或本機 Markdown 筆記後，會顯示於此。",
  "search.emptyKnowledge": "輸入關鍵字，搜尋會話知識條目與本機筆記。",
  "search.noKnowledgeResults": "找不到符合的知識條目或筆記。",
  "search.lineLabel": (line) => `第 ${line} 行`,

  // ── Center pane (tabs, empty state, and background keep-alive) ──
  "center.noSession": "暫無會話", // No session
  "center.createTerminal": "新增終端機", // Create Terminal
  "center.startTitle": "開始會話", // Start a session
  "center.startHint": "從左欄選擇一個會話，或新增一個。", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "有未儲存的修改", // Unsaved changes
  "tab.newTerminal": "新增終端機", // New terminal
  "tab.listTabs": "已開啟的分頁",
  "tab.filterPlaceholder": "篩選已開啟的分頁…",
  "tab.noMatchingTabs": "沒有符合的分頁",
  "tab.newDocument": "新增文件", // New document
  "tab.bgTitle": (n) => `背景保活分頁：${n} 個（處理程序仍在執行）`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `背景 ${n}`, // Background {n}
  "tab.scratchFallback": "（臨時終端機）", // (scratch terminal)
  "tab.killBgTab": "結束該背景分頁（處理程序隨之結束）", // Kill this background tab…
  "tab.newBrowserTab": "新分頁", // New Tab
  "tab.refreshFile": "重新整理檔案", // Refresh File
  "tab.closeOthers": "關閉其他分頁", // Close Other Tabs
  "tab.closeRight": "關閉右側分頁", // Close Tabs to the Right
  "tab.closeAll": "關閉所有分頁", // Close All Tabs
  "tab.sendToBackground": "轉入背景保活", // Send to Background

  // ── Built-in browser ──
  "browser.back": "上一頁", // Back
  "browser.forward": "下一頁", // Forward
  "browser.reload": "重新整理", // Reload
  "browser.desktopOnly": "瀏覽器分頁只能在桌面端開啟。", // Browser tabs open in the desktop app only.
  "browser.stop": "停止載入", // Stop loading
  "browser.openExternal": "以系統瀏覽器開啟", // Open in system browser
  "browser.addressPlaceholder": "輸入網址或搜尋字詞", // Enter URL or search terms
  "browser.quickAccess": "快速存取", // Quick access
  "browser.loading": "載入中…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "結束 VelaTerm？", // Quit VelaTerm?
  "quit.closeWindowTitle": "關閉主視窗？", // Close the main window?
  "quit.body": "正在執行的終端機會話與智慧體會話都會被停止。", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "已開啟的遠端視窗也會一併關閉。", // Open remote windows will also be closed.
  "quit.saveWorkspace": "儲存工作區", // Save workspace
  "quit.saveWorkspaceHint":
    "下次開啟時還原相同的分頁和分割。終端機會還原出來，但不會自動重新啟動。", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "結束", // Quit
  "dormant.body": "已從儲存的工作區還原，程序尚未啟動。", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "啟動", // Start
  "overlimit.title": (max) => `背景保活已超上限（${max} 個）`, // Background keep-alive over limit ({max})
  "overlimit.body": "所有背景分頁都在工作或等你回覆，請選擇要結束的分頁：", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "結束選取", // End Selected
  "overlimit.keep": "暫不結束", // Keep for Now
  "overlimit.earliest": "最早", // earliest
  "overlimit.statusWorking": "工作中", // working
  "overlimit.statusAsking": "待回覆", // awaiting reply
  "overlimit.statusWaiting": "等待中", // waiting

  // ── Terminal pane, context menu, and search ──
  "term.paste": "貼上", // Paste
  "term.pasteUseShortcut": "貼上（請按 ⌘V）", // Paste (press ⌘V)
  "term.selectAll": "全選", // Select All
  "term.autoCopied": (n: number) => `已自動複製 ${n} 字元 · ⌘V 貼上`,
  "term.clear": "清除畫面", // Clear
  "term.searchMenu": "搜尋…", // Search…  ⌘F
  "term.splitRight": "右分割", // Split right (⌘D)
  "term.splitDown": "下分割", // Split down (⌘⇧D)
  "term.closePane": "關閉分割", // Close split
  "term.redraw": "重繪", // Redraw
  "pane.chatFontSettings": "對話字型設定", // Conversation font settings
  "pane.termFontSettings": "終端機字型設定", // Terminal font settings
  "term.mirrorTooltip":
    "目前為鏡像顯示（尺寸由其它端主控）。點擊把 PTY 尺寸調整為本視窗大小", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) => `⤢ 鏡像${dims} · 點擊適配本視窗`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) => `⤢ 鏡像${dims} · 適配本視窗`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `圖片上傳失敗 ${n} 張${lastError ? `：${lastError}` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "無法從剪貼簿讀取圖片，請重新複製圖片後再試。",
  "term.starting": (agent) => `正在啟動 ${agent}…`, // Starting {agent}…
  "term.startFailed": (err) => `啟動失敗: ${err}`, // Failed to start: {err}

  // ── Agent installation guidance ──
  "agentVersion.label": "智慧體版本",
  "agentVersion.loading": "正在讀取版本…",
  "agentVersion.unavailable": "無法取得版本",
  "agentVersion.running": (version) => `目前執行版本：${version}`,
  "agentVersion.installed": (version) => `已安裝版本：${version}`,
  "agentVersion.update": (version) => `可升級至 v${version}`,
  "agentVersion.upgrade": (version) => `版本 ${version} 已發布。查看官方升級說明。`,
  "agentVersion.checkFailed": "無法檢查更新。",
  "agentVersion.upgradeAction": (version) => `版本 ${version} 已發布，按一下即可更新。`,
  "agentUpdate.title": (label) => `更新 ${label}`,
  "agentUpdate.commandHint": "VelaTerm 將執行此智慧體內建的更新指令：",
  "agentUpdate.confirm": "更新",
  "agentUpdate.docs": "官方說明",
  "agentUpdate.running": "正在更新…",
  "agentUpdate.background": "您可以關閉此視窗，更新會繼續進行。",
  "agentUpdate.waiting": "正在等待輸出…",
  "agentUpdate.succeeded": (label, version) => `${label} 已更新至 v${version}。`,
  "agentUpdate.unchanged": (version) => `指令已執行完畢，但已安裝的版本仍是 v${version}。請查看上方輸出。`,
  "agentUpdate.finished": "更新指令已執行完畢，請查看上方輸出。",
  "agentUpdate.failed": "更新未能完成。請查看上方輸出，或複製指令到終端機中執行。",
  "agentUpdate.broken": (label) => `更新後 ${label} 無法啟動，更新未能完成。請查看上方輸出，或重新安裝 ${label}。`,
  "agentUpdate.timedOut": "更新超過 15 分鐘，已停止。請複製指令到終端機中執行。",
  "agentUpdate.restartHint": "本會話仍在使用舊版本。重新啟動智慧體後即可切換：會話內容會保留，新版本將在您傳送下一則訊息時啟動。",
  "agentUpdate.restart": "重新啟動智慧體",
  "agentUpdate.startFailed": "無法開始更新，請再試一次。",
  "agentInstall.title": (label) => `${label} 尚未安裝`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `VelaTerm 沒有在 PATH 上找到 ${label}。安裝後即可啟動此會話。`, // couldn't find {label} on PATH
  "agentInstall.install": "一鍵安裝", // Install now
  "agentInstall.retry": "重試啟動", // Retry launch
  "agentInstall.dismiss": "我自己裝", // I'll do it myself
  "agentInstall.docs": "安裝文件", // Install docs
  "agentInstall.needsNode": "需先安裝 Node.js / npm", // Requires Node.js / npm
  "agentInstall.runInTerminal": "請在終端機中執行以下指令完成安裝，然後重新送出訊息。",
  "agentInstall.installing": "正在安裝…", // Installing…
  "agentInstall.installingDesc": "正在下載並安裝，可能需要幾分鐘。", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "安裝未完成。請在終端機中執行以下指令查看原因，然後重新送出訊息。", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "安裝後：", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `已把 ${label} 的可執行檔路徑填入設定：`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) => `${label} 已安裝`, // {label} is installed
  "agentInstall.doneDesc": "重新啟動本會話即可開始使用。", // Relaunch this session to start using it.
  "agentInstall.restartNow": "立即重新啟動", // Relaunch now
  "agentInstall.later": "稍後", // Later
  "agentInstall.pathLabel": "可執行檔路徑", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "已經安裝在 PATH 之外？填寫可執行檔的完整路徑。", // Already installed outside PATH?
  "agentInstall.pathSave": "使用這個路徑", // Use this path
  "agentInstall.pathBrowse": "瀏覽…", // Browse…
  "agentInstall.openTerminal": "在終端機中安裝",
  "agentInstall.cancelling": "正在取消…",
  "agentInstall.phaseDownload": "下載",
  "agentInstall.phaseExtract": "解壓縮",
  "agentInstall.phaseVerify": "驗證",
  "agentInstall.phaseRemove": "正在移除…",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} MB`,
  "agentInstall.progressDownloaded": (done: string) => `已下載 ${done} MB`,
  "agentInstall.notInstalledBadge": "尚未安裝",
  "agentInstall.statusInstalled": "已安裝",
  "agentInstall.statusManaged": "已由 VelaTerm 安裝",
  "agentInstall.statusCustom": "自訂路徑",
  "agentInstall.statusBroken": "無法啟動",
  "agentInstall.reinstall": "重新安裝",
  "agentInstall.removeManaged": "移除",
  "agentInstall.managedReadyDesc": (label: string) =>
    `VelaTerm 已完成 ${label} 的下載與驗證。重新啟動本會話即可開始使用。`,
  "agentInstall.errNetwork":
    "無法下載安裝套件，請檢查網路連線後再試一次。",
  "agentInstall.errChecksum": "安裝套件完整性驗證未通過，請再試一次。",
  "agentInstall.errCorrupt": "安裝套件無法解壓縮，請再試一次。",
  "agentInstall.errBroken":
    "安裝已完成，但執行檔無法啟動。請嘗試重新安裝或參閱官方文件。",
  "agentInstall.errNodeMissing":
    "安裝此智慧體需要先安裝 Node.js 與 npm，請安裝後再試一次。",
  "agentInstall.errIo":
    "無法將安裝檔案寫入磁碟，請檢查可用空間與權限。",
  "agentInstall.errFailed":
    "安裝未能完成，請再試一次或在終端機中執行下方指令。",
  "agentInstall.errUnsupported": "目前系統不支援自動安裝此智慧體。",
  "agentInstall.errBusy":
    "此智慧體的另一項安裝作業尚未結束，請稍候再試。",
  "agentInstall.errRemoveFailed":
    "無法移除已安裝的檔案，請關閉執行中的會話後再試一次。",
  "agentInstall.errInUse": (label: string) =>
    `請先關閉正在執行的 ${label} 會話，再移除此安裝版本。`,
  "agentInstall.errDiskFull": (mb: string) =>
    `磁碟可用空間不足（至少需要 ${mb} MB）。請釋放空間後重試。`,
  "agentInstall.outdatedTitle": (label: string) => `${label} 版本過舊，需要更新`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `目前已安裝的 ${label}（v${current}）低於會話視圖所需的最低相容版本（v${minimum}）。`,
  "agentInstall.updateNow": "立即更新",
  "agentInstall.updateAvailable": "更新",
  "agentInstall.statusOutdated": "需要更新",
  "agentInstall.catalogInstalled": (count: number) => `已安裝（${count}）`,
  "agentInstall.catalogAvailable": (count: number) => `可安裝（${count}）`,
  "agentInstall.catalogRefresh": "重新整理",
  "agentInstall.catalogRefreshing": "正在重新整理…",
  "agentInstall.catalogConfigure": "設定",
  "agentInstall.catalogHideConfig": "完成",
  "agentInstall.autoUpdateLabel": "自動更新由 VelaTerm 安裝的智慧體",
  "agentInstall.autoUpdateHint":
    "在使用由 VelaTerm 託管的智慧體時於背景靜默下載新版本，不會中斷目前正在執行的會話。",
  "search.placeholder": "在終端機中搜尋", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "所見即所得", // WYSIWYG
  "doc.visual": "所見即所得",
  "doc.source": "原始碼模式",
  "doc.compare": "對照模式",
  "doc.editorLoadFailed": "Markdown 編輯器載入失敗。",
  "doc.imageOnly": "此處只能插入圖片檔案。",
  "doc.searchPlaceholder": "尋找", // Find
  "doc.searchReplacePlaceholder": "取代", // Replace
  "doc.searchReplace": "取代", // Replace
  "doc.searchReplaceAll": "全部", // All
  "doc.searchNoMatch": "無相符", // No results
  "doc.searchCaseSensitive": "區分大小寫", // Match case
  "doc.searchToggleReplace": "切換取代", // Toggle replace
  "doc.fileTree": "目錄樹", // File tree
  "doc.treeUp": "上層目錄", // Parent folder
  "doc.sidebar": "側欄", // Sidebar
  "doc.unsaved": "未儲存", // Unsaved
  "doc.saveAsTitle": "另存新檔", // Save As
  "doc.saveAsName": "檔案名稱", // File name
  "doc.outline": "大綱", // Outline
  "doc.outlineEmpty": "沒有標題", // No headings
  "doc.saving": "儲存中…", // Saving…
  "doc.overwriteConfirm": "已存在同名檔案，點「覆蓋」替換原檔案。", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "儲存", // Save
  "doc.externalChanged": "檔案已在磁碟上被修改（你有未儲存的本地修改）。", // The file was modified on disk…
  "doc.reloadDiscard": "重新載入（捨棄我的修改）", // Reload (discard my changes)
  "doc.externalChangedClean": "檔案已在磁碟上被修改。", // The file was modified on disk.
  "doc.reload": "重新載入", // Reload
  "doc.ignore": "忽略", // Ignore
  "doc.loadingFile": (title) => `正在載入 ${title}…`, // Loading {title}…
  "doc.closeTitle": "關閉文件", // Close Document
  "doc.unsavedBody": (title) => `「${title}」有未儲存的修改。`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "儲存並關閉", // Save & Close
  "doc.closeNoSave": "不儲存關閉", // Close Without Saving
  "doc.conflictTitle": "儲存衝突", // Save Conflict
  "doc.conflictBody": "磁碟上的檔案已被外部修改，仍要用目前內容覆蓋嗎？", // The file on disk was modified externally…
  "doc.overwrite": "覆蓋", // Overwrite
  "doc.saveFailed": (err) => `儲存失敗：${err}`, // Save failed: {err}
  "doc.closeTab": "關閉分頁", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `唯讀：僅顯示前 10 MB（共 ${size}）。已停用儲存，以免覆蓋檔案其餘部分。`,
  "doc.imgLoading": (title, size) => `正在載入 ${title}（${size}）…`, // Loading {title} ({size})…
  "doc.imgBeingWritten": "檔案正在寫入，待寫入穩定後將自動重新載入。", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed": "無法顯示該圖片（格式不支援或檔案已損壞）。", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "適應視窗", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed": "無法載入此媒體檔案，檔案可能已被移動或刪除。", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed": "無法在 VelaTerm 中播放此媒體檔案（格式或編碼不支援）。", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview": "暫不支援在 VelaTerm 中預覽此類型檔案。", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "匯出 PDF", // Export PDF
  "doc.diagramError": "圖表語法錯誤", // Diagram error
  "doc.frontMatter": "YAML 前言", // Front matter
  "doc.focusMode": "專注模式", // Focus Mode
  "doc.typewriterMode": "打字機模式", // Typewriter Mode
  "doc.statsLabel": "文件統計", // Document statistics
  "doc.statWords": (_n: number, count: string) => `${count} 字`, // N words
  "doc.statCharacters": (_n: number, count: string) => `${count} 個字元`, // N characters
  "doc.statLines": (_n: number, count: string) => `${count} 行`, // N lines
  "doc.statMinutes": (_n: number, count: string) => `閱讀約 ${count} 分鐘`, // N min read

  // ── Right information panel ──
  "panel.noSession": "未選擇會話", // No session selected
  "panel.collapseSection": "收合此區段", // Collapse section
  "panel.expandSection": "展開此區段", // Collapse section
  "panel.openInEditor": "在編輯器中開啟", // Open in Editor
  "panel.openInEditorTooltip": "在中欄文件編輯器中開啟（同 view 命令）", // Open in the document editor…
  "panel.preview": "預覽", // Preview
  "panel.cantRead": "（無法讀取該檔案）", // (cannot read this file)
  "panel.binary": "（二進位檔案，不預覽）", // (binary file, no preview)
  "panel.truncated": "\n…（內容過長已截斷）", // …(content truncated)
  "panel.showHidden": "顯示隱藏檔案", // Show hidden files
  "panel.hideHidden": "不顯示隱藏檔案", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "新增檔案", // New File
  "files.newFolder": "新增資料夾", // New Folder
  "files.addFolder": "將資料夾加入工作區", // Add Folder to Workspace
  "files.addFolderConfirm": "加入資料夾", // Add Folder
  "files.removeFolder": "從工作區移除資料夾", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "此資料夾已在檔案樹中開啟。", // This folder is already open in the file tree.
  "files.folderMissing": "不存在", // Missing
  "files.nameLabel": "名稱", // Name
  "files.newTooltip": "新增檔案或資料夾", // New file or folder
  "files.openInTerminal": "在終端機中開啟", // Open in Terminal
  "files.collapseAll": "全部收合", // Collapse All
  "files.openInBrowser": "在檔案瀏覽器中開啟",
  "files.revealInFinder": "在檔案管理器中顯示", // Show in File Manager
  "files.copyPath": "複製路徑", // Copy Path
  "files.copyRelPath": "複製相對路徑", // Copy Relative Path
  "files.filterPlaceholder": "篩選檔案…", // Filter files
  "files.filterTruncated": "僅顯示前段符合項目，請繼續輸入以縮小範圍。",
  "files.dblClickOpen": "雙擊開啟", // Double-click to open
  "files.deleteConfirm": (name) => `確定刪除「${name}」？此操作無法復原。`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) => `確定刪除這 ${count} 個項目？此操作無法復原。`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "項目已存在", // Item already exists
  "files.pasteConflictBody": (name) => `目標資料夾中已存在名為「${name}」的項目。`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `第 ${current} / ${total} 項`, // {current} of {total}
  "files.pasteConflictApplyAll": "套用至所有剩餘衝突", // Apply to all remaining conflicts
  "files.pasteReplace": "取代", // Replace
  "files.pasteSkip": "略過", // Skip
  "files.pasteKeepBoth": "保留兩者", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "傳輸", // Transfers
  "transfer.download": "下載", // Download
  "transfer.upload": "上傳檔案…", // Upload Files…
  "transfer.uploadTooltip": "把檔案上傳到這個目錄", // Upload files to this folder
  "transfer.clear": "清空", // Clear
  "transfer.cancelled": "已取消", // Cancelled
  "transfer.failed": "失敗", // Failed
  "transfer.stalled": "正在重新連線…", // Reconnecting…
  "transfer.downloading": "正在下載…", // Downloading…
  "transfer.savedToDownloads": "已儲存至下載資料夾", // Saved to Downloads
  "transfer.foldersUnsupported": "資料夾傳不了。", // Folders can't be uploaded.
  "drop.browserFilesHint": "在瀏覽器中，這裡只能拖入圖片。其他檔案請先上傳到專案中。", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "在瀏覽器中，這裡只能貼上圖片。其他檔案請先上傳到專案中。", // In the browser, only images can be pasted here. To use other files, upload them to the project first.
  "files.copyFailed": "部分檔案未能複製。請確認這些檔案仍然存在，並且你有權限寫入這個目錄。", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "部分項目未能貼上。請確認來源項目仍然存在，並且您有權限寫入目標資料夾。", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) => `${n} 會話`, // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `點擊在左欄只看「${label}」會話（再點取消）`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `背景 ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `背景保活的分頁數（上限 ${max}，超限時自動結束最早的不活躍分頁）`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) => `已結束背景分頁：${name}（超出保活上限）`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) => `瀏覽器遠端存取已啟用：${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "權限：詢問", // Perms: Ask
  "statusbar.permSkip": "權限：跳過", // Perms: Skip
  "statusbar.notifyOn": "通知：開", // Notify: On
  "statusbar.notifyOff": "通知：關", // Notify: Off
  "statusbar.zoomGroup": "介面縮放",
  "statusbar.zoomOut": "縮小",
  "statusbar.zoomIn": "放大",
  "statusbar.zoomEdit": "介面縮放 · 點擊輸入縮放比例（80–200%）",
  "statusbar.zoomInput": "介面縮放比例，80 到 200",
  "statusbar.permTooltip": "本會話權限模式 · 點擊切換（僅影響本會話）", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "本會話權限", // This session's permissions
  "statusbar.permOptAsk": "逐步詢問（預設）", // Ask each time (default)
  "statusbar.permScopeHint":
    "僅對當前會話生效。全域性設定，請前往「設定 ▸ 智慧體」中調整。", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "權限已變更，需重啟本會話才生效。重啟會接續目前對話，但會中斷進行中的任務。現在重啟？", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "立即重啟", // Restart now
  "statusbar.permRestartLater": "稍後", // Later
  "statusbar.permScopeTitle": "套用到？", // Apply to?
  "statusbar.permScopeSession": "僅目前會話", // This session only
  "statusbar.permScopeGlobal": "全域預設", // Global default
  "statusbar.permScopeGlobalHint":
    "本會話立即採用，並設為日後新建同類會話的預設（與設定同步）。", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ 處理中…", // ⏳ Working…
  "notify.asking": "❓ 需要你確認", // ❓ Needs your confirmation
  "notify.waiting": "✅ 已回覆", // ✅ Replied
  "store.subtask": "子任務", // Subtask
  "store.splitPane": "分割", // Split
  "export.failedTitle": "匯出會話失敗", // Failed to export session
  "export.contextSuffix": "上下文", // context

  // ── Error panel ──
  "err.renderTitle": "介面渲染出錯", // Rendering Error
  "err.renderDesc": "遇到了未預期的錯誤，以下資訊可幫助定位問題。", // An unexpected error occurred…
  "err.reload": "重新載入", // Reload
  "err.uncaughtTitle": "發生未捕獲的錯誤", // Uncaught Error
  "err.uncaughtDesc": "以下資訊可幫助定位問題。", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser": "瀏覽器端暫不支援封存回放", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) => `圖片上傳失敗 (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "顯示",
  "login.hidePassword": "隱藏",
  "login.passwordSaveFailed": "已連線，但無法將密碼儲存至手機，請重試。",
  "login.connecting": "連線中…", // Connecting…
  "login.remoteAccess": "遠端存取", // Remote Access
  "login.desc": "輸入存取密碼以連線到該終端機。", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "存取密碼", // Access password
  "login.connect": "連線", // Connect
  "login.wrongPassword": "密碼錯誤", // Wrong password
  "login.rateLimited": "嘗試次數過多，請稍候一分鐘後再試。", // Too many attempts. Please wait a minute and try again.
  "login.failed": "登入失敗，請重試", // Login failed, please try again
  "login.pairingRequired":
    "此服務要求使用配對連結存取。請用桌面端「遠端存取」產生的配對連結開啟。", // This server requires a pairing link
  "login.authFailed":
    "認證失敗。請確認存取密碼；若配對連結已重新產生，請改用新連結。", // Authentication failed, check password or use a new pairing link
  "dir.title": "選擇專案目錄", // Choose Project Directory
  "dir.up": "上一層", // Up one level
  "dir.newFolder": "新增資料夾", // New Folder
  "dir.newFolderPlaceholder": "資料夾名稱", // Folder name
  "dir.empty": "（空目錄）", // (empty folder)
  "dir.noMatch": "沒有符合的項目", // No matching items
  "dir.showHidden": "顯示隱藏項目", // Show hidden items
  "dir.importing": "匯入中…", // Importing…
  "dir.choose": "選擇", // Choose
  "dir.back": "返回", // Back
  "dir.forward": "前進", // Forward
  "dir.editPath": "輸入路徑", // Type a Path
  "dir.pathLabel": "資料夾路徑", // Folder path
  "dir.filter": "篩選", // Filter
  "dir.places": "常用位置", // Places
  "dir.sectionLocations": "位置", // Locations
  "dir.sectionDrives": "本機", // This PC
  "dir.sectionProjects": "專案", // Projects
  "dir.sectionRecent": "最近使用", // Recent
  "dir.placeHome": "主資料夾", // Home
  "dir.placeComputer": "電腦", // Computer
  "dir.placeFileSystem": "檔案系統", // File System
  "dir.cantOpen": "無法開啟此資料夾。", // This folder cannot be opened.
  "dir.backTo": (path: string) => `返回 ${path}`, // Back to ${path}
  "dir.goHome": "前往主資料夾", // Go to Home
  "dir.folder": "資料夾", // Folder
  "location.label": "位置", // Location
  "location.browse": "瀏覽…", // Browse…
  "location.pickerTitle": "選擇位置", // Choose Location
  "location.ready": "將在此處建立新資料夾。", // A new folder will be created here.
  "location.checking": "正在檢查…", // Checking…
  "location.missing": (path: string) => `${path} 不存在或無法開啟。`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "請輸入完整路徑。", // Enter a full path.
  "location.exists": "已有同名的檔案或資料夾。", // A file or folder with this name already exists.
  "dir.go": "前往", // Go
  "dir.pathPending": "按 Enter 或點選「前往」開啟此路徑。", // Press Enter or Go to open this path.
  "dir.selectedFolder": "已選資料夾", // Selected folder
  "dir.openFolder": "開啟資料夾", // Open Folder
  "location.local": "本機", // Local
  "location.server": "伺服器", // Server
  "location.host": "未知主機", // Unknown host
  "location.unknownOs": "未知系統", // Unknown system
  "location.hostUnavailable": "無法取得主機資訊。", // Host information is unavailable.
  "location.invalidName": "無法使用此名稱。", // This name cannot be used.
  "location.validationFailed": "無法檢查此位置。", // This location could not be checked.
  "location.enterTarget": "請輸入位置和名稱。", // Enter a location and a name.
  "location.createTo": "建立於", // Create at
  "clone.destination": "複製到", // Clone to
  "clone.ready": "可以複製", // Ready to clone
  "clone.defaultBranch": "預設分支", // Default branch
  "createProject.createdRetry": "資料夾已建立，但專案匯入失敗。", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "重新匯入", // Retry Import
  "doc.saveTo": "儲存至", // Save to
  "doc.saveAsReopen": "請從文件重新開啟「另存新檔」以儲存。", // Open Save As again from the document to save it.
  "clone.cancelClone": "取消複製", // Cancel Clone
  "conn.reconnecting": "連線已中斷，正在嘗試重新連線…", // Connection lost, reconnecting…
  "conn.reconnectNow": "立即重新連線", // Reconnect now
  "conn.retrying": "正在重新連線…", // Reconnecting…
  "conn.sshReconnecting": "SSH 連線已中斷，正在重建通道…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown": "SSH 連線已中斷，點擊「立即重新連線」再試一次", // SSH link is down — press Reconnect now to try again
  "reqerr.title": "請求失敗", // Request failed
  "reqerr.dismiss": "關閉", // Dismiss
  // ── Error log panel (hidden debug entry) ──
  "errlog.title": "錯誤日誌",
  "errlog.empty": "尚無記錄的錯誤。",
  "errlog.copyAll": "全部複製",
  "errlog.clear": "清空",
  "errlog.close": "關閉",

  // ── Mobile ──
  "agentPicker.title": "建立智慧代理工作階段",
  "agentPicker.search": "搜尋智慧代理與預設",
  "agentPicker.sibling": "同層級",
  "agentPicker.child": "子工作階段",
  "agentPicker.targetSibling": (session: string, location: string) => `在 ${location} 中建立與「${session}」同層級的工作階段。`,
  "agentPicker.targetChild": (session: string, location: string) => `在 ${location} 的「${session}」下建立子工作階段。`,
  "agentPicker.targetProject": (project: string) => `在 ${project} 中建立工作階段。`,
  "agentPicker.noProject": "請選取或開啟專案，再建立智慧代理工作階段。",
  "agentPicker.selectProject": "選取專案",
  "agentPicker.recent": "上次使用",
  "agentPicker.noResults": (query: string) => `找不到符合「${query}」的智慧代理或預設。`,
  "agentPicker.loadFailed": "無法載入智慧代理與預設，請重試。",
  "agentPicker.placementHint": "在搜尋欄中按 Tab 切換層級、↑/↓ 選取、Enter 建立；按 Esc 關閉。",
  "agentPicker.invalidTarget": "所選群組或父工作階段已無法使用，請重新選取專案。",
  "agentPicker.creating": "正在建立…",
  "mobile.backConnections": "返回連線清單",
  "mobile.loadSlow": "載入時間比預期長，可重試或返回連線清單。",
  "mobile.connectionUnavailable": "連線暫時無法使用",
  "mobile.pushTitle": "工作通知",
  "mobile.pushHint": "通知會顯示工作階段名稱和簡短回覆摘要，支援前景、背景及鎖定畫面提醒。velaterm.com 和推播服務會接收這些文字，不會接收連線密碼或 SSH 私密金鑰。",
  "mobile.pushEnable": "開啟通知",
  "mobile.pushDisable": "關閉通知",
  "mobile.pushTest": "傳送測試通知",
  "mobile.pushTestSent": "測試通知已加入佇列，請查看系統通知中心。",
  "mobile.pushDisabled": "背景通知未開啟。",
  "mobile.pushEnabled": "背景通知已開啟。",
  "mobile.pushNotConfigured": "此版本尚未設定推播管道。",
  "mobile.pushDenied": "請在系統設定中允許通知。",
  "mobile.pushRegistrationFailed": "裝置註冊失敗，請重試。",
  "mobile.pushRelayUnavailable": "通知轉送服務暫時無法使用，請重試。",
  "mobile.pushHostUnavailable": "遠端尚未啟用背景通知，請更新遠端並重新連線。",
  "mobile.pushDisclosure": "背景通知使用個推和裝置製造商的推播服務。為了傳送通知，這些服務會處理裝置識別碼、網路資訊、工作階段名稱和簡短回覆摘要，不會接收連線密碼或 SSH 私密金鑰。",
  "mobile.pushConnectHint": "開啟後，請分別開啟需要接收提醒的連線，完成通知訂閱。",
  "mobile.pushTarget": "接收測試通知的連線",
  "mobile.copyConnection": "複製並編輯",
  "mobile.copyConnectionHint": "以此連線為基礎修改設定，安全沿用已儲存的認證資訊。原連線保持不變；設定完全相同時，沿用現有連線。",
  "mobile.copyConnectionReused": "此設定已儲存，已保留現有連線。",
  "mobile.inputOptions": "輸入選項",
  "mobile.connections": "連線管理",
  "mobile.more": "更多操作",
  "mobile.empty1": "尚無工作階段。", // No sessions.
  "mobile.noMatch": "沒有符合的工作階段", // No matching sessions
  "mobile.empty2": "在桌面應用程式或電腦瀏覽器中建立工作階段後，此處會自動顯示。", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ 返回", // ‹ Back
  "mobile.selCopy": "複製", // Copy
  "mobile.selCancel": "取消", // Cancel
  "mobile.compose": "撰寫訊息",
  "mobile.composePlaceholder": "輸入要送出到終端機的內容",
  "mobile.showTranscript": "記錄",
  "mobile.showTerminal": "終端機",
  "mobile.newSession": "新增工作階段",
  "mobile.newTerminal": "新增終端機",
  "mobile.directInput": "直接鍵盤輸入",
  "mobile.workspaceTools": "工作區",
  "mobile.filesTab": "檔案",
  "mobile.gitTab": "版本控制",
  "mobile.infoTab": "詳細資訊",
  "mobile.switchServer": "連線清單",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "正在透過 SSH 連線…", // Connecting over SSH…
  "mobile.phaseConfirming": "請確認主機指紋", // Confirm the host fingerprint
  "mobile.phasePreparing": "正在檢查或準備遠端服務…", // Checking or preparing the remote service…
  "mobile.phaseForwarding": "正在建立 SSH 通道…", // Opening the SSH tunnel…
  "mobile.phaseReady": "已連線", // Connected
  "mobile.phaseDisconnected": "連線已中斷", // Disconnected
  "mobile.phaseError": "連線失敗", // Connection failed
  "mobile.accountAndLogin": "帳戶與登入", // Account and sign-in
  "mobile.connectionService": "連線服務無法使用", // Connection service unavailable
  "mobile.nativeOnly": "連線功能僅限 iOS 或 Android 應用程式使用，瀏覽器僅支援預覽介面。", // Connecting is only available in the iOS or Android app. The browser is only for previewing the interface.
  "mobile.managedRemotely": "專案與工作階段由遠端服務管理。", // Projects and sessions are managed by the remote service.
  "mobile.buildInfo": (version: string, time: string) => `應用程式 v${version} · 建置時間 ${time}`,
  "mobile.myDevices": "我的裝置", // My devices
  "mobile.account": "帳戶", // Account
  "mobile.signedInHint": "已登入，可查看此帳戶下裝置共用的工作空間、專案和工作階段。", // Signed in. You can view the workspaces, projects, and sessions shared by devices on this account.
  "mobile.manageAccount": "管理帳戶", // Manage account
  "mobile.signOut": "登出", // Sign out
  "mobile.viewMyDevices": "查看我的裝置", // View my devices
  "mobile.noDevices": "尚無裝置登入此帳戶。", // No devices are signed in to this account yet.
  "mobile.online": "線上", // Online
  "mobile.offline": "離線", // Offline
  "mobile.deviceNotSharing": "此裝置尚未共用內容。", // The device is not sharing anything yet.
  "mobile.scopeMachine": "整個工作空間", // Entire workspace
  "mobile.scopeProject": "專案", // Project
  "mobile.scopeSession": "工作階段", // Session
  "mobile.sharingNotReady": "共用內容尚未就緒，請在該裝置上檢查共用設定。", // Shared content is not ready yet. Check the sharing settings on that device.
  "mobile.deviceOffline": "裝置已離線，請在該裝置上開啟 VelaTerm 並保持網路連線。", // The device is offline. Open VelaTerm on that device and keep it connected to the network.
  "mobile.viewShared": "查看共用內容 →", // View shared content →
  "mobile.devicesUnavailable": "無法取得裝置清單，請重試。", // Could not load the device list. Please try again.
  "mobile.accountUnavailable": "無法取得帳戶狀態，請檢查網路連線後重試。", // Could not load the account status. Check your network and try again.
  "mobile.signInTitle": "登入 VelaTerm", // Sign in to VelaTerm
  "mobile.signInHint": "使用電子郵件和密碼或第三方帳戶登入，查看你的裝置和共用內容。", // Sign in with your email and password or a third-party account to see your devices and shared content.
  "mobile.signIn": "登入", // Sign in
  "mobile.checkSignIn": "檢查登入狀態", // Check sign-in status
  "mobile.waitingSignIn": "正在等待登入確認…", // Waiting for sign-in confirmation…
  "mobile.workspaceTitle": "你的工作空間", // Your workspace
  "mobile.workspaceHint": "連線至遠端主機，繼續工作。", // Connect to a remote host and pick up where you left off.
  "mobile.newSsh": "＋ SSH 連線", // + SSH connection
  "mobile.newUrl": "＋ URL 連線", // + URL connection
  "mobile.scanToConnect": "掃碼連線", // Scan QR code to connect
  "mobile.noConnections": "尚未儲存連線。可新增 SSH 或 URL 連線，或開啟「我的裝置」查看同帳戶裝置共用的內容。", // No saved connections yet. Add an SSH or URL connection, or open My devices to see content shared by devices on your account.
  "mobile.tapToConnect": "點選連線 →", // Tap to connect →
  "mobile.webPasswordSaved": "服務存取密碼已儲存", // Access password saved
  "mobile.deleteConnectionTitle": "刪除連線", // Delete connection
  "mobile.deleteConnectionConfirm": (name: string) => `刪除「${name}」及其儲存的認證資訊？遠端專案不會被刪除。`,
  "mobile.connectionMissing": "連線不存在", // Connection not found
  "mobile.editConnection": "編輯連線", // Edit connection
  "mobile.addSshHost": "新增 SSH 連線", // Add SSH connection
  "mobile.addUrlConnection": "新增 URL 連線", // Add URL connection
  "mobile.connectionName": "連線名稱", // Connection name
  "mobile.serviceUrl": "服務位址", // Service address
  "mobile.scanToFill": "掃碼填寫", // Fill in from QR code
  "mobile.openingCamera": "正在開啟相機…", // Opening the camera…
  "mobile.scanCancelled": "已取消掃碼", // Scan cancelled
  "mobile.scanDone": "已辨識服務位址，請確認後儲存並連線。", // Service address detected. Check it, then save and connect.
  "mobile.scanNativeOnly": "掃碼功能僅限 iOS 或 Android 應用程式使用。", // QR scanning is only available in the iOS or Android app.
  "mobile.webPasswordOptional": "服務存取密碼（選填）", // Access password (optional)
  "mobile.keepPassword": "留空保留目前的密碼", // Leave empty to keep the current password
  "mobile.webPasswordLater": "也可在連線後輸入", // You can also enter it after connecting
  "mobile.webPasswordSavedHint": "服務存取密碼已儲存，重新連線時會自動使用。留空不會清除已儲存的密碼。", // The access password is saved and used automatically when you reconnect. Leaving the field empty keeps the saved password.
  "mobile.webPasswordStorageHint": "密碼儲存在手機的安全儲存空間中，也可在連線後輸入密碼時選擇記住密碼。", // The password is kept in the phone’s secure storage. You can also choose to remember it when you enter it after connecting.
  "mobile.sshHost": "SSH 主機", // SSH host
  "mobile.sshHostPlaceholder": "主機名稱或 IP 位址", // Hostname or IP address
  "mobile.sshPort": "SSH 連接埠", // SSH port
  "mobile.username": "使用者名稱", // Username
  "mobile.authMethod": "驗證方式", // Authentication
  "mobile.authPassword": "密碼", // Password
  "mobile.authKeyAndroid": "私密金鑰（OpenSSH Ed25519 / RSA）", // Private key (OpenSSH Ed25519 / RSA)
  "mobile.authKey": "私密金鑰（OpenSSH Ed25519）", // Private key (OpenSSH Ed25519)
  "mobile.sshPassword": "SSH 密碼", // SSH password
  "mobile.privateKey": "私密金鑰", // Private key
  "mobile.keepPrivateKey": "留空保留已儲存的私密金鑰", // Leave empty to keep the saved private key
  "mobile.pastePrivateKey": "貼上 OpenSSH 私密金鑰", // Paste an OpenSSH private key
  "mobile.passphraseOptional": "私密金鑰通關密語（選填）", // Key passphrase (optional)
  "mobile.keepPassphrase": "留空保留目前的通關密語", // Leave empty to keep the current passphrase
  "mobile.sshSecretSavedHint": "SSH 認證資訊已儲存在手機的安全儲存空間中，編輯時留空即可保留。", // SSH credentials are kept in the phone’s secure storage. Leave the fields empty while editing to keep them.
  "mobile.remoteService": "遠端服務", // Remote service
  "mobile.serviceAuto": "自動尋找 VelaTerm 服務", // Find the VelaTerm service automatically
  "mobile.serviceManual": "指定既有服務連接埠", // Use an existing service port
  "mobile.remotePort": "遠端回送 HTTP 服務連接埠", // Remote loopback HTTP port
  "mobile.webPasswordAutoHint": "服務存取密碼已儲存，重新連線時會自動使用。", // The access password is saved and used automatically when you reconnect.
  "mobile.prepareService": "沒有可用服務時，下載並啟動 VelaTerm 服務", // Download and start the VelaTerm service when none is available
  "mobile.prepareServiceHint": "自動準備會在遠端主機的 ~/.velaterm/ 中寫入經過簽章驗證的程式、設定和日誌，並讓服務持續執行。此程序需要 Python 3 和支援 Ed25519 的 OpenSSL；重複使用既有服務或指定其連接埠不需要這些工具。", // Automatic preparation writes a signature-verified binary, configuration, and logs to ~/.velaterm/ on the remote host and keeps the service running. It needs Python 3 and an OpenSSL with Ed25519 support; reusing an existing service or specifying its port does not.
  "mobile.saveConnection": "儲存連線", // Save connection
  "mobile.saveAndConnect": "儲存並連線", // Save and connect
  "mobile.loginOpening": "正在瀏覽器中開啟登入頁面…", // Opening the sign-in page in your browser…
  "mobile.loginFinishInBrowser": "請在瀏覽器視窗中完成登入，然後返回應用程式。", // Complete the sign-in in the browser window, then return to the app.
  "mobile.loginChecking": "正在檢查登入狀態…", // Checking sign-in status…
  "mobile.loginSuccess": "登入成功。", // Signed in.
  "mobile.loginWaiting": "正在等待登入確認。完成後將自動更新帳戶和裝置清單。", // Waiting for sign-in confirmation. Your account and device list update automatically once sign-in completes.
  "mobile.loginExpired": "登入請求已過期，請重新登入。", // The sign-in request has expired. Please sign in again.
  "mobile.loginRetrying": "暫時無法連線至帳戶服務，正在重試。無需重新登入。", // The account service is temporarily unreachable. Retrying. You do not need to sign in again.

  // ── Other shared components ──
  "splitter.dragToResize": "拖曳調整大小", // Drag to resize
  "transport.wsDisconnected": "WebSocket 已斷線", // WebSocket disconnected
  "transport.wsConnectFailed": "WebSocket 連線失敗", // WebSocket connection failed
  "transport.cmdFailed": "命令失敗", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `遠端用戶端無法使用此命令：${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `遠端用戶端無法寫入此設定鍵：${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `遠端用戶端無法存取應用程式資料目錄中的檔案：${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe (built-in WYSIWYG editor UI) ──
  "crepe.placeholder": "輸入內文，或鍵入 / 開啟插入選單", // Type text, or press / for the insert menu
  "crepe.textGroup": "文字", // Text
  "crepe.paragraph": "內文", // Text
  "crepe.h1": "標題 1", // Heading 1
  "crepe.h2": "標題 2", // Heading 2
  "crepe.h3": "標題 3", // Heading 3
  "crepe.h4": "標題 4", // Heading 4
  "crepe.h5": "標題 5", // Heading 5
  "crepe.h6": "標題 6", // Heading 6
  "crepe.quote": "引用", // Quote
  "crepe.divider": "分隔線", // Divider
  "crepe.listGroup": "清單", // List
  "crepe.bulletList": "項目符號清單", // Bullet List
  "crepe.orderedList": "編號清單", // Ordered List
  "crepe.taskList": "工作清單", // Task List
  "crepe.advancedGroup": "插入", // Insert
  "crepe.image": "圖片", // Image
  "crepe.codeBlock": "程式碼區塊", // Code Block
  "crepe.table": "表格", // Table
  "crepe.math": "公式", // Math
  "crepe.linkPlaceholder": "貼上或輸入連結…", // Paste or type a link…
  "crepe.upload": "上傳", // Upload
  "crepe.uploadImage": "上傳圖片", // Upload Image
  "crepe.orPasteImageLink": "或貼上圖片連結", // or paste an image link
  "crepe.imageCaption": "圖片說明", // Image caption
  "crepe.confirm": "確認", // Confirm
  "crepe.searchLanguage": "搜尋語言", // Search language
  "crepe.noResult": "無符合結果", // No results
  "crepe.edit": "編輯", // Edit
  "crepe.collapse": "收合", // Collapse
  // ── Additional right and bottom bar entries ──
  "info.project": "專案", // Project
  "info.collection": "集合", // Collection
  "panel.sessionInfo": "會話資訊", // Session info
  "panel.gitTitle": "Git 狀態", // Git status
  "panel.gitProbing": "偵測中…", // Checking…
  "panel.gitNotRepo": "非 Git 倉庫", // Not a Git repository
  "panel.gitBranch": "分支", // Branch
  "panel.gitStaged": "暫存", // Staged
  "panel.gitUnstaged": "變更", // Changed
  "panel.gitUntracked": "未追蹤", // Untracked
  "bottombar.running": "執行中", // Running
  "bottombar.collapseTasks": "收合任務區", // Collapse tasks
  "bottombar.expandTasks": "展開任務區", // Expand tasks
  "bottombar.sound": "🔔 提示音", // 🔔 Sound
  "bottombar.muted": "🔕 靜音", // 🔕 Muted
  "bottombar.overview": "會話概覽", // Sessions overview
  "bottombar.noSessions": "尚無會話", // No sessions
  "doc.pdfFilter": "PDF 檔案", // PDF file
  // ── Automatic updates ──
  "updater.title": "檢查更新",
  "updater.upToDate": "目前已是最新版本。",
  "updater.failed": (err) => `檢查更新失敗：${err}`,
  "updater.available": "發現新版本",
  "updater.versionLine": (version, current) =>
    `版本 ${version} — 目前 ${current}`,
  "updater.noNotes": "此版本沒有提供更新說明。",
  "updater.updateNow": "立即更新",
  "updater.later": "稍後",
  "updater.skipVersion": "略過此版本",
  "updater.skipVersionHint":
    "不再提示這個版本。之後仍可從「檢查更新」手動安裝。",
  "updater.downloadingPct": (pct) => `正在下載… ${pct}%`,
  "updater.downloadingBytes": (mb) => `正在下載… ${mb} MB`,
  "updater.installing": "正在安裝…",
  "updater.installed": "更新已安裝，重新啟動後生效。",
  "updater.restartNow": "立即重新啟動",
  "updater.retry": "重試",
  "updater.downloadFailed": (err) => `更新失敗：${err}`,
  "updater.hide": "隱藏",
  "updater.hideHint": "在背景繼續下載，進度會留在狀態列。",
  "updater.downloadManually": "手動下載",
  "updater.downloadManuallyHint": "在瀏覽器中開啟下載頁面。",
  "updater.windowsNotice": "安裝期間 VelaTerm 會關閉，安裝完成後自動重新開啟。",
  "updater.portableNotice":
    "目前是可攜版，不會自動更新。請下載新版本，用它取代目前的資料夾；設定與會話都會保留。",
  "updater.installingWindows":
    "正在安裝… VelaTerm 即將關閉，安裝程式會完成更新並重新開啟它。",
  // The status-bar new-version segment belongs to automatic updates and stays here for centralized editing.
  "statusbar.updateAvailable": (version) => `更新 ${version}`,
  "statusbar.updateDownloading": (pct) => `正在更新… ${pct}%`,
  "statusbar.updateInstalling": "正在安裝…",
  "statusbar.updateReady": "重新啟動以完成更新",
  "statusbar.updateFailed": "更新失敗",
  "statusbar.updateTooltip": "點擊查看詳情",
  "statusbar.skillsAvailable": "安裝 Vela 技能",
  "skills.title": "安裝 Vela 技能",
  "skills.subtitle": "安裝後，Claude Code 和 Codex 可以在對話中使用以下 VelaTerm 功能，例如在 Claude Code 中輸入 /vspawn，在 Codex 中輸入 $vspawn。",
  "skills.vspawn": "建立子會話來處理任務。",
  "skills.vspawnTree": "建立使用獨立工作樹的子會話。",
  "skills.vopen": "在 VelaTerm 中開啟檔案或網頁。",
  "skills.vartifact": "將視覺成果做成即時 HTML 頁面，顯示在會話旁邊。", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "讀取其他會話的對話內容。",
  "skills.vask": "針對其他會話提問，並取得簡要回答。",
  "skills.vsearch": "搜尋所有會話的對話內容。",
  "skills.vstat": "查看哪些會話正在工作或等待輸入。",
  "skills.vtell": "傳送訊息給其他會話。",
  "skills.vkb": "查詢專案的 CodeGraph 和知識庫。",
  "skills.vapp": "讓智慧體操作 VelaTerm，每項操作都由你確認。",
  "skills.settingsHint": "之後也可以在「設定 > 進階」中安裝。",
  "skills.installFailed": (err) => `安裝失敗：${err}`,
  "skills.dontRemind": "不再提醒",
  "skills.later": "稍後",
  "skills.install": "安裝",
  "skills.installing": "正在安裝…",

  // ── 會話檢視（把智慧體會話讀成對話） ──
  "session.showConversation": "會話檢視",
  "session.showTerminal": "終端機檢視",
  "session.switchTitle": "切換檢視將重新啟動智慧體",
  "session.switchBody": "目前進行中的回合會中斷，對話內容不會遺失。",
  "session.switchBodyBackground": "智慧體啟動的背景工作可能會停止，工作結束時智慧體也不會收到通知。對話內容不會遺失。",
  "session.switchConfirm": "切換",
  "session.terminalViewHint": "點選這裡即可切換回終端機檢視。",
  "session.loading": "正在讀取對話…",
  "session.unavailable": "暫時無法讀取此會話的對話內容",
  "session.working": "處理中…",
  "session.thinking": "思考過程",
  "session.toolRunning": "進行中",
  "session.toolUnknown": "工具",
  "session.toolFailed": "執行失敗",
  "session.toolNoDetail": "沒有更多記錄",
  "session.showMore": (n: number) => `顯示其餘 ${n} 個字元`,
  "session.showLess": "收合",
  "session.composerHint": "傳訊息給智慧體 · Enter 送出，Shift+Enter 換行",
  "session.send": "送出",

  // ── 對話引擎（以協定方式驅動的會話） ──
  "chat.empty": "在下方輸入內容，開始對話。",
  "chat.interrupt": "停止",
  "chat.interruptTooltip": "停止 · Esc",
  "chat.allow": "允許",
  "chat.deny": "拒絕",
  "chat.permissionAsk": (tool: string) => `${tool} 請求執行`,
  "chat.exited": (code: number) => `智慧體已結束（代碼 ${code}）`,
  "chat.modeNextTurn": "下一輪生效",
  "chat.modePendingHint": (current: string, next: string) =>
    `目前權限：${current}；下一輪權限：${next}。目前回合繼續使用原權限。`,
  "chat.modeTooltip": "權限模式",
  "chat.collaborationModeTooltip": "協作模式",
  "chat.collaborationMode.default": "預設模式",
  "chat.collaborationMode.defaultHint": "直接推進，僅在需要你決定時提問",
  "chat.collaborationMode.plan": "計畫模式",
  "chat.collaborationMode.planHint": "先調查並制定計畫，可用互動卡片提問",
  "chat.moreOptions": "更多",
  "chat.modelTooltip": "模型",
  "chat.keepChoice": "設為預設",
  "chat.keepChoiceFor": (model) => `設為 ${model} 的預設`,
  "chat.followModelDefault": (agent: string) => `使用 ${agent} 預設設定`,
  "chat.followModelDefaultHint": "使用智慧體設定所決定的模型。",
  "chat.savedModelDefault": "應用程式預設",
  "chat.catalogWebsite": "網站模型目錄",
  "chat.catalogCache": "已快取的模型目錄",
  "chat.catalogBundled": "內建模型目錄",
  "chat.catalogChecked": (time: string) => `上次檢查：${time}`,
  "chat.catalogFailed": "更新失敗，仍可使用原有目錄。",
  "chat.catalogRefresh": "重新整理",
  "chat.modelsCliOutdated": "目前版本的 Claude Code 無法提供模型清單。更新 Claude Code 後即可查看所有可用模型。",
  "chat.modelsLoadFailed": "無法載入模型清單。",
  "chat.modelsEmpty": "目前沒有可用的模型。",
  "chat.modelDefault": "預設模型",
  "chat.mode.default": "每次詢問",
  "chat.mode.agentDefault": "智慧體預設",
  "chat.mode.acceptEdits": "自動接受變更",
  "chat.mode.plan": "計畫模式",
  "chat.permissionRestart.unconfirmed": "連線已中斷，目前無法確認權限是否切換成功。請重新連線後查看對話的目前權限。",
  "permission.stateUnavailable": "權限狀態無法取得",
  "permission.currentUnknown": "目前權限尚未確認",
  "permission.notRunning": "未執行",
  "permission.applied": "已生效",
  "permission.nextTurn": "下一則訊息生效",
  "permission.restart": "重新啟動工作階段後生效",
  "permission.nextStart": "下次啟動生效",
  "permission.defaultHint": "新建對話的預設權限。現有對話保留各自的權限設定。",
  "chat.permissionRestart.title": "重新啟動並啟用全部放行？",
  "chat.permissionRestart.body": "啟用全部放行需要重新啟動 Claude。重新啟動會中斷目前的回覆，聊天記錄會保留。切換成功後，將略過權限確認。",
  "chat.permissionRestart.confirm": "重新啟動並套用",
  "chat.permissionRestart.busy": "正在重新啟動…",
  "chat.permissionRestart.failed": (detail: string) => "權限切換失敗，已保留原權限模式。" + detail,
  "chat.permissionRestart.tasks": "請先處理或移除佇列中的訊息，並停止背景工作，再重新啟動。",
  "chat.permissionRestart.stale": "對話程序已變更，請重新選擇全部放行。",
  "chat.permissionRestart.noHistory": "目前尚無法接續此對話，請等待對話初始化後再試。",
  "chat.mode.bypassPermissions": "全部放行",
  "chat.mode.readOnly": "唯讀",
  "chat.mode.fullAccess": "完整存取",
  "chat.placeholder": "傳訊息給智慧體，可用 /命令、/技能 與 @檔案",
  "chat.command.clearDescription": "封存目前工作階段並開始全新對話",
  "chat.command.resumeDescription": "恢復目前目錄下的歷史 Claude 對話",
  "chat.resume.title": "恢復歷史 Claude 對話",
  "chat.resume.searchPlaceholder": "依標題或會話 ID 篩選…",
  "chat.resume.empty": "目前目錄下找不到可恢復的 Claude 歷史對話。",
  "chat.resume.current": "目前",
  "chat.resume.resuming": "恢復中…",
  "chat.command.renameDescription": "重新命名目前會話分頁",
  "chat.command.renameHint": "<新名稱>",
  "chat.command.renameEmpty": "請在 /rename 後輸入新的會話名稱。",
  "chat.command.colorDescription": "為目前會話分頁設定顏色（輸入 default 可恢復預設）",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "請選擇以下顏色之一：red、blue、green、yellow、purple、orange、pink、cyan 或 default。",
  "chat.command.rewindDescription": "從最近一則使用者訊息選擇要回復的內容",
  "chat.command.rewindUnavailable":
    "必須先有已完成的使用者訊息，且目前沒有進行中的回合、佇列訊息或權限要求，才能回復。",
  "chat.effortTooltip": "思考程度",
  "chat.effortDefault": "思考",
  "chat.effort.auto": "自動",
  "chat.effort.low": "低",
  "chat.effort.medium": "中",
  "chat.effort.high": "高",
  "chat.effort.xhigh": "很高",
  "chat.effort.max": "最高",
  "chat.effort.ultra": "極致",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "智慧體",
  "chat.effort.minimal": "最低",
  "chat.filterPlaceholder": "篩選",
  "chat.placeholderOpencode": "向智慧體傳送訊息，可使用 /命令 與 @檔案；以 ! 開頭可執行 Shell 命令",
  "chat.command.compactDescription": "摘要對話內容，釋放上下文空間",
  "chat.command.undoDescription": "復原最後一則訊息及其造成的檔案變更",
  "chat.command.redoDescription": "恢復上一次復原的內容",
  "chat.command.shareDescription": "建立分享連結",
  "chat.command.unshareDescription": "取消分享",
  "chat.mode.auto": "自動判斷",

  // ── 智慧體提出的問題，用表單作答 ──
  "chat.question.heading": "智慧體提出了一個問題",
  "chat.question.submit": "提交",
  "chat.question.next": "下一題",
  "chat.question.dismiss": "關閉",
  "chat.question.skip": "略過此題",
  "chat.question.answerPlaceholder": "輸入你的回答",
  "chat.question.otherPlaceholder": "其他回答",
  "chat.question.answeredHeading": (n: number) => `已回答 ${n} 個問題`,
  "chat.question.blankAnswer": "未填寫",

  // ── 等待核准的計畫 ──
  "chat.plan.heading": "計畫已就緒，等待核准",
  "chat.plan.tab": "計畫",
  "chat.plan.openTab": "在分頁中開啟",
  "chat.plan.implement": "核准並執行",
  "chat.plan.reject": "拒絕",

  "chat.delegatedPermission.fromExecutor": (name: string) => `執行會話「${name}」要求執行權限`,
  "chat.delegatedPermission.fromReviewer": (name: string) => `審核會話「${name}」要求執行權限`,
  "chat.delegatedPermission.openExecutor": "開啟執行會話",
  "chat.delegatedPermission.openReviewer": "開啟審核會話",
  "chat.delegatedPermission.ruleScope": (name: string) => `「一律允許」規則僅對會話「${name}」生效。`,
  "chat.orchestratedExecutorNotice":
    "此執行會話由指揮會話統一編排，請前往指揮會話下達指令或確認資訊。",
  "chat.goToPlanningSession": "前往指揮會話",
  "chat.unlockExecutorInput": "暫時解鎖輸入",
  "chat.orchestratedExecutorUnlockedHint":
    "已暫時解鎖輸入框供排障使用；正式編排指令請前往指揮會話傳送。",
  "chat.backToPlanningSession": "返回指揮會話",
  "chat.lockExecutorInput": "鎖定輸入",

  // ── 智慧體忙碌時排隊的訊息 ──
  "chat.placeholderBusy": "輸入訊息，本輪結束後將自動傳送",
  "chat.queueTooltip": (combo: string) => `本輪結束後傳送 · ${combo} 立即傳送`,
  "chat.queue.pending": "待傳送",
  "chat.queue.view": "檢視完整訊息",
  "chat.queue.edit": "編輯",
  "chat.queue.remove": "刪除",

  // ── 貼上或拖進輸入框的圖片 ──
  "chat.attach.remove": "移除這張圖片",
  "chat.attach.tooMany": (max: number) => `一則訊息最多可附帶 ${max} 張圖片`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name} 超過 ${mb} MB，未加入附件`,
  "chat.attach.unreadable": (name: string) => `無法讀取 ${name}`,
  // ── Shell mode: `!` runs a command in the session's shell ──
  "chat.findings.count": (n: number) => `發現 ${n} 個問題`,
  "chat.findings.none": "未發現問題",
  "chat.shell.title": "Shell 指令",
  "chat.shell.running": "執行中…",
  "chat.shell.cancel": "取消",
  "chat.shell.cancelled": "已取消",
  "chat.shell.exitCode": (code: number) => `結束代碼 ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "較早的輸出已截斷，僅保留最新部分。",
  "chat.shell.outputIncomplete": "部分輸出串流尚未關閉時，已停止擷取，輸出可能不完整。",
  "chat.shell.emptyCommand": "在 ! 後輸入要在 Shell 中執行的指令。",
  "chat.shell.noImages": "Shell 指令無法附加圖片。請移除附件，或將其作為訊息傳送。",
  "chat.shell.alreadyRunning": "此對話中仍有 Shell 指令正在執行。請取消該指令，或等待執行結束。",
  "chat.shell.unsupported": "Windows 不支援以 ! 執行 Shell 指令。",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "正在壓縮上下文…",
  "chat.compaction.manual": "上下文已壓縮",
  "chat.compaction.auto": "上下文已自動壓縮",
  "chat.compaction.from": (tokens: string) => `壓縮前 ${tokens} tokens`,
  "chat.wake.label": "背景工作已結束",
  // N steps
  "chat.subagent.steps": (n: number) => `${n} 步`,
  "chat.subagent.tokens": (tokens: string) => `${tokens} 個 token`,
  "chat.rewind.edit": "編輯",
  "chat.rewind.editSend": "確認並重新傳送",
  "chat.rewind.editConfirm": "刪除並重新傳送",
  "chat.rewind.editWarning": "原訊息及其後的所有訊息將永久刪除，接著從這裡傳送修改後的內容。已修改的檔案不會還原。",
  "chat.rewind.inactive": "對話程序尚未啟動，啟動後即可使用這些操作。",
  "chat.rewind.unsupported": "目前連線的 Agent 尚未提供此操作。",
  "chat.rewind.latestOnly": "目前連線的 Agent 只能從最新一則訊息回退。",
  "chat.rewind.appliesOnSend": "傳送下一則訊息時才會真正回退，在此之前對話和檔案都維持不變。",
  "chat.rewind.title": "從這裡回退",
  "chat.rewind.warning": "此操作無法復原。",
  "chat.rewind.conversation": "回退對話",
  "chat.rewind.files": "還原檔案",
  "chat.rewind.both": "回退對話並還原檔案",
  "chat.rewind.confirm.conversation": "刪除這則訊息及其之後的全部內容？",
  "chat.rewind.confirm.files": "將檔案還原到這則訊息之前的狀態？",
  "chat.rewind.confirm.both": "刪除這一回合，並還原它修改過的檔案？",
  "chat.rewind.unavailable": "這則訊息沒有對應的檔案檢查點。",
  "chat.rewind.previewing": "正在檢查檔案還原點…",
  "chat.rewind.cancel": "維持現狀",
  "chat.rewind.apply": "回退",
  "chat.rewind.applying": "正在回退…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `將變更 ${files} 個檔案：+${insertions} −${deletions}。此操作無法復原。`,
  // ── 權限卡上的「以後不用再問」按鈕，點一下就採納 ──
  "chat.suggest.modeSession": (mode: string) => `本次會話改為${mode}`,
  "chat.suggest.mode": (mode: string) => `改為${mode}`,
  "chat.suggest.allowSession": (rule: string) => `本次會話允許 ${rule}`,
  "chat.suggest.allowAlways": (rule: string) => `一律允許 ${rule}`,
  "chat.suggest.dirSession": (dirs: string) => `本次會話允許存取 ${dirs}`,
  "chat.suggest.dirAlways": (dirs: string) => `一律允許存取 ${dirs}`,
  // ── Codex：網路放行規則、插話、內建命令，以及速度與語氣控制項 ──
  "chat.suggest.networkAlways": (host: string) => `一律允許存取網路主機 ${host}`,
  "chat.steer": "插話",
  "chat.stopping": "正在停止目前回合…",
  "chat.stopped": "目前回合已停止",
  "chat.steerAccepted": "插話已傳送",
  "chat.steerTooltip": (combo: string) => `${combo} 加入目前回合`,
  "chat.command.reviewDescription": "審查程式碼並指出需要處理的問題",
  "chat.command.reviewHint": "[branch <分支名稱> | commit <提交編號> | 說明]",
  "chat.command.startTimeout": "智慧體未能及時開啟會話",
  "chat.serviceTierTooltip": "速度",
  "chat.serviceTier.default": "標準速度",
  "chat.personalityTooltip": "語氣",
  "chat.personality.default": "預設語氣",
  "chat.personality.none": "中性",
  "chat.personality.friendly": "友善",
  "chat.personality.pragmatic": "務實",
  // ── 長對話：連續的工具呼叫摺成一行，以及回到結尾的入口 ──
  "chat.toolRun.count": (n: number) => `${n} 個工具呼叫`,
  "chat.toolRun.tooltip": "逐一檢視",
  "chat.backToEnd": "回到最新訊息",
  "chat.turnFold.hide": "隱藏過程",
  "chat.turnFold.show": (n: number) => `顯示過程（${n} 步）`,
  "chat.turnFold.hideAll": "隱藏全部過程",
  "chat.turnFold.showAll": "顯示全部過程",
  "chat.elicitation.heading": (server: string) => `${server} 要求輸入`,
  "chat.elicitation.cancel": "取消",
  "chat.elicitation.decline": "拒絕",
  "chat.elicitation.submit": "送出",
  "chat.elicitation.done": "完成",
  "chat.elicitation.choose": "請選擇…",
  "chat.effort.off": "關閉",
  "chat.effort.offHint": "不進行延伸思考",
  "chat.fastMode.label": "快速",
  "chat.fastMode.on": "快速模式已開啟",
  "chat.fastMode.off": "快速模式已關閉",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "開啟",
  "chat.chrome.off": "關閉",
  "chat.chrome.tooltipOn": "Claude in Chrome 已開啟",
  "chat.chrome.tooltipOff": "Claude in Chrome 已關閉",
  "chat.auth.login": "登入",
  "chat.auth.logout": "登出",
  "chat.auth.confirmLogout": "確認登出",
  "chat.auth.logoutConfirm": (provider: string) => `確定登出目前主機上的 ${provider} 帳號嗎？這將清除共用的帳號憑證，並影響使用這些憑證的其他對話。對話紀錄會保留。`,
  "chat.auth.signingOut": "正在登出…",
  "chat.auth.signedOut": (provider: string) => `已登出 ${provider}，登入後可繼續目前的對話。`,
  "chat.auth.logoutFailed": "無法確認登出結果，請重試。",
  "chat.auth.wait": "請等待目前的任務結束後再切換帳號。",
  "chat.auth.title": (provider: string) => `${provider} 帳號`,
  "chat.auth.start": "重新登入",
  "chat.auth.required": (provider: string) => `${provider} 登入狀態已失效，請重新登入後繼續。`,
  "chat.auth.starting": "正在準備登入…",
  "chat.auth.pending": "請開啟授權頁面並輸入此驗證碼。登入完成後，此處會自動更新。",
  "chat.auth.success": "登入成功，可以傳送訊息繼續目前的對話。",
  "chat.auth.failed": "無法完成登入，請重試。請確認已在 ChatGPT 中啟用裝置碼驗證，且目前的 Codex CLI 支援此功能。",
  "chat.auth.canceled": "已取消登入，可隨時重試。",
  "chat.auth.scope": (provider: string) => `登入將更新目前主機使用的 ${provider} 帳號，共用這份憑證的其他對話也將使用該帳號。`,
  "chat.auth.canceling": "正在取消登入…",
  "chat.auth.submitting": "正在驗證授權碼…",
  "chat.auth.claude.pending": "開啟授權頁面並登入，然後將頁面顯示的完整授權碼貼到下方。",
  "chat.auth.claude.failed": "無法完成登入，請重試，並確認目前的 Claude CLI 支援帳號授權。",
  "chat.auth.claude.code": "授權碼",
  "chat.auth.claude.submit": "提交授權碼",
  "chat.auth.claude.invalidCode": "請貼上本次授權頁面提供的完整授權碼，包括 # 後面的內容。",
  "chat.auth.claude.externalAuth": "API 金鑰及其他已設定的驗證方式不會變更。",
  "chat.auth.antigravity.pending": "開啟授權頁面並使用 Google 帳號登入，然後將頁面提供的授權碼或完整回呼網址貼到下方。",
  "chat.auth.antigravity.failed": "無法完成登入，請重試，並確認目前的 Antigravity CLI 支援帳號授權。",
  "chat.auth.antigravity.code": "授權碼或回呼網址",
  "chat.auth.antigravity.invalidCode": "請貼上本次登入提供的授權碼或完整回呼網址，且不要包含空白字元。",
  "chat.auth.open": "開啟授權頁面",
  "chat.auth.zcode.required": "登入 ZCode 後才能使用目前的對話，請使用你的 Z.ai 或智譜 BigModel 帳號。",
  "chat.auth.zcode.pending": "請開啟授權頁面並同意授權。登入完成後，此處會自動更新。",
  "chat.auth.zcode.failed": "無法完成登入，請重試。",
  "chat.auth.zcode.zai": "使用 Z.ai 登入",
  "chat.auth.zcode.bigmodel": "使用智譜 BigModel 登入",
  "chat.auth.zcode.noPlan.zai": "ZCode 目前登入的是 Z.ai 帳號，但此帳號沒有可用的 GLM Coding Plan，或方案額度已用完。如果方案是在智譜 BigModel 購買的，請開啟「ZCode 帳號」選單，選擇「使用智譜 BigModel 登入」。",
  "chat.auth.zcode.noPlan.bigmodel": "ZCode 目前登入的是智譜 BigModel 帳號，但此帳號沒有可用的 GLM Coding Plan，或方案額度已用完。如果方案是在 Z.ai 購買的，請開啟「ZCode 帳號」選單，選擇「使用 Z.ai 登入」。",
  "chat.auth.zcode.noModels.zai": "ZCode 未能從目前的 Z.ai 登入中找到 GLM Coding Plan，因此沒有可用的模型。請開啟「ZCode 帳號」選單，選擇「使用 Z.ai 登入」重新登入；如果方案是在智譜 BigModel 購買的，請改選「使用智譜 BigModel 登入」。",
  "chat.auth.zcode.noModels.bigmodel": "ZCode 未能從目前的智譜 BigModel 登入中找到 GLM Coding Plan，因此沒有可用的模型。請開啟「ZCode 帳號」選單，選擇「使用智譜 BigModel 登入」重新登入；如果方案是在 Z.ai 購買的，請改選「使用 Z.ai 登入」。",
  "chat.resetCredits.label": (n: string) => `重設券：${n} 張`,
  "chat.resetCredits.title": "Codex 額度重設券",
  "chat.resetCredits.unknown": "暫時無法取得重設券數量。",
  "chat.resetCredits.confirm": "使用一張重設券，重設符合條件的 Codex 用量額度。此操作無法復原。",
  "chat.resetCredits.reset": "額度已重設。",
  "chat.resetCredits.alreadyRedeemed": "此請求先前已成功執行。",
  "chat.resetCredits.nothingToReset": "目前沒有符合重設條件的用量額度。",
  "chat.resetCredits.noCredit": "沒有可用的重設券。",
  "chat.resetCredits.error": "請求失敗或暫時無法取得最新餘額。請重新整理餘額，或重試尚未確認的重設請求。",
  "chat.resetCredits.busy": "處理中…",
  "chat.resetCredits.retry": "重試重設",
  "chat.resetCredits.use": "使用一張",
  "chat.resetCredits.refresh": "重新整理",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `上下文：已用 ${used}，上限 ${max} token（${pct}%）`,
  "chat.usage.cost": (usd: string) => `本次會話費用：$${usd}`,
  "chat.usage.rateLimited": (resets: string) => `已達到用量上限，${resets} 重設`,
  "chat.usage.rateWarning": (pct: number, resets: string) => `用量上限：已用 ${pct}%，${resets} 重設`,
  "chat.autoContinue.fiveHour": (time: string) => `已達到 5 小時用量上限，將於 ${time} 自動繼續任務。`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `已達到每週用量上限，將於 ${time} 自動繼續任務。`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `已達到用量上限，將於 ${time} 自動繼續任務。`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "已達到用量上限。無法取得重設時間，任務不會自動繼續。", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "再次達到用量上限，任務不再自動繼續。", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "任務未能自動繼續，傳送訊息即可繼續。", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "此操作將修改 Codex 使用者設定，影響使用該設定的其他工作階段。是否繼續？",
  "chat.mcp.tooltip": "MCP 伺服器",
  "chat.mcp.loading": "正在讀取伺服器清單…",
  "chat.mcp.backendUnsupported": "目前連線的 VelaTerm 後端不支援 MCP 管理。請更新並重新啟動該後端，然後重試。",
  "chat.mcp.none": "尚未設定 MCP 伺服器",
  "chat.mcp.tools": (n: number) => `${n} 個工具`,
  "chat.mcp.reconnect": "重新連線",
  "chat.mcp.disable": "停用",
  "chat.mcp.enable": "啟用",
  "chat.mcp.status.connected": "已連線",
  "chat.mcp.status.disabled": "已停用",
  "chat.mcp.status.failed": "連線失敗",
  "chat.mcp.status.pending": "連線中",
  "chat.mcp.status.disconnected": "已中斷",
  "chat.mcp.status.other": "未知",
  "chat.tasks.label": "工作",
  "chat.tasks.tooltip": "背景工作",
  "chat.tasks.backgroundAll": "將執行中的作業移至背景",
  "chat.tasks.none": "沒有背景工作",
  "chat.tasks.stop": "停止",
  "chat.chipAgentNotRunning": "智慧代理程序尚未執行。傳送訊息即可啟動。",
  "chat.tasks.open": "開啟工作",
  "chat.tasks.tabTooltip": "背景工作",
  "chat.tasks.status.running": "執行中",
  "chat.tasks.status.completed": "已完成",
  "chat.tasks.status.failed": "失敗",
  "chat.tasks.status.canceled": "已停止",
  "chat.tasks.status.ended": "已結束",
  "chat.tasks.stale": "智慧代理已不再回報此工作",
  "chat.tasks.elapsed": "經過時間",
  "chat.tasks.tokens": "Token 數",
  "chat.tasks.toolUses": "工具呼叫次數",
  "chat.tasks.lastTool": "最近回報的工具",
  "chat.tasks.lastUpdatedAgent": "最近回報的智慧代理",
  "chat.tasks.started": "開始時間",
  "chat.tasks.finished": "結束時間",
  "chat.tasks.summary": "摘要",
  "chat.tasks.outputFile": "輸出檔案",
  "chat.tasks.command": "指令",
  "chat.tasks.output": "輸出",
  "chat.tasks.noOutput": "尚無輸出。",
  "chat.tasks.conversation": "對話",
  "chat.tasks.noConversation": "尚無記錄。",
  "chat.tasks.conversationUnavailable": "無法顯示此對話。",
  "chat.tasks.outputTruncated": "僅顯示最近的輸出。",
  "chat.tasks.phases": "階段",
  "chat.tasks.noProgress": "此工作未回報各智慧代理的進度。",
  "chat.tasks.attempt": (n: number) => `第 ${n} 次嘗試`,
  "chat.tasks.prompt": "提示詞",
  "chat.tasks.result": "結果",
  "chat.tasks.agentState.start": "執行中",
  "chat.tasks.agentState.done": "已完成",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `${seconds} 秒後重試（${attempt}/${max}）：${message}`,
  "chat.notify.dismiss": "關閉",
  "settings.completionMode": "命令補全提示",
  "settings.completionAuto": "行內提示 + Tab",
  "settings.completionTab": "僅 Tab",
  "settings.completionOff": "完全關閉",
  "settings.completionUnavailable": "無法讀取或儲存設定。",
  "settings.completionHint": "在 Zsh 中輸入時，游標後方會以灰色顯示歷史記錄中最近一筆相符的命令，按 → 或 End 即可採用。透過遠端連線輸入時不顯示灰色提示。Tab 與 shell 原生行為一致：只有一個候選項目時直接填入，候選項目有共同開頭時先補全這部分，仍有多個候選項目時再列出。適用於新建的 Zsh、Bash 4+、Fish 和 PowerShell 終端。",
  "settings.completionTabOnlyHint": "輸入時不顯示任何提示。按 Tab 補全，與 shell 原生行為一致：只有一個候選項目時直接填入，候選項目有共同開頭時先補全這部分，仍有多個候選項目時再列出。適用於新建的 Zsh、Bash 4+、Fish 和 PowerShell 終端。",
  "settings.completionTabKey": "Tab 鍵",
  "settings.completionTabAccept": "採用行內提示",
  "settings.completionTabComplete": "補全命令",
  "settings.completionTabAcceptHint": "游標後方顯示灰色提示時，按 Tab 即可採用；緊接著再按一次 Tab 可復原，並列出所有候選項目。按 → 或 End 同樣可以採用提示。",
  "settings.completionTabCompleteHint": "即使游標後方顯示灰色提示，Tab 也只補全命令；按 → 或 End 採用提示。",
  "term.completionTipAccept": "採用提示",
  "term.completionTipComplete": "補全命令",
  "term.completionTipUndo": "復原並列出候選項目",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "確認遠端指紋",
  "mobile.native.trustChangedTitle": "遠端指紋已變更",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\n繼續前，請與主機管理員核對此指紋。",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\n此指紋與先前信任的指紋不同。繼續前，請與主機管理員核對。先前信任的指紋將被取代。",
  "mobile.native.trustAccept": "信任並繼續",
  "mobile.native.tlsIdentity": "HTTPS 憑證 · {identity}",
  "mobile.native.ok": "確定",
  "mobile.native.reconnect": "重新連線",
  "mobile.native.switchConnection": "切換連線",
  "mobile.native.currentServer": "目前伺服器",
  "mobile.native.navigationBlocked": "已阻止前往目前服務以外的位址：{host}",
  "mobile.native.pageUnavailable": "遠端頁面暫時無法使用（HTTP {code}）。請重試或返回連線清單。",
  "mobile.native.pageLoadFailed": "無法載入遠端頁面。請檢查網路後重試，或返回連線清單。",
  "mobile.native.pageLoadFailedReason": "無法載入遠端頁面。請檢查網路後重試，或返回連線清單。\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "頁面已停止運作。請重新連線或返回連線清單。",
  "mobile.native.certificateRejected": "無法驗證遠端憑證。請重新連線或返回連線清單。",
  "mobile.native.webViewOutdated": "請更新 Android System WebView 後重試，或返回連線清單。",
  "mobile.native.downloadFailedTitle": "下載失敗",
  "mobile.native.downloadRetry": "下載失敗，請重試。",
  "mobile.native.downloadTooLarge": "行動裝置目前支援匯出不超過 64 MB 的檔案。",
  "mobile.native.downloadFileFailed": "檔案下載失敗，請重試。",
  "mobile.native.downloadCreateFailed": "無法建立下載檔案。",
  "mobile.native.saveLocationFailed": "無法開啟儲存位置。",
  "mobile.native.fileSaved": "檔案已儲存",
  "mobile.native.fileSaveFailed": "檔案儲存失敗，請重試。",
  "mobile.native.savePickerFailed": "無法開啟檔案儲存對話框。",
  "mobile.native.scanHint": "將相機對準 URL QR Code",
  "mobile.native.scanPrompt": "掃描服務位址 QR Code。按返回鍵取消。",
  "mobile.native.scanBusy": "正在掃描，請先關閉目前的掃描視窗。",
  "mobile.native.scanUnavailable": "無法開啟掃描視窗，請返回連線清單後重試。",
  "mobile.native.scannerNotReady": "掃描功能尚未就緒。",
  "mobile.native.scanCancelled": "掃描已取消。",
  "mobile.native.cameraPermissionDenied": "尚未允許存取相機。請在系統設定中允許 VelaTerm 使用相機。",
  "mobile.native.cameraUnavailable": "無法使用相機，請檢查裝置與相機權限。",
  "mobile.native.cameraBusy": "相機無法使用，請關閉其他使用相機的應用程式後重試。",
  "mobile.native.qrOutputUnavailable": "此裝置無法辨識 QR Code。",
  "mobile.native.qrTypeUnavailable": "此裝置不支援掃描 QR Code。",
  "mobile.native.qrTooLong": "QR Code 中的 URL 過長。",
  "mobile.native.qrInvalid": "QR Code 中沒有有效的服務位址。請掃描不含使用者名稱或密碼的 HTTPS URL。",
  "mobile.native.urlConnectionName": "URL 連線",
  "mobile.native.keychainReadFailed": "無法讀取系統鑰匙圈（{code}）。",
  "mobile.native.keychainWriteFailed": "無法儲存至系統鑰匙圈（{code}）。",
  "mobile.native.secureStorageWriteFailed": "無法儲存至安全儲存空間。",
  "mobile.native.hostKeyUnreadable": "無法讀取主機公鑰。",
  "mobile.native.portRange": "連接埠必須介於 1 和 65535 之間。",
  "mobile.native.addressInvalid": "請輸入不含使用者名稱或密碼的 HTTP 或 HTTPS 位址。",
  "mobile.native.httpsRequired": "URL 連線請使用 HTTPS；HTTP 僅允許用於本機 SSH 通道。",
  "mobile.native.nameRequired": "請輸入連線名稱。",
  "mobile.native.sshHostInvalid": "請輸入有效的 SSH 主機和使用者名稱。",
  "mobile.native.sshHostNameInvalid": "請輸入有效的 SSH 主機名稱。",
  "mobile.native.sshUsernameRequired": "請輸入 SSH 使用者名稱。",
  "mobile.native.sshCredentialsRequired": "請輸入 SSH 密碼或私密金鑰。",
  "mobile.native.privateKeyRequired": "請輸入私密金鑰。",
  "mobile.native.sshPasswordRequired": "請輸入 SSH 密碼。",
  "mobile.native.serviceModeRequired": "請選擇服務連線方式。",
  "mobile.native.modeUnsupported": "不支援此連線方式。",
  "mobile.native.connectionMissing": "此連線不存在。",
  "mobile.native.connectionConfigMissing": "缺少連線設定。",
  "mobile.native.connectionIdMissing": "缺少連線 ID。",
  "mobile.native.accountServiceUnavailable": "帳戶服務無法使用，請重試。",
  "mobile.native.loginRequestExpired": "登入請求已過期，請重新登入。",
  "mobile.native.sessionExpired": "登入狀態已過期，請重新登入。",
  "mobile.authCodeTitle": "使用授權碼登入",
  "mobile.authCodeHint": "在 VelaTerm 桌面版或 velaterm.com/account 產生一次性授權碼，然後在此輸入。",
  "mobile.authCodeSignIn": "使用授權碼登入",
  "mobile.authCodeSigningIn": "登入中…",
  "mobile.native.authCodeInvalid": "授權碼無效或已過期，請確認授權碼或重新產生。",
  "mobile.native.authCodeRateLimited": "嘗試次數過多，請稍後再試。",
  "mobile.native.authCodeInvalidRequest": "目前裝置暫時無法完成登入，請稍後再試。",
  "mobile.native.accountWindowBusy": "無法開啟帳戶視窗，請先關閉目前的視窗。",
  "mobile.native.loginResponseInvalid": "登入回應無效。",
  "mobile.native.loginRestart": "請重新開始登入程序。",
  "mobile.native.signInFirst": "請先登入。",
  "mobile.native.deviceInvalid": "裝置 ID 無效。",
  "mobile.native.grantInvalid": "共用範圍無效。",
  "mobile.native.connectResponseInvalid": "連線回應無效。",
  "mobile.native.remoteWindowFailed": "無法開啟遠端視窗。",
  "mobile.native.accountActionInvalid": "帳戶操作無效。",
  "mobile.native.accountAddressInvalid": "帳戶服務 URL 無效。",
  "mobile.native.loginRequestInvalid": "登入請求無效。",
  "mobile.native.loginStateUpdateFailed": "無法更新登入狀態。",
  "mobile.native.loginFailed": "登入失敗。",
  "mobile.native.connectionFailed": "連線失敗。",
  "mobile.native.resourceMissing": "缺少遠端初始化所需的資源。",
  "mobile.native.hostKeyRejected": "未信任 SSH 主機指紋。",
  "mobile.native.rsaUnsupported": "iOS SSH 程式庫不支援 RSA SHA-2 驗證。請使用 Ed25519 私密金鑰或密碼。",
  "mobile.native.privateKeyUnreadable": "無法讀取私密金鑰，請檢查金鑰密碼。支援 OpenSSH Ed25519 金鑰；加密金鑰須使用 AES-CTR。",
  "mobile.native.connectionCancelled": "連線已取消。",
  "mobile.native.sourceConnectionMissing": "來源連線已無法使用，請返回連線清單後重試。",
  "mobile.native.pythonRequired": "遠端初始化需要 Python 3，也可指定已在執行的服務連接埠。",
  "mobile.native.localPortFailed": "無法分配 SSH 本機連接埠。",
  "mobile.native.healthCheckFailed": "遠端服務未通過健康檢查。",
  "mobile.native.connectionClosed": "連線已關閉。",
  "mobile.native.responseTooLarge": "遠端回應過大。",
  "mobile.native.cameraUsageDescription": "VelaTerm 使用相機掃描服務位址的 QR Code。",
  "mobile.native.localNetworkUsageDescription": "VelaTerm 連線至區域網路中的 VelaTerm 服務和 SSH 主機。",


  "term.runs.label": "背景指令",
  "term.runs.elapsed": (time) => `已執行 ${time}`,
  "term.runs.viewLog": "日誌",
  "term.runs.stop": "停止",
  "term.runs.confirmStop": "確認停止",
  "term.runs.stopFailed": "無法停止",
  "term.runs.logTitle": (label) => `日誌：${label}`,
  "term.runs.logRunning": "執行中",
  "term.runs.logFinished": (code) => `已結束，結束代碼 ${code}`,
  "term.runs.logEnded": "已結束",
  "term.runs.logEmpty": "尚無輸出",
  "chat.antigravity.placeholder": "傳送訊息給 Antigravity，可用 @檔案 引用檔案",
  "chat.antigravity.textOnly": "Antigravity 會話檢視目前僅支援文字訊息。",
  "chat.textOnly": (agent: string) => `${agent} 會話檢視僅支援文字訊息。`,
  "chat.attach.modelTextOnly": "目前選取的模型不支援圖片。",
  "chat.signInRequired": (agent: string) => `使用會話檢視前需要先登入 ${agent}。請切換到終端機檢視完成登入，然後重新送出訊息。`,
  "chat.apiKeyRequired": "DeepSeek 需要 API 金鑰。請點擊輸入框旁的「API」填寫金鑰，或設定環境變數 `DEEPSEEK_API_KEY`，然後重新送出訊息。",
  "chat.codex.activeWriter": "另一個 Codex 處理程序正在佔用此會話。請先關閉佔用該會話的其他終端機分頁或 Codex 處理程序，或稍候片刻再重試。",
  "chat.antigravity.permissionsHint": "需要核准的工具必須先在 Antigravity 設定中獲准使用，或在終端機檢視中使用。",
  "chat.antigravity.settingsHint": "請在回合之間變更模型、思考程度或權限。",
  "chat.antigravity.rewindTitle": "在終端機檢視中回退",
  "chat.antigravity.rewindHint": "Antigravity 會話檢視目前尚不支援直接回退或編輯已傳送的訊息。請切換至終端機檢視執行 /rewind，切回後會自動同步。",
  "chat.antigravity.rewindGuide": "Antigravity 會話檢視目前尚不支援直接回退或編輯已傳送的訊息。請切換至終端機檢視執行 /rewind 以回退對話或還原檔案，切回會話檢視後會自動同步最新狀態。",
  "chat.antigravity.rewindCommandDescription": "切換至終端機檢視並使用 /rewind 回退對話或還原檔案",
  "chat.antigravity.switchToTerminal": "切換至終端機檢視",
  "chat.history.imageDownloadRequired": "無法在此開啟這張圖片，請下載原圖檢視。",
  "chat.history.readBody": "讀取完整內容",
  "chat.history.selectDetail": "選擇檔案或欄位",
  "chat.history.part": "部分",
  "chat.history.copyPart": "複製本部分",

  "chat.history.searchMore": "更多結果",
  "chat.history.indexing": "正在載入會話記錄…",
  "chat.history.newer": "載入較新的訊息",

  "chat.history.copyComplete": "複製完整內容",
  "chat.history.downloadComplete": "下載完整內容",
  "chat.history.unavailable": "此工作階段的歷史詳細資料無法使用。",
  "chat.history.openViewer": "請開啟詳細資料檢視以讀取完整內容。",
  "chat.history.copyBusy": "正在複製完整內容。",
  "chat.history.clipboardLimit": "此內容超過剪貼簿容量限制，請下載完整檔案。",
  "chat.history.contentChanged": "傳輸期間內容已變更，請重新載入。",
  "export.preparing": "正在準備匯出會話…",
  "chat.history.windowLimit": "這則訊息超出顯示上限。請按需讀取或下載完整內容。",

  "chat.history.incomplete": "會話記錄尚未完整載入，請稍後重試。",
  "chat.history.indexBusy": "歷史索引正由另一個程序使用，請稍後重試。",
  "chat.history.unsupported": "部分歷史記錄的格式尚未支援，原始內容已保留。",
  "chat.history.canceled": "歷史讀取已取消。",
  "chat.history.pagedRequired": "請透過歷史分頁或詳細資料檢視器讀取此內容。",
  "chat.history.sourceMissing": "歷史來源遺失或無法存取。",
  "chat.history.updateServer": "請更新伺服器，以安全讀取工作階段歷史。",
  "chat.history.storagePressure": "工作階段記錄的儲存空間已滿或無法使用。請釋放空間後重試；智慧體控制仍可使用。",

  "artifact.preview": "預覽", // Preview
  "artifact.source": "原始碼", // Source
  "artifact.split": "分欄", // Split
  "artifact.live": "即時", // Live
  "artifact.liveTitle": "檔案變更時自動重新載入", // Reloads automatically when the file changes
  "artifact.offline": "離線", // Offline
  "artifact.offlineTitle": "此頁面無法從網際網路載入任何內容。點選即可為此檔案開放連網。", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "連網", // Online
  "artifact.onlineTitle": "此頁面可以從網際網路載入檔案。點選即可重新封鎖。", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => `此頁面嘗試從網際網路載入 ${n} 個檔案，已遭封鎖。`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "允許此檔案連網", // Allow for this file
  "artifact.errorCount": (n: number) => `${n} 個錯誤`, // ${n} errors
  "artifact.warningCount": (n: number) => `${n} 個警告`, // ${n} warnings
  "artifact.console": "主控台", // Console
  "artifact.consoleEmpty": "沒有錯誤或警告。", // No errors or warnings.
  "artifact.clearConsole": "清除", // Clear
  "artifact.closeConsole": "關閉主控台", // Close console
  "artifact.sendToSession": "傳送到會話", // Send to session
  "artifact.sendToSessionTitle": "將這些錯誤填入寫出此頁面的會話輸入框", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "此檔案已不存在", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `${name} 已被移動或刪除。請從新位置重新開啟，或關閉此分頁。`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "重新載入", // Reload
  "artifact.openInBrowser": "在瀏覽器中開啟", // Open in browser
  "artifact.viewportFit": "符合分頁大小", // Fit to tab
  "artifact.viewportDesktop": "桌機", // Desktop
  "artifact.viewportTablet": "平板", // Tablet
  "artifact.viewportPhone": "手機", // Phone
  "artifact.goToSession": "前往會話", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `版本 ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `正在檢視版本 ${n}（儲存於 ${time}）`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "還原此版本", // Restore this version
  "artifact.backToLatest": "返回最新版本", // Back to latest
  "artifact.restoreBody": (n: number) => `檔案將替換為版本 ${n}。目前的內容仍會保留在版本紀錄中。`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "還原", // Restore
  "artifact.restoreFailed": "無法還原此版本，請再試一次。", // The version could not be restored. Please try again.
  "artifact.openAsTab": "在分頁中開啟", // Open as tab
  "artifact.closePanel": "關閉預覽", // Close preview
  "artifact.cardOpen": "開啟", // Open
  "artifact.cardOpenTitle": "在此會話旁開啟", // Open beside this session
  "artifact.cardKind": "HTML 頁面", // HTML page
  "artifact.frameTitle": (name: string) => `${name} 的預覽`, // Preview of ${name}
  "newSession.menu": "新增會話…", // New Session…
  "newSession.heading": "這次要做什麼？", // What should we work on?
  "newSession.terminalOnly": "僅終端機檢視", // Terminal view only
  "newSession.conversationOnly": "僅會話檢視", // Conversation view only
  "newSession.noConversationView": "此智慧體沒有會話檢視，會話將以終端機檢視開啟。", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "此智慧體沒有終端機檢視，會話將以會話檢視開啟。", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "第一個任務", // First task
  "newSession.placeholder": "描述任務或提出問題", // Describe a task or ask a question
  "newSession.enterHint": "Enter 啟動 · Shift+Enter 換行", // Enter to start · Shift+Enter for a new line
  "newSession.start": "啟動", // Start
  "newSession.starting": "正在啟動…", // Starting…
  "newSession.viewLabel": "檢視", // View
  "newSession.worktreeHint": "在獨立的分支和資料夾中執行此會話。", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "只有 Git 儲存庫才能建立獨立工作樹。", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "工作樹名稱（選填）", // Worktree name (optional)
  "newSession.worktreeNameHint": "用於命名新的資料夾與分支。留空則使用會話名稱。", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "會話類型",
  "newSession.typeTask": "任務",
  "newSession.typeProject": "專案",
  "newSession.typeChat": "聊天",
  "newSession.typeTaskHint": "無須選擇專案即可執行任務，例如匯入專案。",
  "newSession.typeProjectHint": "在專案目錄中工作。",
  "newSession.typeChatHint": "純聊天，不涉及專案與檔案。",
  "newSession.location": "專案或集合",
  "newSession.locationSearch": "篩選專案和集合",
  "newSession.collectionOption": "集合",
  "newSession.newTask": "新增任務會話",
  "newSession.newChat": "新增聊天會話",
  "systemCollection.projects": "專案",
  "systemCollection.agents": "智慧體",
  "systemCollection.terminals": "終端機",
  "systemCollection.tasks": "任務",
  "systemCollection.chat": "聊天",
  "systemCollection.projectsHint": "所有專案。內建集合，無法刪除。",
  "systemCollection.agentsHint": "在終端機中執行的智慧體。智慧體結束後會從清單中移除。",
  "systemCollection.terminalsHint": "目前正在執行的終端機。",
  "systemCollection.tasksHint": "任務會話，不屬於任何專案。",
  "systemCollection.chatHint": "聊天會話。",
  "sidebarSection.nav": "側邊欄分區",
  "sidebarSection.noTasks": "目前還沒有任務會話。",
  "sidebarSection.noChats": "目前還沒有聊天會話。",
  "sidebarSection.setDefaultView": "設為預設檢視",
  "sidebarSection.clearDefaultView": "取消預設檢視",
  "sidebarSection.moveUp": "向上移動",
  "sidebarSection.moveDown": "向下移動",
  "sidebarSection.addDividerAbove": "在上方新增分隔線",
  "sidebarSection.removeDividerAbove": "移除上方分隔線",
  "sidebarSection.addDividerBelow": "在下方新增分隔線",
  "sidebarSection.removeDividerBelow": "移除下方分隔線",
  "artifact.comment": "評論", // Comment
  "artifact.commentTitle": "點選頁面元素，給智慧體留下評論", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "點選頁面中的元素來評論，按 Esc 結束。", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `評論 ${target}`, // Comment on ${target}
  "artifact.commentPlaceholder": "這裡需要怎麼改？", // What should change here?
  "artifact.commentAdd": "新增評論", // Add comment
  "artifact.commentMore": "再評論一個元素", // Comment on another element
  "artifact.commentRemove": "移除評論", // Remove comment
  "artifact.showInPage": "在頁面中顯示", // Show in page
  "artifact.sendCommentsTitle": "將這些評論填入寫出此頁面的會話輸入框", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "複製這些評論，傳給智慧體", // Copy these comments to send to an agent
  "artifact.options": "方案", // Options
  "artifact.useOption": (id: string) => `採用 ${id}`, // Use ${id}
  "artifact.useOptionTitle": "在寫出此頁面的會話輸入框中填入一則訊息，要求保留這個方案", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "複製一則要求保留這個方案的訊息", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "總覽",
  "kb.sources": "來源",
  "kb.searchAll": "搜尋知識與筆記…",
  "kb.localHint": "這台電腦上的 Markdown 資料夾，可以在這裡或任何其他編輯器中編輯。",
  "kb.archiveHint": "已結束的對話。值得保留的，可以整理至知識庫。",
  "kb.recent": "最近更新",
  "kb.openArchived": "開啟已封存會話",
  "kb.editDetails": "編輯詳細資料",
  "kb.moreActions": "更多操作",
  "archive.allSessions": "所有會話",
  "archive.projects": "專案",
  "archive.allProjects": "所有專案",
  "archive.allAgents": "所有智慧體",
  "archive.anyKnowledge": "不限知識",
  "archive.withKnowledge": "已整理至知識庫",
  "archive.withoutKnowledge": "尚未整理",
  "archive.view": "檢視",
  "archive.viewTree": "樹狀",
  "archive.viewTime": "依時間",
  "archive.newest": "最新在前",
  "archive.oldest": "最舊在前",
  "archive.colSession": "會話",
  "archive.colProject": "專案",
  "archive.colAgent": "智慧體",
  "archive.colKnowledge": "知識",
  "archive.colArchived": "封存時間",
  "archive.restoreShort": "恢復",
  "kb.needsAttention": (count: string) => `${count} 個待處理`,
  "kb.statusAttention": "待處理",
  "kb.statusOrganized": "已整理",
  "kb.organizedCount": (count: string) => `${count} 個已整理`,
  "kb.failedTimes": (count: string) => `已失敗 ${count} 次`,
  "kb.succeededAfter": (count: string) => `失敗 ${count} 次後成功`,
  "kb.fromSession": "來源會話",
  "kb.showAllTags": "顯示全部標籤",
  "kb.inKnowledgeBase": (count: string) => `${count} 個已加入知識庫`,
  "kb.entriesCount": (count: string) => `${count} 個條目`,
  "kb.entriesFrom": (_count: string, sessions: string) => `個條目，來自 ${sessions} 個工作階段`,
  "kb.notesIn": (_count: string, folders: string) => `篇筆記，分布於 ${folders} 個資料夾`,
  "kb.sessionsIn": (_count: string, projects: string) => `個工作階段，分屬 ${projects} 個專案`,
  "kb.lastArchived": "最近封存",
  "nb.notesWord": (_count: string) => "篇筆記",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `${sessions} 個工作階段，分屬 ${projects} 個專案`,
  "archive.collapseAll": "全部摺疊",
  "kb.andMore": (count: string) => `還有 ${count} 個`,
  "kb.searchEntries": "搜尋條目…",
  "kb.updatedOn": (date: string) => `更新於 ${date}`,
  "archive.sessionsCount": (count: string) => `${count} 個會話`,


  "gw.title": "Git 工作台",
  "gw.commitTemplate": "載入提交範本",
  "gw.conflicts": "解決衝突",
  ...assist,
  "plugins.title": "外掛",
  "plugins.subtitle": "安裝、連結、啟用或重新載入外部 VelaTerm 外掛。每個外掛皆在獨立的後端程序執行，並動態載入介面。",
  "plugins.installArchive": "從壓縮檔安裝…",
  "plugins.linkDev": "連結本機外掛目錄…",
  "plugins.localOnlyHint": "僅允許於本機主機安裝、連結或切換外掛狀態。",
  "plugins.archivePathPrompt": "請輸入 .vlxplugin 或 .zip 外掛封裝檔的完整路徑：",
  "plugins.devPathPrompt": "請輸入包含 manifest.json 的本機外掛目錄完整路徑：",
  "plugins.empty": "尚未安裝任何外掛。請安裝 .vlxplugin 封裝檔或連結本機外掛目錄以開始使用。",
  "plugins.sourceInstalled": "已安裝",
  "plugins.sourceBuiltin": "內建外掛",
  "plugins.sourceDev": "本機開發",
  "plugins.statusRunning": "執行中",
  "plugins.statusStarting": "啟動中…",
  "plugins.statusDisabled": "已停用",
  "plugins.statusStopped": "已停止",
  "plugins.statusError": "錯誤",
  "plugins.enable": "啟用",
  "plugins.disable": "停用",
  "plugins.reload": "重新載入",
  "plugins.restoreBuiltin": "還原內建版",
  "plugins.uninstall": "解除安裝",
  "plugins.uninstallConfirm": (name: string) => `確定要解除安裝外掛「${name}」嗎？`,
  "plugins.removeData": "同時刪除此外掛的本機資料目錄",
  "plugins.loadFailed": "外掛介面載入失敗",
  "ports.title": "連接埠", // Ports
  "ports.active": "已轉送", // Forwarded
  "ports.activeEmpty": "沒有已轉送的連接埠", // No forwarded ports
  "ports.detected": "已偵測", // Detected
  "ports.detectedEmpty": "找不到正在監聽的連接埠", // No listening ports found
  "ports.selectDetected": "選擇連接埠…", // Select a port…
  "ports.filterDetected": "篩選連接埠…", // Filter ports…
  "ports.forwardDetected": "轉送偵測到的連接埠", // Forward detected port
  "ports.detectionUnavailable": "此主機不支援連接埠偵測", // Port detection is not available on this host
  "ports.manual": "轉送連接埠", // Forward a port
  "ports.portPlaceholder": "遠端連接埠", // Remote port
  "ports.forward": "轉送", // Forward
  "ports.open": "在瀏覽器中開啟", // Open in browser
  "ports.stop": "停止", // Stop
  "ports.localChanged": (port) => `本機連接埠 ${port} 已被占用，已改用其他本機連接埠`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "無法使用 — 請更新 VelaTerm", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `無效的連接埠：${port}`, // Invalid port: {port}
  "ports.missingPort": "請輸入連接埠", // Enter a port
  "ports.unknownAction": (action) => `未知的操作：${action}`, // Unknown action: {action}
  "ports.limit": (max) => `每個連線最多可轉送 ${max} 個連接埠`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `連接埠 ${port} 尚未轉送`, // Port {port} is not forwarded
  "statusbar.ports": (n) => `已轉送 ${n} 個連接埠`, // {n} forwarded ports
  "settings.showMobileRail": "側邊欄顯示手機 App", // Mobile App in sidebar
  "settings.showMobileRailHint": "在最左側活動列顯示手機 App 入口。", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "隱藏「已查看」狀態標記", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "隱藏已查看會話旁的紫色圓點以及底部狀態列中的「已查看」計數，保留側邊欄的已查看篩選功能。",
  "settings.deleteNativeAgentSession": "刪除時預設清理對應的原生會話", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "在刪除確認對話方塊中預設勾選同步清理對應的原生會話（歸檔 Codex 對話，或刪除 Claude、Antigravity 對話）。",
  "tree.deleteNativeOption": (agents: string) =>
    `同時清理 ${agents} 中的對應會話`,
  "tree.deleteNativeHintCodex":
    "會在 Codex 中歸檔該對話（從使用中清單移除但仍可復原）；不勾選則僅從 VelaTerm 中刪除。",
  "tree.deleteNativeHintDelete":
    "會同時永久刪除該工具中的對應會話；不勾選則僅從 VelaTerm 中刪除。",
  "tree.deleteNativeHintMixed":
    "會在 Codex 中歸檔對話，並永久刪除 Claude、Antigravity 中的對應會話；不勾選則僅從 VelaTerm 中刪除。",
  "mobileApp.railTitle": "手機 App", // Mobile App
  "mobileApp.eyebrow": "VELATERM 行動版", // VELATERM MOBILE
  "mobileApp.headline": "把你的工作區裝進口袋。", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "在手機上隨時掌握 VelaTerm：檢視代理程式進度、審閱回覆、核准操作，離開電腦也能發起新任務。", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "支援平台", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "開始連線", // Get started
  "mobileApp.hideFromSidebar": "從側邊欄隱藏", // Hide from sidebar
  "mobileApp.back": "返回", // Back
  "mobileApp.setupTitle": "連線手機 App", // Connect your phone
  "mobileApp.setupSubtitle":
    "安裝 VelaTerm 手機 App 後，透過區域網路掃碼、VelaTerm 帳號遠端或 SSH 連線至這台電腦。", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "步驟 1", // Step 1
  "mobileApp.step1Title": "取得 VelaTerm 手機 App", // Get the VelaTerm app
  "mobileApp.step1Desc": "下載 iOS 或 Android 用戶端，或直接使用手機相機掃描下方 QR Code。", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "開啟下載頁面", // Open download page
  "mobileApp.scanToDownload": "以手機掃碼下載", // Scan with your phone
  "mobileApp.step2Badge": "步驟 2", // Step 2
  "mobileApp.step2Title": "連線至這台電腦", // Connect to this computer
  "mobileApp.step2Desc": "選擇手機存取本機會話的連線方式。", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "區域網路掃碼", // LAN & QR
  "mobileApp.methodAccount": "帳號遠端", // Account Remote
  "mobileApp.methodSsh": "SSH 連線", // SSH
  "mobileApp.lanDesktopOnly":
    "區域網路遠端存取需要在 VelaTerm 桌面版啟動。請在電腦上開啟桌面版，啟動服務並產生配對 QR Code。", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "帳號遠端共享需要在 VelaTerm 桌面版管理。請在電腦上登入帳號，並選擇開放給手機存取的專案或會話。", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "透過 SSH 連線", // Connect over SSH
  "mobileApp.sshDesc":
    "在 VelaTerm 手機 App 中選擇 SSH，輸入本機位址與登入憑證。App 會建立加密 SSH 通道直連本機服務，無須開放 HTTP 連接埠。", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "開啟 VelaTerm 手機 App，點選「新增連線 → SSH」。", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "輸入這台電腦的主機名稱或 IP 位址、SSH 連接埠與使用者名稱。", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "使用密碼或 OpenSSH Ed25519 私鑰完成驗證。", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4": "App 會透過 SSH 安全轉送本機 VelaTerm 服務，並直接開啟你的工作區。", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "本機電腦", // This Computer
  "mobileApp.previewSample": "範例預覽", // Preview
  "mobileApp.previewFilterAll": "全部", // All
  "mobileApp.previewFilterActive": "進行中", // Active
  "mobileApp.previewFilterAttention": "待處理", // Attention
  "mobileApp.previewSectionAttention": "待處理", // Needs attention
  "mobileApp.previewSectionActive": "進行中的會話", // Active
  "mobileApp.previewEmptyFilter": "沒有符合條件的會話", // No matching sessions
  "mobileApp.previewStatusWorking": "處理中", // working
  "mobileApp.previewStatusAsking": "等待確認", // awaiting input
  "mobileApp.previewStatusWaiting": "已回覆", // replied
  "mobileApp.previewStatusBackground": "背景執行中", // running in background
  "mobileApp.previewStatusRunning": "執行中", // running
  "mobileApp.previewStatusIdle": "就緒", // ready
  "mobile.sessionActions": "會話操作", // Session actions
  "mobile.sessionName": "會話名稱", // Session name
  "mobile.markRead": "標為已讀", // Mark as read
  "mobile.clearMark": "清除標記", // Clear mark
  "mobile.pullToRefresh": "下拉重新整理", // Pull to refresh
  "mobile.releaseToRefresh": "放開立即重新整理", // Release to refresh
  "mobile.wordWrap": "自動換行", // Wrap lines
  "mobile.copyPath": "複製路徑", // Copy path
  "mobile.quickSwitch": "切換會話", // Switch session
  "mobile.otherSessions": "其他會話", // Other sessions
  "mobile.currentSession": "目前", // Current
  "changes.unifiedDiff": "單欄差異", // Unified diff
  "mobile.attachMedia": "加入圖片或檔案", // Add photo or file
  "mobile.regionTitle": "服務區域", // Service region
  "mobile.regionGlobal": "國際區 (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "中國大陸 (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "國際", // Global
  "mobile.regionChinaShort": "中國", // CN
  "mobile.passwordlessPairingDetected": "已偵測免密碼端對端加密配對連結", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "產生 Ed25519 金鑰", // Generate Ed25519 key
  "mobile.importKeyFile": "匯入金鑰檔案", // Import key file
  "mobile.keyGenerated": "已產生新的 Ed25519 金鑰對。連線前請先將公鑰加入遠端伺服器。", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "已匯入私鑰檔案。", // Private key imported.
  "mobile.generatedPublicKeyHint": "請將以下公鑰加入遠端伺服器的 ~/.ssh/authorized_keys：", // Add this public key...
  "mobile.copyPublicKey": "複製公鑰", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "複製設定命令", // Copy setup command
  "mobile.publicKeyCopied": "已複製到剪貼簿。", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `更新 v${version} 已就緒`, // Update vX is ready
  "mobile.otaApplyNow": "立即套用", // Restart to apply
  "mobile.showSessions": "顯示會話清單", // Show session list
  "mobile.hideSessions": "隱藏會話清單", // Hide session list
  "mobile.selectSessionHint": "請從清單中選擇一個會話。", // Select a session from the list to begin.
  "mobile.needsAttention": "待處理", // Needs attention
  "mobile.searchContent": "搜尋對話全文", // Search conversations
  "mobile.searchContentShort": "全文", // Content
  "mobile.searchContentPlaceholder": "跨會話搜尋歷史對話內容…", // Search across all session messages…
  "mobile.searchContentHint": "輸入關鍵字以搜尋所有會話的歷史訊息。", // Enter keywords...
  "mobile.searchScopeLive": "進行中會話", // Active sessions
  "mobile.searchScopeAll": "所有會話", // All sessions
  "mobile.searchFailed": "搜尋服務暫時無法使用，請稍後再試。", // Search is temporarily unavailable.
  "mobile.noMatches": "找不到相符的對話內容。", // No matching messages found.
  "mobile.themeSwitchLight": "切換為淺色主題", // Switch to light theme
  "mobile.themeSwitchDark": "切換為深色主題", // Switch to dark theme
  "mobile.themeSwitchSystem": "跟隨系統主題", // Follow system theme
  "mobile.findInTerminal": "在終端機中尋找", // Find in terminal
  "mobile.resetZoom": "重設縮放", // Reset
  "mobile.symbolsKey": "常用符號", // Symbols
  "mobile.pasteKey": "貼上", // Paste
  "mobile.zoomIn": "放大檢視", // Zoom in
  "mobile.termFontSize": "終端機字體大小", // Terminal font size
  "mobile.termFontSmaller": "縮小終端機字體", // Decrease terminal font size
  "mobile.termFontLarger": "放大終端機字體", // Increase terminal font size
  "mobile.termFontReset": "重設", // Reset
  "mobile.askingTerminalBanner": "終端機正等待您確認操作或授予權限。", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "切換至終端機", // Open terminal
  "mobile.linkActions": "連結操作", // Link actions
  "mobile.linkOpen": "開啟", // Open
  "mobile.linkType": "輸入", // Type

  "explorer.view": "檢視",
  "explorer.new": "新增",
  "explorer.more": "更多操作",
  "explorer.editPath": "編輯路徑",
  "explorer.running": "處理中",
  "explorer.dropMove": "移動至",
  "explorer.dropCopy": "複製至",
  "explorer.dropUpload": "上傳至",
  "explorer.unavailable": "無法存取此資料夾。",
  "explorer.selectItem": (name: string) => `選取 ${name}`,
  "explorer.title": "檔案管理員",
  "explorer.trash": "VelaTerm 資源回收筒",
  "explorer.newTab": "新增分頁",
  "explorer.operations": "檔案任務",
  "explorer.up": "上一層資料夾",
  "explorer.address": "位置",
  "explorer.search": "搜尋此資料夾及其子資料夾…",
  "explorer.favorites": "我的最愛",
  "explorer.favorite": "加入目前資料夾",
  "explorer.unfavorite": "從我的最愛移除",
  "explorer.locations": "位置",
  "explorer.home": "個人資料夾",
  "explorer.desktop": "桌面",
  "explorer.documents": "文件",
  "explorer.downloads": "下載",
  "explorer.pictures": "圖片",
  "explorer.music": "音樂",
  "explorer.videos": "影片",
  "explorer.list": "清單檢視",
  "explorer.icons": "圖示檢視",
  "explorer.sort": "排序依據",
  "explorer.name": "名稱",
  "explorer.modified": "修改時間",
  "explorer.size": "大小",
  "explorer.type": "類型",
  "explorer.ascending": "遞增",
  "explorer.descending": "遞減",
  "explorer.link": "符號連結",
  "explorer.folder": "資料夾",
  "explorer.file": "檔案",
  "explorer.items": (n: number) => `${n.toLocaleString()} 個項目`,
  "explorer.selected": (n: number) => `已選取 ${n.toLocaleString()} 個項目`,
  "explorer.empty": "此資料夾是空的。",
  "explorer.noResults": "沒有符合的檔案。",
  "explorer.skipped": "已略過",
  "explorer.restore": "還原",
  "explorer.purge": "永久刪除",
  "explorer.moveToTrash": "移至資源回收筒",
  "explorer.move": "移動",
  "explorer.compress": "壓縮為 ZIP",
  "explorer.extract": "解壓縮封存檔",
  "explorer.properties": "內容",
  "explorer.created": "建立時間",
  "explorer.permissions": "權限",
  "explorer.openSystem": "使用預設應用程式開啟",
  "explorer.uploadFolder": "上傳資料夾",
  "explorer.queued": "排程中",
  "explorer.completed": "已完成",
  "explorer.noOperations": "尚無檔案任務。",
  "explorer.conflict": "目標已存在時",
  "explorer.conflict.error": "回報衝突",
  "explorer.conflict.skip": "略過",
  "explorer.conflict.keepBoth": "保留兩者",
  "explorer.conflict.replace": "取代",
  "explorer.trashHint": "在此刪除的項目會保留在 VelaTerm 資源回收筒中，可還原至原始位置。",
  "explorer.purgeHint": "這些項目將永久刪除，且無法復原。",
  "explorer.replaceHint": "取代前會先將現有項目移至 VelaTerm 資源回收筒。資料夾會整個取代，不會合併。",
  "explorer.incomplete": "部分項目無法讀取，或已達搜尋上限。請縮小搜尋範圍或開啟子資料夾。",
  "explorer.previewLimit": "媒體預覽支援最大 32 MB 的檔案。請開啟或下載檔案以查看完整內容。",
  "explorer.clipboardEmpty": "請先在檔案管理員中複製或剪下檔案。",
  "explorer.folderConflict": "目標資料夾的名稱已由檔案使用。",
  "explorer.sessions": "會話",
  "explorer.free": (size: string) => `可用 ${size}`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "包含變更",
  "explorer.git.M": "已修改",
  "explorer.git.A": "已新增",
  "explorer.git.D": "已刪除",
  "explorer.git.R": "已重新命名",
  "explorer.git.U": "未追蹤",
  "explorer.git.C": "有衝突",
  "explorer.ahead": (n: number) => `領先 ${n} 個提交`,
  "explorer.behind": (n: number) => `落後 ${n} 個提交`,
  "explorer.inspector": "檢查器",
  "explorer.changes": "變更",
  "explorer.info": "資訊",
  "explorer.noSelection": "未選取項目",
  "explorer.notRepository": "此檔案不在 Git 儲存庫中。",
  "explorer.binaryChanges": "此二進位檔案有未提交的變更。",
  "explorer.noChanges": "沒有未提交的變更",
  "explorer.uncommitted": "未提交的變更",
  "explorer.diffTruncated": "僅顯示變更的開頭部分。",
  "explorer.viewOptions": "檢視選項",
  "explorer.clearSelection": "取消選取",
  "explorer.columnsView": "分欄檢視",
  "explorer.dualPane": "雙欄檢視",
  "explorer.paneLayout": "分欄配置",
  "explorer.closePane": "關閉此欄",
  "explorer.expandPane": "放大此欄",
  "explorer.restorePanes": "還原分割檢視",
  "explorer.fkey.view": "預覽",
  "explorer.fkey.edit": "編輯",
  "explorer.fkey.switch": "切換欄",
  "explorer.openInTerminal": "在終端機中開啟目前資料夾",
  "explorer.link.button": "連結終端機",
  "explorer.link.none": "沒有正在執行的終端機",
  "explorer.link.unlink": "取消連結終端機",
  "explorer.link.linked": (name: string) => `已連結 ${name}`,
  "explorer.link.follows": "跟隨終端機所在資料夾",
  "explorer.link.cdHere": "終端機切換到此資料夾",
  "explorer.link.busy": "終端機正在執行命令。",
  "explorer.link.unavailable": "在此系統上無法讀取該終端機所在的資料夾。",
  "explorer.activity": "動態",
  "explorer.changes.others": "其他變更",
  "explorer.changes.count": (n: number) => `${n.toLocaleString()} 個檔案有變更`,
  "explorer.changes.openSession": "開啟會話",
  "explorer.changes.discardTitle": "捨棄變更",
  "explorer.changes.discardHint": "所選檔案將還原為上次提交的狀態，新檔案會被刪除。此操作無法復原。",
  "explorer.changes.notRepository": "此資料夾不在 Git 儲存庫中。",
  "explorer.search.names": "名稱",
  "explorer.search.contents": "內容",
  "explorer.search.case": "區分大小寫",
  "explorer.search.word": "全字拼寫須相符",
  "explorer.search.regex": "使用規則運算式",
  "explorer.search.kind": "類型",
  "explorer.search.anyKind": "任何類型",
  "explorer.search.code": "程式碼",
  "explorer.search.documents": "文件",
  "explorer.search.images": "圖片",
  "explorer.search.media": "音訊和視訊",
  "explorer.search.archives": "壓縮檔",
  "explorer.search.anyTime": "任何時間",
  "explorer.search.today": "今天",
  "explorer.search.week": "過去 7 天",
  "explorer.search.month": "過去 30 天",
  "explorer.search.year": "過去一年",
  "explorer.search.skipDeps": "略過相依套件資料夾",
  "explorer.search.searching": "正在搜尋…",
  "explorer.search.summary": (m: number, f: number, s: string) => `${f.toLocaleString()} 個檔案中有 ${m.toLocaleString()} 處相符 · ${s} 秒`,
  "explorer.search.save": "儲存搜尋",
  "explorer.search.saved": "已儲存的搜尋",
  "explorer.search.remove": "移除已儲存的搜尋",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()} 處相符`,
  "explorer.search.moreFiles": (n: number) => `另有 ${n.toLocaleString()} 個檔案未顯示。`,

  "settings.setupWizard": "初始設定精靈",
  "settings.setupWizardHint": "重新開啟引導頁，快速調整主題、字型並匯入其他智慧體專案。",
  "settings.setupWizardOpen": "開啟設定精靈",

  "onboarding.ariaLabel": "VelaTerm 初始設定精靈",
  "onboarding.stepsAria": "設定步驟",
  "onboarding.skip": "略過精靈",
  "onboarding.stepTheme": "主題",
  "onboarding.stepTypography": "字型",
  "onboarding.stepProjects": "匯入專案",
  "onboarding.stepReady": "開始使用",
  "onboarding.themeTitle": "歡迎使用 VelaTerm",
  "onboarding.themeSubtitle": "在單一專注的工作台集中管理終端機與多款 AI 開發智慧體。先挑選一套適合長時間撰寫程式碼的介面風格。",
  "onboarding.colorMode": "外觀模式",
  "onboarding.modeSystem": "跟隨系統",
  "onboarding.modeLight": "淺色",
  "onboarding.modeDark": "深色",
  "onboarding.themePalette": "主題配色",
  "onboarding.accentColor": "強調色",
  "onboarding.typographyTitle": "調整字型與字級",
  "onboarding.typographySubtitle": "依照個人習慣調整介面、終端機與對話檢視的字型和字級。",
  "onboarding.densityCompactDesc": "文字、圖示與欄位更精簡，同一畫面顯示更多內容",
  "onboarding.densityRegularDesc": "均衡清晰的預設尺寸，適合多數桌面螢幕",
  "onboarding.densityComfyDesc": "更大的文字、圖示與控制項，閱讀更輕鬆",
  "onboarding.fontsHeading": "字型與字級",
  "onboarding.uiFontHint": "用於選單、側欄、分頁與對話框",
  "onboarding.monoFont": "終端機與程式碼字型",
  "onboarding.monoFontHint": "用於終端機輸出、差異比對與程式碼區塊",
  "onboarding.typographyFootnote": "之後隨時可在「設定」中為介面、終端機與對話檢視分別微調排版。",
  "onboarding.projectsTitle": "匯入其他智慧體專案",
  "onboarding.projectsSubtitle": "自動探索你在其他 AI 開發智慧體中使用過的本機專案與歷史會話，不必從空白工作區重新開始。",
  "onboarding.importSessionsToggle": "一併匯入原生歷史會話",
  "onboarding.importSessionsHint": "將先前的對話脈絡直接帶入 VelaTerm，隨時接續工作。",
  "onboarding.sessionsScopeAria": "每個專案要匯入的會話數量",
  "onboarding.sessionsRecent10": "每個專案最近 10 筆",
  "onboarding.sessionsRecent5": "每個專案最近 5 筆",
  "onboarding.sessionsAll": "全部歷史會話",
  "onboarding.discoveredCount": ({ count }: { count: number }) => `找到 ${count} 個專案`,
  "onboarding.addLocalFolder": "加入本機資料夾…",
  "onboarding.searchProjects": "依名稱、路徑或智慧體篩選專案",
  "onboarding.scanningProjects": "正在掃描本機智慧體歷史記錄…",
  "onboarding.noMatchingProjects": "找不到符合篩選條件的專案。",
  "onboarding.noDiscoveredProjects": "目前未在本機偵測到其他智慧體的專案歷史記錄。你可以直接加入本機資料夾開始使用。",
  "onboarding.alreadyImported": "已匯入",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) => `${count} 筆會話`,
  "onboarding.latestSessionPreview": (title: string) => `最近會話：${title}`,
  "onboarding.discoveryBoundaryNote": "自動探索支援掃描 Claude Code、Codex、OpenCode、Kiro、Pi、OMP、ZCode 與 DeepSeek 的原生歷史記錄。對於未提供本機工作區索引的智慧體（例如 Antigravity、Cursor、Copilot），加入任意本機資料夾後即可直接使用。",
  "onboarding.readyTitle": "工作台已準備就緒",
  "onboarding.readySubtitle": "你的個人化偏好已儲存完成。選擇起步方式，立即開啟第一個會話。",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `已將 ${projects} 個專案與 ${sessions} 筆歷史會話匯入側欄。`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `已將 ${projects} 個專案加入側欄。`,
  "onboarding.detectedAgentsTitle": "本機已偵測到的智慧體",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) => `${count} 個就緒`,
  "onboarding.noAgentsDetected": "目前尚未偵測到已安裝的智慧體 CLI。",
  "onboarding.agentsInstallHint": "之後可隨時在「設定 → 智慧體」一鍵安裝、更新或設定 Antigravity、Claude Code、Codex 等智慧體。",
  "onboarding.launchpadTitle": "選擇開始方式",
  "onboarding.actionResumeLatest": "接續最近匯入的會話",
  "onboarding.actionNewSession": "新增智慧體會話",
  "onboarding.actionNewSessionDesc": "選擇智慧體、模型並輸入任務，立即展開協作",
  "onboarding.actionEnterWorkspace": "進入工作台",
  "onboarding.actionEnterWorkspaceDesc": "依自己的步調瀏覽專案樹、終端機與資訊面板",
  "onboarding.back": "上一步",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `第 ${current} / ${total} 步`,
  "onboarding.nextTypography": "下一步：字型",
  "onboarding.nextProjects": "下一步：匯入專案",
  "onboarding.importing": "正在匯入…",
  "onboarding.importAndContinue": ({ count }: { count: number }) => `匯入 ${count} 個專案並繼續`,
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `匯入 ${projects} 個專案 · ${sessions} 筆會話`,
  "onboarding.agentFilterLabel": "依智慧體類型選取",
  "onboarding.agentFilterAll": "全部",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `已選 ${selected} / ${total} 筆會話`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `待匯入會話（已選 ${selected} / ${total}）`,
  "onboarding.selectAllSessions": "全選",
  "onboarding.clearSessions": "清除",
  "onboarding.noAgentsSelected": "請先在上方至少勾選一個智慧體類型，以檢視對應的專案與會話。",
  "onboarding.continueWithoutImport": "繼續",
  "onboarding.finish": "進入 VelaTerm",
  "onboarding.previewAria": "即時工作台預覽",
  "onboarding.previewLabel": "即時預覽",
  "onboarding.previewSearch": "搜尋會話與指令…",
  "onboarding.previewProjectsHeading": "專案",
  "onboarding.previewSessionOne": "修正驗證中介軟體",
  "onboarding.previewSessionTwo": "檢視 API 結構",
  "onboarding.previewUserPrompt": "整理失敗的測試項目，並提出簡潔的修正方案。",
  "onboarding.previewAssistantReply": "已找出權杖更新邏輯的問題，套用修正後所有測試皆已通過：",
  "onboarding.previewFootnote": "所有變更都會即時生效，並在不同視窗間自動同步。",
  "scheduler.title": "排程任務",
  "scheduler.subtitle": "依照本機時間自動執行一般 Shell 指令或 AI 智慧體會話任務。",
  "scheduler.overview": "總覽",
  "scheduler.back": "返回",
  "scheduler.saving": "正在儲存…",
  "scheduler.searchPlaceholder": "篩選排程任務…",
  "scheduler.filterKind": "依任務類型篩選",
  "scheduler.filterAll": "全部",
  "scheduler.kindCommand": "一般指令",
  "scheduler.kindCommandDesc": "在指定專案或目錄下執行 Shell 指令或腳本，並自動記錄輸出與結束狀態。",
  "scheduler.kindAgent": "智慧體任務",
  "scheduler.kindAgentDesc": "透過 Antigravity、Claude、Codex 等支援會話視圖的智慧體依排程執行提示詞。",
  "scheduler.newTask": "新增排程任務",
  "scheduler.editTask": "編輯排程任務",
  "scheduler.newCommandTask": "新增指令任務",
  "scheduler.newAgentTask": "新增智慧體任務",
  "scheduler.emptyTitle": "尚無排程任務",
  "scheduler.emptyDesc": "建立一般指令任務或智慧體任務，支援 Cron、固定間隔與單次排程觸發。",
  "scheduler.noMatches": "沒有符合的任務",
  "scheduler.kpiTotal": "任務總數",
  "scheduler.kpiEnabled": "已啟用",
  "scheduler.kpiRunning": "執行中",
  "scheduler.kpiFailed": "近期異常",
  "scheduler.tasksHeading": "任務清單",
  "scheduler.recentRunsHeading": "近期執行紀錄",
  "scheduler.configHeading": "任務設定",
  "scheduler.historyHeading": "執行歷程",
  "scheduler.noRunsYet": "此任務尚未執行過。",
  "scheduler.taskNotFound": "找不到該排程任務。",
  "scheduler.runNow": "立即執行",
  "scheduler.cancelRun": "取消執行",
  "scheduler.enable": "啟用",
  "scheduler.disable": "暫停",
  "scheduler.confirmDelete": "確認刪除",
  "scheduler.nextRun": "下次執行",
  "scheduler.lastRun": "上次執行",
  "scheduler.runCount": "累計執行",
  "scheduler.openSession": "開啟會話",
  "scheduler.showOutput": "檢視輸出",
  "scheduler.hideOutput": "收合輸出",
  "scheduler.outputLabel": "執行輸出",
  "scheduler.sectionType": "任務類型",
  "scheduler.sectionBasic": "基本資訊",
  "scheduler.sectionSchedule": "排程規則",
  "scheduler.sectionCommand": "指令設定",
  "scheduler.sectionAgent": "智慧體設定",
  "scheduler.fieldName": "任務名稱",
  "scheduler.namePlaceholderCommand": "例如：每日磁碟空間檢查",
  "scheduler.namePlaceholderAgent": "例如：工作日 PR 彙整巡檢",
  "scheduler.fieldDescription": "任務說明",
  "scheduler.descriptionPlaceholder": "選填，記錄此排程任務的用途",
  "scheduler.fieldEnabled": "建立後立即啟用排程",
  "scheduler.scheduleCron": "Cron 運算式",
  "scheduler.scheduleInterval": "固定間隔",
  "scheduler.scheduleOnce": "單次排程",
  "scheduler.preset5m": "每 5 分鐘",
  "scheduler.presetHourly": "每小時",
  "scheduler.presetDaily9": "每天 09:00",
  "scheduler.presetWeekdays9": "工作日 09:00",
  "scheduler.presetWeeklyMon": "每週一 09:00",
  "scheduler.fieldCronExpr": "Cron 運算式",
  "scheduler.cronHint": "標準 5 欄格式：分 時 日 月 週（本機時間），或使用 @hourly / @daily / @weekly。",
  "scheduler.cronRequired": "請輸入 5 欄 Cron 運算式。",
  "scheduler.nextRunsPreview": "接下來 5 次觸發時間",
  "scheduler.fieldIntervalValue": "每隔",
  "scheduler.fieldIntervalUnit": "時間單位",
  "scheduler.unitMinutes": "分鐘",
  "scheduler.unitHours": "小時",
  "scheduler.unitDays": "天",
  "scheduler.fieldOnceAt": "觸發時間",
  "scheduler.onceHint": "在指定的本機日期與時間執行一次，完成後自動暫停。",
  "scheduler.fieldMissedPolicy": "離線錯過策略",
  "scheduler.missedPolicyHint": "電腦休眠或應用程式關閉期間錯過排程時間時，恢復後的處理方式。",
  "scheduler.missedSkip": "略過已錯過的執行",
  "scheduler.missedRunOnce": "喚醒或啟動後補跑一次",
  "scheduler.fieldProject": "關聯專案",
  "scheduler.noProject": "不關聯專案",
  "scheduler.fieldCwd": "工作目錄",
  "scheduler.cwdHint": "留空時預設使用關聯專案目錄，未關聯專案則使用使用者家目錄。",
  "scheduler.fieldCommand": "Shell 指令",
  "scheduler.commandPlaceholder": "echo \"健康檢查通過\"",
  "scheduler.fieldShell": "Shell",
  "scheduler.defaultShell": "預設 Shell",
  "scheduler.fieldTimeout": "逾時時間（秒）",
  "scheduler.fieldAgent": "智慧體",
  "scheduler.selectAgent": "請選擇智慧體",
  "scheduler.fieldSessionMode": "會話模式",
  "scheduler.sessionModeHint": "選擇每次觸發建立新會話，或在同一持久會話中持續追加執行。",
  "scheduler.sessionModeNew": "每次建立新會話",
  "scheduler.sessionModeReuse": "重複使用同一會話",
  "scheduler.fieldTargetSession": "目標會話",
  "scheduler.autoCreateSession": "首次執行時自動建立",
  "scheduler.fieldPrompt": "任務提示詞",
  "scheduler.promptPlaceholder": "描述觸發後希望智慧體執行的具體任務…",
  "scheduler.statusScheduled": "等待排程",
  "scheduler.statusPaused": "已暫停",
  "scheduler.status.running": "執行中",
  "scheduler.status.success": "成功",
  "scheduler.status.error": "失敗",
  "scheduler.status.cancelled": "已取消",
  "scheduler.status.timeout": "逾時",
  "scheduler.trigger.schedule": "排程觸發",
  "scheduler.trigger.manual": "手動執行",
  "scheduler.trigger.catchup": "離線補跑",
  "scheduler.trigger.cli": "命令列觸發",
  "scheduler.everySeconds": (n: number) => `每 ${n} 秒`,
  "scheduler.everyMinutes": (n: number) => `每 ${n} 分鐘`,
  "scheduler.everyHours": (n: number) => `每 ${n} 小時`,
  "scheduler.everyDays": (n: number) => `每 ${n} 天`,
  "scheduler.errorNameRequired": "請輸入任務名稱。",
  "scheduler.errorIntervalInvalid": "請輸入有效的正整數間隔。",
  "scheduler.errorOnceInvalid": "請選擇有效的日期與時間。",
  "scheduler.errorCommandRequired": "請輸入要執行的 Shell 指令。",
  "scheduler.errorAgentRequired": "請選擇一個智慧體。",
  "scheduler.errorPromptRequired": "請輸入給智慧體的提示詞。",
  "tree.gitOpenPanel": "開啟 Git 面板",
  "tree.gitSwitchBranchMenu": "切換 / 新增分支…",
  "tree.gitSwitchBranchTitle": "切換或新增分支",
  "tree.gitCurrentBranch": (branch: string) => `目前分支：${branch}`,
  "tree.gitDetachedHead": "分離 HEAD",
  "tree.gitSwitchTab": "切換分支",
  "tree.gitCreateBranchTab": "新增分支",
  "tree.gitTargetBranchLabel": "目標分支",
  "tree.gitNewBranchNameLabel": "分支名稱",
  "tree.gitBaseBranchLabel": "基底分支",
  "tree.gitBranchCurrentTag": "目前",
  "tree.gitBranchWorktreeTag": "已於 worktree 檢出",
  "tree.gitNoOtherBranches": "目前沒有可切換的其他本機分支。",
  "tree.gitSwitchConfirm": "切換分支",
  "tree.gitCreateBranchConfirm": "建立並切換",
  "tree.gitBranchExists": (branch: string) => `分支「${branch}」已存在。`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `分支「${branch}」已在其他 worktree 中檢出。`,
  "tree.gitBranchDirtyError": "工作區有未提交的變更，切換分支將會覆寫這些內容。請先提交或捨棄變更。",
  "tree.gitBranchInvalidName": "請輸入有效的分支名稱。",
  "tree.gitBranchNotFound": "找不到所選分支。",
  "tree.gitBranchSwitchFailed": "目前無法切換分支，請檢查未提交變更或進行中的 Git 操作後再試一次。",
  "tree.gitFetchDone": "已擷取遠端最新資訊。",
  "tree.gitPullDone": "已提取最新變更。",
  "tree.gitPushDone": "已推送至遠端倉庫。",
  "tree.gitPullDiverged": "本機與遠端分支已分歧，請開啟 Git 面板選擇以變基或合併方式提取。",
  "tree.gitPushRejected": "遠端包含較新的提交，請先提取後再推送。",
  "tree.gitNoRemote": "目前尚未設定遠端倉庫或上游分支。",
  "tree.gitSyncDirtyError": "工作區有未提交的變更，請先在 Git 面板中提交或捨棄變更。",
  "tree.gitSyncFailed": "無法完成同步，請檢查網路連線或開啟 Git 面板查看狀態。",
  "settings.chatPromptSuggestions": "提示詞建議",
  "settings.chatPromptSuggestionsHint": "在 Claude Code 中顯示下一則訊息的建議。建議產生設定的變更將在下次啟動 Claude Code 時生效。",
  "chat.promptSuggestionHint": "Tab 插入",
  "plugins.uploadArchive": "上傳壓縮檔…",
  "connect.passwordlessDetected": "已識別免密碼端對端加密配對連結。",
  "remoteClose.title": (host: string) => `中斷與 ${host} 的連線`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(`${agents} 個執行中的智慧體工作階段`);
    if (terminals > 0) parts.push(`${terminals} 個執行中的終端機`);
    return parts.length > 0 ? `目前遠端主機有 ${parts.join("與 ")}。` : "目前遠端主機仍有執行中的工作階段。";
  },
  "remoteClose.body": "選擇「停止服務」會關閉遠端服務並終止此工作區內的所有作用中工作階段；選擇「保持背景執行」僅會關閉此視窗，下次連線時將自動沿用並保留現有工作階段。",
  "remoteClose.rememberKeep": "記住此主機的選擇（一律保持背景執行）",
  "remoteClose.rememberKeepHint": "下次關閉此主機視窗時直接中斷連線，不再顯示確認視窗。",
  "remoteClose.stopServer": "停止服務",
  "remoteClose.keepRunning": "保持背景執行",
  "conn.sshServerStopped": "遠端服務已停止（主機可能已重新啟動）。",
  "conn.restartServer": "重新啟動服務並連線",
};

export default zhTW;
