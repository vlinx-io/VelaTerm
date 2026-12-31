//! Japanese dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.

import type en from "./en";
import assist from "../assist/ja.ts";

const ja: typeof en = {
  "panel.turnStats": "ターンの統計",
  "panel.fileCount": (n: number) => `${n} 個のファイル`,
  "panel.showChangedFiles": "このターンで変更したファイルを表示",
  "panel.noFilesChanged": "このターンで編集したファイルはありません。",
  "panel.shellEditsNotListed": "シェルコマンドによる変更は一覧に含まれません。",
  "panel.usageShowScope": (scope: string) => `${scope} を表示`,
  "panel.usageHideScope": (scope: string) => `${scope} を非表示`,
  "panel.droid.sessionTitle": "セッションの使用量",
  "panel.droid.credits": "クレジット",
  "panel.droid.tokens": "トークン",
  "panel.droid.note": "この会話の Factory クレジットとトークン（サブエージェント分を含む）。独自の（BYOK）モデルでの会話はクレジットが 0 と記録されますが、トークンは数えられます。",
  "panel.droid.waiting": "最初の返信後に表示されます",
  "panel.amp.sessionTitle": "セッションの課金",
  "panel.amp.cost": "コスト",
  "panel.amp.tokens": "トークン",
  "panel.amp.requests": "リクエスト",
  "panel.amp.costNote": "Amp 自身が請求した分のみです。連携済みのサブスクリプションや独自の API キー経由の利用は含まれません。",
  "panel.amp.waiting": "最初の返信後に表示されます",
  "translation.swap": "言語を入れ替え",
  "translation.openai": "OpenAI 互換",
  "translation.bing": "Bing 翻訳（API キー不要）",
  "translation.bingHint": "Bing の無料翻訳を利用します。API キーや Microsoft アカウントは不要です。",
  "translation.google": "Google 翻訳（API キー不要）",
  "translation.googleHint": "Google の無料翻訳を利用します。API キーや Google アカウントは不要です。",
  "translation.rateLimited": "翻訳リクエストが多すぎます。しばらくしてからもう一度お試しください。",
  "translation.saved": "設定を保存しました。",

  "translation.title": "翻訳",
  "translation.enable": "翻訳を有効にする",
  "translation.visibility": "この機能を有効にすると、会話に翻訳用の操作が表示されます。",
  "translation.defaultEnabled": "翻訳を初期設定で有効にする",
  "translation.defaultEnabledHint": "翻訳設定を個別に保存していない会話に適用されます。変更は自動的に保存されます。",
  "translation.conversationKinds": "翻訳を使用するエージェントの種類",
  "translation.conversationKindsHint": "選択した種類のエージェントとの会話でのみ、翻訳の操作と自動翻訳が有効になります。変更は自動的に保存されます。",
  "translation.chooseConversationKinds": "エージェントの種類を選択",
  "translation.allConversationKinds": "すべてのエージェントの種類",
  "translation.kindSaveFailed": "エージェントの種類を保存できませんでした。現在の選択はまだ保存されていません。",
  "translation.noConversationKinds": "エージェントの種類が選択されていないため、すべての会話で翻訳の操作が非表示になります。",
  "translation.engine": "翻訳エンジン",
  "translation.api": "API サービス",
  "translation.service": "保存済みサービス",
  "translation.newService": "サービスを追加",
  "translation.editService": "サービスを編集",
  "translation.name": "サービス名",
  "translation.protocol": "プロトコル",
  "translation.apiKey": "API キー",
  "translation.copyKey": "APIキーをコピー",
  "translation.keyCopied": "APIキーをコピーしました",
  "translation.showKey": "APIキーを表示",
  "translation.hideKey": "APIキーを非表示",
  "translation.keyConfigured": "APIキー設定済み",
  "translation.keyNotConfigured": "APIキー未設定",
  "translation.deleteServiceConfirm": "このサービスと保存済みのAPIキーを削除しますか？",
  "translation.saveConfig": "設定を保存",
  "translation.test": "接続をテスト",
  "translation.testHint": "保存済みの設定を使って、英語の例文「Connection test.」をドイツ語に翻訳します。",
  "translation.testSuccess": "接続テストに成功しました。",
  "translation.hostOnly": "翻訳サービスはホストのデスクトップで設定してください。",
  "translation.configure": "設定で翻訳を構成してください。",
  "translation.languages": "翻訳言語",
  "translation.moreSettings": "その他の設定",
  "translation.source": "翻訳元の言語",
 "translation.target": "翻訳先の言語",
  "translation.chooseTarget": "翻訳する前に、翻訳先の言語を選択してください。",
  "translation.auto": "自動検出",
  "translation.outgoing": "送信前に翻訳",
  "translation.replies": "返信を翻訳",
  "translation.replySource": "返信の翻訳元言語",
  "translation.replyTarget": "返信の翻訳先言語",
  "translation.replyDisplay": "返信の表示方法",
  "translation.original": "原文",
  "translation.translation": "訳文",
  "translation.both": "両方",
  "translation.immersive": "原文と訳文を交互に表示",
  "translation.copyBoth": "原文と訳文をコピー",
  "translation.copyTranslation": "訳文をコピー",
  "translation.copiedBoth": "原文と訳文をコピーしました",
  "translation.copiedTranslation": "訳文をコピーしました",
  "translation.duration": (time: string) => `翻訳時間: ${time}`,
  "translation.translating": "翻訳中…",
  "translation.failed": "翻訳に失敗しました。メッセージは送信されていません。",
  "translation.canceled": "翻訳をキャンセルしました。メッセージは送信されていません。",
  "translation.cancel": "翻訳をキャンセル",
  "translation.retry": "翻訳を再試行",
  "translation.sendOriginal": "原文を送信",
  "translation.sent": "送信した訳文",
  "translation.showSent": "送信した訳文を表示",
  "translation.hideSent": "送信した訳文を閉じる",
  "translation.stale": "この訳文は以前の原文、言語設定またはエンジン設定に対応しています。",
  "translation.unavailable": "翻訳を利用できません。選択したエージェントまたはサービスを確認してください。",
  "translation.invalid": "翻訳設定と言語の選択を確認してください。",
  "translation.structure": "訳文でメッセージの構造を保持できませんでした。再試行してください。",
  "translation.network": "翻訳サービスを利用できません。もう一度お試しください。",
  "translation.paymentRequired": "翻訳サービスの利用にはお支払いが必要です（HTTP 402）。API アカウントの残高または支払い状況を確認してください。",

  "tree.orchestrationMenu": "オーケストレーションセッション",
  "tree.orchestrationInfo": "オーケストレーション情報",
  "tree.newPlanExecuteSession": "オーケストレーションセッションを新規作成…",
  "tree.bindPlanExecuteWorkflow": "オーケストレーションセッションに設定…",
  "tree.bindAsExecutorWorkflow": "実行セッションに設定…",
  "tree.bindPlanExecuteSelected": "選択したセッションをオーケストレーションに設定…",
  "tree.bindAsExecutorsSelected": "選択したセッションを実行セッションに設定…",
  "bindPlanExecute.title": "オーケストレーションの割り当て",
  "bindPlanExecute.intro": "既存の会話セッションを指揮セッションに設定し、必要に応じて既存の会話セッションを実行セッションとして紐付けます。",
  "bindPlanExecute.planSessionLabel": "指揮セッション",
  "bindPlanExecute.planPlaceholder": "指揮セッションを選択…",
  "bindPlanExecute.planSessionHint": "オーケストレーションを統括し、実行報告を受け取る会話ビューのセッションを選択してください。",
  "bindPlanExecute.execSessionsLabel": "実行セッション",
  "bindPlanExecute.execPlaceholder": "未選択（配信時に作成）",
  "bindPlanExecute.execSummary": (n: number) => `${n} 件の実行セッションを選択中`,
  "bindPlanExecute.execHintNone": "未選択のままにすると、指揮セッションがタスクを配信する際に実行セッションを新規作成します。",
  "bindPlanExecute.execHintSingle": "選択した実行セッションを単一タスクの実行担当としてそのまま再利用します。",
  "bindPlanExecute.execHintMultiple": (n: number) => `選択した ${n} 件の実行セッションを、この指揮セッション配下の並列タスクワークフローとして紐付けます。`,
  "bindPlanExecute.execHintExtend": (n: number) => `進行中のオーケストレーションに追加する実行セッションを 1 件以上選択してください（現在あと最大 ${n} 件まで同時実行可能。完了したタスクの枠は自動で解放されます）。`,
  "bindPlanExecute.execLimitError": (n: number) => `同時に実行できる実行セッションは最大 ${n} 件です。`,
  "bindPlanExecute.tagChild": "子セッション",
  "bindPlanExecute.tagExtendable": "実行セッションを追加可能",
  "bindPlanExecute.tagInWorkflow": "実行中のオーケストレーションに所属",
  "bindPlanExecute.tagNotChat": "会話ビュー以外",
  "bindPlanExecute.tagUnsupported": "非対応エージェント",
  "bindPlanExecute.reparentLabel": "実行セッションを指揮セッションの配下へ移動",
  "bindPlanExecute.reparentHint": "同一プロジェクト内の選択した実行セッションを、サイドバーツリーで指揮セッションの直下に整理します。",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `この指揮セッションには進行中のオーケストレーションがあります（現在 ${tasks} 件のタスクが実行中、あと最大 ${remaining} 件まで同時追加可能）。`,
  "bindPlanExecute.lockedReviewEnabled": "このオーケストレーションでは独立したレビューが有効で固定されています。",
  "bindPlanExecute.lockedReviewDisabled": "このオーケストレーションでは独立したレビューが無効で固定されています。",
  "bindPlanExecute.lockedReviewLegacy": "このオーケストレーションでは従来の指揮・検証プロトコルが使用されています。",
  "bindPlanExecute.promptLabel": "タスクまたは補足指示（任意）",
  "bindPlanExecute.promptHint": "任意入力です。空欄の場合は、指揮セッションの現在の会話文脈をもとに整理と配信を続行します。",
  "bindPlanExecute.submit": "オーケストレーションを設定",
  "bindPlanExecute.submitExtend": "実行セッションを追加",
  "bindPlanExecute.binding": "設定中…",
  "bindPlanExecute.footerHint": "既存の会話履歴はそのまま保持され、指揮セッションにオーケストレーション手順が送信されます。",
  "bindPlanExecute.plannerRequired": "条件を満たす指揮セッションを選択してください。",
  "bindPlanExecute.extendExecRequired": "進行中のオーケストレーションに追加する実行セッションを 1 件以上選択してください。",
  "bindPlanExecute.deliveryBlocked": "オーケストレーションは保存されましたが、指揮セッションへの通知に失敗しました。再試行して送信してください。",
  "orchInfo.title": "オーケストレーション詳細",
  "orchInfo.intro": "このオーケストレーションに参加している指揮・レビュー・実行セッションを確認します。",
  "orchInfo.refresh": "更新",
  "orchInfo.loading": "オーケストレーション詳細を読み込んでいます…",
  "orchInfo.loadFailed": "オーケストレーション詳細を読み込めませんでした。もう一度お試しください。",
  "orchInfo.empty": "このセッションはどのオーケストレーションにも属していません。",
  "orchInfo.workflowsLabel": "オーケストレーション一覧",
  "orchInfo.workflowTab": (n: number) => `ワークフロー #${n}`,
  "orchInfo.workflowId": "ワークフロー ID",
  "orchInfo.copyWorkflowId": "ワークフロー ID をコピー",
  "orchInfo.copySessionId": "セッション ID をコピー",
  "orchInfo.round": (n: number) => `ラウンド ${n}`,
  "orchInfo.currentSession": "現在",
  "orchInfo.archived": "アーカイブ済み",
  "orchInfo.sessionMissing": "このセッションはすでに利用できません。",
  "orchInfo.queuedCount": (n: number) => `${n} 件待機中`,
  "orchInfo.worktreeLabel": (name: string) => `ワークツリー: ${name}`,
  "orchInfo.plannerRole": "指揮セッション",
  "orchInfo.reviewerRole": "レビューセッション",
  "orchInfo.executorsRole": "実行セッション",
  "orchInfo.ownerRole": "開始元セッション",
  "orchInfo.executorCount": (n: number) => `全 ${n} 件`,
  "orchInfo.reviewerPending": "未作成です。実行報告が提出されると自動的に作成されます。",
  "orchInfo.reviewerDisabled": "このオーケストレーションでは独立レビューが無効です。",
  "orchInfo.reviewerLegacy": "旧方式：指揮セッションが直接確認を行います。",
  "orchInfo.executorPending": "未作成です。指揮セッションがタスクを割り当てると自動的に作成されます。",
  "orchInfo.taskLabel": "タスク",
  "orchInfo.summaryLabel": "概要",
  "orchInfo.footerHint": "上の有効なセッションから「開く」を選ぶと、その会話に直接移動できます。",
  "orchInfo.state.planning": "計画中",
  "orchInfo.state.executing": "実行中",
  "orchInfo.state.reported": "報告済み",
  "orchInfo.state.reviewing": "レビュー中",
  "orchInfo.state.summarizing": "集約中",
  "orchInfo.state.awaitingConfirmation": "確認待ち",
  "orchInfo.state.blocked": "ブロック中",
  "orchInfo.state.completed": "完了",
  "orchInfo.state.stopped": "停止済み",
  "orchInfo.reviewMode.enabled": "独立レビュー有効",
  "orchInfo.reviewMode.disabled": "独立レビュー無効",
  "orchInfo.reviewMode.legacy": "旧式（指揮セッション確認）",
  "orchInfo.reviewStatus.pending": "レビュー待ち",
  "orchInfo.reviewStatus.passed": "レビュー通過",
  "orchInfo.reviewStatus.changesRequested": "修正依頼中",
  "orchInfo.reviewStatus.blocked": "レビュー停止",
  "orchInfo.worktree.shared": "共有ワークツリー",
  "orchInfo.worktree.each": "個別ワークツリー",
  "launch.splitTasks": "複数のタスクに自動分割",
  "launch.splitTasksHint": "指揮セッションが独立したタスクを提案します。実行前に、各タスクの指示、エージェント、モデル、推論の強度を確認できます。",
  "launch.splitReview": "実行タスクの確認",
  "launch.splitReviewHint": "指揮セッションがすべてのタスクを調整します。独立したレビューの有無はオーケストレーション設定に従います。確認後に実行を開始します。",
  "launch.splitConfirmed": "これらのタスクは確認済みです。",
  "launch.splitClosed": "この提案は確認待ちではありません。",
  "launch.splitRetry": "未配信のメッセージを再送",
  "launch.splitSharedDirectory": "すべての実行セッションは指揮セッションの作業ディレクトリを使用します。ワークツリーを有効にした場合は、そのワークツリーを共有します。",
  "launch.createIn": "作成先",
  "launch.workingDirectory": "作業ディレクトリのパス",
  "launch.createAndStart": "作成して起動",
  "launch.planExecuteTaskHint": "指揮セッションに必要なタスクの目的、要件、受け入れ基準を入力してください。",
  "launch.planExecuteResult": "まず指揮セッションを開始し、準備が整ったら実行セッションを作成します。",
  "launch.planExecuteWorktreeHint": "新しいワークツリーは現在のコミットから作成され、未コミットの変更は含まれません。作成に失敗した場合、該当セッションは起動しません。",
  "launch.workflowDirectorySharedHint": "すべてのオーケストレーションセッションで、新しいディレクトリとブランチを共有します。",
  "launch.workflowDirectoryEachHint": "指揮セッションと各実行セッションに、それぞれ専用のワークツリーとブランチを作成します。",
  "launch.legacyPlanTitle": "指揮と検証",
  "launch.planTitle": "指揮",
  "launch.reviewTitle": "レビュー",
  "launch.reviewEnabled": "独立したレビューを有効にする",
  "launch.reviewEnabledHint": "別のレビュー担当が実行報告を確認し、修正を依頼します。指揮セッションは進捗を把握し、成果をまとめます。",
  "launch.reviewDisabledHint": "実行報告は指揮セッションに直接送られ、成果をまとめるために使われます。独立したレビューは行われません。",
  "chat.origin.review": "レビュー",
  "launch.execTitle": "実行",
  "launch.legacyPlanExecuteIntro": "専用の指揮セッションが作業を指示し、結果を検証して、実行セッションに修正を依頼します。",
  "launch.planExecuteIntro": "指揮セッションが作業を整理し、成果をまとめます。独立したレビューは任意です。",
  "chat.origin.plan": "指揮",
  "chat.origin.exec": "実行",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "呼び出し元",
  "knowledge.callees": "呼び出し先",
  "knowledge.explore": "コード探索",
  "knowledge.exploreHint": "機能や呼び出しの流れを説明するか、ファイル名・シンボル名を入力…",
  "knowledge.impact": "影響分析",
  "knowledge.path": "呼び出し経路",
  "knowledge.target": "到達先のシンボルを検索…",
  "knowledge.depth": "探索の深さ",
  "knowledge.noPath": "インデックスに有向の呼び出し経路が見つかりませんでした。",
  "knowledge.watching": "自動同期が有効",
  "knowledge.onDemand": "クエリ前に同期",
  "knowledge.overview": "概要",
  "knowledge.uncertain": "推定された関係",
  "knowledge.kind": "シンボルの種類",
  "knowledge.language": "言語",
  "knowledge.results": "結果",
  "knowledge.resultLarge": "結果が大きすぎるため表示できません。検索範囲を絞るか、探索の深さを下げてください。",
  "knowledge.queryFailed": "コードのクエリに失敗しました。再試行するか、インデックスを同期してください。",
  "knowledge.liveHelp": "クエリプロセスの実行中はファイルの変更を同期します。アイドル状態で終了した後は、次のクエリの前に変更を反映します。",
  "knowledge.startHelp": "インデックスを有効にすると、コードの検索、呼び出しの追跡、変更の影響分析ができます。分析はバックエンドで行われ、AI モデルは使用しません。",
  "knowledge.title": "コードグラフ",
  "knowledge.intro": "コードの関係を調べ、保存された設計判断と関連付けます。",
  "knowledge.setup": "このバックエンドに CodeGraph をインストールすると、プロジェクトのインデックスを有効にできます。",
  "knowledge.downloadNotice": "検証済みの CodeGraph ランタイムを GitHub からダウンロードします。コードの解析はこのマシン内で行われ、テレメトリーと更新確認は無効です。",
  "knowledge.install": "CodeGraph をダウンロード",
  "knowledge.installing": "ダウンロードしてインストール中…",
  "knowledge.directory": "作業ディレクトリ",
  "knowledge.enable": "インデックスを有効化",
  "knowledge.disable": "インデックスを無効化",
  "knowledge.sync": "同期",
  "knowledge.ready": "利用可能",
  "knowledge.disabled": "無効",
  "knowledge.indexing": "インデックス作成中…",
  "knowledge.syncing": "同期中…",
  "knowledge.failed": "失敗",
  "knowledge.symbols": "シンボル",
  "knowledge.files": "ファイル",
  "knowledge.edges": "関係",
  "knowledge.search": "シンボルやファイルパスを検索…",
  "knowledge.searchButton": "検索",
  "knowledge.noResults": "一致するシンボルはありません。",
  "knowledge.selectSymbol": "シンボルを選択すると、ソース、関係、関連するナレッジ記事を表示します。",
  "knowledge.source": "ソース",
  "knowledge.incoming": "入力側の関係",
  "knowledge.outgoing": "出力側の関係",
  "knowledge.noEdges": "インデックスに関係がありません。",
  "knowledge.analysisNote": "関係は静的解析によるものであり、不完全または不確かな場合があります。",
  "knowledge.changed": "検索中にファイルが変更されました。行番号の利用や確認の記録を行う前に、再度同期してください。",
  "knowledge.truncated": "表示件数を制限しています。一部の関係やソース行は表示されていません。",
  "knowledge.linkMemory": "記事を関連付ける",
  "knowledge.chooseMemory": "ナレッジ記事を選択",
  "knowledge.noLinks": "コードとの関連付けはありません。シンボルの詳細から記事を関連付けられます。",
  "knowledge.inspect": "コードと記事を確認",
  "knowledge.unlink": "関連付けを削除",
  "knowledge.codeReferences": "コードへの参照",
  "knowledge.refresh": "再読み込み",
  "knowledge.current": "変更なし",
  "knowledge.review": "要確認",
  "knowledge.unavailable": "利用不可",
  "knowledge.reviewHelp": "この記事と表示中のコードを照合してください。確認すると現在のファイルバージョンを記録します。記事の本文は変更しません。",
  "knowledge.confirmReview": "確認済みにする",
  "knowledge.agentHint": "エージェントはこの作業ディレクトリで vkb search \"トピック\" を実行できます。有効なインデックスを同期し、コードとナレッジ記事を分けて返します。",
  "knowledge.busy": "インデックス処理を実行中です。このページを閉じることも、インデックスを無効にして処理を停止することもできます。",
  "knowledge.disabledHelp": "コードを検索するには、このディレクトリのインデックスを有効にしてください。無効にしてもインデックスと記事の関連付けは保持されます。",
  "knowledge.conflict": "コードまたは記事が変更されました。両方を再読み込みしてから関連付けを保存してください。",
  "knowledge.symbolMissing": "シンボルまたはソースを取得できません。同期してから再検索してください。",
  "knowledge.directoryMissing": "作業ディレクトリが存在しないか、変更されています。プロジェクトとセッションのパスを確認してください。",
  "knowledge.partial": "インデックスが不完全です。再度同期し、ソースファイルを読み取れるか確認してください。",
  "knowledge.interrupted": "前回の処理は中断されました。同期して再試行してください。",
  "knowledge.checksum": "ダウンロードのチェックサムが一致しません。ランタイムはインストールされていません。",
  "knowledge.downloadFailed": "CodeGraph をダウンロードできません。バックエンドから GitHub への接続を確認して再試行してください。",
  "knowledge.timeout": "インデックス処理がタイムアウトしました。リポジトリの規模を確認して再試行してください。",
  "knowledge.error": "操作に失敗しました。バックエンドのディレクトリへのアクセス権とランタイムを確認して再試行してください。",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "プロジェクトとセッション",
  "memory.up": "1つ上の階層へ",
  "memory.manualGroup": "手動作成",
  "memory.legacyGroup": "過去に統合された項目",
  "memory.unknownProject": "元のプロジェクトが不明",
  "nb.addLink": "リンクを挿入",
  "nb.attach": "添付ファイルを追加",
  "nb.browse": "参照",
  "nb.chooseNote": "最初のノートを作成",
  "nb.closeHint": "このナレッジベースを一覧から外します。ディスク上のファイルは残ります。",
  "nb.closeVault": "ナレッジベースを閉じる",
  "nb.conflict": "ファイルが外部で変更されました。編集中の内容は保持されています。ファイルを再読み込みするか、新しいノートとして保存してください。",
  "nb.copyTo": "ローカルナレッジベースにコピー",
  "nb.createVault": "ナレッジベースを作成",
  "nb.destination": "移動先のパス",
  "nb.download": "ダウンロード",
  "nb.downloadHint": "添付ファイルをダウンロードして、別のアプリで開けます。",
  "nb.empty": "フォルダーを開くか、ナレッジベースを新規作成して記録を始めましょう。",
  "nb.emptyImport": "読み込み可能なファイルが選択されていません。",
  "nb.emptyNotes": "ノートは Markdown ファイルとして保存されます。",
  "nb.emptyOutline": "文書の見出しがここに表示されます。",
  "nb.emptyTrash": "ごみ箱は空です。",
  "nb.error": "ナレッジベースにアクセスできません。接続とフォルダーを確認して、もう一度お試しください。",
  "nb.exists": "移動先または同名のファイルが既に存在します。別の名前かフォルダーを選んでください。",
  "nb.favorites": "お気に入り",
  "nb.files": "ファイル",
  "nb.folder": "フォルダー",
  "nb.generatedHint": "セッションから整理されたナレッジで、出典と変更履歴も確認できます。",
  "nb.homeHint": "セッションナレッジベースとローカルナレッジベースを閲覧できます。",
  "nb.homeSearch": "セッションのナレッジとローカルノートを検索…",
  "nb.layout": "レイアウト",
  "nb.layoutCards": "カード",
  "nb.layoutList": "リスト",
  "nb.loadMore": "さらに読み込む",
  "nb.import": "読み込む",
  "nb.importFiles": "ファイルを選択",
  "nb.importFolder": "フォルダーを選択",
  "nb.importHint": "選択したフォルダーにファイルをコピーします。既存のファイルは上書きせず、非表示の設定フォルダーはスキップします。",
  "nb.imported": "読み込み済み",
  "nb.imports": "インポート履歴",
  "nb.importsEmpty": "インポート履歴はまだありません。",
  "nb.importRoot": "ナレッジベースのルート",
  "nb.importBusy": "このナレッジベースでは既にインポートを実行中です。",
  "nb.importDelete": "記録を削除",
  "nb.importDeleteConfirm": "このインポート記録を削除しますか？ インポート済みのファイルは削除されません。",
  "nb.importDone": "インポートが完了しました",
  "nb.importDuration": (seconds: string) => `${seconds} 秒`,
  "nb.importFailed": "インポートに失敗しました",
  "nb.importFilePending": "未インポート",
  "nb.importHideFiles": "ファイルを隠す",
  "nb.importInterruptedHint": "インポートは完了する前に停止しました。",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total} ファイル`,
  "nb.importShowFiles": (count: string) => `ファイル（${count}）`,
  "nb.importSkipHidden": "隠しファイルまたはフォルダー",
  "nb.importStatusCancelled": "キャンセル済み",
  "nb.importStatusCompleted": "完了",
  "nb.importStatusFailed": "失敗",
  "nb.importStatusInterrupted": "中断",
  "nb.importStatusRunning": "インポート中",
  "nb.incomplete": "操作を完了できませんでした。ファイルを確認して、もう一度お試しください。",
  "nb.info": "ノートの詳細",
  "nb.invalid": "名前またはパスが無効です。",
  "nb.links": "リンク先",
  "nb.local": "ローカルファイル",
  "nb.localVaults": "ローカルナレッジベース",
  "nb.move": "名前の変更・移動",
  "nb.moveHint": "ナレッジベースのルートからの相対パスを入力してください。ファイルやフォルダーの移動時に、既存のノートのリンクも更新します。",
  "nb.name": "名前",
  "nb.newFolder": "新規フォルダー",
  "nb.newNote": "新規ノート",
  "nb.noLinks": "リンクされたノートはありません。",
  "nb.tags": "タグ",
  "nb.notes": "ノート",
  "nb.openVault": "ナレッジベースを開く",
  "nb.outline": "アウトライン",
  "nb.quickOpen": "クイックオープン",
  "nb.readOnly": "このファイルは UTF-8 の Markdown ノートとして編集できません。",
  "nb.recent": "最近のノート",
  "nb.restore": "復元",
  "nb.reload": "ファイルを再読み込み",
  "nb.root": "フォルダーのパス",
  "nb.rootHint": "接続先のコンピューターにあるフォルダーを選んでください。既存の Markdown ファイルと添付ファイルは移動しません。",
  "nb.saveCopy": "新しいノートとして保存",
  "nb.saved": "ファイルに保存済み",
  "nb.saving": "保存中…",
  "nb.search": "ノートを検索…",
  "nb.searchAllVaults": "すべてのナレッジベース",
  "nb.searchCount": (count: string) => `${count} 件の結果`,
  "nb.searchEmpty": "一致するノートはありません。",
  "nb.searchEmptyAll": "一致するものはありません。",
  "nb.searchFuzzy": "完全一致はありません。近似の結果を表示しています。",
  "nb.searchLine": (line: string) => `${line} 行目`,
  "nb.searchMatches": (count: string) => `${count} 件一致`,
  "nb.searchMore": "先頭の結果のみ表示しています。キーワードを絞り込むと残りを確認できます。",
  "nb.searchRelated": "関連ノート",
  "nb.searchResults": "検索結果",
  "nb.searchScope": "検索範囲",
  "nb.searchThisVault": "このナレッジベース",
  "nb.skipped": "スキップ済み",
  "nb.split": "分割表示",
  "nb.tooLarge": "ファイルまたは選択した内容がナレッジベースの上限を超えています。",
  "nb.trash": "ごみ箱",
  "nb.trashHint": "この項目をナレッジベースのごみ箱に移動します。後で復元できます。",
  "nb.unsaved": "未保存の変更",
  "nb.vaults": "ナレッジベース",
  "nb.view": "表示モード",
  "nb.welcome": "自分のナレッジベース",
  "nb.welcomeText": "自由に書き、考えをつなぎ、通常のローカルファイルでノートを管理できます。既存の Markdown フォルダーを開くか、新しいナレッジベースに資料を読み込みましょう。",
  "memory.globalMemory": "セッションナレッジベース",
  "memory.collections": "アーカイブ済みセッション",
  "memory.collectionConversation": "会話",
  "memory.collectionEmptyEntries": "この会話にはまだナレッジ記事がありません。",
  "memory.collapseAllProjects": "すべてのプロジェクトを折りたたむ",
  "memory.expandAllProjects": "すべてのプロジェクトを展開する",
  "memory.title": "ナレッジベース",
  "memory.add": "ナレッジベースに追加",
  "memory.intro": "プロジェクトとセッションごとに知識を整理します。保存された記事は元の情報の変更に連動せず、手動で編集できます。",
  "memory.entries": "ナレッジ記事",
  "memory.emptyJobs": "整理履歴はまだありません。",
  "memory.jobs": "整理履歴",
  "memory.empty": "一致する記事はありません。セッションから記事を生成するか、手動で作成してください。",
  "memory.emptyDetail": "記事を選択すると、内容、関連項目、出典を確認できます。",
  "memory.new": "記事を新規作成",
  "memory.titleField": "タイトル",
  "memory.summary": "概要",
  "memory.content": "本文（Markdown）",
  "memory.tags": "タグ（カンマ区切り）",
  "memory.related": "関連記事",
  "memory.sources": "出典",
  "memory.history": "変更履歴",
  "memory.restore": "この版を復元",
  "memory.restoreConfirm": "この版を新しいバージョンとして復元しますか？現在の版も履歴に残ります。",
  "memory.deleteConfirm": "この記事と変更履歴を削除しますか？元のセッションは削除されません。",
  "memory.groupDeleteConfirm": (count: string) => `このグループのナレッジ記事 ${count} 件をすべて削除しますか？プロジェクトまたはセッション自体は残ります。`,
  "memory.export": "Markdown をエクスポート",
  "memory.selectAgent": "エージェント",
  "memory.model": "モデル（任意）",
  "memory.modelHint": "空欄の場合、エージェントに設定されたモデルを使用します。",
  "memory.compile": "整理して保存",
  "memory.compileHelp": "選択したエージェントがこのセッションを整理します。再生成すると、このセッションから生成済みの項目が手動での編集内容も含めて上書きされます。セッションのテキストは、設定済みのエージェントを通じてモデルに送信されます。",
  "memory.unavailable": "未インストールまたは未設定",
  "memory.allTags": "すべてのタグ",
  "memory.updated": "更新日時順",
  "memory.titleSort": "タイトル順",
  "memory.sourceNote": "整理に使用した会話のテキストを保存したスナップショットです。元のセッションを削除しても閲覧できます。",
  "memory.noKnowledge": "再利用できる知識は抽出されませんでした。このセッションから生成済みの項目は削除されました。",
  "memory.queued": "開始待ち",
  "memory.cancelling": "キャンセル中",
  "memory.schedulingHint": "異なるセッションは並行して整理できます。再度送信すると、このセッションの未完了のタスクをキャンセルし、新しいタスクに置き換えます。",
  "memory.waitingHint": "このセッションの前のタスクが停止すると、自動的に開始します。",
  "memory.running": "処理中",
  "memory.completed": "完了",
  "memory.failed": "失敗",
  "memory.cancelled": "キャンセル済み",
  "memory.extract": "テーマを抽出中",
  "memory.merge": "知識を統合中",
  "memory.commit": "記事を保存中",
  "memory.done": "保存済み",
  "memory.closeHint": "整理中にこのウィンドウを閉じても処理は続きます。整理履歴で進捗を確認できます。",
  "memory.conflict": "操作中にこの記事が変更されました。再読み込みしてからやり直してください。今回の変更は保存されていません。",
  "memory.duplicate": "同じタイトルの記事が既にあります。その記事を開いて内容を統合してください。",
  "memory.notFound": "この記事、出典、または処理は存在しません。",
  "memory.noTranscript": "このセッションには読み取り可能な会話がありません。",
  "memory.agentUnavailable": "選択したエージェントを利用できません。設定で実行ファイルのパスを確認してください。",
  "memory.invalid": "無効な項目またはリンクがあります。タイトル、本文、関連記事を確認してください。",
  "memory.processFailed": "エージェントが整理を完了できませんでした。ログイン状態、モデル、CLI 設定を確認して再試行してください。",
  "memory.timeout": "エージェントがタイムアウトしました。利用可能なモデルに変更するか、会話を短くして再試行してください。",
  "memory.interrupted": "整理処理が中断されました。保存済みの出典スナップショットから再試行できます。",
  "memory.tooLarge": "出典、コンテキスト、または出力が対応サイズを超えています。内容の切り詰めや記事の保存は行われていません。",
  "memory.invalidOutput": "エージェントが無効な構造化データを返しました。保存は行われていません。再試行するか、別のエージェントを選択してください。",
  "memory.loadError": "ナレッジベースを読み込めません。接続を確認して再試行してください。",
  "memory.unsaved": "未保存の変更を破棄しますか？",
  "memory.source": "出典スナップショット",

  // ── Common ──
  "common.cancel": "キャンセル", // Cancel
  "common.confirm": "OK", // OK
  "common.delete": "削除", // Delete
  "common.save": "保存", // Save
  "common.create": "作成", // Create
  "common.close": "閉じる", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "Markdown 形式でコピー",
  "chat.copyEntireMessage": "メッセージ全体をコピー",
  "chat.quoteSelection": "返信に引用",
  "chat.imageViewOriginal": "元の画像を表示",
  "chat.imageCopy": "画像をコピー",
  "chat.imageSave": "画像を保存",
  "chat.imageActionFailed": "画像の操作に失敗しました。もう一度お試しください。",
  "chat.openInVelaTerm": "VelaTerm で開く",
  "chat.openWithDefaultApp": "既定のアプリで開く",
  "chat.openWithDefaultAppFailed": "既定のアプリでこのファイルを開けませんでした。",
  "clipboard.unresponsive":
    "クリップボードの提供元アプリが応答しないため、貼り付けできませんでした。しばらくしてからもう一度お試しください。",
  "service.restartedNotice":
    "バックグラウンドサービスが予期せず再起動したため、実行中だったセッションは停止しました。",
  "common.copy": "コピー", // Copy
  "common.cut": "切り取り", // Cut
  "common.paste": "貼り付け", // Paste
  "common.selectAll": "すべて選択", // Select All
  "common.copied": "コピーしました", // Copied
  "common.copyFailed": "コピーできませんでした。もう一度お試しください。",
  "chat.sync.connecting": "ホストに接続中…",
  "chat.sync.loading": "会話を同期中…",
  "chat.sync.slow": "ホストの応答を待っています",
  "chat.sync.retryingIn": (seconds: number) => `${seconds}秒後に再試行します…`,
  "chat.sync.failed": "同期できませんでした。読み込み済みのメッセージは引き続き表示できます。",
  "chat.sync.history": "以前のメッセージを読み込む",
  "chat.rail.title": "自分のメッセージ",
  "chat.rail.imageMessage": "画像メッセージ",
  "chat.rail.emptyMessage": "空のメッセージ",
  "chat.rail.loading": "過去のメッセージを読み込み中…",
  "chat.rail.unavailable": "このメッセージは利用できなくなりました。",
  "chat.rail.failed": "このメッセージを読み込めませんでした。",
  "chat.submission.updateRequired": "このクライアントからメッセージを送信するには、サーバーを更新してください。",
  "chat.submission.sending": "送信中…",
  "chat.submission.sent": "送信済み",
  "chat.submission.queued": "送信待ち",
  "chat.submission.failed": "送信に失敗しました",
  "chat.submission.unknown": "送信結果を確認できません",
  "chat.submission.stopPreviousAndRetry": "前のエージェントを停止して再試行",
  "chat.submission.check": "状態を確認",
  "common.retry": "再試行", // Retry
  "common.experimental": "実験的機能",
  "common.refresh": "更新", // Refresh
  "common.loading": "読み込み中…", // Loading…
  "common.prev": "前へ", // Previous
  "common.next": "次へ", // Next
  "common.on": "オン", // On
  "common.off": "オフ", // Off
  "common.gotIt": "OK", // Got it
  "common.rename": "名前を変更", // Rename
  "common.edit": "編集", // Edit
  "common.open": "開く", // Open
  "common.session": "セッション", // Session

  // ── Session types and status ──
  "kind.terminal": "ターミナル", // Terminal
  "kind.browser": "ブラウザ", // Browser
  "status.idle": "待機", // Idle
  "status.running": "実行中", // Running
  "status.exited": "終了", // Exited
  "status.error": "エラー", // Error
  "status.working": "処理中", // Working
  "status.asking": "要確認", // Needs confirmation
  "status.waiting": "確認済み", // Viewed
  "status.awaitingParent": "親セッション待ち", // Waiting for parent session
  "status.awaitingChildren": "子セッション待ち", // Waiting for child sessions
  "status.reported": "報告済み",
  "status.background": "バックグラウンドタスク実行中", // Background tasks running
  "status.unavailable": "ステータス取得不可",
  "indicator.unread": "未読 · 確認待ち", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `ビルド: ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `バージョン不一致：フロント v${frontend} ≠ バック v${backend}。再ビルドまたは同期デプロイしてください。`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `ホットリロード: ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) => `システムに従う（現在: ${resolved}）`, // Follow system (currently {resolved})
  "titlebar.themeDark": "ダーク", // Dark
  "titlebar.themeClassicDark": "クラシックダーク", // Classic Dark
  "titlebar.themeLight": "ライト", // Light
  "titlebar.browser": "内蔵ブラウザ", // Built-in Browser
  "titlebar.remoteAccess": "リモートアクセス（ブラウザ）", // Remote Access (Browser)
  "titlebar.connectRemote": "リモートサーバーに接続", // Connect to Remote Server
  "titlebar.mirrored": "ミラー中", // Mirrored
  "titlebar.mirroredHint":
    "ミラーが有効です。タブ・分割・アクティブなセッションはホストに追従します。切り替えはホスト側にあります。", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `${n} 台がミラー中`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `リモート ${n} 台が接続中です。タブ・分割・アクティブなセッションは共有され、どちら側からでも変更できます。`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "接続中のクライアント", // Attached clients
  "titlebar.clientUnnamed": "名前のないクライアント", // Unnamed client
  "titlebar.clientSince": (time: string) => `${time} から`, // since {time}
  "titlebar.feedback": "フィードバック", // Feedback
  "titlebar.share": "共有", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "ファイル", // File
  "menubar.terminal": "ターミナル", // Terminal
  "menubar.help": "ヘルプ", // Help
  "menubar.newTerminal": "新しいターミナル", // New Terminal
  "menubar.visitWebsite": "ウェブサイトを開く", // Visit Website
  "menubar.sendFeedback": "フィードバックを送信", // Send Feedback
  "menubar.clearBadges": "通知バッジを消去", // Clear Notification Badges
  "share.title": "VelaTerm を共有", // Share VelaTerm
  "share.subtitle":
    "VelaTerm は小さなチームで開発しています。気に入っていただけたら、ぜひ周りの方にシェアしてください。より多くの方に私たちを知っていただくことは、チームにとって大きな支えになります。ありがとうございます！❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "リンクをコピー", // Copy link
  "share.openLinkFailed": "このリンクを開けませんでした。右クリックするとアドレスをコピーできます。", // Could not open this link…
  "share.copied": "コピーしました", // Copied!
  "share.wechatMoments": "WeChat モーメンツ",
  "share.weibo": "Weibo",
  "share.xiaohongshu": "小紅書",
  "share.xiaohongshuAction":
    "投稿文とリンクをコピーして、小紅書クリエイターセンターを開く",
  "share.wechatQrTitle": "WeChat モーメンツにシェア",
  "share.wechatQrHint":
    "WeChat で QR コードを読み取り、リンクを開いてから「モーメンツにシェア」を選択してください。",
  "share.backToPlatforms": "共有先に戻る",
  "titlebar.appearance": "外観設定", // Appearance
  "titlebar.showLeft": "サイドバーを表示", // Show sidebar
  "titlebar.hideLeft": "サイドバーを隠す", // Hide sidebar
  "titlebar.showRight": "情報パネルを表示", // Show info panel
  "titlebar.hideRight": "情報パネルを隠す", // Hide info panel
  "titlebar.searchPlaceholder": "セッション・履歴・ナレッジを検索…",
  "titlebar.searchTitle": (shortcut: string) => `セッション・履歴・ナレッジを検索 (${shortcut})`,
  "titlebar.remoteConnectionTitle": "リモート接続", // Remote connection
  "titlebar.remoteHostLabel": "ホスト", // Host
  "titlebar.remoteBuildLabel": "バージョン", // Version
  "titlebar.remoteMirrorLabel": "ミラーリング", // Mirroring
  "titlebar.remoteMirrorOn": "有効", // Active
  "titlebar.remoteMirrorOff": "オフ", // Off
  "titlebar.copyAddress": "アドレスをコピー", // Copy address
  "titlebar.addressCopied": "コピーしました", // Copied
  "titlebar.winMinimize": "最小化", // Minimize
  "titlebar.winMaximize": "最大化", // Maximize
  "titlebar.winRestore": "元のサイズに戻す", // Restore
  "titlebar.winClose": "閉じる", // Close

  // ── Settings ──
  "settings.title": "設定", // Settings
  "settings.catTerminal": "ターミナル", // Terminal
  "settings.catBehavior": "動作", // Behavior
  "settings.catAgents": "エージェント", // Agents
  "settings.catPlugins": "プラグイン",
  "settings.agentDefaultsTitle": "新規セッションの既定値",
  "settings.referSummaryTitle": "セッション参照のコンテキスト",
  "settings.referSummaryMode": "コンテキスト方式",
  "settings.referSummaryFull": "全文を使用",
  "settings.referSummaryFirst": "先に要約",
  "settings.referSummaryAgent": "要約エージェント",
  "settings.referSummaryHint":
    "既定では、vrefer --ask は回答エージェントに会話記録の全文を渡します。「先に要約」を有効にすると、ここで選択した単一のエージェント、モデル、思考レベルで圧縮し、最終回答には関連する原文の検索抜粋も渡します。",
  "settings.permDefault": "デフォルト", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `起動時に ${flag} を付与し、すべての権限確認をスキップします。慎重に使用してください。`, // YOLO flag hint
  "settings.permViaEnvHint":
    "設定ファイル経由ですべての権限確認をスキップします（CLI フラグなし）。このセッションの起動時に適用されます。",
  "settings.permViaAnswerHint":
    "会話ビューでのすべての権限リクエストを自動的に許可します。ワークスペースの外に及ぶコマンドも含まれるため、慎重に使用してください。",
  "settings.catGeneral": "一般", // General
  "settings.cliLabel": "シェルコマンド",
  "settings.cliInstall": "‘vela’ コマンドをインストール",
  "settings.cliUninstall": "‘vela’ コマンドをアンインストール",
  "settings.cliInstalledAt": (path: string) => `${path} にインストール済み`,
  "settings.cliConflict": (path: string) =>
    `${path} に別の ‘vela’ コマンドがあります。VelaTerm は上書きしません。`,
  "settings.cliHint":
    "VS Code の `code` と同様に `vela <project-path>` を PATH に追加します。",
  "settings.agentArgsHint":
    "各エージェントタイプの新規セッションに適用される既定の起動引数。セッションの作成・編集時に設定した個別の引数が優先されます。空欄で引数なし。", // Agent default launch args hint
  "settings.agentPathLabel": "実行ファイルパス（任意）", // Executable path (optional)
  "settings.agentPathPlaceholder":
    "例: ~/.local/bin/claude — 空欄なら PATH から検索", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "設定すると、このタイプのセッションは PATH でコマンドを探す代わりに、この完全パスで起動します。インストール済みなのにシェルの PATH に無い場合に便利です。ワンクリックインストール成功後、場所を検出できた場合は自動で入力されます。", // Agent executable path hint
  "settings.agentDefaultView": "既定のビュー", // Default view
  "settings.agentDefaultViewHint":
    "このエージェントの新しいセッションを開くときのビューです。既存のセッションは作成時のビューのままです。", // Agent default view hint
  "settings.agentShowInMenu": "+ メニューに表示",
  "settings.agentShowInMenuHint":
    "サイドバーの新規セッションメニューにこのエージェントを表示します。非表示にしても既存のセッションはそのまま利用できます。",
  "envVars.label": "環境変数（任意）",
  "envVars.keyPlaceholder": "変数名",
  "envVars.valuePlaceholder": "値（空欄で継承を解除）",
  "envVars.add": "変数を追加",
  "envVars.remove": "変数を削除",
  "envVars.hint":
    "このエージェントまたはセッションの起動時に適用されます（例：ローカル AI ゲートウェイ用の ANTHROPIC_BASE_URL や OPENAI_BASE_URL）。値を空欄にすると、シェルから継承した同名変数を解除します。",
  "envVars.invalidKey": (k: string) => `無効な環境変数名です：${k}`,
  "envVars.protectedKey": (k: string) => `${k} は VelaTerm が管理しているため上書きできません。`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "DeepSeek の会話は OpenCode 経由で実行されます。ここに API アドレスとキーを入力すると、すべての会話で同じ認証情報を使用できます。",
  "settings.deepseekBaseUrl": "API アドレス",
  "settings.deepseekEndpointHint":
    "アドレスを空欄にすると公式エンドポイントを使用します。変更は次のメッセージから反映されます。",
  "settings.deepseekApiKey": "API キー",
  "settings.deepseekKeySaved": "保存済み（空欄のままにすると維持）",
  "settings.deepseekKeyPlaceholder": "DeepSeek API キーを入力",
  "settings.deepseekRemoveKey": "キーを削除",
  "settings.deepseekSaved": "保存しました。",
  "settings.deepseekInvalid": "有効な http(s) API アドレスと 1 行の API キーを入力してください。",
  "settings.deepseekLocalOnly": "この認証情報は実行ホストに保存されるため、変更できるのはホスト上のみです。",
  "settings.appearance": "外観", // Appearance
  "settings.darkTheme": "ダークテーマ", // Dark theme
  "settings.lightTheme": "ライトテーマ", // Light theme
  "settings.themeClassic": "クラシック", // Classic
  "settings.accent": "アクセント", // Accent
  "settings.darkAccent": "ダークアクセント", // Dark accent
  "settings.lightAccent": "ライトアクセント", // Light accent
  "settings.accentGreen": "グリーン", // Green
  "settings.accentBlue": "ブルー", // Blue
  "settings.accentAmber": "アンバー", // Amber
  "settings.accentViolet": "バイオレット", // Violet
  "settings.accentAuto": "テーマに従う", // Follow theme
  "settings.density": "密度", // Density
  "settings.densityCompact": "コンパクト", // Compact
  "settings.densityRegular": "標準", // Regular
  "settings.densityComfy": "ゆったり", // Comfy
  "settings.pane": "ペイン", // Panes
  "settings.paneFlush": "フラット", // Flush
  "settings.paneCard": "カード", // Card
  "settings.divider": "区切り線", // Divider
  "settings.dividerSubtle": "極細", // Subtle
  "settings.dividerVisible": "表示", // Visible
  "settings.nav": "サイドバー", // Sidebar
  "settings.navTree": "標準", // Tree
  "settings.navCompact": "コンパクト", // Compact
  "settings.tabs": "タブ", // Tabs
  "settings.tabsHint": "「シングル」は開いたセッションごとに同じタブを再利用し、他はバックグラウンドで実行し続けます。「マルチ」は各セッションに専用のタブを与えます。", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "状態フィルターへの動的追加",
  "settings.dynamicStatusFilterHint": "状態フィルターは、適用した時点で一致していたセッションを保持します。オンにすると、後から一致し始めたセッションも追加されます。状態が変わってもセッションが除外されることはありません。", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "シングル", // Single
  "settings.tabMulti": "マルチ", // Multi
  "settings.maxLiveTabs": "Background limit", // Background limit
  "settings.maxLiveTabsHint": "単一タブモードでバックグラウンド実行を維持するセッション数です。上限を超えると最も古いアイドル状態のセッションが閉じられます。作業中・応答待ち・未読通知のあるセッションは保持されます。", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "既定のシェル", // Default shell
  "settings.gitbashMinimalHint": "同梱の最小版 Git Bash には git・ssh・curl が含まれていません。完全版をダウンロードすると利用できます。",
  "settings.spawnConfirm": "Confirm before spawn", // Confirm before spawn
  "settings.spawnConfirmHint": "自分で開くタブではなく、エージェントが vspawn で派生させるセッションに適用されます。オンにすると、セッション開始前にプロンプトを確認・編集できます。", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "PR 作成前に確認",
  "settings.prConfirmBeforeCreateHint": "オンにすると、自動 PR 作成時に AI が作成したタイトルと説明をプレビューダイアログで確認・編集してから送信します。オフにすると確認なしで直接作成します。",
  "settings.usageAuto": "Usage auto-refresh", // Usage auto-refresh
  "settings.usageRefresh": "Usage refresh", // Usage refresh
  "settings.autoContinue": "上限リセット後に自動再開", // Continue after limit resets
  "settings.autoContinueHint": "Claude または Codex が 5 時間または週間の利用上限で停止した場合、上限のリセット後にタスクを自動的に再開します。", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "貼り付け画像の自動クリーンアップ",
  "settings.cleanImagesHint":
    "ターミナルに貼り付け／ドロップした画像は、まず一時ファイルとして保存されます（パスがエージェントに渡されます）。オンにすると、このセッションの一時ファイルは終了時に削除され、24 時間以上前の残りは起動時に整理されます。ドキュメント内の画像には影響しません。",
  "settings.cleanImagesNow": "今すぐクリーンアップ",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `一時画像を ${n} 件削除しました（${size} 解放）。`,
  "settings.cleanImagesEmpty": "クリーンアップする一時画像はありません。",
  "settings.imagePasteMode": "画像の貼り付け",
  "settings.imagePasteUpload": "ファイルパスを貼り付け",
  "settings.imagePasteAgent": "ネイティブ画像貼り付け",
  "settings.imagePasteHint":
    "画像を貼り付けたときに入力する内容を選びます（ローカルデスクトップのみ）。ファイルパスを貼り付け：画像を一時保存し、そのパスを Claude または Codex に入力します。ネイティブ画像貼り付け：Claude または Codex がシステムのクリップボードを読み、独自の画像プレースホルダーを表示します。",
  "settings.imagePasteRemoteHint":
    "リモートセッションでは、エージェント側で画像を読めるよう常にファイルパスを貼り付けます。ネイティブ画像貼り付けはローカルデスクトップでのみ使用できます。",
  "spawn.title": "子セッションを起動",
  "spawn.fromSession": "起動元のセッション",
  "spawn.promptLabel": "タスクの指示",
  "spawn.agentLabel": "セッションの種類",
  "spawn.worktreeLabel": "独立したワークツリー",
  "spawn.modelLabel": "モデル",
  "spawn.effortLabel": "推論強度",
  "spawn.modelDefault": "エージェントの既定値",
  "spawn.modelLoading": "モデルを取得中…",
  "spawn.modelListUnavailable": "モデル一覧がありません。識別子を直接入力できます。",
  "spawn.launch": "子セッションを起動",
  "spawn.remaining": (n: number) => `ほか ${n} 件が確認待ち`,
  "spawn.notifyTitle": "子セッションの起動確認待ち",
  "spawn.requestUnavailable": "このリクエストにはIDがありません。応答する前に再接続してリクエストを復元してください。",
  "spawn.deliveryUncertain": "最初のタスクはすでに送信されている可能性があります。既存のセッションを開いて状態を確認してから続行してください。タスクが自動的に再送信されることはありません。",
  "spawn.confirmedChoices": "この起動はすでに確認済みです。再試行では同じセッションと起動設定を使用します。",
  "orch.title": "子セッションを一括起動",
  "orch.notifyTitle": "一括起動の確認待ち",
  "orch.coordinatorName": "セッションの状態",
  "orch.sharedSettings": "共通設定",
  "orch.agentLabel": "エージェント",
  "orch.modelLabel": "モデル",
  "orch.effortLabel": "推論強度",
  "orch.nameLabel": "セッション名",
  "orch.promptLabel": "タスクの指示",
  "orch.worktreeLabel": "Git ワークツリー",
  "orch.worktreeNone": "現在のディレクトリ",
  "orch.worktreeShared": "ワークツリーを共有",
  "orch.worktreeEach": "セッションごとに作成",
  "orch.follow": "共通設定を使用",
  "orch.overridden": "個別設定",
  "orch.remove": "タスクを除外",
  "orch.launch": (n: number) => `${n} 件のセッションを起動`,
  "orch.modelPlaceholder": "エージェントの既定値",
  "orch.effortPlaceholder": "エージェントの既定値",
  "launch.terminalHint": "通常のターミナルで作業ディレクトリを開きます。タスクの指示は自動実行されません。",
  "launch.optionsError": "起動オプションを読み込めません。再試行してから起動してください。",
  "launch.singleIntro": "起動前に、子セッションのタスクと設定を確認してください。",
  "launch.taskHint": "この内容が子セッションへの最初のメッセージになります。",
  "launch.runtime": "実行設定",
  "launch.directory": "作業ディレクトリ",
  "launch.directoryCurrentHint": "元のディレクトリでファイルを編集します。",
  "launch.directorySharedHint": "全セッションが同じ新規ディレクトリとブランチを使います。",
  "launch.directoryEachHint": "各セッションに専用のディレクトリとブランチを作成します。",
  "launch.worktreeHint": "ワークツリーは現在のコミットから作成され、未コミットの変更は含まれません。作成に失敗した場合は元のディレクトリを使います。",
  "launch.singleResult": "子セッションはサイドバーの起動元セッションの下に表示されます。",
  "launch.startError": "起動に失敗しました。設定を確認して再試行してください。",
  "launch.starting": "起動中…",
  "launch.batchIntro": "共通設定を確認し、各タスクを選択して指示を編集してください。",
  "launch.sessionCount": (n: number) => `セッション数: ${n}`,
  "launch.batchName": "タスクグループ名",
  "launch.sharedHint": "個別に変更していないセッションに適用されます。",
  "launch.tasks": "タスク一覧",
  "launch.incomplete": "入力が必要",
  "launch.undoRemove": "除外を取り消す",
  "launch.taskNumber": (n: number) => `タスク ${n}`,
  "launch.taskSettings": "このセッションの設定",
  "launch.taskAgent": "このセッションのエージェント",
  "launch.sharedDirectoryLocked": "このグループの全セッションで1つのワークツリーを共有します。",
  "launch.resetSettings": "共通設定に戻す",
  "launch.monitorHint": "起動後に「セッションの状態」ターミナルが開き、処理中か入力待ちかを表示します。タスクの完了率は示しません。",
  "launch.taskIncomplete": (n: number) => `タスク ${n} の名前と指示を入力してください。`,
  "launch.batchResult": "タスクごとに、個別に操作できる子セッションを起動します。",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "変更を表示…",
  "changes.title": "変更",
  "changes.loading": "読み込み中…",
  "changes.loadingDiff": "差分を読み込み中…",
  "changes.noChanges": "変更なし",
  "changes.unchangedLines": "未変更の $ 行を表示",
  "changes.refresh": "更新",
  "changes.openFile": "ファイルを開く",
  "changes.notRepo": "Git リポジトリではありません",
  "changes.selectFile": "ファイルを選択してください",
  "changes.binary": "バイナリファイル — 行差分は表示できません",
  "changes.commitTitle": (hash: string) => `コミット ${hash}`,

  "git.staged": "ステージ済み",
  "git.changes": "変更",
  "git.untracked": "未追跡ファイル",
  "git.committed": "コミット履歴",
  "git.conflicts": "競合",
  "git.conflictNotice": "コミットする前に競合を解決してください。",
  "git.filterFiles": "ファイル名またはパスで絞り込み",
  "git.noMatchingFiles": "一致するファイルはありません",
  "changes.compareAll": "HEAD → 作業ツリー",
  "changes.compareStaged": "HEAD → インデックス",
  "changes.compareUnstaged": "インデックス → 作業ツリー",
  "changes.compareCommit": "コミット前 → コミット後",
  "changes.compareBranch": (base: string) => `${base} とのマージベース → HEAD`,
  "changes.ignoreWhitespace": "空白を無視",
  "changes.collapseUnchanged": "変更のない行を折りたたむ",
  "changes.tooLarge": "このファイルはプレビューの上限（2 MiB）を超えています。",
  "changes.review.addLine": (range: string) => `${range} にコメント`,
  "changes.review.addFile": "コメントを追加",
  "changes.review.gutterHint": (line: number) => `${line} 行目にレビューコメントを追加`,
  "changes.review.sideOriginal": "変更前",
  "changes.review.sideModified": "変更後",
  "changes.review.fieldLabel": "レビューコメント",
  "changes.review.placeholder": "エージェントへの修正指示を入力（Enter で保存、Shift+Enter で改行）…",
  "changes.review.save": "コメントを保存",
  "changes.review.cancel": "キャンセル",
  "changes.review.edit": "編集",
  "changes.review.remove": "削除",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "1 件のレビューコメント" : `${files} 個のファイルに ${count} 件のレビューコメント`,
  "changes.review.showList": "コメント一覧",
  "changes.review.hideList": "一覧を閉じる",
  "changes.review.clearAll": "すべて消去",
  "changes.review.targetAgent": "送信先セッション",
  "changes.review.sendTo": (agent: string) => `${agent} に送信`,
  "changes.review.pasteTo": (agent: string) => `${agent} に貼り付け`,
  "changes.review.sending": "送信中…",
  "changes.review.copy": "レビューをコピー",
  "changes.review.copied": "コピーしました",
  "changes.review.noAgent": "コメントを直接送信するには、このリポジトリでエージェントのセッションを開くか開始してください。",
  "changes.review.promptHeader": "現在の変更に対する以下のレビューコメントに対応してください：",
  "changes.review.promptComment": "コメント：",
  "git.fileStatus.modified": "変更済み",
  "git.fileStatus.added": "追加済み",
  "git.fileStatus.deleted": "削除済み",
  "git.fileStatus.renamed": "名前変更済み",
  "git.fileStatus.untracked": "未追跡",
  "git.fileStatus.conflicted": "競合あり",
  "git.changedFiles": (n: number) => `変更されたファイル：${n}`,
  "git.changedFilesOver": (n: number) => `変更されたファイル：${n} 件超`,
  "git.tooManyChanges": (n: number) => `変更が多すぎるため、最初の ${n} 件のみを行数なしで表示しています。`,
  "git.ignoreSuggestion": (folder: string) => `これらのファイルの多くは ${folder}/ にあります。`,
  "git.addToGitignore": ".gitignore に追加",
  "git.stage": "ステージ",
  "git.unstage": "ステージ解除",
  "git.stageAll": "すべてステージ",
  "git.unstageAll": "すべてステージ解除",
  "git.discard": "変更を破棄",
  "git.deleteFile": "削除",
  "git.viewAll": "すべて表示",
  "git.detached": "(detached)",
  "git.repository": "リポジトリ",
  "git.commitPlaceholder": "コミットメッセージ",
  "git.amend": "直前のコミットを修正",
  "git.amendCommit": "コミットを修正",
  "git.commitCount": (n: number) => `${n} ファイルをコミット`,
  "git.commitNoFiles": "このコミットにファイルの変更はありません",
  "git.noCommits": "コミットがありません",
  "git.loadMore": "さらに読み込む",
  "git.upstreamTitle": (u: string) => `上流ブランチ: ${u}`,
  "git.fetch": "フェッチ",
  "git.pull": "プル",
  "git.pullTitle": (u: string) => `${u} からプル（早送りのみ）`,
  "git.pullRebase": "プル（リベース）",
  "git.pullMerge": "プル（マージ）",
  "git.divergedHint": "ローカルブランチと上流ブランチの両方に新しいコミットがあります。統合方法を選んでください:",
  "git.branchChanges": "このブランチのコミット",
  "git.compareBase": "比較対象",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `${base} から分岐後、このブランチに ${ahead} 件、${base} に ${behind} 件の新しいコミットがあります`,
  "git.noBranchChanges": "ベースから分岐して以降、ファイルの変更はありません",
  "git.pr.open": "プルリクエストを作成",
  "git.pr.opening": "作成中…",
  "git.pr.formTitle": "Gitea のプルリクエストを作成",
  "git.pr.formDescription": (branch: string, base: string) => `${branch} を origin にプッシュし、${base} へのプルリクエストを作成します。`,
  "git.pr.titleField": "タイトル",
  "git.pr.bodyField": "説明",
  "git.pr.noToken": "ここでプルリクエストを作成するには、設定で Gitea トークンを追加してください。",
  "git.pr.unreachable": "現在 Gitea サーバーに接続できません。",
  "git.pr.opened": "プルリクエストを作成しました",
  "git.pr.openMr": "マージリクエストを作成",
  "git.pr.openedMr": "マージリクエストを作成しました",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "GitLab のマージリクエストを作成"
      : provider === "github"
        ? "GitHub のプルリクエストを作成"
        : "Gitea のプルリクエストを作成",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `${branch} を origin にプッシュし、${base} へのマージリクエストを作成します。`,
  "git.pr.draftField": "ドラフトとして作成",
  "git.pr.noGhCli": "ここでプルリクエストを作成するには、GitHub CLI（gh）をインストールしてください。",
  "git.pr.noGhAuth": "GitHub に接続するには、ターミナルで gh auth login を実行してください。",
  "git.pr.noGlabCli": "ここでマージリクエストを作成するには、GitLab CLI（glab）をインストールしてください。",
  "git.pr.noGlabAuth": "GitLab に接続するには、ターミナルで glab auth login を実行してください。",
  "git.pr.state.open": "オープン",
  "git.pr.state.draft": "ドラフト",
  "git.pr.state.merged": "マージ済み",
  "git.pr.state.closed": "クローズ",
  "git.pr.checks.passing": "チェック通過",
  "git.pr.checks.failing": "チェック失敗",
  "git.pr.checks.pending": "チェック実行中",
  "git.pr.refreshStatus": "状態を更新",
  "git.pr.cleanupWorktree": "ワークツリーを整理…",
  "git.pr.cleanupTitle": "マージ済みワークツリーの整理",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `ブランチ ${branch} はマージされました。ワークツリー ${path} を削除しますか？`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `ローカルブランチ ${branch} も削除`,
  "git.pr.cleanupArchiveSession": "このセッションをアーカイブ",
  "git.pr.cleanupArchiveHint": "オフのままにすると、メインのリポジトリディレクトリでセッションを継続します。",
  "git.pr.cleanupForce": "未コミットの変更を強制削除",
  "git.pr.cleanupSubmit": "整理を実行",
  "git.pr.cleanupSubmitting": "整理中…",
  "git.pr.baseField": "ベースブランチ",
  "git.pr.generateAi": "AI で生成",
  "git.pr.generating": "生成中…",
  "git.pr.autoCreate": "PR を作成",
  "git.pr.autoCreateMr": "MR を作成",
  "git.pr.autoCreateTitle": "ステージ・コミット・プッシュと AI 下書きを実行し、確認後にプルリクエストを作成します",
  "git.pr.autoCreateMrTitle": "ステージ・コミット・プッシュと AI 下書きを実行し、確認後にマージリクエストを作成します",
  "git.pr.autoCreateDirectTitle": "ステージ・コミット・プッシュと AI 下書きを実行し、そのままプルリクエストを作成します",
  "git.pr.autoCreateDirectMrTitle": "ステージ・コミット・プッシュと AI 下書きを実行し、そのままマージリクエストを作成します",
  "git.pr.step.pull": "ブランチを更新中…",
  "git.pr.step.stage": "変更をステージ中…",
  "git.pr.step.commitMessage": "コミットメッセージを作成中…",
  "git.pr.step.commit": "変更をコミット中…",
  "git.pr.step.push": "ブランチをプッシュ中…",
  "git.pr.step.draftPr": "PR の内容を作成中…",
  "git.pr.step.creating": "PR を作成中…",
  "git.pr.autoBranchChanged": "準備中にブランチが切り替わりました。もう一度お試しください。",
  "git.pr.autoOperationInProgress": "進行中の Git 操作を完了または中止してから PR を作成してください。",
  "git.pr.autoConflicts": "マージ競合を解決してから PR を作成してください。",
  "git.pr.autoDiverged": "このブランチはアップストリームと分岐しています。プルまたはリベースしてから PR を作成してください。",
  "git.pr.autoEmptyCommitMessage": "コミットメッセージを生成できませんでした。手動で入力して再試行してください。",
  "git.pr.autoNoCommits": "ベースブランチに対する新しいコミットがありません。",
  "git.push": "プッシュ",
  "git.pushTitle": (u: string) => `${u} へプッシュ`,
  "git.publish": "ブランチを公開",
  "git.publishTitle": "このブランチをリモートにプッシュして追跡します",
  "git.forcePush": "強制プッシュ…",
  "git.forcePushAction": "強制プッシュ",
  "git.forcePushConfirm": (u: string) => `${u} をローカルブランチで置き換えますか？ まだフェッチしていないコミットがリモートにある場合、強制プッシュは中止されます。`,
  "git.moreActions": "その他の Git 操作",
  "git.running.fetch": "フェッチ中…",
  "git.running.pull": "プル中…",
  "git.running.push": "プッシュ中…",
  "git.running.publish": "公開中…",
  "git.operation.merge": "マージ中",
  "git.operation.rebase": "リベース中",
  "git.operation.cherry-pick": "チェリーピック中",
  "git.operation.revert": "リバート中",
  "git.operationHint": (n: number) => `競合している ${n} 個のファイルを解決してステージしてから、続行してください。`,
  "git.operationReady": "すべての競合が解決されました。続行して完了するか、中止して元に戻してください。",
  "git.continue": "続行",
  "git.abort": "中止",
  "git.abortConfirm": "中止して操作開始前の状態に戻しますか？ これまでに解決した競合は失われます。",
  "git.amendTarget": (hash: string, subject: string) => `${hash} を修正: ${subject}`,
  "git.amendUnavailable": "修正できるコミットがまだありません",
  "git.conflictKind.both-modified": "双方で変更",
  "git.conflictKind.both-added": "双方で追加",
  "git.conflictKind.both-deleted": "双方で削除",
  "git.conflictKind.added-by-us": "自分側で追加",
  "git.conflictKind.added-by-them": "相手側で追加",
  "git.conflictKind.deleted-by-us": "自分側で削除",
  "git.conflictKind.deleted-by-them": "相手側で削除",
  "git.markResolved": "解決済みにする",
  "git.openChanges": "変更を開く",
  "git.discardAll": "すべての変更を破棄",
  "git.deleteAll": "未追跡ファイルをすべて削除",
  "git.discardConfirm": (n: number) => `${n} 個のファイルの変更を破棄しますか？ この操作は元に戻せません。`,
  "git.deleteConfirm": (n: number) => `未追跡ファイル ${n} 個を削除しますか？ この操作は元に戻せません。`,
  "git.selectedCount": (n: number) => `${n} 個を選択中`,
  "git.clearSelection": "選択を解除",
  "git.viewAsTree": "ツリーで表示",
  "git.viewAsList": "リストで表示",
  "git.copyCommitHash": "コミットハッシュをコピー",
  "git.copyCommitMessage": "コミットメッセージをコピー",
  "git.ask.resolve": (agent: string) => `${agent} に解決を依頼`,
  "git.ask.resolvePrompt": (files: string) => `次のファイルの Git の競合を、双方の変更の意図を残して解決し、解決した各ファイルを git add でステージしてください。コミットはせず、マージ・リベース・チェリーピックの続行や中止もしないでください。結果を確認してから自分で完了します。\n\n${files}`,
  "git.ask.fix": (agent: string) => `${agent} に修正を依頼`,
  "git.ask.fixPrompt": (error: string) => `Git パネルから実行した Git コマンドが次のエラーで失敗しました:\n\n${error}\n\n原因を調べ、安全であれば修正してください。強制プッシュ、履歴の書き換え、変更の破棄を行う前には必ず確認してください。`,
  "git.ask.commit": (agent: string) => `${agent} にコミットメッセージの作成とステージ済み変更のコミットを依頼`,
  "git.ask.commitPrompt": "ステージ済みの変更（git diff --cached）を確認し、このリポジトリの慣例に沿った簡潔でわかりやすいコミットメッセージでコミットしてください。コミットするのはステージ済みの内容だけにし、ファイルのステージ、ステージ解除、編集は行わないでください。",
  "git.ask.explain": (agent: string) => `${agent} に説明を依頼`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `git show ${hash} を使って、コミット ${hash}（「${subject}」）で何がなぜ変更されたのかを説明してください。何も変更しないでください。`,
  "git.ask.session.resolve": "競合を解決",
  "git.ask.session.fix": "Git エラーを修正",
  "git.ask.session.commit": "変更をコミット",
  "git.ask.session.explain": (hash: string) => `コミット ${hash} を説明`,
  "tree.merge": "マージ…",
  "tree.copyWorktreePath": "worktree のパスをコピー",
  "tree.openWorktreeDir": "worktree フォルダーを開く",
  "tree.deleteWorktreeMenu": "worktree を削除…",
  "tree.deleteWorktreeTitle": "Delete worktree", // TODO translate
  "tree.deleteWorktreeBody":
    "Choose a worktree to remove. This deletes its working directory from disk.", // TODO translate
  "tree.deleteWorktreePlaceholder": "Select a worktree…", // TODO translate
  "tree.deleteWorktreeForce": "Force delete (discard uncommitted changes)", // TODO translate
  "tree.convertToNormalSession": "Convert to normal session", // TODO translate
  "tree.moveGroupToWorktree": "Worktree に移動…",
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
  "settings.renderer": "ターミナルレンダラー", // Terminal renderer
  "settings.redrawOnReveal": "タブ復帰時に再描画", // Redraw on tab switch
  "settings.catAdvanced": "詳細設定", // Advanced
  "settings.outputScheduler": "フォアグラウンド優先出力", // Foreground-priority output
  "settings.inputLatencyLog": "入力遅延の記録", // Input latency log
  "settings.inputLatencyThreshold": "記録のしきい値", // Logging threshold
  "settings.inputLatencyLogHint":
    "既定はオフ。オンにすると、会話ビューでキーを押してから文字が表示されるまでの時間がしきい値を超えた場合に、診断ログに記録します。記録するのは時間のみで、入力内容は記録しません。", // Input latency log hint
  "settings.recordSessions": "セッションログを記録", // Record session logs
  "settings.recordSessionsHint":
    "既定はオフ。オンにするとターミナル出力をログファイルに保存し、アーカイブ再生と検索に使います。通常のターミナルセッションは記録しません。エージェントセッションは独自の会話記録を読み込みます。", // Record session logs hint
  "settings.fonts": "フォント",
  "settings.uiFontSize": "インターフェースの文字サイズ",
  "settings.termFont": "ターミナルのフォント",
  "settings.termFontSize": "ターミナルの文字サイズ",
  "settings.termLineHeight": "ターミナルの行の高さ",
  "settings.optionKeyHint": "Claude Code では +Esc モードを「Option as Meta」と呼びます。特殊文字の入力には、通常モードの Option キーを使えます。",
  "settings.leftOptionKey": "左 Option キー",
  "settings.rightOptionKey": "右 Option キー",
  "settings.optionKeyNormal": "通常",
  "settings.chatTypography": "会話ビュー",
  "settings.chatTypographyHint": "これらの設定はターミナルとは別に保存され、変更はすぐに反映されます。デフォルトでは、本文にはインターフェースのフォント、コードにはインターフェースの等幅フォントが使われます。",
  "settings.chatFont": "会話のフォント",
  "settings.chatFontSize": "会話の文字サイズ",
  "settings.chatLineHeight": "会話の行の高さ",
  "settings.chatCodeFont": "会話のコードフォント",
  "settings.chatLetterSpacing": "会話の文字間隔",
  "settings.uiTypography": "インターフェースのフォント",
  "settings.uiTypographyHint": "メニュー、リスト、ダイアログ、ドキュメントに適用されます。等幅フォントはコード、パス、差分の表示に使われます。ターミナルのフォントは別に設定します。",
  "settings.uiFont": "標準フォント",
  "settings.uiMonoFont": "等幅フォント",
  "settings.fontPreview": "プレビュー",
  "settings.fontPreviewText": "いろはにほへと ちりぬるを。The quick brown fox 0123456789",
  "settings.fontPreviewChat": "設定画面を更新しました。各フォント設定はすぐに反映され、いつでもデフォルトに戻せます。",
  "settings.fontResetGroup": "フォントをデフォルトに戻す",
  "settings.collapseAgentSteps": "エージェントのステップをデフォルトで折りたたむ",
  "settings.chatImages": "画像",
  "settings.chatImageMaxMb": "画像サイズの上限",
  "settings.chatImageMaxMbHint": "送信前に、長辺が 1568 ピクセルを超える画像やこの上限を超える画像は自動的に縮小・圧縮されます。デコードできない場合や、圧縮後も上限を超える場合のみ添付されません。",
  "settings.chatImageSizeMb": (mb: number) => `${mb} MB`,
  "settings.composerChips": "メッセージ入力ツールバー",
  "settings.composerChipsHint": "有効にした項目は、この順序でメッセージの横に表示されます。エージェントが起動していない、バックグラウンドタスクがない、ログインが未完了など、機能が一時的に利用できない場合も、項目は空または無効の状態で表示されます。現在のエージェントが対応していない機能は表示されません。収まらない項目は「その他」メニューに移動します。ここでオフにした項目は、再びオンにするまでどこにも表示されません。",
  "settings.composerChipUp": (chip: string) => `${chip}を上へ移動`,
  "settings.composerChipDown": (chip: string) => `${chip}を下へ移動`,
  "settings.composerChip.model": "モデル",
  "settings.composerChip.effort": "思考の深さ",
  "settings.composerChip.collaboration": "共同作業モード",
  "settings.composerChip.permission": "権限モード",
  "settings.composerChip.fastMode": "高速モード",
  "settings.composerChip.serviceTier": "速度",
  "settings.composerChip.personality": "口調",
  "settings.composerChip.mcp": "MCP サーバー",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "バックグラウンドタスク",
  "settings.composerChip.account": "アカウント",
  "settings.composerChip.codexCredits": "Codex リセット券",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Markdown エディター（デスクトップ）",
  "settings.fontDefault": "デフォルト",
  "settings.fontDefaultWithName": (name: string) => `${name}（デフォルト）`,
  "settings.fontSearch": "フォントを検索…",
  "settings.fontUseCustom": (query: string) => `「${query}」を使用`,
  "settings.fontListUnavailable": "システムフォントの一覧を取得できません。フォント名を手動で入力できます。",
  "settings.fontUnconfirmed": "このフォントが利用可能か確認できません。",
  "settings.fontAuto": "自動",
  "settings.fontAutoWithValue": (value: string) => `${value}（自動）`,
  "settings.fontSmaller": "小さく",
  "settings.fontLarger": "大きく",
  "settings.fontReset": "リセット",
  "settings.sound": "通知音", // Notification sound
  "settings.language": "言語", // Language
  "settings.serverRegion": "サーバー", // Server
  "settings.serverRegionGlobal": "国際", // International
  "settings.serverRegionChina": "中国本土", // Mainland China
  "settings.serverRegionHint":
    "アカウントサインイン、リモート共有、アップデートの確認、ダウンロード、公式サイトへのリンクに使用します。「中国本土」を選ぶと velaterm.cn を使用し、中国国内からより高速に接続でき、同じアカウントとバージョンを利用できます。",
  "settings.networkProxy": "HTTP/HTTPS プロキシ",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890（空欄でシステム既定）",
  "settings.networkNoProxy": "プロキシをバイパスするホスト",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "VelaTerm 自身の外部通信（アップデート確認、エージェントのダウンロード、モデル一覧、翻訳など）に適用されます。空欄の場合は環境変数またはシステムプロキシを使用します。ループバック接続は常に直接接続されます。",
  "settings.networkProxyInvalid": "有効な http:// または https:// のプロキシ URL を入力するか、空欄にしてください。",
  "settings.networkProxySaved": "プロキシ設定を保存しました。",
  "settings.langAuto": "自動（システム）", // Auto (system)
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
  "settings.catShortcuts": "ショートカット", // Shortcuts
  "settings.scOpenProject": "プロジェクトを開く", // Open project
  "settings.scNewTab": "新規ターミナル", // New terminal
  "settings.scNewBrowserTab": "新規ブラウザタブ", // New browser tab
  "settings.scNewAgentSession": "エージェントセッションを新規作成",
  "settings.scClosePane": "ペイン／タブを閉じる", // Close pane / tab
  "settings.scSplitRight": "右に分割", // Split right
  "settings.scSplitDown": "下に分割", // Split down
  "settings.scSearch": "ターミナル内を検索", // Find in terminal
  "settings.scGlobalSearch": "全セッションを検索", // Search all sessions
  "settings.scCopyTerminal": "ターミナルの選択内容をコピー", // Copy terminal selection
  "settings.scSelectAllTerminal": "ターミナル内をすべて選択", // Select all in terminal
  "settings.scSaveDoc": "ドキュメントを保存", // Save document
  "settings.scFocusSidebar": "サイドバーにフォーカス", // Focus sidebar
  "settings.scRecording": "キーを押してください…", // Press keys…
  "settings.scHint":
    "ショートカットをクリックし、新しい組み合わせを押します（Cmd/Ctrl が必要）。", // hint
  "settings.scScreenshotSection": "スクリーンショット",
  "settings.scScreenshot": "スクリーンショットを撮る",
  "settings.scOff": "オフ",
  "settings.scScreenshotHint":
    "VelaTerm がバックグラウンドにあっても、どのアプリからでも使えます。オフにするには、ショートカットをクリックして Delete キーを押します。",
  "settings.scConflictTabs": "タブの切り替えで既に使用されています",
  "settings.scInUse": "このショートカットは他のアプリで使用されています",
  "settings.scReset": "デフォルトに戻す", // Restore defaults
  "settings.scConflict": (label: string) =>
    `「${label}」で既に使用されています`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "ドラッグで範囲を選択、クリックで画面全体をキャプチャ",
  "screenshot.rect": "四角形",
  "screenshot.ellipse": "楕円",
  "screenshot.arrow": "矢印",
  "screenshot.pen": "ペン",
  "screenshot.mosaic": "モザイク",
  "screenshot.text": "テキスト",
  "screenshot.undo": "取り消す",
  "screenshot.save": "保存",
  "screenshot.cancel": "キャンセル",
  "screenshot.done": "完了",
  "screenshot.doneTip": "クリップボードにコピー（Enter）",
  "screenshot.small": "小",
  "screenshot.medium": "中",
  "screenshot.large": "大",
  "screenshot.failed": (detail: string) => `スクリーンショットを書き出せませんでした: ${detail}`,

  // ── Remote access panel ──
  "remote.title": "リモートアクセス（ブラウザ）", // Remote Access (Browser)
  "remote.desc":
    "有効にすると、同じ LAN 上のデバイスがブラウザで下記アドレスを開き、パスワードを入力すれば、デスクトップと同じ画面を利用できます。", // Once enabled, devices on the same LAN…
  "remote.needPassword": "先にアクセスパスワードを設定してください", // Please set an access password first
  "remote.running": (port) => `稼働中 · ポート ${port}`, // Running · port {port}
  "remote.urlsHint":
    "お使いのデバイスと同じ WiFi / サブネットのアドレスをブラウザで開いてください（NIC が複数ある場合は適切なものを選択。VPN/トンネルのアドレスは末尾に表示され、外部デバイスからは通常接続できません）：", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "クリックしてアドレスをコピー", // Click to copy address
  "remote.moreUrls": (n: number) => `他 ${n} 件のリンク`, // N more urls
  "remote.lessUrls": "折りたたむ", // Show less
  "remote.stop": "サーバーを停止", // Stop Server
  "remote.passwordPlaceholder": "アクセスパスワードを設定", // Set access password
  "remote.starting": "起動中…", // Starting…
  "remote.start": "サーバーを開始", // Start Server
  "remote.portLabel": "ポート", // Port
  "remote.portInvalid": "ポートは 1〜65535 の範囲で指定してください", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "自動（最初の LAN アドレス）", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint":
    "スマートフォンでスキャンすると、選択したアドレスでペアリングリンクを開けます。", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "証明書フィンガープリント (SHA-256)", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "初回接続時、ブラウザは証明書が信頼されていないと警告します（自己署名証明書では正常です）。このフィンガープリントを照合し、この端末への接続であることを確認してください。", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "ペアリングリンクを作成", // Create pairing link
  "remote.pairingRegenerate": "リンクを再生成（全端末を切断）", // Regenerate link (disconnects all)
  "remote.pairingCreating": "生成中…", // Generating…
  "remote.pairingHint":
    "ブラウザで開いてパスワードを入力します。このリンクには認証情報が含まれます。自分のデバイスにのみ共有してください。", // Open in a browser, then enter the password…

  "remote.devicesLabel": "ペア済みデバイス", // Paired devices
  "remote.lastSeen": "最終接続", // Last seen
  "remote.revoke": "失効", // Revoke
  "remote.deviceBlock": "ブロック", // Block
  "remote.deviceBlockConfirm": "ブロックする", // Confirm block
  "remote.deviceBlockHint":
    "ブロックした端末は切断され、再接続できません（再度ペアリングリンクが必要）。他の端末には影響しません。", // Block hint
  "remote.devicesEmpty": "ペアリング済みの端末はありません", // No paired devices yet
  "remote.autoRestartHint":
    "リモートアクセスはアプリの再起動時に自動的に再開されます。「サーバーを停止」で無効になります。", // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "自動起動に失敗しました:", // Automatic start failed:
  "remote.mirror": "デバイス間でレイアウトを同期", // Mirror layout across devices
  "remote.mirrorHint":
    "タブ・分割・アクティブなセッションが接続中のすべての端末で一致します。キーボードフォーカスは各端末でそのまま保たれます。", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "待ち受け先", // Listen on
  "remote.listenAll": "すべてのネットワーク", // All networks
  "remote.listenLoopback": "このコンピューターのみ（トンネル）", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip}（利用不可）`, // ${ip} (not available)
  "remote.reachAll": "このコンピューターが接続しているすべてのネットワークからアクセスできます。", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `${addr} からのみアクセスできます。`, // Reachable only at ${addr}.
  "remote.reachTunnel": "このコンピューター上のトンネルまたはプロキシ経由でのみアクセスできます（tailscale serve や ssh -L など）。", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "ペアリングリンクのアドレス", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "クライアントはトンネル経由でこのコンピューターに接続します。クライアントが使うホスト名または IP を入力してください。未入力の場合、ペアリングリンクは 127.0.0.1 を指し、ssh -L でのみ機能します。", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `「${value}」は有効な待ち受けアドレスではありません。すべてのネットワーク、このコンピューターのみ、またはこのコンピューターの IPv4 アドレスを選択してください。`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `アドレス ${ip} はこのコンピューターでは利用できません。ネットワークまたは VPN に接続するか、別のアドレスを選択してください。リモートアクセスがすべてのネットワークに切り替わることはありません。`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `「${value}」は有効なペアリングリンクのアドレスではありません。スキーム、ポート、パスを含めず、ホスト名または IPv4 アドレスを入力してください。`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "このワークスペースでは別のバージョンのサーバーが動作しています。サーバーを再起動すると、この WSL ワークスペースで実行中のすべてのセッションが終了します。",
  "connect.wslRestart": "サーバーを再起動して接続",
  "connect.wsl": "WSL",
  "connect.wslTitle": "WSL に接続",
  "connect.wslHint": "このディストリビューションの既定のユーザーで、独立した Linux ワークスペースを開きます。エージェント、ファイル、履歴は WSL 内で管理されます。",
  "connect.wslUnsupported": "WSL 接続は Windows デスクトップ版で利用できます。",
  "connect.wslEmpty": "WSL ディストリビューションが見つかりません。インストールと初期設定を済ませてから、一覧を更新してください。",
  "connect.wslDistribution": "Linux ディストリビューション",
  "connect.wslSelect": "ディストリビューションを選択",
  "connect.wslMissing": "このディストリビューションは利用できなくなりました。別のものを選択してください。",
  "connect.wslSetup": "接続時に、対応するバージョンの VelaTerm サーバーを必要に応じて WSL 内にダウンロードし、起動します。SSH の設定は不要です。",
  "conn.wslReconnecting": "WSL ワークスペースに再接続しています…",
  "conn.wslDown": "WSL ワークスペースに接続できません。「今すぐ再接続」を選択して、もう一度お試しください。",
  "connect.title": "リモートサーバーに接続", // Connect to Remote Server
  "connect.pairingPlaceholder": "ペアリングリンクを貼り付け", // Paste pairing link
  "connect.confirmConnect": "指紋を確認して接続", // Fingerprint matches, connect
  "connect.desc":
    "リモート VelaTerm のアドレスとパスワードを入力し、新しいウィンドウで接続・操作します。", // Enter the address and password…
  "connect.addressPlaceholder": "IPアドレス（例: 192.168.1.100）", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "ポート", // Port
  "connect.connecting": "接続中…", // Connecting…
  "connect.connect": "接続", // Connect
  "connect.stop": "中止",
  "connect.stagePreparing": "サーバーを準備中…",
  "connect.stageTransferring": "サーバーを転送中…",
  "connect.stageStarting": "サーバーを起動中…",
  "connect.sshFingerprintLabel": (kt: string) =>
    `SSH ホスト鍵のフィンガープリント（${kt}）`,
  "connect.sshHostNew":
    "このホストへの初回接続です。続行する前にフィンガープリントを確認してください。",
  "connect.sshHostChanged":
    "⚠ このホストの鍵が変更されました。サーバーの再インストール、または中間者攻撃の可能性があります。確信がある場合のみ続行してください。",
  "connect.urlCertChanged":
    "⚠ このサーバーの証明書フィンガープリントが前回の確認から変更されました。サーバーの再インストール、または中間者攻撃の可能性があります。確信がある場合のみ続行してください。",
  "connect.sshPasswordLabel": "SSH パスワード",
  "connect.sshPasswordPlaceholder": "アカウントのパスワード",
  "connect.savedHosts": "最近の接続先",
  "connect.savedHostsAll": "最近の接続先すべて",
  "connect.showAllHosts": (n: number) => `すべて表示 (${n})`,
  "connect.forgetHost": "このホストを削除",
  "connect.savedHasPassword": "パスワード保存済み",
  "connect.rememberPassword": "パスワードを保存",
  "connect.showPassword": "パスワードを表示",
  "connect.hidePassword": "パスワードを非表示",
  "connect.urlPasswordPlaceholder": "ログインパスワード",
  "connect.mirror": "リモートのデスクトップ版をミラー", // Mirror the remote desktop app
  "connect.mirrorHint":
    "タブ・分割・アクティブなセッションがリモート機のデスクトップ版と一致し、どちらで変更しても両方に反映されます。デスクトップ版が起動していない場合はそのデータベースを直接開き、データベースがなければ独立したデータベースを使います。", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb": "リモートのデスクトップ版のデータベースを共用",
  "connect.shareDesktopDbHint":
    "リモートマシンのデスクトップ版と同じデータベースを共有します（両方を同じバージョンに揃えることを推奨）。オフにすると独立したデータベースを使用します。",

  // ── Sidebar ──
  "tree.newSession": "新規セッション", // New Session
  "tree.newTerminalSession": "新規ターミナル", // New Terminal
  "tree.newBrowserPage": "新規ブラウザページ", // New Browser Page
  "tree.newAgentSession": (agent) => `新規 ${agent} セッション`, // New {agent} Session
  "tree.newAgentSessionGroup": "その他のエージェントセッション", // More Agent Session
  "tree.newAgentSessionCustom": "起動引数を指定して新規…", // New with launch args…
  "tree.resumeSession": "セッションを再開…", // Resume Session…
  "tree.newGroup": "新規グループ", // New Group
  "tree.newSubgroup": "新規サブグループ", // New Subgroup
  "tree.newChildSession": "新規子セッション", // New Child Session
  "tree.openSelected": "選択したセッションを開く", // Open Selected Sessions
  "tree.archiveSelected": "選択したセッションをアーカイブ", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) => `選択した ${n} 件をアーカイブ`, // Archive {n} Selected Items
  "tree.moveSelected": "選択項目を移動…", // Move Selected to…
  "tree.deleteSelected": (n) => `選択した ${n} 件を削除`, // Delete {n} Selected Items
  "tree.removeProject": "プロジェクトを削除", // Remove Project
  "tree.deleteGroup": "グループを削除", // Delete Group
  "tree.deleteSession": "セッションを削除", // Delete Session
  "tree.projectRoot": "プロジェクトルート（グループなし）", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name}（グループなし）`,
  "tree.moveToSession": "セッションの下へ移動（子にする）", // Move under a session (as child)
  "tree.moveTo": "移動先…", // Move to…
  "tree.openNewTab": "新しいタブで開く", // Open in New Tab
  "tree.openInSplit": "分割して開く", // Open in Split
  "tree.openSplitRight": "右に分割して開く", // Open in Split Right
  "tree.openSplitDown": "下に分割して開く", // Open in Split Down
  "tree.openInFocusedPane": "アクティブなペインで開く", // Open in Focused Pane
  "tree.tileSelected": "選択したセッションをタイル表示", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "タイル表示（最大 4 セッション）", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "セッションをフォーク", // Fork Session
  "tree.exportSession": "セッションをエクスポート…", // Export Session…
  "sessionTitle.menu": "AIで名前を変更…",
  "sessionTitle.rename": "AIで名前を変更",
  "sessionTitle.confirmHint": "選択したエージェントが対話全文を読み、新しいタイトルを生成して現在のセッション名を置き換えます。エージェント、モデル、推論強度を確認してから実行してください。",
  "sessionTitle.invalidSelection": "モデルまたは推論強度が無効です。選択内容を確認して、もう一度お試しください。",
  "sessionTitle.agentUnavailable": "選択したエージェントを使用できません。別のエージェントを選択するか、設定を確認してください。",
  "sessionTitle.generating": "タイトルを生成中…",
  "sessionTitle.unavailable": "このセッションには読み取れる会話がありません。",
  "sessionTitle.noAgent": "対応するエージェントがインストールされていません。タイトルを生成するには、Claude、Codex、OpenCode、Pi、OMP、Grok のいずれかをインストールしてください。",
  "sessionTitle.busy": "このセッションのタイトルはすでに生成中です。",
  "sessionTitle.tooLarge": "会話が長すぎるため、タイトルを生成できません。現在のタイトルは保持されています。",
  "sessionTitle.timeout": "タイトルの生成がタイムアウトしました。もう一度お試しください。",
  "sessionTitle.invalid": "エージェントが返したタイトルが無効です。もう一度お試しください。",
  "sessionTitle.changed": "タイトルの生成中にセッションが変更されたため、タイトルは更新されませんでした。",
  "sessionTitle.failed": "エージェントがタイトルを生成できませんでした。もう一度お試しください。",
  "sessionTitle.menuSelected": (n) => `選択した ${n} 件のセッション名をAIで変更…`,
  "sessionTitle.menuGroup": (n) => `グループ内の ${n} 件のセッション名をAIで変更…`,
  "sessionTitle.batchRename": "AIで一括リネーム",
  "sessionTitle.batchConfirmHint": "選択したエージェントが各セッションの対話全文を読み、新しいタイトルを生成してセッション名を置き換えます。対象セッションと設定を確認してから実行してください。",
  "sessionTitle.batchSessions": (selected, total) => `セッション（${total} 件中 ${selected} 件を選択）`,
  "sessionTitle.batchSelectAll": "すべて選択",
  "sessionTitle.batchDeselectAll": "選択を解除",
  "sessionTitle.batchSubmit": (n) => `${n} 件の名前を変更`,
  "sessionTitle.batchProgress": (done, total) => `名前を変更中（${done}/${total}）…`,
  "sessionTitle.batchQueued": "待機中",
  "sessionTitle.batchCancelled": "キャンセル済み",
  "sessionTitle.batchSummary": (renamed, failed) => `${renamed} 件を変更、${failed} 件が失敗しました。`,
  "sessionTitle.batchRetryFailed": (n) => `失敗した ${n} 件を再試行`,
  "tree.sessionInfo": "セッション情報", // Session Info
  "tree.groupInfo": "グループ情報", // Group Info
  "tree.collectionInfo": "コレクション情報", // Collection Info
  "tree.projectInfo": "プロジェクト情報", // Project Info
  "tree.codeAudit": "コード監査", // Code audit
  "info.branch": "ブランチ", // Branch
  "info.path": "パス", // Path
  "info.recentCommits": "最近のコミット", // Recent Commits
  "info.noCommits": "コミットなし", // No commits
  "tree.killProcess": "プロセスを終了", // Kill Process
  "tree.killProcessSelected": (n: number) => `${n} 件のプロセスを終了`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `「${name}」のプロセスを終了しますか？実行中のタスクは中断されます。保存済みの会話履歴とファイルは保持されます。`,
  "tree.killProcessConfirmMany": (n: number) => `実行中の ${n} 件のセッションのプロセスを終了しますか？実行中のタスクは中断されます。保存済みの会話履歴とファイルは保持されます。`,
  "tree.confirmArchive": (count: number) => `${count ? "×" + count + " " : ""}アーカイブ?`,
  "tree.confirmDelete": (count: number) => `${count ? "×" + count + " " : ""}削除?`,
  "tree.archiveFailed": "セッションをアーカイブできませんでした。",
  "tree.deleteFailed": "セッションを削除できませんでした。",
  "tree.chronological": "最終アクティビティ順（保留中を先頭に表示）",
  "tree.archiveSession": "セッションをアーカイブ", // Archive Session
  "tree.archiveGroup": "グループをアーカイブ", // Archive Group
  "tree.archiveCollection": "コレクションをアーカイブ", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "一時", // scratch
  "tree.persistSession": "永続セッションに変換…", // Make Permanent Session…
  "tree.persistDoc": "ディスクに保存…", // Save to Disk…
  "tree.closeScratch": "下書きを閉じる", // Close Scratch
  "tree.importProject": "プロジェクトをインポート", // Import Project
  "tree.createProject": "プロジェクトを作成",
  "tree.dropFoldersHint": "フォルダーをここにドロップすると、プロジェクトとして追加されます",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "新規コレクション",
  "tree.convertToCollection": "コレクションに変換",
  "tree.deleteCollection": "コレクションを削除",
  "collection.title": "新規コレクション",
  "collection.name": "コレクション名",
  "collection.namePlaceholder": "research",
  "collection.submit": "コレクションを作成",
  "collection.duplicateName": "同じ名前のコレクションがすでに存在します。",
  "collection.tag": "ディレクトリなし",
  "collection.deleteTitle": "コレクションを削除",
  "collection.deleteBody": (name) =>
    `コレクション「${name}」を削除しますか？所属するプロジェクトは内容を保持したまま最上位に移動します。コレクション直属のグループと未アーカイブのセッションは削除され、アーカイブ済みのセッションは保持されます。`,
  "collection.projectCount": (count) => `${count} 件のプロジェクト`, // {count} projects
  "collection.renameTitle": "コレクション名を変更",
  "collection.convertTitle": "コレクションに変換",
  "collection.convertDesc": "このグループをコレクションに変換すると、配下にプロジェクトやサブグループを配置できます。既存のセッションとサブグループはそのまま保持されます。",
  "collection.convertSubmit": "変換",
  "collection.moveTo": "コレクションへ移動",
  "collection.none": "最上位",
  "collection.setWorkingDir": "作業ディレクトリを設定…",
  "collection.setWorkingDirTitle": "コレクションの作業ディレクトリ",
  "collection.workingDir": "作業ディレクトリ",
  "collection.workingDirOptional": "作業ディレクトリ（任意）",
  "collection.workingDirPlaceholder": "空欄の場合は既定ディレクトリなし",
  "collection.workingDirDesc": "このコレクション内で作成されるセッションは、このディレクトリで開始されます。独自のディレクトリを持たない子コレクションは親から継承します。",
  "collection.workingDirHint": "空欄にするとディレクトリを紐付けません。セッションはホームディレクトリで開始されます。",
  "collection.workingDirInheritHint": (parentName, path) =>
    `空欄にすると「${parentName}」（${path}）から継承します。`,
  "collection.inheritedFrom": (parentName) => `${parentName} から継承`,
  "group.setProject": "プロジェクトを設定…",
  "group.setProjectTitle": "グループのプロジェクト",
  "group.project": "プロジェクト",
  "group.projectNone": "なし",
  "group.projectDesc":
    "このグループと、独自のプロジェクトを持たないサブグループで新しく作成されるセッションは、プロジェクトのフォルダで開始され、そのプロジェクトの作業として扱われます。",
  "group.projectInherit": (groupName, projectName) => `「${groupName}」から継承（${projectName}）`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName}（${groupName} から継承）`,
  "collection.clearWorkingDir": "クリア",
  "tree.cloneProject": "Git からクローン", // Clone from Git
  "createProject.title": "プロジェクトを作成",
  "createProject.name": "プロジェクト名",
  "createProject.namePlaceholder": "my-project",
  "createProject.choose": "選択…",
  "createProject.invalidName":
    "/ または \\ を含まない単一のフォルダー名を入力してください。",
  "createProject.creating": "作成中…",
  "createProject.submit": "プロジェクトを作成",
  "clone.title": "Git リポジトリをクローン", // Clone Git Repository
  "clone.url": "リポジトリ URL", // Repository URL
  "clone.urlPlaceholder": "https://… または git@…",
  "clone.branch": "ブランチ（任意）", // Branch (optional)
  "clone.branchPlaceholder": "空欄なら既定のブランチ", // Default branch if empty
  "clone.folder": "フォルダ名", // Folder name
  "clone.folderPlaceholder": "URL から自動取得", // Auto from URL
  "clone.cloning": "クローン中…", // Cloning…
  "clone.cancelling": "キャンセル中…",
  "clone.stageStarting": "Git を起動しています…",
  "clone.stageConnecting": "リポジトリに接続しています…",
  "clone.stagePreparing": "オブジェクトを準備しています…",
  "clone.stageReceiving": "オブジェクトを受信しています…",
  "clone.stageResolving": "差分を解決しています…",
  "clone.stageCheckout": "ファイルをチェックアウトしています…",
  "clone.stageFinalizing": "完了処理中…",
  "clone.stageImporting": "プロジェクトをインポートしています…",
  "clone.elapsed": (seconds: number) => `経過 ${seconds} 秒`,
  "clone.slowHint":
    "30 秒間進捗がありません。リモートマシンのネットワークまたはプロキシを確認するか、キャンセルして再試行してください。",
  "clone.submit": "クローン", // Clone
  "tree.archivedSessions": "アーカイブ済みセッション", // Archived Sessions
  "tree.searchPlaceholder": "セッション / グループを検索…", // Search sessions / groups…
  "tree.clearSearch": "検索をクリア", // Clear search
  "tree.filterWorking": "作業中", // Working
  "tree.filterAsking": "対応待ち", // Pending
  "tree.filterWaiting": "確認済み", // Viewed
  "tree.filterBackground": "タスク実行中", // Tasks running
  "tree.filterStatus": "ステータスで絞り込み", // Filter by status
  "tree.refreshStatusFilter": "ステータスフィルターを更新",
  "tree.refreshStatusMatch": "ステータスを更新",
  "tree.setStatus": "ステータスを設定", // Set Status
  "tree.muteSession": "ミュート", // Mute
  "tree.unmuteSession": "ミュートを解除", // Unmute
  "tree.mutedHint": "ミュート中 · 対応待ちにならない", // Muted · never enters Pending
  "tree.filterStatusSection": "ステータス", // Status
  "tree.filterMarkSection": "マーク", // Mark
  "tree.sortSection": "並び順", // Order
  "tree.sortByActivity": "アクティビティ順に並べ替え", // Sort by activity
  "tree.newSessionsAtTop": "新しいセッションを先頭に追加",
  "tree.limitSidebarSessions": "セッションを5件に制限",
  "tree.showMoreSessions": "さらに表示",
  "tree.sortByActivityHint": "最近アクティブなプロジェクトとセッションを上に表示します。オフにすると手動の並び順に戻ります。", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "メイン",
  "tree.viewUntitled": "名称未設定ビュー",
  "tree.viewDefaultName": (n) => `ビュー ${n}`,
  "tree.viewPrimary": "メインビュー",
  "tree.viewManage": "ビューを管理",
  "tree.viewSetPrimary": "メインに設定",
  "tree.viewRename": "ビュー名を変更",
  "tree.viewName": "ビュー名",
  "tree.viewDelete": "ビューを削除",
  "tree.viewDeletePrimary": "メインビューは削除できません",
  "tree.viewDeleteTitle": "ツリービューを削除",
  "tree.viewDeleteConfirm": (name) =>
    `「${name}」を削除しますか？保存された検索とフィルターは削除されますが、プロジェクトとセッションには影響しません。`,
  "tree.viewSplitRight": "ツリービューを右に分割",
  "tree.viewSplitDown": "ツリービューを下に分割",
  "tree.viewAdd": "現在のツリービューを新しいタブにコピー",
  "tree.viewCount": (n) => `${n} 個のツリービュー`,
  "mark.menu": "マーク", // Mark
  "mark.urgent": "緊急", // Urgent
  "mark.important": "重要", // Important
  "mark.bug": "バグ", // Bug
  "mark.done": "完了", // Done
  "mark.wip": "進行中", // In progress
  "mark.pinned": "ピン留め", // Pinned
  "mark.idea": "アイデア", // Idea
  "mark.caution": "注意", // Caution
  "tree.clearAllNotifications":
    "通知バッジをすべてクリア（セッションのドットと Dock バッジ）", // Clear all notification badges…
  "tree.noProjectsPre":
    "プロジェクトがまだありません。フォルダーアイコンをクリック、または ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": " でディレクトリをインポートしてください。", // to import a directory.
  "tree.openProject": "プロジェクトを開く", // Open Project
  "tree.noAttention": "ステータス絞り込みに一致するセッションはありません", // No sessions match the status filter
  "tree.noMatch": "一致なし", // No matches
  "tree.otherProjects": "その他のプロジェクト", // Other projects

  // Dialog fields
  "tree.groupName": "グループ名", // Group name
  "tree.sessionNameAuto": "セッション名（空欄で自動命名）", // Session name (leave empty to auto-name)
  "tree.editSession": "セッションを編集", // Edit Session
  "tree.sessionName": "セッション名", // Session name
  "tree.shellLabel": "シェル（空欄でシステム既定）", // Shell (leave empty for system default)
  "tree.shellMenu": "シェル", // Shell
  "tree.downloadFullGitbash": "完全版 Git Bash をダウンロード",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "完全版 Git Bash をダウンロード中…",
  "gitbash.extracting": "完全版 Git Bash を展開中…",
  "gitbash.done": "完全版 Git Bash の準備ができました。",
  "gitbash.failed": "Git Bash のダウンロードに失敗しました",
  "tree.shellSystemDefault": "システム既定", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name}（既定）`,
  "form.customOption": "カスタム…", // Custom…
  "tree.cwdLabel": "作業ディレクトリ（空欄でプロジェクトルート）", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "起動コマンド（任意）", // Startup command (optional)
  "tree.engineLabel": "表示形式",
  "tree.engineTui": "ターミナルビュー",
  "tree.engineChat": "会話ビュー",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "エージェント本体のターミナル画面で実行します。",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "メッセージとツールカードで表示し、権限の要求は画面上で応答します。",
  "tree.agentArgsLabel": "起動引数（任意）", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "作業ディレクトリ",
  "tree.workingDirPlaceholder": "空欄なら既定のディレクトリ",
  "preset.savedTitle": "保存済みプリセット",
  "preset.empty": "保存済みのプリセットはありません。",
  "preset.deleteHint": "プリセットを削除しても、既存のセッションは削除されません。",
  "preset.deleteNamed": (name: string) => `プリセット「${name}」を削除`,
  "preset.deleteConfirm": (name: string) => `プリセット「${name}」を削除しますか？`,
  "preset.execPathLabel": "実行ファイル（任意）",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "空欄ならエージェントに設定済みのコマンドを使います。指定するとこのセッションだけが互換の別プログラムで動きます。",
  "preset.saveLabel": "プリセットとして保存",
  "preset.namePlaceholder": "プリセット名",
  "preset.iconChoose": "アイコンを選択",
  "preset.iconClear": "削除",
  "preset.iconHint":
    "正方形の画像が最適です。それ以外は切り取って 64x64 に縮小します。",
  "tree.permissionSkipLabel": "すべての権限確認をスキップ", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "起動時にこのエージェントのバイパス用フラグを付与します（例: Claude の --dangerously-skip-permissions。Codex はサンドボックスも無効化）。毎回の起動で有効になるため、慎重に使用してください。",
  "tree.permissionUnsupported":
    "OpenCode は設定ファイルで権限を管理し、対応する起動フラグがないため、この項目は適用されません。",
  "tree.permissionUnsupportedPi":
    "Pi は設計上、権限確認のプロンプトなしでツールを実行するため、この項目は適用されません。",

  // New agent-session dialog
  "newAgent.desc":
    "セッション名とカスタム起動引数（agent コマンドに渡されます。例: --model opus）は任意です。両方空のまま Enter を押すと通常どおり起動します。", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "一括削除", // Batch Delete
  "tree.deleteProjectTitle": "プロジェクトを削除", // Delete Project
  "tree.deleteGroupTitle": "グループを削除", // Delete Group
  "tree.deleteSessionTitle": "セッションを削除", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `選択した ${n} 件を削除します（プロジェクト/グループは配下のサブグループとセッションも連鎖削除されます）。この操作は取り消せません。`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `プロジェクト「${name}」を削除しますか？配下のサブグループとセッションもすべて削除されます。この操作は取り消せません。`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `グループ「${name}」を削除しますか？配下のサブグループとセッションもすべて削除されます。この操作は取り消せません。`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `セッション「${name}」（およびすべての子セッション）を削除しますか？この操作は取り消せません。`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "名前", // Name
  "info.type": "種類", // Type
  "info.status": "状態", // Status
  "info.notYetCaptured": "未生成（初回実行後に取得）", // Not yet generated (captured after first run)
  "info.sessionId": "セッション ID", // Session ID
  "info.projectId": "プロジェクト ID", // Project ID
  "info.cwd": "作業ディレクトリ", // Working dir
  "info.initCmd": "起動コマンド", // Startup cmd
  "info.agentArgs": "起動引数", // Launch args
  "info.launchCmd": "完全な起動コマンド", // Full launch command
  "info.permission": "権限", // Permission
  "info.permissionSkip": "すべての確認をスキップ", // Skip all confirmations
  "info.parentSessionId": "親セッション ID", // Parent ID
  "info.termTitle": "ターミナルタイトル", // Terminal title
  "info.notifications": "通知", // Notifications
  "info.muted": "ミュート中（対応待ちにならない）", // Muted (never enters Pending)
  "info.createdAt": "作成日時", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `${count} 件の結果`,
  "importSessions.selected": ({ count }: { count: number }) => `${count} 件選択中`,
  "importSessions.clearSelection": "選択を解除",
  "importSessions.clearFilters": "絞り込みを解除",
  "importSessions.agentFilter": "エージェントで絞り込む",
  "importSessions.allAgents": "すべてのエージェント",
  "importSessions.noHistory": "このプロジェクトのディレクトリにセッション履歴はありません。",
  "importSessions.title": "セッションをインポート",
  "importSessions.description": "作業ディレクトリがこのプロジェクトと一致する Codex、Claude、OpenCode、Pi、OMP、ZCode、DeepSeek、Kiro の既存セッションを検索します。セッションを選択してプロジェクトに追加し、開くと会話を再開できます。現在、Kiro の履歴はテキストのみの記録を表示できます。",
  "importSessions.search": "タイトル、エージェント、セッション ID で検索",
  "importSessions.empty": "一致するセッションが見つかりません。",
  "importSessions.imported": "インポート済み",
  "importSessions.confirm": ({ count }: { count: number }) => `インポート（${count}）`,
  "importSessions.success": ({ count }: { count: number }) => `${count} 件のセッションをプロジェクトに追加しました。`,
  "resume.title": "セッションを再開", // Resume Session
  "resume.desc":
    "エージェントの種類を選び、そのエージェント自身の session id を入力します。開くと元の会話を引き継ぎます。", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "エージェント種別", // Agent type
  "resume.sessionIdPlaceholder": "会話の session id", // Conversation session id
  "resume.confirm": "再開して開く", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "新規 worktree セッション…", // New Worktree Session…
  "worktree.worktreeNameLabel": "worktree 名", // Worktree name
  "worktree.worktreeNameHint":
    "worktree のディレクトリ名とブランチ名に使われます。", // Used as the worktree directory and branch name.
  "worktree.createFailed": "worktree の作成に失敗しました", // Couldn't create the worktree
  "worktree.noRepoRoot":
    "このプロジェクトには利用可能な git リポジトリのパスがありません。", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "使用しない", // None
  "worktreeSel.modeNew": "新規作成", // New
  "worktreeSel.modeExisting": "既存を選択", // Existing
  "worktreeSel.loading": "worktree を読み込み中…", // Loading worktrees…
  "worktreeSel.empty": "このリポジトリには既存の worktree がありません。", // No existing worktrees in this repository.
  "worktreeSel.loadFailed":
    "worktree を一覧できませんでした（git リポジトリではない？）。", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint":
    "このグループで作成したセッションは既定でこの worktree を使用します。", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "グループを Worktree に移動",
  "worktree.moveGroupHint":
    "以後このグループで作成するセッションはこの worktree を使います。既存のセッションは今のディレクトリのままです。",

  // ── Archive panel ──
  "archive.title": "アーカイブ済みセッション", // Archived Sessions
  "archive.empty1": "アーカイブ済みセッションはありません。", // No archived sessions.
  "archive.empty2":
    "サイドバーのセッションを右クリックして「セッションをアーカイブ」を選ぶとここに収納されます。", // Right-click a session in the sidebar…
  "archive.restore": "通常のセッションに戻す", // Restore to normal session
  "archive.export": "完全なコンテキストを Markdown でエクスポート", // Export full context as Markdown
  "archive.deleteForever": "完全に削除（録画も含む）", // Delete permanently (with recording)
  "archive.pickOne": "左側のアーカイブ済みセッションを選んで会話履歴を表示", // Select an archived session on the left…
  "archive.recordingEnd": "--- 録画終了 ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) => `録画の読み込みに失敗: ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "録画内を検索…", // Search in recording…
  "archive.searchTranscript": "会話内容を検索…", // Search transcript…
  "archive.searchPlaceholder": "アーカイブ内容を検索…", // Search archived content…
  "archive.msgCountAll": (n) => `${n} 件`, // {n} messages
  "archive.msgCountFiltered": (shown, total) => `${shown} / ${total} 件`, // {shown} / {total} messages
  "archive.you": "あなた", // You
  "archive.toolsUsed": (tools) => `ツール: ${tools}`, // Tools: {tools}
  "archive.noMatch": "一致するメッセージはありません", // No matching messages
  "archive.emptyTranscript": "会話履歴は空です", // Transcript is empty
  "archive.loadingTranscript": "会話履歴を読み込み中…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "セッション・履歴・ナレッジを検索…",
  "search.inLocationPlaceholder": (name) => `${name} 内を検索…`, // Search in {name}…
  "search.allLocations": "すべてのプロジェクトとコレクション", // All projects & collections
  "search.filterLocation": "プロジェクトまたはコレクションで絞り込む", // Filter by project or collection
  "search.hint":
    "セッション内容を検索します。アーカイブ済みは既定で除外され、「アーカイブも検索」で追加できます。", // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "アーカイブも検索", // Include archived
  "search.includeArchivedHint":
    "アーカイブ済みセッションも検索対象に含める（既定ではオフ）", // Also search archived sessions (off by default)
  "search.searching": "検索中…", // Searching…
  "search.progress": (sessions, bytes) => `検索中… ${sessions} 件のセッションを確認済み · ${bytes} を読み込み済み`,
  "search.noResults": "一致する項目が見つかりません", // No matches found
  "search.sessionCount": (n) => `${n} 件のセッション`, // n sessions
  "search.matchCount": (n) => `${n} 件の一致`, // n matches
  "search.pickSession": "左側のセッションを選択すると一致箇所が表示されます", // Select a session on the left to see its matches
  "search.openSession": "セッションを開く", // Open session
  "search.backToResults": "結果に戻る", // Back to results
  "search.archivedBadge": "アーカイブ済み", // Archived
  "search.summary": (m, s) => `${m} 件の一致 · ${s} 件のセッション`, // X matches · N sessions
  "search.pending": (n) => `${n} 件のセッションがまだインデックス作成中のため、結果が一部欠けている可能性があります。`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `${n} / ${total}`, // N of M
  "search.roleTerminal": "ターミナル", // Terminal
  "search.collapseGroup": "折りたたむ", // Collapse
  "search.expandGroup": "展開", // Expand
  "search.cappedNote": (l, total) => `${total} 件中 ${l} 件に移動可能`, // L of total locatable
  "search.resultCount": (n) => `${n} 件の結果`,
  "search.scopeAll": "すべて",
  "search.scopeSessions": "セッション",
  "search.scopeContent": "内容",
  "search.scopeKnowledge": "ナレッジ",
  "search.sectionAttention": "要確認",
  "search.sectionRecent": "開いている・最近",
  "search.sectionSessions": "セッション",
  "search.sectionContent": "セッション内容",
  "search.sectionKnowledge": "ナレッジベース",
  "search.sectionNotes": "ノート",
  "search.sectionMemories": "セッション知識",
  "search.recentQueries": "最近の検索",
  "search.clearRecent": "クリア",
  "search.clearInput": "検索をクリア",
  "search.viewAll": (n) => `すべて表示 (${n})`,
  "search.filterAgent": "種類で絞り込む",
  "search.allAgents": "すべての種類",
  "search.badgeOpen": "表示中",
  "search.badgeAttention": "要確認",
  "search.openInArchive": "アーカイブで開く",
  "search.openEntry": "項目を開く",
  "search.openNote": "ノートを開く",
  "search.keyNavigate": "移動",
  "search.keyOpen": "開く",
  "search.keyScope": "範囲切替",
  "search.keyClose": "閉じる",
  "search.emptyLandingTitle": "ワークスペース内へすぐ移動",
  "search.emptyLandingDesc":
    "名前やパスでセッションへ移動し、会話・ターミナル履歴の全文検索やナレッジベースの検索を行えます。",
  "search.sectionAllSessions": "すべてのセッション",
  "search.emptyContentTitle": "セッション内容を検索",
  "search.emptyContentDesc": "キーワードを入力して、会話履歴とターミナル出力を全文検索します。",
  "search.emptyKnowledgeTitle": "ナレッジ項目やノートはまだありません",
  "search.emptyKnowledgeDesc": "セッション知識やローカルの Markdown ノートを作成すると、ここに表示されます。",
  "search.emptyKnowledge": "キーワードを入力してセッション知識とノートを検索します。",
  "search.noKnowledgeResults": "一致するナレッジ項目やノートはありません。",
  "search.lineLabel": (line) => `${line} 行目`,

  // ── Center pane ──
  "center.noSession": "セッションなし", // No session
  "center.createTerminal": "ターミナルを作成", // Create Terminal
  "center.startTitle": "セッションを開始", // Start a session
  "center.startHint": "サイドバーからセッションを選ぶか、新しく始めてください。", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "未保存の変更あり", // Unsaved changes
  "tab.newTerminal": "新規ターミナル", // New terminal
  "tab.listTabs": "開いているタブ一覧",
  "tab.filterPlaceholder": "開いているタブを絞り込み…",
  "tab.noMatchingTabs": "一致するタブがありません",
  "tab.newDocument": "新規ドキュメント", // New document
  "tab.bgTitle": (n) => `バックグラウンド常駐タブ: ${n} 件（プロセスは実行中）`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `バックグラウンド ${n}`, // Background {n}
  "tab.scratchFallback": "（一時ターミナル）", // (scratch terminal)
  "tab.killBgTab": "このバックグラウンドタブを終了（プロセスも終了します）", // Kill this background tab…
  "tab.newBrowserTab": "新しいタブ", // New Tab
  "tab.refreshFile": "ファイルを再読み込み", // Refresh File
  "tab.closeOthers": "他のタブを閉じる", // Close Other Tabs
  "tab.closeRight": "右側のタブを閉じる", // Close Tabs to the Right
  "tab.closeAll": "すべてのタブを閉じる", // Close All Tabs
  "tab.sendToBackground": "バックグラウンドに移動", // Send to Background

  // ── Built-in browser ──
  "browser.back": "戻る", // Back
  "browser.forward": "進む", // Forward
  "browser.reload": "再読み込み", // Reload
  "browser.desktopOnly": "ブラウザタブはデスクトップアプリでのみ開けます。", // Browser tabs open in the desktop app only.
  "browser.stop": "読み込みを中止", // Stop loading
  "browser.openExternal": "システムのブラウザで開く", // Open in system browser
  "browser.addressPlaceholder": "URL または検索語を入力", // Enter URL or search terms
  "browser.quickAccess": "クイックアクセス", // Quick access
  "browser.loading": "読み込み中…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "VelaTerm を終了しますか？", // Quit VelaTerm?
  "quit.closeWindowTitle": "メインウィンドウを閉じますか？", // Close the main window?
  "quit.body":
    "実行中のターミナルとエージェントのセッションはすべて停止します。", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "開いている接続先の画面もすべて閉じます。", // Open remote windows will also be closed.
  "quit.saveWorkspace": "ワークスペースを保存", // Save workspace
  "quit.saveWorkspaceHint":
    "次回、同じタブと分割を復元します。ターミナルは復元されますが再起動はされません。", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "終了", // Quit
  "dormant.body":
    "保存したワークスペースから復元しました。プロセスはまだ起動していません。", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "起動", // Start
  "overlimit.title": (max) =>
    `バックグラウンド常駐が上限を超えています（最大 ${max} 件）`, // Background keep-alive over limit ({max})
  "overlimit.body":
    "All background tabs are working or awaiting your reply. Choose one to end:", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "End Selected", // End Selected
  "overlimit.keep": "Keep for Now", // Keep for Now
  "overlimit.earliest": "earliest", // earliest
  "overlimit.statusWorking": "working", // working
  "overlimit.statusAsking": "awaiting reply", // awaiting reply
  "overlimit.statusWaiting": "waiting", // waiting

  // ── Terminal pane ──
  "term.paste": "貼り付け", // Paste
  "term.pasteUseShortcut": "貼り付け（⌘V を押してください）", // Paste (press ⌘V)
  "term.selectAll": "すべて選択", // Select All
  "term.autoCopied": (n: number) => `${n} 文字を自動コピー · ⌘V で貼り付け`,
  "term.clear": "画面をクリア", // Clear
  "term.searchMenu": "検索…", // Search…  ⌘F
  "term.splitRight": "右に分割", // Split right (⌘D)
  "term.splitDown": "下に分割", // Split down (⌘⇧D)
  "term.closePane": "分割を閉じる", // Close split
  "term.redraw": "再描画", // Redraw
  "pane.chatFontSettings": "会話のフォント設定", // Conversation font settings
  "pane.termFontSettings": "ターミナルのフォント設定", // Terminal font settings
  "term.mirrorTooltip":
    "ミラー表示中（サイズは他のクライアントが制御）。クリックすると PTY をこのウィンドウのサイズに合わせます", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) =>
    `⤢ ミラー${dims} · クリックでこのウィンドウに合わせる`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) =>
    `⤢ ミラー${dims} · このウィンドウに合わせる`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `画像のアップロードに失敗: ${n} 件${lastError ? `（${lastError}）` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "クリップボードから画像を読み取れませんでした。画像をコピーし直して再試行してください。",
  "term.starting": (agent) => `${agent} を起動中…`, // Starting {agent}…
  "term.startFailed": (err) => `起動に失敗: ${err}`, // Failed to start: {err}

  // ── Agent installation guidance ──
  "agentVersion.label": "エージェントのバージョン",
  "agentVersion.loading": "バージョンを確認中…",
  "agentVersion.unavailable": "バージョンを取得できません",
  "agentVersion.running": (version) => `実行中のバージョン：${version}`,
  "agentVersion.installed": (version) => `インストール済みのバージョン：${version}`,
  "agentVersion.update": (version) => `更新あり：v${version}`,
  "agentVersion.upgrade": (version) => `バージョン ${version} が公開されています。公式の更新手順を開きます。`,
  "agentVersion.checkFailed": "更新を確認できません。",
  "agentVersion.upgradeAction": (version) => `バージョン ${version} が公開されています。クリックすると更新します。`,
  "agentUpdate.title": (label) => `${label} を更新`,
  "agentUpdate.commandHint": "VelaTerm がエージェント付属の更新コマンドを実行します：",
  "agentUpdate.confirm": "更新",
  "agentUpdate.docs": "公式の手順",
  "agentUpdate.running": "更新しています…",
  "agentUpdate.background": "このウィンドウを閉じても更新は続行されます。",
  "agentUpdate.waiting": "出力を待っています…",
  "agentUpdate.succeeded": (label, version) => `${label} を v${version} に更新しました。`,
  "agentUpdate.unchanged": (version) => `コマンドは終了しましたが、インストール済みのバージョンは v${version} のままです。上の出力を確認してください。`,
  "agentUpdate.finished": "更新コマンドが終了しました。上の出力を確認してください。",
  "agentUpdate.failed": "更新を完了できませんでした。上の出力を確認するか、コマンドをコピーしてターミナルで実行してください。",
  "agentUpdate.broken": (label) => `更新後に ${label} を起動できないため、更新は完了していません。上の出力を確認するか、${label} を再インストールしてください。`,
  "agentUpdate.timedOut": "15 分経っても終わらなかったため、更新を停止しました。コマンドをコピーしてターミナルで実行してください。",
  "agentUpdate.restartHint": "この会話はまだ以前のバージョンで動いています。エージェントを再起動すると切り替わります。会話の内容はそのまま残り、次のメッセージを送ると新しいバージョンで起動します。",
  "agentUpdate.restart": "エージェントを再起動",
  "agentUpdate.startFailed": "更新を開始できませんでした。もう一度お試しください。",
  "agentInstall.title": (label) => `${label} がインストールされていません`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `VelaTerm は PATH 上で ${label} を見つけられませんでした。インストールするとこのセッションを起動できます。`, // couldn't find {label} on PATH
  "agentInstall.install": "今すぐインストール", // Install now
  "agentInstall.retry": "起動を再試行", // Retry launch
  "agentInstall.dismiss": "自分でインストールする", // I'll do it myself
  "agentInstall.docs": "インストール手順", // Install docs
  "agentInstall.needsNode": "Node.js / npm が必要です", // Requires Node.js / npm
  "agentInstall.runInTerminal": "ターミナルで次のコマンドを実行してインストールしてから、メッセージをもう一度送信してください。",
  "agentInstall.installing": "インストール中…", // Installing…
  "agentInstall.installingDesc": "ダウンロードしてインストールしています。数分かかる場合があります。", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "インストールが完了しませんでした。ターミナルで次のコマンドを実行して原因を確認してから、メッセージをもう一度送信してください。", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "インストール後：", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `${label} の実行ファイルパスを設定に保存しました:`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) =>
    `${label} はインストール済みです`, // {label} is installed
  "agentInstall.doneDesc": "このセッションを再起動すると使い始められます。", // Relaunch this session to start using it.
  "agentInstall.restartNow": "今すぐ再起動", // Relaunch now
  "agentInstall.later": "後で", // Later
  "agentInstall.pathLabel": "実行ファイルのパス", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "PATH 以外にインストール済みの場合は、実行ファイルのフルパスを入力します。", // Already installed outside PATH?
  "agentInstall.pathSave": "このパスを使う", // Use this path
  "agentInstall.pathBrowse": "参照…", // Browse…
  "agentInstall.openTerminal": "ターミナルでインストール",
  "agentInstall.cancelling": "キャンセル中…",
  "agentInstall.phaseDownload": "ダウンロード",
  "agentInstall.phaseExtract": "展開",
  "agentInstall.phaseVerify": "検証",
  "agentInstall.phaseRemove": "削除中…",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} MB`,
  "agentInstall.progressDownloaded": (done: string) => `${done} MB ダウンロード済み`,
  "agentInstall.notInstalledBadge": "未インストール",
  "agentInstall.statusInstalled": "インストール済み",
  "agentInstall.statusManaged": "VelaTerm でインストール済み",
  "agentInstall.statusCustom": "カスタムパス",
  "agentInstall.statusBroken": "起動できません",
  "agentInstall.reinstall": "再インストール",
  "agentInstall.removeManaged": "削除",
  "agentInstall.managedReadyDesc": (label: string) =>
    `VelaTerm による ${label} のダウンロードと検証が完了しました。このセッションを再起動すると使い始められます。`,
  "agentInstall.errNetwork":
    "インストールパッケージをダウンロードできませんでした。ネットワーク接続を確認して、もう一度お試しください。",
  "agentInstall.errChecksum":
    "ダウンロードしたパッケージの整合性検証に失敗しました。もう一度お試しください。",
  "agentInstall.errCorrupt":
    "ダウンロードしたパッケージを展開できませんでした。もう一度お試しください。",
  "agentInstall.errBroken":
    "インストールは完了しましたが、実行ファイルを起動できませんでした。再インストールするか、公式ドキュメントを確認してください。",
  "agentInstall.errNodeMissing":
    "このエージェントのインストールには Node.js と npm が必要です。先に Node.js をインストールしてから再度お試しください。",
  "agentInstall.errIo":
    "インストールファイルをディスクに書き込めませんでした。空き容量と権限を確認してください。",
  "agentInstall.errFailed":
    "インストールを完了できませんでした。もう一度試すか、下のコマンドをターミナルで実行してください。",
  "agentInstall.errUnsupported":
    "お使いのシステムでは、このエージェントの自動インストールに対応していません。",
  "agentInstall.errBusy":
    "このエージェントの別のインストール処理がまだ進行中です。しばらく待ってからお試しください。",
  "agentInstall.errRemoveFailed":
    "インストール済みファイルを削除できませんでした。実行中のセッションを閉じてから再度お試しください。",
  "agentInstall.errInUse": (label: string) =>
    `削除する前に、実行中の ${label} セッションをすべて閉じてください。`,
  "agentInstall.errDiskFull": (mb: string) =>
    `ディスクの空き容量が不足しています（最低 ${mb} MB 必要です）。空き容量を確保して再試行してください。`,
  "agentInstall.outdatedTitle": (label: string) => `${label} の更新が必要です`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `インストールされている ${label}（v${current}）は、会話ビューに必要な最小バージョン（v${minimum}）より古いです。`,
  "agentInstall.updateNow": "今すぐ更新",
  "agentInstall.updateAvailable": "更新",
  "agentInstall.statusOutdated": "要更新",
  "agentInstall.catalogInstalled": (count: number) => `インストール済み（${count}）`,
  "agentInstall.catalogAvailable": (count: number) => `インストール可能（${count}）`,
  "agentInstall.catalogRefresh": "再検出",
  "agentInstall.catalogRefreshing": "再検出中…",
  "agentInstall.catalogConfigure": "設定",
  "agentInstall.catalogHideConfig": "閉じる",
  "agentInstall.autoUpdateLabel": "VelaTerm がインストールしたエージェントを自動更新",
  "agentInstall.autoUpdateHint":
    "VelaTerm 管理のエージェントを使用中にバックグラウンドで新しいバージョンを静かに取得します。実行中のセッションは中断されません。",
  "search.placeholder": "ターミナル内を検索", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "WYSIWYG", // WYSIWYG
  "doc.visual": "ビジュアル",
  "doc.source": "ソース",
  "doc.compare": "比較",
  "doc.editorLoadFailed": "Markdown エディターを読み込めませんでした。",
  "doc.imageOnly": "ここには画像ファイルのみ挿入できます。",
  "doc.searchPlaceholder": "検索", // Find
  "doc.searchReplacePlaceholder": "置換", // Replace
  "doc.searchReplace": "置換", // Replace
  "doc.searchReplaceAll": "すべて", // All
  "doc.searchNoMatch": "一致なし", // No results
  "doc.searchCaseSensitive": "大文字小文字を区別", // Match case
  "doc.searchToggleReplace": "置換を切り替え", // Toggle replace
  "doc.fileTree": "ファイルツリー", // File tree
  "doc.treeUp": "親フォルダ", // Parent folder
  "doc.sidebar": "サイドバー", // Sidebar
  "doc.unsaved": "未保存", // Unsaved
  "doc.saveAsTitle": "名前を付けて保存", // Save As
  "doc.saveAsName": "ファイル名", // File name
  "doc.outline": "アウトライン", // Outline
  "doc.outlineEmpty": "見出しなし", // No headings
  "doc.saving": "保存中…", // Saving…
  "doc.overwriteConfirm":
    "同名のファイルが既に存在します。「上書き」で置き換えます。", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "保存", // Save
  "doc.externalChanged":
    "ファイルがディスク上で変更されました（未保存のローカル変更があります）。", // The file was modified on disk…
  "doc.reloadDiscard": "再読み込み（自分の変更を破棄）", // Reload (discard my changes)
  "doc.externalChangedClean": "ファイルがディスク上で変更されました。", // The file was modified on disk.
  "doc.reload": "再読み込み", // Reload
  "doc.ignore": "無視", // Ignore
  "doc.loadingFile": (title) => `${title} を読み込み中…`, // Loading {title}…
  "doc.closeTitle": "ドキュメントを閉じる", // Close Document
  "doc.unsavedBody": (title) => `「${title}」には未保存の変更があります。`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "保存して閉じる", // Save & Close
  "doc.closeNoSave": "保存せずに閉じる", // Close Without Saving
  "doc.conflictTitle": "保存の競合", // Save Conflict
  "doc.conflictBody":
    "ディスク上のファイルが外部で変更されています。それでも現在の内容で上書きしますか？", // The file on disk was modified externally…
  "doc.overwrite": "上書き", // Overwrite
  "doc.saveFailed": (err) => `保存に失敗: ${err}`, // Save failed: {err}
  "doc.closeTab": "タブを閉じる", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `読み取り専用：先頭 10 MB のみ表示（全 ${size}）。ファイルの残りを上書きしないよう保存は無効です。`,
  "doc.imgLoading": (title, size) => `${title}（${size}）を読み込み中…`, // Loading {title} ({size})…
  "doc.imgBeingWritten":
    "ファイルは書き込み中です。安定したら自動で再読み込みします。", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed":
    "この画像を表示できません（未対応の形式か破損しています）。", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "ウィンドウに合わせる", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed":
    "このメディアファイルを読み込めませんでした。移動または削除された可能性があります。", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed":
    "VelaTerm でこのメディアファイルを再生できません（形式またはコーデックが未対応です）。", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview":
    "このファイル形式は VelaTerm ではプレビューできません。", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "PDFとして書き出す", // Export PDF
  "doc.diagramError": "図の構文エラー", // Diagram error
  "doc.frontMatter": "YAML フロントマター", // Front matter
  "doc.focusMode": "フォーカスモード", // Focus Mode
  "doc.typewriterMode": "タイプライターモード", // Typewriter Mode
  "doc.statsLabel": "ドキュメントの統計", // Document statistics
  "doc.statWords": (_n: number, count: string) => `${count} 語`, // N words
  "doc.statCharacters": (_n: number, count: string) => `${count} 文字`, // N characters
  "doc.statLines": (_n: number, count: string) => `${count} 行`, // N lines
  "doc.statMinutes": (_n: number, count: string) => `約 ${count} 分で読了`, // N min read

  // ── Right information panel ──
  "panel.noSession": "セッション未選択", // No session selected
  "panel.collapseSection": "セクションを折りたたむ", // Collapse section
  "panel.expandSection": "セクションを展開する", // Collapse section
  "panel.openInEditor": "エディタで開く", // Open in Editor
  "panel.openInEditorTooltip":
    "中央のドキュメントエディタで開く（view コマンドと同じ）", // Open in the document editor…
  "panel.preview": "プレビュー", // Preview
  "panel.cantRead": "（このファイルを読み取れません）", // (cannot read this file)
  "panel.binary": "（バイナリファイルのためプレビューなし）", // (binary file, no preview)
  "panel.truncated": "\n…（長すぎるため省略）", // …(content truncated)
  "panel.showHidden": "隠しファイルを表示", // Show hidden files
  "panel.hideHidden": "隠しファイルを非表示", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "新規ファイル", // New File
  "files.newFolder": "新規フォルダ", // New Folder
  "files.addFolder": "ワークスペースにフォルダを追加", // Add Folder to Workspace
  "files.addFolderConfirm": "フォルダを追加", // Add Folder
  "files.removeFolder": "ワークスペースからフォルダを取り除く", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "このフォルダはすでにファイルツリーで開かれています。", // This folder is already open in the file tree.
  "files.folderMissing": "見つかりません", // Missing
  "files.nameLabel": "名前", // Name
  "files.newTooltip": "新規ファイル / フォルダ", // New file or folder
  "files.openInTerminal": "Open in Terminal",
  "files.collapseAll": "すべて折りたたむ", // Collapse All
  "files.openInBrowser": "ファイルブラウザーで開く",
  "files.revealInFinder": "Show in File Manager",
  "files.copyPath": "Copy Path",
  "files.copyRelPath": "Copy Relative Path",
  "files.filterPlaceholder": "Filter files…",
  "files.filterTruncated": "先頭の一致結果のみ表示しています。さらに文字を入力して絞り込んでください。",
  "files.dblClickOpen": "ダブルクリックで開く",
  "files.deleteConfirm": (name) =>
    `「${name}」を削除しますか？この操作は元に戻せません。`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) =>
    `${count} 件の項目を削除しますか？この操作は元に戻せません。`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "同名の項目が既に存在します", // Item already exists
  "files.pasteConflictBody": (name) =>
    `貼り付け先のフォルダーには「${name}」という名前の項目が既に存在します。`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `${current} / ${total}`, // {current} of {total}
  "files.pasteConflictApplyAll": "残りの競合すべてに適用", // Apply to all remaining conflicts
  "files.pasteReplace": "置き換える", // Replace
  "files.pasteSkip": "スキップ", // Skip
  "files.pasteKeepBoth": "両方とも残す", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "転送", // Transfers
  "transfer.download": "ダウンロード", // Download
  "transfer.upload": "ファイルをアップロード…", // Upload Files…
  "transfer.uploadTooltip": "このフォルダーにファイルをアップロード", // Upload files to this folder
  "transfer.clear": "クリア", // Clear
  "transfer.cancelled": "キャンセル済み", // Cancelled
  "transfer.failed": "失敗", // Failed
  "transfer.stalled": "再接続中…", // Reconnecting…
  "transfer.downloading": "ダウンロード中…", // Downloading…
  "transfer.savedToDownloads": "ダウンロードフォルダに保存しました", // Saved to Downloads
  "transfer.foldersUnsupported": "フォルダーはアップロードできません。", // Folders can't be uploaded.
  "drop.browserFilesHint": "ブラウザでは、ここにドロップできるのは画像だけです。その他のファイルは、先にプロジェクトへアップロードしてください。", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "ブラウザでは、ここに貼り付けられるのは画像だけです。その他のファイルは、先にプロジェクトへアップロードしてください。", // In the browser, only images can be pasted here. To use other files, upload them to the project first.
  "files.copyFailed": "一部のファイルをコピーできませんでした。ファイルがまだ存在するか、このフォルダーへの書き込み権限があるかを確認してください。", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "一部の項目を貼り付けできませんでした。元の項目が存在するか、貼り付け先フォルダーへの書き込み権限があるかを確認してください。", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) => `${n} セッション`, // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `クリックでサイドバーを「${label}」のみに絞り込み（再クリックで解除）`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `バックグラウンド ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `バックグラウンド常駐タブ数（上限 ${max}。超過時は最も古い非アクティブなタブを自動終了）`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) =>
    `バックグラウンドタブを終了しました: ${name}（上限超過）`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) => `ブラウザリモートアクセス有効: ${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "権限：確認", // Perms: Ask
  "statusbar.permSkip": "権限：スキップ", // Perms: Skip
  "statusbar.notifyOn": "Notify: On", // TODO translate
  "statusbar.notifyOff": "Notify: Off", // TODO translate
  "statusbar.zoomGroup": "表示倍率",
  "statusbar.zoomOut": "縮小",
  "statusbar.zoomIn": "拡大",
  "statusbar.zoomEdit": "表示倍率 · クリックして倍率を入力（80〜200%）",
  "statusbar.zoomInput": "表示倍率（80〜200）",
  "statusbar.permTooltip":
    "このセッションの権限モード · クリックで切り替え（このセッションのみ）", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "このセッションの権限", // This session's permissions
  "statusbar.permOptAsk": "毎回確認（既定）", // Ask each time (default)
  "statusbar.permScopeHint":
    "現在のセッションにのみ適用されます。全体の既定値は「設定 ▸ エージェント」で調整できます。", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "権限を変更しました。反映にはこのセッションの再起動が必要です。再起動すると現在の会話は継続されますが、進行中のタスクは中断されます。今すぐ再起動しますか？", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "今すぐ再起動", // Restart now
  "statusbar.permRestartLater": "後で", // Later
  "statusbar.permScopeTitle": "適用先は？", // Apply to?
  "statusbar.permScopeSession": "このセッションのみ", // This session only
  "statusbar.permScopeGlobal": "グローバル既定", // Global default
  "statusbar.permScopeGlobalHint":
    "このセッションに即時適用し、今後新規作成する同種セッションの既定値になります（設定と同期）。", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ 処理中…", // ⏳ Working…
  "notify.asking": "❓ 確認が必要です", // ❓ Needs your confirmation
  "notify.waiting": "✅ 返信済み", // ✅ Replied
  "store.subtask": "サブタスク", // Subtask
  "store.splitPane": "分割", // Split
  "export.failedTitle": "セッションのエクスポートに失敗", // Failed to export session
  "export.contextSuffix": "コンテキスト", // context

  // ── Error panel ──
  "err.renderTitle": "レンダリングエラー", // Rendering Error
  "err.renderDesc":
    "予期しないエラーが発生しました。以下の情報が問題の特定に役立ちます。", // An unexpected error occurred…
  "err.reload": "再読み込み", // Reload
  "err.uncaughtTitle": "未捕捉のエラーが発生", // Uncaught Error
  "err.uncaughtDesc": "以下の情報が問題の特定に役立ちます。", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser":
    "ブラウザでは録画再生はまだサポートされていません", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) => `画像のアップロードに失敗 (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "表示",
  "login.hidePassword": "非表示",
  "login.passwordSaveFailed": "接続しましたが、パスワードをこの端末に保存できませんでした。もう一度お試しください。",
  "login.connecting": "接続中…", // Connecting…
  "login.remoteAccess": "リモートアクセス", // Remote Access
  "login.desc":
    "このターミナルに接続するにはアクセスパスワードを入力してください。", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "アクセスパスワード", // Access password
  "login.connect": "接続", // Connect
  "login.wrongPassword": "パスワードが違います", // Wrong password
  "login.rateLimited":
    "試行回数が多すぎます。1分ほど待ってから再度お試しください。", // Too many attempts. Please wait a minute and try again.
  "login.failed": "ログインに失敗しました。もう一度お試しください", // Login failed, please try again
  "login.pairingRequired":
    "このサーバーはペアリングリンクが必要です。デスクトップアプリの「リモートアクセス」で生成したリンクを開いてください。", // This server requires a pairing link
  "login.authFailed":
    "認証に失敗しました。アクセスパスワードを確認してください。リンクを再生成した場合は新しいペアリングリンクを使用してください。", // Authentication failed, check password or use a new pairing link
  "dir.title": "プロジェクトディレクトリを選択", // Choose Project Directory
  "dir.up": "一つ上へ", // Up one level
  "dir.newFolder": "新しいフォルダ", // New Folder
  "dir.newFolderPlaceholder": "フォルダ名", // Folder name
  "dir.empty": "（空のフォルダ）", // (empty folder)
  "dir.noMatch": "一致する項目がありません", // No matching items
  "dir.showHidden": "隠しファイルを表示", // Show hidden items
  "dir.importing": "インポート中…", // Importing…
  "dir.choose": "選択", // Choose
  "dir.back": "戻る", // Back
  "dir.forward": "進む", // Forward
  "dir.editPath": "パスを入力", // Type a Path
  "dir.pathLabel": "フォルダーのパス", // Folder path
  "dir.filter": "絞り込み", // Filter
  "dir.places": "よく使う場所", // Places
  "dir.sectionLocations": "場所", // Locations
  "dir.sectionDrives": "PC", // This PC
  "dir.sectionProjects": "プロジェクト", // Projects
  "dir.sectionRecent": "最近使った項目", // Recent
  "dir.placeHome": "ホーム", // Home
  "dir.placeComputer": "コンピュータ", // Computer
  "dir.placeFileSystem": "ファイルシステム", // File System
  "dir.cantOpen": "このフォルダーを開けません。", // This folder cannot be opened.
  "dir.backTo": (path: string) => `${path} に戻る`, // Back to ${path}
  "dir.goHome": "ホームに移動", // Go to Home
  "dir.folder": "フォルダー", // Folder
  "location.label": "場所", // Location
  "location.browse": "参照…", // Browse…
  "location.pickerTitle": "場所を選択", // Choose Location
  "location.ready": "ここに新しいフォルダーを作成します。", // A new folder will be created here.
  "location.checking": "確認中…", // Checking…
  "location.missing": (path: string) => `${path} は存在しないか、開けません。`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "完全なパスを入力してください。", // Enter a full path.
  "location.exists": "同じ名前のファイルまたはフォルダーが既にあります。", // A file or folder with this name already exists.
  "dir.go": "開く", // Go
  "dir.pathPending": "このパスを開くには、Enter キーを押すか［開く］をクリックしてください。", // Press Enter or Go to open this path.
  "dir.selectedFolder": "選択したフォルダー", // Selected folder
  "dir.openFolder": "フォルダーを開く", // Open Folder
  "location.local": "ローカル", // Local
  "location.server": "サーバー", // Server
  "location.host": "不明なホスト", // Unknown host
  "location.unknownOs": "不明なシステム", // Unknown system
  "location.hostUnavailable": "ホスト情報を取得できません。", // Host information is unavailable.
  "location.invalidName": "この名前は使用できません。", // This name cannot be used.
  "location.validationFailed": "この場所を確認できませんでした。", // This location could not be checked.
  "location.enterTarget": "場所と名前を入力してください。", // Enter a location and a name.
  "location.createTo": "作成先", // Create at
  "clone.destination": "クローン先", // Clone to
  "clone.ready": "クローンできます", // Ready to clone
  "clone.defaultBranch": "デフォルトブランチ", // Default branch
  "createProject.createdRetry": "フォルダーは作成されましたが、プロジェクトをインポートできませんでした。", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "再インポート", // Retry Import
  "doc.saveTo": "保存先", // Save to
  "doc.saveAsReopen": "保存するには、ドキュメントから［名前を付けて保存］を開き直してください。", // Open Save As again from the document to save it.
  "clone.cancelClone": "クローンを中止", // Cancel Clone
  "conn.reconnecting": "接続が切断されました。再接続しています…", // Connection lost, reconnecting…
  "conn.reconnectNow": "今すぐ再接続", // Reconnect now
  "conn.retrying": "再接続しています…", // Reconnecting…
  "conn.sshReconnecting":
    "SSH接続が切断されました。トンネルを再構築しています…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown":
    "SSH接続が切断されました。「今すぐ再接続」を押して再試行してください", // SSH link is down — press Reconnect now to try again
  "reqerr.title": "リクエストに失敗しました", // Request failed
  "reqerr.dismiss": "閉じる", // Dismiss
  // ── Error Log panel ──
  "errlog.title": "エラーログ", // Error Log
  "errlog.empty": "記録されたエラーはありません。", // No errors recorded.
  "errlog.copyAll": "すべてコピー", // Copy all
  "errlog.clear": "クリア", // Clear
  "errlog.close": "閉じる", // Close

  // ── Mobile ──
  "agentPicker.title": "エージェントセッションを新規作成",
  "agentPicker.search": "エージェントとプリセットを検索",
  "agentPicker.sibling": "同じ階層",
  "agentPicker.child": "子セッション",
  "agentPicker.targetSibling": (session: string, location: string) => `${location} 内の「${session}」と同じ階層に作成します。`,
  "agentPicker.targetChild": (session: string, location: string) => `${location} 内の「${session}」の下に作成します。`,
  "agentPicker.targetProject": (project: string) => `${project} に作成します。`,
  "agentPicker.noProject": "エージェントセッションを作成するには、プロジェクトを選択するか開いてください。",
  "agentPicker.selectProject": "プロジェクトを選択",
  "agentPicker.recent": "前回使用",
  "agentPicker.noResults": (query: string) => `「${query}」に一致するエージェントやプリセットはありません。`,
  "agentPicker.loadFailed": "エージェントとプリセットを読み込めませんでした。もう一度お試しください。",
  "agentPicker.placementHint": "検索欄では Tab で階層を切り替え、↑/↓ で選択、Enter で作成します。Esc で閉じます。",
  "agentPicker.invalidTarget": "選択したグループまたは親セッションは利用できなくなりました。プロジェクトを選び直してください。",
  "agentPicker.creating": "作成中…",
  "mobile.backConnections": "接続一覧に戻る",
  "mobile.loadSlow": "読み込みに時間がかかっています。再試行するか、接続一覧に戻れます。",
  "mobile.connectionUnavailable": "接続できません",
  "mobile.pushTitle": "タスクの通知",
  "mobile.pushHint": "アプリの使用中、バックグラウンド、画面ロック中に、セッション名と返信の短いプレビューを通知します。このテキストは velaterm.com とプッシュ通知サービスに送信されます。接続用パスワードや SSH 秘密鍵は送信されません。",
  "mobile.pushEnable": "通知を有効にする",
  "mobile.pushDisable": "通知を無効にする",
  "mobile.pushTest": "テスト通知を送信",
  "mobile.pushTestSent": "テスト通知を送信待ちに追加しました。システムの通知センターをご確認ください。",
  "mobile.pushDisabled": "バックグラウンド通知は無効です。",
  "mobile.pushEnabled": "バックグラウンド通知は有効です。",
  "mobile.pushNotConfigured": "このビルドにはプッシュ通知サービスが設定されていません。",
  "mobile.pushDenied": "システム設定で通知を許可してください。",
  "mobile.pushRegistrationFailed": "デバイスの登録に失敗しました。もう一度お試しください。",
  "mobile.pushRelayUnavailable": "通知の中継サービスを利用できません。もう一度お試しください。",
  "mobile.pushHostUnavailable": "接続先でバックグラウンド通知が有効になっていません。接続先を更新して再接続してください。",
  "mobile.pushDisclosure": "バックグラウンド通知には、Getui と端末メーカーのプッシュ通知サービスを使用します。通知の配信に必要な端末識別子、ネットワーク情報、セッション名、返信の短いプレビューが処理されます。接続用パスワードや SSH 秘密鍵は送信されません。",
  "mobile.pushConnectHint": "通知を有効にした後、通知を受け取りたい接続をそれぞれ一度開いてください。",
  "mobile.pushTarget": "テストする接続",
  "mobile.copyConnection": "コピーして編集",
  "mobile.copyConnectionHint": "この接続をもとに設定を編集します。保存済みの認証情報は安全に引き継がれます。元の接続は変更されず、設定が同じ場合は既存の接続を使用します。",
  "mobile.copyConnectionReused": "この設定は保存済みです。既存の接続をそのまま使用します。",
  "mobile.inputOptions": "入力オプション",
  "mobile.connections": "接続管理",
  "mobile.more": "その他の操作",
  "mobile.empty1": "セッションがありません。", // No sessions.
  "mobile.noMatch": "一致するセッションがありません", // No matching sessions
  "mobile.empty2":
    "デスクトップ版か PC ブラウザで作成すると、ここに自動で表示されます。", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ 戻る", // ‹ Back
  "mobile.selCopy": "コピー", // Copy
  "mobile.selCancel": "キャンセル", // Cancel
  "mobile.compose": "メッセージを作成",
  "mobile.composePlaceholder": "ターミナルに送信するメッセージを入力",
  "mobile.showTranscript": "履歴",
  "mobile.showTerminal": "ターミナル",
  "mobile.newSession": "新規セッション",
  "mobile.newTerminal": "新規ターミナル",
  "mobile.directInput": "キーボードで直接入力",
  "mobile.workspaceTools": "ワークスペース",
  "mobile.filesTab": "ファイル",
  "mobile.gitTab": "Git",
  "mobile.infoTab": "詳細",
  "mobile.switchServer": "接続一覧",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "SSH で接続中…",
  "mobile.phaseConfirming": "ホストのフィンガープリントを確認してください",
  "mobile.phasePreparing": "接続先のサービスを確認または準備中…",
  "mobile.phaseForwarding": "SSH トンネルを開いています…",
  "mobile.phaseReady": "接続済み",
  "mobile.phaseDisconnected": "切断されました",
  "mobile.phaseError": "接続失敗",
  "mobile.accountAndLogin": "アカウントとログイン",
  "mobile.connectionService": "接続サービスを利用できません",
  "mobile.nativeOnly": "接続機能は iOS または Android アプリでのみ利用できます。ブラウザーではインターフェースのプレビューのみ利用できます。",
  "mobile.managedRemotely": "プロジェクトとセッションは接続先のサービスで管理されます。",
  "mobile.buildInfo": (version: string, time: string) => `アプリ v${version} · ビルド日時 ${time}`,
  "mobile.myDevices": "自分のデバイス",
  "mobile.account": "アカウント",
  "mobile.signedInHint": "ログインしました。このアカウントのデバイスで共有されているワークスペース、プロジェクト、セッションを表示できます。",
  "mobile.manageAccount": "アカウントを管理",
  "mobile.signOut": "ログアウト",
  "mobile.viewMyDevices": "自分のデバイスを表示",
  "mobile.noDevices": "このアカウントにログインしているデバイスはまだありません。",
  "mobile.online": "オンライン",
  "mobile.offline": "オフライン",
  "mobile.deviceNotSharing": "このデバイスはまだコンテンツを共有していません。",
  "mobile.scopeMachine": "ワークスペース全体",
  "mobile.scopeProject": "プロジェクト",
  "mobile.scopeSession": "セッション",
  "mobile.sharingNotReady": "共有コンテンツはまだ準備できていません。対象デバイスの共有設定を確認してください。",
  "mobile.deviceOffline": "デバイスがオフラインです。対象デバイスで VelaTerm を開き、ネットワークに接続したままにしてください。",
  "mobile.viewShared": "共有コンテンツを表示 →",
  "mobile.devicesUnavailable": "デバイス一覧を読み込めませんでした。もう一度お試しください。",
  "mobile.accountUnavailable": "アカウントの状態を読み込めませんでした。ネットワーク接続を確認して、もう一度お試しください。",
  "mobile.signInTitle": "VelaTerm にログイン",
  "mobile.signInHint": "メールアドレスとパスワード、または外部サービスのアカウントでログインすると、自分のデバイスと共有コンテンツを確認できます。",
  "mobile.signIn": "ログイン",
  "mobile.checkSignIn": "ログイン状態を確認",
  "mobile.waitingSignIn": "ログインの確認を待っています…",
  "mobile.workspaceTitle": "ワークスペース",
  "mobile.workspaceHint": "リモートホストに接続して、作業を続けられます。",
  "mobile.newSsh": "＋ SSH 接続",
  "mobile.newUrl": "＋ URL 接続",
  "mobile.scanToConnect": "QR コードで接続",
  "mobile.noConnections": "保存した接続はまだありません。SSH または URL 接続を追加するか、「自分のデバイス」を開いて、同じアカウントのデバイスが共有しているコンテンツを確認してください。",
  "mobile.tapToConnect": "タップして接続 →",
  "mobile.webPasswordSaved": "アクセスパスワードは保存済みです",
  "mobile.deleteConnectionTitle": "接続を削除",
  "mobile.deleteConnectionConfirm": (name: string) => `「${name}」と保存済みの認証情報を削除しますか？リモートのプロジェクトは削除されません。`,
  "mobile.connectionMissing": "接続が見つかりません",
  "mobile.editConnection": "接続を編集",
  "mobile.addSshHost": "SSH 接続を追加",
  "mobile.addUrlConnection": "URL 接続を追加",
  "mobile.connectionName": "接続名",
  "mobile.serviceUrl": "サービスのアドレス",
  "mobile.scanToFill": "QR コードから入力",
  "mobile.openingCamera": "カメラを起動中…",
  "mobile.scanCancelled": "スキャンをキャンセルしました",
  "mobile.scanDone": "サービスのアドレスを検出しました。確認してから、保存して接続してください。",
  "mobile.scanNativeOnly": "QR コードのスキャンは iOS または Android アプリでのみ利用できます。",
  "mobile.webPasswordOptional": "アクセスパスワード（任意）",
  "mobile.keepPassword": "空欄にすると現在のパスワードを保持します",
  "mobile.webPasswordLater": "接続後に入力することもできます",
  "mobile.webPasswordSavedHint": "アクセスパスワードは保存済みで、再接続時に自動で使用されます。空欄のままにすると、保存済みのパスワードが保持されます。",
  "mobile.webPasswordStorageHint": "パスワードは端末の安全なストレージに保存されます。接続後に入力する際に、パスワードの保存を選ぶこともできます。",
  "mobile.sshHost": "SSH ホスト",
  "mobile.sshHostPlaceholder": "ホスト名または IP アドレス",
  "mobile.sshPort": "SSH ポート",
  "mobile.username": "ユーザー名",
  "mobile.authMethod": "認証方式",
  "mobile.authPassword": "パスワード",
  "mobile.authKeyAndroid": "秘密鍵（OpenSSH Ed25519 / RSA）",
  "mobile.authKey": "秘密鍵（OpenSSH Ed25519）",
  "mobile.sshPassword": "SSH パスワード",
  "mobile.privateKey": "秘密鍵",
  "mobile.keepPrivateKey": "空欄にすると保存済みの秘密鍵を保持します",
  "mobile.pastePrivateKey": "OpenSSH の秘密鍵を貼り付け",
  "mobile.passphraseOptional": "鍵のパスフレーズ（任意）",
  "mobile.keepPassphrase": "空欄にすると現在のパスフレーズを保持します",
  "mobile.sshSecretSavedHint": "SSH の認証情報は端末の安全なストレージに保存されています。編集時に入力欄を空欄のままにすると、保存済みの認証情報が保持されます。",
  "mobile.remoteService": "リモートサービス",
  "mobile.serviceAuto": "VelaTerm サービスを自動検索",
  "mobile.serviceManual": "既存サービスのポートを指定",
  "mobile.remotePort": "リモートホストのループバック HTTP ポート",
  "mobile.webPasswordAutoHint": "アクセスパスワードは保存済みで、再接続時に自動で使用されます。",
  "mobile.prepareService": "利用できるサービスがない場合に VelaTerm サービスをダウンロードして起動",
  "mobile.prepareServiceHint": "自動準備では、署名を検証済みの実行ファイル、設定、ログをリモートホストの ~/.velaterm/ に保存し、サービスを実行したままにします。Python 3 と Ed25519 対応の OpenSSL が必要です。既存のサービスを再利用する場合や、そのポートを指定する場合は、これらのツールは不要です。",
  "mobile.saveConnection": "接続を保存",
  "mobile.saveAndConnect": "保存して接続",
  "mobile.loginOpening": "ブラウザーでログインページを開いています…",
  "mobile.loginFinishInBrowser": "ブラウザーでログインを完了してから、アプリに戻ってください。",
  "mobile.loginChecking": "ログイン状態を確認中…",
  "mobile.loginSuccess": "ログインしました。",
  "mobile.loginWaiting": "ログインの確認を待っています。ログインが完了すると、アカウントとデバイス一覧が自動で更新されます。",
  "mobile.loginExpired": "ログイン要求の有効期限が切れました。もう一度ログインしてください。",
  "mobile.loginRetrying": "アカウントサービスに一時的に接続できません。再試行中です。ログインし直す必要はありません。",

  // ── Other shared components ──
  "splitter.dragToResize": "ドラッグでサイズを調整", // Drag to resize
  "transport.wsDisconnected": "WebSocket が切断されました", // WebSocket disconnected
  "transport.wsConnectFailed": "WebSocket 接続に失敗しました", // WebSocket connection failed
  "transport.cmdFailed": "コマンドが失敗しました", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `このコマンドはリモートクライアントでは利用できません: ${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `この設定キーはリモートクライアントからは書き込めません: ${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `リモートクライアントはアプリのデータディレクトリ内のファイルにアクセスできません: ${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe (built-in WYSIWYG editor UI) ──
  "crepe.placeholder": "本文を入力するか、/ で挿入メニューを開きます", // Type text, or press / for the insert menu
  "crepe.textGroup": "テキスト", // Text
  "crepe.paragraph": "本文", // Text
  "crepe.h1": "見出し 1", // Heading 1
  "crepe.h2": "見出し 2", // Heading 2
  "crepe.h3": "見出し 3", // Heading 3
  "crepe.h4": "見出し 4", // Heading 4
  "crepe.h5": "見出し 5", // Heading 5
  "crepe.h6": "見出し 6", // Heading 6
  "crepe.quote": "引用", // Quote
  "crepe.divider": "区切り線", // Divider
  "crepe.listGroup": "リスト", // List
  "crepe.bulletList": "箇条書き", // Bullet List
  "crepe.orderedList": "番号付きリスト", // Ordered List
  "crepe.taskList": "タスクリスト", // Task List
  "crepe.advancedGroup": "挿入", // Insert
  "crepe.image": "画像", // Image
  "crepe.codeBlock": "コードブロック", // Code Block
  "crepe.table": "表", // Table
  "crepe.math": "数式", // Math
  "crepe.linkPlaceholder": "リンクを貼り付けまたは入力…", // Paste or type a link…
  "crepe.upload": "アップロード", // Upload
  "crepe.uploadImage": "画像をアップロード", // Upload Image
  "crepe.orPasteImageLink": "または画像リンクを貼り付け", // or paste an image link
  "crepe.imageCaption": "画像の説明", // Image caption
  "crepe.confirm": "確認", // Confirm
  "crepe.searchLanguage": "言語を検索", // Search language
  "crepe.noResult": "一致なし", // No results
  "crepe.edit": "編集", // Edit
  "crepe.collapse": "折りたたむ", // Collapse
  // ── Additional right and bottom bar entries ──
  "info.project": "プロジェクト", // Project
  "info.collection": "コレクション", // Collection
  "panel.sessionInfo": "セッション情報", // Session info
  "panel.gitTitle": "Git ステータス", // Git status
  "panel.gitProbing": "確認中…", // Checking…
  "panel.gitNotRepo": "Git リポジトリではありません", // Not a Git repository
  "panel.gitBranch": "ブランチ", // Branch
  "panel.gitStaged": "ステージ済み", // Staged
  "panel.gitUnstaged": "変更", // Changed
  "panel.gitUntracked": "未追跡", // Untracked
  "bottombar.running": "実行中", // Running
  "bottombar.collapseTasks": "タスク欄を閉じる", // Collapse tasks
  "bottombar.expandTasks": "タスク欄を開く", // Expand tasks
  "bottombar.sound": "🔔 サウンド", // 🔔 Sound
  "bottombar.muted": "🔕 ミュート", // 🔕 Muted
  "bottombar.overview": "セッション概要", // Sessions overview
  "bottombar.noSessions": "セッションがありません", // No sessions
  "doc.pdfFilter": "PDF ファイル", // PDF file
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
  "updater.downloadManually": "手動でダウンロード",
  "updater.downloadManuallyHint": "ブラウザでダウンロードページを開きます。",
  "updater.windowsNotice":
    "VelaTerm will close while the installer runs, then reopen on its own.", // TODO translate
  "updater.portableNotice":
    "このポータブル版は自動では更新されません。新しいバージョンをダウンロードし、このフォルダと置き換えてください。設定とセッションはそのまま引き継がれます。",
  "updater.installingWindows":
    "Installing… VelaTerm is about to close. The installer will finish the update and reopen it.", // TODO translate
  "statusbar.updateAvailable": (version) => `Update ${version}`, // TODO translate
  "statusbar.updateDownloading": (pct) => `Updating… ${pct}%`, // TODO translate
  "statusbar.updateInstalling": "Installing…", // TODO translate
  "statusbar.updateReady": "Restart to update", // TODO translate
  "statusbar.updateFailed": "Update failed", // TODO translate
  "statusbar.updateTooltip": "Click for details", // TODO translate
  "statusbar.skillsAvailable": "Vela Skills をインストール",
  "skills.title": "Vela Skills をインストール",
  "skills.subtitle": "インストールすると、Claude Code と Codex の会話で次の VelaTerm 機能を使えるようになります。Claude Code では /vspawn、Codex では $vspawn のように入力します。",
  "skills.vspawn": "子セッションを作成してタスクを任せます。",
  "skills.vspawnTree": "専用のワークツリーを持つ子セッションを作成します。",
  "skills.vopen": "ファイルや Web ページを VelaTerm で開きます。",
  "skills.vartifact": "視覚的な成果を、セッションの横にライブの HTML ページとして表示します。", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "ほかのセッションの会話を読み取ります。",
  "skills.vask": "ほかのセッションについて質問し、簡潔な回答を得ます。",
  "skills.vsearch": "すべてのセッションの会話を検索します。",
  "skills.vstat": "作業中または入力待ちのセッションを確認します。",
  "skills.vtell": "ほかのセッションにメッセージを送信します。",
  "skills.vkb": "プロジェクトの CodeGraph とナレッジベースを照会します。",
  "skills.vapp": "エージェントに VelaTerm を操作させます。各操作はユーザーの確認後に実行されます。",
  "skills.settingsHint": "後から「設定 > 詳細設定」でもインストールできます。",
  "skills.installFailed": (err) => `インストールに失敗しました: ${err}`,
  "skills.dontRemind": "今後表示しない",
  "skills.later": "後で",
  "skills.install": "インストール",
  "skills.installing": "インストール中…",

  // ── セッションビュー（エージェントのセッションを会話として読む） ──
  "session.showConversation": "会話ビュー",
  "session.showTerminal": "ターミナルビュー",
  "session.switchTitle": "ビューを切り替えるとエージェントが再起動します",
  "session.switchBody": "進行中のターンは中断されます。会話の内容は残ります。",
  "session.switchBodyBackground": "エージェントが開始したバックグラウンドタスクは停止する場合があり、終了してもエージェントには通知されません。会話の内容は残ります。",
  "session.switchConfirm": "切り替える",
  "session.terminalViewHint": "ここをクリックすると、ターミナルビューに戻れます。",
  "session.loading": "会話を読み込んでいます…",
  "session.unavailable": "この会話はまだ読み取れません",
  "session.working": "実行中…",
  "session.thinking": "思考",
  "session.toolRunning": "実行中",
  "session.toolUnknown": "ツール",
  "session.toolFailed": "失敗しました",
  "session.toolNoDetail": "これ以上の記録はありません",
  "session.showMore": (n: number) => `残り ${n} 文字を表示`,
  "session.showLess": "折りたたむ",
  "session.composerHint": "エージェントに送信 · Enter で送信、Shift+Enter で改行",
  "session.send": "送信",

  // ── チャットエンジン（プロトコルで駆動するセッション） ──
  "chat.empty": "下の入力欄から会話を開始できます。",
  "chat.interrupt": "停止",
  "chat.interruptTooltip": "停止 · Esc",
  "chat.allow": "許可",
  "chat.deny": "拒否",
  "chat.permissionAsk": (tool: string) => `${tool} の実行許可を求めています`,
  "chat.exited": (code: number) => `エージェントが終了しました（コード ${code}）`,
  "chat.modeNextTurn": "次のターンから適用",
  "chat.modePendingHint": (current: string, next: string) =>
    `現在の権限：${current}。${next} は次のターンから適用されます。現在のターンは元の権限で続行します。`,
  "chat.modeTooltip": "許可モード",
  "chat.collaborationModeTooltip": "協働モード",
  "chat.collaborationMode.default": "デフォルト",
  "chat.collaborationMode.defaultHint": "作業を進め、判断が必要な場合のみ質問します",
  "chat.collaborationMode.plan": "プラン",
  "chat.collaborationMode.planHint": "調査して計画を作成し、質問には選択式カードを使用できます",
  "chat.moreOptions": "その他",
  "chat.modelTooltip": "モデル",
  "chat.keepChoice": "既定にする",
  "chat.keepChoiceFor": (model) => `${model} の既定にする`,
  "chat.followModelDefault": (agent: string) => `${agent} の既定設定を使用`,
  "chat.followModelDefaultHint": "エージェントの設定に基づくモデルを使用します。",
  "chat.savedModelDefault": "アプリの既定",
  "chat.catalogWebsite": "ウェブサイトのモデル一覧",
  "chat.catalogCache": "キャッシュ済みのモデル一覧",
  "chat.catalogBundled": "内蔵のモデル一覧",
  "chat.catalogChecked": (time: string) => `最終確認：${time}`,
  "chat.catalogFailed": "更新に失敗しました。既存の一覧は引き続き使用できます。",
  "chat.catalogRefresh": "更新",
  "chat.modelsCliOutdated": "このバージョンの Claude Code はモデル一覧を提供できません。Claude Code を更新すると、利用可能なすべてのモデルが表示されます。",
  "chat.modelsLoadFailed": "モデル一覧を読み込めませんでした。",
  "chat.modelsEmpty": "利用可能なモデルがありません。",
  "chat.modelDefault": "既定のモデル",
  "chat.mode.default": "毎回確認",
  "chat.mode.agentDefault": "エージェント既定",
  "chat.mode.acceptEdits": "編集を自動承認",
  "chat.mode.plan": "計画モード",
  "chat.permissionRestart.unconfirmed": "接続が切れたため、権限の切り替え結果を確認できません。再接続して、会話の現在の権限を確認してください。",
  "permission.stateUnavailable": "権限の状態を取得できません",
  "permission.currentUnknown": "現在の権限は未確認",
  "permission.notRunning": "停止中",
  "permission.applied": "適用済み",
  "permission.nextTurn": "次のメッセージから適用",
  "permission.restart": "このセッションの再起動後に適用",
  "permission.nextStart": "次回起動時に適用",
  "permission.defaultHint": "新しく作成するセッションの既定の権限です。既存のセッションの権限設定は変わりません。",
  "chat.permissionRestart.title": "再起動して確認をスキップしますか？",
  "chat.permissionRestart.body": "確認をスキップするには Claude の再起動が必要です。現在の応答は中断されますが、会話履歴は保持されます。切り替えが成功すると、権限の確認が省略されます。",
  "chat.permissionRestart.confirm": "再起動して適用",
  "chat.permissionRestart.busy": "再起動中…",
  "chat.permissionRestart.failed": (detail: string) => "権限の切り替えに失敗しました。元の権限モードを保持しています。" + detail,
  "chat.permissionRestart.tasks": "キュー内のメッセージを処理または削除し、バックグラウンドタスクを停止してから再起動してください。",
  "chat.permissionRestart.stale": "会話のプロセスが変更されました。「確認なし」をもう一度選択してください。",
  "chat.permissionRestart.noHistory": "この会話はまだ再開できません。初期化が完了してから再試行してください。",
  "chat.mode.bypassPermissions": "確認なし",
  "chat.mode.readOnly": "読み取り専用",
  "chat.mode.fullAccess": "フルアクセス",
  "chat.placeholder": "エージェントに送信。/コマンド・/スキル・@ファイル も使えます",
  "chat.command.clearDescription": "このセッションをアーカイブして新しい会話を始める",
  "chat.command.resumeDescription": "このディレクトリの過去の Claude 会話を再開する",
  "chat.resume.title": "過去の Claude 会話を再開",
  "chat.resume.searchPlaceholder": "タイトルまたは会話 ID で絞り込み…",
  "chat.resume.empty": "このディレクトリに再開できる Claude 会話はありません。",
  "chat.resume.current": "現在",
  "chat.resume.resuming": "再開中…",
  "chat.command.renameDescription": "このセッションタブの名前を変更する",
  "chat.command.renameHint": "<新しい名前>",
  "chat.command.renameEmpty": "/rename の後に新しい名前を入力してください。",
  "chat.command.colorDescription": "このセッションタブに色を付ける（default で元に戻す）",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "次のいずれかを指定してください：red、blue、green、yellow、purple、orange、pink、cyan、default。",
  "chat.command.rewindDescription": "直近のユーザーメッセージから巻き戻す範囲を選ぶ",
  "chat.command.rewindUnavailable":
    "完了済みのユーザーメッセージがあり、処理中のターン、待機中のメッセージ、権限確認がない場合に巻き戻せます。",
  "chat.effortTooltip": "思考の深さ",
  "chat.effortDefault": "思考",
  "chat.effort.auto": "自動",
  "chat.effort.low": "低",
  "chat.effort.medium": "中",
  "chat.effort.high": "高",
  "chat.effort.xhigh": "特高",
  "chat.effort.max": "最大",
  "chat.effort.ultra": "極限",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "エージェント",
  "chat.effort.minimal": "最小",
  "chat.filterPlaceholder": "絞り込み",
  "chat.placeholderOpencode": "エージェントに送信。/コマンド・@ファイル が使えます。! で始めるとシェルコマンドを実行します",
  "chat.command.compactDescription": "会話を要約してコンテキストを空ける",
  "chat.command.undoDescription": "最後のメッセージと、それによるファイル変更を取り消す",
  "chat.command.redoDescription": "直前の取り消しを元に戻す",
  "chat.command.shareDescription": "この会話の共有リンクを作成する",
  "chat.command.unshareDescription": "この会話の共有を停止する",
  "chat.mode.auto": "自動判定",

  // ── エージェントからの質問にフォームで答える ──
  "chat.question.heading": "エージェントからの質問",
  "chat.question.submit": "送信",
  "chat.question.next": "次へ",
  "chat.question.dismiss": "閉じる",
  "chat.question.skip": "スキップ",
  "chat.question.answerPlaceholder": "回答を入力",
  "chat.question.otherPlaceholder": "その他の回答",
  "chat.question.answeredHeading": (n: number) => `${n} 件の質問に回答済み`,
  "chat.question.blankAnswer": "未記入",

  // ── 承認待ちのプラン ──
  "chat.plan.heading": "プランの承認待ちです",
  "chat.plan.tab": "プラン",
  "chat.plan.openTab": "タブで開く",
  "chat.plan.implement": "承認して実行",
  "chat.plan.reject": "却下",

  "chat.delegatedPermission.fromExecutor": (name: string) =>
    `実行セッション「${name}」が実行権限を要求しています`,
  "chat.delegatedPermission.fromReviewer": (name: string) =>
    `レビューセッション「${name}」が実行権限を要求しています`,
  "chat.delegatedPermission.openExecutor": "実行セッションを開く",
  "chat.delegatedPermission.openReviewer": "レビューセッションを開く",
  "chat.delegatedPermission.ruleScope": (name: string) =>
    `常時許可ルールはセッション「${name}」にのみ適用されます。`,
  "chat.orchestratedExecutorNotice":
    "この実行セッションは指揮セッションによって統括されています。指示や確認は指揮セッションで行ってください。",
  "chat.goToPlanningSession": "指揮セッションへ移動",
  "chat.unlockExecutorInput": "一時的に入力を解除",
  "chat.orchestratedExecutorUnlockedHint":
    "トラブルシューティング用に一時的に入力を解除しています。通常の指示は指揮セッションから送信してください。",
  "chat.backToPlanningSession": "指揮セッションに戻る",
  "chat.lockExecutorInput": "入力をロック",

  // ── エージェントの作業中に入力したメッセージ ──
  "chat.placeholderBusy": "メッセージを入力してください。このターンの終了後に送信されます",
  "chat.queueTooltip": (combo: string) => `このターンの終了後に送信 · ${combo} で今すぐ送信`,
  "chat.queue.pending": "送信待ち",
  "chat.queue.view": "メッセージ全体を表示",
  "chat.queue.edit": "編集",
  "chat.queue.remove": "削除",

  // ── 入力欄に貼り付け・ドロップした画像 ──
  "chat.attach.remove": "この画像を削除",
  "chat.attach.tooMany": (max: number) => `1 通のメッセージに添付できる画像は ${max} 枚までです`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name} は ${mb} MB を超えるため添付しませんでした`,
  "chat.attach.unreadable": (name: string) => `${name} を読み込めませんでした`,
  // ── Shell mode: `!` runs a command in the session's shell ──
  "chat.findings.count": (n: number) => `${n} 件の問題が見つかりました`,
  "chat.findings.none": "問題は見つかりませんでした",
  "chat.shell.title": "シェルコマンド",
  "chat.shell.running": "実行中…",
  "chat.shell.cancel": "キャンセル",
  "chat.shell.cancelled": "キャンセル済み",
  "chat.shell.exitCode": (code: number) => `終了コード ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "古い出力は切り詰められました。最新の出力のみ保持されています。",
  "chat.shell.outputIncomplete": "すべての出力ストリームが閉じる前に取得を終了しました。出力が一部欠けている可能性があります。",
  "chat.shell.emptyCommand": "! の後にコマンドを入力すると、シェルで実行できます。",
  "chat.shell.noImages": "シェルコマンドに画像は添付できません。添付を削除するか、メッセージとして送信してください。",
  "chat.shell.alreadyRunning": "この会話ではシェルコマンドが実行中です。キャンセルするか、終了するまでお待ちください。",
  "chat.shell.unsupported": "Windows では、! を使ったシェルコマンドの実行には対応していません。",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "コンテキストを圧縮しています…",
  "chat.compaction.manual": "コンテキストを圧縮しました",
  "chat.compaction.auto": "コンテキストを自動で圧縮しました",
  "chat.compaction.from": (tokens: string) => `圧縮前 ${tokens} トークン`,
  "chat.wake.label": "バックグラウンドタスク終了",
  // N steps
  "chat.subagent.steps": (n: number) => `${n} ステップ`,
  "chat.subagent.tokens": (tokens: string) => `${tokens}トークン`,
  "chat.rewind.edit": "編集",
  "chat.rewind.editSend": "確認して再送信",
  "chat.rewind.editConfirm": "削除して再送信",
  "chat.rewind.editWarning": "元のメッセージとそれ以降のすべてのメッセージが完全に削除され、編集した内容がこの位置から送信されます。ファイルの変更は元に戻りません。",
  "chat.rewind.inactive": "会話のプロセスが起動していません。起動後にこれらの操作を利用できます。",
  "chat.rewind.unsupported": "接続中のエージェントは現在この操作に対応していません。",
  "chat.rewind.latestOnly": "接続中のエージェントは最新のメッセージからのみ巻き戻せます。",
  "chat.rewind.appliesOnSend": "巻き戻しは次のメッセージを送信した時点で反映されます。それまで会話とファイルは変更されません。",
  "chat.rewind.title": "ここから巻き戻す",
  "chat.rewind.warning": "この操作は元に戻せません。",
  "chat.rewind.conversation": "会話を巻き戻す",
  "chat.rewind.files": "ファイルを復元する",
  "chat.rewind.both": "会話を巻き戻してファイルを復元する",
  "chat.rewind.confirm.conversation": "このメッセージ以降をすべて削除しますか？",
  "chat.rewind.confirm.files": "ファイルをこのメッセージ以前の状態に復元しますか？",
  "chat.rewind.confirm.both": "このターンを削除し、変更されたファイルも復元しますか？",
  "chat.rewind.unavailable": "このメッセージに対応するファイルのチェックポイントはありません。",
  "chat.rewind.previewing": "ファイルのチェックポイントを確認しています…",
  "chat.rewind.cancel": "変更しない",
  "chat.rewind.apply": "巻き戻す",
  "chat.rewind.applying": "巻き戻しています…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `${files} 件のファイルが変更されます：+${insertions} −${deletions}。この操作は元に戻せません。`,
  // ── 許可カードが提示する常設ルール。1 回押すだけで採用される ──
  "chat.suggest.modeSession": (mode: string) => `このセッションは${mode}にする`,
  "chat.suggest.mode": (mode: string) => `${mode}に切り替える`,
  "chat.suggest.allowSession": (rule: string) => `このセッションでは ${rule} を許可`,
  "chat.suggest.allowAlways": (rule: string) => `${rule} を常に許可`,
  "chat.suggest.dirSession": (dirs: string) => `このセッションでは ${dirs} へのアクセスを許可`,
  "chat.suggest.dirAlways": (dirs: string) => `${dirs} へのアクセスを常に許可`,
  // ── Codex：ネットワーク許可ルール、割り込み、独自コマンド、速度と口調のチップ ──
  "chat.suggest.networkAlways": (host: string) => `${host} へのネットワークアクセスを常に許可`,
  "chat.steer": "指示を追加",
  "chat.stopping": "現在のターンを停止中…",
  "chat.stopped": "現在のターンを停止しました",
  "chat.steerAccepted": "追加の指示を送信しました",
  "chat.steerTooltip": (combo: string) => `${combo} で実行中のターンに追加`,
  "chat.command.reviewDescription": "コードをレビューして対応が必要な箇所を報告",
  "chat.command.reviewHint": "[branch <ブランチ名> | commit <コミット ID> | 指示]",
  "chat.command.startTimeout": "エージェントが時間内にセッションを開始できませんでした",
  "chat.serviceTierTooltip": "速度",
  "chat.serviceTier.default": "標準速度",
  "chat.personalityTooltip": "口調",
  "chat.personality.default": "既定の口調",
  "chat.personality.none": "中立",
  "chat.personality.friendly": "フレンドリー",
  "chat.personality.pragmatic": "実務的",
  // ── 長い会話：連続したツール呼び出しを 1 行にまとめ、末尾へ戻る導線を置く ──
  "chat.toolRun.count": (n: number) => `ツール呼び出し ${n} 件`,
  "chat.toolRun.tooltip": "1 件ずつ表示",
  "chat.backToEnd": "最新のメッセージに戻る",
  "chat.turnFold.hide": "途中経過を隠す",
  "chat.turnFold.show": (n: number) => `途中経過を表示（${n} ステップ）`,
  "chat.turnFold.hideAll": "すべての途中経過を隠す",
  "chat.turnFold.showAll": "すべての途中経過を表示",
  "chat.elicitation.heading": (server: string) => `${server} が入力を求めています`,
  "chat.elicitation.cancel": "キャンセル",
  "chat.elicitation.decline": "拒否",
  "chat.elicitation.submit": "送信",
  "chat.elicitation.done": "完了",
  "chat.elicitation.choose": "選択…",
  "chat.effort.off": "オフ",
  "chat.effort.offHint": "拡張思考を行わない",
  "chat.fastMode.label": "高速",
  "chat.fastMode.on": "高速モードはオンです",
  "chat.fastMode.off": "高速モードはオフです",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "オン",
  "chat.chrome.off": "オフ",
  "chat.chrome.tooltipOn": "Claude in Chrome はオンです",
  "chat.chrome.tooltipOff": "Claude in Chrome はオフです",
  "chat.auth.login": "ログイン",
  "chat.auth.logout": "ログアウト",
  "chat.auth.confirmLogout": "ログアウトを確定",
  "chat.auth.logoutConfirm": (provider: string) => `このホストの ${provider} アカウントからログアウトしますか？共有の認証情報が削除され、それを使用する他のセッションにも影響します。会話履歴は保持されます。`,
  "chat.auth.signingOut": "ログアウトしています…",
  "chat.auth.signedOut": (provider: string) => `${provider} からログアウトしました。ログインすると、この会話を続けられます。`,
  "chat.auth.logoutFailed": "ログアウトの結果を確認できませんでした。もう一度お試しください。",
  "chat.auth.wait": "現在の処理が完了してからアカウントを切り替えてください。",
  "chat.auth.title": (provider: string) => `${provider} アカウント`,
  "chat.auth.start": "再ログイン",
  "chat.auth.required": (provider: string) => `${provider} の認証が無効になりました。再ログインして続行してください。`,
  "chat.auth.starting": "ログインを準備しています…",
  "chat.auth.pending": "認証ページを開き、このコードを入力してください。ログインが完了すると、この画面が自動的に更新されます。",
  "chat.auth.success": "ログインしました。メッセージを送信して、この会話を続けられます。",
  "chat.auth.failed": "ログインを完了できませんでした。もう一度お試しください。ChatGPT でデバイスコード認証を有効にし、対応する Codex CLI を使用していることを確認してください。",
  "chat.auth.canceled": "ログインをキャンセルしました。いつでも再試行できます。",
  "chat.auth.scope": (provider: string) => `このホストで使用する ${provider} アカウントが更新されます。同じ認証情報を共有する他のセッションでも、そのアカウントが使用されます。`,
  "chat.auth.canceling": "ログインをキャンセルしています…",
  "chat.auth.submitting": "認証コードを確認しています…",
  "chat.auth.claude.pending": "認証ページを開いてログインし、表示されたコードを省略せずに貼り付けてください。",
  "chat.auth.claude.failed": "ログインを完了できませんでした。Claude CLI がアカウント認証に対応していることを確認し、もう一度お試しください。",
  "chat.auth.claude.code": "認証コード",
  "chat.auth.claude.submit": "コードを送信",
  "chat.auth.claude.invalidCode": "今回の認証ページに表示されたコードを、# 以降も含めて貼り付けてください。",
  "chat.auth.claude.externalAuth": "API キーやその他の設定済みの認証方法は変更されません。",
  "chat.auth.antigravity.pending": "認証ページを開いて Google アカウントでログインし、表示された認証コードまたはコールバック URL を貼り付けてください。",
  "chat.auth.antigravity.failed": "ログインを完了できませんでした。Antigravity CLI がアカウント認証に対応していることを確認し、もう一度お試しください。",
  "chat.auth.antigravity.code": "認証コードまたはコールバック URL",
  "chat.auth.antigravity.invalidCode": "今回のログインで取得した認証コードまたはコールバック URL を、空白を含めずに貼り付けてください。",
  "chat.auth.open": "認証ページを開く",
  "chat.auth.zcode.required": "この会話を使うには、Z.ai または BigModel のアカウントで ZCode にログインしてください。",
  "chat.auth.zcode.pending": "認証ページを開き、アクセスを許可してください。ログインが完了すると、この画面が自動的に更新されます。",
  "chat.auth.zcode.failed": "ログインを完了できませんでした。もう一度お試しください。",
  "chat.auth.zcode.zai": "Z.ai でログイン",
  "chat.auth.zcode.bigmodel": "BigModel でログイン",
  "chat.auth.zcode.noPlan.zai": "ZCode には Z.ai アカウントでログインしていますが、このアカウントには利用できる GLM Coding Plan がないか、プランの利用枠を使い切っています。プランを BigModel で購入した場合は、「ZCode アカウント」メニューを開き、「BigModel でログイン」を選んでください。",
  "chat.auth.zcode.noPlan.bigmodel": "ZCode には BigModel アカウントでログインしていますが、このアカウントには利用できる GLM Coding Plan がないか、プランの利用枠を使い切っています。プランを Z.ai で購入した場合は、「ZCode アカウント」メニューを開き、「Z.ai でログイン」を選んでください。",
  "chat.auth.zcode.noModels.zai": "ZCode は現在の Z.ai のログインから GLM Coding Plan を確認できなかったため、利用できるモデルがありません。「ZCode アカウント」メニューを開き、「Z.ai でログイン」を選んでログインし直してください。プランを BigModel で購入した場合は、「BigModel でログイン」を選んでください。",
  "chat.auth.zcode.noModels.bigmodel": "ZCode は現在の BigModel のログインから GLM Coding Plan を確認できなかったため、利用できるモデルがありません。「ZCode アカウント」メニューを開き、「BigModel でログイン」を選んでログインし直してください。プランを Z.ai で購入した場合は、「Z.ai でログイン」を選んでください。",
  "chat.resetCredits.label": (n: string) => `リセット券：${n} 枚`,
  "chat.resetCredits.title": "Codex 利用上限のリセット券",
  "chat.resetCredits.unknown": "リセット券の枚数を取得できません。",
  "chat.resetCredits.confirm": "リセット券を 1 枚使って、対象となる Codex の利用上限をリセットします。この操作は取り消せません。",
  "chat.resetCredits.reset": "利用上限をリセットしました。",
  "chat.resetCredits.alreadyRedeemed": "このリクエストはすでに成功しています。",
  "chat.resetCredits.nothingToReset": "リセット対象の利用上限はありません。",
  "chat.resetCredits.noCredit": "利用できるリセット券はありません。",
  "chat.resetCredits.error": "リクエストに失敗したか、最新の残高を取得できません。残高を更新するか、結果が未確認のリセットを再試行してください。",
  "chat.resetCredits.busy": "処理中…",
  "chat.resetCredits.retry": "リセットを再試行",
  "chat.resetCredits.use": "1 枚使う",
  "chat.resetCredits.refresh": "更新",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `コンテキスト: ${max} トークン中 ${used} を使用（${pct}%）`,
  "chat.usage.cost": (usd: string) => `セッションの費用: $${usd}`,
  "chat.usage.rateLimited": (resets: string) => `利用上限に達しました。リセット: ${resets}`,
  "chat.usage.rateWarning": (pct: number, resets: string) => `利用上限: ${pct}% 使用済み。リセット: ${resets}`,
  "chat.autoContinue.fiveHour": (time: string) => `5 時間の利用上限に達しました。${time} にタスクを自動的に再開します。`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `週間の利用上限に達しました。${time} にタスクを自動的に再開します。`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `利用上限に達しました。${time} にタスクを自動的に再開します。`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "利用上限に達しました。リセット時刻を取得できないため、タスクは自動的に再開されません。", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "再び利用上限に達したため、タスクの自動再開を停止しました。", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "タスクを自動的に再開できませんでした。メッセージを送信すると再開できます。", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "Codex のユーザー設定を変更します。この設定を使用する他のセッションにも影響します。続行しますか？",
  "chat.mcp.tooltip": "MCP サーバー",
  "chat.mcp.loading": "サーバー一覧を読み込んでいます…",
  "chat.mcp.backendUnsupported": "接続先の VelaTerm バックエンドは MCP の管理に対応していません。バックエンドを更新して再起動し、もう一度お試しください。",
  "chat.mcp.none": "MCP サーバーは設定されていません",
  "chat.mcp.tools": (n: number) => `${n} 個のツール`,
  "chat.mcp.reconnect": "再接続",
  "chat.mcp.disable": "無効にする",
  "chat.mcp.enable": "有効にする",
  "chat.mcp.status.connected": "接続済み",
  "chat.mcp.status.disabled": "無効",
  "chat.mcp.status.failed": "失敗",
  "chat.mcp.status.pending": "接続中",
  "chat.mcp.status.disconnected": "切断",
  "chat.mcp.status.other": "不明",
  "chat.tasks.label": "タスク",
  "chat.tasks.tooltip": "バックグラウンドタスク",
  "chat.tasks.backgroundAll": "実行中の作業をバックグラウンドに移す",
  "chat.tasks.none": "バックグラウンドタスクはありません",
  "chat.tasks.stop": "停止",
  "chat.chipAgentNotRunning": "エージェントのプロセスは起動していません。メッセージを送信すると起動します。",
  "chat.tasks.open": "タスクを開く",
  "chat.tasks.tabTooltip": "バックグラウンドタスク",
  "chat.tasks.status.running": "実行中",
  "chat.tasks.status.completed": "完了",
  "chat.tasks.status.failed": "失敗",
  "chat.tasks.status.canceled": "停止",
  "chat.tasks.status.ended": "終了",
  "chat.tasks.stale": "エージェントからの報告が途絶えています",
  "chat.tasks.elapsed": "経過時間",
  "chat.tasks.tokens": "トークン数",
  "chat.tasks.toolUses": "ツール呼び出し数",
  "chat.tasks.lastTool": "最後に報告されたツール",
  "chat.tasks.lastUpdatedAgent": "最後に報告されたエージェント",
  "chat.tasks.started": "開始日時",
  "chat.tasks.finished": "終了日時",
  "chat.tasks.summary": "概要",
  "chat.tasks.outputFile": "出力ファイル",
  "chat.tasks.command": "コマンド",
  "chat.tasks.output": "出力",
  "chat.tasks.noOutput": "まだ出力はありません。",
  "chat.tasks.conversation": "会話",
  "chat.tasks.noConversation": "まだ記録はありません。",
  "chat.tasks.conversationUnavailable": "この会話は表示できません。",
  "chat.tasks.outputTruncated": "最新の出力のみを表示しています。",
  "chat.tasks.phases": "フェーズ",
  "chat.tasks.noProgress": "このタスクでは、エージェントごとの進捗は報告されません。",
  "chat.tasks.attempt": (n: number) => `${n} 回目`,
  "chat.tasks.prompt": "プロンプト",
  "chat.tasks.result": "結果",
  "chat.tasks.agentState.start": "実行中",
  "chat.tasks.agentState.done": "完了",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `${seconds} 秒後に再試行します（${attempt}/${max}）: ${message}`,
  "chat.notify.dismiss": "閉じる",
  "settings.completionMode": "コマンドの補完候補",
  "settings.completionAuto": "インライン + Tab",
  "settings.completionTab": "Tab のみ",
  "settings.completionOff": "オフ",
  "settings.completionUnavailable": "設定を読み込めないか、保存できませんでした。",
  "settings.completionHint": "Zsh で入力していると、履歴の中で一致する最新のコマンドがカーソルの後ろに薄く表示され、→ または End で確定できます。リモート接続から入力しているときは表示されません。Tab はシェル本来の動作と同じで、候補が 1 つならそのまま入力し、候補に共通する部分があれば先に補完し、複数の候補が残るときに一覧を表示します。新しい Zsh、Bash 4+、Fish、PowerShell のターミナルに適用されます。",
  "settings.completionTabOnlyHint": "入力中に候補は表示されません。Tab を押すとシェル本来の動作と同じように補完し、候補が 1 つならそのまま入力し、候補に共通する部分があれば先に補完し、複数の候補が残るときに一覧を表示します。新しい Zsh、Bash 4+、Fish、PowerShell のターミナルに適用されます。",
  "settings.completionTabKey": "Tab キー",
  "settings.completionTabAccept": "候補を確定",
  "settings.completionTabComplete": "コマンドを補完",
  "settings.completionTabAcceptHint": "候補が薄く表示されているときは、Tab で確定します。続けてもう一度 Tab を押すと取り消して、一致する候補の一覧を表示します。→ または End でも確定できます。",
  "settings.completionTabCompleteHint": "候補が薄く表示されていても、Tab は常にコマンドを補完します。候補を確定するには → または End を押します。",
  "term.completionTipAccept": "候補を確定",
  "term.completionTipComplete": "コマンドを補完",
  "term.completionTipUndo": "取り消して候補を一覧表示",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "接続先のフィンガープリントを確認",
  "mobile.native.trustChangedTitle": "接続先のフィンガープリントが変更されています",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\n続行する前に、このフィンガープリントをホストの管理者に確認してください。",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\nこのフィンガープリントは、以前信頼したものと異なります。続行する前に、ホストの管理者に確認してください。以前信頼したフィンガープリントは置き換えられます。",
  "mobile.native.trustAccept": "信頼して続行",
  "mobile.native.tlsIdentity": "HTTPS 証明書 · {identity}",
  "mobile.native.ok": "OK",
  "mobile.native.reconnect": "再接続",
  "mobile.native.switchConnection": "接続を切り替え",
  "mobile.native.currentServer": "現在のサーバー",
  "mobile.native.navigationBlocked": "現在のサービス外への移動をブロックしました：{host}",
  "mobile.native.pageUnavailable": "接続先のページを一時的に利用できません（HTTP {code}）。再試行するか、接続一覧に戻ってください。",
  "mobile.native.pageLoadFailed": "接続先のページを読み込めませんでした。ネットワークを確認して再試行するか、接続一覧に戻ってください。",
  "mobile.native.pageLoadFailedReason": "接続先のページを読み込めませんでした。ネットワークを確認して再試行するか、接続一覧に戻ってください。\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "ページの動作が停止しました。再接続するか、接続一覧に戻ってください。",
  "mobile.native.certificateRejected": "接続先の証明書を検証できませんでした。再接続するか、接続一覧に戻ってください。",
  "mobile.native.webViewOutdated": "Android System WebView を更新して再試行するか、接続一覧に戻ってください。",
  "mobile.native.downloadFailedTitle": "ダウンロード失敗",
  "mobile.native.downloadRetry": "ダウンロードに失敗しました。もう一度お試しください。",
  "mobile.native.downloadTooLarge": "モバイルでのファイル書き出しは、現在 64 MB 以下のファイルに対応しています。",
  "mobile.native.downloadFileFailed": "ファイルをダウンロードできませんでした。もう一度お試しください。",
  "mobile.native.downloadCreateFailed": "ダウンロード先のファイルを作成できませんでした。",
  "mobile.native.saveLocationFailed": "保存先を開けませんでした。",
  "mobile.native.fileSaved": "ファイルを保存しました",
  "mobile.native.fileSaveFailed": "ファイルを保存できませんでした。もう一度お試しください。",
  "mobile.native.savePickerFailed": "ファイルの保存ダイアログを開けませんでした。",
  "mobile.native.scanHint": "URL の QR コードにカメラを向けてください",
  "mobile.native.scanPrompt": "サービスアドレスの QR コードを読み取ってください。「戻る」でキャンセルできます。",
  "mobile.native.scanBusy": "すでにスキャン中です。現在のスキャン画面を閉じてください。",
  "mobile.native.scanUnavailable": "スキャン画面を開けませんでした。接続一覧に戻って、もう一度お試しください。",
  "mobile.native.scannerNotReady": "スキャナーはまだ準備ができていません。",
  "mobile.native.scanCancelled": "スキャンをキャンセルしました。",
  "mobile.native.cameraPermissionDenied": "カメラへのアクセスが許可されていません。システム設定で VelaTerm にカメラの使用を許可してください。",
  "mobile.native.cameraUnavailable": "カメラを使用できません。デバイスとカメラへのアクセス権限を確認してください。",
  "mobile.native.cameraBusy": "カメラを使用できません。カメラを使用している他のアプリを閉じて、もう一度お試しください。",
  "mobile.native.qrOutputUnavailable": "このデバイスでは QR コードを読み取れません。",
  "mobile.native.qrTypeUnavailable": "このデバイスは QR コードのスキャンに対応していません。",
  "mobile.native.qrTooLong": "QR コード内の URL が長すぎます。",
  "mobile.native.qrInvalid": "QR コードに有効なサービスアドレスが含まれていません。ユーザー名やパスワードを含まない HTTPS URL を読み取ってください。",
  "mobile.native.urlConnectionName": "URL 接続",
  "mobile.native.keychainReadFailed": "システムのキーチェーンを読み取れませんでした（{code}）。",
  "mobile.native.keychainWriteFailed": "システムのキーチェーンに保存できませんでした（{code}）。",
  "mobile.native.secureStorageWriteFailed": "安全なストレージに保存できませんでした。",
  "mobile.native.hostKeyUnreadable": "ホストの公開鍵を読み取れませんでした。",
  "mobile.native.portRange": "ポート番号は 1 から 65535 の範囲で指定してください。",
  "mobile.native.addressInvalid": "ユーザー名やパスワードを含まない HTTP または HTTPS アドレスを入力してください。",
  "mobile.native.httpsRequired": "URL 接続には HTTPS を使用してください。HTTP を使用できるのはローカル SSH トンネルのみです。",
  "mobile.native.nameRequired": "接続名を入力してください。",
  "mobile.native.sshHostInvalid": "有効な SSH ホストとユーザー名を入力してください。",
  "mobile.native.sshHostNameInvalid": "有効な SSH ホスト名を入力してください。",
  "mobile.native.sshUsernameRequired": "SSH ユーザー名を入力してください。",
  "mobile.native.sshCredentialsRequired": "SSH パスワードまたは秘密鍵を入力してください。",
  "mobile.native.privateKeyRequired": "秘密鍵を入力してください。",
  "mobile.native.sshPasswordRequired": "SSH パスワードを入力してください。",
  "mobile.native.serviceModeRequired": "サービスへの接続方法を選択してください。",
  "mobile.native.modeUnsupported": "この接続方式には対応していません。",
  "mobile.native.connectionMissing": "この接続は存在しません。",
  "mobile.native.connectionConfigMissing": "接続設定がありません。",
  "mobile.native.connectionIdMissing": "接続 ID がありません。",
  "mobile.native.accountServiceUnavailable": "アカウントサービスを利用できません。もう一度お試しください。",
  "mobile.native.loginRequestExpired": "ログイン要求の有効期限が切れました。もう一度ログインしてください。",
  "mobile.native.sessionExpired": "ログインの有効期限が切れました。もう一度ログインしてください。",
  "mobile.authCodeTitle": "認証コードでログイン",
  "mobile.authCodeHint": "デスクトップ版 VelaTerm または velaterm.com/account で一度限りの認証コードを生成し、ここに入力してください。",
  "mobile.authCodeSignIn": "コードでログイン",
  "mobile.authCodeSigningIn": "ログイン中…",
  "mobile.native.authCodeInvalid": "認証コードが無効か、有効期限が切れています。コードを確認するか、新しく生成してください。",
  "mobile.native.authCodeRateLimited": "試行回数が多すぎます。しばらくしてからもう一度お試しください。",
  "mobile.native.authCodeInvalidRequest": "このデバイスからは現在ログインできません。もう一度お試しください。",
  "mobile.native.accountWindowBusy": "アカウント画面を開けません。現在の画面を閉じてください。",
  "mobile.native.loginResponseInvalid": "ログイン応答が無効です。",
  "mobile.native.loginRestart": "ログイン手続きをやり直してください。",
  "mobile.native.signInFirst": "先にログインしてください。",
  "mobile.native.deviceInvalid": "デバイス ID が無効です。",
  "mobile.native.grantInvalid": "共有範囲が無効です。",
  "mobile.native.connectResponseInvalid": "接続応答が無効です。",
  "mobile.native.remoteWindowFailed": "接続先の画面を開けませんでした。",
  "mobile.native.accountActionInvalid": "アカウント操作が無効です。",
  "mobile.native.accountAddressInvalid": "アカウントサービスの URL が無効です。",
  "mobile.native.loginRequestInvalid": "ログイン要求が無効です。",
  "mobile.native.loginStateUpdateFailed": "ログイン状態を更新できませんでした。",
  "mobile.native.loginFailed": "ログインに失敗しました。",
  "mobile.native.connectionFailed": "接続に失敗しました。",
  "mobile.native.resourceMissing": "接続先のセットアップに必要なリソースがありません。",
  "mobile.native.hostKeyRejected": "SSH ホストのフィンガープリントは信頼されませんでした。",
  "mobile.native.rsaUnsupported": "iOS の SSH ライブラリは RSA SHA-2 認証に対応していません。Ed25519 の秘密鍵またはパスワードを使用してください。",
  "mobile.native.privateKeyUnreadable": "秘密鍵を読み取れませんでした。パスフレーズを確認してください。OpenSSH Ed25519 鍵に対応しています。暗号化された鍵には AES-CTR を使用してください。",
  "mobile.native.connectionCancelled": "接続をキャンセルしました。",
  "mobile.native.sourceConnectionMissing": "コピー元の接続は利用できなくなりました。接続一覧に戻って、もう一度お試しください。",
  "mobile.native.pythonRequired": "接続先のセットアップには Python 3 が必要です。すでに実行中のサービスのポートを指定することもできます。",
  "mobile.native.localPortFailed": "SSH 用のローカルポートを割り当てられませんでした。",
  "mobile.native.healthCheckFailed": "接続先サービスのヘルスチェックに失敗しました。",
  "mobile.native.connectionClosed": "接続は閉じられました。",
  "mobile.native.responseTooLarge": "接続先からの応答が大きすぎます。",
  "mobile.native.cameraUsageDescription": "VelaTerm は、サービスアドレスの QR コードを読み取るためにカメラを使用します。",
  "mobile.native.localNetworkUsageDescription": "VelaTerm は、ローカルネットワーク上の VelaTerm サービスと SSH ホストに接続します。",


  "term.runs.label": "バックグラウンドのコマンド",
  "term.runs.elapsed": (time) => `実行中（${time}）`,
  "term.runs.viewLog": "ログ",
  "term.runs.stop": "停止",
  "term.runs.confirmStop": "停止を確定",
  "term.runs.stopFailed": "停止できませんでした",
  "term.runs.logTitle": (label) => `ログ: ${label}`,
  "term.runs.logRunning": "実行中",
  "term.runs.logFinished": (code) => `終了しました（終了コード ${code}）`,
  "term.runs.logEnded": "終了しました",
  "term.runs.logEmpty": "まだ出力はありません",
  "chat.antigravity.placeholder": "Antigravity にメッセージを送信。@ファイル でファイルを参照できます",
  "chat.antigravity.textOnly": "Antigravity の会話ビューは現在、テキストメッセージのみに対応しています。",
  "chat.textOnly": (agent: string) => `${agent} の会話ビューはテキストメッセージのみに対応しています。`,
  "chat.attach.modelTextOnly": "選択中のモデルは画像に対応していません。",
  "chat.signInRequired": (agent: string) => `会話ビューを使うには ${agent} へのログインが必要です。ターミナルビューに切り替えてログインしてから、メッセージをもう一度送信してください。`,
  "chat.apiKeyRequired": "DeepSeek には API キーが必要です。メッセージ入力欄の「API」を開いて入力するか、環境変数 `DEEPSEEK_API_KEY` を設定してから、もう一度メッセージを送信してください。",
  "chat.codex.activeWriter": "別の Codex プロセスがこの会話を使用中です。この会話を開いている他のターミナルタブや Codex プロセスを閉じるか、しばらく待ってからもう一度お試しください。",
  "chat.antigravity.permissionsHint": "承認が必要なツールは、Antigravity の設定で事前に許可するか、ターミナルビューで使用してください。",
  "chat.antigravity.settingsHint": "モデル、推論の強度、権限はターンの合間に変更してください。",
  "chat.antigravity.rewindTitle": "ターミナルビューで巻き戻す",
  "chat.antigravity.rewindHint": "Antigravity の会話ビューでは、送信済みメッセージの巻き戻しや編集にまだ対応していません。ターミナルビューに切り替えて /rewind を実行すると、戻った際に自動で反映されます。",
  "chat.antigravity.rewindGuide": "Antigravity の会話ビューでは、送信済みメッセージの巻き戻しや編集を直接行えません。ターミナルビューに切り替えて /rewind で会話の巻き戻しやファイルの復元を行ってください。会話ビューに戻ると最新の状態が自動的に反映されます。",
  "chat.antigravity.rewindCommandDescription": "ターミナルビューに切り替えて /rewind で巻き戻す",
  "chat.antigravity.switchToTerminal": "ターミナルビューに切り替える",
  "chat.history.imageDownloadRequired": "この画像はここでは開けません。元の画像をダウンロードしてご確認ください。",
  "chat.history.readBody": "全文を読む",
  "chat.history.selectDetail": "ファイルまたは項目を選択",
  "chat.history.part": "パート",
  "chat.history.copyPart": "このパートをコピー",

  "chat.history.searchMore": "他の検索結果",
  "chat.history.indexing": "会話を読み込んでいます…",
  "chat.history.newer": "新しいメッセージを読み込む",

  "chat.history.copyComplete": "内容をすべてコピー",
  "chat.history.downloadComplete": "内容をすべてダウンロード",
  "chat.history.unavailable": "このセッションの履歴の詳細は利用できません。",
  "chat.history.openViewer": "詳細ビューを開いて内容をすべて表示してください。",
  "chat.history.copyBusy": "内容全体をコピーしています。",
  "chat.history.clipboardLimit": "この内容はクリップボードの容量制限を超えています。ファイル全体をダウンロードしてください。",
  "chat.history.contentChanged": "転送中に内容が変更されました。再度読み込んでください。",
  "export.preparing": "セッションのエクスポートを準備しています…",
  "chat.history.windowLimit": "このメッセージは表示上限を超えています。全文を読み込むか、ダウンロードしてください。",

  "chat.history.incomplete": "会話の読み込みが完了していません。しばらくしてから再試行してください。",
  "chat.history.indexBusy": "別のプロセスが履歴の索引を使用しています。しばらくしてから再試行してください。",
  "chat.history.unsupported": "一部の履歴の形式には対応していません。元の内容は保存されています。",
  "chat.history.canceled": "履歴の読み込みをキャンセルしました。",
  "chat.history.pagedRequired": "この内容は履歴のページ表示または詳細ビューアーで読み込んでください。",
  "chat.history.sourceMissing": "履歴の参照元が見つからないか、アクセスできません。",
  "chat.history.updateServer": "会話履歴を安全に読み込むには、サーバーを更新してください。",
  "chat.history.storagePressure": "履歴の保存先に空き容量がないか、保存先を利用できません。空き容量を確保して再試行してください。エージェントの操作は引き続き利用できます。",

  "artifact.preview": "プレビュー", // Preview
  "artifact.source": "ソース", // Source
  "artifact.split": "分割", // Split
  "artifact.live": "ライブ", // Live
  "artifact.liveTitle": "ファイルが変更されると自動で再読み込みします", // Reloads automatically when the file changes
  "artifact.offline": "オフライン", // Offline
  "artifact.offlineTitle": "このページはインターネットから何も読み込めません。クリックすると、このファイルに限り許可します。", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "オンライン", // Online
  "artifact.onlineTitle": "このページはインターネットからファイルを読み込めます。クリックすると再びブロックします。", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => `このページがインターネットから ${n} 件のファイルを読み込もうとしたため、ブロックしました。`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "このファイルを許可", // Allow for this file
  "artifact.errorCount": (n: number) => `エラー ${n} 件`, // ${n} errors
  "artifact.warningCount": (n: number) => `警告 ${n} 件`, // ${n} warnings
  "artifact.console": "コンソール", // Console
  "artifact.consoleEmpty": "エラーや警告はありません。", // No errors or warnings.
  "artifact.clearConsole": "クリア", // Clear
  "artifact.closeConsole": "コンソールを閉じる", // Close console
  "artifact.sendToSession": "セッションに送る", // Send to session
  "artifact.sendToSessionTitle": "このページを書いたセッションの入力欄にエラーを入れます", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "このファイルは利用できなくなりました", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `${name} は移動または削除されました。新しい場所から開き直すか、このタブを閉じてください。`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "再読み込み", // Reload
  "artifact.openInBrowser": "ブラウザで開く", // Open in browser
  "artifact.viewportFit": "タブに合わせる", // Fit to tab
  "artifact.viewportDesktop": "デスクトップ", // Desktop
  "artifact.viewportTablet": "タブレット", // Tablet
  "artifact.viewportPhone": "スマートフォン", // Phone
  "artifact.goToSession": "セッションへ移動", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `バージョン ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `バージョン ${n}（${time} に保存）を表示しています`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "このバージョンに戻す", // Restore this version
  "artifact.backToLatest": "最新版に戻る", // Back to latest
  "artifact.restoreBody": (n: number) => `ファイルをバージョン ${n} の内容で置き換えます。現在の内容はバージョン履歴に残ります。`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "戻す", // Restore
  "artifact.restoreFailed": "このバージョンに戻せませんでした。もう一度お試しください。", // The version could not be restored. Please try again.
  "artifact.openAsTab": "タブで開く", // Open as tab
  "artifact.closePanel": "プレビューを閉じる", // Close preview
  "artifact.cardOpen": "開く", // Open
  "artifact.cardOpenTitle": "このセッションの横に開く", // Open beside this session
  "artifact.cardKind": "HTML ページ", // HTML page
  "artifact.frameTitle": (name: string) => `${name} のプレビュー`, // Preview of ${name}
  "newSession.menu": "新規セッション…", // New Session…
  "newSession.heading": "何に取り組みますか？", // What should we work on?
  "newSession.terminalOnly": "ターミナルビューのみ", // Terminal view only
  "newSession.conversationOnly": "会話ビューのみ", // Conversation view only
  "newSession.noConversationView": "このエージェントには会話ビューがないため、セッションはターミナルビューで開きます。", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "このエージェントにはターミナルビューがないため、セッションは会話ビューで開きます。", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "最初のタスク", // First task
  "newSession.placeholder": "タスクの説明や質問を入力", // Describe a task or ask a question
  "newSession.enterHint": "Enter で開始 · Shift+Enter で改行", // Enter to start · Shift+Enter for a new line
  "newSession.start": "開始", // Start
  "newSession.starting": "開始しています…", // Starting…
  "newSession.viewLabel": "表示", // View
  "newSession.worktreeHint": "このセッションを専用のブランチと別フォルダーで実行します。", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "独立したワークツリーには Git リポジトリが必要です。", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "ワークツリー名（任意）", // Worktree name (optional)
  "newSession.worktreeNameHint": "新しいフォルダーとブランチの名前に使います。空欄の場合はセッション名を使います。", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "セッションの種類",
  "newSession.typeTask": "タスク",
  "newSession.typeProject": "プロジェクト",
  "newSession.typeChat": "チャット",
  "newSession.typeTaskHint": "プロジェクトを選ばずに作業を実行します。プロジェクトのインポートなどに使えます。",
  "newSession.typeProjectHint": "プロジェクトのフォルダで作業します。",
  "newSession.typeChatHint": "プロジェクトやファイルを使わない、普通の会話です。",
  "newSession.location": "プロジェクトまたはコレクション",
  "newSession.locationSearch": "プロジェクトとコレクションを絞り込む",
  "newSession.collectionOption": "コレクション",
  "newSession.newTask": "新規タスクセッション",
  "newSession.newChat": "新規チャットセッション",
  "systemCollection.projects": "プロジェクト",
  "systemCollection.agents": "エージェント",
  "systemCollection.terminals": "ターミナル",
  "systemCollection.tasks": "タスク",
  "systemCollection.chat": "チャット",
  "systemCollection.projectsHint": "すべてのプロジェクト。組み込みのため削除できません。",
  "systemCollection.agentsHint": "ターミナルで実行中のエージェント。終了すると一覧から消えます。",
  "systemCollection.terminalsHint": "実行中のターミナル。",
  "systemCollection.tasksHint": "どのプロジェクトにも属さないタスクセッション。",
  "systemCollection.chatHint": "チャットセッション。",
  "sidebarSection.nav": "サイドバーのセクション",
  "sidebarSection.noTasks": "タスクセッションはまだありません。",
  "sidebarSection.noChats": "チャットセッションはまだありません。",
  "sidebarSection.setDefaultView": "既定のビューに設定",
  "sidebarSection.clearDefaultView": "既定のビューを解除",
  "sidebarSection.moveUp": "上へ移動",
  "sidebarSection.moveDown": "下へ移動",
  "sidebarSection.addDividerAbove": "上に区切り線を追加",
  "sidebarSection.removeDividerAbove": "上の区切り線を削除",
  "sidebarSection.addDividerBelow": "下に区切り線を追加",
  "sidebarSection.removeDividerBelow": "下の区切り線を削除",
  "artifact.comment": "コメント", // Comment
  "artifact.commentTitle": "ページの要素を選んで、エージェントへのコメントを残します", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "ページ内の要素をクリックしてコメントします。Esc で終了します。", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `${target} へのコメント`, // Comment on ${target}
  "artifact.commentPlaceholder": "ここをどう変えますか？", // What should change here?
  "artifact.commentAdd": "コメントを追加", // Add comment
  "artifact.commentMore": "別の要素にコメント", // Comment on another element
  "artifact.commentRemove": "コメントを削除", // Remove comment
  "artifact.showInPage": "ページで表示", // Show in page
  "artifact.sendCommentsTitle": "このページを書いたセッションの入力欄にコメントを入れます", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "エージェントに送るためにコメントをコピーします", // Copy these comments to send to an agent
  "artifact.options": "案", // Options
  "artifact.useOption": (id: string) => `${id} を採用`, // Use ${id}
  "artifact.useOptionTitle": "この案を残すよう依頼するメッセージを、このページを書いたセッションの入力欄に入れます", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "この案を残すよう依頼するメッセージをコピーします", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "概要",
  "kb.sources": "ソース",
  "kb.searchAll": "ナレッジとノートを検索…",
  "kb.localHint": "このコンピューター上の Markdown フォルダーです。ここでも他のエディターでも編集できます。",
  "kb.archiveHint": "終了した会話です。残す価値があるものはナレッジベースに追加できます。",
  "kb.recent": "最近の更新",
  "kb.openArchived": "アーカイブ済みセッションを開く",
  "kb.editDetails": "詳細を編集",
  "kb.moreActions": "その他の操作",
  "archive.allSessions": "すべてのセッション",
  "archive.projects": "プロジェクト",
  "archive.allProjects": "すべてのプロジェクト",
  "archive.allAgents": "すべてのエージェント",
  "archive.anyKnowledge": "ナレッジの有無を問わない",
  "archive.withKnowledge": "ナレッジベースに追加済み",
  "archive.withoutKnowledge": "未追加",
  "archive.view": "表示",
  "archive.viewTree": "ツリー",
  "archive.viewTime": "日付順",
  "archive.newest": "新しい順",
  "archive.oldest": "古い順",
  "archive.colSession": "セッション",
  "archive.colProject": "プロジェクト",
  "archive.colAgent": "エージェント",
  "archive.colKnowledge": "ナレッジ",
  "archive.colArchived": "アーカイブ日",
  "archive.restoreShort": "復元",
  "kb.needsAttention": (count: string) => `要対応 ${count} 件`,
  "kb.statusAttention": "要対応",
  "kb.statusOrganized": "整理済み",
  "kb.organizedCount": (count: string) => `整理済み ${count} 件`,
  "kb.failedTimes": (count: string) => `${count} 回失敗しました`,
  "kb.succeededAfter": (count: string) => `${count} 回の失敗後に成功しました`,
  "kb.fromSession": "元のセッション",
  "kb.showAllTags": "すべてのタグを表示",
  "kb.inKnowledgeBase": (count: string) => `ナレッジベースに ${count} 件`,
  "kb.entriesCount": (count: string) => `${count} 件の記事`,
  "kb.entriesFrom": (_count: string, sessions: string) => `件の記事（${sessions} 件のセッションから）`,
  "kb.notesIn": (_count: string, folders: string) => `件のノート（${folders} 個のフォルダー）`,
  "kb.sessionsIn": (_count: string, projects: string) => `件のセッション（${projects} 件のプロジェクト）`,
  "kb.lastArchived": "最終アーカイブ",
  "nb.notesWord": (_count: string) => "件のノート",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `${sessions} 件のセッション（${projects} 件のプロジェクト）`,
  "archive.collapseAll": "すべて折りたたむ",
  "kb.andMore": (count: string) => `他 ${count} 件`,
  "kb.searchEntries": "記事を検索…",
  "kb.updatedOn": (date: string) => `${date} に更新`,
  "archive.sessionsCount": (count: string) => `${count} セッション`,


  "gw.title": "Git ワークベンチ",
  "gw.commitTemplate": "コミットテンプレートを読み込む",
  "gw.conflicts": "競合を解決",
  ...assist,
  "plugins.title": "プラグイン",
  "plugins.subtitle": "外部の VelaTerm プラグインをインストール、リンク、有効化、または再読み込みします。各プラグインは独立したバックエンドプロセスで動作し、UI を動的に読み込みます。",
  "plugins.installArchive": "アーカイブからインストール…",
  "plugins.linkDev": "ローカルプラグインをリンク…",
  "plugins.localOnlyHint": "プラグインのインストール、リンク、有効・無効の切り替えはローカルホストでのみ実行できます。",
  "plugins.archivePathPrompt": ".vlxplugin または .zip アーカイブのフルパスを入力してください:",
  "plugins.devPathPrompt": "manifest.json を含むローカルプラグインディレクトリのフルパスを入力してください:",
  "plugins.empty": "インストールされているプラグインはまだありません。.vlxplugin アーカイブをインストールするか、ローカルプラグインディレクトリをリンクしてください。",
  "plugins.sourceInstalled": "インストール済み",
  "plugins.sourceBuiltin": "組み込み",
  "plugins.sourceDev": "ローカル開発",
  "plugins.statusRunning": "実行中",
  "plugins.statusStarting": "起動中…",
  "plugins.statusDisabled": "無効",
  "plugins.statusStopped": "停止",
  "plugins.statusError": "エラー",
  "plugins.enable": "有効化",
  "plugins.disable": "無効化",
  "plugins.reload": "再読み込み",
  "plugins.restoreBuiltin": "組み込み版に戻す",
  "plugins.uninstall": "アンインストール",
  "plugins.uninstallConfirm": (name: string) => `プラグイン「${name}」をアンインストールしますか？`,
  "plugins.removeData": "このプラグインのローカルデータディレクトリも削除する",
  "plugins.loadFailed": "プラグイン UI の読み込みに失敗しました",
  "ports.title": "ポート", // Ports
  "ports.active": "転送中", // Forwarded
  "ports.activeEmpty": "転送中のポートはありません", // No forwarded ports
  "ports.detected": "検出済み", // Detected
  "ports.detectedEmpty": "待ち受け中のポートが見つかりません", // No listening ports found
  "ports.selectDetected": "ポートを選択…", // Select a port…
  "ports.filterDetected": "ポートを絞り込み…", // Filter ports…
  "ports.forwardDetected": "検出されたポートを転送", // Forward detected port
  "ports.detectionUnavailable": "このホストではポート検出を利用できません", // Port detection is not available on this host
  "ports.manual": "ポートを転送", // Forward a port
  "ports.portPlaceholder": "リモートポート", // Remote port
  "ports.forward": "転送", // Forward
  "ports.open": "ブラウザで開く", // Open in browser
  "ports.stop": "停止", // Stop
  "ports.localChanged": (port) => `ローカルポート ${port} は使用中のため、別のローカルポートを使用しています`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "利用できません — VelaTerm を更新してください", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `無効なポート: ${port}`, // Invalid port: {port}
  "ports.missingPort": "ポートを入力してください", // Enter a port
  "ports.unknownAction": (action) => `不明な操作: ${action}`, // Unknown action: {action}
  "ports.limit": (max) => `1 つの接続で転送できるポートは最大 ${max} 個です`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `ポート ${port} は転送されていません`, // Port {port} is not forwarded
  "statusbar.ports": (n) => `${n} 個のポートを転送中`, // {n} forwarded ports
  "settings.showMobileRail": "サイドバーにモバイルアプリを表示", // Mobile App in sidebar
  "settings.showMobileRailHint": "左端のアクティビティバーにモバイルアプリのショートカットを表示します。", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "「確認済み」インジケーターを非表示", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "確認済みセッションの紫色のドットとステータスバーの「確認済み」件数を非表示にします。確認済みフィルターは引き続き利用できます。",
  "settings.deleteNativeAgentSession": "削除時にエージェント側の会話も整理する", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "削除確認ダイアログで、Codex スレッドのアーカイブや Claude・Antigravity 会話の削除オプションを既定でオンにします。",
  "tree.deleteNativeOption": (agents: string) =>
    `${agents} 側の会話もあわせて削除・アーカイブする`,
  "tree.deleteNativeHintCodex":
    "Codex 側でスレッドをアーカイブし、アクティブ一覧から外します（復元可能）。チェックを外すと VelaTerm からのみ削除されます。",
  "tree.deleteNativeHintDelete":
    "エージェント側の会話を完全に削除します。チェックを外すと VelaTerm からのみ削除されます。",
  "tree.deleteNativeHintMixed":
    "Codex のスレッドをアーカイブし、Claude・Antigravity の会話を完全に削除します。チェックを外すと VelaTerm からのみ削除されます。",
  "mobileApp.railTitle": "モバイルアプリ", // Mobile App
  "mobileApp.eyebrow": "VELATERM モバイル", // VELATERM MOBILE
  "mobileApp.headline": "セッションを、ポケットの中に。", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "スマートフォンから VelaTerm を操作できます。席を離れていてもエージェントの状況確認、返信の確認、操作の承認、新しいタスクの開始が可能です。", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "対応プラットフォーム", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "はじめる", // Get started
  "mobileApp.hideFromSidebar": "サイドバーから非表示", // Hide from sidebar
  "mobileApp.back": "戻る", // Back
  "mobileApp.setupTitle": "スマートフォンを接続", // Connect your phone
  "mobileApp.setupSubtitle":
    "VelaTerm モバイルアプリをインストールし、LAN・VelaTerm アカウント・SSH のいずれかでこのコンピュータに接続します。", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "ステップ 1", // Step 1
  "mobileApp.step1Title": "VelaTerm アプリを入手", // Get the VelaTerm app
  "mobileApp.step1Desc": "iOS または Android 版をダウンロードするか、スマートフォンのカメラで QR コードを読み取ってください。", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "ダウンロードページを開く", // Open download page
  "mobileApp.scanToDownload": "スマートフォンで読み取る", // Scan with your phone
  "mobileApp.step2Badge": "ステップ 2", // Step 2
  "mobileApp.step2Title": "このコンピュータに接続", // Connect to this computer
  "mobileApp.step2Desc": "このマシン上のセッションへスマートフォンから接続する方法を選択します。", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "LAN と QR", // LAN & QR
  "mobileApp.methodAccount": "アカウントリモート", // Account Remote
  "mobileApp.methodSsh": "SSH", // SSH
  "mobileApp.lanDesktopOnly":
    "LAN リモートアクセスは VelaTerm デスクトップアプリから開始します。コンピュータ上で VelaTerm を開き、サービスを起動してペアリング用 QR コードを生成してください。", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "アカウントリモート共有は VelaTerm デスクトップアプリで管理します。コンピュータでサインインし、スマートフォンからアクセスするプロジェクトやセッションを選択してください。", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "SSH で接続", // Connect over SSH
  "mobileApp.sshDesc":
    "VelaTerm モバイルアプリで SSH を選び、このコンピュータのアドレスとログイン情報を入力します。HTTP ポートを公開せず、安全な SSH トンネル経由で直接接続します。", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "VelaTerm モバイルアプリを開き、「新しい接続 → SSH」をタップします。", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "このコンピュータのホスト名または IP アドレス、SSH ポート、ユーザー名を入力します。", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "パスワードまたは OpenSSH Ed25519 秘密鍵で認証します。", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4": "アプリがローカルの VelaTerm サービスを SSH 経由で安全に転送し、ワークスペースを開きます。", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "このコンピュータ", // This Computer
  "mobileApp.previewSample": "プレビュー", // Preview
  "mobileApp.previewFilterAll": "すべて", // All
  "mobileApp.previewFilterActive": "アクティブ", // Active
  "mobileApp.previewFilterAttention": "要対応", // Attention
  "mobileApp.previewSectionAttention": "要対応", // Needs attention
  "mobileApp.previewSectionActive": "アクティブ", // Active
  "mobileApp.previewEmptyFilter": "該当するセッションがありません", // No matching sessions
  "mobileApp.previewStatusWorking": "実行中", // working
  "mobileApp.previewStatusAsking": "入力待ち", // awaiting input
  "mobileApp.previewStatusWaiting": "返信あり", // replied
  "mobileApp.previewStatusBackground": "バックグラウンド実行中", // running in background
  "mobileApp.previewStatusRunning": "稼働中", // running
  "mobileApp.previewStatusIdle": "待機中", // ready
  "mobile.sessionActions": "セッション操作", // Session actions
  "mobile.sessionName": "セッション名", // Session name
  "mobile.markRead": "既読にする", // Mark as read
  "mobile.clearMark": "マークを解除", // Clear mark
  "mobile.pullToRefresh": "下に引いて更新", // Pull to refresh
  "mobile.releaseToRefresh": "離して更新", // Release to refresh
  "mobile.wordWrap": "折り返し", // Wrap lines
  "mobile.copyPath": "パスをコピー", // Copy path
  "mobile.quickSwitch": "セッションを切り替え", // Switch session
  "mobile.otherSessions": "その他のセッション", // Other sessions
  "mobile.currentSession": "現在", // Current
  "changes.unifiedDiff": "統合差分", // Unified diff
  "mobile.attachMedia": "写真・ファイルを追加", // Add photo or file
  "mobile.regionTitle": "サービス地域", // Service region
  "mobile.regionGlobal": "グローバル (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "中国本土 (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "Global", // Global
  "mobile.regionChinaShort": "CN", // CN
  "mobile.passwordlessPairingDetected": "パスワード不要のエンドツーエンド暗号化ペアリングを検出しました", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "Ed25519 鍵を生成", // Generate Ed25519 key
  "mobile.importKeyFile": "鍵ファイルを読み込む", // Import key file
  "mobile.keyGenerated": "新しい Ed25519 鍵ペアを生成しました。接続前に公開鍵をサーバーへ登録してください。", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "秘密鍵を読み込みました。", // Private key imported.
  "mobile.generatedPublicKeyHint": "次の公開鍵をリモートサーバーの ~/.ssh/authorized_keys に追加してください：", // Add this public key...
  "mobile.copyPublicKey": "公開鍵をコピー", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "設定コマンドをコピー", // Copy setup command
  "mobile.publicKeyCopied": "クリップボードにコピーしました。", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `アップデート v${version} の準備が完了しました`, // Update vX is ready
  "mobile.otaApplyNow": "再起動して適用", // Restart to apply
  "mobile.showSessions": "セッション一覧を表示", // Show session list
  "mobile.hideSessions": "セッション一覧を隠す", // Hide session list
  "mobile.selectSessionHint": "一覧からセッションを選択してください。", // Select a session from the list to begin.
  "mobile.needsAttention": "対応が必要", // Needs attention
  "mobile.searchContent": "会話の全文検索", // Search conversations
  "mobile.searchContentShort": "全文", // Content
  "mobile.searchContentPlaceholder": "すべてのセッションのメッセージを検索…", // Search across all session messages…
  "mobile.searchContentHint": "キーワードを入力して全セッションの履歴を検索します。", // Enter keywords...
  "mobile.searchScopeLive": "アクティブなセッション", // Active sessions
  "mobile.searchScopeAll": "すべてのセッション", // All sessions
  "mobile.searchFailed": "現在検索を利用できません。しばらくしてからもう一度お試しください。", // Search is temporarily unavailable.
  "mobile.noMatches": "一致するメッセージが見つかりません。", // No matching messages found.
  "mobile.themeSwitchLight": "ライトテーマに切り替え", // Switch to light theme
  "mobile.themeSwitchDark": "ダークテーマに切り替え", // Switch to dark theme
  "mobile.themeSwitchSystem": "システムテーマに合わせる", // Follow system theme
  "mobile.findInTerminal": "ターミナル内を検索", // Find in terminal
  "mobile.resetZoom": "リセット", // Reset
  "mobile.symbolsKey": "記号", // Symbols
  "mobile.pasteKey": "貼り付け", // Paste
  "mobile.zoomIn": "拡大", // Zoom in
  "mobile.termFontSize": "ターミナルの文字サイズ", // Terminal font size
  "mobile.termFontSmaller": "ターミナルの文字を小さくする", // Decrease terminal font size
  "mobile.termFontLarger": "ターミナルの文字を大きくする", // Increase terminal font size
  "mobile.termFontReset": "リセット", // Reset
  "mobile.askingTerminalBanner": "ターミナルで確認または権限の承認を待機しています。", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "ターミナルを開く", // Open terminal
  "mobile.linkActions": "リンク操作", // Link actions
  "mobile.linkOpen": "開く", // Open
  "mobile.linkType": "入力", // Type

  "explorer.view": "表示",
  "explorer.new": "新規作成",
  "explorer.more": "その他の操作",
  "explorer.editPath": "パスを編集",
  "explorer.running": "処理中",
  "explorer.dropMove": "移動先",
  "explorer.dropCopy": "コピー先",
  "explorer.dropUpload": "アップロード先",
  "explorer.unavailable": "このフォルダーにアクセスできません。",
  "explorer.selectItem": (name: string) => `${name} を選択`,
  "explorer.title": "ファイルマネージャー",
  "explorer.trash": "VelaTerm のゴミ箱",
  "explorer.newTab": "新しいタブ",
  "explorer.operations": "ファイル処理状況",
  "explorer.up": "親フォルダー",
  "explorer.address": "場所",
  "explorer.search": "このフォルダーとサブフォルダーを検索…",
  "explorer.favorites": "お気に入り",
  "explorer.favorite": "現在のフォルダーを追加",
  "explorer.unfavorite": "お気に入りから削除",
  "explorer.locations": "場所",
  "explorer.home": "ホーム",
  "explorer.desktop": "デスクトップ",
  "explorer.documents": "書類",
  "explorer.downloads": "ダウンロード",
  "explorer.pictures": "ピクチャ",
  "explorer.music": "ミュージック",
  "explorer.videos": "ビデオ",
  "explorer.list": "一覧表示",
  "explorer.icons": "アイコン表示",
  "explorer.sort": "並べ替え",
  "explorer.name": "名前",
  "explorer.modified": "更新日時",
  "explorer.size": "サイズ",
  "explorer.type": "種類",
  "explorer.ascending": "昇順",
  "explorer.descending": "降順",
  "explorer.link": "シンボリックリンク",
  "explorer.folder": "フォルダー",
  "explorer.file": "ファイル",
  "explorer.items": (n: number) => `${n.toLocaleString()} 項目`,
  "explorer.selected": (n: number) => `${n.toLocaleString()} 項目を選択中`,
  "explorer.empty": "このフォルダーは空です。",
  "explorer.noResults": "一致するファイルはありません。",
  "explorer.skipped": "スキップ",
  "explorer.restore": "元に戻す",
  "explorer.purge": "完全に削除",
  "explorer.moveToTrash": "ゴミ箱に移動",
  "explorer.move": "移動",
  "explorer.compress": "ZIP に圧縮",
  "explorer.extract": "アーカイブを展開",
  "explorer.properties": "プロパティ",
  "explorer.created": "作成日時",
  "explorer.permissions": "アクセス権",
  "explorer.openSystem": "既定のアプリで開く",
  "explorer.uploadFolder": "フォルダーをアップロード",
  "explorer.queued": "待機中",
  "explorer.completed": "完了",
  "explorer.noOperations": "ファイル処理はまだありません。",
  "explorer.conflict": "同名の項目がある場合",
  "explorer.conflict.error": "競合を報告",
  "explorer.conflict.skip": "スキップ",
  "explorer.conflict.keepBoth": "両方を保持",
  "explorer.conflict.replace": "置き換え",
  "explorer.trashHint": "ここで削除した項目は VelaTerm のゴミ箱に保存され、元の場所に戻せます。",
  "explorer.purgeHint": "これらの項目を完全に削除します。この操作は取り消せません。",
  "explorer.replaceHint": "置き換え前に既存の項目を VelaTerm のゴミ箱に移動します。フォルダーは統合せず、全体を置き換えます。",
  "explorer.incomplete": "一部の項目を読み取れなかったか、検索の上限に達しました。検索範囲を絞るか、サブフォルダーを開いてください。",
  "explorer.previewLimit": "メディアのプレビューは 32 MB までです。ファイルを開くかダウンロードして確認してください。",
  "explorer.clipboardEmpty": "先にファイルマネージャーでファイルをコピーまたは切り取ってください。",
  "explorer.folderConflict": "移動先のフォルダー名と同じ名前のファイルがあります。",
  "explorer.sessions": "セッション",
  "explorer.free": (size: string) => `空き ${size}`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "変更を含む",
  "explorer.git.M": "変更済み",
  "explorer.git.A": "追加済み",
  "explorer.git.D": "削除済み",
  "explorer.git.R": "名前変更済み",
  "explorer.git.U": "未追跡",
  "explorer.git.C": "競合あり",
  "explorer.ahead": (n: number) => `${n} コミット先行`,
  "explorer.behind": (n: number) => `${n} コミット遅れ`,
  "explorer.inspector": "インスペクター",
  "explorer.changes": "変更",
  "explorer.info": "情報",
  "explorer.noSelection": "項目が選択されていません",
  "explorer.notRepository": "このファイルは Git リポジトリ内にありません。",
  "explorer.binaryChanges": "このバイナリファイルには未コミットの変更があります。",
  "explorer.noChanges": "未コミットの変更はありません",
  "explorer.uncommitted": "未コミットの変更",
  "explorer.diffTruncated": "変更の先頭部分のみを表示しています。",
  "explorer.viewOptions": "表示オプション",
  "explorer.clearSelection": "選択を解除",
  "explorer.columnsView": "カラム表示",
  "explorer.dualPane": "2 ペイン表示",
  "explorer.paneLayout": "ペインのレイアウト",
  "explorer.closePane": "このペインを閉じる",
  "explorer.expandPane": "このペインを拡大",
  "explorer.restorePanes": "分割表示に戻す",
  "explorer.fkey.view": "プレビュー",
  "explorer.fkey.edit": "編集",
  "explorer.fkey.switch": "ペインを切り替え",
  "explorer.openInTerminal": "現在のフォルダーをターミナルで開く",
  "explorer.link.button": "ターミナルとリンク",
  "explorer.link.none": "実行中のターミナルはありません",
  "explorer.link.unlink": "ターミナルとのリンクを解除",
  "explorer.link.linked": (name: string) => `${name} とリンク中`,
  "explorer.link.follows": "ターミナルのフォルダーに追従",
  "explorer.link.cdHere": "ターミナルをこのフォルダーに移動",
  "explorer.link.busy": "ターミナルはコマンドを実行中です。",
  "explorer.link.unavailable": "このシステムではターミナルのフォルダーを取得できません。",
  "explorer.activity": "アクティビティ",
  "explorer.changes.others": "その他の変更",
  "explorer.changes.count": (n: number) => `${n.toLocaleString()} 件のファイルに変更あり`,
  "explorer.changes.openSession": "セッションを開く",
  "explorer.changes.discardTitle": "変更を破棄",
  "explorer.changes.discardHint": "選択したファイルは最後にコミットした状態に戻り、新しいファイルは削除されます。この操作は元に戻せません。",
  "explorer.changes.notRepository": "このフォルダーは Git リポジトリ内にありません。",
  "explorer.search.names": "名前",
  "explorer.search.contents": "内容",
  "explorer.search.case": "大文字と小文字を区別",
  "explorer.search.word": "単語単位で検索",
  "explorer.search.regex": "正規表現を使用",
  "explorer.search.kind": "種類",
  "explorer.search.anyKind": "すべての種類",
  "explorer.search.code": "コード",
  "explorer.search.documents": "ドキュメント",
  "explorer.search.images": "画像",
  "explorer.search.media": "音声と動画",
  "explorer.search.archives": "アーカイブ",
  "explorer.search.anyTime": "すべての期間",
  "explorer.search.today": "今日",
  "explorer.search.week": "過去 7 日間",
  "explorer.search.month": "過去 30 日間",
  "explorer.search.year": "過去 1 年間",
  "explorer.search.skipDeps": "依存関係フォルダーを除外",
  "explorer.search.searching": "検索中…",
  "explorer.search.summary": (m: number, f: number, s: string) => `${f.toLocaleString()} ファイルで ${m.toLocaleString()} 件一致 · ${s} 秒`,
  "explorer.search.save": "検索を保存",
  "explorer.search.saved": "保存した検索",
  "explorer.search.remove": "保存した検索を削除",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()} 件一致`,
  "explorer.search.moreFiles": (n: number) => `ほかに ${n.toLocaleString()} ファイルが表示されていません。`,

  "settings.setupWizard": "セットアップウィザード",
  "settings.setupWizardHint": "テーマ、フォント、エージェントプロジェクトのインポートを行う初回ガイドを再度開きます。",
  "settings.setupWizardOpen": "ウィザードを開く",

  "onboarding.ariaLabel": "VelaTerm セットアップウィザード",
  "onboarding.stepsAria": "セットアップ手順",
  "onboarding.skip": "スキップ",
  "onboarding.stepTheme": "テーマ",
  "onboarding.stepTypography": "フォント",
  "onboarding.stepProjects": "プロジェクト",
  "onboarding.stepReady": "完了",
  "onboarding.themeTitle": "VelaTerm へようこそ",
  "onboarding.themeSubtitle": "ターミナルと複数の AI コーディングエージェントを一つのワークスペースで管理できます。長時間の作業でも見やすい外観を選びましょう。",
  "onboarding.colorMode": "カラーモード",
  "onboarding.modeSystem": "システムに従う",
  "onboarding.modeLight": "ライト",
  "onboarding.modeDark": "ダーク",
  "onboarding.themePalette": "テーマパレット",
  "onboarding.accentColor": "アクセントカラー",
  "onboarding.typographyTitle": "フォントと文字サイズの設定",
  "onboarding.typographySubtitle": "インターフェース、ターミナル、会話ビューのフォントと文字サイズを好みに合わせて調整できます。",
  "onboarding.densityCompactDesc": "文字やアイコンをコンパクトにし、一画面により多く表示",
  "onboarding.densityRegularDesc": "標準的なデスクトップ画面に適したバランスのよいサイズ",
  "onboarding.densityComfyDesc": "文字・アイコン・操作要素を大きくし、より見やすく表示",
  "onboarding.fontsHeading": "フォントとサイズ",
  "onboarding.uiFontHint": "メニュー、サイドバー、タブ、ダイアログに適用",
  "onboarding.monoFont": "ターミナル・コード用フォント",
  "onboarding.monoFontHint": "ターミナル出力、差分、コードブロックに適用",
  "onboarding.typographyFootnote": "インターフェース、ターミナル、会話ビューのフォントは、いつでも「設定」から個別に微調整できます。",
  "onboarding.projectsTitle": "エージェントプロジェクトをインポート",
  "onboarding.projectsSubtitle": "他の AI コーディングエージェントで使用している既存リポジトリを取り込み、空の画面ではなく使い慣れた環境から始められます。",
  "onboarding.importSessionsToggle": "ネイティブの会話履歴もあわせてインポート",
  "onboarding.importSessionsHint": "これまでの文脈を保ったまま VelaTerm 上で会話を再開できます。",
  "onboarding.sessionsScopeAria": "プロジェクトごとのインポート件数",
  "onboarding.sessionsRecent10": "各プロジェクト最新 10 件",
  "onboarding.sessionsRecent5": "各プロジェクト最新 5 件",
  "onboarding.sessionsAll": "すべての会話",
  "onboarding.discoveredCount": ({ count }: { count: number }) => `${count} 件のプロジェクトを検出`,
  "onboarding.addLocalFolder": "ローカルフォルダーを追加…",
  "onboarding.searchProjects": "プロジェクト名、パス、エージェントで絞り込む",
  "onboarding.scanningProjects": "ローカルのエージェント履歴をスキャンしています…",
  "onboarding.noMatchingProjects": "条件に一致するプロジェクトが見つかりませんでした。",
  "onboarding.noDiscoveredProjects": "この端末では既存のエージェント履歴が見つかりませんでした。ローカルフォルダーを追加して開始できます。",
  "onboarding.alreadyImported": "インポート済み",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) => `${count} 件のセッション`,
  "onboarding.latestSessionPreview": (title: string) => `最新：${title}`,
  "onboarding.discoveryBoundaryNote": "自動検出は Claude Code、Codex、OpenCode、Kiro、Pi、OMP、ZCode、DeepSeek のネイティブ履歴に対応しています。ローカルワークスペース索引を持たないエージェント（Antigravity、Cursor、Copilot など）も、フォルダーを追加すればそのまま利用できます。",
  "onboarding.readyTitle": "ワークスペースの準備が整いました",
  "onboarding.readySubtitle": "設定は保存されました。最初のアクションを選んで作業を始めましょう。",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `${projects} 件のプロジェクトと ${sessions} 件の会話をサイドバーにインポートしました。`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `${projects} 件のプロジェクトをサイドバーに追加しました。`,
  "onboarding.detectedAgentsTitle": "検出された AI エージェント",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) => `${count} 件利用可能`,
  "onboarding.noAgentsDetected": "インストール済みのエージェント CLI はまだ検出されていません。",
  "onboarding.agentsInstallHint": "Antigravity、Claude Code、Codex などのインストールや更新は、いつでも「設定 → エージェント」から行えます。",
  "onboarding.launchpadTitle": "どこから始めますか",
  "onboarding.actionResumeLatest": "最新インポート済みの会話を再開",
  "onboarding.actionNewSession": "新しい AI セッションを開始",
  "onboarding.actionNewSessionDesc": "エージェントとモデルを選び、最初のタスクを入力してすぐ開始",
  "onboarding.actionEnterWorkspace": "ワークスペースに入る",
  "onboarding.actionEnterWorkspaceDesc": "プロジェクトツリー、ターミナル、パネルを自由に確認",
  "onboarding.back": "戻る",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `ステップ ${current} / ${total}`,
  "onboarding.nextTypography": "次へ：フォント",
  "onboarding.nextProjects": "次へ：プロジェクトをインポート",
  "onboarding.importing": "インポート中…",
  "onboarding.importAndContinue": ({ count }: { count: number }) => `${count} 件をインポートして続行`,
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `${projects} 件のプロジェクト・${sessions} 件のセッションをインポート`,
  "onboarding.agentFilterLabel": "エージェントで選択",
  "onboarding.agentFilterAll": "すべて",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `${selected} / ${total} 件のセッション`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `インポートするセッション（${selected} / ${total}）`,
  "onboarding.selectAllSessions": "すべて選択",
  "onboarding.clearSessions": "解除",
  "onboarding.noAgentsSelected": "対象のエージェントを 1 つ以上選択すると、該当するプロジェクトとセッションが表示されます。",
  "onboarding.continueWithoutImport": "続行",
  "onboarding.finish": "VelaTerm を開く",
  "onboarding.previewAria": "ワークスペースのリアルタイムプレビュー",
  "onboarding.previewLabel": "ライブプレビュー",
  "onboarding.previewSearch": "セッションやコマンドを検索…",
  "onboarding.previewProjectsHeading": "プロジェクト",
  "onboarding.previewSessionOne": "認証ミドルウェアを修正",
  "onboarding.previewSessionTwo": "API スキーマをレビュー",
  "onboarding.previewUserPrompt": "失敗しているテストを整理し、簡潔な修正案を提示してください。",
  "onboarding.previewAssistantReply": "トークン更新処理に原因が見つかりました。修正後、すべてのテストが通過しています：",
  "onboarding.previewFootnote": "変更は即座に適用され、すべてのウィンドウ間で自動的に同期されます。",
  "scheduler.title": "スケジュールタスク",
  "scheduler.subtitle": "ローカル時刻に基づいてシェルコマンドや AI エージェント会話を自動実行します。",
  "scheduler.overview": "概要",
  "scheduler.back": "戻る",
  "scheduler.saving": "保存中…",
  "scheduler.searchPlaceholder": "スケジュールタスクを検索…",
  "scheduler.filterKind": "タスク種別で絞り込み",
  "scheduler.filterAll": "すべて",
  "scheduler.kindCommand": "コマンド",
  "scheduler.kindCommandDesc": "指定したプロジェクトやディレクトリでシェルコマンドまたはスクリプトを実行し、ログを記録します。",
  "scheduler.kindAgent": "AI エージェント",
  "scheduler.kindAgentDesc": "Antigravity・Claude・Codex などチャット対応エージェントでプロンプトを定期実行します。",
  "scheduler.newTask": "新規スケジュールタスク",
  "scheduler.editTask": "スケジュールタスクを編集",
  "scheduler.newCommandTask": "新規コマンドタスク",
  "scheduler.newAgentTask": "新規エージェントタスク",
  "scheduler.emptyTitle": "スケジュールタスクはまだありません",
  "scheduler.emptyDesc": "Cron・一定間隔・1回限りのスケジュールで自動実行するコマンドまたはエージェントタスクを作成します。",
  "scheduler.noMatches": "一致するタスクがありません",
  "scheduler.kpiTotal": "総タスク数",
  "scheduler.kpiEnabled": "有効",
  "scheduler.kpiRunning": "実行中",
  "scheduler.kpiFailed": "最近のエラー",
  "scheduler.tasksHeading": "タスク一覧",
  "scheduler.recentRunsHeading": "最近の実行履歴",
  "scheduler.configHeading": "設定",
  "scheduler.historyHeading": "実行履歴",
  "scheduler.noRunsYet": "このタスクはまだ実行されていません。",
  "scheduler.taskNotFound": "スケジュールタスクが見つかりません。",
  "scheduler.runNow": "今すぐ実行",
  "scheduler.cancelRun": "実行をキャンセル",
  "scheduler.enable": "有効化",
  "scheduler.disable": "一時停止",
  "scheduler.confirmDelete": "削除を確定",
  "scheduler.nextRun": "次回実行",
  "scheduler.lastRun": "前回実行",
  "scheduler.runCount": "累計実行回数",
  "scheduler.openSession": "セッションを開く",
  "scheduler.showOutput": "出力を表示",
  "scheduler.hideOutput": "出力を隠す",
  "scheduler.outputLabel": "出力",
  "scheduler.sectionType": "タスク種別",
  "scheduler.sectionBasic": "基本情報",
  "scheduler.sectionSchedule": "スケジュール",
  "scheduler.sectionCommand": "コマンド設定",
  "scheduler.sectionAgent": "エージェント設定",
  "scheduler.fieldName": "タスク名",
  "scheduler.namePlaceholderCommand": "例：毎日のディスク容量チェック",
  "scheduler.namePlaceholderAgent": "例：平日の PR 要約レビュー",
  "scheduler.fieldDescription": "説明",
  "scheduler.descriptionPlaceholder": "任意：このタスクの用途をメモ",
  "scheduler.fieldEnabled": "作成後すぐにスケジュールを有効にする",
  "scheduler.scheduleCron": "Cron",
  "scheduler.scheduleInterval": "一定間隔",
  "scheduler.scheduleOnce": "1回限り",
  "scheduler.preset5m": "5分ごと",
  "scheduler.presetHourly": "毎時",
  "scheduler.presetDaily9": "毎日 09:00",
  "scheduler.presetWeekdays9": "平日 09:00",
  "scheduler.presetWeeklyMon": "毎週月曜 09:00",
  "scheduler.fieldCronExpr": "Cron 式",
  "scheduler.cronHint": "標準5フィールド形式：分 時 日 月 曜日（ローカル時刻）、または @hourly / @daily / @weekly。",
  "scheduler.cronRequired": "5フィールドの Cron 式を入力してください。",
  "scheduler.nextRunsPreview": "次回の実行予定",
  "scheduler.fieldIntervalValue": "実行間隔",
  "scheduler.fieldIntervalUnit": "単位",
  "scheduler.unitMinutes": "分",
  "scheduler.unitHours": "時間",
  "scheduler.unitDays": "日",
  "scheduler.fieldOnceAt": "実行日時",
  "scheduler.onceHint": "指定したローカル日時に1回だけ実行し、その後自動的に一時停止します。",
  "scheduler.fieldMissedPolicy": "オフライン時の未実行対応",
  "scheduler.missedPolicyHint": "スリープ中やアプリ終了中に予定時刻を過ぎた場合の復帰後の動作を設定します。",
  "scheduler.missedSkip": "逃した実行をスキップ",
  "scheduler.missedRunOnce": "復帰または起動時に1回だけ実行",
  "scheduler.fieldProject": "プロジェクト",
  "scheduler.noProject": "なし",
  "scheduler.fieldCwd": "作業ディレクトリ",
  "scheduler.cwdHint": "空欄の場合はプロジェクトのルート、未指定ならホームディレクトリを使用します。",
  "scheduler.fieldCommand": "シェルコマンド",
  "scheduler.commandPlaceholder": "echo \"ヘルスチェック正常\"",
  "scheduler.fieldShell": "シェル",
  "scheduler.defaultShell": "デフォルトシェル",
  "scheduler.fieldTimeout": "タイムアウト（秒）",
  "scheduler.fieldAgent": "エージェント",
  "scheduler.selectAgent": "エージェントを選択",
  "scheduler.fieldSessionMode": "セッションモード",
  "scheduler.sessionModeHint": "実行ごとに新しいセッションを作成するか、同じセッションを再利用するか選択します。",
  "scheduler.sessionModeNew": "実行ごとに新規セッション",
  "scheduler.sessionModeReuse": "同じセッションを再利用",
  "scheduler.fieldTargetSession": "対象セッション",
  "scheduler.autoCreateSession": "初回実行時に自動作成",
  "scheduler.fieldPrompt": "プロンプト",
  "scheduler.promptPlaceholder": "実行時にエージェントへ依頼する内容を入力してください…",
  "scheduler.statusScheduled": "待機中",
  "scheduler.statusPaused": "一時停止",
  "scheduler.status.running": "実行中",
  "scheduler.status.success": "成功",
  "scheduler.status.error": "失敗",
  "scheduler.status.cancelled": "キャンセル済み",
  "scheduler.status.timeout": "タイムアウト",
  "scheduler.trigger.schedule": "スケジュール",
  "scheduler.trigger.manual": "手動",
  "scheduler.trigger.catchup": "補完実行",
  "scheduler.trigger.cli": "CLI",
  "scheduler.everySeconds": (n: number) => `${n}秒ごと`,
  "scheduler.everyMinutes": (n: number) => `${n}分ごと`,
  "scheduler.everyHours": (n: number) => `${n}時間ごと`,
  "scheduler.everyDays": (n: number) => `${n}日ごと`,
  "scheduler.errorNameRequired": "タスク名を入力してください。",
  "scheduler.errorIntervalInvalid": "有効な正の実行間隔を入力してください。",
  "scheduler.errorOnceInvalid": "有効な日時を選択してください。",
  "scheduler.errorCommandRequired": "シェルコマンドを入力してください。",
  "scheduler.errorAgentRequired": "エージェントを選択してください。",
  "scheduler.errorPromptRequired": "エージェントへのプロンプトを入力してください。",
  "tree.gitOpenPanel": "Git パネルを開く",
  "tree.gitSwitchBranchMenu": "ブランチを切り替え / 新規作成…",
  "tree.gitSwitchBranchTitle": "ブランチの切り替えと新規作成",
  "tree.gitCurrentBranch": (branch: string) => `現在のブランチ: ${branch}`,
  "tree.gitDetachedHead": "Detached HEAD",
  "tree.gitSwitchTab": "ブランチを切り替え",
  "tree.gitCreateBranchTab": "新規ブランチ",
  "tree.gitTargetBranchLabel": "切り替え先ブランチ",
  "tree.gitNewBranchNameLabel": "ブランチ名",
  "tree.gitBaseBranchLabel": "派生元ブランチ",
  "tree.gitBranchCurrentTag": "現在",
  "tree.gitBranchWorktreeTag": "worktree で使用中",
  "tree.gitNoOtherBranches": "切り替え可能な他のローカルブランチがありません。",
  "tree.gitSwitchConfirm": "切り替え",
  "tree.gitCreateBranchConfirm": "作成して切り替え",
  "tree.gitBranchExists": (branch: string) => `ブランチ「${branch}」は既に存在します。`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `ブランチ「${branch}」は別の worktree でチェックアウトされています。`,
  "tree.gitBranchDirtyError": "未コミットの変更が上書きされるためブランチを切り替えられません。先にコミットするか破棄してください。",
  "tree.gitBranchInvalidName": "有効なブランチ名を入力してください。",
  "tree.gitBranchNotFound": "選択したブランチが見つかりません。",
  "tree.gitBranchSwitchFailed": "現在ブランチを切り替えられません。未コミットの変更や進行中の Git 操作を確認してから再試行してください。",
  "tree.gitFetchDone": "リモートの最新情報をフェッチしました。",
  "tree.gitPullDone": "最新の変更をプルしました。",
  "tree.gitPushDone": "リモートへプッシュしました。",
  "tree.gitPullDiverged": "ローカルとリモートのブランチが分岐しています。Git パネルを開いてリベースまたはマージでプルしてください。",
  "tree.gitPushRejected": "リモートに新しいコミットがあります。先にプルしてから再度プッシュしてください。",
  "tree.gitNoRemote": "リモートリポジトリまたは上流ブランチが設定されていません。",
  "tree.gitSyncDirtyError": "未コミットの変更があるため実行できません。先に Git パネルでコミットまたは破棄してください。",
  "tree.gitSyncFailed": "同期を完了できませんでした。ネットワーク接続を確認するか、Git パネルを開いて状態を確認してください。",
  "settings.chatPromptSuggestions": "プロンプトの提案",
  "settings.chatPromptSuggestionsHint": "Claude Code で次のメッセージの候補を表示します。候補の生成設定は次回の Claude Code 起動時に反映されます。",
  "chat.promptSuggestionHint": "Tab で挿入",
  "plugins.uploadArchive": "アーカイブをアップロード…",
  "connect.passwordlessDetected": "パスワード不要のエンドツーエンド暗号化ペアリングリンクを検出しました。",
  "remoteClose.title": (host: string) => `${host} から切断`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(`実行中のエージェントセッション ${agents} 件`);
    if (terminals > 0) parts.push(`実行中のターミナル ${terminals} 件`);
    return parts.length > 0 ? `このホストには ${parts.join("と ")}があります。` : "このホストには実行中のセッションがあります。";
  },
  "remoteClose.body": "「サーバーを停止」を選ぶとリモートサービスを終了し、このワークスペース内のすべてのセッションを終了します。「バックグラウンドで維持」を選ぶとこのウィンドウのみを閉じ、次回接続時に既存のセッションを引き継ぎます。",
  "remoteClose.rememberKeep": "このホストでは常にバックグラウンドで維持する",
  "remoteClose.rememberKeepHint": "次回ウィンドウを閉じるとき、確認せずにリモートサービスを維持したまま切断します。",
  "remoteClose.stopServer": "サーバーを停止",
  "remoteClose.keepRunning": "バックグラウンドで維持",
  "conn.sshServerStopped": "リモートサーバーが停止しました（ホストが再起動した可能性があります）。",
  "conn.restartServer": "サーバーを再起動して再接続",
};

export default ja;
