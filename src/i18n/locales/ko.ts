//! Korean dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.

import type en from "./en";
import assist from "../assist/ko.ts";

const ko: typeof en = {
  "panel.turnStats": "턴 통계",
  "panel.fileCount": (n: number) => `파일 ${n}개`,
  "panel.showChangedFiles": "이번 턴에서 변경된 파일 보기",
  "panel.noFilesChanged": "이번 턴에서 편집된 파일이 없습니다.",
  "panel.shellEditsNotListed": "셸 명령으로 변경한 내용은 목록에 표시되지 않습니다.",
  "panel.usageShowScope": (scope: string) => `${scope} 표시`,
  "panel.usageHideScope": (scope: string) => `${scope} 숨기기`,
  "panel.droid.sessionTitle": "세션 사용량",
  "panel.droid.credits": "크레딧",
  "panel.droid.tokens": "토큰",
  "panel.droid.note": "이 대화의 Factory 크레딧과 토큰(서브에이전트 포함). 자체(BYOK) 모델을 쓰는 대화는 크레딧이 0으로 기록되지만 토큰은 계속 집계됩니다.",
  "panel.droid.waiting": "첫 응답 후 표시됩니다",
  "panel.amp.sessionTitle": "세션 청구",
  "panel.amp.cost": "비용",
  "panel.amp.tokens": "토큰",
  "panel.amp.requests": "요청",
  "panel.amp.costNote": "Amp가 직접 청구한 금액만 포함합니다. 연결된 구독이나 자체 API 키를 통한 사용량은 포함되지 않습니다.",
  "panel.amp.waiting": "첫 응답 후 표시됩니다",
  "translation.swap": "언어 바꾸기",
  "translation.openai": "OpenAI 호환",
  "translation.bing": "Bing 번역(API 키 불필요)",
  "translation.bingHint": "Bing의 무료 번역을 사용합니다. API 키나 Microsoft 계정이 필요하지 않습니다.",
  "translation.google": "Google 번역(API 키 불필요)",
  "translation.googleHint": "Google의 무료 번역을 사용합니다. API 키나 Google 계정이 필요하지 않습니다.",
  "translation.rateLimited": "번역 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
  "translation.saved": "설정을 저장했습니다.",

  "translation.title": "번역",
  "translation.enable": "번역 사용",
  "translation.visibility": "이 기능을 켜면 대화에 번역 컨트롤이 표시됩니다.",
  "translation.defaultEnabled": "기본으로 번역 켜기",
  "translation.defaultEnabledHint": "번역 설정을 별도로 저장하지 않은 대화에 적용됩니다. 변경 사항은 자동으로 저장됩니다.",
  "translation.conversationKinds": "번역을 사용할 에이전트 유형",
  "translation.conversationKindsHint": "선택한 에이전트 유형의 대화에만 번역 컨트롤과 자동 번역이 적용됩니다. 변경 사항은 자동으로 저장됩니다.",
  "translation.chooseConversationKinds": "에이전트 유형 선택",
  "translation.allConversationKinds": "모든 에이전트 유형",
  "translation.kindSaveFailed": "에이전트 유형을 저장하지 못했습니다. 현재 선택 사항은 아직 저장되지 않았습니다.",
  "translation.noConversationKinds": "선택한 에이전트 유형이 없습니다. 모든 대화에서 번역 옵션이 숨겨집니다.",
  "translation.engine": "번역 엔진",
  "translation.api": "API 서비스",
  "translation.service": "저장된 서비스",
  "translation.newService": "서비스 추가",
  "translation.editService": "서비스 편집",
  "translation.name": "서비스 이름",
  "translation.protocol": "프로토콜",
  "translation.apiKey": "API 키",
  "translation.copyKey": "API 키 복사",
  "translation.keyCopied": "API 키가 복사되었습니다",
  "translation.showKey": "API 키 표시",
  "translation.hideKey": "API 키 숨기기",
  "translation.keyConfigured": "API 키 설정됨",
  "translation.keyNotConfigured": "API 키가 설정되지 않음",
  "translation.deleteServiceConfirm": "이 서비스와 저장된 API 키를 삭제하시겠습니까?",
  "translation.saveConfig": "설정 저장",
  "translation.test": "연결 테스트",
  "translation.testHint": "저장된 설정으로 영어 예문 “Connection test.”를 독일어로 번역합니다.",
  "translation.testSuccess": "연결 테스트에 성공했습니다.",
  "translation.hostOnly": "호스트 데스크톱에서 번역 서비스를 설정하세요.",
  "translation.configure": "설정에서 번역을 구성하세요.",
  "translation.languages": "번역 언어",
  "translation.moreSettings": "추가 설정",
  "translation.source": "원본 언어",
 "translation.target": "대상 언어",
  "translation.chooseTarget": "번역할 대상 언어를 먼저 선택하세요.",
  "translation.auto": "자동 감지",
  "translation.outgoing": "보내기 전에 번역",
  "translation.replies": "답변 번역",
  "translation.replySource": "답변 원본 언어",
  "translation.replyTarget": "답변 대상 언어",
  "translation.replyDisplay": "답변 표시 방식",
  "translation.original": "원문",
  "translation.translation": "번역문",
  "translation.both": "모두",
  "translation.immersive": "원문과 번역문 교차 표시",
  "translation.copyBoth": "원문과 번역문 복사",
  "translation.copyTranslation": "번역문 복사",
  "translation.copiedBoth": "원문과 번역문을 복사했습니다",
  "translation.copiedTranslation": "번역문을 복사했습니다",
  "translation.duration": (time: string) => `번역 소요 시간: ${time}`,
  "translation.translating": "번역 중…",
  "translation.failed": "번역에 실패했습니다. 메시지는 전송되지 않았습니다.",
  "translation.canceled": "번역을 취소했습니다. 메시지는 전송되지 않았습니다.",
  "translation.cancel": "번역 취소",
  "translation.retry": "번역 다시 시도",
  "translation.sendOriginal": "원문 보내기",
  "translation.sent": "전송한 번역문",
  "translation.showSent": "전송한 번역문 표시",
  "translation.hideSent": "전송한 번역문 숨기기",
  "translation.stale": "이 번역문은 이전 원문, 언어 설정 또는 엔진 설정에 해당합니다.",
  "translation.unavailable": "번역을 사용할 수 없습니다. 선택한 에이전트나 서비스를 확인하세요.",
  "translation.invalid": "번역 설정과 언어 선택을 확인하세요.",
  "translation.structure": "번역문이 메시지 구조를 유지하지 못했습니다. 다시 시도하세요.",
  "translation.network": "번역 서비스를 사용할 수 없습니다. 다시 시도해 주세요.",
  "translation.paymentRequired": "번역 서비스를 이용하려면 결제가 필요합니다(HTTP 402). API 계정 잔액이나 결제 상태를 확인하세요.",

  "tree.orchestrationMenu": "오케스트레이션 세션",
  "tree.orchestrationInfo": "오케스트레이션 정보",
  "tree.newPlanExecuteSession": "새 오케스트레이션 세션…",
  "tree.bindPlanExecuteWorkflow": "오케스트레이션 세션으로 설정…",
  "tree.bindAsExecutorWorkflow": "실행 세션으로 설정…",
  "tree.bindPlanExecuteSelected": "선택한 세션을 오케스트레이션으로 설정…",
  "tree.bindAsExecutorsSelected": "선택한 세션을 실행 세션으로 설정…",
  "bindPlanExecute.title": "오케스트레이션 워크플로 연결",
  "bindPlanExecute.intro": "기존 대화 세션을 지휘 세션으로 지정하고, 필요에 따라 기존 대화 세션을 실행 세션으로 연결합니다.",
  "bindPlanExecute.planSessionLabel": "지휘 세션",
  "bindPlanExecute.planPlaceholder": "지휘 세션 선택…",
  "bindPlanExecute.planSessionHint": "오케스트레이션을 총괄하고 실행 보고서를 받을 대화 보기 세션을 선택하세요.",
  "bindPlanExecute.execSessionsLabel": "실행 세션",
  "bindPlanExecute.execPlaceholder": "선택 안 함(전달 시 생성)",
  "bindPlanExecute.execSummary": (n: number) => `실행 세션 ${n}개 선택됨`,
  "bindPlanExecute.execHintNone": "비워 두면 지휘 세션이 작업을 전달할 때 실행 세션을 새로 생성합니다.",
  "bindPlanExecute.execHintSingle": "선택한 실행 세션을 단일 작업 실행자로 그대로 재사용합니다.",
  "bindPlanExecute.execHintMultiple": (n: number) => `선택한 실행 세션 ${n}개가 이 지휘 세션 아래 병렬 작업 워크플로로 연결됩니다.`,
  "bindPlanExecute.execHintExtend": (n: number) => `진행 중인 오케스트레이션에 추가할 실행 세션을 1개 이상 선택하세요(현재 최대 ${n}개 동시 추가 가능, 완료된 작업은 슬롯을 자동으로 반환합니다).`,
  "bindPlanExecute.execLimitError": (n: number) => `동시에 활성화할 수 있는 실행 세션은 최대 ${n}개입니다.`,
  "bindPlanExecute.tagChild": "하위 세션",
  "bindPlanExecute.tagExtendable": "실행 세션 추가 가능",
  "bindPlanExecute.tagInWorkflow": "진행 중인 오케스트레이션 참여 중",
  "bindPlanExecute.tagNotChat": "대화 보기 아님",
  "bindPlanExecute.tagUnsupported": "지원되지 않는 에이전트",
  "bindPlanExecute.reparentLabel": "실행 세션을 지휘 세션 하위로 이동",
  "bindPlanExecute.reparentHint": "같은 프로젝트의 선택한 실행 세션을 사이드바 트리에서 지휘 세션의 직속 하위 세션으로 정리합니다.",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `이 지휘 세션에는 진행 중인 오케스트레이션이 있습니다(현재 활성 작업 ${tasks}개, 최대 ${remaining}개 동시 추가 가능).`,
  "bindPlanExecute.lockedReviewEnabled": "이 오케스트레이션은 독립 검토 사용으로 고정되어 있습니다.",
  "bindPlanExecute.lockedReviewDisabled": "이 오케스트레이션은 독립 검토 사용 안 함으로 고정되어 있습니다.",
  "bindPlanExecute.lockedReviewLegacy": "이 오케스트레이션은 기존 지휘·검토 프로토콜을 사용합니다.",
  "bindPlanExecute.promptLabel": "작업 또는 추가 지시(선택)",
  "bindPlanExecute.promptHint": "선택 사항입니다. 비워 두면 지휘 세션의 현재 대화 맥락을 바탕으로 계속 진행합니다.",
  "bindPlanExecute.submit": "오케스트레이션 연결",
  "bindPlanExecute.submitExtend": "실행 세션 추가",
  "bindPlanExecute.binding": "연결 중…",
  "bindPlanExecute.footerHint": "기존 대화 내용은 그대로 유지되며, 지휘 세션에 오케스트레이션 프로토콜 안내가 전달됩니다.",
  "bindPlanExecute.plannerRequired": "조건을 충족하는 지휘 세션을 선택하세요.",
  "bindPlanExecute.extendExecRequired": "진행 중인 오케스트레이션에 추가할 실행 세션을 1개 이상 선택하세요.",
  "bindPlanExecute.deliveryBlocked": "오케스트레이션은 저장되었으나 지휘 세션에 알림을 보내지 못했습니다. 다시 시도해 주세요.",
  "orchInfo.title": "오케스트레이션 상세 정보",
  "orchInfo.intro": "이 오케스트레이션에 참여 중인 지휘, 검토, 실행 세션을 확인합니다.",
  "orchInfo.refresh": "새로고침",
  "orchInfo.loading": "오케스트레이션 정보를 불러오는 중…",
  "orchInfo.loadFailed": "오케스트레이션 정보를 불러오지 못했습니다. 다시 시도해 주세요.",
  "orchInfo.empty": "이 세션은 참여 중인 오케스트레이션 워크플로가 없습니다.",
  "orchInfo.workflowsLabel": "오케스트레이션 워크플로",
  "orchInfo.workflowTab": (n: number) => `워크플로 #${n}`,
  "orchInfo.workflowId": "워크플로 ID",
  "orchInfo.copyWorkflowId": "워크플로 ID 복사",
  "orchInfo.copySessionId": "세션 ID 복사",
  "orchInfo.round": (n: number) => `${n}라운드`,
  "orchInfo.currentSession": "현재 세션",
  "orchInfo.archived": "보관됨",
  "orchInfo.sessionMissing": "세션을 더 이상 찾을 수 없습니다.",
  "orchInfo.queuedCount": (n: number) => `${n}건 대기 중`,
  "orchInfo.worktreeLabel": (name: string) => `워크트리: ${name}`,
  "orchInfo.plannerRole": "지휘 세션",
  "orchInfo.reviewerRole": "검토 세션",
  "orchInfo.executorsRole": "실행 세션",
  "orchInfo.ownerRole": "시작 세션",
  "orchInfo.executorCount": (n: number) => `총 ${n}개`,
  "orchInfo.reviewerPending": "아직 생성되지 않았습니다. 실행 보고가 제출되면 자동으로 생성됩니다.",
  "orchInfo.reviewerDisabled": "이 오케스트레이션은 독립 검토가 비활성화되어 있습니다.",
  "orchInfo.reviewerLegacy": "이전 방식: 지휘 세션이 직접 검토합니다.",
  "orchInfo.executorPending": "아직 생성되지 않았습니다. 지휘 세션이 작업을 배정하면 자동으로 생성됩니다.",
  "orchInfo.taskLabel": "작업",
  "orchInfo.summaryLabel": "요약",
  "orchInfo.footerHint": "위의 활성 세션에서 열기를 눌러 대화로 바로 이동할 수 있습니다.",
  "orchInfo.state.planning": "계획 중",
  "orchInfo.state.executing": "실행 중",
  "orchInfo.state.reported": "보고 완료",
  "orchInfo.state.reviewing": "검토 중",
  "orchInfo.state.summarizing": "요약 중",
  "orchInfo.state.awaitingConfirmation": "확인 대기",
  "orchInfo.state.blocked": "차단됨",
  "orchInfo.state.completed": "완료됨",
  "orchInfo.state.stopped": "중지됨",
  "orchInfo.reviewMode.enabled": "독립 검토 활성화",
  "orchInfo.reviewMode.disabled": "독립 검토 비활성화",
  "orchInfo.reviewMode.legacy": "이전 지휘·검토 방식",
  "orchInfo.reviewStatus.pending": "검토 대기",
  "orchInfo.reviewStatus.passed": "검토 통과",
  "orchInfo.reviewStatus.changesRequested": "수정 요청됨",
  "orchInfo.reviewStatus.blocked": "검토 차단됨",
  "orchInfo.worktree.shared": "공유 워크트리",
  "orchInfo.worktree.each": "개별 워크트리",
  "launch.splitTasks": "여러 작업으로 자동 분할",
  "launch.splitTasksHint": "지휘 세션이 독립적인 작업을 제안합니다. 실행 전에 각 작업의 지시 사항, 에이전트, 모델 및 추론 강도를 검토할 수 있습니다.",
  "launch.splitReview": "실행 작업 확인",
  "launch.splitReviewHint": "지휘 세션이 모든 작업을 조율합니다. 독립 검토 여부는 오케스트레이션 설정에 따릅니다. 확인한 후에만 실행이 시작됩니다.",
  "launch.splitConfirmed": "이 작업들은 이미 확인되었습니다.",
  "launch.splitClosed": "이 제안은 더 이상 확인 대기 중이 아닙니다.",
  "launch.splitRetry": "전달되지 않은 메시지 다시 보내기",
  "launch.splitSharedDirectory": "모든 실행 세션은 지휘 세션의 작업 디렉터리를 사용하며, 워크트리가 활성화되어 있으면 해당 워크트리를 공유합니다.",
  "launch.createIn": "생성 위치",
  "launch.workingDirectory": "작업 디렉터리 경로",
  "launch.createAndStart": "생성 및 시작",
  "launch.planExecuteTaskHint": "지휘 세션이 작업을 구성할 수 있도록 목표, 요구 사항, 검수 기준을 입력하세요.",
  "launch.planExecuteResult": "먼저 지휘 세션을 시작하고, 준비가 되면 실행 세션을 생성합니다.",
  "launch.planExecuteWorktreeHint": "새 워크트리는 현재 커밋을 기준으로 생성되며 커밋하지 않은 변경 사항은 포함되지 않습니다. 생성에 실패하면 해당 세션을 시작하지 않습니다.",
  "launch.workflowDirectorySharedHint": "모든 오케스트레이션 세션이 하나의 새 디렉터리와 브랜치를 공유합니다.",
  "launch.workflowDirectoryEachHint": "지휘 세션과 각 실행 세션에 독립된 워크트리와 브랜치를 생성합니다.",
  "launch.legacyPlanTitle": "지휘 및 검토",
  "launch.planTitle": "지휘",
  "launch.reviewTitle": "검토",
  "launch.reviewEnabled": "독립 검토 사용",
  "launch.reviewEnabledHint": "별도의 검토자가 실행 보고서를 확인하고 수정을 요청합니다. 지휘 세션은 진행 상황을 수집하고 결과를 정리합니다.",
  "launch.reviewDisabledHint": "실행 보고서는 지휘 세션에 직접 전달되어 결과 정리에 사용됩니다. 독립 검토는 수행하지 않습니다.",
  "chat.origin.review": "검토",
  "launch.execTitle": "실행",
  "launch.legacyPlanExecuteIntro": "별도의 지휘 세션이 작업을 지시하고 결과를 검토한 뒤 실행 세션에 수정을 요청합니다.",
  "launch.planExecuteIntro": "지휘 세션이 작업을 구성하고 결과를 정리합니다. 독립 검토는 선택 사항입니다.",
  "chat.origin.plan": "지휘",
  "chat.origin.exec": "실행",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "호출하는 심볼",
  "knowledge.callees": "호출되는 심볼",
  "knowledge.explore": "코드 탐색",
  "knowledge.exploreHint": "기능이나 호출 흐름을 설명하거나 파일 또는 심볼 이름을 입력하세요…",
  "knowledge.impact": "영향 분석",
  "knowledge.path": "호출 경로",
  "knowledge.target": "대상 심볼 검색…",
  "knowledge.depth": "탐색 깊이",
  "knowledge.noPath": "인덱스에서 방향이 있는 호출 경로를 찾지 못했습니다.",
  "knowledge.watching": "자동 동기화 활성",
  "knowledge.onDemand": "쿼리 전 동기화",
  "knowledge.overview": "개요",
  "knowledge.uncertain": "추론된 관계",
  "knowledge.kind": "심볼 유형",
  "knowledge.language": "언어",
  "knowledge.results": "결과",
  "knowledge.resultLarge": "결과가 너무 커서 표시할 수 없습니다. 검색 범위를 좁히거나 탐색 깊이를 줄이세요.",
  "knowledge.queryFailed": "코드 쿼리에 실패했습니다. 다시 시도하거나 인덱스를 동기화하세요.",
  "knowledge.liveHelp": "쿼리 프로세스가 실행되는 동안 파일 변경 사항을 동기화합니다. 유휴 상태로 종료되면 다음 쿼리 전에 변경 사항을 반영합니다.",
  "knowledge.startHelp": "인덱싱을 활성화하면 코드를 검색하고 호출을 추적하며 변경의 영향을 분석할 수 있습니다. 분석은 AI 모델 없이 백엔드에서 실행됩니다.",
  "knowledge.title": "코드 그래프",
  "knowledge.intro": "코드 관계를 살펴보고 저장된 설계 결정과 연결합니다.",
  "knowledge.setup": "이 백엔드에 CodeGraph를 설치하면 프로젝트 인덱싱을 활성화할 수 있습니다.",
  "knowledge.downloadNotice": "검증된 CodeGraph 런타임을 GitHub에서 다운로드합니다. 코드 인덱싱은 이 컴퓨터에서 수행되며 원격 측정과 업데이트 확인은 비활성화됩니다.",
  "knowledge.install": "CodeGraph 다운로드",
  "knowledge.installing": "다운로드 및 설치 중…",
  "knowledge.directory": "작업 디렉터리",
  "knowledge.enable": "인덱싱 활성화",
  "knowledge.disable": "인덱싱 비활성화",
  "knowledge.sync": "동기화",
  "knowledge.ready": "사용 가능",
  "knowledge.disabled": "비활성화됨",
  "knowledge.indexing": "인덱싱 중…",
  "knowledge.syncing": "동기화 중…",
  "knowledge.failed": "실패",
  "knowledge.symbols": "심볼",
  "knowledge.files": "파일",
  "knowledge.edges": "관계",
  "knowledge.search": "심볼 또는 파일 경로 검색…",
  "knowledge.searchButton": "검색",
  "knowledge.noResults": "일치하는 심볼이 없습니다.",
  "knowledge.selectSymbol": "심볼을 선택하면 소스, 관계 및 연결된 지식 항목을 볼 수 있습니다.",
  "knowledge.source": "소스",
  "knowledge.incoming": "들어오는 관계",
  "knowledge.outgoing": "나가는 관계",
  "knowledge.noEdges": "인덱스에 관계가 없습니다.",
  "knowledge.analysisNote": "관계는 정적 분석 결과이며 불완전하거나 불확실할 수 있습니다.",
  "knowledge.changed": "조회 중에 파일이 변경되었습니다. 행 번호를 사용하거나 검토를 확정하기 전에 다시 동기화하세요.",
  "knowledge.truncated": "표시 수가 제한되어 일부 관계 또는 소스 행이 생략되었습니다.",
  "knowledge.linkMemory": "지식 항목 연결",
  "knowledge.chooseMemory": "지식 항목 선택",
  "knowledge.noLinks": "코드 연결이 없습니다. 심볼 상세 화면에서 지식 항목을 연결할 수 있습니다.",
  "knowledge.inspect": "코드와 항목 검토",
  "knowledge.unlink": "연결 제거",
  "knowledge.codeReferences": "코드 참조",
  "knowledge.refresh": "새로 고침",
  "knowledge.current": "변경 없음",
  "knowledge.review": "검토 필요",
  "knowledge.unavailable": "사용 불가",
  "knowledge.reviewHelp": "이 항목을 표시된 코드와 비교하세요. 확인하면 현재 파일 버전만 기록하며 항목 본문은 변경하지 않습니다.",
  "knowledge.confirmReview": "검토 완료 확인",
  "knowledge.agentHint": "에이전트는 이 작업 디렉터리에서 vkb search \"주제\"를 실행할 수 있습니다. 활성화된 인덱스를 동기화하고 코드와 지식 항목을 별도로 반환합니다.",
  "knowledge.busy": "인덱싱 작업이 진행 중입니다. 이 페이지를 닫거나 인덱싱을 비활성화하여 작업을 중지할 수 있습니다.",
  "knowledge.disabledHelp": "코드를 조회하려면 이 디렉터리의 인덱싱을 활성화하세요. 비활성화해도 인덱스와 지식 항목 연결은 유지됩니다.",
  "knowledge.conflict": "코드 또는 항목이 변경되었습니다. 둘 다 다시 불러온 후 연결을 저장하세요.",
  "knowledge.symbolMissing": "심볼 또는 소스를 사용할 수 없습니다. 동기화한 후 다시 검색하세요.",
  "knowledge.directoryMissing": "작업 디렉터리가 없거나 변경되었습니다. 프로젝트와 세션 경로를 확인하세요.",
  "knowledge.partial": "인덱스가 불완전합니다. 다시 동기화하고 소스 파일을 읽을 수 있는지 확인하세요.",
  "knowledge.interrupted": "이전 작업이 중단되었습니다. 동기화하여 다시 시도하세요.",
  "knowledge.checksum": "다운로드 체크섬이 일치하지 않아 런타임을 설치하지 않았습니다.",
  "knowledge.downloadFailed": "CodeGraph를 다운로드할 수 없습니다. 백엔드에서 GitHub에 연결할 수 있는지 확인한 후 다시 시도하세요.",
  "knowledge.timeout": "인덱싱 시간이 초과되었습니다. 저장소 크기를 확인한 후 다시 시도하세요.",
  "knowledge.error": "작업에 실패했습니다. 백엔드의 디렉터리 접근 권한과 런타임을 확인한 후 다시 시도하세요.",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "프로젝트 및 세션",
  "memory.up": "상위 단계로 이동",
  "memory.manualGroup": "직접 만든 항목",
  "memory.legacyGroup": "이전에 병합된 항목",
  "memory.unknownProject": "원본 프로젝트를 알 수 없음",
  "nb.addLink": "링크 삽입",
  "nb.attach": "파일 첨부",
  "nb.browse": "찾아보기",
  "nb.chooseNote": "첫 노트 작성하기",
  "nb.closeHint": "목록에서만 지식 베이스를 제거합니다. 디스크의 파일은 그대로 유지됩니다.",
  "nb.closeVault": "지식 베이스 닫기",
  "nb.conflict": "파일이 외부에서 변경되었습니다. 작성 중인 내용은 유지됩니다. 파일을 다시 불러오거나 새 노트로 저장하세요.",
  "nb.copyTo": "로컬 지식 베이스에 복사",
  "nb.createVault": "지식 베이스 만들기",
  "nb.destination": "대상 경로",
  "nb.download": "다운로드",
  "nb.downloadHint": "첨부 파일을 다운로드하면 다른 앱에서 열 수 있습니다.",
  "nb.empty": "폴더를 열거나 새 지식 베이스를 만들어 기록을 시작하세요.",
  "nb.emptyImport": "가져올 수 있는 파일을 선택하지 않았습니다.",
  "nb.emptyNotes": "노트는 Markdown 파일로 저장됩니다.",
  "nb.emptyOutline": "문서의 제목이 여기에 표시됩니다.",
  "nb.emptyTrash": "휴지통이 비어 있습니다.",
  "nb.error": "지식 베이스에 접근할 수 없습니다. 연결과 폴더를 확인한 후 다시 시도하세요.",
  "nb.exists": "대상이 이미 존재합니다. 다른 이름이나 폴더를 선택하세요.",
  "nb.favorites": "즐겨찾기",
  "nb.files": "파일",
  "nb.folder": "폴더",
  "nb.generatedHint": "세션에서 정리된 지식으로, 출처와 수정 기록도 확인할 수 있습니다.",
  "nb.homeHint": "세션 지식 베이스와 로컬 지식 베이스를 살펴보세요.",
  "nb.homeSearch": "세션 지식과 로컬 노트 검색…",
  "nb.layout": "레이아웃",
  "nb.layoutCards": "카드",
  "nb.layoutList": "목록",
  "nb.loadMore": "더 불러오기",
  "nb.import": "가져오기",
  "nb.importFiles": "파일 선택",
  "nb.importFolder": "폴더 선택",
  "nb.importHint": "선택한 폴더에 파일을 복사합니다. 기존 파일은 덮어쓰지 않으며 숨겨진 설정 폴더는 건너뜁니다.",
  "nb.imported": "가져온 파일",
  "nb.imports": "가져오기 기록",
  "nb.importsEmpty": "아직 가져오기 기록이 없습니다.",
  "nb.importRoot": "지식 베이스 루트",
  "nb.importBusy": "이 지식 베이스에서는 이미 가져오기가 진행 중입니다.",
  "nb.importDelete": "기록 삭제",
  "nb.importDeleteConfirm": "이 가져오기 기록을 삭제할까요? 이미 가져온 파일은 삭제되지 않습니다.",
  "nb.importDone": "가져오기 완료",
  "nb.importDuration": (seconds: string) => `${seconds}초`,
  "nb.importFailed": "가져오기 실패",
  "nb.importFilePending": "가져오지 않음",
  "nb.importHideFiles": "파일 숨기기",
  "nb.importInterruptedHint": "가져오기가 끝나기 전에 중단되었습니다.",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total}개 파일`,
  "nb.importShowFiles": (count: string) => `파일 (${count})`,
  "nb.importSkipHidden": "숨긴 파일 또는 폴더",
  "nb.importStatusCancelled": "취소됨",
  "nb.importStatusCompleted": "완료",
  "nb.importStatusFailed": "실패",
  "nb.importStatusInterrupted": "중단됨",
  "nb.importStatusRunning": "가져오는 중",
  "nb.incomplete": "작업을 완료하지 못했습니다. 파일을 확인한 후 다시 시도하세요.",
  "nb.info": "노트 정보",
  "nb.invalid": "이름 또는 경로가 올바르지 않습니다.",
  "nb.links": "연결된 노트",
  "nb.local": "로컬 파일",
  "nb.localVaults": "로컬 지식 베이스",
  "nb.move": "이름 변경 또는 이동",
  "nb.moveHint": "지식 베이스 루트를 기준으로 상대 경로를 입력하세요. 파일이나 폴더를 이동하면 기존 노트의 링크도 갱신됩니다.",
  "nb.name": "이름",
  "nb.newFolder": "새 폴더",
  "nb.newNote": "새 노트",
  "nb.noLinks": "연결된 노트가 없습니다.",
  "nb.tags": "태그",
  "nb.notes": "노트",
  "nb.openVault": "지식 베이스 열기",
  "nb.outline": "개요",
  "nb.quickOpen": "빠른 열기",
  "nb.readOnly": "이 파일은 UTF-8 Markdown 노트로 편집할 수 없습니다.",
  "nb.recent": "최근 노트",
  "nb.restore": "복원",
  "nb.reload": "파일 다시 불러오기",
  "nb.root": "폴더 경로",
  "nb.rootHint": "현재 연결된 컴퓨터의 폴더를 선택하세요. 기존 Markdown 파일과 첨부 파일은 원래 위치에 유지됩니다.",
  "nb.saveCopy": "새 노트로 저장",
  "nb.saved": "파일에 저장됨",
  "nb.saving": "저장 중…",
  "nb.search": "노트 검색…",
  "nb.searchAllVaults": "모든 지식 베이스",
  "nb.searchCount": (count: string) => `${count}개 결과`,
  "nb.searchEmpty": "일치하는 노트가 없습니다.",
  "nb.searchEmptyAll": "이 검색과 일치하는 항목이 없습니다.",
  "nb.searchFuzzy": "정확히 일치하는 항목이 없습니다. 유사한 결과를 표시합니다.",
  "nb.searchLine": (line: string) => `${line}번째 줄`,
  "nb.searchMatches": (count: string) => `${count}건 일치`,
  "nb.searchMore": "앞부분의 결과만 표시합니다. 검색어를 좁히면 나머지를 확인할 수 있습니다.",
  "nb.searchRelated": "관련 노트",
  "nb.searchResults": "검색 결과",
  "nb.searchScope": "검색 범위",
  "nb.searchThisVault": "현재 지식 베이스",
  "nb.skipped": "건너뛴 파일",
  "nb.split": "분할 보기",
  "nb.tooLarge": "파일 또는 선택한 항목이 지식 베이스의 허용 범위를 초과합니다.",
  "nb.trash": "휴지통",
  "nb.trashHint": "이 항목을 지식 베이스의 휴지통으로 이동합니다. 나중에 복원할 수 있습니다.",
  "nb.unsaved": "저장하지 않은 변경 사항",
  "nb.vaults": "지식 베이스",
  "nb.view": "보기 모드",
  "nb.welcome": "내 지식 베이스",
  "nb.welcomeText": "자유롭게 기록하고 생각을 연결하며 일반 로컬 파일로 노트를 보관하세요. 기존 Markdown 폴더를 열거나 새 지식 베이스에 자료를 가져올 수 있습니다.",
  "memory.globalMemory": "세션 지식 베이스",
  "memory.collections": "보관된 세션",
  "memory.collectionConversation": "대화",
  "memory.collectionEmptyEntries": "이 대화에는 아직 지식 항목이 없습니다.",
  "memory.collapseAllProjects": "모든 프로젝트 접기",
  "memory.expandAllProjects": "모든 프로젝트 펼치기",
  "memory.title": "지식 베이스",
  "memory.add": "지식 베이스에 추가",
  "memory.intro": "프로젝트와 세션별로 지식을 정리합니다. 저장된 항목은 원본 변경에 따라 자동으로 갱신되지 않으며 직접 편집할 수 있습니다.",
  "memory.entries": "지식 항목",
  "memory.emptyJobs": "아직 정리 기록이 없습니다.",
  "memory.jobs": "정리 기록",
  "memory.empty": "일치하는 항목이 없습니다. 세션에서 지식 항목을 생성하거나 직접 만드세요.",
  "memory.emptyDetail": "항목을 선택하면 내용, 관련 항목, 출처를 확인할 수 있습니다.",
  "memory.new": "새 항목",
  "memory.titleField": "제목",
  "memory.summary": "요약",
  "memory.content": "본문(Markdown)",
  "memory.tags": "태그(쉼표로 구분)",
  "memory.related": "관련 항목",
  "memory.sources": "출처",
  "memory.history": "수정 이력",
  "memory.restore": "이 버전 복원",
  "memory.restoreConfirm": "이 버전을 새 버전으로 복원하시겠습니까? 현재 버전도 이력에 남습니다.",
  "memory.deleteConfirm": "이 항목과 수정 이력을 삭제하시겠습니까? 원본 세션은 유지됩니다.",
  "memory.groupDeleteConfirm": (count: string) => `이 그룹의 지식 항목 ${count}개를 모두 삭제하시겠습니까? 프로젝트나 세션 자체는 유지됩니다.`,
  "memory.export": "Markdown 내보내기",
  "memory.selectAgent": "에이전트",
  "memory.model": "모델(선택 사항)",
  "memory.modelHint": "비워 두면 에이전트에 설정된 모델을 사용합니다.",
  "memory.compile": "정리 후 저장",
  "memory.compileHelp": "선택한 에이전트가 이 세션을 정리합니다. 다시 생성하면 직접 편집한 내용을 포함하여 이 세션에서 이전에 생성한 항목을 덮어씁니다. 세션 텍스트는 설정된 에이전트를 통해 모델로 전송됩니다.",
  "memory.unavailable": "설치 또는 설정되지 않음",
  "memory.allTags": "모든 태그",
  "memory.updated": "최근 수정순",
  "memory.titleSort": "제목순",
  "memory.sourceNote": "정리에 사용한 대화 텍스트를 보존한 스냅샷입니다. 원본 세션을 삭제해도 확인할 수 있습니다.",
  "memory.noKnowledge": "재사용할 수 있는 지식이 추출되지 않았습니다. 이 세션에서 이전에 생성한 항목이 삭제되었습니다.",
  "memory.queued": "시작 대기 중",
  "memory.cancelling": "취소 중",
  "memory.schedulingHint": "서로 다른 세션은 동시에 정리할 수 있습니다. 다시 제출하면 이 세션에서 아직 완료되지 않은 작업을 취소하고 새 작업으로 대체합니다.",
  "memory.waitingHint": "이 세션의 이전 작업이 중지되면 자동으로 시작됩니다.",
  "memory.running": "진행 중",
  "memory.completed": "완료",
  "memory.failed": "실패",
  "memory.cancelled": "취소됨",
  "memory.extract": "주제 추출 중",
  "memory.merge": "지식 통합 중",
  "memory.commit": "항목 저장 중",
  "memory.done": "저장됨",
  "memory.closeHint": "정리 중에 이 창을 닫아도 됩니다. 정리 기록에서 진행 상황을 확인할 수 있습니다.",
  "memory.conflict": "작업 중 이 항목이 변경되었습니다. 다시 불러온 후 재시도하세요. 이번 변경 사항은 저장되지 않았습니다.",
  "memory.duplicate": "같은 제목의 항목이 이미 있습니다. 해당 항목을 열어 내용을 통합하세요.",
  "memory.notFound": "이 항목, 출처 또는 작업이 더 이상 존재하지 않습니다.",
  "memory.noTranscript": "이 세션에는 읽을 수 있는 대화가 없습니다.",
  "memory.agentUnavailable": "선택한 에이전트를 사용할 수 없습니다. 설정에서 실행 파일 경로를 확인하세요.",
  "memory.invalid": "유효하지 않은 필드나 링크가 있습니다. 제목, 본문, 관련 항목을 확인하세요.",
  "memory.processFailed": "에이전트가 정리를 완료하지 못했습니다. 로그인 상태, 모델, CLI 설정을 확인한 후 재시도하세요.",
  "memory.timeout": "에이전트 호출 시간이 초과되었습니다. 사용 가능한 모델로 변경하거나 대화를 줄여 재시도하세요.",
  "memory.interrupted": "정리 작업이 중단되었습니다. 저장된 출처 스냅샷으로 재시도할 수 있습니다.",
  "memory.tooLarge": "출처, 컨텍스트 또는 출력이 지원 크기를 초과했습니다. 내용을 잘라내거나 항목을 저장하지 않았습니다.",
  "memory.invalidOutput": "에이전트가 유효하지 않은 구조화 데이터를 반환했습니다. 저장된 내용은 없습니다. 재시도하거나 다른 에이전트를 선택하세요.",
  "memory.loadError": "지식 베이스를 불러올 수 없습니다. 연결을 확인한 후 재시도하세요.",
  "memory.unsaved": "저장하지 않은 변경 사항을 버리시겠습니까?",
  "memory.source": "출처 스냅샷",

  // ── Common ──
  "common.cancel": "취소", // Cancel
  "common.confirm": "확인", // OK
  "common.delete": "삭제", // Delete
  "common.save": "저장", // Save
  "common.create": "생성", // Create
  "common.close": "닫기", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "Markdown 형식으로 복사",
  "chat.copyEntireMessage": "메시지 전체 복사",
  "chat.quoteSelection": "답장에 인용",
  "chat.imageViewOriginal": "원본 이미지 보기",
  "chat.imageCopy": "이미지 복사",
  "chat.imageSave": "이미지 저장",
  "chat.imageActionFailed": "이미지 작업을 완료하지 못했습니다. 다시 시도해 주세요.",
  "chat.openInVelaTerm": "VelaTerm에서 열기",
  "chat.openWithDefaultApp": "기본 앱으로 열기",
  "chat.openWithDefaultAppFailed": "기본 앱으로 이 파일을 열 수 없습니다.",
  "clipboard.unresponsive":
    "클립보드 내용을 제공하는 앱이 응답하지 않아 붙여넣지 못했습니다. 잠시 후 다시 시도해 주세요.",
  "service.restartedNotice":
    "백그라운드 서비스가 예기치 않게 다시 시작되어 이전에 실행 중이던 세션이 종료되었습니다.",
  "common.copy": "복사", // Copy
  "common.cut": "잘라내기", // Cut
  "common.paste": "붙여넣기", // Paste
  "common.selectAll": "모두 선택", // Select All
  "common.copied": "복사됨", // Copied
  "common.copyFailed": "복사하지 못했습니다. 다시 시도해 주세요.",
  "chat.sync.connecting": "호스트에 연결 중…",
  "chat.sync.loading": "대화 동기화 중…",
  "chat.sync.slow": "호스트 응답 대기 중",
  "chat.sync.retryingIn": (seconds: number) => `${seconds}초 후 다시 시도…`,
  "chat.sync.failed": "동기화하지 못했습니다. 이미 불러온 메시지는 계속 볼 수 있습니다.",
  "chat.sync.history": "이전 메시지 불러오기",
  "chat.rail.title": "내 메시지",
  "chat.rail.imageMessage": "이미지 메시지",
  "chat.rail.emptyMessage": "빈 메시지",
  "chat.rail.loading": "이전 메시지를 불러오는 중…",
  "chat.rail.unavailable": "이 메시지는 더 이상 사용할 수 없습니다.",
  "chat.rail.failed": "메시지를 불러오지 못했습니다.",
  "chat.submission.updateRequired": "이 클라이언트에서 메시지를 보내려면 먼저 서버를 업데이트하세요.",
  "chat.submission.sending": "전송 중…",
  "chat.submission.sent": "전송됨",
  "chat.submission.queued": "대기 중",
  "chat.submission.failed": "전송 실패",
  "chat.submission.unknown": "전송 결과 확인 필요",
  "chat.submission.stopPreviousAndRetry": "이전 에이전트 중지 후 다시 시도",
  "chat.submission.check": "상태 확인",
  "common.retry": "다시 시도", // Retry
  "common.experimental": "실험 기능",
  "common.refresh": "새로 고침", // Refresh
  "common.loading": "불러오는 중…", // Loading…
  "common.prev": "이전", // Previous
  "common.next": "다음", // Next
  "common.on": "켬", // On
  "common.off": "끔", // Off
  "common.gotIt": "확인", // Got it
  "common.rename": "이름 바꾸기", // Rename
  "common.edit": "편집", // Edit
  "common.open": "열기", // Open
  "common.session": "세션", // Session

  // ── Session types and status ──
  "kind.terminal": "터미널", // Terminal
  "kind.browser": "브라우저", // Browser
  "status.idle": "대기", // Idle
  "status.running": "실행 중", // Running
  "status.exited": "종료됨", // Exited
  "status.error": "오류", // Error
  "status.working": "작업 중", // Working
  "status.asking": "확인 필요", // Needs confirmation
  "status.waiting": "확인함", // Viewed
  "status.awaitingParent": "상위 세션 대기 중", // Waiting for parent session
  "status.awaitingChildren": "하위 세션 대기 중", // Waiting for child sessions
  "status.reported": "보고 완료",
  "status.background": "백그라운드 작업 실행 중", // Background tasks running
  "status.unavailable": "상태 확인 불가",
  "indicator.unread": "읽지 않음 · 확인 대기", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `빌드: ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `버전 불일치: 프런트엔드 v${frontend} ≠ 백엔드 v${backend}. 다시 빌드하거나 동기 배포하세요.`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `핫 리로드: ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) => `시스템 따름 (현재: ${resolved})`, // Follow system (currently {resolved})
  "titlebar.themeDark": "다크", // Dark
  "titlebar.themeClassicDark": "클래식 다크", // Classic Dark
  "titlebar.themeLight": "라이트", // Light
  "titlebar.browser": "내장 브라우저", // Built-in Browser
  "titlebar.remoteAccess": "원격 접속 (브라우저)", // Remote Access (Browser)
  "titlebar.connectRemote": "원격 서버에 연결", // Connect to Remote Server
  "titlebar.mirrored": "미러링 중", // Mirrored
  "titlebar.mirroredHint":
    "미러링이 켜져 있습니다. 탭, 분할, 활성 세션이 호스트를 따릅니다. 스위치는 호스트에 있습니다.", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `${n}대가 미러링 중`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `원격 클라이언트 ${n}대가 연결되어 있습니다. 탭, 분할, 활성 세션이 공유되며 양쪽 모두 바꿀 수 있습니다.`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "연결된 클라이언트", // Attached clients
  "titlebar.clientUnnamed": "이름 없는 클라이언트", // Unnamed client
  "titlebar.clientSince": (time: string) => `${time}부터`, // since {time}
  "titlebar.feedback": "피드백", // Feedback
  "titlebar.share": "공유", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "파일", // File
  "menubar.terminal": "터미널", // Terminal
  "menubar.help": "도움말", // Help
  "menubar.newTerminal": "새 터미널", // New Terminal
  "menubar.visitWebsite": "웹사이트 방문", // Visit Website
  "menubar.sendFeedback": "피드백 보내기", // Send Feedback
  "menubar.clearBadges": "알림 배지 지우기", // Clear Notification Badges
  "share.title": "VelaTerm 공유", // Share VelaTerm
  "share.subtitle":
    "VelaTerm은 작은 팀이 만들고 있습니다. 마음에 드셨다면 주변에 VelaTerm을 공유해 주세요. 더 많은 분이 저희를 알게 되는 것은 팀에 정말 큰 힘이 됩니다. 감사합니다! ❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "링크 복사", // Copy link
  "share.openLinkFailed": "이 링크를 열 수 없습니다. 마우스 오른쪽 버튼을 클릭하면 주소를 복사할 수 있습니다.", // Could not open this link…
  "share.copied": "복사됨!", // Copied!
  "share.wechatMoments": "WeChat 모멘트",
  "share.weibo": "Weibo",
  "share.xiaohongshu": "샤오홍슈",
  "share.xiaohongshuAction":
    "게시 문구와 링크를 복사하고 샤오홍슈 크리에이터 센터 열기",
  "share.wechatQrTitle": "WeChat 모멘트에 공유",
  "share.wechatQrHint":
    "WeChat으로 QR 코드를 스캔해 링크를 연 다음 모멘트에 공유를 선택하세요.",
  "share.backToPlatforms": "공유 옵션으로 돌아가기",
  "titlebar.appearance": "외관 설정", // Appearance
  "titlebar.showLeft": "사이드바 표시", // Show sidebar
  "titlebar.hideLeft": "사이드바 숨기기", // Hide sidebar
  "titlebar.showRight": "정보 패널 표시", // Show info panel
  "titlebar.hideRight": "정보 패널 숨기기", // Hide info panel
  "titlebar.searchPlaceholder": "세션, 내용 및 지식 검색…",
  "titlebar.searchTitle": (shortcut: string) => `세션, 내용 및 지식 검색 (${shortcut})`,
  "titlebar.remoteConnectionTitle": "원격 연결", // Remote connection
  "titlebar.remoteHostLabel": "호스트", // Host
  "titlebar.remoteBuildLabel": "버전", // Version
  "titlebar.remoteMirrorLabel": "미러링", // Mirroring
  "titlebar.remoteMirrorOn": "활성", // Active
  "titlebar.remoteMirrorOff": "꺼짐", // Off
  "titlebar.copyAddress": "주소 복사", // Copy address
  "titlebar.addressCopied": "복사됨", // Copied
  "titlebar.winMinimize": "최소화", // Minimize
  "titlebar.winMaximize": "최대화", // Maximize
  "titlebar.winRestore": "이전 크기로 복원", // Restore
  "titlebar.winClose": "닫기", // Close

  // ── Settings ──
  "settings.title": "설정", // Settings
  "settings.catTerminal": "터미널", // Terminal
  "settings.catBehavior": "동작", // Behavior
  "settings.catAgents": "에이전트", // Agents
  "settings.catPlugins": "플러그인",
  "settings.agentDefaultsTitle": "새 세션 기본값",
  "settings.referSummaryTitle": "세션 참조 컨텍스트",
  "settings.referSummaryMode": "컨텍스트 방식",
  "settings.referSummaryFull": "전체 기록 사용",
  "settings.referSummaryFirst": "먼저 요약",
  "settings.referSummaryAgent": "요약 에이전트",
  "settings.referSummaryHint":
    "기본적으로 vrefer --ask는 전체 대화 기록을 답변 에이전트에 전달합니다. ‘먼저 요약’을 사용하면 여기서 선택한 단일 에이전트, 모델 및 사고 수준으로 기록을 압축하며, 최종 답변에는 관련 원문 검색 발췌도 함께 전달됩니다.",
  "settings.permDefault": "기본", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `시작 시 ${flag} 를 추가해 모든 권한 확인을 건너뜁니다. 주의해서 사용하세요.`, // YOLO flag hint
  "settings.permViaEnvHint":
    "설정 파일을 통해 모든 권한 확인을 건너뜁니다 (CLI 플래그 없음). 이 세션 시작 시 적용됩니다.",
  "settings.permViaAnswerHint":
    "대화 보기의 모든 권한 요청을 자동으로 승인합니다. 작업 공간 밖에 영향을 주는 명령도 포함되므로 주의해서 사용하세요.",
  "settings.catGeneral": "일반", // General
  "settings.cliLabel": "셸 명령",
  "settings.cliInstall": "‘vela’ 명령 설치",
  "settings.cliUninstall": "‘vela’ 명령 제거",
  "settings.cliInstalledAt": (path: string) => `${path}에 설치됨`,
  "settings.cliConflict": (path: string) =>
    `${path}에 다른 ‘vela’ 명령이 있습니다. VelaTerm은 덮어쓰지 않습니다.`,
  "settings.cliHint":
    "VS Code의 `code`처럼 `vela <project-path>`를 PATH에 추가합니다.",
  "settings.agentArgsHint":
    "각 에이전트 유형의 새 세션에 적용되는 기본 실행 인자. 세션 생성·편집 시 설정한 개별 인자가 우선합니다. 비워두면 없음.", // Agent default launch args hint
  "settings.agentPathLabel": "실행 파일 경로(선택)", // Executable path (optional)
  "settings.agentPathPlaceholder":
    "예: ~/.local/bin/claude — 비워두면 PATH에서 검색", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "설정하면 이 유형의 세션은 PATH에서 명령을 찾는 대신 이 전체 경로로 실행됩니다. 설치되어 있지만 셸 PATH에 없는 경우에 유용합니다. 원클릭 설치 성공 후 위치가 감지되면 자동으로 입력됩니다.", // Agent executable path hint
  "settings.agentDefaultView": "기본 보기", // Default view
  "settings.agentDefaultViewHint":
    "이 에이전트의 새 세션이 열리는 보기입니다. 기존 세션은 만들 때의 보기를 유지합니다.", // Agent default view hint
  "settings.agentShowInMenu": "+ 메뉴에 표시",
  "settings.agentShowInMenuHint":
    "사이드바의 새 세션 메뉴에 이 에이전트를 표시합니다. 숨겨도 기존 세션은 유지되며 계속 정상 동작합니다.",
  "envVars.label": "환경 변수(선택 사항)",
  "envVars.keyPlaceholder": "변수 이름",
  "envVars.valuePlaceholder": "값(비워 두면 상속 해제)",
  "envVars.add": "변수 추가",
  "envVars.remove": "변수 제거",
  "envVars.hint":
    "이 에이전트 또는 세션을 시작할 때 적용됩니다(예: 로컬 AI 게이트웨이용 ANTHROPIC_BASE_URL 또는 OPENAI_BASE_URL). 값을 비워 두면 셸에서 상속된 변수를 명시적으로 해제합니다.",
  "envVars.invalidKey": (k: string) => `유효하지 않은 환경 변수 이름: ${k}`,
  "envVars.protectedKey": (k: string) => `${k} 변수는 VelaTerm에서 관리하므로 덮어쓸 수 없습니다.`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "DeepSeek 대화는 OpenCode를 통해 실행됩니다. 여기에 API 주소와 키를 입력하면 모든 대화에서 동일한 로그인 정보를 사용합니다.",
  "settings.deepseekBaseUrl": "API 주소",
  "settings.deepseekEndpointHint":
    "주소를 비워 두면 공식 엔드포인트를 사용합니다. 변경 사항은 다음 메시지부터 적용됩니다.",
  "settings.deepseekApiKey": "API 키",
  "settings.deepseekKeySaved": "저장됨(비워 두면 유지)",
  "settings.deepseekKeyPlaceholder": "DeepSeek API 키 입력",
  "settings.deepseekRemoveKey": "키 삭제",
  "settings.deepseekSaved": "저장했습니다.",
  "settings.deepseekInvalid": "유효한 http(s) API 주소와 한 줄짜리 API 키를 입력하세요.",
  "settings.deepseekLocalOnly": "이 자격 증명은 실행 호스트에 저장되므로 호스트에서만 변경할 수 있습니다.",
  "settings.appearance": "외관", // Appearance
  "settings.darkTheme": "다크 테마", // Dark theme
  "settings.lightTheme": "라이트 테마", // Light theme
  "settings.themeClassic": "클래식", // Classic
  "settings.accent": "강조색", // Accent
  "settings.darkAccent": "다크 강조색", // Dark accent
  "settings.lightAccent": "라이트 강조색", // Light accent
  "settings.accentGreen": "초록", // Green
  "settings.accentBlue": "파랑", // Blue
  "settings.accentAmber": "호박색", // Amber
  "settings.accentViolet": "보라", // Violet
  "settings.accentAuto": "테마 따름", // Follow theme
  "settings.density": "밀도", // Density
  "settings.densityCompact": "조밀", // Compact
  "settings.densityRegular": "보통", // Regular
  "settings.densityComfy": "여유", // Comfy
  "settings.pane": "분할 창", // Panes
  "settings.paneFlush": "플랫", // Flush
  "settings.paneCard": "카드", // Card
  "settings.divider": "구분선", // Divider
  "settings.dividerSubtle": "미세", // Subtle
  "settings.dividerVisible": "표시", // Visible
  "settings.nav": "사이드바", // Sidebar
  "settings.navTree": "표준", // Tree
  "settings.navCompact": "조밀", // Compact
  "settings.tabs": "탭", // Tabs
  "settings.tabsHint": "'단일'은 여는 세션마다 같은 탭을 재사용하고 나머지는 백그라운드에서 계속 실행합니다. '다중'은 각 세션에 고유한 탭을 부여합니다.", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "상태 필터 동적 추가",
  "settings.dynamicStatusFilterHint": "상태 필터는 적용한 시점에 일치했던 세션을 유지합니다. 켜면 이후에 일치하기 시작한 세션도 추가됩니다. 상태가 바뀌어도 세션이 목록에서 제거되지는 않습니다.", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "단일", // Single
  "settings.tabMulti": "다중", // Multi
  "settings.maxLiveTabs": "Background limit", // Background limit
  "settings.maxLiveTabsHint": "단일 탭 모드에서 백그라운드로 계속 실행할 세션 수입니다. 한도를 넘으면 가장 오래된 유휴 세션이 닫히며, 작업 중이거나 응답을 기다리거나 읽지 않은 알림이 있는 세션은 유지됩니다.", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "기본 셸", // Default shell
  "settings.gitbashMinimalHint": "기본 내장된 경량 Git Bash에는 git, ssh, curl이 포함되어 있지 않습니다. 전체 패키지를 다운로드하면 사용할 수 있습니다.",
  "settings.spawnConfirm": "Confirm before spawn", // Confirm before spawn
  "settings.spawnConfirmHint": "직접 여는 탭이 아니라 에이전트가 vspawn으로 파생시키는 세션에 적용됩니다. 켜면 세션이 시작되기 전에 프롬프트를 검토하고 편집할 수 있습니다.", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "PR 생성 전 확인",
  "settings.prConfirmBeforeCreateHint": "켜면 자동 PR 생성 시 AI가 작성한 제목과 설명을 미리 보기 대화 상자에서 검토한 뒤 제출합니다. 끄면 확인 없이 바로 생성합니다.",
  "settings.usageAuto": "Usage auto-refresh", // Usage auto-refresh
  "settings.usageRefresh": "Usage refresh", // Usage refresh
  "settings.autoContinue": "한도 초기화 후 자동으로 계속", // Continue after limit resets
  "settings.autoContinueHint": "Claude 또는 Codex가 5시간 또는 주간 사용 한도로 중단되면 한도가 초기화된 후 작업을 자동으로 계속합니다.", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "붙여넣은 이미지 자동 정리",
  "settings.cleanImagesHint":
    "터미널에 붙여넣거나 끌어다 놓은 이미지는 먼저 임시 파일로 저장됩니다(경로가 에이전트에 전달됩니다). 켜면 이 세션의 임시 파일은 종료 시 삭제되고, 24시간이 지난 잔여 파일은 시작 시 정리됩니다. 문서 안의 이미지는 영향을 받지 않습니다.",
  "settings.cleanImagesNow": "지금 정리",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `임시 이미지 ${n}개를 정리했습니다(${size} 확보).`,
  "settings.cleanImagesEmpty": "정리할 임시 이미지가 없습니다.",
  "settings.imagePasteMode": "이미지 붙여넣기",
  "settings.imagePasteUpload": "파일 경로 붙여넣기",
  "settings.imagePasteAgent": "기본 이미지 붙여넣기",
  "settings.imagePasteHint":
    "이미지를 붙여넣을 때 입력할 내용을 선택합니다(로컬 데스크톱 전용). 파일 경로 붙여넣기: 이미지를 임시 저장하고 경로를 Claude 또는 Codex에 입력합니다. 기본 이미지 붙여넣기: Claude 또는 Codex가 시스템 클립보드를 읽고 자체 이미지 자리 표시자를 표시합니다.",
  "settings.imagePasteRemoteHint":
    "원격 세션에서는 에이전트가 자신의 컴퓨터에서 이미지를 읽을 수 있도록 항상 파일 경로를 붙여넣습니다. 기본 이미지 붙여넣기는 로컬 데스크톱에서만 사용할 수 있습니다.",
  "spawn.title": "하위 세션 시작",
  "spawn.fromSession": "요청한 세션",
  "spawn.promptLabel": "작업 지시",
  "spawn.agentLabel": "세션 유형",
  "spawn.worktreeLabel": "독립 워크트리",
  "spawn.modelLabel": "모델",
  "spawn.effortLabel": "추론 강도",
  "spawn.modelDefault": "에이전트 기본값",
  "spawn.modelLoading": "모델 목록 불러오는 중…",
  "spawn.modelListUnavailable": "모델 목록이 없습니다. 식별자를 직접 입력할 수 있습니다.",
  "spawn.launch": "하위 세션 시작",
  "spawn.remaining": (n: number) => `추가 확인 대기 ${n}건`,
  "spawn.notifyTitle": "하위 세션 시작 확인 대기",
  "spawn.requestUnavailable": "이 요청에는 ID가 없습니다. 응답하기 전에 다시 연결하여 요청을 복구하세요.",
  "spawn.deliveryUncertain": "첫 작업이 이미 전송되었을 수 있습니다. 계속하기 전에 기존 세션을 열어 상태를 확인하세요. 작업은 자동으로 다시 전송되지 않습니다.",
  "spawn.confirmedChoices": "이 실행은 이미 확정되었습니다. 다시 시도해도 동일한 세션과 실행 설정을 사용합니다.",
  "orch.title": "하위 세션 일괄 시작",
  "orch.notifyTitle": "일괄 시작 확인 대기",
  "orch.coordinatorName": "세션 상태",
  "orch.sharedSettings": "공통 설정",
  "orch.agentLabel": "에이전트",
  "orch.modelLabel": "모델",
  "orch.effortLabel": "추론 강도",
  "orch.nameLabel": "세션 이름",
  "orch.promptLabel": "작업 지시",
  "orch.worktreeLabel": "Git 워크트리",
  "orch.worktreeNone": "현재 디렉터리 사용",
  "orch.worktreeShared": "워크트리 공유",
  "orch.worktreeEach": "세션별 독립 워크트리",
  "orch.follow": "공통 설정 사용",
  "orch.overridden": "개별 설정",
  "orch.remove": "작업 제외",
  "orch.launch": (n: number) => `세션 ${n}개 시작`,
  "orch.modelPlaceholder": "에이전트 기본값",
  "orch.effortPlaceholder": "에이전트 기본값",
  "launch.terminalHint": "일반 터미널에서 작업 디렉터리를 엽니다. 작업 지시 내용은 자동으로 실행되지 않습니다.",
  "launch.optionsError": "시작 옵션을 불러오지 못했습니다. 다시 시도한 후 시작하세요.",
  "launch.singleIntro": "시작하기 전에 하위 세션의 작업과 설정을 확인하세요.",
  "launch.taskHint": "이 내용이 하위 세션의 첫 번째 메시지로 전달됩니다.",
  "launch.runtime": "실행 설정",
  "launch.directory": "작업 디렉터리",
  "launch.directoryCurrentHint": "원래 디렉터리에서 파일을 직접 수정합니다.",
  "launch.directorySharedHint": "모든 세션이 하나의 새 디렉터리와 브랜치를 사용합니다.",
  "launch.directoryEachHint": "각 세션에 별도의 디렉터리와 브랜치를 만듭니다.",
  "launch.worktreeHint": "워크트리는 현재 커밋을 기준으로 만들며 커밋하지 않은 변경 사항은 포함하지 않습니다. 생성에 실패하면 원래 디렉터리를 사용합니다.",
  "launch.singleResult": "하위 세션은 사이드바에서 요청한 세션 아래에 표시됩니다.",
  "launch.startError": "시작하지 못했습니다. 설정을 확인하고 다시 시도하세요.",
  "launch.starting": "시작하는 중…",
  "launch.batchIntro": "공통 설정을 확인한 다음 각 작업을 선택하여 지시 내용을 편집하세요.",
  "launch.sessionCount": (n: number) => `세션 ${n}개`,
  "launch.batchName": "작업 그룹 이름",
  "launch.sharedHint": "개별 설정을 지정하지 않은 세션에 적용됩니다.",
  "launch.tasks": "작업 목록",
  "launch.incomplete": "내용 필요",
  "launch.undoRemove": "제외 취소",
  "launch.taskNumber": (n: number) => `작업 ${n}`,
  "launch.taskSettings": "이 세션의 설정",
  "launch.taskAgent": "이 세션의 에이전트",
  "launch.sharedDirectoryLocked": "이 작업 그룹의 모든 하위 세션은 하나의 워크트리를 공유합니다.",
  "launch.resetSettings": "공통 설정으로 복원",
  "launch.monitorHint": "시작 후 “세션 상태” 터미널에서 각 세션의 작업 중 또는 입력 대기 상태를 표시합니다. 작업 완료율을 나타내지는 않습니다.",
  "launch.taskIncomplete": (n: number) => `작업 ${n}의 이름과 지시 내용을 입력하세요.`,
  "launch.batchResult": "각 작업은 개별적으로 조작할 수 있는 하위 세션에서 시작됩니다.",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "변경 사항 보기…",
  "changes.title": "변경 사항",
  "changes.loading": "불러오는 중…",
  "changes.loadingDiff": "diff 불러오는 중…",
  "changes.noChanges": "변경 사항 없음",
  "changes.unchangedLines": "변경되지 않은 $개 줄 표시",
  "changes.refresh": "새로 고침",
  "changes.openFile": "파일 열기",
  "changes.notRepo": "Git 저장소가 아닙니다",
  "changes.selectFile": "파일을 선택하세요",
  "changes.binary": "바이너리 파일 — 줄 단위 diff 불가",
  "changes.commitTitle": (hash: string) => `커밋 ${hash}`,

  "git.staged": "스테이징됨",
  "git.changes": "변경 사항",
  "git.untracked": "추적되지 않는 파일",
  "git.committed": "커밋 기록",
  "git.conflicts": "충돌",
  "git.conflictNotice": "커밋하기 전에 충돌을 해결하세요.",
  "git.filterFiles": "파일 이름 또는 경로로 필터링",
  "git.noMatchingFiles": "일치하는 파일이 없습니다",
  "changes.compareAll": "HEAD → 작업 트리",
  "changes.compareStaged": "HEAD → 인덱스",
  "changes.compareUnstaged": "인덱스 → 작업 트리",
  "changes.compareCommit": "커밋 전 → 커밋 후",
  "changes.compareBranch": (base: string) => `${base}와의 병합 기준 → HEAD`,
  "changes.ignoreWhitespace": "공백 무시",
  "changes.collapseUnchanged": "변경되지 않은 줄 접기",
  "changes.tooLarge": "이 파일은 미리 보기 한도인 2 MiB를 초과합니다.",
  "changes.review.addLine": (range: string) => `${range}에 코멘트`,
  "changes.review.addFile": "코멘트 추가",
  "changes.review.gutterHint": (line: number) => `${line}번째 줄에 리뷰 코멘트 추가`,
  "changes.review.sideOriginal": "변경 전",
  "changes.review.sideModified": "변경 후",
  "changes.review.fieldLabel": "리뷰 코멘트",
  "changes.review.placeholder": "에이전트에게 전달할 피드백을 입력하세요 (Enter로 저장, Shift+Enter로 줄 바꿈)…",
  "changes.review.save": "코멘트 저장",
  "changes.review.cancel": "취소",
  "changes.review.edit": "편집",
  "changes.review.remove": "삭제",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "리뷰 코멘트 1개" : `파일 ${files}개에 리뷰 코멘트 ${count}개`,
  "changes.review.showList": "코멘트 목록",
  "changes.review.hideList": "목록 접기",
  "changes.review.clearAll": "모두 지우기",
  "changes.review.targetAgent": "대상 세션",
  "changes.review.sendTo": (agent: string) => `${agent}에 보내기`,
  "changes.review.pasteTo": (agent: string) => `${agent}에 붙여넣기`,
  "changes.review.sending": "보내는 중…",
  "changes.review.copy": "리뷰 복사",
  "changes.review.copied": "복사됨",
  "changes.review.noAgent": "코멘트를 바로 보내려면 이 저장소에서 에이전트 세션을 열거나 시작하세요.",
  "changes.review.promptHeader": "현재 변경 사항에 대한 다음 코드 리뷰 코멘트를 반영해 주세요:",
  "changes.review.promptComment": "코멘트:",
  "git.fileStatus.modified": "수정됨",
  "git.fileStatus.added": "추가됨",
  "git.fileStatus.deleted": "삭제됨",
  "git.fileStatus.renamed": "이름 변경됨",
  "git.fileStatus.untracked": "추적되지 않음",
  "git.fileStatus.conflicted": "충돌 있음",
  "git.changedFiles": (n: number) => `변경된 파일: ${n}`,
  "git.changedFilesOver": (n: number) => `변경된 파일: ${n}개 초과`,
  "git.tooManyChanges": (n: number) => `변경 사항이 너무 많아 처음 ${n}개만 표시하며, 줄 수는 표시하지 않습니다.`,
  "git.ignoreSuggestion": (folder: string) => `이 파일 중 상당수가 ${folder}/ 안에 있습니다.`,
  "git.addToGitignore": ".gitignore에 추가",
  "git.stage": "스테이징",
  "git.unstage": "스테이징 취소",
  "git.stageAll": "모두 스테이징",
  "git.unstageAll": "모두 스테이징 취소",
  "git.discard": "변경 사항 버리기",
  "git.deleteFile": "삭제",
  "git.viewAll": "모두 보기",
  "git.detached": "(detached)",
  "git.repository": "저장소",
  "git.commitPlaceholder": "커밋 메시지",
  "git.amend": "마지막 커밋 수정",
  "git.amendCommit": "커밋 수정",
  "git.commitCount": (n: number) => `${n}개 파일 커밋`,
  "git.commitNoFiles": "이 커밋에는 파일 변경이 없습니다",
  "git.noCommits": "아직 커밋이 없습니다",
  "git.loadMore": "더 불러오기",
  "git.upstreamTitle": (u: string) => `업스트림 브랜치: ${u}`,
  "git.fetch": "가져오기",
  "git.pull": "끌어오기",
  "git.pullTitle": (u: string) => `${u}에서 끌어오기(빨리 감기만)`,
  "git.pullRebase": "끌어오기(리베이스)",
  "git.pullMerge": "끌어오기(병합)",
  "git.divergedHint": "로컬 브랜치와 업스트림 브랜치 모두에 새 커밋이 있습니다. 합칠 방법을 선택하세요.",
  "git.branchChanges": "이 브랜치의 커밋",
  "git.compareBase": "비교 대상",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `${base}에서 갈라진 뒤 이 브랜치에 커밋 ${ahead}개, ${base}에 새 커밋 ${behind}개가 있습니다`,
  "git.noBranchChanges": "기준 브랜치에서 갈라진 뒤 변경된 파일이 없습니다",
  "git.pr.open": "풀 리퀘스트 만들기",
  "git.pr.opening": "만드는 중…",
  "git.pr.formTitle": "Gitea 풀 리퀘스트 만들기",
  "git.pr.formDescription": (branch: string, base: string) => `${branch}을(를) origin에 푸시하고 ${base}(으)로 병합하는 풀 리퀘스트를 만듭니다.`,
  "git.pr.titleField": "제목",
  "git.pr.bodyField": "설명",
  "git.pr.noToken": "여기서 풀 리퀘스트를 만들려면 설정에서 Gitea 토큰을 추가하세요.",
  "git.pr.unreachable": "지금은 Gitea 서버에 연결할 수 없습니다.",
  "git.pr.opened": "풀 리퀘스트를 만들었습니다",
  "git.pr.openMr": "머지 리퀘스트 만들기",
  "git.pr.openedMr": "머지 리퀘스트를 만들었습니다",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "GitLab 머지 리퀘스트 만들기"
      : provider === "github"
        ? "GitHub 풀 리퀘스트 만들기"
        : "Gitea 풀 리퀘스트 만들기",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `${branch}을(를) origin에 푸시하고 ${base}(으)로 병합하는 머지 리퀘스트를 만듭니다.`,
  "git.pr.draftField": "초안(Draft)으로 만들기",
  "git.pr.noGhCli": "여기서 풀 리퀘스트를 만들려면 GitHub CLI(gh)를 설치하세요.",
  "git.pr.noGhAuth": "GitHub에 연결하려면 터미널에서 gh auth login을 실행하세요.",
  "git.pr.noGlabCli": "여기서 머지 리퀘스트를 만들려면 GitLab CLI(glab)를 설치하세요.",
  "git.pr.noGlabAuth": "GitLab에 연결하려면 터미널에서 glab auth login을 실행하세요.",
  "git.pr.state.open": "열림",
  "git.pr.state.draft": "초안",
  "git.pr.state.merged": "병합됨",
  "git.pr.state.closed": "닫힘",
  "git.pr.checks.passing": "검사 통과",
  "git.pr.checks.failing": "검사 실패",
  "git.pr.checks.pending": "검사 진행 중",
  "git.pr.refreshStatus": "상태 새로 고침",
  "git.pr.cleanupWorktree": "워크트리 정리…",
  "git.pr.cleanupTitle": "병합된 워크트리 정리",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `브랜치 ${branch}이(가) 병합되었습니다. 워크트리 ${path}을(를) 삭제하시겠습니까?`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `로컬 브랜치 ${branch} 삭제`,
  "git.pr.cleanupArchiveSession": "이 세션 보관",
  "git.pr.cleanupArchiveHint": "선택을 해제하면 기본 저장소 디렉터리에서 세션을 계속 유지합니다.",
  "git.pr.cleanupForce": "커밋되지 않은 변경 사항 강제 삭제",
  "git.pr.cleanupSubmit": "정리",
  "git.pr.cleanupSubmitting": "정리 중…",
  "git.pr.baseField": "대상 브랜치",
  "git.pr.generateAi": "AI로 작성",
  "git.pr.generating": "작성 중…",
  "git.pr.autoCreate": "PR 생성",
  "git.pr.autoCreateMr": "MR 생성",
  "git.pr.autoCreateTitle": "스테이징, 커밋, 푸시 후 AI로 내용을 작성하고 확인한 뒤 풀 리퀘스트를 생성합니다",
  "git.pr.autoCreateMrTitle": "스테이징, 커밋, 푸시 후 AI로 내용을 작성하고 확인한 뒤 병합 요청을 생성합니다",
  "git.pr.autoCreateDirectTitle": "스테이징, 커밋, 푸시 후 AI로 내용을 작성하고 풀 리퀘스트를 바로 생성합니다",
  "git.pr.autoCreateDirectMrTitle": "스테이징, 커밋, 푸시 후 AI로 내용을 작성하고 병합 요청을 바로 생성합니다",
  "git.pr.step.pull": "브랜치 업데이트 중…",
  "git.pr.step.stage": "변경 사항 스테이징 중…",
  "git.pr.step.commitMessage": "커밋 메시지 작성 중…",
  "git.pr.step.commit": "변경 사항 커밋 중…",
  "git.pr.step.push": "브랜치 푸시 중…",
  "git.pr.step.draftPr": "PR 내용 작성 중…",
  "git.pr.step.creating": "PR 생성 중…",
  "git.pr.autoBranchChanged": "준비하는 동안 현재 브랜치가 변경되었습니다. 다시 시도해 주세요.",
  "git.pr.autoOperationInProgress": "진행 중인 Git 작업을 완료하거나 중단한 뒤 PR을 생성해 주세요.",
  "git.pr.autoConflicts": "병합 충돌을 해결한 뒤 PR을 생성해 주세요.",
  "git.pr.autoDiverged": "브랜치가 업스트림과 분기되었습니다. 풀 또는 리베이스한 뒤 PR을 생성해 주세요.",
  "git.pr.autoEmptyCommitMessage": "커밋 메시지를 생성하지 못했습니다. 직접 입력한 뒤 다시 시도해 주세요.",
  "git.pr.autoNoCommits": "대상 브랜치 대비 새로 추가된 커밋이 없습니다.",
  "git.push": "푸시",
  "git.pushTitle": (u: string) => `${u}(으)로 푸시`,
  "git.publish": "브랜치 게시",
  "git.publishTitle": "이 브랜치를 원격에 푸시하고 추적합니다",
  "git.forcePush": "강제 푸시…",
  "git.forcePushAction": "강제 푸시",
  "git.forcePushConfirm": (u: string) => `로컬 브랜치로 ${u}을(를) 덮어쓸까요? 아직 가져오지 않은 커밋이 원격에 있으면 강제 푸시가 중단됩니다.`,
  "git.moreActions": "Git 작업 더 보기",
  "git.running.fetch": "가져오는 중…",
  "git.running.pull": "끌어오는 중…",
  "git.running.push": "푸시하는 중…",
  "git.running.publish": "게시하는 중…",
  "git.operation.merge": "병합 진행 중",
  "git.operation.rebase": "리베이스 진행 중",
  "git.operation.cherry-pick": "체리픽 진행 중",
  "git.operation.revert": "되돌리기 진행 중",
  "git.operationHint": (n: number) => `충돌 파일 ${n}개를 해결하고 스테이징한 뒤 계속하세요.`,
  "git.operationReady": "모든 충돌이 해결되었습니다. 계속해서 완료하거나 중단해 되돌리세요.",
  "git.continue": "계속",
  "git.abort": "중단",
  "git.abortConfirm": "중단하고 작업 시작 전 상태로 돌아갈까요? 지금까지 해결한 충돌은 사라집니다.",
  "git.amendTarget": (hash: string, subject: string) => `${hash} 수정: ${subject}`,
  "git.amendUnavailable": "아직 수정할 커밋이 없습니다",
  "git.conflictKind.both-modified": "양쪽에서 수정",
  "git.conflictKind.both-added": "양쪽에서 추가",
  "git.conflictKind.both-deleted": "양쪽에서 삭제",
  "git.conflictKind.added-by-us": "현재 쪽에서 추가",
  "git.conflictKind.added-by-them": "상대 쪽에서 추가",
  "git.conflictKind.deleted-by-us": "현재 쪽에서 삭제",
  "git.conflictKind.deleted-by-them": "상대 쪽에서 삭제",
  "git.markResolved": "해결됨으로 표시",
  "git.openChanges": "변경 사항 열기",
  "git.discardAll": "모든 변경 사항 버리기",
  "git.deleteAll": "추적하지 않는 파일 모두 삭제",
  "git.discardConfirm": (n: number) => `파일 ${n}개의 변경 사항을 버릴까요? 이 작업은 되돌릴 수 없습니다.`,
  "git.deleteConfirm": (n: number) => `추적하지 않는 파일 ${n}개를 삭제할까요? 이 작업은 되돌릴 수 없습니다.`,
  "git.selectedCount": (n: number) => `${n}개 선택됨`,
  "git.clearSelection": "선택 해제",
  "git.viewAsTree": "트리로 보기",
  "git.viewAsList": "목록으로 보기",
  "git.copyCommitHash": "커밋 해시 복사",
  "git.copyCommitMessage": "커밋 메시지 복사",
  "git.ask.resolve": (agent: string) => `${agent}에게 해결 요청`,
  "git.ask.resolvePrompt": (files: string) => `다음 파일의 Git 충돌을 양쪽 변경의 의도를 살려 해결한 뒤, 해결한 파일을 각각 git add로 스테이징해 주세요. 커밋하지 말고 병합, 리베이스, 체리픽을 계속하거나 중단하지도 마세요. 결과를 검토한 뒤 직접 마무리하겠습니다.\n\n${files}`,
  "git.ask.fix": (agent: string) => `${agent}에게 수정 요청`,
  "git.ask.fixPrompt": (error: string) => `Git 패널에서 실행한 Git 명령이 다음 오류로 실패했습니다.\n\n${error}\n\n원인을 찾아 안전한 경우에만 수정해 주세요. 강제 푸시, 기록 재작성, 변경 사항 삭제 전에는 반드시 먼저 물어봐 주세요.`,
  "git.ask.commit": (agent: string) => `${agent}에게 커밋 메시지 작성과 스테이징된 변경 사항 커밋 요청`,
  "git.ask.commitPrompt": "스테이징된 변경 사항(git diff --cached)을 검토하고, 이 저장소의 관례를 따르는 명확하고 간결한 커밋 메시지로 커밋해 주세요. 스테이징된 내용만 커밋하고 파일을 스테이징, 스테이징 해제, 수정하지 마세요.",
  "git.ask.explain": (agent: string) => `${agent}에게 설명 요청`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `git show ${hash}를 사용해 커밋 ${hash}("${subject}")가 무엇을 왜 변경했는지 설명해 주세요. 아무것도 수정하지 마세요.`,
  "git.ask.session.resolve": "충돌 해결",
  "git.ask.session.fix": "Git 오류 수정",
  "git.ask.session.commit": "변경 사항 커밋",
  "git.ask.session.explain": (hash: string) => `커밋 ${hash} 설명`,
  "tree.merge": "병합…",
  "tree.copyWorktreePath": "worktree 경로 복사",
  "tree.openWorktreeDir": "worktree 폴더 열기",
  "tree.deleteWorktreeMenu": "worktree 삭제…",
  "tree.deleteWorktreeTitle": "Delete worktree", // TODO translate
  "tree.deleteWorktreeBody":
    "Choose a worktree to remove. This deletes its working directory from disk.", // TODO translate
  "tree.deleteWorktreePlaceholder": "Select a worktree…", // TODO translate
  "tree.deleteWorktreeForce": "Force delete (discard uncommitted changes)", // TODO translate
  "tree.convertToNormalSession": "Convert to normal session", // TODO translate
  "tree.moveGroupToWorktree": "Worktree로 이동…",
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
  "settings.renderer": "터미널 렌더러", // Terminal renderer
  "settings.redrawOnReveal": "탭 전환 시 다시 그리기", // Redraw on tab switch
  "settings.catAdvanced": "고급", // Advanced
  "settings.outputScheduler": "포그라운드 우선 출력", // Foreground-priority output
  "settings.inputLatencyLog": "입력 지연 기록", // Input latency log
  "settings.inputLatencyThreshold": "기록 기준값", // Logging threshold
  "settings.inputLatencyLogHint":
    "기본값은 끔. 켜면 대화 보기에서 키를 누른 뒤 글자가 표시되기까지 기준값보다 오래 걸린 경우 진단 로그에 기록합니다. 시간만 기록하며 입력한 내용은 기록하지 않습니다.", // Input latency log hint
  "settings.recordSessions": "세션 로그 기록", // Record session logs
  "settings.recordSessionsHint":
    "기본값은 끔. 켜면 터미널 출력을 로그 파일로 저장해 보관 재생과 검색에 사용합니다. 일반 터미널 세션은 기록하지 않으며, 에이전트 세션은 자체 대화 기록을 읽습니다.", // Record session logs hint
  "settings.fonts": "글꼴",
  "settings.uiFontSize": "인터페이스 글꼴 크기",
  "settings.termFont": "터미널 글꼴",
  "settings.termFontSize": "터미널 글꼴 크기",
  "settings.termLineHeight": "터미널 줄 높이",
  "settings.optionKeyHint": "Claude Code에서는 +Esc 모드를 ‘Option as Meta’라고 합니다. Option 키를 일반 모드로 두면 해당 키로 특수 문자를 입력할 수 있습니다.",
  "settings.leftOptionKey": "왼쪽 Option 키",
  "settings.rightOptionKey": "오른쪽 Option 키",
  "settings.optionKeyNormal": "일반",
  "settings.chatTypography": "대화 보기",
  "settings.chatTypographyHint": "이 설정은 터미널과 별도로 저장되며 변경 사항은 즉시 적용됩니다. 기본적으로 본문에는 인터페이스 글꼴이, 코드에는 인터페이스 고정폭 글꼴이 사용됩니다.",
  "settings.chatFont": "대화 글꼴",
  "settings.chatFontSize": "대화 글꼴 크기",
  "settings.chatLineHeight": "대화 줄 높이",
  "settings.chatCodeFont": "대화 코드 글꼴",
  "settings.chatLetterSpacing": "대화 자간",
  "settings.uiTypography": "인터페이스 글꼴",
  "settings.uiTypographyHint": "메뉴, 목록, 대화상자, 문서에 적용됩니다. 고정폭 글꼴은 코드, 경로, 변경 비교에 사용되며 터미널 글꼴은 따로 설정합니다.",
  "settings.uiFont": "일반 글꼴",
  "settings.uiMonoFont": "고정폭 글꼴",
  "settings.fontPreview": "미리 보기",
  "settings.fontPreviewText": "다람쥐 헌 쳇바퀴에 타고파. The quick brown fox 0123456789",
  "settings.fontPreviewChat": "설정 화면을 업데이트했습니다. 각 글꼴 설정은 즉시 적용되며 언제든지 기본값으로 되돌릴 수 있습니다.",
  "settings.fontResetGroup": "글꼴 기본값 복원",
  "settings.collapseAgentSteps": "기본적으로 에이전트 단계 접기",
  "settings.chatImages": "이미지",
  "settings.chatImageMaxMb": "이미지 크기 상한",
  "settings.chatImageMaxMbHint": "전송하기 전에 긴 변이 1568픽셀을 넘거나 이 한도를 초과하는 이미지는 자동으로 크기를 조절하고 압축합니다. 디코딩할 수 없거나 압축 후에도 한도를 넘는 경우에만 첨부하지 않습니다.",
  "settings.chatImageSizeMb": (mb: number) => `${mb} MB`,
  "settings.composerChips": "메시지 입력 도구 모음",
  "settings.composerChipsHint": "켜진 항목은 여기에 표시된 순서대로 메시지 옆에 나타납니다. 에이전트가 실행 중이 아니거나, 백그라운드 작업이 없거나, 로그인이 완료되지 않아 기능을 일시적으로 사용할 수 없을 때도 해당 항목은 비어 있거나 비활성화된 상태로 표시됩니다. 현재 에이전트가 지원하지 않는 기능은 표시하지 않습니다. 공간이 부족한 항목은 더 보기 메뉴로 이동합니다. 여기서 끈 항목은 다시 켤 때까지 어디에도 표시되지 않습니다.",
  "settings.composerChipUp": (chip: string) => `${chip} 위로 이동`,
  "settings.composerChipDown": (chip: string) => `${chip} 아래로 이동`,
  "settings.composerChip.model": "모델",
  "settings.composerChip.effort": "사고 강도",
  "settings.composerChip.collaboration": "협업 모드",
  "settings.composerChip.permission": "권한 모드",
  "settings.composerChip.fastMode": "고속 모드",
  "settings.composerChip.serviceTier": "속도",
  "settings.composerChip.personality": "말투",
  "settings.composerChip.mcp": "MCP 서버",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "백그라운드 작업",
  "settings.composerChip.account": "계정",
  "settings.composerChip.codexCredits": "Codex 초기화 이용권",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Markdown 편집기 (데스크톱)",
  "settings.fontDefault": "기본값",
  "settings.fontDefaultWithName": (name: string) => `${name} (기본값)`,
  "settings.fontSearch": "글꼴 검색…",
  "settings.fontUseCustom": (query: string) => `${query} 사용`,
  "settings.fontListUnavailable": "시스템 글꼴 목록을 가져올 수 없습니다. 글꼴 이름을 직접 입력할 수 있습니다.",
  "settings.fontUnconfirmed": "이 글꼴을 사용할 수 있는지 확인할 수 없습니다.",
  "settings.fontAuto": "자동",
  "settings.fontAutoWithValue": (value: string) => `${value} (자동)`,
  "settings.fontSmaller": "작게",
  "settings.fontLarger": "크게",
  "settings.fontReset": "초기화",
  "settings.sound": "알림음", // Notification sound
  "settings.language": "언어", // Language
  "settings.serverRegion": "서버", // Server
  "settings.serverRegionGlobal": "국제", // International
  "settings.serverRegionChina": "중국 본토", // Mainland China
  "settings.serverRegionHint":
    "계정 로그인, 원격 공유, 업데이트 확인, 다운로드 및 웹사이트 링크에 사용됩니다. ‘중국 본토’를 선택하면 velaterm.cn을 사용하며, 중국 내에서 더 빠르게 접속할 수 있고 동일한 계정과 버전을 이용할 수 있습니다.",
  "settings.networkProxy": "HTTP/HTTPS 프록시",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890 (비워 두면 시스템 기본값)",
  "settings.networkNoProxy": "프록시 제외 주소",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "VelaTerm의 외부 요청(업데이트 확인, 에이전트 다운로드, 모델 목록, 번역 등)에 적용됩니다. 비워 두면 환경 변수나 시스템 프록시를 따릅니다. 로컬 루프백 연결은 항상 직접 연결됩니다.",
  "settings.networkProxyInvalid": "유효한 http:// 또는 https:// 프록시 URL을 입력하거나 비워 두세요.",
  "settings.networkProxySaved": "프록시 설정이 저장되었습니다.",
  "settings.langAuto": "자동 (시스템)", // Auto (system)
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
  "settings.catShortcuts": "단축키", // Shortcuts
  "settings.scOpenProject": "프로젝트 열기", // Open project
  "settings.scNewTab": "새 터미널", // New terminal
  "settings.scNewBrowserTab": "새 브라우저 탭", // New browser tab
  "settings.scNewAgentSession": "새 에이전트 세션",
  "settings.scClosePane": "창/탭 닫기", // Close pane / tab
  "settings.scSplitRight": "오른쪽 분할", // Split right
  "settings.scSplitDown": "아래쪽 분할", // Split down
  "settings.scSearch": "터미널에서 찾기", // Find in terminal
  "settings.scGlobalSearch": "모든 세션 검색", // Search all sessions
  "settings.scCopyTerminal": "터미널 선택 내용 복사", // Copy terminal selection
  "settings.scSelectAllTerminal": "터미널에서 모두 선택", // Select all in terminal
  "settings.scSaveDoc": "문서 저장", // Save document
  "settings.scFocusSidebar": "사이드바로 포커스", // Focus sidebar
  "settings.scRecording": "키를 누르세요…", // Press keys…
  "settings.scHint": "단축키를 클릭한 다음 새 조합을 누르세요(Cmd/Ctrl 필요).", // hint
  "settings.scScreenshotSection": "스크린샷",
  "settings.scScreenshot": "스크린샷 찍기",
  "settings.scOff": "끔",
  "settings.scScreenshotHint":
    "VelaTerm이 백그라운드에 있어도 모든 앱에서 사용할 수 있습니다. 끄려면 단축키를 클릭한 다음 Delete 키를 누르세요.",
  "settings.scConflictTabs": "이미 탭 전환에 사용 중",
  "settings.scInUse": "다른 앱에서 이미 사용 중인 단축키입니다",
  "settings.scReset": "기본값 복원", // Restore defaults
  "settings.scConflict": (label: string) => `이미 "${label}"에서 사용 중`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "드래그하여 영역을 선택하거나 클릭하여 전체 화면을 캡처하세요",
  "screenshot.rect": "사각형",
  "screenshot.ellipse": "타원",
  "screenshot.arrow": "화살표",
  "screenshot.pen": "펜",
  "screenshot.mosaic": "모자이크",
  "screenshot.text": "텍스트",
  "screenshot.undo": "실행 취소",
  "screenshot.save": "저장",
  "screenshot.cancel": "취소",
  "screenshot.done": "완료",
  "screenshot.doneTip": "클립보드에 복사(Enter)",
  "screenshot.small": "작게",
  "screenshot.medium": "보통",
  "screenshot.large": "크게",
  "screenshot.failed": (detail: string) => `스크린샷을 내보내지 못했습니다: ${detail}`,

  // ── Remote access panel ──
  "remote.title": "원격 접속 (브라우저)", // Remote Access (Browser)
  "remote.desc":
    "활성화하면 같은 LAN의 기기가 브라우저로 아래 주소를 열고 비밀번호를 입력해 데스크톱과 동일한 화면을 사용할 수 있습니다.", // Once enabled, devices on the same LAN…
  "remote.needPassword": "먼저 접속 비밀번호를 설정하세요", // Please set an access password first
  "remote.running": (port) => `실행 중 · 포트 ${port}`, // Running · port {port}
  "remote.urlsHint":
    "기기와 같은 WiFi / 서브넷의 주소를 브라우저로 여세요 (네트워크 인터페이스가 여러 개면 알맞은 것을 선택. VPN/터널 주소는 맨 뒤에 있으며 외부 기기에서는 대개 연결되지 않습니다):", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "클릭하여 주소 복사", // Click to copy address
  "remote.moreUrls": (n: number) => `다른 링크 ${n}개`, // N more urls
  "remote.lessUrls": "접기", // Show less
  "remote.stop": "서버 중지", // Stop Server
  "remote.passwordPlaceholder": "접속 비밀번호 설정", // Set access password
  "remote.starting": "시작 중…", // Starting…
  "remote.start": "서버 시작", // Start Server
  "remote.portLabel": "포트", // Port
  "remote.portInvalid": "포트는 1에서 65535 사이여야 합니다", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "자동 (첫 번째 LAN 주소)", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint": "휴대폰으로 스캔하면 선택한 주소로 페어링 링크가 열립니다.", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "인증서 지문 (SHA-256)", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "처음 연결할 때 브라우저가 인증서를 신뢰할 수 없다고 경고합니다(자체 서명 인증서에서는 정상). 이 지문을 대조해 이 컴퓨터에 연결 중인지 확인하세요.", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "페어링 링크 생성", // Create pairing link
  "remote.pairingRegenerate": "링크 재생성(모든 기기 연결 해제)", // Regenerate link (disconnects all)
  "remote.pairingCreating": "생성 중…", // Generating…
  "remote.pairingHint":
    "브라우저에서 열고 비밀번호를 입력하세요. 이 링크에는 접속 자격 증명이 포함되어 있으니 본인 기기에만 공유하세요.", // Open in a browser, then enter the password…

  "remote.devicesLabel": "페어링된 기기", // Paired devices
  "remote.lastSeen": "마지막 연결", // Last seen
  "remote.revoke": "해지", // Revoke
  "remote.deviceBlock": "차단", // Block
  "remote.deviceBlockConfirm": "차단 확인", // Confirm block
  "remote.deviceBlockHint":
    "차단된 기기는 연결이 끊기고 다시 연결할 수 없습니다(새 페어링 링크 필요). 다른 기기에는 영향이 없습니다.", // Block hint
  "remote.devicesEmpty": "페어링된 기기가 없습니다", // No paired devices yet
  "remote.autoRestartHint":
    '원격 액세스는 앱을 다시 열면 자동으로 다시 시작됩니다. "서버 중지"로 끌 수 있습니다.', // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "자동 시작 실패:", // Automatic start failed:
  "remote.mirror": "기기 간 레이아웃 미러링", // Mirror layout across devices
  "remote.mirrorHint":
    "탭, 분할, 활성 세션이 연결된 모든 기기에서 동일하게 유지됩니다. 키보드 포커스는 기기마다 그대로 유지됩니다.", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "수신 주소", // Listen on
  "remote.listenAll": "모든 네트워크", // All networks
  "remote.listenLoopback": "이 컴퓨터만 (터널)", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip}(사용 불가)`, // ${ip} (not available)
  "remote.reachAll": "이 컴퓨터가 연결된 모든 네트워크에서 접속할 수 있습니다.", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `${addr}에서만 접속할 수 있습니다.`, // Reachable only at ${addr}.
  "remote.reachTunnel": "이 컴퓨터의 터널이나 프록시를 통해서만 접속할 수 있습니다(예: tailscale serve, ssh -L).", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "페어링 링크 주소", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "클라이언트가 터널을 통해 이 컴퓨터에 접속합니다. 클라이언트가 사용하는 호스트 이름 또는 IP를 입력하세요. 입력하지 않으면 페어링 링크가 127.0.0.1을 가리키며 ssh -L에서만 동작합니다.", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `“${value}”은(는) 올바른 수신 주소가 아닙니다. 모든 네트워크, 이 컴퓨터만, 또는 이 컴퓨터의 IPv4 주소를 선택하세요.`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `${ip} 주소는 이 컴퓨터에서 사용할 수 없습니다. 네트워크나 VPN에 연결하거나 다른 주소를 선택하세요. 원격 접속이 모든 네트워크로 대체되는 일은 없습니다.`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `“${value}”은(는) 올바른 페어링 링크 주소가 아닙니다. 스킴, 포트, 경로 없이 호스트 이름 또는 IPv4 주소를 입력하세요.`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "이 작업 공간에서 다른 버전의 서버가 실행 중입니다. 서버를 다시 시작하면 이 WSL 작업 공간의 모든 실행 중인 세션이 종료됩니다.",
  "connect.wslRestart": "서버를 다시 시작하고 연결",
  "connect.wsl": "WSL",
  "connect.wslTitle": "WSL에 연결",
  "connect.wslHint": "이 배포판의 기본 사용자로 별도의 Linux 작업 공간을 엽니다. 에이전트, 파일 및 기록은 WSL 내에서 관리됩니다.",
  "connect.wslUnsupported": "WSL 연결은 Windows 데스크톱 앱에서 사용할 수 있습니다.",
  "connect.wslEmpty": "WSL 배포판을 찾을 수 없습니다. 배포판을 설치하고 초기 설정을 완료한 후 새로 고치세요.",
  "connect.wslDistribution": "Linux 배포판",
  "connect.wslSelect": "배포판 선택",
  "connect.wslMissing": "이 배포판은 더 이상 사용할 수 없습니다. 다른 배포판을 선택하세요.",
  "connect.wslSetup": "연결 시 필요한 경우 해당 버전의 VelaTerm 서버를 WSL에 다운로드하고 시작합니다. SSH 설정은 필요하지 않습니다.",
  "conn.wslReconnecting": "WSL 작업 공간에 다시 연결하는 중…",
  "conn.wslDown": "WSL 작업 공간을 사용할 수 없습니다. ‘지금 다시 연결’을 선택하여 다시 시도하세요.",
  "connect.title": "원격 서버에 연결", // Connect to Remote Server
  "connect.pairingPlaceholder": "페어링 링크 붙여넣기", // Paste pairing link
  "connect.confirmConnect": "지문 확인 후 연결", // Fingerprint matches, connect
  "connect.desc":
    "원격 VelaTerm의 주소와 비밀번호를 입력하면 새 창에서 연결·조작합니다.", // Enter the address and password…
  "connect.addressPlaceholder": "IP 주소 (예: 192.168.1.100)", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "포트", // Port
  "connect.connecting": "연결 중…", // Connecting…
  "connect.connect": "연결", // Connect
  "connect.stop": "중지",
  "connect.stagePreparing": "서버 준비 중…",
  "connect.stageTransferring": "서버 전송 중…",
  "connect.stageStarting": "서버 시작 중…",
  "connect.sshFingerprintLabel": (kt: string) => `SSH 호스트 키 지문 (${kt})`,
  "connect.sshHostNew":
    "이 호스트에 처음 연결합니다. 계속하기 전에 지문을 확인하세요.",
  "connect.sshHostChanged":
    "⚠ 이 호스트의 키가 변경되었습니다. 서버 재설치이거나 중간자 공격일 수 있습니다. 확실한 경우에만 계속하세요.",
  "connect.urlCertChanged":
    "⚠ 이 서버의 인증서 지문이 마지막 확인 이후 변경되었습니다. 서버 재설치이거나 중간자 공격일 수 있습니다. 확실한 경우에만 계속하세요.",
  "connect.sshPasswordLabel": "SSH 비밀번호",
  "connect.sshPasswordPlaceholder": "계정 비밀번호",
  "connect.savedHosts": "최근 호스트",
  "connect.savedHostsAll": "최근 호스트 전체",
  "connect.showAllHosts": (n: number) => `모두 보기 (${n})`,
  "connect.forgetHost": "이 호스트 삭제",
  "connect.savedHasPassword": "비밀번호 저장됨",
  "connect.rememberPassword": "비밀번호 저장",
  "connect.showPassword": "비밀번호 표시",
  "connect.hidePassword": "비밀번호 숨기기",
  "connect.urlPasswordPlaceholder": "로그인 비밀번호",
  "connect.mirror": "원격 데스크톱 앱 미러링", // Mirror the remote desktop app
  "connect.mirrorHint":
    "탭, 분할, 활성 세션이 원격 컴퓨터의 데스크톱 앱과 동일하게 유지되며, 어느 쪽에서 변경해도 양쪽에 반영됩니다. 데스크톱 앱이 실행 중이 아니면 이 연결은 해당 데이터베이스를 직접 열고, 데이터베이스가 없으면 별도 데이터베이스를 사용합니다.", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb": "원격 데스크톱 앱의 데이터베이스 공유",
  "connect.shareDesktopDbHint":
    "원격 컴퓨터의 데스크톱 앱과 동일한 데이터베이스를 공유합니다(양쪽 버전을 동일하게 유지하는 것을 권장). 끄면 독립된 데이터베이스를 사용합니다.",

  // ── Sidebar ──
  "tree.newSession": "새 세션", // New Session
  "tree.newTerminalSession": "새 터미널", // New Terminal
  "tree.newBrowserPage": "새 브라우저 페이지", // New Browser Page
  "tree.newAgentSession": (agent) => `새 ${agent} 세션`, // New {agent} Session
  "tree.newAgentSessionGroup": "더 많은 에이전트 세션", // More Agent Session
  "tree.newAgentSessionCustom": "실행 인자 지정 후 생성…", // New with launch args…
  "tree.resumeSession": "세션 재개…", // Resume Session…
  "tree.newGroup": "새 그룹", // New Group
  "tree.newSubgroup": "새 하위 그룹", // New Subgroup
  "tree.newChildSession": "새 하위 세션", // New Child Session
  "tree.openSelected": "선택한 세션 열기", // Open Selected Sessions
  "tree.archiveSelected": "선택한 세션 보관", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) => `선택한 ${n}개 항목 보관`, // Archive {n} Selected Items
  "tree.moveSelected": "선택 항목 이동…", // Move Selected to…
  "tree.deleteSelected": (n) => `선택한 ${n}개 항목 삭제`, // Delete {n} Selected Items
  "tree.removeProject": "프로젝트 제거", // Remove Project
  "tree.deleteGroup": "그룹 삭제", // Delete Group
  "tree.deleteSession": "세션 삭제", // Delete Session
  "tree.projectRoot": "프로젝트 루트 (그룹 없음)", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name} (그룹 없음)`,
  "tree.moveToSession": "세션 아래로 이동 (하위로)", // Move under a session (as child)
  "tree.moveTo": "이동…", // Move to…
  "tree.openNewTab": "새 탭에서 열기", // Open in New Tab
  "tree.openInSplit": "분할 창에서 열기", // Open in Split
  "tree.openSplitRight": "오른쪽 분할에서 열기", // Open in Split Right
  "tree.openSplitDown": "아래쪽 분할에서 열기", // Open in Split Down
  "tree.openInFocusedPane": "활성 분할 창에서 열기", // Open in Focused Pane
  "tree.tileSelected": "선택한 세션 바둑판 배열", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "바둑판 배열 (최대 4개 세션)", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "세션 포크", // Fork Session
  "tree.exportSession": "세션 내보내기…", // Export Session…
  "sessionTitle.menu": "AI로 이름 변경…",
  "sessionTitle.rename": "AI로 이름 변경",
  "sessionTitle.confirmHint": "선택한 에이전트가 전체 대화를 읽고 새 제목을 생성하여 현재 세션 이름을 바꿉니다. 에이전트, 모델, 추론 강도를 검토한 후 확인하여 진행하세요.",
  "sessionTitle.invalidSelection": "모델 또는 추론 강도가 유효하지 않습니다. 선택한 설정을 검토한 후 다시 시도하세요.",
  "sessionTitle.agentUnavailable": "선택한 에이전트를 사용할 수 없습니다. 다른 에이전트를 선택하거나 설정을 확인하세요.",
  "sessionTitle.generating": "제목 생성 중…",
  "sessionTitle.unavailable": "이 세션에는 읽을 수 있는 대화가 없습니다.",
  "sessionTitle.noAgent": "지원되는 에이전트가 설치되어 있지 않습니다. 제목을 생성하려면 Claude, Codex, OpenCode, Pi, OMP 또는 Grok을 설치하세요.",
  "sessionTitle.busy": "이 세션의 제목을 이미 생성하고 있습니다.",
  "sessionTitle.tooLarge": "대화가 너무 길어 제목을 생성할 수 없습니다. 현재 제목은 유지됩니다.",
  "sessionTitle.timeout": "제목 생성 시간이 초과되었습니다. 다시 시도하세요.",
  "sessionTitle.invalid": "에이전트가 유효하지 않은 제목을 반환했습니다. 다시 시도하세요.",
  "sessionTitle.changed": "제목 생성 중에 세션이 변경되어 제목을 업데이트하지 않았습니다.",
  "sessionTitle.failed": "에이전트가 제목을 생성하지 못했습니다. 다시 시도하세요.",
  "sessionTitle.menuSelected": (n) => `선택한 세션 ${n}개 AI로 이름 변경…`,
  "sessionTitle.menuGroup": (n) => `그룹 내 세션 ${n}개 AI로 이름 변경…`,
  "sessionTitle.batchRename": "AI로 일괄 이름 변경",
  "sessionTitle.batchConfirmHint": "선택한 에이전트가 각 세션의 전체 대화를 읽고 새 제목을 생성하여 현재 세션 이름을 바꿉니다. 대상 세션과 설정을 검토한 후 확인하여 진행하세요.",
  "sessionTitle.batchSessions": (selected, total) => `세션 (${total}개 중 ${selected}개 선택)`,
  "sessionTitle.batchSelectAll": "모두 선택",
  "sessionTitle.batchDeselectAll": "선택 해제",
  "sessionTitle.batchSubmit": (n) => `세션 ${n}개 이름 변경`,
  "sessionTitle.batchProgress": (done, total) => `이름 변경 중 (${done}/${total})…`,
  "sessionTitle.batchQueued": "대기 중",
  "sessionTitle.batchCancelled": "취소됨",
  "sessionTitle.batchSummary": (renamed, failed) => `${renamed}개 완료, ${failed}개 실패했습니다.`,
  "sessionTitle.batchRetryFailed": (n) => `실패한 ${n}개 다시 시도`,
  "tree.sessionInfo": "세션 정보", // Session Info
  "tree.groupInfo": "그룹 정보", // Group Info
  "tree.collectionInfo": "컬렉션 정보", // Collection Info
  "tree.projectInfo": "프로젝트 정보", // Project Info
  "tree.codeAudit": "코드 감사", // Code audit
  "info.branch": "브랜치", // Branch
  "info.path": "경로", // Path
  "info.recentCommits": "최근 커밋", // Recent Commits
  "info.noCommits": "커밋 없음", // No commits
  "tree.killProcess": "프로세스 종료", // Kill Process
  "tree.killProcessSelected": (n: number) => `프로세스 ${n}개 종료`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `“${name}”의 프로세스를 종료하시겠습니까? 현재 작업이 중단됩니다. 저장된 대화 기록과 파일은 유지됩니다.`,
  "tree.killProcessConfirmMany": (n: number) => `실행 중인 세션 ${n}개의 프로세스를 종료하시겠습니까? 현재 작업이 중단됩니다. 저장된 대화 기록과 파일은 유지됩니다.`,
  "tree.confirmArchive": (count: number) => `${count ? "×" + count + " " : ""}보관?`,
  "tree.confirmDelete": (count: number) => `${count ? "×" + count + " " : ""}삭제?`,
  "tree.archiveFailed": "세션을 보관하지 못했습니다.",
  "tree.deleteFailed": "세션을 삭제하지 못했습니다.",
  "tree.chronological": "최근 활동순 세션 (대기 중 우선)",
  "tree.archiveSession": "세션 보관", // Archive Session
  "tree.archiveGroup": "그룹 보관", // Archive Group
  "tree.archiveCollection": "컬렉션 보관", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "임시", // scratch
  "tree.persistSession": "영구 세션으로 전환…", // Make Permanent Session…
  "tree.persistDoc": "디스크에 저장…", // Save to Disk…
  "tree.closeScratch": "초안 닫기", // Close Scratch
  "tree.importProject": "프로젝트 가져오기", // Import Project
  "tree.createProject": "프로젝트 만들기",
  "tree.dropFoldersHint": "폴더를 여기에 놓으면 프로젝트로 추가됩니다",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "새 컬렉션",
  "tree.convertToCollection": "컬렉션으로 변환",
  "tree.deleteCollection": "컬렉션 삭제",
  "collection.title": "새 컬렉션",
  "collection.name": "컬렉션 이름",
  "collection.namePlaceholder": "research",
  "collection.submit": "컬렉션 만들기",
  "collection.duplicateName": "같은 이름의 컬렉션이 이미 있습니다.",
  "collection.tag": "디렉터리 없음",
  "collection.deleteTitle": "컬렉션 삭제",
  "collection.deleteBody": (name) =>
    `컬렉션 "${name}"을(를) 삭제할까요? 포함된 프로젝트는 모든 내용을 유지한 채 최상위로 이동합니다. 컬렉션에 직접 속한 그룹과 보관되지 않은 세션은 삭제되며, 보관된 세션은 유지됩니다.`,
  "collection.projectCount": (count) => `프로젝트 ${count}개`, // {count} projects
  "collection.renameTitle": "컬렉션 이름 바꾸기",
  "collection.convertTitle": "컬렉션으로 변환",
  "collection.convertDesc": "이 그룹을 컬렉션으로 변환하면 하위에 프로젝트와 하위 그룹을 배치할 수 있습니다. 기존 세션과 하위 그룹은 그대로 유지됩니다.",
  "collection.convertSubmit": "변환",
  "collection.moveTo": "컬렉션으로 이동",
  "collection.none": "최상위",
  "collection.setWorkingDir": "작업 디렉터리 설정…",
  "collection.setWorkingDirTitle": "컬렉션 작업 디렉터리",
  "collection.workingDir": "작업 디렉터리",
  "collection.workingDirOptional": "작업 디렉터리(선택 사항)",
  "collection.workingDirPlaceholder": "비워 두면 기본 디렉터리 없음",
  "collection.workingDirDesc": "이 컬렉션에서 새로 만드는 세션은 이 디렉터리에서 시작됩니다. 자체 디렉터리가 없는 하위 컬렉션은 상위 컬렉션의 경로를 상속합니다.",
  "collection.workingDirHint": "비워 두면 디렉터리를 연결하지 않으며, 세션은 홈 디렉터리에서 시작됩니다.",
  "collection.workingDirInheritHint": (parentName, path) =>
    `비워 두면 “${parentName}”(${path})의 경로를 상속합니다.`,
  "collection.inheritedFrom": (parentName) => `${parentName}에서 상속`,
  "group.setProject": "프로젝트 설정…",
  "group.setProjectTitle": "그룹 프로젝트",
  "group.project": "프로젝트",
  "group.projectNone": "없음",
  "group.projectDesc":
    "이 그룹과 자체 프로젝트가 없는 하위 그룹에서 새로 만드는 세션은 프로젝트 폴더에서 시작되며 해당 프로젝트의 작업으로 간주됩니다.",
  "group.projectInherit": (groupName, projectName) => `“${groupName}”에서 상속 (${projectName})`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName} (${groupName}에서 상속)`,
  "collection.clearWorkingDir": "지우기",
  "tree.cloneProject": "Git에서 클론", // Clone from Git
  "createProject.title": "프로젝트 만들기",
  "createProject.name": "프로젝트 이름",
  "createProject.namePlaceholder": "내-프로젝트",
  "createProject.choose": "선택…",
  "createProject.invalidName": "/ 또는 \\가 없는 단일 폴더 이름을 입력하세요.",
  "createProject.creating": "만드는 중…",
  "createProject.submit": "프로젝트 만들기",
  "clone.title": "Git 저장소 클론", // Clone Git Repository
  "clone.url": "저장소 URL", // Repository URL
  "clone.urlPlaceholder": "https://… 또는 git@…",
  "clone.branch": "브랜치(선택)", // Branch (optional)
  "clone.branchPlaceholder": "비우면 기본 브랜치", // Default branch if empty
  "clone.folder": "폴더 이름", // Folder name
  "clone.folderPlaceholder": "URL에서 자동", // Auto from URL
  "clone.cloning": "클론 중…", // Cloning…
  "clone.cancelling": "취소 중…",
  "clone.stageStarting": "Git 시작 중…",
  "clone.stageConnecting": "저장소에 연결 중…",
  "clone.stagePreparing": "객체 준비 중…",
  "clone.stageReceiving": "객체 수신 중…",
  "clone.stageResolving": "델타 확인 중…",
  "clone.stageCheckout": "파일 체크아웃 중…",
  "clone.stageFinalizing": "마무리 중…",
  "clone.stageImporting": "프로젝트 가져오는 중…",
  "clone.elapsed": (seconds: number) => `${seconds}초 경과`,
  "clone.slowHint":
    "30초 동안 진행되지 않았습니다. 원격 컴퓨터의 네트워크 또는 프록시를 확인하거나 취소 후 다시 시도하세요.",
  "clone.submit": "클론", // Clone
  "tree.archivedSessions": "보관된 세션", // Archived Sessions
  "tree.searchPlaceholder": "세션 / 그룹 검색…", // Search sessions / groups…
  "tree.clearSearch": "검색 지우기", // Clear search
  "tree.filterWorking": "작업 중", // Working
  "tree.filterAsking": "처리 대기", // Pending
  "tree.filterWaiting": "확인함", // Viewed
  "tree.filterBackground": "백그라운드 실행 중", // Tasks running
  "tree.filterStatus": "상태로 필터", // Filter by status
  "tree.refreshStatusFilter": "상태 필터 새로 고침",
  "tree.refreshStatusMatch": "상태 새로 고침",
  "tree.setStatus": "상태 설정", // Set Status
  "tree.muteSession": "음소거", // Mute
  "tree.unmuteSession": "음소거 해제", // Unmute
  "tree.mutedHint": "음소거됨 · 처리 대기 상태가 되지 않음", // Muted · never enters Pending
  "tree.filterStatusSection": "상태", // Status
  "tree.filterMarkSection": "표시", // Mark
  "tree.sortSection": "정렬", // Order
  "tree.sortByActivity": "활동순으로 정렬", // Sort by activity
  "tree.newSessionsAtTop": "새 세션을 맨 위에 추가",
  "tree.limitSidebarSessions": "세션을 5개로 제한",
  "tree.showMoreSessions": "더 보기",
  "tree.sortByActivityHint": "최근에 활동한 프로젝트와 세션을 상단에 유지합니다. 끄면 수동 정렬 순서로 복원됩니다.", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "기본",
  "tree.viewUntitled": "이름 없는 보기",
  "tree.viewDefaultName": (n) => `보기 ${n}`,
  "tree.viewPrimary": "기본 보기",
  "tree.viewManage": "보기 관리",
  "tree.viewSetPrimary": "기본 보기로 설정",
  "tree.viewRename": "보기 이름 변경",
  "tree.viewName": "보기 이름",
  "tree.viewDelete": "보기 삭제",
  "tree.viewDeletePrimary": "기본 보기는 삭제할 수 없습니다",
  "tree.viewDeleteTitle": "트리 보기 삭제",
  "tree.viewDeleteConfirm": (name) =>
    `“${name}” 보기를 삭제하시겠습니까? 저장된 검색 및 필터만 제거되며 프로젝트와 세션에는 영향을 주지 않습니다.`,
  "tree.viewSplitRight": "트리 보기를 오른쪽으로 분할",
  "tree.viewSplitDown": "트리 보기를 아래로 분할",
  "tree.viewAdd": "현재 트리 보기를 새 탭으로 복사",
  "tree.viewCount": (n) => `트리 보기 ${n}개`,
  "mark.menu": "표시", // Mark
  "mark.urgent": "긴급", // Urgent
  "mark.important": "중요", // Important
  "mark.bug": "버그", // Bug
  "mark.done": "완료", // Done
  "mark.wip": "진행 중", // In progress
  "mark.pinned": "고정", // Pinned
  "mark.idea": "아이디어", // Idea
  "mark.caution": "주의", // Caution
  "tree.clearAllNotifications": "모든 알림 배지 지우기 (세션 점과 Dock 배지)", // Clear all notification badges…
  "tree.noProjectsPre": "아직 프로젝트가 없습니다. 폴더 아이콘을 누르거나 ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": " 로 디렉터리를 가져오세요.", // to import a directory.
  "tree.openProject": "프로젝트 열기", // Open Project
  "tree.noAttention": "상태 필터와 일치하는 세션이 없습니다", // No sessions match the status filter
  "tree.noMatch": "일치 항목 없음", // No matches
  "tree.otherProjects": "기타 프로젝트", // Other projects

  // Dialog fields
  "tree.groupName": "그룹 이름", // Group name
  "tree.sessionNameAuto": "세션 이름 (비우면 자동 명명)", // Session name (leave empty to auto-name)
  "tree.editSession": "세션 편집", // Edit Session
  "tree.sessionName": "세션 이름", // Session name
  "tree.shellLabel": "셸 (비우면 시스템 기본값)", // Shell (leave empty for system default)
  "tree.shellMenu": "셸", // Shell
  "tree.downloadFullGitbash": "전체 Git Bash 다운로드",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "전체 Git Bash 다운로드 중…",
  "gitbash.extracting": "전체 Git Bash 압축 푸는 중…",
  "gitbash.done": "전체 Git Bash가 준비되었습니다.",
  "gitbash.failed": "Git Bash 다운로드 실패",
  "tree.shellSystemDefault": "시스템 기본값", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name} (기본값)`,
  "form.customOption": "사용자 지정…", // Custom…
  "tree.cwdLabel": "작업 디렉터리 (비우면 프로젝트 루트)", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "시작 명령 (선택)", // Startup command (optional)
  "tree.engineLabel": "표시 방식",
  "tree.engineTui": "터미널 보기",
  "tree.engineChat": "대화 보기",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "에이전트의 터미널 화면을 그대로 실행합니다.",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "메시지와 도구 카드로 표시하며, 권한 요청은 화면에서 응답합니다.",
  "tree.agentArgsLabel": "실행 인자 (선택)", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "작업 디렉터리",
  "tree.workingDirPlaceholder": "비워 두면 기본 디렉터리",
  "preset.savedTitle": "저장된 프리셋",
  "preset.empty": "저장된 프리셋이 없습니다.",
  "preset.deleteHint": "프리셋을 삭제해도 기존 세션은 삭제되지 않습니다.",
  "preset.deleteNamed": (name: string) => `프리셋 “${name}” 삭제`,
  "preset.deleteConfirm": (name: string) => `프리셋 “${name}”을 삭제하시겠습니까?`,
  "preset.execPathLabel": "실행 파일(선택)",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "비워 두면 에이전트에 설정된 명령을 사용합니다. 지정하면 이 세션만 호환 대체 프로그램으로 실행됩니다.",
  "preset.saveLabel": "프리셋으로 저장",
  "preset.namePlaceholder": "프리셋 이름",
  "preset.iconChoose": "아이콘 선택",
  "preset.iconClear": "제거",
  "preset.iconHint":
    "정사각형 이미지가 가장 좋습니다. 나머지는 잘라서 64x64로 축소합니다.",
  "tree.permissionSkipLabel": "모든 권한 확인 건너뛰기", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "시작 시 이 에이전트의 우회 플래그를 추가합니다(예: Claude의 --dangerously-skip-permissions, Codex는 샌드박스도 비활성화). 시작할 때마다 적용되므로 주의해서 사용하세요.",
  "tree.permissionUnsupported":
    "OpenCode는 설정 파일로 권한을 제어하며 해당 시작 플래그가 없어 이 옵션은 적용되지 않습니다.",
  "tree.permissionUnsupportedPi":
    "Pi는 설계상 권한 확인 프롬프트 없이 도구를 실행하므로 이 옵션은 적용되지 않습니다.",

  // 새 에이전트 세션 대화상자
  "newAgent.desc":
    "세션 이름과 사용자 지정 실행 인자(agent 명령에 전달, 예: --model opus)는 선택 사항입니다. 둘 다 비워 두고 Enter를 누르면 평소처럼 시작합니다.", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "일괄 삭제", // Batch Delete
  "tree.deleteProjectTitle": "프로젝트 삭제", // Delete Project
  "tree.deleteGroupTitle": "그룹 삭제", // Delete Group
  "tree.deleteSessionTitle": "세션 삭제", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `선택한 ${n}개 항목을 삭제합니다 (프로젝트/그룹은 하위 그룹과 세션도 함께 삭제됩니다). 되돌릴 수 없습니다.`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `프로젝트 "${name}"을(를) 삭제할까요? 하위 그룹과 세션도 모두 삭제됩니다. 되돌릴 수 없습니다.`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `그룹 "${name}"을(를) 삭제할까요? 하위 그룹과 세션도 모두 삭제됩니다. 되돌릴 수 없습니다.`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `세션 "${name}" (및 모든 하위 세션)을 삭제할까요? 되돌릴 수 없습니다.`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "이름", // Name
  "info.type": "종류", // Type
  "info.status": "상태", // Status
  "info.notYetCaptured": "아직 생성되지 않음 (첫 실행 후 캡처)", // Not yet generated (captured after first run)
  "info.sessionId": "세션 ID", // Session ID
  "info.projectId": "프로젝트 ID", // Project ID
  "info.cwd": "작업 디렉터리", // Working dir
  "info.initCmd": "시작 명령", // Startup cmd
  "info.agentArgs": "실행 인자", // Launch args
  "info.launchCmd": "전체 실행 명령", // Full launch command
  "info.permission": "권한", // Permission
  "info.permissionSkip": "모든 확인 건너뛰기", // Skip all confirmations
  "info.parentSessionId": "부모 세션 ID", // Parent ID
  "info.termTitle": "터미널 제목", // Terminal title
  "info.notifications": "알림", // Notifications
  "info.muted": "음소거됨 (처리 대기 상태가 되지 않음)", // Muted (never enters Pending)
  "info.createdAt": "생성 시각", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `검색 결과 ${count}개`,
  "importSessions.selected": ({ count }: { count: number }) => `${count}개 선택됨`,
  "importSessions.clearSelection": "선택 해제",
  "importSessions.clearFilters": "필터 지우기",
  "importSessions.agentFilter": "에이전트별 필터",
  "importSessions.allAgents": "모든 에이전트",
  "importSessions.noHistory": "이 프로젝트 디렉터리에 세션 기록이 없습니다.",
  "importSessions.title": "세션 가져오기",
  "importSessions.description": "작업 디렉터리가 이 프로젝트와 일치하는 기존 Codex, Claude, OpenCode, Pi, OMP, ZCode, DeepSeek, Kiro 세션을 찾습니다. 세션을 선택하여 프로젝트에 추가한 후 열면 대화를 이어갈 수 있습니다. 현재 Kiro 기록은 텍스트로만 구성된 경우에만 볼 수 있습니다.",
  "importSessions.search": "제목, 에이전트 또는 세션 ID로 검색",
  "importSessions.empty": "일치하는 세션이 없습니다.",
  "importSessions.imported": "이미 가져옴",
  "importSessions.confirm": ({ count }: { count: number }) => `가져오기 (${count})`,
  "importSessions.success": ({ count }: { count: number }) => `프로젝트에 세션 ${count}개를 추가했습니다.`,
  "resume.title": "세션 재개", // Resume Session
  "resume.desc":
    "에이전트 종류를 고르고 해당 에이전트 자체의 session id를 입력하세요. 열면 원래 대화를 이어갑니다.", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "에이전트 종류", // Agent type
  "resume.sessionIdPlaceholder": "대화 session id", // Conversation session id
  "resume.confirm": "재개하고 열기", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "새 worktree 세션…", // New Worktree Session…
  "worktree.worktreeNameLabel": "worktree 이름", // Worktree name
  "worktree.worktreeNameHint":
    "worktree 디렉터리 이름과 브랜치 이름으로 사용됩니다.", // Used as the worktree directory and branch name.
  "worktree.createFailed": "worktree 생성 실패", // Couldn't create the worktree
  "worktree.noRepoRoot":
    "이 프로젝트에는 사용할 수 있는 git 저장소 경로가 없습니다.", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "사용 안 함", // None
  "worktreeSel.modeNew": "새로 만들기", // New
  "worktreeSel.modeExisting": "기존 선택", // Existing
  "worktreeSel.loading": "worktree 불러오는 중…", // Loading worktrees…
  "worktreeSel.empty": "이 저장소에 기존 worktree가 없습니다.", // No existing worktrees in this repository.
  "worktreeSel.loadFailed":
    "worktree 목록을 가져올 수 없습니다 (git 저장소가 아닌가요?).", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint":
    "이 그룹에서 만든 세션은 기본적으로 이 worktree를 사용합니다.", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "그룹을 Worktree로 이동",
  "worktree.moveGroupHint":
    "이제부터 이 그룹에서 만드는 세션은 이 worktree를 사용합니다. 기존 세션은 현재 디렉터리를 유지합니다.",

  // ── Archive panel ──
  "archive.title": "보관된 세션", // Archived Sessions
  "archive.empty1": "보관된 세션이 없습니다.", // No archived sessions.
  "archive.empty2":
    '사이드바의 세션에서 우클릭 후 "세션 보관"을 누르면 여기에 들어옵니다.', // Right-click a session in the sidebar…
  "archive.restore": "일반 세션으로 복원", // Restore to normal session
  "archive.export": "전체 컨텍스트를 Markdown으로 내보내기", // Export full context as Markdown
  "archive.deleteForever": "영구 삭제 (녹화 포함)", // Delete permanently (with recording)
  "archive.pickOne": "왼쪽에서 보관된 세션을 선택해 대화 기록을 확인하세요", // Select an archived session on the left…
  "archive.recordingEnd": "--- 녹화 끝 ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) => `녹화 읽기 실패: ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "녹화에서 검색…", // Search in recording…
  "archive.searchTranscript": "대화 내용 검색…", // Search transcript…
  "archive.searchPlaceholder": "보관 내용 검색…", // Search archived content…
  "archive.msgCountAll": (n) => `${n}개`, // {n} messages
  "archive.msgCountFiltered": (shown, total) => `${shown} / ${total}개`, // {shown} / {total} messages
  "archive.you": "나", // You
  "archive.toolsUsed": (tools) => `도구: ${tools}`, // Tools: {tools}
  "archive.noMatch": "일치하는 메시지가 없습니다", // No matching messages
  "archive.emptyTranscript": "대화 기록이 비어 있습니다", // Transcript is empty
  "archive.loadingTranscript": "대화 기록 불러오는 중…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "세션, 내용 및 지식 검색…",
  "search.inLocationPlaceholder": (name) => `${name}에서 검색…`, // Search in {name}…
  "search.allLocations": "모든 프로젝트 및 컬렉션", // All projects & collections
  "search.filterLocation": "프로젝트 또는 컬렉션으로 필터", // Filter by project or collection
  "search.hint":
    "세션 내용을 검색합니다. 보관된 세션은 기본적으로 제외되며 '보관 세션 포함'을 선택하면 추가됩니다.", // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "보관 세션 포함", // Include archived
  "search.includeArchivedHint": "보관된 세션도 검색에 포함 (기본은 꺼짐)", // Also search archived sessions (off by default)
  "search.searching": "검색 중…", // Searching…
  "search.progress": (sessions, bytes) => `검색 중… 세션 ${sessions}개 확인 · ${bytes} 읽음`,
  "search.noResults": "일치하는 항목이 없습니다", // No matches found
  "search.sessionCount": (n) => `세션 ${n}개`, // n sessions
  "search.matchCount": (n) => `일치 ${n}건`, // n matches
  "search.pickSession": "왼쪽에서 세션을 선택하면 일치 항목이 표시됩니다", // Select a session on the left to see its matches
  "search.openSession": "세션 열기", // Open session
  "search.backToResults": "결과로 돌아가기", // Back to results
  "search.archivedBadge": "보관됨", // Archived
  "search.summary": (m, s) => `일치 ${m}건 · 세션 ${s}개`, // X matches · N sessions
  "search.pending": (n) => `세션 ${n}개를 아직 인덱싱하는 중이므로 결과가 완전하지 않을 수 있습니다.`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `${n} / ${total}`, // N of M
  "search.roleTerminal": "터미널", // Terminal
  "search.collapseGroup": "접기", // Collapse
  "search.expandGroup": "펼치기", // Expand
  "search.cappedNote": (l, total) => `${total}건 중 ${l}건 이동 가능`, // L of total locatable
  "search.resultCount": (n) => `${n}개의 결과`,
  "search.scopeAll": "전체",
  "search.scopeSessions": "세션",
  "search.scopeContent": "내용",
  "search.scopeKnowledge": "지식",
  "search.sectionAttention": "확인 필요",
  "search.sectionRecent": "열림 및 최근",
  "search.sectionSessions": "세션",
  "search.sectionContent": "세션 내용",
  "search.sectionKnowledge": "지식 베이스",
  "search.sectionNotes": "노트",
  "search.sectionMemories": "세션 지식",
  "search.recentQueries": "최근 검색",
  "search.clearRecent": "지우기",
  "search.clearInput": "검색 지우기",
  "search.viewAll": (n) => `전체 ${n}개 보기`,
  "search.filterAgent": "유형별 필터",
  "search.allAgents": "모든 유형",
  "search.badgeOpen": "열림",
  "search.badgeAttention": "확인",
  "search.openInArchive": "보관함에서 열기",
  "search.openEntry": "항목 열기",
  "search.openNote": "노트 열기",
  "search.keyNavigate": "이동",
  "search.keyOpen": "열기",
  "search.keyScope": "범위",
  "search.keyClose": "닫기",
  "search.emptyLandingTitle": "작업 공간 어디로든 빠르게 이동",
  "search.emptyLandingDesc":
    "이름이나 경로로 세션을 찾고, 전체 대화 및 터미널 기록을 검색하거나 지식 베이스 노트를 조회할 수 있습니다.",
  "search.sectionAllSessions": "전체 세션",
  "search.emptyContentTitle": "세션 내용 검색",
  "search.emptyContentDesc": "검색어를 입력해 전체 대화 기록과 터미널 출력을 검색하세요.",
  "search.emptyKnowledgeTitle": "지식 항목이나 노트가 아직 없습니다",
  "search.emptyKnowledgeDesc": "세션 지식 항목이나 로컬 Markdown 노트를 만들면 여기에 표시됩니다.",
  "search.emptyKnowledge": "세션 지식 항목과 로컬 노트를 검색하려면 검색어를 입력하세요.",
  "search.noKnowledgeResults": "일치하는 지식 항목이나 노트가 없습니다.",
  "search.lineLabel": (line) => `${line}번째 줄`,

  // ── Center pane ──
  "center.noSession": "세션 없음", // No session
  "center.createTerminal": "터미널 만들기", // Create Terminal
  "center.startTitle": "세션 시작", // Start a session
  "center.startHint": "사이드바에서 세션을 선택하거나 새로 시작하세요.", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "저장되지 않은 변경", // Unsaved changes
  "tab.newTerminal": "새 터미널", // New terminal
  "tab.listTabs": "열린 탭 목록",
  "tab.filterPlaceholder": "열린 탭 필터링…",
  "tab.noMatchingTabs": "일치하는 탭이 없습니다",
  "tab.newDocument": "새 문서", // New document
  "tab.bgTitle": (n) => `백그라운드 유지 탭: ${n}개 (프로세스 실행 중)`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `백그라운드 ${n}`, // Background {n}
  "tab.scratchFallback": "(임시 터미널)", // (scratch terminal)
  "tab.killBgTab": "이 백그라운드 탭 종료 (프로세스도 종료됩니다)", // Kill this background tab…
  "tab.newBrowserTab": "새 탭", // New Tab
  "tab.refreshFile": "파일 새로고침", // Refresh File
  "tab.closeOthers": "다른 탭 닫기", // Close Other Tabs
  "tab.closeRight": "오른쪽 탭 닫기", // Close Tabs to the Right
  "tab.closeAll": "모든 탭 닫기", // Close All Tabs
  "tab.sendToBackground": "백그라운드로 전환", // Send to Background

  // ── 내장 브라우저 ──
  "browser.back": "뒤로", // Back
  "browser.forward": "앞으로", // Forward
  "browser.reload": "새로고침", // Reload
  "browser.desktopOnly": "브라우저 탭은 데스크톱 앱에서만 열립니다.", // Browser tabs open in the desktop app only.
  "browser.stop": "로드 중지", // Stop loading
  "browser.openExternal": "시스템 브라우저에서 열기", // Open in system browser
  "browser.addressPlaceholder": "URL 또는 검색어 입력", // Enter URL or search terms
  "browser.quickAccess": "빠른 실행", // Quick access
  "browser.loading": "로드 중…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "VelaTerm을 종료할까요?", // Quit VelaTerm?
  "quit.closeWindowTitle": "메인 창을 닫을까요?", // Close the main window?
  "quit.body": "실행 중인 터미널과 에이전트 세션이 모두 중지됩니다.", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "열려 있는 원격 창도 함께 닫힙니다.", // Open remote windows will also be closed.
  "quit.saveWorkspace": "작업 공간 저장", // Save workspace
  "quit.saveWorkspaceHint":
    "다음에 같은 탭과 분할을 복원합니다. 터미널은 복원되지만 다시 실행되지는 않습니다.", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "종료", // Quit
  "dormant.body":
    "저장된 작업 공간에서 복원했습니다. 아직 실행 중인 프로세스가 없습니다.", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "시작", // Start
  "overlimit.title": (max) =>
    `백그라운드 유지가 한도를 초과했습니다 (최대 ${max}개)`, // Background keep-alive over limit ({max})
  "overlimit.body":
    "All background tabs are working or awaiting your reply. Choose one to end:", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "End Selected", // End Selected
  "overlimit.keep": "Keep for Now", // Keep for Now
  "overlimit.earliest": "earliest", // earliest
  "overlimit.statusWorking": "working", // working
  "overlimit.statusAsking": "awaiting reply", // awaiting reply
  "overlimit.statusWaiting": "waiting", // waiting

  // ── Terminal pane ──
  "term.paste": "붙여넣기", // Paste
  "term.pasteUseShortcut": "붙여넣기 (⌘V를 누르세요)", // Paste (press ⌘V)
  "term.selectAll": "모두 선택", // Select All
  "term.autoCopied": (n: number) => `${n}자 자동 복사됨 · ⌘V 붙여넣기`,
  "term.clear": "화면 지우기", // Clear
  "term.searchMenu": "검색…", // Search…  ⌘F
  "term.splitRight": "오른쪽 분할", // Split right (⌘D)
  "term.splitDown": "아래 분할", // Split down (⌘⇧D)
  "term.closePane": "분할 닫기", // Close split
  "term.redraw": "다시 그리기", // Redraw
  "pane.chatFontSettings": "대화 글꼴 설정", // Conversation font settings
  "pane.termFontSettings": "터미널 글꼴 설정", // Terminal font settings
  "term.mirrorTooltip":
    "미러 표시 중 (크기는 다른 클라이언트가 제어). 클릭하면 PTY를 이 창 크기에 맞춥니다", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) => `⤢ 미러${dims} · 클릭해 이 창에 맞춤`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) => `⤢ 미러${dims} · 이 창에 맞춤`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `이미지 업로드 실패 ${n}건${lastError ? `: ${lastError}` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "클립보드에서 이미지를 읽지 못했습니다. 이미지를 다시 복사한 뒤 재시도하세요.",
  "term.starting": (agent) => `${agent} 시작 중…`, // Starting {agent}…
  "term.startFailed": (err) => `시작 실패: ${err}`, // Failed to start: {err}

  // ── agent 설치 안내 카드 ──
  "agentVersion.label": "에이전트 버전",
  "agentVersion.loading": "버전 확인 중…",
  "agentVersion.unavailable": "버전을 확인할 수 없습니다",
  "agentVersion.running": (version) => `실행 중인 버전: ${version}`,
  "agentVersion.installed": (version) => `설치된 버전: ${version}`,
  "agentVersion.update": (version) => `업데이트 가능: v${version}`,
  "agentVersion.upgrade": (version) => `버전 ${version}이(가) 출시되었습니다. 공식 업데이트 안내를 확인하세요.`,
  "agentVersion.checkFailed": "업데이트를 확인할 수 없습니다.",
  "agentVersion.upgradeAction": (version) => `버전 ${version}이(가) 출시되었습니다. 클릭하면 업데이트합니다.`,
  "agentUpdate.title": (label) => `${label} 업데이트`,
  "agentUpdate.commandHint": "VelaTerm이 에이전트에 포함된 업데이트 명령을 실행합니다:",
  "agentUpdate.confirm": "업데이트",
  "agentUpdate.docs": "공식 안내",
  "agentUpdate.running": "업데이트하는 중…",
  "agentUpdate.background": "이 창을 닫아도 업데이트는 계속 진행됩니다.",
  "agentUpdate.waiting": "출력을 기다리는 중…",
  "agentUpdate.succeeded": (label, version) => `${label}이(가) v${version}(으)로 업데이트되었습니다.`,
  "agentUpdate.unchanged": (version) => `명령은 끝났지만 설치된 버전은 여전히 v${version}입니다. 위의 출력을 확인하세요.`,
  "agentUpdate.finished": "업데이트 명령이 끝났습니다. 위의 출력을 확인하세요.",
  "agentUpdate.failed": "업데이트를 완료하지 못했습니다. 위의 출력을 확인하거나 명령을 복사해 터미널에서 실행하세요.",
  "agentUpdate.broken": (label) => `업데이트 후 ${label}이(가) 시작되지 않아 업데이트가 완료되지 않았습니다. 위의 출력을 확인하거나 ${label}을(를) 다시 설치하세요.`,
  "agentUpdate.timedOut": "업데이트가 15분을 넘겨 중단되었습니다. 명령을 복사해 터미널에서 실행하세요.",
  "agentUpdate.restartHint": "이 대화는 아직 이전 버전으로 실행 중입니다. 에이전트를 재시작하면 새 버전으로 전환됩니다. 대화 내용은 유지되며, 다음 메시지를 보낼 때 새 버전이 시작됩니다.",
  "agentUpdate.restart": "에이전트 재시작",
  "agentUpdate.startFailed": "업데이트를 시작할 수 없습니다. 다시 시도하세요.",
  "agentInstall.title": (label) => `${label}이(가) 설치되어 있지 않습니다`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `VelaTerm이 PATH에서 ${label}을(를) 찾지 못했습니다. 설치하면 이 세션을 시작할 수 있습니다.`, // couldn't find {label} on PATH
  "agentInstall.install": "지금 설치", // Install now
  "agentInstall.retry": "다시 시작", // Retry launch
  "agentInstall.dismiss": "직접 설치", // I'll do it myself
  "agentInstall.docs": "설치 문서", // Install docs
  "agentInstall.needsNode": "Node.js / npm 필요", // Requires Node.js / npm
  "agentInstall.runInTerminal": "터미널에서 다음 명령을 실행해 설치한 다음 메시지를 다시 보내세요.",
  "agentInstall.installing": "설치 중…", // Installing…
  "agentInstall.installingDesc": "다운로드하여 설치하는 중입니다. 몇 분 정도 걸릴 수 있습니다.", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "설치를 완료하지 못했습니다. 터미널에서 다음 명령을 실행해 원인을 확인한 다음 메시지를 다시 보내세요.", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "설치 후:", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `${label} 실행 파일 경로를 설정에 저장했습니다:`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) => `${label} 설치 완료`, // {label} is installed
  "agentInstall.doneDesc": "이 세션을 재시작하면 바로 사용할 수 있습니다.", // Relaunch this session to start using it.
  "agentInstall.restartNow": "지금 재시작", // Relaunch now
  "agentInstall.later": "나중에", // Later
  "agentInstall.pathLabel": "실행 파일 경로", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "PATH 외의 위치에 이미 설치했다면 실행 파일의 전체 경로를 입력합니다.", // Already installed outside PATH?
  "agentInstall.pathSave": "이 경로 사용", // Use this path
  "agentInstall.pathBrowse": "찾아보기…", // Browse…
  "agentInstall.openTerminal": "터미널에서 설치",
  "agentInstall.cancelling": "취소 중…",
  "agentInstall.phaseDownload": "다운로드",
  "agentInstall.phaseExtract": "압축 해제",
  "agentInstall.phaseVerify": "검증",
  "agentInstall.phaseRemove": "제거 중…",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} MB`,
  "agentInstall.progressDownloaded": (done: string) => `${done} MB 다운로드됨`,
  "agentInstall.notInstalledBadge": "미설치",
  "agentInstall.statusInstalled": "설치됨",
  "agentInstall.statusManaged": "VelaTerm에서 설치됨",
  "agentInstall.statusCustom": "사용자 지정 경로",
  "agentInstall.statusBroken": "시작할 수 없음",
  "agentInstall.reinstall": "다시 설치",
  "agentInstall.removeManaged": "제거",
  "agentInstall.managedReadyDesc": (label: string) =>
    `VelaTerm이 ${label} 다운로드 및 검증을 완료했습니다. 이 세션을 재시작하면 바로 사용할 수 있습니다.`,
  "agentInstall.errNetwork":
    "설치 패키지를 다운로드하지 못했습니다. 네트워크 연결을 확인한 후 다시 시도하세요.",
  "agentInstall.errChecksum":
    "다운로드한 패키지의 무결성 검증에 실패했습니다. 다시 시도하세요.",
  "agentInstall.errCorrupt":
    "다운로드한 설치 패키지의 압축을 풀 수 없습니다. 다시 시도하세요.",
  "agentInstall.errBroken":
    "설치는 끝났지만 실행 파일을 시작할 수 없습니다. 다시 설치하거나 공식 문서를 확인하세요.",
  "agentInstall.errNodeMissing":
    "이 에이전트를 설치하려면 Node.js와 npm이 필요합니다. 먼저 Node.js를 설치한 후 다시 시도하세요.",
  "agentInstall.errIo":
    "설치 파일을 디스크에 기록하지 못했습니다. 남은 공간과 권한을 확인하세요.",
  "agentInstall.errFailed":
    "설치를 완료하지 못했습니다. 다시 시도하거나 아래 명령을 터미널에서 실행하세요.",
  "agentInstall.errUnsupported":
    "현재 시스템에서는 이 에이전트의 자동 설치를 지원하지 않습니다.",
  "agentInstall.errBusy":
    "이 에이전트의 다른 설치 작업이 아직 마무리되는 중입니다. 잠시 후 다시 시도하세요.",
  "agentInstall.errRemoveFailed":
    "설치된 파일을 제거하지 못했습니다. 실행 중인 세션을 닫고 다시 시도하세요.",
  "agentInstall.errInUse": (label: string) =>
    `이 설치본을 제거하기 전에 실행 중인 ${label} 세션을 닫으세요.`,
  "agentInstall.errDiskFull": (mb: string) =>
    `디스크 여유 공간이 부족합니다(최소 ${mb} MB 필요). 공간을 확보한 뒤 다시 시도하세요.`,
  "agentInstall.outdatedTitle": (label: string) => `${label} 업데이트가 필요합니다`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `설치된 ${label}(v${current}) 버전이 대화 보기에 필요한 최소 지원 버전(v${minimum})보다 낮습니다.`,
  "agentInstall.updateNow": "지금 업데이트",
  "agentInstall.updateAvailable": "업데이트",
  "agentInstall.statusOutdated": "업데이트 필요",
  "agentInstall.catalogInstalled": (count: number) => `설치됨 (${count})`,
  "agentInstall.catalogAvailable": (count: number) => `설치 가능 (${count})`,
  "agentInstall.catalogRefresh": "새로 고침",
  "agentInstall.catalogRefreshing": "새로 고치는 중…",
  "agentInstall.catalogConfigure": "설정",
  "agentInstall.catalogHideConfig": "완료",
  "agentInstall.autoUpdateLabel": "VelaTerm이 설치한 에이전트 자동 업데이트",
  "agentInstall.autoUpdateHint":
    "VelaTerm 관리 에이전트를 사용할 때 실행 중인 세션을 방해하지 않고 백그라운드에서 새 버전을 조용히 다운로드합니다.",
  "search.placeholder": "터미널에서 검색", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "위지윅", // WYSIWYG
  "doc.visual": "비주얼",
  "doc.source": "소스",
  "doc.compare": "비교",
  "doc.editorLoadFailed": "Markdown 편집기를 불러오지 못했습니다.",
  "doc.imageOnly": "여기에는 이미지 파일만 삽입할 수 있습니다.",
  "doc.searchPlaceholder": "찾기", // Find
  "doc.searchReplacePlaceholder": "바꾸기", // Replace
  "doc.searchReplace": "바꾸기", // Replace
  "doc.searchReplaceAll": "전체", // All
  "doc.searchNoMatch": "결과 없음", // No results
  "doc.searchCaseSensitive": "대/소문자 구분", // Match case
  "doc.searchToggleReplace": "바꾸기 전환", // Toggle replace
  "doc.fileTree": "파일 트리", // File tree
  "doc.treeUp": "상위 폴더", // Parent folder
  "doc.sidebar": "사이드바", // Sidebar
  "doc.unsaved": "저장 안 됨", // Unsaved
  "doc.saveAsTitle": "다른 이름으로 저장", // Save As
  "doc.saveAsName": "파일 이름", // File name
  "doc.outline": "개요", // Outline
  "doc.outlineEmpty": "제목 없음", // No headings
  "doc.saving": "저장 중…", // Saving…
  "doc.overwriteConfirm":
    "같은 이름의 파일이 이미 있습니다. ‘덮어쓰기’를 누르면 대체합니다.", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "저장", // Save
  "doc.externalChanged":
    "디스크에서 파일이 수정되었습니다 (저장하지 않은 로컬 변경이 있습니다).", // The file was modified on disk…
  "doc.reloadDiscard": "다시 불러오기 (내 변경 버리기)", // Reload (discard my changes)
  "doc.externalChangedClean": "디스크에서 파일이 수정되었습니다.", // The file was modified on disk.
  "doc.reload": "다시 불러오기", // Reload
  "doc.ignore": "무시", // Ignore
  "doc.loadingFile": (title) => `${title} 불러오는 중…`, // Loading {title}…
  "doc.closeTitle": "문서 닫기", // Close Document
  "doc.unsavedBody": (title) => `"${title}"에 저장하지 않은 변경이 있습니다.`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "저장하고 닫기", // Save & Close
  "doc.closeNoSave": "저장하지 않고 닫기", // Close Without Saving
  "doc.conflictTitle": "저장 충돌", // Save Conflict
  "doc.conflictBody":
    "디스크의 파일이 외부에서 수정되었습니다. 그래도 현재 내용으로 덮어쓸까요?", // The file on disk was modified externally…
  "doc.overwrite": "덮어쓰기", // Overwrite
  "doc.saveFailed": (err) => `저장 실패: ${err}`, // Save failed: {err}
  "doc.closeTab": "탭 닫기", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `읽기 전용: 처음 10 MB만 표시 (전체 ${size}). 파일의 나머지를 덮어쓰지 않도록 저장이 비활성화되었습니다.`,
  "doc.imgLoading": (title, size) => `${title} (${size}) 불러오는 중…`, // Loading {title} ({size})…
  "doc.imgBeingWritten":
    "파일이 기록되는 중입니다. 안정되면 자동으로 다시 불러옵니다.", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed":
    "이 이미지를 표시할 수 없습니다 (지원되지 않거나 손상된 형식).", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "창에 맞춤", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed":
    "이 미디어 파일을 불러올 수 없습니다. 이동되었거나 삭제되었을 수 있습니다.", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed":
    "VelaTerm에서 이 미디어 파일을 재생할 수 없습니다(지원하지 않는 형식이거나 코덱입니다).", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview":
    "이 파일 형식은 VelaTerm에서 미리 볼 수 없습니다.", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "PDF로 내보내기", // Export PDF
  "doc.diagramError": "다이어그램 오류", // Diagram error
  "doc.frontMatter": "YAML 프런트 매터", // Front matter
  "doc.focusMode": "집중 모드", // Focus Mode
  "doc.typewriterMode": "타자기 모드", // Typewriter Mode
  "doc.statsLabel": "문서 통계", // Document statistics
  "doc.statWords": (_n: number, count: string) => `${count}단어`, // N words
  "doc.statCharacters": (_n: number, count: string) => `${count}자`, // N characters
  "doc.statLines": (_n: number, count: string) => `${count}줄`, // N lines
  "doc.statMinutes": (_n: number, count: string) => `읽는 데 약 ${count}분`, // N min read

  // ── Right information panel ──
  "panel.noSession": "선택된 세션 없음", // No session selected
  "panel.collapseSection": "섹션 접기", // Collapse section
  "panel.expandSection": "섹션 펼치기", // Collapse section
  "panel.openInEditor": "편집기에서 열기", // Open in Editor
  "panel.openInEditorTooltip": "가운데 문서 편집기에서 열기 (view 명령과 동일)", // Open in the document editor…
  "panel.preview": "미리보기", // Preview
  "panel.cantRead": "(이 파일을 읽을 수 없습니다)", // (cannot read this file)
  "panel.binary": "(바이너리 파일, 미리보기 없음)", // (binary file, no preview)
  "panel.truncated": "\n…(내용이 길어 잘림)", // …(content truncated)
  "panel.showHidden": "숨김 파일 표시", // Show hidden files
  "panel.hideHidden": "숨김 파일 숨기기", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "새 파일", // New File
  "files.newFolder": "새 폴더", // New Folder
  "files.addFolder": "작업 공간에 폴더 추가", // Add Folder to Workspace
  "files.addFolderConfirm": "폴더 추가", // Add Folder
  "files.removeFolder": "작업 공간에서 폴더 제거", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "이 폴더는 이미 파일 트리에 열려 있습니다.", // This folder is already open in the file tree.
  "files.folderMissing": "없음", // Missing
  "files.nameLabel": "이름", // Name
  "files.newTooltip": "새 파일 또는 폴더", // New file or folder
  "files.openInTerminal": "Open in Terminal",
  "files.collapseAll": "모두 접기", // Collapse All
  "files.openInBrowser": "파일 브라우저에서 열기",
  "files.revealInFinder": "Show in File Manager",
  "files.copyPath": "Copy Path",
  "files.copyRelPath": "Copy Relative Path",
  "files.filterPlaceholder": "Filter files…",
  "files.filterTruncated": "일부 상위 결과만 표시됩니다. 검색어를 더 입력해 범위를 좁히세요.",
  "files.dblClickOpen": "두 번 클릭하여 열기",
  "files.deleteConfirm": (name) =>
    `"${name}"을(를) 삭제할까요? 이 작업은 되돌릴 수 없습니다.`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) =>
    `항목 ${count}개를 삭제할까요? 이 작업은 되돌릴 수 없습니다.`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "항목이 이미 존재합니다", // Item already exists
  "files.pasteConflictBody": (name) =>
    `대상 폴더에 "${name}" 항목이 이미 있습니다.`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `${current} / ${total}`, // {current} of {total}
  "files.pasteConflictApplyAll": "남은 충돌 항목에 모두 적용", // Apply to all remaining conflicts
  "files.pasteReplace": "바꾸기", // Replace
  "files.pasteSkip": "건너뛰기", // Skip
  "files.pasteKeepBoth": "둘 다 유지", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "전송", // Transfers
  "transfer.download": "다운로드", // Download
  "transfer.upload": "파일 업로드…", // Upload Files…
  "transfer.uploadTooltip": "이 폴더에 파일 업로드", // Upload files to this folder
  "transfer.clear": "지우기", // Clear
  "transfer.cancelled": "취소됨", // Cancelled
  "transfer.failed": "실패", // Failed
  "transfer.stalled": "다시 연결하는 중…", // Reconnecting…
  "transfer.downloading": "다운로드 중…", // Downloading…
  "transfer.savedToDownloads": "다운로드 폴더에 저장됨", // Saved to Downloads
  "transfer.foldersUnsupported": "폴더는 업로드할 수 없습니다.", // Folders can't be uploaded.
  "drop.browserFilesHint": "브라우저에서는 여기에 이미지만 놓을 수 있습니다. 다른 파일은 먼저 프로젝트에 업로드하세요.", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "브라우저에서는 여기에 이미지만 붙여넣을 수 있습니다. 다른 파일은 먼저 프로젝트에 업로드하세요.", // In the browser, only images can be pasted here. To use other files, upload them to the project first.
  "files.copyFailed": "일부 파일을 복사하지 못했습니다. 파일이 아직 있는지, 이 폴더에 쓰기 권한이 있는지 확인하세요.", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "일부 항목을 붙여넣지 못했습니다. 원본 항목이 있는지, 이 폴더에 쓰기 권한이 있는지 확인하세요.", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) => `세션 ${n}개`, // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `클릭하면 사이드바에 "${label}" 세션만 표시 (다시 클릭하면 해제)`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `백그라운드 ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `백그라운드 유지 탭 수 (최대 ${max}. 초과 시 가장 오래된 비활성 탭을 자동 종료)`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) =>
    `백그라운드 탭 종료: ${name} (유지 한도 초과)`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) => `브라우저 원격 접속 활성화: ${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "권한: 확인", // Perms: Ask
  "statusbar.permSkip": "권한: 건너뛰기", // Perms: Skip
  "statusbar.notifyOn": "Notify: On", // TODO translate
  "statusbar.notifyOff": "Notify: Off", // TODO translate
  "statusbar.zoomGroup": "화면 배율",
  "statusbar.zoomOut": "축소",
  "statusbar.zoomIn": "확대",
  "statusbar.zoomEdit": "화면 배율 · 클릭하여 배율 입력(80~200%)",
  "statusbar.zoomInput": "화면 배율(80~200)",
  "statusbar.permTooltip": "이 세션의 권한 모드 · 클릭하여 변경 (이 세션만)", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "이 세션의 권한", // This session's permissions
  "statusbar.permOptAsk": "매번 확인 (기본값)", // Ask each time (default)
  "statusbar.permScopeHint":
    "현재 세션에만 적용됩니다. 전역 기본값은 설정 ▸ 에이전트에서 조정하세요.", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "권한이 변경되었습니다. 적용하려면 이 세션을 다시 시작해야 합니다. 다시 시작하면 현재 대화는 이어지지만 진행 중인 작업은 중단됩니다. 지금 다시 시작할까요?", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "지금 다시 시작", // Restart now
  "statusbar.permRestartLater": "나중에", // Later
  "statusbar.permScopeTitle": "적용 대상?", // Apply to?
  "statusbar.permScopeSession": "이 세션만", // This session only
  "statusbar.permScopeGlobal": "전역 기본값", // Global default
  "statusbar.permScopeGlobalHint":
    "이 세션에 즉시 적용되며, 이후 새로 만드는 동종 세션의 기본값이 됩니다 (설정과 동기화).", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ 작업 중…", // ⏳ Working…
  "notify.asking": "❓ 확인이 필요합니다", // ❓ Needs your confirmation
  "notify.waiting": "✅ 응답 완료", // ✅ Replied
  "store.subtask": "하위 작업", // Subtask
  "store.splitPane": "분할", // Split
  "export.failedTitle": "세션 내보내기 실패", // Failed to export session
  "export.contextSuffix": "컨텍스트", // context

  // ── Error panel ──
  "err.renderTitle": "렌더링 오류", // Rendering Error
  "err.renderDesc":
    "예기치 않은 오류가 발생했습니다. 아래 정보가 문제 파악에 도움이 됩니다.", // An unexpected error occurred…
  "err.reload": "다시 불러오기", // Reload
  "err.uncaughtTitle": "잡히지 않은 오류 발생", // Uncaught Error
  "err.uncaughtDesc": "아래 정보가 문제 파악에 도움이 됩니다.", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser":
    "브라우저에서는 녹화 재생이 아직 지원되지 않습니다", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) => `이미지 업로드 실패 (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "표시",
  "login.hidePassword": "숨기기",
  "login.passwordSaveFailed": "연결되었지만 이 기기에 비밀번호를 저장하지 못했습니다. 다시 시도하세요.",
  "login.connecting": "연결 중…", // Connecting…
  "login.remoteAccess": "원격 접속", // Remote Access
  "login.desc": "이 터미널에 연결하려면 접속 비밀번호를 입력하세요.", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "접속 비밀번호", // Access password
  "login.connect": "연결", // Connect
  "login.wrongPassword": "비밀번호가 틀렸습니다", // Wrong password
  "login.rateLimited": "시도 횟수가 너무 많습니다. 1분 후 다시 시도해 주세요.", // Too many attempts. Please wait a minute and try again.
  "login.failed": "로그인 실패, 다시 시도하세요", // Login failed, please try again
  "login.pairingRequired":
    "이 서버는 페어링 링크가 필요합니다. 데스크톱 앱의 '원격 액세스'에서 생성한 링크로 여세요.", // This server requires a pairing link
  "login.authFailed":
    "인증에 실패했습니다. 액세스 비밀번호를 확인하세요. 링크를 다시 생성했다면 새 페어링 링크를 사용하세요.", // Authentication failed, check password or use a new pairing link
  "dir.title": "프로젝트 디렉터리 선택", // Choose Project Directory
  "dir.up": "상위 폴더로", // Up one level
  "dir.newFolder": "새 폴더", // New Folder
  "dir.newFolderPlaceholder": "폴더 이름", // Folder name
  "dir.empty": "(빈 폴더)", // (empty folder)
  "dir.noMatch": "일치하는 항목 없음", // No matching items
  "dir.showHidden": "숨김 항목 표시", // Show hidden items
  "dir.importing": "가져오는 중…", // Importing…
  "dir.choose": "선택", // Choose
  "dir.back": "뒤로", // Back
  "dir.forward": "앞으로", // Forward
  "dir.editPath": "경로 입력", // Type a Path
  "dir.pathLabel": "폴더 경로", // Folder path
  "dir.filter": "필터", // Filter
  "dir.places": "위치 목록", // Places
  "dir.sectionLocations": "위치", // Locations
  "dir.sectionDrives": "내 PC", // This PC
  "dir.sectionProjects": "프로젝트", // Projects
  "dir.sectionRecent": "최근 항목", // Recent
  "dir.placeHome": "홈", // Home
  "dir.placeComputer": "컴퓨터", // Computer
  "dir.placeFileSystem": "파일 시스템", // File System
  "dir.cantOpen": "이 폴더를 열 수 없습니다.", // This folder cannot be opened.
  "dir.backTo": (path: string) => `${path}(으)로 돌아가기`, // Back to ${path}
  "dir.goHome": "홈으로 이동", // Go to Home
  "dir.folder": "폴더", // Folder
  "location.label": "위치", // Location
  "location.browse": "찾아보기…", // Browse…
  "location.pickerTitle": "위치 선택", // Choose Location
  "location.ready": "이 위치에 새 폴더가 생성됩니다.", // A new folder will be created here.
  "location.checking": "확인 중…", // Checking…
  "location.missing": (path: string) => `${path}이(가) 없거나 열 수 없습니다.`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "전체 경로를 입력하세요.", // Enter a full path.
  "location.exists": "같은 이름의 파일 또는 폴더가 이미 있습니다.", // A file or folder with this name already exists.
  "dir.go": "이동", // Go
  "dir.pathPending": "Enter 키를 누르거나 [이동]을 클릭하면 이 경로가 열립니다.", // Press Enter or Go to open this path.
  "dir.selectedFolder": "선택한 폴더", // Selected folder
  "dir.openFolder": "폴더 열기", // Open Folder
  "location.local": "로컬", // Local
  "location.server": "서버", // Server
  "location.host": "알 수 없는 호스트", // Unknown host
  "location.unknownOs": "알 수 없는 시스템", // Unknown system
  "location.hostUnavailable": "호스트 정보를 가져올 수 없습니다.", // Host information is unavailable.
  "location.invalidName": "이 이름은 사용할 수 없습니다.", // This name cannot be used.
  "location.validationFailed": "이 위치를 확인할 수 없습니다.", // This location could not be checked.
  "location.enterTarget": "위치와 이름을 입력하세요.", // Enter a location and a name.
  "location.createTo": "생성 위치", // Create at
  "clone.destination": "클론 위치", // Clone to
  "clone.ready": "클론할 수 있습니다", // Ready to clone
  "clone.defaultBranch": "기본 브랜치", // Default branch
  "createProject.createdRetry": "폴더는 생성되었지만 프로젝트를 가져오지 못했습니다.", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "다시 가져오기", // Retry Import
  "doc.saveTo": "저장 위치", // Save to
  "doc.saveAsReopen": "저장하려면 문서에서 [다른 이름으로 저장]을 다시 여세요.", // Open Save As again from the document to save it.
  "clone.cancelClone": "클론 취소", // Cancel Clone
  "conn.reconnecting": "연결이 끊어졌습니다. 다시 연결하는 중…", // Connection lost, reconnecting…
  "conn.reconnectNow": "지금 다시 연결", // Reconnect now
  "conn.retrying": "다시 연결하는 중…", // Reconnecting…
  "conn.sshReconnecting": "SSH 연결이 끊어져 터널을 다시 구축하는 중…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown":
    'SSH 연결이 끊어졌습니다. "지금 다시 연결"을 눌러 다시 시도하세요', // SSH link is down — press Reconnect now to try again
  "reqerr.title": "요청 실패", // Request failed
  "reqerr.dismiss": "닫기", // Dismiss
  // ── Error Log panel ──
  "errlog.title": "오류 로그", // Error Log
  "errlog.empty": "기록된 오류가 없습니다.", // No errors recorded.
  "errlog.copyAll": "모두 복사", // Copy all
  "errlog.clear": "지우기", // Clear
  "errlog.close": "닫기", // Close

  // ── Mobile ──
  "agentPicker.title": "새 에이전트 세션",
  "agentPicker.search": "에이전트 및 프리셋 검색",
  "agentPicker.sibling": "같은 수준",
  "agentPicker.child": "하위 세션",
  "agentPicker.targetSibling": (session: string, location: string) => `${location}에서 ‘${session}’과 같은 수준에 만듭니다.`,
  "agentPicker.targetChild": (session: string, location: string) => `${location}의 ‘${session}’ 아래에 만듭니다.`,
  "agentPicker.targetProject": (project: string) => `${project}에 만듭니다.`,
  "agentPicker.noProject": "에이전트 세션을 만들려면 프로젝트를 선택하거나 여세요.",
  "agentPicker.selectProject": "프로젝트 선택",
  "agentPicker.recent": "최근 사용",
  "agentPicker.noResults": (query: string) => `검색어 ‘${query}’에 일치하는 에이전트나 프리셋이 없습니다.`,
  "agentPicker.loadFailed": "에이전트와 프리셋을 불러오지 못했습니다. 다시 시도하세요.",
  "agentPicker.placementHint": "검색란에서 Tab으로 수준 전환, ↑/↓로 선택, Enter로 생성합니다. Esc로 닫습니다.",
  "agentPicker.invalidTarget": "선택한 그룹 또는 상위 세션을 더 이상 사용할 수 없습니다. 프로젝트를 다시 선택하세요.",
  "agentPicker.creating": "만드는 중…",
  "mobile.backConnections": "연결 목록으로 돌아가기",
  "mobile.loadSlow": "불러오는 데 시간이 걸리고 있습니다. 다시 시도하거나 연결 목록으로 돌아갈 수 있습니다.",
  "mobile.connectionUnavailable": "연결할 수 없습니다",
  "mobile.pushTitle": "작업 알림",
  "mobile.pushHint": "앱 사용 중, 백그라운드 실행 중 또는 화면이 잠겨 있을 때 세션 이름과 짧은 응답 미리보기를 알림으로 표시합니다. 이 텍스트는 velaterm.com과 푸시 서비스에 전송됩니다. 연결 비밀번호와 SSH 개인 키는 전송되지 않습니다.",
  "mobile.pushEnable": "알림 켜기",
  "mobile.pushDisable": "알림 끄기",
  "mobile.pushTest": "테스트 알림 보내기",
  "mobile.pushTestSent": "테스트 알림이 대기열에 추가되었습니다. 시스템 알림 센터를 확인하세요.",
  "mobile.pushDisabled": "백그라운드 알림이 꺼져 있습니다.",
  "mobile.pushEnabled": "백그라운드 알림이 켜져 있습니다.",
  "mobile.pushNotConfigured": "이 빌드에는 푸시 알림 서비스가 설정되어 있지 않습니다.",
  "mobile.pushDenied": "시스템 설정에서 알림을 허용하세요.",
  "mobile.pushRegistrationFailed": "기기 등록에 실패했습니다. 다시 시도하세요.",
  "mobile.pushRelayUnavailable": "알림 전달 서비스를 사용할 수 없습니다. 다시 시도하세요.",
  "mobile.pushHostUnavailable": "원격 호스트에서 백그라운드 알림이 활성화되지 않았습니다. 호스트를 업데이트한 후 다시 연결하세요.",
  "mobile.pushDisclosure": "백그라운드 알림은 Getui와 기기 제조사의 푸시 서비스를 사용합니다. 알림 전송을 위해 기기 식별자, 네트워크 정보, 세션 이름, 짧은 응답 미리보기를 처리합니다. 연결 비밀번호와 SSH 개인 키는 전송되지 않습니다.",
  "mobile.pushConnectHint": "알림을 켠 후 알림을 받을 연결을 각각 한 번 열어 구독을 완료하세요.",
  "mobile.pushTarget": "테스트할 연결",
  "mobile.copyConnection": "복사하여 편집",
  "mobile.copyConnectionHint": "이 연결을 바탕으로 설정을 편집합니다. 저장된 인증 정보도 안전하게 복사됩니다. 원래 연결은 변경되지 않으며, 설정이 같으면 기존 연결을 사용합니다.",
  "mobile.copyConnectionReused": "이미 저장된 설정입니다. 기존 연결을 유지했습니다.",
  "mobile.inputOptions": "입력 옵션",
  "mobile.connections": "연결 관리",
  "mobile.more": "추가 작업",
  "mobile.empty1": "세션이 없습니다.", // No sessions.
  "mobile.noMatch": "일치하는 세션이 없습니다", // No matching sessions
  "mobile.empty2":
    "데스크톱 앱이나 PC 브라우저에서 만들면 여기 자동으로 나타납니다.", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ 뒤로", // ‹ Back
  "mobile.selCopy": "복사", // Copy
  "mobile.selCancel": "취소", // Cancel
  "mobile.compose": "메시지 작성",
  "mobile.composePlaceholder": "터미널로 보낼 메시지를 입력하세요",
  "mobile.showTranscript": "기록",
  "mobile.showTerminal": "터미널",
  "mobile.newSession": "새 세션",
  "mobile.newTerminal": "새 터미널",
  "mobile.directInput": "키보드로 직접 입력",
  "mobile.workspaceTools": "작업 공간",
  "mobile.filesTab": "파일",
  "mobile.gitTab": "Git",
  "mobile.infoTab": "정보",
  "mobile.switchServer": "연결 목록",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "SSH로 연결 중…",
  "mobile.phaseConfirming": "호스트 지문을 확인하세요",
  "mobile.phasePreparing": "원격 서비스 확인 또는 준비 중…",
  "mobile.phaseForwarding": "SSH 터널을 여는 중…",
  "mobile.phaseReady": "연결됨",
  "mobile.phaseDisconnected": "연결 끊김",
  "mobile.phaseError": "연결 실패",
  "mobile.accountAndLogin": "계정 및 로그인",
  "mobile.connectionService": "연결 서비스를 사용할 수 없습니다",
  "mobile.nativeOnly": "연결 기능은 iOS 또는 Android 앱에서만 사용할 수 있습니다. 브라우저에서는 화면 미리보기만 가능합니다.",
  "mobile.managedRemotely": "프로젝트와 세션은 원격 서비스에서 관리합니다.",
  "mobile.buildInfo": (version: string, time: string) => `앱 v${version} · 빌드 일시 ${time}`,
  "mobile.myDevices": "내 기기",
  "mobile.account": "계정",
  "mobile.signedInHint": "로그인되었습니다. 이 계정의 기기에서 공유한 작업 공간, 프로젝트 및 세션을 볼 수 있습니다.",
  "mobile.manageAccount": "계정 관리",
  "mobile.signOut": "로그아웃",
  "mobile.viewMyDevices": "내 기기 보기",
  "mobile.noDevices": "아직 이 계정에 로그인한 기기가 없습니다.",
  "mobile.online": "온라인",
  "mobile.offline": "오프라인",
  "mobile.deviceNotSharing": "이 기기에서 아직 공유 중인 콘텐츠가 없습니다.",
  "mobile.scopeMachine": "전체 작업 공간",
  "mobile.scopeProject": "프로젝트",
  "mobile.scopeSession": "세션",
  "mobile.sharingNotReady": "공유 콘텐츠가 아직 준비되지 않았습니다. 해당 기기의 공유 설정을 확인하세요.",
  "mobile.deviceOffline": "기기가 오프라인입니다. 해당 기기에서 VelaTerm을 열고 네트워크 연결을 유지하세요.",
  "mobile.viewShared": "공유 콘텐츠 보기 →",
  "mobile.devicesUnavailable": "기기 목록을 불러오지 못했습니다. 다시 시도하세요.",
  "mobile.accountUnavailable": "계정 상태를 불러오지 못했습니다. 네트워크 연결을 확인한 후 다시 시도하세요.",
  "mobile.signInTitle": "VelaTerm에 로그인",
  "mobile.signInHint": "이메일과 비밀번호 또는 외부 서비스 계정으로 로그인하여 내 기기와 공유 콘텐츠를 확인하세요.",
  "mobile.signIn": "로그인",
  "mobile.checkSignIn": "로그인 상태 확인",
  "mobile.waitingSignIn": "로그인 확인을 기다리는 중…",
  "mobile.workspaceTitle": "내 작업 공간",
  "mobile.workspaceHint": "원격 호스트에 연결하여 작업을 이어가세요.",
  "mobile.newSsh": "+ SSH 연결",
  "mobile.newUrl": "+ URL 연결",
  "mobile.scanToConnect": "QR 코드로 연결",
  "mobile.noConnections": "아직 저장된 연결이 없습니다. SSH 또는 URL 연결을 추가하거나 내 기기를 열어 같은 계정의 기기에서 공유하는 콘텐츠를 확인하세요.",
  "mobile.tapToConnect": "탭하여 연결 →",
  "mobile.webPasswordSaved": "접근 비밀번호 저장됨",
  "mobile.deleteConnectionTitle": "연결 삭제",
  "mobile.deleteConnectionConfirm": (name: string) => `“${name}” 연결과 저장된 인증 정보를 삭제하시겠습니까? 원격 프로젝트는 삭제되지 않습니다.`,
  "mobile.connectionMissing": "연결을 찾을 수 없습니다",
  "mobile.editConnection": "연결 편집",
  "mobile.addSshHost": "SSH 연결 추가",
  "mobile.addUrlConnection": "URL 연결 추가",
  "mobile.connectionName": "연결 이름",
  "mobile.serviceUrl": "서비스 주소",
  "mobile.scanToFill": "QR 코드로 입력",
  "mobile.openingCamera": "카메라를 여는 중…",
  "mobile.scanCancelled": "스캔 취소됨",
  "mobile.scanDone": "서비스 주소를 인식했습니다. 주소를 확인한 후 저장하고 연결하세요.",
  "mobile.scanNativeOnly": "QR 코드 스캔은 iOS 또는 Android 앱에서만 사용할 수 있습니다.",
  "mobile.webPasswordOptional": "접근 비밀번호(선택 사항)",
  "mobile.keepPassword": "비워 두면 현재 비밀번호 유지",
  "mobile.webPasswordLater": "연결 후 입력할 수도 있습니다",
  "mobile.webPasswordSavedHint": "접근 비밀번호가 저장되어 있으며 다시 연결할 때 자동으로 사용됩니다. 입력란을 비워 두면 저장된 비밀번호가 유지됩니다.",
  "mobile.webPasswordStorageHint": "비밀번호는 휴대폰의 보안 저장소에 보관됩니다. 연결 후 비밀번호를 입력할 때 저장하도록 선택할 수도 있습니다.",
  "mobile.sshHost": "SSH 호스트",
  "mobile.sshHostPlaceholder": "호스트 이름 또는 IP 주소",
  "mobile.sshPort": "SSH 포트",
  "mobile.username": "사용자 이름",
  "mobile.authMethod": "인증 방식",
  "mobile.authPassword": "비밀번호",
  "mobile.authKeyAndroid": "개인 키(OpenSSH Ed25519 / RSA)",
  "mobile.authKey": "개인 키(OpenSSH Ed25519)",
  "mobile.sshPassword": "SSH 비밀번호",
  "mobile.privateKey": "개인 키",
  "mobile.keepPrivateKey": "비워 두면 저장된 개인 키 유지",
  "mobile.pastePrivateKey": "OpenSSH 개인 키 붙여넣기",
  "mobile.passphraseOptional": "키 암호(선택 사항)",
  "mobile.keepPassphrase": "비워 두면 현재 키 암호 유지",
  "mobile.sshSecretSavedHint": "SSH 인증 정보는 휴대폰의 보안 저장소에 보관됩니다. 편집할 때 입력란을 비워 두면 저장된 정보가 유지됩니다.",
  "mobile.remoteService": "원격 서비스",
  "mobile.serviceAuto": "VelaTerm 서비스 자동 검색",
  "mobile.serviceManual": "기존 서비스 포트 사용",
  "mobile.remotePort": "원격 호스트의 루프백 HTTP 포트",
  "mobile.webPasswordAutoHint": "접근 비밀번호가 저장되어 있으며 다시 연결할 때 자동으로 사용됩니다.",
  "mobile.prepareService": "사용 가능한 서비스가 없으면 VelaTerm 서비스 다운로드 및 시작",
  "mobile.prepareServiceHint": "자동 준비는 서명이 검증된 실행 파일, 설정 및 로그를 원격 호스트의 ~/.velaterm/에 저장하고 서비스를 계속 실행합니다. Python 3과 Ed25519를 지원하는 OpenSSL이 필요합니다. 기존 서비스를 재사용하거나 해당 포트를 지정하는 경우에는 이 도구들이 필요하지 않습니다.",
  "mobile.saveConnection": "연결 저장",
  "mobile.saveAndConnect": "저장 후 연결",
  "mobile.loginOpening": "브라우저에서 로그인 페이지를 여는 중…",
  "mobile.loginFinishInBrowser": "브라우저 창에서 로그인을 완료한 후 앱으로 돌아오세요.",
  "mobile.loginChecking": "로그인 상태 확인 중…",
  "mobile.loginSuccess": "로그인되었습니다.",
  "mobile.loginWaiting": "로그인 확인을 기다리고 있습니다. 로그인이 완료되면 계정과 기기 목록이 자동으로 업데이트됩니다.",
  "mobile.loginExpired": "로그인 요청이 만료되었습니다. 다시 로그인하세요.",
  "mobile.loginRetrying": "일시적으로 계정 서비스에 연결할 수 없습니다. 다시 시도 중입니다. 다시 로그인할 필요는 없습니다.",

  // ── Other shared components ──
  "splitter.dragToResize": "드래그하여 크기 조절", // Drag to resize
  "transport.wsDisconnected": "WebSocket 연결이 끊어졌습니다", // WebSocket disconnected
  "transport.wsConnectFailed": "WebSocket 연결 실패", // WebSocket connection failed
  "transport.cmdFailed": "명령 실패", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `원격 클라이언트에서 사용할 수 없는 명령입니다: ${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `원격 클라이언트가 쓸 수 없는 설정 키입니다: ${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `원격 클라이언트는 앱 데이터 디렉터리의 파일에 접근할 수 없습니다: ${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe（위지윅 편집기 내장 UI）──
  "crepe.placeholder": "본문을 입력하거나 / 로 삽입 메뉴를 여세요", // Type text, or press / for the insert menu
  "crepe.textGroup": "텍스트", // Text
  "crepe.paragraph": "본문", // Text
  "crepe.h1": "제목 1", // Heading 1
  "crepe.h2": "제목 2", // Heading 2
  "crepe.h3": "제목 3", // Heading 3
  "crepe.h4": "제목 4", // Heading 4
  "crepe.h5": "제목 5", // Heading 5
  "crepe.h6": "제목 6", // Heading 6
  "crepe.quote": "인용", // Quote
  "crepe.divider": "구분선", // Divider
  "crepe.listGroup": "목록", // List
  "crepe.bulletList": "글머리 기호 목록", // Bullet List
  "crepe.orderedList": "번호 매기기 목록", // Ordered List
  "crepe.taskList": "작업 목록", // Task List
  "crepe.advancedGroup": "삽입", // Insert
  "crepe.image": "이미지", // Image
  "crepe.codeBlock": "코드 블록", // Code Block
  "crepe.table": "표", // Table
  "crepe.math": "수식", // Math
  "crepe.linkPlaceholder": "링크를 붙여넣거나 입력…", // Paste or type a link…
  "crepe.upload": "업로드", // Upload
  "crepe.uploadImage": "이미지 업로드", // Upload Image
  "crepe.orPasteImageLink": "또는 이미지 링크 붙여넣기", // or paste an image link
  "crepe.imageCaption": "이미지 설명", // Image caption
  "crepe.confirm": "확인", // Confirm
  "crepe.searchLanguage": "언어 검색", // Search language
  "crepe.noResult": "결과 없음", // No results
  "crepe.edit": "편집", // Edit
  "crepe.collapse": "접기", // Collapse
  // ── 오른쪽 패널 / 하단 바 추가 ──
  "info.project": "프로젝트", // Project
  "info.collection": "컬렉션", // Collection
  "panel.sessionInfo": "세션 정보", // Session info
  "panel.gitTitle": "Git 상태", // Git status
  "panel.gitProbing": "확인 중…", // Checking…
  "panel.gitNotRepo": "Git 저장소가 아닙니다", // Not a Git repository
  "panel.gitBranch": "브랜치", // Branch
  "panel.gitStaged": "스테이지됨", // Staged
  "panel.gitUnstaged": "변경됨", // Changed
  "panel.gitUntracked": "추적 안 됨", // Untracked
  "bottombar.running": "실행 중", // Running
  "bottombar.collapseTasks": "작업 영역 접기", // Collapse tasks
  "bottombar.expandTasks": "작업 영역 펼치기", // Expand tasks
  "bottombar.sound": "🔔 소리", // 🔔 Sound
  "bottombar.muted": "🔕 음소거", // 🔕 Muted
  "bottombar.overview": "세션 개요", // Sessions overview
  "bottombar.noSessions": "세션 없음", // No sessions
  "doc.pdfFilter": "PDF 파일", // PDF file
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
  "updater.downloadManually": "직접 다운로드",
  "updater.downloadManuallyHint": "브라우저에서 다운로드 페이지를 엽니다.",
  "updater.windowsNotice":
    "VelaTerm will close while the installer runs, then reopen on its own.", // TODO translate
  "updater.portableNotice":
    "이 포터블 버전은 자동으로 업데이트되지 않습니다. 새 버전을 다운로드한 후 현재 폴더를 교체하세요. 설정과 세션은 그대로 유지됩니다.",
  "updater.installingWindows":
    "Installing… VelaTerm is about to close. The installer will finish the update and reopen it.", // TODO translate
  "statusbar.updateAvailable": (version) => `Update ${version}`, // TODO translate
  "statusbar.updateDownloading": (pct) => `Updating… ${pct}%`, // TODO translate
  "statusbar.updateInstalling": "Installing…", // TODO translate
  "statusbar.updateReady": "Restart to update", // TODO translate
  "statusbar.updateFailed": "Update failed", // TODO translate
  "statusbar.updateTooltip": "Click for details", // TODO translate
  "statusbar.skillsAvailable": "Vela Skills 설치",
  "skills.title": "Vela Skills 설치",
  "skills.subtitle": "설치하면 Claude Code와 Codex의 대화에서 다음 VelaTerm 기능을 사용할 수 있습니다. Claude Code에서는 /vspawn, Codex에서는 $vspawn처럼 입력합니다.",
  "skills.vspawn": "하위 세션을 만들어 작업을 맡깁니다.",
  "skills.vspawnTree": "독립된 워크트리를 사용하는 하위 세션을 만듭니다.",
  "skills.vopen": "파일이나 웹 페이지를 VelaTerm에서 엽니다.",
  "skills.vartifact": "시각적인 결과물을 세션 옆에 실시간 HTML 페이지로 보여 줍니다.", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "다른 세션의 대화 내용을 읽습니다.",
  "skills.vask": "다른 세션에 관해 질문하고 간결한 답변을 받습니다.",
  "skills.vsearch": "모든 세션의 대화 내용을 검색합니다.",
  "skills.vstat": "작업 중이거나 입력을 기다리는 세션을 확인합니다.",
  "skills.vtell": "다른 세션에 메시지를 보냅니다.",
  "skills.vkb": "프로젝트의 CodeGraph와 지식 베이스를 조회합니다.",
  "skills.vapp": "에이전트가 VelaTerm을 조작하게 합니다. 각 작업은 사용자가 확인해야 실행됩니다.",
  "skills.settingsHint": "나중에 설정 > 고급에서도 설치할 수 있습니다.",
  "skills.installFailed": (err) => `설치하지 못했습니다: ${err}`,
  "skills.dontRemind": "다시 알리지 않음",
  "skills.later": "나중에",
  "skills.install": "설치",
  "skills.installing": "설치 중…",

  // ── 세션 뷰(에이전트 세션을 대화로 읽기) ──
  "session.showConversation": "대화 보기",
  "session.showTerminal": "터미널 보기",
  "session.switchTitle": "보기를 전환하면 에이전트가 다시 시작됩니다",
  "session.switchBody": "진행 중인 턴이 중단됩니다. 대화 내용은 그대로 유지됩니다.",
  "session.switchBodyBackground": "에이전트가 시작한 백그라운드 작업이 중단될 수 있으며, 작업이 끝나도 에이전트에게 알림이 가지 않습니다. 대화 내용은 그대로 유지됩니다.",
  "session.switchConfirm": "전환",
  "session.terminalViewHint": "여기를 클릭하면 터미널 보기로 돌아갈 수 있습니다.",
  "session.loading": "대화를 읽는 중…",
  "session.unavailable": "이 대화는 아직 읽을 수 없습니다",
  "session.working": "작업 중…",
  "session.thinking": "생각",
  "session.toolRunning": "실행 중",
  "session.toolUnknown": "도구",
  "session.toolFailed": "실패",
  "session.toolNoDetail": "더 기록된 내용이 없습니다",
  "session.showMore": (n: number) => `${n}자 더 보기`,
  "session.showLess": "접기",
  "session.composerHint": "에이전트에게 메시지 · Enter로 전송, Shift+Enter로 줄바꿈",
  "session.send": "보내기",

  // ── 대화 엔진(프로토콜로 구동되는 세션) ──
  "chat.empty": "아래 입력창에서 대화를 시작할 수 있습니다.",
  "chat.interrupt": "중지",
  "chat.interruptTooltip": "중지 · Esc",
  "chat.allow": "허용",
  "chat.deny": "거부",
  "chat.permissionAsk": (tool: string) => `${tool} 실행 권한을 요청합니다`,
  "chat.exited": (code: number) => `에이전트가 종료되었습니다(코드 ${code})`,
  "chat.modeNextTurn": "다음 턴부터 적용",
  "chat.modePendingHint": (current: string, next: string) =>
    `현재 권한: ${current}. 다음 턴부터 적용할 권한: ${next}. 현재 턴은 기존 권한으로 계속됩니다.`,
  "chat.modeTooltip": "권한 모드",
  "chat.collaborationModeTooltip": "협업 모드",
  "chat.collaborationMode.default": "기본",
  "chat.collaborationMode.defaultHint": "작업을 진행하고 결정이 필요할 때만 질문합니다",
  "chat.collaborationMode.plan": "계획",
  "chat.collaborationMode.planHint": "먼저 조사하여 계획을 세우며, 질문에 대화형 카드를 사용할 수 있습니다",
  "chat.moreOptions": "더 보기",
  "chat.modelTooltip": "모델",
  "chat.keepChoice": "기본값으로 설정",
  "chat.keepChoiceFor": (model) => `${model}의 기본값으로 설정`,
  "chat.followModelDefault": (agent: string) => `${agent} 기본 설정 사용`,
  "chat.followModelDefaultHint": "에이전트 설정에 따라 결정된 모델을 사용합니다.",
  "chat.savedModelDefault": "앱 기본값",
  "chat.catalogWebsite": "웹사이트 모델 목록",
  "chat.catalogCache": "캐시된 모델 목록",
  "chat.catalogBundled": "내장 모델 목록",
  "chat.catalogChecked": (time: string) => `마지막 확인: ${time}`,
  "chat.catalogFailed": "업데이트하지 못했습니다. 기존 목록은 계속 사용할 수 있습니다.",
  "chat.catalogRefresh": "새로 고침",
  "chat.modelsCliOutdated": "현재 버전의 Claude Code는 모델 목록을 제공하지 않습니다. Claude Code를 업데이트하면 사용 가능한 모든 모델을 볼 수 있습니다.",
  "chat.modelsLoadFailed": "모델 목록을 불러오지 못했습니다.",
  "chat.modelsEmpty": "사용 가능한 모델이 없습니다.",
  "chat.modelDefault": "기본 모델",
  "chat.mode.default": "매번 확인",
  "chat.mode.agentDefault": "에이전트 기본값",
  "chat.mode.acceptEdits": "편집 자동 승인",
  "chat.mode.plan": "계획 모드",
  "chat.permissionRestart.unconfirmed": "연결이 끊어져 권한 변경 결과를 확인할 수 없습니다. 다시 연결한 후 대화의 현재 권한을 확인하세요.",
  "permission.stateUnavailable": "권한 상태를 확인할 수 없음",
  "permission.currentUnknown": "현재 권한 미확인",
  "permission.notRunning": "실행 중이 아님",
  "permission.applied": "적용됨",
  "permission.nextTurn": "다음 메시지부터 적용",
  "permission.restart": "이 세션을 다시 시작하면 적용",
  "permission.nextStart": "다음 실행 시 적용",
  "permission.defaultHint": "새로 만드는 세션의 기본 권한입니다. 기존 세션은 각자의 권한 설정을 유지합니다.",
  "chat.permissionRestart.title": "다시 시작하여 확인을 생략할까요?",
  "chat.permissionRestart.body": "권한 확인을 생략하려면 Claude를 다시 시작해야 합니다. 현재 응답은 중단되지만 대화 기록은 유지됩니다. 변경에 성공하면 권한 확인을 생략합니다.",
  "chat.permissionRestart.confirm": "다시 시작 및 적용",
  "chat.permissionRestart.busy": "다시 시작하는 중…",
  "chat.permissionRestart.failed": (detail: string) => "권한 변경에 실패했습니다. 이전 권한 모드가 유지됩니다. " + detail,
  "chat.permissionRestart.tasks": "대기 중인 메시지를 처리하거나 제거하고 백그라운드 작업을 중지한 후 다시 시작하세요.",
  "chat.permissionRestart.stale": "대화 프로세스가 변경되었습니다. “확인 없음”을 다시 선택하세요.",
  "chat.permissionRestart.noHistory": "아직 이 대화를 재개할 수 없습니다. 초기화가 완료된 후 다시 시도하세요.",
  "chat.mode.bypassPermissions": "확인 없음",
  "chat.mode.readOnly": "읽기 전용",
  "chat.mode.fullAccess": "전체 접근",
  "chat.placeholder": "에이전트에게 메시지, /명령·/스킬·@파일도 사용 가능",
  "chat.command.clearDescription": "현재 세션을 보관하고 새 대화 시작",
  "chat.command.resumeDescription": "이 디렉터리의 이전 Claude 대화 이어서 하기",
  "chat.resume.title": "이전 Claude 대화 이어서 하기",
  "chat.resume.searchPlaceholder": "제목 또는 대화 ID로 검색…",
  "chat.resume.empty": "이 디렉터리에서 이어서 할 수 있는 Claude 대화가 없습니다.",
  "chat.resume.current": "현재",
  "chat.resume.resuming": "불러오는 중…",
  "chat.command.renameDescription": "이 세션 탭 이름 바꾸기",
  "chat.command.renameHint": "<새 이름>",
  "chat.command.renameEmpty": "/rename 뒤에 새 이름을 입력해 주세요.",
  "chat.command.colorDescription": "이 세션 탭에 색상 적용(default로 초기화)",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "red, blue, green, yellow, purple, orange, pink, cyan 또는 default 중 하나를 선택해 주세요.",
  "chat.command.rewindDescription": "가장 최근 사용자 메시지부터 되돌릴 범위 선택",
  "chat.command.rewindUnavailable":
    "완료된 사용자 메시지가 있고 진행 중인 턴, 대기 메시지, 권한 요청이 없을 때 되돌릴 수 있습니다.",
  "chat.effortTooltip": "사고 강도",
  "chat.effortDefault": "사고",
  "chat.effort.auto": "자동",
  "chat.effort.low": "낮음",
  "chat.effort.medium": "보통",
  "chat.effort.high": "높음",
  "chat.effort.xhigh": "매우 높음",
  "chat.effort.max": "최대",
  "chat.effort.ultra": "극대",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "에이전트",
  "chat.effort.minimal": "최소",
  "chat.filterPlaceholder": "필터",
  "chat.placeholderOpencode": "에이전트에게 메시지를 보내세요. /명령과 @파일을 사용할 수 있고, ! 로 시작하면 셸 명령을 실행합니다",
  "chat.command.compactDescription": "대화를 요약하여 컨텍스트를 확보합니다",
  "chat.command.undoDescription": "마지막 메시지와 그로 인한 파일 변경을 되돌립니다",
  "chat.command.redoDescription": "마지막으로 되돌린 내용을 복원합니다",
  "chat.command.shareDescription": "이 대화의 공유 링크를 만듭니다",
  "chat.command.unshareDescription": "이 대화의 공유를 중지합니다",
  "chat.mode.auto": "자동 판단",

  // ── 에이전트의 질문에 양식으로 답하기 ──
  "chat.question.heading": "에이전트가 질문했습니다",
  "chat.question.submit": "제출",
  "chat.question.next": "다음",
  "chat.question.dismiss": "닫기",
  "chat.question.skip": "건너뛰기",
  "chat.question.answerPlaceholder": "답변을 입력하세요",
  "chat.question.otherPlaceholder": "다른 답변",
  "chat.question.answeredHeading": (n: number) => `질문 ${n}개에 답변함`,
  "chat.question.blankAnswer": "입력 없음",

  // ── 승인을 기다리는 계획 ──
  "chat.plan.heading": "계획이 승인을 기다리고 있습니다",
  "chat.plan.tab": "계획",
  "chat.plan.openTab": "탭에서 열기",
  "chat.plan.implement": "승인하고 실행",
  "chat.plan.reject": "거부",

  "chat.delegatedPermission.fromExecutor": (name: string) =>
    `실행 세션 “${name}”에서 실행 권한을 요청합니다`,
  "chat.delegatedPermission.fromReviewer": (name: string) =>
    `검토 세션 “${name}”에서 실행 권한을 요청합니다`,
  "chat.delegatedPermission.openExecutor": "실행 세션 열기",
  "chat.delegatedPermission.openReviewer": "검토 세션 열기",
  "chat.delegatedPermission.ruleScope": (name: string) =>
    `항상 허용 규칙은 “${name}” 세션에만 적용됩니다.`,
  "chat.orchestratedExecutorNotice":
    "이 실행 세션은 지휘 세션에서 통합 조율합니다. 지시나 확인은 지휘 세션에서 진행해 주세요.",
  "chat.goToPlanningSession": "지휘 세션으로 이동",
  "chat.unlockExecutorInput": "임시로 입력 잠금 해제",
  "chat.orchestratedExecutorUnlockedHint":
    "문제 해결을 위해 입력 잠금이 임시 해제되었습니다. 일반 조율 지시는 지휘 세션에서 보내 주세요.",
  "chat.backToPlanningSession": "지휘 세션으로 돌아가기",
  "chat.lockExecutorInput": "입력 잠금",

  // ── 에이전트가 작업 중일 때 입력한 메시지 ──
  "chat.placeholderBusy": "메시지를 입력하세요. 이번 턴이 끝난 뒤 전송됩니다",
  "chat.queueTooltip": (combo: string) => `이번 턴이 끝난 뒤 전송 · ${combo} 키로 즉시 전송`,
  "chat.queue.pending": "전송 대기",
  "chat.queue.view": "메시지 전체 보기",
  "chat.queue.edit": "편집",
  "chat.queue.remove": "삭제",

  // ── 입력창에 붙여넣거나 끌어다 놓은 이미지 ──
  "chat.attach.remove": "이 이미지 제거",
  "chat.attach.tooMany": (max: number) => `메시지 한 통에는 이미지를 ${max}장까지 첨부할 수 있습니다`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name}은(는) ${mb} MB를 초과하여 첨부하지 않았습니다`,
  "chat.attach.unreadable": (name: string) => `${name}을(를) 읽지 못했습니다`,
  // ── Shell mode: `!` runs a command in the session's shell ──
  "chat.findings.count": (n: number) => `문제 ${n}개 발견`,
  "chat.findings.none": "발견된 문제가 없습니다",
  "chat.shell.title": "셸 명령",
  "chat.shell.running": "실행 중…",
  "chat.shell.cancel": "취소",
  "chat.shell.cancelled": "취소됨",
  "chat.shell.exitCode": (code: number) => `종료 코드 ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "이전 출력은 잘렸으며 최근 출력만 보관됩니다.",
  "chat.shell.outputIncomplete": "모든 출력 스트림이 닫히기 전에 수집이 종료되었습니다. 일부 출력이 누락되었을 수 있습니다.",
  "chat.shell.emptyCommand": "! 뒤에 명령을 입력하면 셸에서 실행할 수 있습니다.",
  "chat.shell.noImages": "셸 명령에는 이미지를 첨부할 수 없습니다. 첨부 파일을 제거하거나 메시지로 보내세요.",
  "chat.shell.alreadyRunning": "이 대화에서 셸 명령이 아직 실행 중입니다. 취소하거나 완료될 때까지 기다리세요.",
  "chat.shell.unsupported": "Windows에서는 !를 사용한 셸 명령 실행을 지원하지 않습니다.",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "컨텍스트를 압축하는 중…",
  "chat.compaction.manual": "컨텍스트를 압축했습니다",
  "chat.compaction.auto": "컨텍스트를 자동으로 압축했습니다",
  "chat.compaction.from": (tokens: string) => `압축 전 ${tokens} 토큰`,
  "chat.wake.label": "백그라운드 작업 종료",
  // N steps
  "chat.subagent.steps": (n: number) => `${n}단계`,
  "chat.subagent.tokens": (tokens: string) => `${tokens} 토큰`,
  "chat.rewind.edit": "편집",
  "chat.rewind.editSend": "확인 후 다시 보내기",
  "chat.rewind.editConfirm": "삭제 후 다시 보내기",
  "chat.rewind.editWarning": "원본 메시지와 이후의 모든 메시지가 영구적으로 삭제되고, 수정한 내용이 이 지점에서 전송됩니다. 변경된 파일은 복원되지 않습니다.",
  "chat.rewind.inactive": "대화 프로세스가 실행 중이 아닙니다. 시작된 후 이 작업을 사용할 수 있습니다.",
  "chat.rewind.unsupported": "현재 연결된 에이전트는 이 작업을 제공하지 않습니다.",
  "chat.rewind.latestOnly": "현재 연결된 에이전트는 최신 메시지에서만 되돌릴 수 있습니다.",
  "chat.rewind.appliesOnSend": "되돌리기는 다음 메시지를 전송할 때 적용됩니다. 그전까지 대화와 파일은 변경되지 않습니다.",
  "chat.rewind.title": "여기서부터 되돌리기",
  "chat.rewind.warning": "이 작업은 실행 후 되돌릴 수 없습니다.",
  "chat.rewind.conversation": "대화 되돌리기",
  "chat.rewind.files": "파일 복원하기",
  "chat.rewind.both": "대화 되돌리고 파일 복원하기",
  "chat.rewind.confirm.conversation": "이 메시지와 이후 내용을 모두 삭제할까요?",
  "chat.rewind.confirm.files": "파일을 이 메시지 이전 상태로 복원할까요?",
  "chat.rewind.confirm.both": "이 턴을 삭제하고 이 턴에서 변경된 파일도 복원할까요?",
  "chat.rewind.unavailable": "이 메시지에 해당하는 파일 체크포인트가 없습니다.",
  "chat.rewind.previewing": "파일 체크포인트를 확인하는 중…",
  "chat.rewind.cancel": "그대로 두기",
  "chat.rewind.apply": "되돌리기",
  "chat.rewind.applying": "되돌리는 중…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `파일 ${files}개가 변경됩니다: +${insertions} −${deletions}. 이 작업은 실행 후 되돌릴 수 없습니다.`,
  // ── 권한 카드가 제안하는 상시 규칙. 한 번 누르면 적용된다 ──
  "chat.suggest.modeSession": (mode: string) => `이 세션은 ${mode}(으)로`,
  "chat.suggest.mode": (mode: string) => `${mode}(으)로 전환`,
  "chat.suggest.allowSession": (rule: string) => `이 세션에서 ${rule} 허용`,
  "chat.suggest.allowAlways": (rule: string) => `${rule} 항상 허용`,
  "chat.suggest.dirSession": (dirs: string) => `이 세션에서 ${dirs} 접근 허용`,
  "chat.suggest.dirAlways": (dirs: string) => `${dirs} 접근 항상 허용`,
  // ── Codex: 네트워크 허용 규칙, 끼어들기, 자체 명령, 속도와 말투 칩 ──
  "chat.suggest.networkAlways": (host: string) => `${host} 네트워크 접근 항상 허용`,
  "chat.steer": "지시 추가",
  "chat.stopping": "현재 턴을 중지하는 중…",
  "chat.stopped": "현재 턴이 중지되었습니다",
  "chat.steerAccepted": "추가 지시를 보냈습니다",
  "chat.steerTooltip": (combo: string) => `${combo} 키로 진행 중인 턴에 추가`,
  "chat.command.reviewDescription": "코드를 검토하고 주의가 필요한 부분을 보고합니다",
  "chat.command.reviewHint": "[branch <브랜치명> | commit <커밋 ID> | 지시 사항]",
  "chat.command.startTimeout": "에이전트가 제시간에 세션을 열지 못했습니다",
  "chat.serviceTierTooltip": "속도",
  "chat.serviceTier.default": "표준 속도",
  "chat.personalityTooltip": "말투",
  "chat.personality.default": "기본 말투",
  "chat.personality.none": "중립",
  "chat.personality.friendly": "친근함",
  "chat.personality.pragmatic": "실용적",
  // ── 긴 대화: 연속된 도구 호출을 한 줄로 접고, 끝으로 돌아가는 길을 둔다 ──
  "chat.toolRun.count": (n: number) => `도구 호출 ${n}개`,
  "chat.toolRun.tooltip": "하나씩 보기",
  "chat.backToEnd": "최신 메시지로 이동",
  "chat.turnFold.hide": "진행 과정 숨기기",
  "chat.turnFold.show": (n: number) => `진행 과정 보기(${n}단계)`,
  "chat.turnFold.hideAll": "모든 진행 과정 숨기기",
  "chat.turnFold.showAll": "모든 진행 과정 보기",
  "chat.elicitation.heading": (server: string) => `${server}에서 입력을 요청합니다`,
  "chat.elicitation.cancel": "취소",
  "chat.elicitation.decline": "거절",
  "chat.elicitation.submit": "제출",
  "chat.elicitation.done": "완료",
  "chat.elicitation.choose": "선택…",
  "chat.effort.off": "끔",
  "chat.effort.offHint": "확장 사고를 사용하지 않음",
  "chat.fastMode.label": "고속",
  "chat.fastMode.on": "고속 모드가 켜져 있습니다",
  "chat.fastMode.off": "고속 모드가 꺼져 있습니다",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "켜짐",
  "chat.chrome.off": "꺼짐",
  "chat.chrome.tooltipOn": "Claude in Chrome이 켜져 있습니다",
  "chat.chrome.tooltipOff": "Claude in Chrome이 꺼져 있습니다",
  "chat.auth.login": "로그인",
  "chat.auth.logout": "로그아웃",
  "chat.auth.confirmLogout": "로그아웃 확인",
  "chat.auth.logoutConfirm": (provider: string) => `이 호스트의 ${provider} 계정에서 로그아웃하시겠습니까? 공유 계정 인증 정보가 삭제되며, 이를 사용하는 다른 세션에도 영향을 줍니다. 대화 기록은 유지됩니다.`,
  "chat.auth.signingOut": "로그아웃 중…",
  "chat.auth.signedOut": (provider: string) => `${provider}에서 로그아웃되었습니다. 로그인하면 현재 대화를 이어갈 수 있습니다.`,
  "chat.auth.logoutFailed": "로그아웃 결과를 확인하지 못했습니다. 다시 시도하세요.",
  "chat.auth.wait": "현재 작업이 끝난 후 계정을 변경하세요.",
  "chat.auth.title": (provider: string) => `${provider} 계정`,
  "chat.auth.start": "다시 로그인",
  "chat.auth.required": (provider: string) => `${provider} 로그인 정보가 더 이상 유효하지 않습니다. 계속하려면 다시 로그인하세요.`,
  "chat.auth.starting": "로그인 준비 중…",
  "chat.auth.pending": "인증 페이지를 열고 이 코드를 입력하세요. 로그인이 완료되면 이 화면이 자동으로 업데이트됩니다.",
  "chat.auth.success": "로그인되었습니다. 메시지를 보내 현재 대화를 이어갈 수 있습니다.",
  "chat.auth.failed": "로그인을 완료하지 못했습니다. 다시 시도하세요. ChatGPT에서 기기 코드 인증을 활성화했는지, 현재 Codex CLI가 이 기능을 지원하는지 확인하세요.",
  "chat.auth.canceled": "로그인이 취소되었습니다. 언제든지 다시 시도할 수 있습니다.",
  "chat.auth.scope": (provider: string) => `로그인하면 이 호스트에서 사용하는 ${provider} 계정이 변경됩니다. 같은 인증 정보를 공유하는 다른 세션에서도 해당 계정을 사용하게 됩니다.`,
  "chat.auth.canceling": "로그인을 취소하는 중…",
  "chat.auth.submitting": "인증 코드를 확인하는 중…",
  "chat.auth.claude.pending": "인증 페이지를 열어 로그인한 다음, 표시된 전체 코드를 붙여 넣으세요.",
  "chat.auth.claude.failed": "로그인을 완료하지 못했습니다. 현재 Claude CLI가 계정 인증을 지원하는지 확인하고 다시 시도하세요.",
  "chat.auth.claude.code": "인증 코드",
  "chat.auth.claude.submit": "코드 제출",
  "chat.auth.claude.invalidCode": "이번 인증 페이지에 표시된 코드를 # 뒤의 내용까지 모두 붙여 넣으세요.",
  "chat.auth.claude.externalAuth": "API 키와 그 밖에 설정된 인증 방식은 변경되지 않습니다.",
  "chat.auth.antigravity.pending": "인증 페이지를 열어 Google 계정으로 로그인한 다음, 표시된 인증 코드 또는 콜백 URL을 붙여 넣으세요.",
  "chat.auth.antigravity.failed": "로그인을 완료하지 못했습니다. 현재 Antigravity CLI가 계정 인증을 지원하는지 확인하고 다시 시도하세요.",
  "chat.auth.antigravity.code": "인증 코드 또는 콜백 URL",
  "chat.auth.antigravity.invalidCode": "이번 로그인에서 받은 인증 코드 또는 콜백 URL을 공백 없이 붙여 넣으세요.",
  "chat.auth.open": "인증 페이지 열기",
  "chat.auth.zcode.required": "현재 대화를 사용하려면 Z.ai 또는 BigModel 계정으로 ZCode에 로그인하세요.",
  "chat.auth.zcode.pending": "인증 페이지를 열고 접근을 허용하세요. 로그인이 완료되면 이 화면이 자동으로 업데이트됩니다.",
  "chat.auth.zcode.failed": "로그인을 완료하지 못했습니다. 다시 시도하세요.",
  "chat.auth.zcode.zai": "Z.ai로 로그인",
  "chat.auth.zcode.bigmodel": "BigModel로 로그인",
  "chat.auth.zcode.noPlan.zai": "ZCode에 Z.ai 계정으로 로그인되어 있지만, 이 계정에는 사용할 수 있는 GLM Coding Plan이 없거나 요금제 사용량을 모두 소진했습니다. 요금제를 BigModel에서 구매했다면 ‘ZCode 계정’ 메뉴를 열고 ‘BigModel로 로그인’을 선택하세요.",
  "chat.auth.zcode.noPlan.bigmodel": "ZCode에 BigModel 계정으로 로그인되어 있지만, 이 계정에는 사용할 수 있는 GLM Coding Plan이 없거나 요금제 사용량을 모두 소진했습니다. 요금제를 Z.ai에서 구매했다면 ‘ZCode 계정’ 메뉴를 열고 ‘Z.ai로 로그인’을 선택하세요.",
  "chat.auth.zcode.noModels.zai": "ZCode가 현재 Z.ai 로그인에서 GLM Coding Plan을 찾지 못해 사용할 수 있는 모델이 없습니다. ‘ZCode 계정’ 메뉴를 열고 ‘Z.ai로 로그인’을 선택해 다시 로그인하세요. 요금제를 BigModel에서 구매했다면 ‘BigModel로 로그인’을 선택하세요.",
  "chat.auth.zcode.noModels.bigmodel": "ZCode가 현재 BigModel 로그인에서 GLM Coding Plan을 찾지 못해 사용할 수 있는 모델이 없습니다. ‘ZCode 계정’ 메뉴를 열고 ‘BigModel로 로그인’을 선택해 다시 로그인하세요. 요금제를 Z.ai에서 구매했다면 ‘Z.ai로 로그인’을 선택하세요.",
  "chat.resetCredits.label": (n: string) => `초기화 이용권: ${n}개`,
  "chat.resetCredits.title": "Codex 사용 한도 초기화 이용권",
  "chat.resetCredits.unknown": "초기화 이용권 수를 확인할 수 없습니다.",
  "chat.resetCredits.confirm": "이용권 1개를 사용하여 초기화 가능한 Codex 사용 한도를 초기화합니다. 이 작업은 취소할 수 없습니다.",
  "chat.resetCredits.reset": "사용 한도가 초기화되었습니다.",
  "chat.resetCredits.alreadyRedeemed": "이 요청은 이미 성공적으로 처리되었습니다.",
  "chat.resetCredits.nothingToReset": "초기화 가능한 사용 한도가 없습니다.",
  "chat.resetCredits.noCredit": "사용 가능한 초기화 이용권이 없습니다.",
  "chat.resetCredits.error": "요청에 실패했거나 최신 잔액을 확인할 수 없습니다. 잔액을 새로고침하거나 결과가 확인되지 않은 초기화 요청을 다시 시도하세요.",
  "chat.resetCredits.busy": "처리 중…",
  "chat.resetCredits.retry": "초기화 다시 시도",
  "chat.resetCredits.use": "1개 사용",
  "chat.resetCredits.refresh": "새로고침",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `컨텍스트: ${max} 토큰 중 ${used} 사용(${pct}%)`,
  "chat.usage.cost": (usd: string) => `세션 비용: $${usd}`,
  "chat.usage.rateLimited": (resets: string) => `사용 한도에 도달했습니다. 초기화: ${resets}`,
  "chat.usage.rateWarning": (pct: number, resets: string) => `사용 한도: ${pct}% 사용. 초기화: ${resets}`,
  "chat.autoContinue.fiveHour": (time: string) => `5시간 사용 한도에 도달했습니다. ${time}에 작업을 자동으로 계속합니다.`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `주간 사용 한도에 도달했습니다. ${time}에 작업을 자동으로 계속합니다.`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `사용 한도에 도달했습니다. ${time}에 작업을 자동으로 계속합니다.`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "사용 한도에 도달했습니다. 초기화 시간을 확인할 수 없어 작업이 자동으로 계속되지 않습니다.", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "사용 한도에 다시 도달하여 작업을 더 이상 자동으로 계속하지 않습니다.", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "작업을 자동으로 계속하지 못했습니다. 메시지를 보내면 계속할 수 있습니다.", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "Codex 사용자 설정이 변경되며, 이 설정을 사용하는 다른 대화에도 영향을 줍니다. 계속하시겠습니까?",
  "chat.mcp.tooltip": "MCP 서버",
  "chat.mcp.loading": "서버 목록을 읽는 중…",
  "chat.mcp.backendUnsupported": "현재 연결된 VelaTerm 백엔드는 MCP 관리를 지원하지 않습니다. 해당 백엔드를 업데이트하고 다시 시작한 후 재시도하세요.",
  "chat.mcp.none": "구성된 MCP 서버가 없습니다",
  "chat.mcp.tools": (n: number) => `도구 ${n}개`,
  "chat.mcp.reconnect": "다시 연결",
  "chat.mcp.disable": "사용 안 함",
  "chat.mcp.enable": "사용",
  "chat.mcp.status.connected": "연결됨",
  "chat.mcp.status.disabled": "사용 안 함",
  "chat.mcp.status.failed": "실패",
  "chat.mcp.status.pending": "연결 중",
  "chat.mcp.status.disconnected": "연결 끊김",
  "chat.mcp.status.other": "알 수 없음",
  "chat.tasks.label": "작업",
  "chat.tasks.tooltip": "백그라운드 작업",
  "chat.tasks.backgroundAll": "진행 중인 작업을 백그라운드로 보내기",
  "chat.tasks.none": "백그라운드 작업이 없습니다",
  "chat.tasks.stop": "중지",
  "chat.chipAgentNotRunning": "에이전트 프로세스가 실행 중이 아닙니다. 메시지를 보내면 시작됩니다.",
  "chat.tasks.open": "작업 열기",
  "chat.tasks.tabTooltip": "백그라운드 작업",
  "chat.tasks.status.running": "실행 중",
  "chat.tasks.status.completed": "완료됨",
  "chat.tasks.status.failed": "실패함",
  "chat.tasks.status.canceled": "중지됨",
  "chat.tasks.status.ended": "종료됨",
  "chat.tasks.stale": "에이전트가 더 이상 이 작업을 보고하지 않습니다",
  "chat.tasks.elapsed": "경과 시간",
  "chat.tasks.tokens": "토큰 수",
  "chat.tasks.toolUses": "도구 호출 수",
  "chat.tasks.lastTool": "최근 보고된 도구",
  "chat.tasks.lastUpdatedAgent": "최근 보고된 에이전트",
  "chat.tasks.started": "시작 시각",
  "chat.tasks.finished": "종료 시각",
  "chat.tasks.summary": "요약",
  "chat.tasks.outputFile": "출력 파일",
  "chat.tasks.command": "명령",
  "chat.tasks.output": "출력",
  "chat.tasks.noOutput": "아직 출력이 없습니다.",
  "chat.tasks.conversation": "대화",
  "chat.tasks.noConversation": "아직 기록된 내용이 없습니다.",
  "chat.tasks.conversationUnavailable": "이 대화를 표시할 수 없습니다.",
  "chat.tasks.outputTruncated": "최근 출력만 표시합니다.",
  "chat.tasks.phases": "단계",
  "chat.tasks.noProgress": "이 작업은 에이전트별 진행 상황을 보고하지 않습니다.",
  "chat.tasks.attempt": (n: number) => `${n}번째 시도`,
  "chat.tasks.prompt": "프롬프트",
  "chat.tasks.result": "결과",
  "chat.tasks.agentState.start": "실행 중",
  "chat.tasks.agentState.done": "완료됨",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `${seconds}초 후 다시 시도합니다(${attempt}/${max}): ${message}`,
  "chat.notify.dismiss": "닫기",
  "settings.completionMode": "명령어 자동 완성",
  "settings.completionAuto": "인라인 + Tab",
  "settings.completionTab": "Tab만",
  "settings.completionOff": "끄기",
  "settings.completionUnavailable": "설정을 불러오거나 저장할 수 없습니다.",
  "settings.completionHint": "Zsh에서 입력하는 동안 기록에서 가장 최근에 일치한 명령이 커서 뒤에 흐리게 표시되며, → 또는 End 키로 적용할 수 있습니다. 원격 연결에서 입력할 때는 표시되지 않습니다. Tab은 셸 기본 동작과 같습니다. 후보가 하나면 바로 입력하고, 후보에 공통된 부분이 있으면 먼저 채우며, 후보가 여러 개 남으면 목록을 표시합니다. 새로 연 Zsh, Bash 4+, Fish 및 PowerShell 터미널에 적용됩니다.",
  "settings.completionTabOnlyHint": "입력하는 동안에는 제안이 표시되지 않습니다. Tab을 누르면 셸 기본 동작과 같이 완성합니다. 후보가 하나면 바로 입력하고, 후보에 공통된 부분이 있으면 먼저 채우며, 후보가 여러 개 남으면 목록을 표시합니다. 새로 연 Zsh, Bash 4+, Fish 및 PowerShell 터미널에 적용됩니다.",
  "settings.completionTabKey": "Tab 키",
  "settings.completionTabAccept": "제안 적용",
  "settings.completionTabComplete": "명령어 완성",
  "settings.completionTabAcceptHint": "흐리게 표시된 제안이 있으면 Tab으로 적용합니다. 바로 이어서 Tab을 한 번 더 누르면 적용을 취소하고 후보 목록을 표시합니다. → 또는 End 키로도 적용할 수 있습니다.",
  "settings.completionTabCompleteHint": "흐리게 표시된 제안이 있어도 Tab은 항상 명령어를 완성합니다. 제안을 적용하려면 → 또는 End 키를 누르세요.",
  "term.completionTipAccept": "제안 적용",
  "term.completionTipComplete": "명령어 완성",
  "term.completionTipUndo": "취소하고 후보 목록 표시",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "원격 지문 확인",
  "mobile.native.trustChangedTitle": "원격 지문이 변경되었습니다",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\n계속하기 전에 호스트 관리자에게 이 지문이 맞는지 확인하세요.",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\n이 지문은 이전에 신뢰한 지문과 다릅니다. 계속하기 전에 호스트 관리자에게 확인하세요. 이전에 신뢰한 지문은 새 지문으로 대체됩니다.",
  "mobile.native.trustAccept": "신뢰하고 계속",
  "mobile.native.tlsIdentity": "HTTPS 인증서 · {identity}",
  "mobile.native.ok": "확인",
  "mobile.native.reconnect": "다시 연결",
  "mobile.native.switchConnection": "연결 전환",
  "mobile.native.currentServer": "현재 서버",
  "mobile.native.navigationBlocked": "현재 서비스 외부로의 이동이 차단되었습니다: {host}",
  "mobile.native.pageUnavailable": "원격 페이지를 일시적으로 사용할 수 없습니다(HTTP {code}). 다시 시도하거나 연결 목록으로 돌아가세요.",
  "mobile.native.pageLoadFailed": "원격 페이지를 불러올 수 없습니다. 네트워크를 확인한 후 다시 시도하거나 연결 목록으로 돌아가세요.",
  "mobile.native.pageLoadFailedReason": "원격 페이지를 불러올 수 없습니다. 네트워크를 확인한 후 다시 시도하거나 연결 목록으로 돌아가세요.\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "페이지 실행이 중지되었습니다. 다시 연결하거나 연결 목록으로 돌아가세요.",
  "mobile.native.certificateRejected": "원격 인증서를 확인할 수 없습니다. 다시 연결하거나 연결 목록으로 돌아가세요.",
  "mobile.native.webViewOutdated": "Android System WebView를 업데이트한 후 다시 시도하거나 연결 목록으로 돌아가세요.",
  "mobile.native.downloadFailedTitle": "다운로드 실패",
  "mobile.native.downloadRetry": "다운로드에 실패했습니다. 다시 시도하세요.",
  "mobile.native.downloadTooLarge": "모바일에서는 현재 64 MB 이하의 파일만 내보낼 수 있습니다.",
  "mobile.native.downloadFileFailed": "파일을 다운로드할 수 없습니다. 다시 시도하세요.",
  "mobile.native.downloadCreateFailed": "다운로드할 파일을 만들 수 없습니다.",
  "mobile.native.saveLocationFailed": "저장 위치를 열 수 없습니다.",
  "mobile.native.fileSaved": "파일이 저장되었습니다",
  "mobile.native.fileSaveFailed": "파일을 저장할 수 없습니다. 다시 시도하세요.",
  "mobile.native.savePickerFailed": "파일 저장 대화 상자를 열 수 없습니다.",
  "mobile.native.scanHint": "URL QR 코드에 카메라를 맞추세요",
  "mobile.native.scanPrompt": "서비스 주소의 QR 코드를 스캔하세요. 취소하려면 뒤로를 누르세요.",
  "mobile.native.scanBusy": "이미 스캔 중입니다. 현재 스캔 화면을 먼저 닫으세요.",
  "mobile.native.scanUnavailable": "스캔 화면을 열 수 없습니다. 연결 목록으로 돌아간 후 다시 시도하세요.",
  "mobile.native.scannerNotReady": "스캐너가 아직 준비되지 않았습니다.",
  "mobile.native.scanCancelled": "스캔이 취소되었습니다.",
  "mobile.native.cameraPermissionDenied": "카메라 접근이 허용되지 않았습니다. 시스템 설정에서 VelaTerm의 카메라 사용을 허용하세요.",
  "mobile.native.cameraUnavailable": "카메라를 사용할 수 없습니다. 기기와 카메라 접근 권한을 확인하세요.",
  "mobile.native.cameraBusy": "카메라를 사용할 수 없습니다. 카메라를 사용하는 다른 앱을 닫은 후 다시 시도하세요.",
  "mobile.native.qrOutputUnavailable": "이 기기는 QR 코드를 읽을 수 없습니다.",
  "mobile.native.qrTypeUnavailable": "이 기기는 QR 코드 스캔을 지원하지 않습니다.",
  "mobile.native.qrTooLong": "QR 코드의 URL이 너무 깁니다.",
  "mobile.native.qrInvalid": "QR 코드에 유효한 서비스 주소가 없습니다. 사용자 이름이나 비밀번호가 포함되지 않은 HTTPS URL을 스캔하세요.",
  "mobile.native.urlConnectionName": "URL 연결",
  "mobile.native.keychainReadFailed": "시스템 키체인에서 읽을 수 없습니다({code}).",
  "mobile.native.keychainWriteFailed": "시스템 키체인에 저장할 수 없습니다({code}).",
  "mobile.native.secureStorageWriteFailed": "보안 저장소에 저장할 수 없습니다.",
  "mobile.native.hostKeyUnreadable": "호스트의 공개 키를 읽을 수 없습니다.",
  "mobile.native.portRange": "포트는 1~65535 사이여야 합니다.",
  "mobile.native.addressInvalid": "사용자 이름이나 비밀번호가 포함되지 않은 HTTP 또는 HTTPS 주소를 입력하세요.",
  "mobile.native.httpsRequired": "URL 연결에는 HTTPS를 사용하세요. HTTP는 로컬 SSH 터널에서만 허용됩니다.",
  "mobile.native.nameRequired": "연결 이름을 입력하세요.",
  "mobile.native.sshHostInvalid": "유효한 SSH 호스트와 사용자 이름을 입력하세요.",
  "mobile.native.sshHostNameInvalid": "유효한 SSH 호스트 이름을 입력하세요.",
  "mobile.native.sshUsernameRequired": "SSH 사용자 이름을 입력하세요.",
  "mobile.native.sshCredentialsRequired": "SSH 비밀번호 또는 개인 키를 입력하세요.",
  "mobile.native.privateKeyRequired": "개인 키를 입력하세요.",
  "mobile.native.sshPasswordRequired": "SSH 비밀번호를 입력하세요.",
  "mobile.native.serviceModeRequired": "서비스 연결 방식을 선택하세요.",
  "mobile.native.modeUnsupported": "이 연결 유형은 지원되지 않습니다.",
  "mobile.native.connectionMissing": "이 연결은 존재하지 않습니다.",
  "mobile.native.connectionConfigMissing": "연결 설정이 없습니다.",
  "mobile.native.connectionIdMissing": "연결 ID가 없습니다.",
  "mobile.native.accountServiceUnavailable": "계정 서비스를 사용할 수 없습니다. 다시 시도하세요.",
  "mobile.native.loginRequestExpired": "로그인 요청이 만료되었습니다. 다시 로그인하세요.",
  "mobile.native.sessionExpired": "로그인이 만료되었습니다. 다시 로그인하세요.",
  "mobile.authCodeTitle": "인증 코드로 로그인",
  "mobile.authCodeHint": "데스크톱 VelaTerm 또는 velaterm.com/account에서 일회용 인증 코드를 생성한 뒤 여기에 입력하세요.",
  "mobile.authCodeSignIn": "코드로 로그인",
  "mobile.authCodeSigningIn": "로그인 중…",
  "mobile.native.authCodeInvalid": "인증 코드가 잘못되었거나 만료되었습니다. 코드를 확인하거나 새 코드를 생성하세요.",
  "mobile.native.authCodeRateLimited": "시도 횟수가 너무 많습니다. 잠시 후 다시 시도하세요.",
  "mobile.native.authCodeInvalidRequest": "현재 이 기기에서 로그인할 수 없습니다. 다시 시도하세요.",
  "mobile.native.accountWindowBusy": "계정 창을 열 수 없습니다. 현재 창을 먼저 닫으세요.",
  "mobile.native.loginResponseInvalid": "로그인 응답이 유효하지 않습니다.",
  "mobile.native.loginRestart": "로그인 절차를 다시 시작하세요.",
  "mobile.native.signInFirst": "먼저 로그인하세요.",
  "mobile.native.deviceInvalid": "기기 ID가 유효하지 않습니다.",
  "mobile.native.grantInvalid": "공유 범위가 유효하지 않습니다.",
  "mobile.native.connectResponseInvalid": "연결 응답이 유효하지 않습니다.",
  "mobile.native.remoteWindowFailed": "원격 창을 열 수 없습니다.",
  "mobile.native.accountActionInvalid": "계정 작업이 유효하지 않습니다.",
  "mobile.native.accountAddressInvalid": "계정 서비스 URL이 유효하지 않습니다.",
  "mobile.native.loginRequestInvalid": "로그인 요청이 유효하지 않습니다.",
  "mobile.native.loginStateUpdateFailed": "로그인 상태를 업데이트할 수 없습니다.",
  "mobile.native.loginFailed": "로그인에 실패했습니다.",
  "mobile.native.connectionFailed": "연결에 실패했습니다.",
  "mobile.native.resourceMissing": "원격 설정에 필요한 리소스가 없습니다.",
  "mobile.native.hostKeyRejected": "SSH 호스트 지문을 신뢰하지 않았습니다.",
  "mobile.native.rsaUnsupported": "iOS SSH 라이브러리는 RSA SHA-2 인증을 지원하지 않습니다. Ed25519 개인 키 또는 비밀번호를 사용하세요.",
  "mobile.native.privateKeyUnreadable": "개인 키를 읽을 수 없습니다. 키 암호를 확인하세요. OpenSSH Ed25519 키를 지원하며, 암호화된 키는 AES-CTR을 사용해야 합니다.",
  "mobile.native.connectionCancelled": "연결이 취소되었습니다.",
  "mobile.native.sourceConnectionMissing": "원본 연결을 더 이상 사용할 수 없습니다. 연결 목록으로 돌아간 후 다시 시도하세요.",
  "mobile.native.pythonRequired": "원격 설정에는 Python 3가 필요합니다. 이미 실행 중인 서비스의 포트를 입력할 수도 있습니다.",
  "mobile.native.localPortFailed": "SSH용 로컬 포트를 할당할 수 없습니다.",
  "mobile.native.healthCheckFailed": "원격 서비스 상태 확인에 실패했습니다.",
  "mobile.native.connectionClosed": "연결이 닫혔습니다.",
  "mobile.native.responseTooLarge": "원격 응답이 너무 큽니다.",
  "mobile.native.cameraUsageDescription": "VelaTerm은 서비스 주소의 QR 코드를 스캔하기 위해 카메라를 사용합니다.",
  "mobile.native.localNetworkUsageDescription": "VelaTerm은 로컬 네트워크의 VelaTerm 서비스 및 SSH 호스트에 연결합니다.",


  "term.runs.label": "백그라운드 명령",
  "term.runs.elapsed": (time) => `실행 중 (${time})`,
  "term.runs.viewLog": "로그",
  "term.runs.stop": "중지",
  "term.runs.confirmStop": "중지 확인",
  "term.runs.stopFailed": "중지하지 못했습니다",
  "term.runs.logTitle": (label) => `로그: ${label}`,
  "term.runs.logRunning": "실행 중",
  "term.runs.logFinished": (code) => `종료되었습니다 (종료 코드 ${code})`,
  "term.runs.logEnded": "종료되었습니다",
  "term.runs.logEmpty": "아직 출력이 없습니다",
  "chat.antigravity.placeholder": "Antigravity에 메시지를 보내세요. @파일로 파일을 참조할 수 있습니다",
  "chat.antigravity.textOnly": "Antigravity 대화 보기는 현재 텍스트 메시지만 지원합니다.",
  "chat.textOnly": (agent: string) => `${agent} 대화 보기는 텍스트 메시지만 지원합니다.`,
  "chat.attach.modelTextOnly": "선택한 모델은 이미지를 지원하지 않습니다.",
  "chat.signInRequired": (agent: string) => `대화 보기를 사용하려면 ${agent}에 로그인해야 합니다. 터미널 보기로 전환해 로그인한 다음 메시지를 다시 보내세요.`,
  "chat.apiKeyRequired": "DeepSeek에는 API 키가 필요합니다. 입력란 옆의 'API'를 열어 입력하거나 `DEEPSEEK_API_KEY` 환경 변수를 설정한 다음 메시지를 다시 보내세요.",
  "chat.codex.activeWriter": "다른 Codex 프로세스가 현재 이 대화를 사용 중입니다. 이 대화를 열고 있는 다른 터미널 탭이나 Codex 프로세스를 종료하거나 잠시 기다린 후 다시 시도하세요.",
  "chat.antigravity.permissionsHint": "승인이 필요한 도구는 Antigravity 설정에서 미리 허용하거나 터미널 보기에서 사용해야 합니다.",
  "chat.antigravity.settingsHint": "모델, 추론 강도 또는 권한은 턴 사이에 변경하세요.",
  "chat.antigravity.rewindTitle": "터미널 보기에서 되돌리기",
  "chat.antigravity.rewindHint": "Antigravity 대화 보기에서는 아직 전송된 메시지를 직접 되돌리거나 편집할 수 없습니다. 터미널 보기로 전환해 /rewind를 실행하면 돌아왔을 때 자동으로 반영됩니다.",
  "chat.antigravity.rewindGuide": "Antigravity 대화 보기에서는 아직 전송된 메시지를 직접 되돌리거나 편집할 수 없습니다. 터미널 보기로 전환하여 /rewind로 대화를 되돌리거나 파일을 복원하세요. 대화 보기로 돌아오면 최신 상태가 자동으로 반영됩니다.",
  "chat.antigravity.rewindCommandDescription": "터미널 보기로 전환하여 /rewind로 되돌리기",
  "chat.antigravity.switchToTerminal": "터미널 보기로 전환",
  "chat.history.imageDownloadRequired": "이 이미지는 여기에서 열 수 없습니다. 원본을 다운로드하여 확인하세요.",
  "chat.history.readBody": "전체 내용 읽기",
  "chat.history.selectDetail": "파일 또는 필드 선택",
  "chat.history.part": "부분",
  "chat.history.copyPart": "이 부분 복사",

  "chat.history.searchMore": "결과 더 보기",
  "chat.history.indexing": "대화를 불러오는 중…",
  "chat.history.newer": "이후 메시지 불러오기",

  "chat.history.copyComplete": "전체 내용 복사",
  "chat.history.downloadComplete": "전체 내용 다운로드",
  "chat.history.unavailable": "이 세션의 기록 상세 정보를 사용할 수 없습니다.",
  "chat.history.openViewer": "상세 보기를 열어 전체 내용을 확인하세요.",
  "chat.history.copyBusy": "전체 내용을 복사하고 있습니다.",
  "chat.history.clipboardLimit": "이 내용은 클립보드 용량 제한을 초과합니다. 전체 파일을 다운로드하세요.",
  "chat.history.contentChanged": "전송 중 내용이 변경되었습니다. 다시 불러오세요.",
  "export.preparing": "세션 내보내기를 준비하고 있습니다…",
  "chat.history.windowLimit": "이 메시지는 표시 한도를 초과합니다. 전체 내용을 읽거나 다운로드하세요.",

  "chat.history.incomplete": "대화를 아직 다 불러오지 못했습니다. 잠시 후 다시 시도하세요.",
  "chat.history.indexBusy": "다른 프로세스에서 기록 색인을 사용하고 있습니다. 잠시 후 다시 시도하세요.",
  "chat.history.unsupported": "일부 기록 형식은 지원되지 않습니다. 원본 내용은 보존되어 있습니다.",
  "chat.history.canceled": "기록 읽기가 취소되었습니다.",
  "chat.history.pagedRequired": "페이지별 기록 보기나 상세 내용 뷰어에서 이 내용을 읽으세요.",
  "chat.history.sourceMissing": "기록 원본이 없거나 접근할 수 없습니다.",
  "chat.history.updateServer": "대화 기록을 안전하게 읽으려면 서버를 업데이트하세요.",
  "chat.history.storagePressure": "기록 저장 공간이 부족하거나 사용할 수 없습니다. 공간을 확보한 후 다시 시도하세요. 에이전트 제어 기능은 계속 사용할 수 있습니다.",

  "artifact.preview": "미리보기", // Preview
  "artifact.source": "소스", // Source
  "artifact.split": "분할", // Split
  "artifact.live": "실시간", // Live
  "artifact.liveTitle": "파일이 바뀌면 자동으로 다시 불러옵니다", // Reloads automatically when the file changes
  "artifact.offline": "오프라인", // Offline
  "artifact.offlineTitle": "이 페이지는 인터넷에서 아무것도 불러올 수 없습니다. 클릭하면 이 파일에 한해 허용합니다.", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "온라인", // Online
  "artifact.onlineTitle": "이 페이지는 인터넷에서 파일을 불러올 수 있습니다. 클릭하면 다시 차단합니다.", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => `이 페이지가 인터넷에서 파일 ${n}개를 불러오려고 해서 차단했습니다.`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "이 파일 허용", // Allow for this file
  "artifact.errorCount": (n: number) => `오류 ${n}개`, // ${n} errors
  "artifact.warningCount": (n: number) => `경고 ${n}개`, // ${n} warnings
  "artifact.console": "콘솔", // Console
  "artifact.consoleEmpty": "오류나 경고가 없습니다.", // No errors or warnings.
  "artifact.clearConsole": "지우기", // Clear
  "artifact.closeConsole": "콘솔 닫기", // Close console
  "artifact.sendToSession": "세션으로 보내기", // Send to session
  "artifact.sendToSessionTitle": "이 페이지를 작성한 세션의 입력란에 오류를 넣습니다", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "이 파일을 더 이상 사용할 수 없습니다", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `${name} 파일이 이동되었거나 삭제되었습니다. 새 위치에서 다시 열거나 이 탭을 닫으세요.`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "다시 불러오기", // Reload
  "artifact.openInBrowser": "브라우저에서 열기", // Open in browser
  "artifact.viewportFit": "탭에 맞추기", // Fit to tab
  "artifact.viewportDesktop": "데스크톱", // Desktop
  "artifact.viewportTablet": "태블릿", // Tablet
  "artifact.viewportPhone": "휴대폰", // Phone
  "artifact.goToSession": "세션으로 이동", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `버전 ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `버전 ${n}을(를) 보고 있습니다(${time}에 저장)`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "이 버전으로 복원", // Restore this version
  "artifact.backToLatest": "최신 버전으로 돌아가기", // Back to latest
  "artifact.restoreBody": (n: number) => `파일이 버전 ${n}의 내용으로 바뀝니다. 현재 내용은 버전 기록에 남습니다.`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "복원", // Restore
  "artifact.restoreFailed": "이 버전을 복원하지 못했습니다. 다시 시도해 주세요.", // The version could not be restored. Please try again.
  "artifact.openAsTab": "탭에서 열기", // Open as tab
  "artifact.closePanel": "미리보기 닫기", // Close preview
  "artifact.cardOpen": "열기", // Open
  "artifact.cardOpenTitle": "이 세션 옆에 열기", // Open beside this session
  "artifact.cardKind": "HTML 페이지", // HTML page
  "artifact.frameTitle": (name: string) => `${name} 미리보기`, // Preview of ${name}
  "newSession.menu": "새 세션…", // New Session…
  "newSession.heading": "무엇을 작업할까요?", // What should we work on?
  "newSession.terminalOnly": "터미널 보기만 지원", // Terminal view only
  "newSession.conversationOnly": "대화 보기만 지원", // Conversation view only
  "newSession.noConversationView": "이 에이전트는 대화 보기를 지원하지 않아 세션이 터미널 보기로 열립니다.", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "이 에이전트는 터미널 보기를 지원하지 않아 세션이 대화 보기로 열립니다.", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "첫 작업", // First task
  "newSession.placeholder": "작업을 설명하거나 질문하세요", // Describe a task or ask a question
  "newSession.enterHint": "Enter로 시작 · Shift+Enter로 줄 바꿈", // Enter to start · Shift+Enter for a new line
  "newSession.start": "시작", // Start
  "newSession.starting": "시작하는 중…", // Starting…
  "newSession.viewLabel": "보기", // View
  "newSession.worktreeHint": "이 세션을 별도 폴더의 전용 브랜치에서 실행합니다.", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "독립 워크트리를 만들려면 Git 저장소가 필요합니다.", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "워크트리 이름(선택)", // Worktree name (optional)
  "newSession.worktreeNameHint": "새 폴더와 브랜치 이름에 사용됩니다. 비워 두면 세션 이름을 사용합니다.", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "세션 유형",
  "newSession.typeTask": "작업",
  "newSession.typeProject": "프로젝트",
  "newSession.typeChat": "채팅",
  "newSession.typeTaskHint": "프로젝트를 고르지 않고 작업을 처리합니다. 프로젝트 가져오기 등에 쓸 수 있습니다.",
  "newSession.typeProjectHint": "프로젝트 폴더에서 작업합니다.",
  "newSession.typeChatHint": "프로젝트나 파일 없이 대화만 합니다.",
  "newSession.location": "프로젝트 또는 컬렉션",
  "newSession.locationSearch": "프로젝트 및 컬렉션 필터",
  "newSession.collectionOption": "컬렉션",
  "newSession.newTask": "새 작업 세션",
  "newSession.newChat": "새 채팅 세션",
  "systemCollection.projects": "프로젝트",
  "systemCollection.agents": "에이전트",
  "systemCollection.terminals": "터미널",
  "systemCollection.tasks": "작업",
  "systemCollection.chat": "채팅",
  "systemCollection.projectsHint": "모든 프로젝트입니다. 기본 제공 컬렉션이라 삭제할 수 없습니다.",
  "systemCollection.agentsHint": "터미널에서 실행 중인 에이전트입니다. 종료되면 목록에서 사라집니다.",
  "systemCollection.terminalsHint": "지금 실행 중인 터미널입니다.",
  "systemCollection.tasksHint": "어느 프로젝트에도 속하지 않는 작업 세션입니다.",
  "systemCollection.chatHint": "채팅 세션입니다.",
  "sidebarSection.nav": "사이드바 섹션",
  "sidebarSection.noTasks": "아직 작업 세션이 없습니다.",
  "sidebarSection.noChats": "아직 채팅 세션이 없습니다.",
  "sidebarSection.setDefaultView": "기본 보기로 설정",
  "sidebarSection.clearDefaultView": "기본 보기 해제",
  "sidebarSection.moveUp": "위로 이동",
  "sidebarSection.moveDown": "아래로 이동",
  "sidebarSection.addDividerAbove": "위에 구분선 추가",
  "sidebarSection.removeDividerAbove": "위의 구분선 제거",
  "sidebarSection.addDividerBelow": "아래에 구분선 추가",
  "sidebarSection.removeDividerBelow": "아래의 구분선 제거",
  "artifact.comment": "댓글", // Comment
  "artifact.commentTitle": "페이지 요소를 선택해 에이전트에게 댓글을 남깁니다", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "페이지에서 요소를 클릭해 댓글을 답니다. Esc로 종료합니다.", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `${target}에 댓글`, // Comment on ${target}
  "artifact.commentPlaceholder": "여기를 어떻게 바꿀까요?", // What should change here?
  "artifact.commentAdd": "댓글 추가", // Add comment
  "artifact.commentMore": "다른 요소에 댓글", // Comment on another element
  "artifact.commentRemove": "댓글 삭제", // Remove comment
  "artifact.showInPage": "페이지에서 보기", // Show in page
  "artifact.sendCommentsTitle": "이 페이지를 작성한 세션의 입력란에 댓글을 넣습니다", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "에이전트에게 보낼 수 있도록 댓글을 복사합니다", // Copy these comments to send to an agent
  "artifact.options": "시안", // Options
  "artifact.useOption": (id: string) => `${id} 사용`, // Use ${id}
  "artifact.useOptionTitle": "이 시안을 유지해 달라는 메시지를 이 페이지를 작성한 세션의 입력란에 넣습니다", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "이 시안을 유지해 달라는 메시지를 복사합니다", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "개요",
  "kb.sources": "출처",
  "kb.searchAll": "지식 및 노트 검색…",
  "kb.localHint": "이 컴퓨터의 Markdown 폴더입니다. 여기나 다른 편집기에서 편집할 수 있습니다.",
  "kb.archiveHint": "종료된 대화입니다. 남겨 둘 만한 대화는 지식 베이스에 추가하세요.",
  "kb.recent": "최근 업데이트",
  "kb.openArchived": "보관된 세션 열기",
  "kb.editDetails": "세부 정보 편집",
  "kb.moreActions": "추가 작업",
  "archive.allSessions": "모든 세션",
  "archive.projects": "프로젝트",
  "archive.allProjects": "모든 프로젝트",
  "archive.allAgents": "모든 에이전트",
  "archive.anyKnowledge": "지식 유무 전체",
  "archive.withKnowledge": "지식 베이스에 추가됨",
  "archive.withoutKnowledge": "아직 추가되지 않음",
  "archive.view": "보기",
  "archive.viewTree": "트리",
  "archive.viewTime": "날짜순",
  "archive.newest": "최신순",
  "archive.oldest": "오래된순",
  "archive.colSession": "세션",
  "archive.colProject": "프로젝트",
  "archive.colAgent": "에이전트",
  "archive.colKnowledge": "지식",
  "archive.colArchived": "보관일",
  "archive.restoreShort": "복원",
  "kb.needsAttention": (count: string) => `확인 필요 ${count}건`,
  "kb.statusAttention": "확인 필요",
  "kb.statusOrganized": "정리됨",
  "kb.organizedCount": (count: string) => `정리됨 ${count}개`,
  "kb.failedTimes": (count: string) => `${count}번 실패했습니다`,
  "kb.succeededAfter": (count: string) => `${count}번 실패한 후 성공했습니다`,
  "kb.fromSession": "원본 세션",
  "kb.showAllTags": "모든 태그 보기",
  "kb.inKnowledgeBase": (count: string) => `지식 베이스에 ${count}개`,
  "kb.entriesCount": (count: string) => `항목 ${count}개`,
  "kb.entriesFrom": (_count: string, sessions: string) => `개 항목 · 세션 ${sessions}개`,
  "kb.notesIn": (_count: string, folders: string) => `개 노트 · 폴더 ${folders}개`,
  "kb.sessionsIn": (_count: string, projects: string) => `개 세션 · 프로젝트 ${projects}개`,
  "kb.lastArchived": "최근 보관",
  "nb.notesWord": (_count: string) => "개 노트",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `세션 ${sessions}개 · 프로젝트 ${projects}개`,
  "archive.collapseAll": "모두 접기",
  "kb.andMore": (count: string) => `외 ${count}개`,
  "kb.searchEntries": "항목 검색…",
  "kb.updatedOn": (date: string) => `${date} 업데이트`,
  "archive.sessionsCount": (count: string) => `세션 ${count}개`,


  "gw.title": "Git 작업 공간",
  "gw.commitTemplate": "커밋 템플릿 불러오기",
  "gw.conflicts": "충돌 해결",
  ...assist,
  "plugins.title": "플러그인",
  "plugins.subtitle": "외부 VelaTerm 플러그인을 설치, 연결, 활성화 또는 다시 로드합니다. 각 플러그인은 독립된 백엔드 프로세스에서 실행되며 인터페이스를 동적으로 불러옵니다.",
  "plugins.installArchive": "아카이브에서 설치…",
  "plugins.linkDev": "로컬 플러그인 연결…",
  "plugins.localOnlyHint": "플러그인 설치, 연결 및 상태 전환은 로컬 호스트에서만 사용할 수 있습니다.",
  "plugins.archivePathPrompt": ".vlxplugin 또는 .zip 아카이브의 전체 경로를 입력하세요:",
  "plugins.devPathPrompt": "manifest.json이 포함된 로컬 플러그인 디렉터리의 전체 경로를 입력하세요:",
  "plugins.empty": "설치된 플러그인이 없습니다. .vlxplugin 아카이브를 설치하거나 로컬 플러그인 디렉터리를 연결해 시작하세요.",
  "plugins.sourceInstalled": "설치됨",
  "plugins.sourceBuiltin": "내장 플러그인",
  "plugins.sourceDev": "로컬 개발",
  "plugins.statusRunning": "실행 중",
  "plugins.statusStarting": "시작 중…",
  "plugins.statusDisabled": "비활성화됨",
  "plugins.statusStopped": "중지됨",
  "plugins.statusError": "오류",
  "plugins.enable": "활성화",
  "plugins.disable": "비활성화",
  "plugins.reload": "다시 로드",
  "plugins.restoreBuiltin": "내장 버전으로 복원",
  "plugins.uninstall": "제거",
  "plugins.uninstallConfirm": (name: string) => `"${name}" 플러그인을 제거하시겠습니까?`,
  "plugins.removeData": "이 플러그인의 로컬 데이터 디렉터리도 함께 삭제",
  "plugins.loadFailed": "플러그인 인터페이스를 불러오지 못했습니다",
  "ports.title": "포트", // Ports
  "ports.active": "전달됨", // Forwarded
  "ports.activeEmpty": "전달된 포트가 없습니다", // No forwarded ports
  "ports.detected": "감지됨", // Detected
  "ports.detectedEmpty": "수신 대기 중인 포트가 없습니다", // No listening ports found
  "ports.selectDetected": "포트 선택…", // Select a port…
  "ports.filterDetected": "포트 필터링…", // Filter ports…
  "ports.forwardDetected": "감지된 포트 전달", // Forward detected port
  "ports.detectionUnavailable": "이 호스트에서는 포트 감지를 사용할 수 없습니다", // Port detection is not available on this host
  "ports.manual": "포트 전달", // Forward a port
  "ports.portPlaceholder": "원격 포트", // Remote port
  "ports.forward": "전달", // Forward
  "ports.open": "브라우저에서 열기", // Open in browser
  "ports.stop": "중지", // Stop
  "ports.localChanged": (port) => `로컬 포트 ${port}이(가) 사용 중이어서 다른 로컬 포트를 사용합니다`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "사용할 수 없음 — VelaTerm을 업데이트하세요", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `잘못된 포트: ${port}`, // Invalid port: {port}
  "ports.missingPort": "포트를 입력하세요", // Enter a port
  "ports.unknownAction": (action) => `알 수 없는 작업: ${action}`, // Unknown action: {action}
  "ports.limit": (max) => `연결당 최대 ${max}개의 포트를 전달할 수 있습니다`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `포트 ${port}은(는) 전달되지 않았습니다`, // Port {port} is not forwarded
  "statusbar.ports": (n) => `전달된 포트 ${n}개`, // {n} forwarded ports
  "settings.showMobileRail": "사이드바에 모바일 앱 표시", // Mobile App in sidebar
  "settings.showMobileRailHint": "왼쪽 활동 바에 모바일 앱 바로 가기를 표시합니다.", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "「확인함」 표시 숨기기", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "확인함 세션의 보라색 점과 상태 표시줄의 「확인함」 개수를 숨깁니다. 사이드바의 확인함 필터는 그대로 유지됩니다.",
  "settings.deleteNativeAgentSession": "삭제 시 에이전트 원본 대화 함께 정리", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "삭제 확인 대화상자에서 Codex 스레드 보관 또는 Claude·Antigravity 대화 삭제 옵션을 기본적으로 선택합니다.",
  "tree.deleteNativeOption": (agents: string) =>
    `${agents}의 원본 대화도 함께 정리`,
  "tree.deleteNativeHintCodex":
    "Codex에서 스레드를 보관하여 활성 목록에서 제외합니다(복구 가능). 선택하지 않으면 VelaTerm에서만 삭제됩니다.",
  "tree.deleteNativeHintDelete":
    "에이전트에서 해당 대화를 영구적으로 삭제합니다. 선택하지 않으면 VelaTerm에서만 삭제됩니다.",
  "tree.deleteNativeHintMixed":
    "Codex 스레드는 보관하고 Claude·Antigravity 대화는 영구적으로 삭제합니다. 선택하지 않으면 VelaTerm에서만 삭제됩니다.",
  "mobileApp.railTitle": "모바일 앱", // Mobile App
  "mobileApp.eyebrow": "VELATERM 모바일", // VELATERM MOBILE
  "mobileApp.headline": "내 세션을 주머니 속에.", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "휴대폰에서 VelaTerm을 제어하세요. 자리를 비운 동안에도 에이전트 상태를 확인하고, 답변을 검토하고, 작업을 승인하거나 새로 시작할 수 있습니다.", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "지원 플랫폼", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "시작하기", // Get started
  "mobileApp.hideFromSidebar": "사이드바에서 숨기기", // Hide from sidebar
  "mobileApp.back": "뒤로", // Back
  "mobileApp.setupTitle": "휴대폰 연결", // Connect your phone
  "mobileApp.setupSubtitle":
    "VelaTerm 모바일 앱을 설치한 뒤 LAN, VelaTerm 계정 원격 접속 또는 SSH로 이 컴퓨터와 연결하세요.", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "1단계", // Step 1
  "mobileApp.step1Title": "VelaTerm 앱 받기", // Get the VelaTerm app
  "mobileApp.step1Desc": "iOS 또는 Android용 VelaTerm을 다운로드하거나 휴대폰 카메라로 QR 코드를 스캔하세요.", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "다운로드 페이지 열기", // Open download page
  "mobileApp.scanToDownload": "휴대폰으로 스캔", // Scan with your phone
  "mobileApp.step2Badge": "2단계", // Step 2
  "mobileApp.step2Title": "이 컴퓨터에 연결", // Connect to this computer
  "mobileApp.step2Desc": "휴대폰에서 이 기기의 세션에 접속할 방식을 선택하세요.", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "LAN 및 QR", // LAN & QR
  "mobileApp.methodAccount": "계정 원격", // Account Remote
  "mobileApp.methodSsh": "SSH", // SSH
  "mobileApp.lanDesktopOnly":
    "LAN 원격 접속은 VelaTerm 데스크톱 앱에서 시작할 수 있습니다. 컴퓨터에서 VelaTerm을 열어 서비스를 시작하고 페어링 QR 코드를 생성하세요.", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "계정 원격 공유는 VelaTerm 데스크톱 앱에서 관리합니다. 컴퓨터에서 로그인한 뒤 휴대폰으로 접근할 프로젝트나 세션을 선택하세요.", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "SSH로 연결", // Connect over SSH
  "mobileApp.sshDesc":
    "VelaTerm 모바일 앱에서 SSH를 선택하고 이 컴퓨터의 주소와 로그인 정보를 입력하세요. HTTP 포트를 노출하지 않고 안전한 SSH 터널로 직접 연결합니다.", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "VelaTerm 모바일 앱을 열고 ‘새 연결 → SSH’를 누릅니다.", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "이 컴퓨터의 호스트 이름 또는 IP 주소, SSH 포트, 사용자 이름을 입력합니다.", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "비밀번호 또는 OpenSSH Ed25519 개인 키로 인증합니다.", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4": "앱이 SSH를 통해 로컬 VelaTerm 서비스를 안전하게 전달하고 작업 공간을 엽니다.", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "이 컴퓨터", // This Computer
  "mobileApp.previewSample": "미리보기", // Preview
  "mobileApp.previewFilterAll": "전체", // All
  "mobileApp.previewFilterActive": "활성", // Active
  "mobileApp.previewFilterAttention": "확인 필요", // Attention
  "mobileApp.previewSectionAttention": "확인 필요", // Needs attention
  "mobileApp.previewSectionActive": "활성 세션", // Active
  "mobileApp.previewEmptyFilter": "일치하는 세션이 없습니다", // No matching sessions
  "mobileApp.previewStatusWorking": "작업 중", // working
  "mobileApp.previewStatusAsking": "입력 대기 중", // awaiting input
  "mobileApp.previewStatusWaiting": "응답 완료", // replied
  "mobileApp.previewStatusBackground": "백그라운드 실행 중", // running in background
  "mobileApp.previewStatusRunning": "실행 중", // running
  "mobileApp.previewStatusIdle": "준비됨", // ready
  "mobile.sessionActions": "세션 작업", // Session actions
  "mobile.sessionName": "세션 이름", // Session name
  "mobile.markRead": "읽음으로 표시", // Mark as read
  "mobile.clearMark": "표시 지우기", // Clear mark
  "mobile.pullToRefresh": "당겨서 새로고침", // Pull to refresh
  "mobile.releaseToRefresh": "놓아서 새로고침", // Release to refresh
  "mobile.wordWrap": "줄 바꿈", // Wrap lines
  "mobile.copyPath": "경로 복사", // Copy path
  "mobile.quickSwitch": "세션 전환", // Switch session
  "mobile.otherSessions": "기타 세션", // Other sessions
  "mobile.currentSession": "현재", // Current
  "changes.unifiedDiff": "통합 Diff", // Unified diff
  "mobile.attachMedia": "사진 또는 파일 추가", // Add photo or file
  "mobile.regionTitle": "서비스 지역", // Service region
  "mobile.regionGlobal": "글로벌 (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "중국 본토 (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "Global", // Global
  "mobile.regionChinaShort": "CN", // CN
  "mobile.passwordlessPairingDetected": "비밀번호 없는 종단간 암호화 페어링이 감지되었습니다", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "Ed25519 키 생성", // Generate Ed25519 key
  "mobile.importKeyFile": "키 파일 가져오기", // Import key file
  "mobile.keyGenerated": "새 Ed25519 키 쌍이 생성되었습니다. 연결하기 전에 서버에 공개 키를 등록하세요.", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "개인 키를 가져왔습니다.", // Private key imported.
  "mobile.generatedPublicKeyHint": "원격 서버의 ~/.ssh/authorized_keys에 다음 공개 키를 추가하세요:", // Add this public key...
  "mobile.copyPublicKey": "공개 키 복사", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "설정 명령 복사", // Copy setup command
  "mobile.publicKeyCopied": "클립보드에 복사되었습니다.", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `업데이트 v${version} 준비 완료`, // Update vX is ready
  "mobile.otaApplyNow": "재시작하여 적용", // Restart to apply
  "mobile.showSessions": "세션 목록 표시", // Show session list
  "mobile.hideSessions": "세션 목록 숨기기", // Hide session list
  "mobile.selectSessionHint": "시작할 세션을 목록에서 선택하세요.", // Select a session from the list to begin.
  "mobile.needsAttention": "확인 필요", // Needs attention
  "mobile.searchContent": "대화 전체 검색", // Search conversations
  "mobile.searchContentShort": "전체", // Content
  "mobile.searchContentPlaceholder": "모든 세션의 메시지 검색…", // Search across all session messages…
  "mobile.searchContentHint": "키워드를 입력하여 모든 세션의 대화 기록을 검색합니다.", // Enter keywords...
  "mobile.searchScopeLive": "활성 세션", // Active sessions
  "mobile.searchScopeAll": "전체 세션", // All sessions
  "mobile.searchFailed": "검색을 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도하세요.", // Search is temporarily unavailable.
  "mobile.noMatches": "일치하는 메시지가 없습니다.", // No matching messages found.
  "mobile.themeSwitchLight": "라이트 테마로 전환", // Switch to light theme
  "mobile.themeSwitchDark": "다크 테마로 전환", // Switch to dark theme
  "mobile.themeSwitchSystem": "시스템 테마 따르기", // Follow system theme
  "mobile.findInTerminal": "터미널에서 찾기", // Find in terminal
  "mobile.resetZoom": "초기화", // Reset
  "mobile.symbolsKey": "기호", // Symbols
  "mobile.pasteKey": "붙여넣기", // Paste
  "mobile.zoomIn": "확대", // Zoom in
  "mobile.termFontSize": "터미널 글꼴 크기", // Terminal font size
  "mobile.termFontSmaller": "터미널 글꼴 축소", // Decrease terminal font size
  "mobile.termFontLarger": "터미널 글꼴 확대", // Increase terminal font size
  "mobile.termFontReset": "초기화", // Reset
  "mobile.askingTerminalBanner": "터미널에서 확인 또는 권한 승인을 기다리고 있습니다.", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "터미널 열기", // Open terminal
  "mobile.linkActions": "링크 작업", // Link actions
  "mobile.linkOpen": "열기", // Open
  "mobile.linkType": "입력", // Type

  "explorer.view": "보기",
  "explorer.new": "새로 만들기",
  "explorer.more": "추가 작업",
  "explorer.editPath": "경로 편집",
  "explorer.running": "진행 중",
  "explorer.dropMove": "이동 위치",
  "explorer.dropCopy": "복사 위치",
  "explorer.dropUpload": "업로드 위치",
  "explorer.unavailable": "이 폴더에 접근할 수 없습니다.",
  "explorer.selectItem": (name: string) => `${name} 선택`,
  "explorer.title": "파일 관리자",
  "explorer.trash": "VelaTerm 휴지통",
  "explorer.newTab": "새 탭",
  "explorer.operations": "파일 작업",
  "explorer.up": "상위 폴더",
  "explorer.address": "위치",
  "explorer.search": "이 폴더와 하위 폴더 검색…",
  "explorer.favorites": "즐겨찾기",
  "explorer.favorite": "현재 폴더 추가",
  "explorer.unfavorite": "즐겨찾기에서 제거",
  "explorer.locations": "위치",
  "explorer.home": "홈",
  "explorer.desktop": "바탕 화면",
  "explorer.documents": "문서",
  "explorer.downloads": "다운로드",
  "explorer.pictures": "사진",
  "explorer.music": "음악",
  "explorer.videos": "동영상",
  "explorer.list": "목록 보기",
  "explorer.icons": "아이콘 보기",
  "explorer.sort": "정렬 기준",
  "explorer.name": "이름",
  "explorer.modified": "수정한 날짜",
  "explorer.size": "크기",
  "explorer.type": "유형",
  "explorer.ascending": "오름차순",
  "explorer.descending": "내림차순",
  "explorer.link": "심볼릭 링크",
  "explorer.folder": "폴더",
  "explorer.file": "파일",
  "explorer.items": (n: number) => `${n.toLocaleString()}개 항목`,
  "explorer.selected": (n: number) => `${n.toLocaleString()}개 선택됨`,
  "explorer.empty": "이 폴더는 비어 있습니다.",
  "explorer.noResults": "일치하는 파일이 없습니다.",
  "explorer.skipped": "건너뜀",
  "explorer.restore": "복원",
  "explorer.purge": "영구 삭제",
  "explorer.moveToTrash": "휴지통으로 이동",
  "explorer.move": "이동",
  "explorer.compress": "ZIP으로 압축",
  "explorer.extract": "압축 풀기",
  "explorer.properties": "속성",
  "explorer.created": "만든 날짜",
  "explorer.permissions": "권한",
  "explorer.openSystem": "기본 앱으로 열기",
  "explorer.uploadFolder": "폴더 업로드",
  "explorer.queued": "대기 중",
  "explorer.completed": "완료",
  "explorer.noOperations": "아직 파일 작업이 없습니다.",
  "explorer.conflict": "같은 이름의 항목이 있는 경우",
  "explorer.conflict.error": "충돌 알림",
  "explorer.conflict.skip": "건너뛰기",
  "explorer.conflict.keepBoth": "둘 다 유지",
  "explorer.conflict.replace": "바꾸기",
  "explorer.trashHint": "여기서 삭제한 항목은 VelaTerm 휴지통에 보관되며 원래 위치로 복원할 수 있습니다.",
  "explorer.purgeHint": "이 항목들을 영구적으로 삭제합니다. 이 작업은 취소할 수 없습니다.",
  "explorer.replaceHint": "바꾸기 전에 기존 항목을 VelaTerm 휴지통으로 이동합니다. 폴더는 병합하지 않고 통째로 바꿉니다.",
  "explorer.incomplete": "일부 항목을 읽을 수 없거나 검색 한도에 도달했습니다. 검색 범위를 좁히거나 하위 폴더를 여세요.",
  "explorer.previewLimit": "미디어 미리 보기는 최대 32 MB까지 지원합니다. 파일을 열거나 다운로드하여 확인하세요.",
  "explorer.clipboardEmpty": "먼저 파일 관리자에서 파일을 복사하거나 잘라내세요.",
  "explorer.folderConflict": "대상 폴더와 같은 이름의 파일이 이미 있습니다.",
  "explorer.sessions": "세션",
  "explorer.free": (size: string) => `${size} 사용 가능`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "변경 사항 포함",
  "explorer.git.M": "수정됨",
  "explorer.git.A": "추가됨",
  "explorer.git.D": "삭제됨",
  "explorer.git.R": "이름 변경됨",
  "explorer.git.U": "추적되지 않음",
  "explorer.git.C": "충돌",
  "explorer.ahead": (n: number) => `커밋 ${n}개 앞섬`,
  "explorer.behind": (n: number) => `커밋 ${n}개 뒤처짐`,
  "explorer.inspector": "검사기",
  "explorer.changes": "변경 사항",
  "explorer.info": "정보",
  "explorer.noSelection": "선택한 항목 없음",
  "explorer.notRepository": "이 파일은 Git 저장소에 있지 않습니다.",
  "explorer.binaryChanges": "이 바이너리 파일에 커밋되지 않은 변경 사항이 있습니다.",
  "explorer.noChanges": "커밋되지 않은 변경 사항 없음",
  "explorer.uncommitted": "커밋되지 않은 변경 사항",
  "explorer.diffTruncated": "변경 사항의 앞부분만 표시합니다.",
  "explorer.viewOptions": "보기 옵션",
  "explorer.clearSelection": "선택 해제",
  "explorer.columnsView": "열 보기",
  "explorer.dualPane": "두 창 보기",
  "explorer.paneLayout": "창 배치",
  "explorer.closePane": "이 창 닫기",
  "explorer.expandPane": "이 창 확대",
  "explorer.restorePanes": "분할 보기로 복원",
  "explorer.fkey.view": "미리보기",
  "explorer.fkey.edit": "편집",
  "explorer.fkey.switch": "창 전환",
  "explorer.openInTerminal": "현재 폴더를 터미널에서 열기",
  "explorer.link.button": "터미널 연결",
  "explorer.link.none": "실행 중인 터미널 없음",
  "explorer.link.unlink": "터미널 연결 해제",
  "explorer.link.linked": (name: string) => `${name}에 연결됨`,
  "explorer.link.follows": "터미널의 폴더를 따라감",
  "explorer.link.cdHere": "터미널을 이 폴더로 이동",
  "explorer.link.busy": "터미널에서 명령을 실행하는 중입니다.",
  "explorer.link.unavailable": "이 시스템에서는 터미널의 폴더를 읽을 수 없습니다.",
  "explorer.activity": "활동",
  "explorer.changes.others": "기타 변경 사항",
  "explorer.changes.count": (n: number) => `파일 ${n.toLocaleString()}개 변경됨`,
  "explorer.changes.openSession": "세션 열기",
  "explorer.changes.discardTitle": "변경 사항 버리기",
  "explorer.changes.discardHint": "선택한 파일은 마지막 커밋 상태로 돌아가고 새 파일은 삭제됩니다. 이 작업은 되돌릴 수 없습니다.",
  "explorer.changes.notRepository": "이 폴더는 Git 저장소에 있지 않습니다.",
  "explorer.search.names": "이름",
  "explorer.search.contents": "내용",
  "explorer.search.case": "대/소문자 구분",
  "explorer.search.word": "단어 단위로 일치",
  "explorer.search.regex": "정규식 사용",
  "explorer.search.kind": "종류",
  "explorer.search.anyKind": "모든 종류",
  "explorer.search.code": "코드",
  "explorer.search.documents": "문서",
  "explorer.search.images": "이미지",
  "explorer.search.media": "오디오 및 비디오",
  "explorer.search.archives": "압축 파일",
  "explorer.search.anyTime": "모든 기간",
  "explorer.search.today": "오늘",
  "explorer.search.week": "최근 7일",
  "explorer.search.month": "최근 30일",
  "explorer.search.year": "최근 1년",
  "explorer.search.skipDeps": "종속성 폴더 건너뛰기",
  "explorer.search.searching": "검색 중…",
  "explorer.search.summary": (m: number, f: number, s: string) => `파일 ${f.toLocaleString()}개에서 ${m.toLocaleString()}건 일치 · ${s}초`,
  "explorer.search.save": "검색 저장",
  "explorer.search.saved": "저장된 검색",
  "explorer.search.remove": "저장된 검색 삭제",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()}건 일치`,
  "explorer.search.moreFiles": (n: number) => `파일 ${n.toLocaleString()}개가 더 있지만 표시되지 않았습니다.`,

  "settings.setupWizard": "초기 설정 마법사",
  "settings.setupWizardHint": "테마, 글꼴 및 에이전트 프로젝트 가져오기를 위한 초기 설정 안내를 다시 엽니다.",
  "settings.setupWizardOpen": "설정 마법사 열기",

  "onboarding.ariaLabel": "VelaTerm 초기 설정 마법사",
  "onboarding.stepsAria": "설정 단계",
  "onboarding.skip": "건너뛰기",
  "onboarding.stepTheme": "테마",
  "onboarding.stepTypography": "글꼴",
  "onboarding.stepProjects": "프로젝트",
  "onboarding.stepReady": "준비 완료",
  "onboarding.themeTitle": "VelaTerm에 오신 것을 환영합니다",
  "onboarding.themeSubtitle": "터미널과 여러 AI 코딩 에이전트를 하나의 집중된 워크스페이스에서 관리하세요. 장시간 작업에도 편안한 테마를 먼저 선택해 보세요.",
  "onboarding.colorMode": "색상 모드",
  "onboarding.modeSystem": "시스템 설정",
  "onboarding.modeLight": "라이트",
  "onboarding.modeDark": "다크",
  "onboarding.themePalette": "테마 팔레트",
  "onboarding.accentColor": "강조 색상",
  "onboarding.typographyTitle": "글꼴 및 크기 조정",
  "onboarding.typographySubtitle": "인터페이스, 터미널, 대화 보기의 글꼴과 글자 크기를 취향에 맞게 설정합니다.",
  "onboarding.densityCompactDesc": "텍스트와 아이콘, 도구 모음을 작게 표시해 한 화면에 더 많은 내용 표시",
  "onboarding.densityRegularDesc": "일반 데스크톱 화면에 균형 잡힌 기본 크기",
  "onboarding.densityComfyDesc": "더 큰 텍스트와 아이콘, 컨트롤로 편안한 가독성",
  "onboarding.fontsHeading": "글꼴 및 크기",
  "onboarding.uiFontHint": "메뉴, 사이드바, 탭 및 대화 상자에 적용",
  "onboarding.monoFont": "터미널 및 코드 글꼴",
  "onboarding.monoFontHint": "터미널 출력, Diff 및 코드 블록에 적용",
  "onboarding.typographyFootnote": "인터페이스, 터미널, 대화 보기의 글꼴은 언제든지 설정에서 개별적으로 세밀하게 조정할 수 있습니다.",
  "onboarding.projectsTitle": "에이전트 프로젝트 가져오기",
  "onboarding.projectsSubtitle": "다른 AI 코딩 에이전트에서 작업하던 로컬 프로젝트와 기존 대화를 불러와 빈 화면 없이 바로 시작하세요.",
  "onboarding.importSessionsToggle": "기본 에이전트 대화 기록도 함께 가져오기",
  "onboarding.importSessionsHint": "기존 맥락을 유지한 채 VelaTerm에서 대화를 바로 이어갈 수 있습니다.",
  "onboarding.sessionsScopeAria": "프로젝트당 가져올 대화 수",
  "onboarding.sessionsRecent10": "프로젝트당 최근 10개",
  "onboarding.sessionsRecent5": "프로젝트당 최근 5개",
  "onboarding.sessionsAll": "모든 대화",
  "onboarding.discoveredCount": ({ count }: { count: number }) => `프로젝트 ${count}개 발견`,
  "onboarding.addLocalFolder": "로컬 폴더 추가…",
  "onboarding.searchProjects": "이름, 경로 또는 에이전트로 프로젝트 검색",
  "onboarding.scanningProjects": "로컬 에이전트 기록을 스캔하는 중…",
  "onboarding.noMatchingProjects": "필터와 일치하는 프로젝트가 없습니다.",
  "onboarding.noDiscoveredProjects": "이 기기에서 기존 에이전트 프로젝트 기록을 찾지 못했습니다. 로컬 폴더를 직접 추가해 시작해 보세요.",
  "onboarding.alreadyImported": "가져옴",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) => `세션 ${count}개`,
  "onboarding.latestSessionPreview": (title: string) => `최근: ${title}`,
  "onboarding.discoveryBoundaryNote": "자동 검색은 Claude Code, Codex, OpenCode, Kiro, Pi, OMP, ZCode, DeepSeek의 기본 기록을 스캔합니다. 로컬 워크스페이스 인덱스를 제공하지 않는 에이전트(Antigravity, Cursor, Copilot 등)도 폴더를 추가하면 바로 사용할 수 있습니다.",
  "onboarding.readyTitle": "워크스페이스가 준비되었습니다",
  "onboarding.readySubtitle": "설정이 모두 저장되었습니다. 첫 번째 작업을 시작할 방법을 선택하세요.",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `사이드바에 프로젝트 ${projects}개와 대화 ${sessions}개를 가져왔습니다.`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `사이드바에 프로젝트 ${projects}개를 추가했습니다.`,
  "onboarding.detectedAgentsTitle": "감지된 AI 에이전트",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) => `${count}개 준비됨`,
  "onboarding.noAgentsDetected": "아직 설치된 로컬 에이전트 CLI가 감지되지 않았습니다.",
  "onboarding.agentsInstallHint": "언제든지 설정 → 에이전트에서 Antigravity, Claude Code, Codex 등의 에이전트를 설치하거나 업데이트할 수 있습니다.",
  "onboarding.launchpadTitle": "시작 방법 선택",
  "onboarding.actionResumeLatest": "최근 가져온 대화 이어가기",
  "onboarding.actionNewSession": "새 AI 세션 시작",
  "onboarding.actionNewSessionDesc": "에이전트와 모델을 선택하고 첫 작업을 바로 시작합니다",
  "onboarding.actionEnterWorkspace": "워크스페이스로 이동",
  "onboarding.actionEnterWorkspaceDesc": "사이드바, 터미널, 패널을 자유롭게 둘러봅니다",
  "onboarding.back": "이전",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `${current} / ${total}단계`,
  "onboarding.nextTypography": "다음: 글꼴",
  "onboarding.nextProjects": "다음: 프로젝트 가져오기",
  "onboarding.importing": "가져오는 중…",
  "onboarding.importAndContinue": ({ count }: { count: number }) => `프로젝트 ${count}개 가져오고 계속`,
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `프로젝트 ${projects}개 · 세션 ${sessions}개 가져오기`,
  "onboarding.agentFilterLabel": "에이전트 유형별 선택",
  "onboarding.agentFilterAll": "전체",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `세션 ${selected} / ${total}개 선택`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `가져올 세션 (${selected} / ${total})`,
  "onboarding.selectAllSessions": "전체 선택",
  "onboarding.clearSessions": "해제",
  "onboarding.noAgentsSelected": "위에서 에이전트를 하나 이상 선택하면 해당 프로젝트와 세션이 표시됩니다.",
  "onboarding.continueWithoutImport": "계속",
  "onboarding.finish": "VelaTerm 시작하기",
  "onboarding.previewAria": "실시간 워크스페이스 미리보기",
  "onboarding.previewLabel": "실시간 미리보기",
  "onboarding.previewSearch": "세션 및 명령 검색…",
  "onboarding.previewProjectsHeading": "프로젝트",
  "onboarding.previewSessionOne": "인증 미들웨어 수정",
  "onboarding.previewSessionTwo": "API 스키마 검토",
  "onboarding.previewUserPrompt": "실패한 테스트를 요약하고 깔끔한 수정 방안을 제안해 주세요.",
  "onboarding.previewAssistantReply": "토큰 갱신 로직에서 원인을 찾았습니다. 패치 후 모든 테스트가 통과합니다:",
  "onboarding.previewFootnote": "변경 사항은 즉시 적용되며 모든 창에서 자동으로 동기화됩니다.",
  "scheduler.title": "예약 작업",
  "scheduler.subtitle": "로컬 시계 일정에 따라 일반 셸 명령과 AI 에이전트 세션을 자동으로 실행합니다.",
  "scheduler.overview": "개요",
  "scheduler.back": "뒤로",
  "scheduler.saving": "저장 중…",
  "scheduler.searchPlaceholder": "예약 작업 검색…",
  "scheduler.filterKind": "작업 유형별 필터",
  "scheduler.filterAll": "전체",
  "scheduler.kindCommand": "명령",
  "scheduler.kindCommandDesc": "프로젝트 또는 디렉터리에서 셸 명령이나 스크립트를 실행하고 로그를 기록합니다.",
  "scheduler.kindAgent": "AI 에이전트",
  "scheduler.kindAgentDesc": "Antigravity, Claude, Codex 등 대화 지원 에이전트로 프롬프트를 예약 실행합니다.",
  "scheduler.newTask": "새 예약 작업",
  "scheduler.editTask": "예약 작업 편집",
  "scheduler.newCommandTask": "새 명령 작업",
  "scheduler.newAgentTask": "새 에이전트 작업",
  "scheduler.emptyTitle": "등록된 예약 작업이 없습니다",
  "scheduler.emptyDesc": "Cron, 고정 간격 또는 일회성 일정으로 자동 실행할 명령 작업이나 에이전트 작업을 만들어 보세요.",
  "scheduler.noMatches": "일치하는 작업이 없습니다",
  "scheduler.kpiTotal": "전체 작업",
  "scheduler.kpiEnabled": "활성",
  "scheduler.kpiRunning": "실행 중",
  "scheduler.kpiFailed": "최근 오류",
  "scheduler.tasksHeading": "작업 목록",
  "scheduler.recentRunsHeading": "최근 실행 기록",
  "scheduler.configHeading": "설정",
  "scheduler.historyHeading": "실행 이력",
  "scheduler.noRunsYet": "이 작업은 아직 실행되지 않았습니다.",
  "scheduler.taskNotFound": "예약 작업을 찾을 수 없습니다.",
  "scheduler.runNow": "지금 실행",
  "scheduler.cancelRun": "실행 취소",
  "scheduler.enable": "활성화",
  "scheduler.disable": "일시 중지",
  "scheduler.confirmDelete": "삭제 확인",
  "scheduler.nextRun": "다음 실행",
  "scheduler.lastRun": "마지막 실행",
  "scheduler.runCount": "총 실행 횟수",
  "scheduler.openSession": "세션 열기",
  "scheduler.showOutput": "출력 보기",
  "scheduler.hideOutput": "출력 숨기기",
  "scheduler.outputLabel": "출력",
  "scheduler.sectionType": "작업 유형",
  "scheduler.sectionBasic": "기본 정보",
  "scheduler.sectionSchedule": "일정",
  "scheduler.sectionCommand": "명령 설정",
  "scheduler.sectionAgent": "에이전트 설정",
  "scheduler.fieldName": "이름",
  "scheduler.namePlaceholderCommand": "예: 매일 디스크 용량 점검",
  "scheduler.namePlaceholderAgent": "예: 평일 PR 요약 리뷰",
  "scheduler.fieldDescription": "설명",
  "scheduler.descriptionPlaceholder": "선택 사항: 작업 용도 메모",
  "scheduler.fieldEnabled": "생성 직후 일정 활성화",
  "scheduler.scheduleCron": "Cron",
  "scheduler.scheduleInterval": "고정 간격",
  "scheduler.scheduleOnce": "일회성",
  "scheduler.preset5m": "5분마다",
  "scheduler.presetHourly": "매시간",
  "scheduler.presetDaily9": "매일 09:00",
  "scheduler.presetWeekdays9": "평일 09:00",
  "scheduler.presetWeeklyMon": "매주 월요일 09:00",
  "scheduler.fieldCronExpr": "Cron 표현식",
  "scheduler.cronHint": "표준 5필드 형식: 분 시 일 월 요일(로컬 시간) 또는 @hourly / @daily / @weekly.",
  "scheduler.cronRequired": "5필드 Cron 표현식을 입력하세요.",
  "scheduler.nextRunsPreview": "예정된 실행 시각",
  "scheduler.fieldIntervalValue": "실행 간격",
  "scheduler.fieldIntervalUnit": "단위",
  "scheduler.unitMinutes": "분",
  "scheduler.unitHours": "시간",
  "scheduler.unitDays": "일",
  "scheduler.fieldOnceAt": "실행 시각",
  "scheduler.onceHint": "지정한 로컬 날짜와 시각에 한 번 실행한 뒤 자동으로 일시 중지됩니다.",
  "scheduler.fieldMissedPolicy": "오프라인 시 누락 처리",
  "scheduler.missedPolicyHint": "절전 모드이거나 앱이 종료된 동안 놓친 일정이 있을 때 복구 동작을 설정합니다.",
  "scheduler.missedSkip": "놓친 실행 건너뛰기",
  "scheduler.missedRunOnce": "절전 해제 또는 시작 시 1회 실행",
  "scheduler.fieldProject": "프로젝트",
  "scheduler.noProject": "없음",
  "scheduler.fieldCwd": "작업 디렉터리",
  "scheduler.cwdHint": "비워 두면 선택한 프로젝트 폴더 또는 홈 디렉터리를 사용합니다.",
  "scheduler.fieldCommand": "셸 명령",
  "scheduler.commandPlaceholder": "echo \"상태 점검 통과\"",
  "scheduler.fieldShell": "셸",
  "scheduler.defaultShell": "기본 셸",
  "scheduler.fieldTimeout": "제한 시간(초)",
  "scheduler.fieldAgent": "에이전트",
  "scheduler.selectAgent": "에이전트 선택",
  "scheduler.fieldSessionMode": "세션 모드",
  "scheduler.sessionModeHint": "실행마다 새 세션을 생성할지, 기존 세션을 계속 재사용할지 선택합니다.",
  "scheduler.sessionModeNew": "실행마다 새 세션 생성",
  "scheduler.sessionModeReuse": "동일 세션 재사용",
  "scheduler.fieldTargetSession": "대상 세션",
  "scheduler.autoCreateSession": "첫 실행 시 자동 생성",
  "scheduler.fieldPrompt": "프롬프트",
  "scheduler.promptPlaceholder": "실행 시 에이전트가 수행할 작업을 입력하세요…",
  "scheduler.statusScheduled": "예약됨",
  "scheduler.statusPaused": "일시 중지됨",
  "scheduler.status.running": "실행 중",
  "scheduler.status.success": "성공",
  "scheduler.status.error": "실패",
  "scheduler.status.cancelled": "취소됨",
  "scheduler.status.timeout": "시간 초과",
  "scheduler.trigger.schedule": "예약",
  "scheduler.trigger.manual": "수동",
  "scheduler.trigger.catchup": "보충 실행",
  "scheduler.trigger.cli": "CLI",
  "scheduler.everySeconds": (n: number) => `${n}초마다`,
  "scheduler.everyMinutes": (n: number) => `${n}분마다`,
  "scheduler.everyHours": (n: number) => `${n}시간마다`,
  "scheduler.everyDays": (n: number) => `${n}일마다`,
  "scheduler.errorNameRequired": "작업 이름을 입력하세요.",
  "scheduler.errorIntervalInvalid": "유효한 양수 간격을 입력하세요.",
  "scheduler.errorOnceInvalid": "유효한 날짜와 시각을 선택하세요.",
  "scheduler.errorCommandRequired": "셸 명령을 입력하세요.",
  "scheduler.errorAgentRequired": "에이전트를 선택하세요.",
  "scheduler.errorPromptRequired": "에이전트 프롬프트를 입력하세요.",
  "tree.gitOpenPanel": "Git 패널 열기",
  "tree.gitSwitchBranchMenu": "브랜치 전환 / 새 브랜치…",
  "tree.gitSwitchBranchTitle": "브랜치 전환 또는 생성",
  "tree.gitCurrentBranch": (branch: string) => `현재 브랜치: ${branch}`,
  "tree.gitDetachedHead": "분리된 HEAD",
  "tree.gitSwitchTab": "브랜치 전환",
  "tree.gitCreateBranchTab": "새 브랜치",
  "tree.gitTargetBranchLabel": "대상 브랜치",
  "tree.gitNewBranchNameLabel": "브랜치 이름",
  "tree.gitBaseBranchLabel": "기준 브랜치",
  "tree.gitBranchCurrentTag": "현재",
  "tree.gitBranchWorktreeTag": "worktree에서 사용 중",
  "tree.gitNoOtherBranches": "전환할 수 있는 다른 로컬 브랜치가 없습니다.",
  "tree.gitSwitchConfirm": "브랜치 전환",
  "tree.gitCreateBranchConfirm": "생성 및 전환",
  "tree.gitBranchExists": (branch: string) => `"${branch}" 브랜치가 이미 존재합니다.`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `"${branch}" 브랜치가 이미 다른 worktree에서 체크아웃되어 있습니다.`,
  "tree.gitBranchDirtyError": "커밋하지 않은 변경 사항이 덮어써질 수 있어 브랜치를 전환할 수 없습니다. 먼저 커밋하거나 변경 사항을 버리세요.",
  "tree.gitBranchInvalidName": "유효한 브랜치 이름을 입력하세요.",
  "tree.gitBranchNotFound": "선택한 브랜치를 찾을 수 없습니다.",
  "tree.gitBranchSwitchFailed": "지금은 브랜치를 전환할 수 없습니다. 커밋하지 않은 변경 사항이나 진행 중인 Git 작업을 확인한 뒤 다시 시도하세요.",
  "tree.gitFetchDone": "원격 저장소의 최신 정보를 가져왔습니다.",
  "tree.gitPullDone": "최신 변경 사항을 끌어왔습니다.",
  "tree.gitPushDone": "원격 저장소로 커밋을 푸시했습니다.",
  "tree.gitPullDiverged": "로컬과 원격 브랜치가 분기되었습니다. Git 패널을 열어 리베이스 또는 병합 방식으로 끌어오세요.",
  "tree.gitPushRejected": "원격 저장소에 더 최신 커밋이 있습니다. 먼저 끌어온 뒤 다시 푸시하세요.",
  "tree.gitNoRemote": "원격 저장소 또는 업스트림 브랜치가 설정되어 있지 않습니다.",
  "tree.gitSyncDirtyError": "커밋하지 않은 변경 사항 때문에 이 작업을 진행할 수 없습니다. 먼저 Git 패널에서 커밋하거나 버리세요.",
  "tree.gitSyncFailed": "동기화를 완료하지 못했습니다. 네트워크 연결을 확인하거나 Git 패널을 열어 상태를 확인하세요.",
  "settings.chatPromptSuggestions": "프롬프트 제안",
  "settings.chatPromptSuggestionsHint": "Claude Code에서 다음 메시지 제안을 표시합니다. 제안 생성 설정은 다음에 Claude Code를 시작할 때 적용됩니다.",
  "chat.promptSuggestionHint": "Tab으로 삽입",
  "plugins.uploadArchive": "아카이브 업로드…",
  "connect.passwordlessDetected": "비밀번호가 필요 없는 종단간 암호화 페어링 링크가 감지되었습니다.",
  "remoteClose.title": (host: string) => `${host} 연결 해제`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(`실행 중인 에이전트 세션 ${agents}개`);
    if (terminals > 0) parts.push(`실행 중인 터미널 ${terminals}개`);
    return parts.length > 0 ? `이 호스트에 ${parts.join(" 및 ")}가 있습니다.` : "이 호스트에 실행 중인 세션이 있습니다.";
  },
  "remoteClose.body": "\"서버 중지\"를 선택하면 원격 서비스를 종료하고 이 작업 공간의 모든 활성 세션을 끝냅니다. \"백그라운드 유지\"를 선택하면 이 창만 닫히며 다음 연결 시 기존 세션이 그대로 유지됩니다.",
  "remoteClose.rememberKeep": "이 호스트는 항상 백그라운드에서 유지",
  "remoteClose.rememberKeepHint": "다음에 창을 닫을 때 확인하지 않고 원격 서버를 유지한 채 연결을 해제합니다.",
  "remoteClose.stopServer": "서버 중지",
  "remoteClose.keepRunning": "백그라운드 유지",
  "conn.sshServerStopped": "원격 서버가 중지되었습니다(호스트가 재시작되었을 수 있습니다).",
  "conn.restartServer": "서버 재시작 및 재연결",
};

export default ko;
