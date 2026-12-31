//! Brazilian Portuguese dictionary. Each entry includes its English source in a trailing review comment; en.ts enforces the complete key set.

import type en from "./en";
import assist from "../assist/pt-BR.ts";

const ptBR: typeof en = {
  "panel.turnStats": "Estatísticas do turno",
  "panel.fileCount": (n: number) => n === 1 ? "1 arquivo" : `${n} arquivos`,
  "panel.showChangedFiles": "Mostrar os arquivos alterados neste turno",
  "panel.noFilesChanged": "Nenhum arquivo foi editado neste turno.",
  "panel.shellEditsNotListed": "Alterações feitas por comandos de shell não são listadas.",
  "panel.usageShowScope": (scope: string) => `Mostrar ${scope}`,
  "panel.usageHideScope": (scope: string) => `Ocultar ${scope}`,
  "panel.droid.sessionTitle": "Uso da sessão",
  "panel.droid.credits": "créditos",
  "panel.droid.tokens": "tokens",
  "panel.droid.note": "Créditos Factory e tokens desta conversa, incluindo seus subagentes. Conversas com seus próprios modelos (BYOK) registram 0 crédito; os tokens continuam sendo contados.",
  "panel.droid.waiting": "Aparece após a primeira resposta",
  "panel.amp.sessionTitle": "Cobrança da sessão",
  "panel.amp.cost": "custo",
  "panel.amp.tokens": "tokens",
  "panel.amp.requests": "requisições",
  "panel.amp.costNote": "Somente o que a própria Amp cobrou; o uso por assinatura vinculada ou sua própria chave de API não é incluído.",
  "panel.amp.waiting": "Aparece após a primeira resposta",
  "translation.swap": "Trocar idiomas",
  "translation.openai": "Compatível com OpenAI",
  "translation.bing": "Bing Tradutor (sem chave de API)",
  "translation.bingHint": "Tradução gratuita com o Bing. Não é necessário ter uma chave de API nem uma conta Microsoft.",
  "translation.google": "Google Tradutor (sem chave de API)",
  "translation.googleHint": "Tradução gratuita com o Google. Não é necessário ter uma chave de API nem uma conta do Google.",
  "translation.rateLimited": "Há muitas solicitações de tradução. Tente novamente mais tarde.",
  "translation.saved": "Configuração salva.",

  "translation.title": "Tradução",
  "translation.enable": "Ativar tradução",
  "translation.visibility": "Os controles de tradução aparecem nas conversas quando este recurso está ativado.",
  "translation.defaultEnabled": "Ativar tradução por padrão",
  "translation.defaultEnabledHint": "Aplica-se às conversas sem preferências de tradução salvas. As alterações são salvas automaticamente.",
  "translation.conversationKinds": "Tipos de agente das conversas",
  "translation.conversationKindsHint": "Os controles de tradução e a tradução automática se aplicam apenas às conversas com os tipos de agente selecionados. As alterações são salvas automaticamente.",
  "translation.chooseConversationKinds": "Selecionar tipos de agente",
  "translation.allConversationKinds": "Todos os tipos de agente",
  "translation.kindSaveFailed": "Não foi possível salvar os tipos de agente. Sua seleção ainda não foi salva.",
  "translation.noConversationKinds": "Nenhum tipo de agente selecionado. As opções de tradução ficam ocultas em todas as conversas.",
  "translation.engine": "Mecanismo de tradução",
  "translation.api": "Serviço de API",
  "translation.service": "Serviço salvo",
  "translation.newService": "Adicionar serviço",
  "translation.editService": "Editar serviço",
  "translation.name": "Nome do serviço",
  "translation.protocol": "Protocolo",
  "translation.apiKey": "Chave de API",
  "translation.copyKey": "Copiar chave de API",
  "translation.keyCopied": "Chave de API copiada",
  "translation.showKey": "Mostrar chave de API",
  "translation.hideKey": "Ocultar chave de API",
  "translation.keyConfigured": "Chave de API configurada",
  "translation.keyNotConfigured": "Nenhuma chave de API configurada",
  "translation.deleteServiceConfirm": "Excluir este serviço e sua chave de API salva?",
  "translation.saveConfig": "Salvar configuração",
  "translation.test": "Testar conexão",
  "translation.testHint": "Traduz o exemplo em inglês “Connection test.” para alemão usando a configuração salva.",
  "translation.testSuccess": "Teste de conexão concluído com sucesso.",
  "translation.hostOnly": "Configure os serviços de tradução no aplicativo de desktop do host.",
  "translation.configure": "Configure a tradução nas Configurações.",
  "translation.languages": "Idiomas de tradução",
  "translation.moreSettings": "Mais configurações",
  "translation.source": "Idioma de origem",
 "translation.target": "Idioma de destino",
  "translation.chooseTarget": "Selecione um idioma de destino antes de traduzir.",
  "translation.auto": "Detectar automaticamente",
  "translation.outgoing": "Traduzir antes de enviar",
  "translation.replies": "Traduzir respostas",
  "translation.replySource": "Idioma de origem das respostas",
  "translation.replyTarget": "Idioma de destino das respostas",
  "translation.replyDisplay": "Exibição das respostas",
  "translation.original": "Original",
  "translation.translation": "Tradução",
  "translation.both": "Ambos",
  "translation.immersive": "Exibição intercalada",
  "translation.copyBoth": "Copiar original e tradução",
  "translation.copyTranslation": "Copiar tradução",
  "translation.copiedBoth": "Original e tradução copiados",
  "translation.copiedTranslation": "Tradução copiada",
  "translation.duration": (time: string) => `Tempo de tradução: ${time}`,
  "translation.translating": "Traduzindo…",
  "translation.failed": "A tradução falhou. A mensagem não foi enviada.",
  "translation.canceled": "Tradução cancelada. A mensagem não foi enviada.",
  "translation.cancel": "Cancelar tradução",
  "translation.retry": "Tentar traduzir novamente",
  "translation.sendOriginal": "Enviar original",
  "translation.sent": "Tradução enviada",
  "translation.showSent": "Mostrar tradução enviada",
  "translation.hideSent": "Ocultar tradução enviada",
  "translation.stale": "Esta tradução corresponde a um texto, a idiomas ou a uma configuração anterior.",
  "translation.unavailable": "A tradução está indisponível. Verifique o agente ou serviço selecionado.",
  "translation.invalid": "Revise a configuração de tradução e os idiomas selecionados.",
  "translation.structure": "A tradução não preservou a estrutura da mensagem. Tente novamente.",
  "translation.network": "O serviço de tradução está indisponível. Tente novamente.",
  "translation.paymentRequired": "O serviço de tradução exige um pagamento (HTTP 402). Verifique o saldo ou o status dos pagamentos da sua conta de API.",

  "tree.orchestrationMenu": "Sessão de orquestração",
  "tree.orchestrationInfo": "Informações da orquestração",
  "tree.newPlanExecuteSession": "Nova sessão de orquestração…",
  "tree.bindPlanExecuteWorkflow": "Definir como sessão de orquestração…",
  "tree.bindAsExecutorWorkflow": "Definir como sessão de execução…",
  "tree.bindPlanExecuteSelected": "Definir selecionadas como orquestração…",
  "tree.bindAsExecutorsSelected": "Definir selecionadas como sessões de execução…",
  "bindPlanExecute.title": "Vincular fluxo de orquestração",
  "bindPlanExecute.intro": "Defina uma conversa existente como sessão de comando e, opcionalmente, vincule conversas existentes como sessões de execução.",
  "bindPlanExecute.planSessionLabel": "Sessão de comando",
  "bindPlanExecute.planPlaceholder": "Selecionar sessão de comando…",
  "bindPlanExecute.planSessionHint": "Escolha uma sessão na visualização de conversa para comandar a orquestração e receber relatórios de execução.",
  "bindPlanExecute.execSessionsLabel": "Sessões de execução",
  "bindPlanExecute.execPlaceholder": "Nenhuma (criar ao atribuir)",
  "bindPlanExecute.execSummary": (n: number) => `${n} sessões de execução selecionadas`,
  "bindPlanExecute.execHintNone": "Deixe vazio para criar sessões de execução quando a sessão de comando atribuir tarefas.",
  "bindPlanExecute.execHintSingle": "A sessão de execução selecionada será reutilizada diretamente como executora de tarefa única.",
  "bindPlanExecute.execHintMultiple": (n: number) => `${n} sessões de execução serão vinculadas como fluxos de tarefas paralelos sob esta sessão de comando.`,
  "bindPlanExecute.execHintExtend": (n: number) => `Selecione pelo menos uma sessão de execução para adicionar a esta orquestração ativa (até ${n} adicionais simultâneas; tarefas concluídas liberam vagas).`,
  "bindPlanExecute.execLimitError": (n: number) => `É possível manter no máximo ${n} sessões de execução ativas ao mesmo tempo.`,
  "bindPlanExecute.tagChild": "Subsessão",
  "bindPlanExecute.tagExtendable": "Adicionar executoras",
  "bindPlanExecute.tagInWorkflow": "Em orquestração ativa",
  "bindPlanExecute.tagNotChat": "Não é visualização de conversa",
  "bindPlanExecute.tagUnsupported": "Agente não compatível",
  "bindPlanExecute.reparentLabel": "Mover sessões de execução para abaixo da sessão de comando",
  "bindPlanExecute.reparentHint": "Organiza na árvore lateral as sessões de execução do mesmo projeto como subsessões diretas da sessão de comando.",
  "bindPlanExecute.activeWorkflowNotice": (tasks: number, remaining: number) => `Esta sessão de comando já possui uma orquestração ativa (${tasks} tarefas ativas; até ${remaining} adicionais podem rodar simultaneamente).`,
  "bindPlanExecute.lockedReviewEnabled": "A revisão independente está ativada e bloqueada para esta orquestração.",
  "bindPlanExecute.lockedReviewDisabled": "A revisão independente está desativada e bloqueada para esta orquestração.",
  "bindPlanExecute.lockedReviewLegacy": "Esta orquestração usa o protocolo legado de comando e revisão.",
  "bindPlanExecute.promptLabel": "Tarefa ou instruções adicionais (opcional)",
  "bindPlanExecute.promptHint": "Opcional. Deixe em branco para continuar a partir do contexto atual da sessão de comando.",
  "bindPlanExecute.submit": "Vincular orquestração",
  "bindPlanExecute.submitExtend": "Adicionar sessões de execução",
  "bindPlanExecute.binding": "Vinculando…",
  "bindPlanExecute.footerHint": "As conversas existentes permanecem intactas e recebem as instruções do protocolo de orquestração.",
  "bindPlanExecute.plannerRequired": "Selecione uma sessão de comando elegível.",
  "bindPlanExecute.extendExecRequired": "Selecione pelo menos uma sessão de execução para adicionar à orquestração ativa.",
  "bindPlanExecute.deliveryBlocked": "A orquestração foi salva, mas não foi possível notificar a sessão de comando. Tente novamente.",
  "orchInfo.title": "Detalhes da orquestração",
  "orchInfo.intro": "Consulte as sessões de comando, revisão e execução que participam desta orquestração.",
  "orchInfo.refresh": "Atualizar",
  "orchInfo.loading": "Carregando detalhes da orquestração…",
  "orchInfo.loadFailed": "Não foi possível carregar os detalhes da orquestração no momento. Tente novamente.",
  "orchInfo.empty": "Esta sessão não pertence a nenhum fluxo de orquestração.",
  "orchInfo.workflowsLabel": "Fluxos de orquestração",
  "orchInfo.workflowTab": (n: number) => `Fluxo #${n}`,
  "orchInfo.workflowId": "ID do fluxo",
  "orchInfo.copyWorkflowId": "Copiar ID do fluxo",
  "orchInfo.copySessionId": "Copiar ID da sessão",
  "orchInfo.round": (n: number) => `Rodada ${n}`,
  "orchInfo.currentSession": "Atual",
  "orchInfo.archived": "Arquivada",
  "orchInfo.sessionMissing": "Esta sessão não está mais disponível.",
  "orchInfo.queuedCount": (n: number) => `${n} na fila`,
  "orchInfo.worktreeLabel": (name: string) => `Worktree: ${name}`,
  "orchInfo.plannerRole": "Sessão de comando",
  "orchInfo.reviewerRole": "Sessão de revisão",
  "orchInfo.executorsRole": "Sessões de execução",
  "orchInfo.ownerRole": "Sessão iniciadora",
  "orchInfo.executorCount": (n: number) => `${n} no total`,
  "orchInfo.reviewerPending": "Ainda não foi criada. Será criada automaticamente quando um relatório de execução for enviado.",
  "orchInfo.reviewerDisabled": "A revisão independente está desativada para esta orquestração.",
  "orchInfo.reviewerLegacy": "Modo legado: a revisão é feita diretamente pela sessão de comando.",
  "orchInfo.executorPending": "Ainda não foi criada. Será criada automaticamente quando a sessão de comando atribuir uma tarefa.",
  "orchInfo.taskLabel": "Tarefa",
  "orchInfo.summaryLabel": "Resumo",
  "orchInfo.footerHint": "Abra qualquer sessão ativa acima para ver a conversa diretamente.",
  "orchInfo.state.planning": "Planejando",
  "orchInfo.state.executing": "Executando",
  "orchInfo.state.reported": "Reportado",
  "orchInfo.state.reviewing": "Em revisão",
  "orchInfo.state.summarizing": "Resumindo",
  "orchInfo.state.awaitingConfirmation": "Aguardando confirmação",
  "orchInfo.state.blocked": "Bloqueada",
  "orchInfo.state.completed": "Concluída",
  "orchInfo.state.stopped": "Interrompida",
  "orchInfo.reviewMode.enabled": "Revisão independente ativada",
  "orchInfo.reviewMode.disabled": "Revisão independente desativada",
  "orchInfo.reviewMode.legacy": "Comando e revisão legados",
  "orchInfo.reviewStatus.pending": "Revisão pendente",
  "orchInfo.reviewStatus.passed": "Revisão aprovada",
  "orchInfo.reviewStatus.changesRequested": "Alterações solicitadas",
  "orchInfo.reviewStatus.blocked": "Revisão bloqueada",
  "orchInfo.worktree.shared": "Worktree compartilhado",
  "orchInfo.worktree.each": "Worktrees separados",
  "launch.splitTasks": "Dividir automaticamente em várias tarefas",
  "launch.splitTasksHint": "A sessão de comando propõe tarefas independentes. Revise as instruções, os agentes, os modelos e o esforço de raciocínio antes de iniciar a execução.",
  "launch.splitReview": "Revisar tarefas de execução",
  "launch.splitReviewHint": "A sessão de comando coordena todas as tarefas. A revisão independente segue as configurações da orquestração. A execução começa após sua confirmação.",
  "launch.splitConfirmed": "Estas tarefas já foram confirmadas.",
  "launch.splitClosed": "Esta proposta não está mais aguardando confirmação.",
  "launch.splitRetry": "Tentar reenviar as mensagens pendentes",
  "launch.splitSharedDirectory": "Todas as sessões de execução usam o diretório de trabalho da sessão de comando e compartilham sua árvore de trabalho quando ela está habilitada.",
  "launch.createIn": "Criar em",
  "launch.workingDirectory": "Caminho do diretório de trabalho",
  "launch.createAndStart": "Criar e iniciar",
  "launch.planExecuteTaskHint": "Descreva a tarefa, os requisitos e os critérios de aceitação para a sessão de comando.",
  "launch.planExecuteResult": "A sessão de comando inicia primeiro e cria a sessão de execução quando o plano está pronto.",
  "launch.planExecuteWorktreeHint": "Os novos worktrees partem do commit atual, sem alterações não commitadas. Se a criação falhar, a sessão correspondente não será iniciada.",
  "launch.workflowDirectorySharedHint": "Todas as sessões de orquestração compartilham um novo diretório e uma nova branch.",
  "launch.workflowDirectoryEachHint": "A sessão de comando e cada sessão de execução têm seu próprio worktree e sua própria branch.",
  "launch.legacyPlanTitle": "Comando e revisão",
  "launch.planTitle": "Comando",
  "launch.reviewTitle": "Revisão",
  "launch.reviewEnabled": "Ativar revisão independente",
  "launch.reviewEnabledHint": "Um revisor separado verifica os relatórios e solicita correções. A sessão de comando acompanha o progresso e resume a entrega.",
  "launch.reviewDisabledHint": "Os relatórios de execução são enviados diretamente à sessão de comando para resumir a entrega. Não há revisão independente.",
  "chat.origin.review": "Revisão",
  "launch.execTitle": "Execução",
  "launch.legacyPlanExecuteIntro": "Uma sessão de comando separada direciona o trabalho, verifica o resultado e solicita correções.",
  "launch.planExecuteIntro": "A sessão de comando organiza o trabalho e resume a entrega. A revisão independente é opcional.",
  "chat.origin.plan": "Comando",
  "chat.origin.exec": "Execução",

  // Project code intelligence and knowledge entry associations.
  "knowledge.callers": "Símbolos que chamam",
  "knowledge.callees": "Símbolos chamados",
  "knowledge.explore": "Explorar código",
  "knowledge.exploreHint": "Descreva uma funcionalidade ou um fluxo, ou informe um arquivo ou símbolo…",
  "knowledge.impact": "Análise de impacto",
  "knowledge.path": "Caminho de chamadas",
  "knowledge.target": "Buscar um símbolo de destino…",
  "knowledge.depth": "Profundidade da busca",
  "knowledge.noPath": "Nenhum caminho de chamadas direcionado foi encontrado no índice.",
  "knowledge.watching": "Sincronização automática ativa",
  "knowledge.onDemand": "Sincronizar antes das consultas",
  "knowledge.overview": "Visão geral",
  "knowledge.uncertain": "Relação inferida",
  "knowledge.kind": "Tipo de símbolo",
  "knowledge.language": "Linguagem",
  "knowledge.results": "Resultados",
  "knowledge.resultLarge": "O resultado é grande demais para exibição. Restrinja a consulta ou reduza a profundidade da busca.",
  "knowledge.queryFailed": "A consulta de código falhou. Tente novamente ou sincronize o índice.",
  "knowledge.liveHelp": "As alterações são sincronizadas enquanto o processo de consultas está ativo. Após encerrar por inatividade, a próxima consulta incorpora as alterações pendentes.",
  "knowledge.startHelp": "Ative a indexação para buscar código, seguir chamadas e analisar o impacto de uma alteração. A análise é executada no servidor sem um modelo de IA.",
  "knowledge.title": "Grafo de código",
  "knowledge.intro": "Explore as relações do código e vincule-as às decisões de projeto salvas.",
  "knowledge.setup": "Instale o CodeGraph neste servidor para ativar a indexação dos projetos.",
  "knowledge.downloadNotice": "Baixa o ambiente de execução verificado do CodeGraph pelo GitHub. A indexação ocorre nesta máquina; a telemetria e a verificação de atualizações ficam desativadas.",
  "knowledge.install": "Baixar CodeGraph",
  "knowledge.installing": "Baixando e instalando…",
  "knowledge.directory": "Diretório de trabalho",
  "knowledge.enable": "Ativar indexação",
  "knowledge.disable": "Desativar indexação",
  "knowledge.sync": "Sincronizar",
  "knowledge.ready": "Pronto",
  "knowledge.disabled": "Desativado",
  "knowledge.indexing": "Indexando…",
  "knowledge.syncing": "Sincronizando…",
  "knowledge.failed": "Falha",
  "knowledge.symbols": "Símbolos",
  "knowledge.files": "Arquivos",
  "knowledge.edges": "Relações",
  "knowledge.search": "Buscar símbolos ou caminhos de arquivos…",
  "knowledge.searchButton": "Buscar",
  "knowledge.noResults": "Nenhum símbolo correspondente.",
  "knowledge.selectSymbol": "Selecione um símbolo para ver o código-fonte, as relações e os artigos vinculados.",
  "knowledge.source": "Código-fonte",
  "knowledge.incoming": "Relações de entrada",
  "knowledge.outgoing": "Relações de saída",
  "knowledge.noEdges": "Nenhuma relação indexada.",
  "knowledge.analysisNote": "As relações vêm de análise estática e podem ser incompletas ou incertas.",
  "knowledge.changed": "O arquivo mudou durante a consulta. Sincronize novamente antes de usar os números de linha ou confirmar a revisão.",
  "knowledge.truncated": "Esta visualização é limitada. Algumas relações ou linhas de código foram omitidas.",
  "knowledge.linkMemory": "Vincular artigo de conhecimento",
  "knowledge.chooseMemory": "Escolher um artigo de conhecimento",
  "knowledge.noLinks": "Ainda não há vínculos com o código. Você pode vincular um artigo nos detalhes de um símbolo.",
  "knowledge.inspect": "Revisar código e artigo",
  "knowledge.unlink": "Remover vínculo",
  "knowledge.codeReferences": "Referências ao código",
  "knowledge.refresh": "Atualizar",
  "knowledge.current": "Sem alterações",
  "knowledge.review": "Requer revisão",
  "knowledge.unavailable": "Indisponível",
  "knowledge.reviewHelp": "Compare este artigo com o código exibido. A confirmação registra a versão atual do arquivo sem alterar o texto do artigo.",
  "knowledge.confirmReview": "Confirmar revisão",
  "knowledge.agentHint": "Os agentes podem executar vkb search \"tema\" neste diretório. As consultas sincronizam os índices ativos e retornam o código e os artigos de conhecimento separadamente.",
  "knowledge.busy": "Uma tarefa de indexação está em andamento. Você pode fechar esta página ou desativar a indexação para interrompê-la.",
  "knowledge.disabledHelp": "Ative a indexação deste diretório para consultar o código. A desativação preserva o índice e os vínculos com os artigos.",
  "knowledge.conflict": "O código ou o artigo mudou. Recarregue ambos antes de salvar este vínculo.",
  "knowledge.symbolMissing": "O símbolo ou o código-fonte não está mais disponível. Sincronize e faça a busca novamente.",
  "knowledge.directoryMissing": "Este diretório de trabalho não existe ou mudou. Verifique os caminhos do projeto e da sessão.",
  "knowledge.partial": "O índice está incompleto. Sincronize novamente e verifique se os arquivos de código-fonte podem ser lidos.",
  "knowledge.interrupted": "A tarefa anterior foi interrompida. Sincronize para tentar novamente.",
  "knowledge.checksum": "A soma de verificação do download não corresponde. O ambiente de execução não foi instalado.",
  "knowledge.downloadFailed": "Não foi possível baixar o CodeGraph. Verifique a conexão do servidor com o GitHub e tente novamente.",
  "knowledge.timeout": "A indexação excedeu o tempo limite. Verifique o tamanho do repositório e tente novamente.",
  "knowledge.error": "A operação falhou. Verifique o acesso aos diretórios e o ambiente de execução do servidor e tente novamente.",

  // Knowledge base: saved knowledge organized by project and session.
  "memory.hierarchy": "Projetos e sessões",
  "memory.up": "Subir um nível",
  "memory.manualGroup": "Criação manual",
  "memory.legacyGroup": "Entradas mescladas anteriormente",
  "memory.unknownProject": "Projeto de origem desconhecido",
  "nb.addLink": "Inserir link",
  "nb.attach": "Anexar arquivo",
  "nb.browse": "Procurar",
  "nb.chooseNote": "Comece com uma nota",
  "nb.closeHint": "Remover esta base de conhecimento da lista. Os arquivos permanecerão no disco.",
  "nb.closeVault": "Fechar base de conhecimento",
  "nb.conflict": "O arquivo foi alterado fora deste editor. Seu rascunho foi preservado. Recarregue o arquivo ou salve o rascunho como uma nova nota.",
  "nb.copyTo": "Copiar para uma base de conhecimento local",
  "nb.createVault": "Criar base de conhecimento",
  "nb.destination": "Caminho de destino",
  "nb.download": "Baixar",
  "nb.downloadHint": "Baixe este anexo para abri-lo em outro aplicativo.",
  "nb.empty": "Abra uma pasta para começar a escrever ou crie uma base de conhecimento.",
  "nb.emptyImport": "Nenhum arquivo que possa ser importado foi selecionado.",
  "nb.emptyNotes": "As notas são salvas como arquivos Markdown.",
  "nb.emptyOutline": "Os títulos do documento aparecerão aqui.",
  "nb.emptyTrash": "A lixeira está vazia.",
  "nb.error": "Não foi possível acessar a base de conhecimento. Verifique a conexão e a pasta e tente novamente.",
  "nb.exists": "O destino já existe. Escolha outro nome ou pasta.",
  "nb.favorites": "Favoritos",
  "nb.files": "Arquivos",
  "nb.folder": "Pasta",
  "nb.generatedHint": "Conhecimento organizado a partir das suas sessões, com fontes e histórico de revisões.",
  "nb.homeHint": "Explore a base de conhecimento de sessões e as bases de conhecimento locais.",
  "nb.homeSearch": "Pesquise no conhecimento das sessões e nas notas locais…",
  "nb.layout": "Layout",
  "nb.layoutCards": "Cartões",
  "nb.layoutList": "Lista",
  "nb.loadMore": "Carregar mais",
  "nb.import": "Importar",
  "nb.importFiles": "Escolher arquivos",
  "nb.importFolder": "Escolher pasta",
  "nb.importHint": "Os arquivos são copiados para a pasta selecionada. Arquivos existentes não são sobrescritos; pastas de configuração ocultas são ignoradas.",
  "nb.imported": "Importados",
  "nb.imports": "Histórico de importações",
  "nb.importsEmpty": "Ainda não há importações.",
  "nb.importRoot": "Raiz da base de conhecimento",
  "nb.importBusy": "Já existe uma importação em andamento para esta base de conhecimento.",
  "nb.importDelete": "Excluir registro",
  "nb.importDeleteConfirm": "Excluir este registro de importação? Os arquivos já importados não são removidos.",
  "nb.importDone": "Importação concluída",
  "nb.importDuration": (seconds: string) => `${seconds} s`,
  "nb.importFailed": "Falha na importação",
  "nb.importFilePending": "Não importado",
  "nb.importHideFiles": "Ocultar arquivos",
  "nb.importInterruptedHint": "A importação foi interrompida antes de terminar.",
  "nb.importProgress": (done: string, total: string) => `${done} / ${total} arquivos`,
  "nb.importShowFiles": (count: string) => `Arquivos (${count})`,
  "nb.importSkipHidden": "Arquivo ou pasta ocultos",
  "nb.importStatusCancelled": "Cancelada",
  "nb.importStatusCompleted": "Concluída",
  "nb.importStatusFailed": "Falhou",
  "nb.importStatusInterrupted": "Interrompida",
  "nb.importStatusRunning": "Importando",
  "nb.incomplete": "Não foi possível concluir a operação. Verifique os arquivos e tente novamente.",
  "nb.info": "Detalhes da nota",
  "nb.invalid": "O nome ou caminho é inválido.",
  "nb.links": "Links de saída",
  "nb.local": "Arquivos locais",
  "nb.localVaults": "Bases de conhecimento locais",
  "nb.move": "Renomear ou mover",
  "nb.moveHint": "Informe um caminho relativo à raiz da base de conhecimento. Os links existentes são atualizados ao mover o arquivo ou a pasta.",
  "nb.name": "Nome",
  "nb.newFolder": "Nova pasta",
  "nb.newNote": "Nova nota",
  "nb.noLinks": "Ainda não há notas vinculadas.",
  "nb.tags": "Marcadores",
  "nb.notes": "Notas",
  "nb.openVault": "Abrir base de conhecimento",
  "nb.outline": "Estrutura",
  "nb.quickOpen": "Abertura rápida",
  "nb.readOnly": "Este arquivo não pode ser editado como uma nota Markdown em UTF-8.",
  "nb.recent": "Notas recentes",
  "nb.restore": "Restaurar",
  "nb.reload": "Recarregar do disco",
  "nb.root": "Caminho da pasta",
  "nb.rootHint": "Selecione uma pasta no computador conectado. Os arquivos Markdown e anexos existentes permanecem no local original.",
  "nb.saveCopy": "Salvar como nova nota",
  "nb.saved": "Salvo no disco",
  "nb.saving": "Salvando…",
  "nb.search": "Pesquisar notas…",
  "nb.searchAllVaults": "Todas as bases de conhecimento",
  "nb.searchCount": (count: string) => `${count} resultados`,
  "nb.searchEmpty": "Nenhuma nota corresponde a esta busca.",
  "nb.searchEmptyAll": "Nada corresponde a esta busca.",
  "nb.searchFuzzy": "Nenhuma correspondência exata. Exibindo resultados aproximados.",
  "nb.searchLine": (line: string) => `Linha ${line}`,
  "nb.searchMatches": (count: string) => `${count} ocorrências`,
  "nb.searchMore": "Apenas os primeiros resultados são listados. Refine a busca para ver os demais.",
  "nb.searchRelated": "Notas relacionadas",
  "nb.searchResults": "Resultados da pesquisa",
  "nb.searchScope": "Escopo da busca",
  "nb.searchThisVault": "Esta base de conhecimento",
  "nb.skipped": "Ignorados",
  "nb.split": "Visualização dividida",
  "nb.tooLarge": "O arquivo ou a seleção excede os limites da base de conhecimento.",
  "nb.trash": "Lixeira",
  "nb.trashHint": "Mover este item para a lixeira da base de conhecimento. Ele poderá ser restaurado depois.",
  "nb.unsaved": "Alterações não salvas",
  "nb.vaults": "Bases de conhecimento",
  "nb.view": "Modo de visualização",
  "nb.welcome": "Suas bases de conhecimento",
  "nb.welcomeText": "Escreva livremente, conecte ideias e mantenha suas notas em arquivos locais comuns. Abra uma pasta Markdown existente ou importe documentos para uma nova base de conhecimento.",
  "memory.globalMemory": "Base de conhecimento de sessões",
  "memory.collections": "Sessões arquivadas",
  "memory.collectionConversation": "Conversa",
  "memory.collectionEmptyEntries": "Esta conversa ainda não tem artigos de conhecimento.",
  "memory.collapseAllProjects": "Recolher todos os projetos",
  "memory.expandAllProjects": "Expandir todos os projetos",
  "memory.title": "Base de conhecimento",
  "memory.add": "Adicionar à base de conhecimento",
  "memory.intro": "Organize o conhecimento por projeto e sessão. Os artigos salvos permanecem independentes das fontes e podem ser editados manualmente.",
  "memory.entries": "Artigos de conhecimento",
  "memory.emptyJobs": "Ainda não há registros de organização.",
  "memory.jobs": "Histórico de organização",
  "memory.empty": "Nenhum artigo correspondente. Gere artigos a partir de uma sessão ou crie um manualmente.",
  "memory.emptyDetail": "Selecione um artigo para consultar o conteúdo, as relações e as fontes.",
  "memory.new": "Novo artigo",
  "memory.titleField": "Título",
  "memory.summary": "Resumo",
  "memory.content": "Conteúdo (Markdown)",
  "memory.tags": "Etiquetas (separadas por vírgulas)",
  "memory.related": "Artigos relacionados",
  "memory.sources": "Fontes",
  "memory.history": "Histórico de revisões",
  "memory.restore": "Restaurar esta revisão",
  "memory.restoreConfirm": "Restaurar esta revisão como uma nova versão? A versão atual será mantida no histórico.",
  "memory.deleteConfirm": "Excluir este artigo e seu histórico? As sessões de origem serão mantidas.",
  "memory.groupDeleteConfirm": (count: string) => `Excluir todos os ${count} artigos de conhecimento deste grupo? O projeto ou a sessão em si serão mantidos.`,
  "memory.export": "Exportar Markdown",
  "memory.selectAgent": "Agente",
  "memory.model": "Modelo (opcional)",
  "memory.modelHint": "Deixe em branco para usar o modelo configurado no agente.",
  "memory.compile": "Organizar e salvar",
  "memory.compileHelp": "O agente selecionado processará esta sessão. Ao gerar novamente, as entradas geradas anteriormente para esta sessão serão substituídas, incluindo as edições manuais. O texto da sessão será enviado ao modelo pelo agente configurado.",
  "memory.unavailable": "Não instalado ou configurado",
  "memory.allTags": "Todas as etiquetas",
  "memory.updated": "Atualização recente",
  "memory.titleSort": "Título",
  "memory.sourceNote": "Este instantâneo preserva o texto usado na organização, mesmo que a sessão original seja excluída.",
  "memory.noKnowledge": "Nenhum conhecimento reutilizável foi extraído. As entradas geradas anteriormente para esta sessão foram removidas.",
  "memory.queued": "Aguardando início",
  "memory.cancelling": "Cancelando",
  "memory.schedulingHint": "Sessões diferentes podem ser processadas em paralelo. Ao enviar novamente, qualquer tarefa ainda não concluída desta sessão é cancelada e substituída pela nova.",
  "memory.waitingHint": "Esta tarefa começará automaticamente quando a anterior desta sessão tiver parado.",
  "memory.running": "Em andamento",
  "memory.completed": "Concluído",
  "memory.failed": "Falha",
  "memory.cancelled": "Cancelado",
  "memory.extract": "Extraindo temas",
  "memory.merge": "Integrando conhecimentos",
  "memory.commit": "Salvando artigos",
  "memory.done": "Salvo",
  "memory.closeHint": "Você pode fechar esta janela durante o processamento e acompanhar o progresso no histórico de organização.",
  "memory.conflict": "Este artigo mudou durante a operação. Recarregue-o antes de tentar novamente; suas alterações não foram salvas.",
  "memory.duplicate": "Já existe um artigo com este título. Abra-o para integrar o conteúdo.",
  "memory.notFound": "Este artigo, fonte ou tarefa não existe mais.",
  "memory.noTranscript": "Esta sessão não tem uma conversa disponível para leitura.",
  "memory.agentUnavailable": "O agente selecionado está indisponível. Confira o caminho do executável nas configurações.",
  "memory.invalid": "Alguns campos ou links são inválidos. Confira o título, o conteúdo e os artigos relacionados.",
  "memory.processFailed": "O agente não conseguiu concluir. Confira o login, o modelo e as configurações da CLI e tente novamente.",
  "memory.timeout": "O tempo limite do agente foi excedido. Tente um modelo disponível ou uma conversa mais curta.",
  "memory.interrupted": "O processamento foi interrompido. Tente novamente com o instantâneo de origem salvo.",
  "memory.tooLarge": "A fonte, o contexto ou a saída excede o tamanho compatível. Nenhum conteúdo foi truncado ou salvo.",
  "memory.invalidOutput": "O agente retornou dados estruturados inválidos. Nada foi salvo; tente novamente ou escolha outro agente.",
  "memory.loadError": "Não foi possível carregar a base de conhecimento. Confira a conexão e tente novamente.",
  "memory.unsaved": "Descartar alterações não salvas?",
  "memory.source": "Instantâneo de origem",

  // ── Common ──
  "common.cancel": "Cancelar", // Cancel
  "common.confirm": "OK", // OK
  "common.delete": "Excluir", // Delete
  "common.save": "Salvar", // Save
  "common.create": "Criar", // Create
  "common.close": "Fechar", // Close
  "chat.composerMarkdown": "Markdown",
  "chat.copyAsMarkdown": "Copiar como Markdown",
  "chat.copyEntireMessage": "Copiar a mensagem inteira",
  "chat.quoteSelection": "Citar na resposta",
  "chat.imageViewOriginal": "Ver imagem original",
  "chat.imageCopy": "Copiar imagem",
  "chat.imageSave": "Salvar imagem",
  "chat.imageActionFailed": "Não foi possível concluir a operação com a imagem. Tente novamente.",
  "chat.openInVelaTerm": "Abrir no VelaTerm",
  "chat.openWithDefaultApp": "Abrir com o aplicativo padrão",
  "chat.openWithDefaultAppFailed": "Não foi possível abrir este arquivo com o aplicativo padrão.",
  "clipboard.unresponsive":
    "O aplicativo de origem da área de transferência não está respondendo, então nada foi colado. Tente novamente em instantes.",
  "service.restartedNotice":
    "O serviço em segundo plano foi reiniciado inesperadamente; as sessões que estavam em execução foram encerradas.",
  "common.copy": "Copiar", // Copy
  "common.cut": "Recortar", // Cut
  "common.paste": "Colar", // Paste
  "common.selectAll": "Selecionar tudo", // Select All
  "common.copied": "Copiado", // Copied
  "common.copyFailed": "Não foi possível copiar. Tente novamente.",
  "chat.sync.connecting": "Conectando ao host…",
  "chat.sync.loading": "Sincronizando conversa…",
  "chat.sync.slow": "Aguardando resposta do host",
  "chat.sync.retryingIn": (seconds: number) => `Tentando novamente em ${seconds} s…`,
  "chat.sync.failed": "Não foi possível sincronizar. As mensagens carregadas continuam disponíveis.",
  "chat.sync.history": "Carregar mensagens anteriores",
  "chat.rail.title": "Suas mensagens",
  "chat.rail.imageMessage": "Mensagem com imagem",
  "chat.rail.emptyMessage": "Mensagem vazia",
  "chat.rail.loading": "Carregando mensagens anteriores…",
  "chat.rail.unavailable": "Esta mensagem não está mais disponível.",
  "chat.rail.failed": "Não foi possível carregar esta mensagem.",
  "chat.submission.updateRequired": "Atualize o servidor antes de enviar mensagens por este cliente.",
  "chat.submission.sending": "Enviando…",
  "chat.submission.sent": "Enviado",
  "chat.submission.queued": "Na fila",
  "chat.submission.failed": "Falha no envio",
  "chat.submission.unknown": "Entrega não confirmada",
  "chat.submission.stopPreviousAndRetry": "Parar o agente anterior e tentar novamente",
  "chat.submission.check": "Verificar status",
  "common.retry": "Tentar novamente", // Retry
  "common.experimental": "Experimental",
  "common.refresh": "Atualizar", // Refresh
  "common.loading": "Carregando…", // Loading…
  "common.prev": "Anterior", // Previous
  "common.next": "Próximo", // Next
  "common.on": "Ligado", // On
  "common.off": "Desligado", // Off
  "common.gotIt": "Entendi", // Got it
  "common.rename": "Renomear", // Rename
  "common.edit": "Editar", // Edit
  "common.open": "Abrir", // Open
  "common.session": "Sessão", // Session

  // ── Session types and status ──
  "kind.terminal": "Terminal", // Terminal
  "kind.browser": "Navegador", // Browser
  "status.idle": "Ocioso", // Idle
  "status.running": "Em execução", // Running
  "status.exited": "Encerrado", // Exited
  "status.error": "Erro", // Error
  "status.working": "Processando", // Working
  "status.asking": "Requer confirmação", // Needs confirmation
  "status.waiting": "Visto", // Viewed
  "status.awaitingParent": "Aguardando sessão pai", // Waiting for parent session
  "status.awaitingChildren": "Aguardando sessões filhas", // Waiting for child sessions
  "status.reported": "Reportado",
  "status.background": "Tarefas em segundo plano em execução", // Background tasks running
  "status.unavailable": "Status indisponível",
  "indicator.unread": "Não lido · a revisar", // Unread · awaiting review

  // ── Title bar ──
  "titlebar.builtAt": (time) => `Compilado em ${time}`, // Built at {time}
  "titlebar.versionMismatch": (frontend, backend) =>
    `Versões divergentes: frontend v${frontend} ≠ backend v${backend} — recompile ou reimplante em sincronia.`, // Version mismatch

  "titlebar.hotReloadedAt": (time) => `Hot reload às ${time}`, // Hot reloaded at {time}
  "titlebar.themeSystem": (resolved) =>
    `Seguir o sistema (atualmente ${resolved})`, // Follow system (currently {resolved})
  "titlebar.themeDark": "Escuro", // Dark
  "titlebar.themeClassicDark": "Escuro clássico", // Classic Dark
  "titlebar.themeLight": "Claro", // Light
  "titlebar.browser": "Navegador integrado", // Built-in Browser
  "titlebar.remoteAccess": "Acesso remoto (navegador)", // Remote Access (Browser)
  "titlebar.connectRemote": "Conectar a servidor remoto", // Connect to Remote Server
  "titlebar.mirrored": "Espelhado", // Mirrored
  "titlebar.mirroredHint":
    "O espelhamento está ativado: abas, divisões e a sessão ativa acompanham o host. O interruptor fica no host.", // Mirroring is on: tabs, splits, and the active session follow the host. The switch is on the host.
  "titlebar.mirroredBy": (n: number) => `Espelhado por ${n}`, // Mirrored by {n}
  "titlebar.mirroredByHint": (n: number) =>
    `${n} cliente${n === 1 ? "" : "s"} remoto${n === 1 ? " está conectado" : "s estão conectados"}. Abas, divisões e a sessão ativa são compartilhadas, e qualquer lado pode reorganizá-las.`, // {n} remote clients are connected. Tabs, splits, and the active session are shared, and either side can rearrange them.
  "titlebar.clientsTitle": "Clientes conectados", // Attached clients
  "titlebar.clientUnnamed": "Cliente sem nome", // Unnamed client
  "titlebar.clientSince": (time: string) => `desde ${time}`, // since {time}
  "titlebar.feedback": "Feedback", // Feedback
  "titlebar.share": "Compartilhar", // Share
  // ── Alt-triggered menu bar (Windows/Linux) ──
  "menubar.file": "Arquivo", // File
  "menubar.terminal": "Terminal",
  "menubar.help": "Ajuda", // Help
  "menubar.newTerminal": "Novo terminal", // New Terminal
  "menubar.visitWebsite": "Visitar o site", // Visit Website
  "menubar.sendFeedback": "Enviar feedback", // Send Feedback
  "menubar.clearBadges": "Limpar marcadores de notificação", // Clear Notification Badges
  "share.title": "Compartilhar o VelaTerm", // Share VelaTerm
  "share.subtitle":
    "Somos uma pequena equipe por trás do VelaTerm. Se você gosta dele, compartilhe o VelaTerm com outras pessoas. Ajudar mais gente a nos conhecer significa muito para nossa equipe. Obrigado pelo apoio! ❤️", // We're a small team behind VelaTerm. If you enjoy it, please share VelaTerm with others…
  "share.copyLink": "Copiar link", // Copy link
  "share.openLinkFailed": "Não foi possível abrir este link. Clique com o botão direito nele para copiar o endereço.", // Could not open this link…
  "share.copied": "Copiado!", // Copied!
  "share.wechatMoments": "Momentos do WeChat",
  "share.weibo": "Weibo",
  "share.xiaohongshu": "Xiaohongshu",
  "share.xiaohongshuAction":
    "Copiar o texto e o link e abrir a Central de Criadores do Xiaohongshu",
  "share.wechatQrTitle": "Compartilhar nos Momentos do WeChat",
  "share.wechatQrHint":
    "Escaneie o código com o WeChat, abra o link e escolha compartilhá-lo nos Momentos.",
  "share.backToPlatforms": "Voltar às opções de compartilhamento",
  "titlebar.appearance": "Aparência", // Appearance
  "titlebar.showLeft": "Mostrar barra lateral", // Show sidebar
  "titlebar.hideLeft": "Ocultar barra lateral", // Hide sidebar
  "titlebar.showRight": "Mostrar painel de info", // Show info panel
  "titlebar.hideRight": "Ocultar painel de info", // Hide info panel
  "titlebar.searchPlaceholder": "Pesquisar sessões, conteúdo e conhecimento…",
  "titlebar.searchTitle": (shortcut: string) => `Pesquisar sessões, conteúdo e conhecimento (${shortcut})`,
  "titlebar.remoteConnectionTitle": "Conexão remota", // Remote connection
  "titlebar.remoteHostLabel": "Servidor", // Host
  "titlebar.remoteBuildLabel": "Versão", // Version
  "titlebar.remoteMirrorLabel": "Espelhamento", // Mirroring
  "titlebar.remoteMirrorOn": "Ativo", // Active
  "titlebar.remoteMirrorOff": "Desativado", // Off
  "titlebar.copyAddress": "Copiar endereço", // Copy address
  "titlebar.addressCopied": "Copiado", // Copied
  "titlebar.winMinimize": "Minimizar", // Minimize
  "titlebar.winMaximize": "Maximizar", // Maximize
  "titlebar.winRestore": "Restaurar", // Restore
  "titlebar.winClose": "Fechar", // Close

  // ── Settings ──
  "settings.title": "Configurações", // Settings
  "settings.catTerminal": "Terminal", // Terminal
  "settings.catBehavior": "Comportamento", // Behavior
  "settings.catAgents": "Agentes", // Agents
  "settings.catPlugins": "Plugins",
  "settings.agentDefaultsTitle": "Padrões de novas sessões",
  "settings.referSummaryTitle": "Contexto de referências de sessão",
  "settings.referSummaryMode": "Modo de contexto",
  "settings.referSummaryFull": "Transcrição completa",
  "settings.referSummaryFirst": "Resumir primeiro",
  "settings.referSummaryAgent": "Agente de resumo",
  "settings.referSummaryHint":
    "Por padrão, o vrefer --ask envia a transcrição completa ao agente que responde. “Resumir primeiro” a compacta com o único agente, modelo e nível de raciocínio escolhidos aqui; a resposta final também recebe trechos relevantes do texto original.",
  "settings.permDefault": "Padrão", // Default
  "settings.permYolo": "YOLO", // YOLO
  "settings.yoloHint": (flag: string) =>
    `Inicia com ${flag}. Pula todas as confirmações de permissão — use com cuidado.`, // YOLO flag hint
  "settings.permViaEnvHint":
    "Pula todas as confirmações de permissão via injeção de configuração (sem flag CLI). Aplica-se a esta sessão no início.",
  "settings.permViaAnswerHint":
    "Aprova todas as solicitações de permissão na visualização de conversa, inclusive comandos que vão além do espaço de trabalho. Use com cuidado.",
  "settings.catGeneral": "Geral", // General
  "settings.cliLabel": "Comando do shell",
  "settings.cliInstall": "Instalar o comando ‘vela’",
  "settings.cliUninstall": "Desinstalar o comando ‘vela’",
  "settings.cliInstalledAt": (path: string) => `Instalado em ${path}`,
  "settings.cliConflict": (path: string) =>
    `Já existe outro comando ‘vela’ em ${path}. O VelaTerm não irá sobrescrevê-lo.`,
  "settings.cliHint":
    "Adiciona `vela <caminho-do-projeto>` ao PATH, como o comando `code` do VS Code.",
  "settings.agentArgsHint":
    "Argumentos de inicialização padrão aplicados a novas sessões de cada tipo de agente. Argumentos por sessão definidos ao criar ou editar têm prioridade. Deixe em branco para nenhum.", // Agent default launch args hint
  "settings.agentPathLabel": "Caminho do executável (opcional)", // Executable path (optional)
  "settings.agentPathPlaceholder":
    "ex.: ~/.local/bin/claude — vazio = buscar no PATH", // e.g. path — empty = find on PATH
  "settings.agentPathHint":
    "Quando definido, sessões deste tipo iniciam por este caminho completo em vez de procurar o comando no PATH. Útil quando o agente está instalado mas fora do PATH do shell. Preenchido automaticamente após uma instalação em um clique quando o local é detectado.", // Agent executable path hint
  "settings.agentDefaultView": "Visão padrão", // Default view
  "settings.agentDefaultViewHint":
    "Visão em que as novas sessões deste agente são abertas. As sessões existentes mantêm a visão com que foram criadas.", // Agent default view hint
  "settings.agentShowInMenu": "Mostrar no menu +",
  "settings.agentShowInMenuHint":
    "Incluir este agente no menu de nova sessão da barra lateral. Ao ocultá-lo, as sessões existentes continuam visíveis e funcionando normalmente.",
  "envVars.label": "Variáveis de ambiente (opcional)",
  "envVars.keyPlaceholder": "NOME_VARIAVEL",
  "envVars.valuePlaceholder": "Valor (vazio para remover herança)",
  "envVars.add": "Adicionar variável",
  "envVars.remove": "Remover variável",
  "envVars.hint":
    "Aplicadas ao iniciar este agente ou sessão (por exemplo, ANTHROPIC_BASE_URL ou OPENAI_BASE_URL para um gateway de IA local). Deixar o valor em branco remove a variável herdada do shell.",
  "envVars.invalidKey": (k: string) => `Nome de variável inválido: ${k}`,
  "envVars.protectedKey": (k: string) => `${k} é gerenciada pelo VelaTerm e não pode ser substituída.`,
  "settings.deepseekApiTitle": "DeepSeek API",
  "settings.deepseekApiDesc":
    "As conversas do DeepSeek são executadas pelo OpenCode. Informe aqui o endereço e a chave da API para usar o mesmo login em todas as conversas.",
  "settings.deepseekBaseUrl": "Endereço da API",
  "settings.deepseekEndpointHint":
    "Deixe o endereço em branco para usar o endpoint oficial. As alterações passam a valer a partir da próxima mensagem.",
  "settings.deepseekApiKey": "Chave de API",
  "settings.deepseekKeySaved": "Salva (deixe em branco para manter)",
  "settings.deepseekKeyPlaceholder": "Digite sua chave de API do DeepSeek",
  "settings.deepseekRemoveKey": "Remover chave",
  "settings.deepseekSaved": "Salvo.",
  "settings.deepseekInvalid": "Informe um endereço de API http(s) válido e uma chave de API de uma única linha.",
  "settings.deepseekLocalOnly": "Essas credenciais ficam no dispositivo host, por isso só podem ser alteradas nele.",
  "settings.appearance": "Aparência", // Appearance
  "settings.darkTheme": "Tema escuro", // Dark theme
  "settings.lightTheme": "Tema claro", // Light theme
  "settings.themeClassic": "Clássico", // Classic
  "settings.accent": "Destaque", // Accent
  "settings.darkAccent": "Destaque escuro", // Dark accent
  "settings.lightAccent": "Destaque claro", // Light accent
  "settings.accentGreen": "Verde", // Green
  "settings.accentBlue": "Azul", // Blue
  "settings.accentAmber": "Âmbar", // Amber
  "settings.accentViolet": "Violeta", // Violet
  "settings.accentAuto": "Seguir o tema", // Follow theme
  "settings.density": "Densidade", // Density
  "settings.densityCompact": "Compacta", // Compact
  "settings.densityRegular": "Normal", // Regular
  "settings.densityComfy": "Espaçosa", // Comfy
  "settings.pane": "Painéis", // Panes
  "settings.paneFlush": "Sem borda", // Flush
  "settings.paneCard": "Cartão", // Card
  "settings.divider": "Divisor", // Divider
  "settings.dividerSubtle": "Sutil", // Subtle
  "settings.dividerVisible": "Visível", // Visible
  "settings.nav": "Barra lateral", // Sidebar
  "settings.navTree": "Árvore", // Tree
  "settings.navCompact": "Compacta", // Compact
  "settings.tabs": "Abas", // Tabs
  "settings.tabsHint": "“Única” reutiliza a mesma aba para cada sessão que você abre e mantém as demais rodando em segundo plano. “Múltiplas” dá a cada sessão sua própria aba.", // Single reuses one tab for every session you open, keeping the others running in the background. Multi gives each session its own tab.
  "settings.dynamicStatusFilter": "Inclusão dinâmica no filtro de status",
  "settings.dynamicStatusFilterHint": "Um filtro de status mantém as sessões que correspondiam quando você o aplicou. Ativado, também acrescenta as que passarem a corresponder depois. As sessões nunca são removidas quando o status muda.", // A status filter keeps the sessions that matched when you applied it. When on, sessions that begin matching later are added as well. Sessions are never removed as their status changes.
  "settings.tabSingle": "Única", // Single
  "settings.tabMulti": "Múltiplas", // Multi
  "settings.maxLiveTabs": "Background limit", // Background limit
  "settings.maxLiveTabsHint": "Quantas sessões continuam rodando em segundo plano no modo de aba única. Acima do limite, a sessão ociosa mais antiga é fechada; as que estão trabalhando, aguardando sua resposta ou com notificação não lida são mantidas.", // How many sessions keep running in the background in single-tab mode. Beyond the limit the oldest idle session is closed; ones that are working, waiting for you, or holding an unread notification are kept.
  "settings.defaultShell": "Shell padrão", // Default shell
  "settings.gitbashMinimalHint": "O Git Bash mínimo incluído não traz git, ssh nem curl. Baixe o pacote completo para habilitá-los.",
  "settings.spawnConfirm": "Confirm before spawn", // Confirm before spawn
  "settings.spawnConfirmHint": "Vale para sessões que um agente deriva com vspawn, não para abas que você abre. Ativado, você pode revisar e editar o prompt antes de a sessão iniciar.", // Applies to sessions an agent derives with vspawn, not to tabs you open yourself. When on, you can review and edit the prompt before the session starts.
  "settings.prConfirmBeforeCreate": "Confirmar antes de criar PR",
  "settings.prConfirmBeforeCreateHint": "Ativado, a criação automática abre uma prévia com título e descrição gerados por IA antes de enviar. Desativado, cria o pull ou merge request diretamente.",
  "settings.usageAuto": "Usage auto-refresh", // Usage auto-refresh
  "settings.usageRefresh": "Usage refresh", // Usage refresh
  "settings.autoContinue": "Continuar após a redefinição", // Continue after limit resets
  "settings.autoContinueHint": "Quando um limite de uso de 5 horas ou semanal interrompe o Claude ou o Codex, a tarefa continua automaticamente após a redefinição do limite.", // When a 5-hour or weekly usage limit stops Claude or Codex, the task continues automatically after the limit resets.
  "settings.cleanImages": "Limpar imagens coladas automaticamente",
  "settings.cleanImagesHint":
    "Imagens coladas ou arrastadas para o terminal são salvas primeiro como arquivos temporários (o caminho é enviado ao agente). Quando ativado, os arquivos temporários desta sessão são removidos ao sair, e sobras com mais de 24 h são limpas na inicialização. Imagens dentro de documentos não são afetadas.",
  "settings.cleanImagesNow": "Limpar agora",
  "settings.cleanImagesResult": (n: number, size: string) =>
    `${n} imagens temporárias limpas (${size} liberados).`,
  "settings.cleanImagesEmpty": "Nenhuma imagem temporária para limpar.",
  "settings.imagePasteMode": "Colar imagem",
  "settings.imagePasteUpload": "Colar caminho do arquivo",
  "settings.imagePasteAgent": "Colagem nativa",
  "settings.imagePasteHint":
    "Escolha o que será inserido ao colar uma imagem (apenas desktop local). Colar caminho do arquivo: salva a imagem temporariamente e insere o caminho no Claude ou Codex. Colagem nativa: deixa o Claude ou Codex ler a área de transferência do sistema e mostrar seu próprio marcador de imagem.",
  "settings.imagePasteRemoteHint":
    "Sessões remotas sempre colam o caminho do arquivo para que o agente leia a imagem em sua própria máquina. A colagem nativa está disponível apenas no desktop local.",
  "spawn.title": "Iniciar sessão filha",
  "spawn.fromSession": "Sessão solicitante",
  "spawn.promptLabel": "Instruções da tarefa",
  "spawn.agentLabel": "Tipo de sessão",
  "spawn.worktreeLabel": "Worktree separado",
  "spawn.modelLabel": "Modelo",
  "spawn.effortLabel": "Esforço de raciocínio",
  "spawn.modelDefault": "Padrão do agente",
  "spawn.modelLoading": "Carregando modelos…",
  "spawn.modelListUnavailable": "Lista indisponível. Você pode inserir um identificador.",
  "spawn.launch": "Iniciar sessão",
  "spawn.remaining": (n: number) => `Mais ${n} solicitações para revisar`,
  "spawn.notifyTitle": "Sessão filha aguardando confirmação",
  "spawn.requestUnavailable": "Esta solicitação está sem ID. Reconecte-se para recuperá-la antes de responder.",
  "spawn.deliveryUncertain": "A tarefa inicial pode já ter sido enviada. Abra a sessão existente para verificar o estado antes de continuar. Ela não será reenviada automaticamente.",
  "spawn.confirmedChoices": "Esta inicialização já foi confirmada. Uma nova tentativa usará a mesma sessão e as mesmas configurações de inicialização.",
  "orch.title": "Iniciar várias sessões",
  "orch.notifyTitle": "Início de sessões aguardando confirmação",
  "orch.coordinatorName": "Estado das sessões",
  "orch.sharedSettings": "Configurações comuns",
  "orch.agentLabel": "Agente",
  "orch.modelLabel": "Modelo",
  "orch.effortLabel": "Esforço de raciocínio",
  "orch.nameLabel": "Nome da sessão",
  "orch.promptLabel": "Instruções da tarefa",
  "orch.worktreeLabel": "Worktree do Git",
  "orch.worktreeNone": "Diretório atual",
  "orch.worktreeShared": "Worktree compartilhado",
  "orch.worktreeEach": "Um worktree por sessão",
  "orch.follow": "Usar configurações comuns",
  "orch.overridden": "Configurações individuais",
  "orch.remove": "Remover tarefa",
  "orch.launch": (n: number) => `Iniciar ${n} sessões`,
  "orch.modelPlaceholder": "Padrão do agente",
  "orch.effortPlaceholder": "Padrão do agente",
  "launch.terminalHint": "Um terminal comum abre o diretório de trabalho. As instruções da tarefa não são executadas automaticamente.",
  "launch.optionsError": "Não foi possível carregar as opções. Tente novamente antes de iniciar.",
  "launch.singleIntro": "Revise a tarefa e as configurações antes de iniciar uma sessão filha.",
  "launch.taskHint": "Estas instruções serão a primeira mensagem enviada à sessão filha.",
  "launch.runtime": "Configurações de execução",
  "launch.directory": "Diretório de trabalho",
  "launch.directoryCurrentHint": "As sessões editam arquivos no diretório original.",
  "launch.directorySharedHint": "Todas as sessões usam o mesmo novo diretório e a mesma branch.",
  "launch.directoryEachHint": "Cada sessão tem seu próprio diretório e sua própria branch.",
  "launch.worktreeHint": "Os worktrees partem do commit atual, sem alterações não commitadas. Se a criação falhar, será usado o diretório original.",
  "launch.singleResult": "A sessão filha aparece abaixo da sessão de origem na barra lateral.",
  "launch.startError": "Não foi possível iniciar. Verifique as configurações e tente novamente.",
  "launch.starting": "Iniciando…",
  "launch.batchIntro": "Revise as configurações comuns e selecione cada tarefa para editar suas instruções.",
  "launch.sessionCount": (n: number) => `Sessões: ${n}`,
  "launch.batchName": "Nome do grupo de tarefas",
  "launch.sharedHint": "Aplica-se às sessões sem configurações individuais.",
  "launch.tasks": "Tarefas",
  "launch.incomplete": "Faltam informações",
  "launch.undoRemove": "Desfazer remoção",
  "launch.taskNumber": (n: number) => `Tarefa ${n}`,
  "launch.taskSettings": "Configurações desta sessão",
  "launch.taskAgent": "Agente desta sessão",
  "launch.sharedDirectoryLocked": "Todas as sessões deste grupo usam um único worktree compartilhado.",
  "launch.resetSettings": "Restaurar configurações comuns",
  "launch.monitorHint": "O terminal “Estado das sessões” mostra quais sessões estão trabalhando ou aguardando entrada. Ele não indica a porcentagem de conclusão das tarefas.",
  "launch.taskIncomplete": (n: number) => `Preencha o nome e as instruções da tarefa ${n}.`,
  "launch.batchResult": "Cada tarefa inicia uma sessão interativa independente.",
  "tree.worktreeMenu": "Worktree",
  "tree.gitMenu": "Git",
  "tree.viewChanges": "Ver alterações…",
  "changes.title": "Alterações",
  "changes.loading": "Carregando…",
  "changes.loadingDiff": "Carregando diff…",
  "changes.noChanges": "Sem alterações",
  "changes.unchangedLines": "Mostrar $ linhas sem alterações",
  "changes.refresh": "Atualizar",
  "changes.openFile": "Abrir arquivo",
  "changes.notRepo": "Não é um repositório git",
  "changes.selectFile": "Selecione um arquivo",
  "changes.binary": "Arquivo binário — diff por linha indisponível",
  "changes.commitTitle": (hash: string) => `Commit ${hash}`,

  "git.staged": "Preparado",
  "git.changes": "Alterações",
  "git.untracked": "Arquivos não rastreados",
  "git.committed": "Histórico de commits",
  "git.conflicts": "Conflitos",
  "git.conflictNotice": "Resolva os conflitos antes de criar um commit.",
  "git.filterFiles": "Filtrar por nome de arquivo ou caminho",
  "git.noMatchingFiles": "Nenhum arquivo correspondente",
  "changes.compareAll": "HEAD → Árvore de trabalho",
  "changes.compareStaged": "HEAD → Índice",
  "changes.compareUnstaged": "Índice → Árvore de trabalho",
  "changes.compareCommit": "Antes do commit → Depois do commit",
  "changes.compareBranch": (base: string) => `Base de merge com ${base} → HEAD`,
  "changes.ignoreWhitespace": "Ignorar espaços em branco",
  "changes.collapseUnchanged": "Recolher linhas inalteradas",
  "changes.tooLarge": "Este arquivo excede o limite de visualização de 2 MiB.",
  "changes.review.addLine": (range: string) => `Comentar em ${range}`,
  "changes.review.addFile": "Adicionar comentário",
  "changes.review.gutterHint": (line: number) => `Adicionar comentário de revisão na linha ${line}`,
  "changes.review.sideOriginal": "Original",
  "changes.review.sideModified": "Modificado",
  "changes.review.fieldLabel": "Comentário de revisão",
  "changes.review.placeholder": "Escreva o feedback para o agente (Enter para salvar, Shift+Enter para nova linha)…",
  "changes.review.save": "Salvar comentário",
  "changes.review.cancel": "Cancelar",
  "changes.review.edit": "Editar",
  "changes.review.remove": "Remover",
  "changes.review.count": (count: number, files: number) =>
    count === 1 ? "1 comentário de revisão" : `${count} comentários de revisão em ${files} arquivos`,
  "changes.review.showList": "Lista de comentários",
  "changes.review.hideList": "Ocultar lista",
  "changes.review.clearAll": "Limpar tudo",
  "changes.review.targetAgent": "Sessão de destino",
  "changes.review.sendTo": (agent: string) => `Enviar para ${agent}`,
  "changes.review.pasteTo": (agent: string) => `Colar em ${agent}`,
  "changes.review.sending": "Enviando…",
  "changes.review.copy": "Copiar revisão",
  "changes.review.copied": "Copiado",
  "changes.review.noAgent": "Abra ou inicie uma sessão de agente neste repositório para enviar comentários diretamente.",
  "changes.review.promptHeader": "Por favor, trate os seguintes comentários de revisão de código sobre as alterações atuais:",
  "changes.review.promptComment": "Comentário:",
  "git.fileStatus.modified": "Modificado",
  "git.fileStatus.added": "Adicionado",
  "git.fileStatus.deleted": "Excluído",
  "git.fileStatus.renamed": "Renomeado",
  "git.fileStatus.untracked": "Não rastreado",
  "git.fileStatus.conflicted": "Em conflito",
  "git.changedFiles": (n: number) => `Arquivos alterados: ${n}`,
  "git.changedFilesOver": (n: number) => `Arquivos alterados: mais de ${n}`,
  "git.tooManyChanges": (n: number) => `Há alterações demais para listar todas. Mostrando os primeiros ${n} arquivos, sem contagem de linhas.`,
  "git.ignoreSuggestion": (folder: string) => `Muitos desses arquivos estão em ${folder}/.`,
  "git.addToGitignore": "Adicionar ao .gitignore",
  "git.stage": "Preparar",
  "git.unstage": "Remover do preparo",
  "git.stageAll": "Preparar tudo",
  "git.unstageAll": "Remover tudo do preparo",
  "git.discard": "Descartar",
  "git.deleteFile": "Excluir",
  "git.viewAll": "Ver tudo",
  "git.detached": "(destacado)",
  "git.repository": "Repositório",
  "git.commitPlaceholder": "Mensagem do commit",
  "git.amend": "Corrigir o último commit",
  "git.amendCommit": "Corrigir commit",
  "git.commitCount": (n: number) =>
    n === 1 ? "Commitar 1 arquivo" : `Commitar ${n} arquivos`,
  "git.commitNoFiles": "Este commit não altera arquivos",
  "git.noCommits": "Ainda não há commits",
  "git.loadMore": "Carregar mais",
  "git.upstreamTitle": (u: string) => `Branch upstream: ${u}`,
  "git.fetch": "Buscar",
  "git.pull": "Pull",
  "git.pullTitle": (u: string) => `Fazer pull de ${u} (somente fast-forward)`,
  "git.pullRebase": "Pull (rebase)",
  "git.pullMerge": "Pull (merge)",
  "git.divergedHint": "Seu branch e o branch upstream têm commits novos. Escolha como combiná-los:",
  "git.branchChanges": "Commits deste branch",
  "git.compareBase": "Comparado com",
  "git.compareAheadBehind": (ahead: number, behind: number, base: string) => `${ahead} commits desde a separação de ${base}; ${base} tem ${behind} commits novos`,
  "git.noBranchChanges": "Nenhum arquivo alterado desde que este branch se separou da base",
  "git.pr.open": "Criar pull request",
  "git.pr.opening": "Criando…",
  "git.pr.formTitle": "Criar um pull request no Gitea",
  "git.pr.formDescription": (branch: string, base: string) => `Faz push de ${branch} para origin e cria um pull request para ${base}.`,
  "git.pr.titleField": "Título",
  "git.pr.bodyField": "Descrição",
  "git.pr.noToken": "Adicione um token do Gitea nas Configurações para criar pull requests aqui.",
  "git.pr.unreachable": "O servidor Gitea está inacessível no momento.",
  "git.pr.opened": "Pull request criado",
  "git.pr.openMr": "Criar merge request",
  "git.pr.openedMr": "Merge request criado",
  "git.pr.formTitleProvider": (provider: string) =>
    provider === "gitlab"
      ? "Criar um merge request no GitLab"
      : provider === "github"
        ? "Criar um pull request no GitHub"
        : "Criar um pull request no Gitea",
  "git.pr.formDescriptionMr": (branch: string, base: string) =>
    `Faz push de ${branch} para origin e cria um merge request para ${base}.`,
  "git.pr.draftField": "Criar como rascunho",
  "git.pr.noGhCli": "Instale o GitHub CLI (gh) para criar pull requests aqui.",
  "git.pr.noGhAuth": "Execute gh auth login em um terminal para conectar ao GitHub.",
  "git.pr.noGlabCli": "Instale o GitLab CLI (glab) para criar merge requests aqui.",
  "git.pr.noGlabAuth": "Execute glab auth login em um terminal para conectar ao GitLab.",
  "git.pr.state.open": "Aberto",
  "git.pr.state.draft": "Rascunho",
  "git.pr.state.merged": "Mesclado",
  "git.pr.state.closed": "Fechado",
  "git.pr.checks.passing": "Verificações aprovadas",
  "git.pr.checks.failing": "Verificações falharam",
  "git.pr.checks.pending": "Verificações em andamento",
  "git.pr.refreshStatus": "Atualizar status",
  "git.pr.cleanupWorktree": "Limpar worktree…",
  "git.pr.cleanupTitle": "Limpar worktree mesclado",
  "git.pr.cleanupDescription": (branch: string, path: string) =>
    `O branch ${branch} foi mesclado. Remover o worktree ${path}?`,
  "git.pr.cleanupDeleteBranch": (branch: string) => `Excluir o branch local ${branch}`,
  "git.pr.cleanupArchiveSession": "Arquivar esta sessão",
  "git.pr.cleanupArchiveHint": "Desmarque para manter a sessão no diretório principal do repositório.",
  "git.pr.cleanupForce": "Forçar exclusão de alterações não commitadas",
  "git.pr.cleanupSubmit": "Limpar",
  "git.pr.cleanupSubmitting": "Limpando…",
  "git.pr.baseField": "Branch base",
  "git.pr.generateAi": "Gerar com IA",
  "git.pr.generating": "Gerando…",
  "git.pr.autoCreate": "Criar PR",
  "git.pr.autoCreateMr": "Criar MR",
  "git.pr.autoCreateTitle": "Faz stage, commit, push, gera o texto com IA e abre uma prévia antes de criar o pull request",
  "git.pr.autoCreateMrTitle": "Faz stage, commit, push, gera o texto com IA e abre uma prévia antes de criar o merge request",
  "git.pr.autoCreateDirectTitle": "Faz stage, commit, push, gera o texto com IA e cria o pull request diretamente",
  "git.pr.autoCreateDirectMrTitle": "Faz stage, commit, push, gera o texto com IA e cria o merge request diretamente",
  "git.pr.step.pull": "Atualizando branch…",
  "git.pr.step.stage": "Preparando alterações…",
  "git.pr.step.commitMessage": "Gerando mensagem de commit…",
  "git.pr.step.commit": "Confirmando alterações…",
  "git.pr.step.push": "Enviando branch…",
  "git.pr.step.draftPr": "Gerando detalhes do PR…",
  "git.pr.step.creating": "Criando pull request…",
  "git.pr.autoBranchChanged": "A branch ativa mudou durante a preparação. Tente novamente.",
  "git.pr.autoOperationInProgress": "Conclua ou cancele a operação Git em andamento antes de criar um pull request.",
  "git.pr.autoConflicts": "Resolva os conflitos de merge antes de criar um pull request.",
  "git.pr.autoDiverged": "Esta branch divergiu da remota. Faça pull ou rebase antes de criar um pull request.",
  "git.pr.autoEmptyCommitMessage": "Não foi possível gerar uma mensagem de commit. Digite uma manualmente e tente novamente.",
  "git.pr.autoNoCommits": "Não há commits novos nesta branch em relação à branch base.",
  "git.push": "Push",
  "git.pushTitle": (u: string) => `Fazer push para ${u}`,
  "git.publish": "Publicar branch",
  "git.publishTitle": "Envia este branch para o remoto e passa a rastreá-lo",
  "git.forcePush": "Push forçado…",
  "git.forcePushAction": "Push forçado",
  "git.forcePushConfirm": (u: string) => `Substituir ${u} pelo seu branch local? O push forçado é interrompido se o remoto tiver commits que ainda não foram buscados aqui.`,
  "git.moreActions": "Mais ações do Git",
  "git.running.fetch": "Buscando…",
  "git.running.pull": "Fazendo pull…",
  "git.running.push": "Fazendo push…",
  "git.running.publish": "Publicando…",
  "git.operation.merge": "Merge em andamento",
  "git.operation.rebase": "Rebase em andamento",
  "git.operation.cherry-pick": "Cherry-pick em andamento",
  "git.operation.revert": "Revert em andamento",
  "git.operationHint": (n: number) => n === 1 ? "Resolva o arquivo em conflito, prepare-o e depois continue." : `Resolva os ${n} arquivos em conflito, prepare-os e depois continue.`,
  "git.operationReady": "Todos os conflitos foram resolvidos. Continue para concluir ou aborte a operação para desfazê-la.",
  "git.continue": "Continuar",
  "git.abort": "Abortar",
  "git.abortConfirm": "Abortar e voltar ao estado anterior à operação? Os conflitos resolvidos até agora serão perdidos.",
  "git.amendTarget": (hash: string, subject: string) => `Corrige ${hash}: ${subject}`,
  "git.amendUnavailable": "Ainda não há commit para corrigir",
  "git.conflictKind.both-modified": "Modificado nos dois lados",
  "git.conflictKind.both-added": "Adicionado nos dois lados",
  "git.conflictKind.both-deleted": "Excluído nos dois lados",
  "git.conflictKind.added-by-us": "Adicionado por nós",
  "git.conflictKind.added-by-them": "Adicionado por eles",
  "git.conflictKind.deleted-by-us": "Excluído por nós",
  "git.conflictKind.deleted-by-them": "Excluído por eles",
  "git.markResolved": "Marcar como resolvido",
  "git.openChanges": "Abrir alterações",
  "git.discardAll": "Descartar todas as alterações",
  "git.deleteAll": "Excluir todos os arquivos não rastreados",
  "git.discardConfirm": (n: number) => n === 1 ? "Descartar as alterações de 1 arquivo? Esta ação não pode ser desfeita." : `Descartar as alterações de ${n} arquivos? Esta ação não pode ser desfeita.`,
  "git.deleteConfirm": (n: number) => n === 1 ? "Excluir 1 arquivo não rastreado? Esta ação não pode ser desfeita." : `Excluir ${n} arquivos não rastreados? Esta ação não pode ser desfeita.`,
  "git.selectedCount": (n: number) => n === 1 ? "1 selecionado" : `${n} selecionados`,
  "git.clearSelection": "Limpar seleção",
  "git.viewAsTree": "Ver como árvore",
  "git.viewAsList": "Ver como lista",
  "git.copyCommitHash": "Copiar hash do commit",
  "git.copyCommitMessage": "Copiar mensagem do commit",
  "git.ask.resolve": (agent: string) => `Pedir ao ${agent} para resolver`,
  "git.ask.resolvePrompt": (files: string) => `Resolva os conflitos do Git nestes arquivos preservando a intenção dos dois lados e depois prepare cada arquivo resolvido com git add. Não faça commit nem continue ou aborte o merge, o rebase ou o cherry-pick; vou revisar o resultado e concluir a operação eu mesmo.\n\n${files}`,
  "git.ask.fix": (agent: string) => `Pedir ao ${agent} para corrigir`,
  "git.ask.fixPrompt": (error: string) => `Um comando do Git executado pelo painel Git falhou com este erro:\n\n${error}\n\nDescubra a causa e corrija se for seguro. Pergunte antes de fazer push forçado, reescrever o histórico ou descartar alterações.`,
  "git.ask.commit": (agent: string) => `Pedir ao ${agent} para escrever a mensagem e fazer commit das alterações preparadas`,
  "git.ask.commitPrompt": "Revise as alterações preparadas (git diff --cached) e faça commit delas com uma mensagem clara e concisa que siga as convenções deste repositório. Faça commit somente do que está preparado; não prepare, remova da preparação nem edite nenhum arquivo.",
  "git.ask.explain": (agent: string) => `Pedir ao ${agent} para explicar`,
  "git.ask.explainPrompt": (hash: string, subject: string) => `Explique o que o commit ${hash} ("${subject}") altera e por quê, usando git show ${hash}. Não modifique nada.`,
  "git.ask.session.resolve": "Resolver conflitos",
  "git.ask.session.fix": "Corrigir erro do Git",
  "git.ask.session.commit": "Fazer commit das alterações",
  "git.ask.session.explain": (hash: string) => `Explicar ${hash}`,
  "tree.merge": "Mesclar…",
  "tree.copyWorktreePath": "Copiar caminho do worktree",
  "tree.openWorktreeDir": "Abrir pasta do worktree",
  "tree.deleteWorktreeMenu": "Excluir worktree…",
  "tree.deleteWorktreeTitle": "Delete worktree", // TODO translate
  "tree.deleteWorktreeBody":
    "Choose a worktree to remove. This deletes its working directory from disk.", // TODO translate
  "tree.deleteWorktreePlaceholder": "Select a worktree…", // TODO translate
  "tree.deleteWorktreeForce": "Force delete (discard uncommitted changes)", // TODO translate
  "tree.convertToNormalSession": "Convert to normal session", // TODO translate
  "tree.moveGroupToWorktree": "Mover para um worktree…",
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
  "settings.renderer": "Renderizador do terminal", // Terminal renderer
  "settings.redrawOnReveal": "Redesenhar ao trocar de aba", // Redraw on tab switch
  "settings.catAdvanced": "Avançado", // Advanced
  "settings.outputScheduler": "Saída com prioridade em primeiro plano", // Foreground-priority output
  "settings.inputLatencyLog": "Registrar latência de digitação", // Input latency log
  "settings.inputLatencyThreshold": "Limite de registro", // Logging threshold
  "settings.inputLatencyLogHint":
    "Desativado por padrão. Quando ativado, as teclas digitadas na visão de conversa cujo texto demora mais que o limite para aparecer são gravadas no log de diagnóstico. Apenas os tempos são salvos, nunca o que você digita.", // Input latency log hint
  "settings.recordSessions": "Gravar registros de sessão", // Record session logs
  "settings.recordSessionsHint":
    "Desativado por padrão. Quando ativado, a saída do terminal é salva em um arquivo de log para reprodução de arquivo e busca. Sessões de terminal comuns nunca são gravadas; sessões de agente leem sua própria transcrição.", // Record session logs hint
  "settings.fonts": "Fontes",
  "settings.uiFontSize": "Tamanho da fonte da interface",
  "settings.termFont": "Fonte do terminal",
  "settings.termFontSize": "Tamanho da fonte do terminal",
  "settings.termLineHeight": "Altura da linha do terminal",
  "settings.optionKeyHint": "O Claude Code chama o modo +Esc de “Option as Meta”. Mantenha uma tecla Option no modo Normal para digitar caracteres especiais com ela.",
  "settings.leftOptionKey": "Option esquerda",
  "settings.rightOptionKey": "Option direita",
  "settings.optionKeyNormal": "Normal",
  "settings.chatTypography": "Visualização da conversa",
  "settings.chatTypographyHint": "Estas configurações são independentes do terminal e entram em vigor imediatamente. Por padrão, o texto usa a fonte da interface e o código usa a fonte monoespaçada da interface.",
  "settings.chatFont": "Fonte da conversa",
  "settings.chatFontSize": "Tamanho da fonte da conversa",
  "settings.chatLineHeight": "Altura da linha da conversa",
  "settings.chatCodeFont": "Fonte do código na conversa",
  "settings.chatLetterSpacing": "Espaçamento entre letras da conversa",
  "settings.uiTypography": "Fontes da interface",
  "settings.uiTypographyHint": "Aplica-se a menus, listas, caixas de diálogo e documentos. A fonte monoespaçada é usada em código, caminhos e comparações; o terminal tem configurações de fonte próprias.",
  "settings.uiFont": "Fonte da interface",
  "settings.uiMonoFont": "Fonte monoespaçada",
  "settings.fontPreview": "Pré-visualização",
  "settings.fontPreviewText": "Um pequeno jabuti xereta viu dez cegonhas felizes. 0123456789",
  "settings.fontPreviewChat": "Atualizei a página de configurações. Cada configuração de fonte entra em vigor imediatamente, e você pode restaurar os padrões a qualquer momento.",
  "settings.fontResetGroup": "Restaurar as fontes padrão",
  "settings.collapseAgentSteps": "Recolher passos do agente por padrão",
  "settings.chatImages": "Imagens",
  "settings.chatImageMaxMb": "Tamanho máx. da imagem",
  "settings.chatImageMaxMbHint": "Antes do envio, imagens com mais de 1568 pixels no lado maior ou acima desse limite são redimensionadas e comprimidas automaticamente. Apenas imagens que não puderem ser decodificadas ou que ainda excedam o limite são ignoradas.",
  "settings.chatImageSizeMb": (mb: number) => `${mb} MB`,
  "settings.composerChips": "Barra de ferramentas de mensagens",
  "settings.composerChipsHint": "Os itens ativados aparecem ao lado da mensagem na ordem indicada. Se um recurso estiver temporariamente indisponível (o agente não está em execução, não há tarefas em segundo plano ou o login está pendente), seu item continua visível, mas vazio ou desabilitado. Os recursos não compatíveis com o agente atual são omitidos. Os itens que não couberem vão para o menu Mais. Os itens desativados aqui não aparecem em lugar nenhum até que você os ative novamente.",
  "settings.composerChipUp": (chip: string) => `Mover ${chip} para cima`,
  "settings.composerChipDown": (chip: string) => `Mover ${chip} para baixo`,
  "settings.composerChip.model": "Modelo",
  "settings.composerChip.effort": "Esforço de raciocínio",
  "settings.composerChip.collaboration": "Modo de colaboração",
  "settings.composerChip.permission": "Modo de permissões",
  "settings.composerChip.fastMode": "Modo rápido",
  "settings.composerChip.serviceTier": "Velocidade",
  "settings.composerChip.personality": "Tom",
  "settings.composerChip.mcp": "Servidores MCP",
  "settings.composerChip.chrome": "Claude in Chrome",
  "settings.composerChip.tasks": "Tarefas em segundo plano",
  "settings.composerChip.account": "Conta",
  "settings.composerChip.codexCredits": "Créditos de redefinição do Codex",
  "settings.composerChip.markdown": "Markdown",
  "settings.markdownComposer": "Editor Markdown (desktop)",
  "settings.fontDefault": "Padrão",
  "settings.fontDefaultWithName": (name: string) => `${name} (padrão)`,
  "settings.fontSearch": "Pesquisar fontes…",
  "settings.fontUseCustom": (query: string) => `Usar “${query}”`,
  "settings.fontListUnavailable": "Não foi possível obter a lista de fontes do sistema. Você pode digitar o nome de uma fonte manualmente.",
  "settings.fontUnconfirmed": "Não foi possível confirmar se esta fonte está disponível.",
  "settings.fontAuto": "Auto",
  "settings.fontAutoWithValue": (value: string) => `${value} (auto)`,
  "settings.fontSmaller": "Menor",
  "settings.fontLarger": "Maior",
  "settings.fontReset": "Redefinir",
  "settings.sound": "Som de notificação", // Notification sound
  "settings.language": "Idioma", // Language
  "settings.serverRegion": "Servidor", // Server
  "settings.serverRegionGlobal": "Internacional", // International
  "settings.serverRegionChina": "China continental", // Mainland China
  "settings.serverRegionHint":
    "Usado para login da conta, compartilhamento remoto, verificação de atualizações, downloads e links do site. Com “China continental”, o VelaTerm usa velaterm.cn, que é mais rápido a partir da China e acessa a mesma conta e as mesmas versões.",
  "settings.networkProxy": "Proxy HTTP/HTTPS",
  "settings.networkProxyPlaceholder": "http://127.0.0.1:7890 (vazio = padrão do sistema)",
  "settings.networkNoProxy": "Ignorar proxy para",
  "settings.networkNoProxyPlaceholder": "localhost, 127.0.0.1, .corp.local",
  "settings.networkProxyHint":
    "Aplica-se às solicitações de saída do VelaTerm (atualizações, downloads de agentes, catálogo de modelos e tradução). Deixe em branco para usar variáveis de ambiente ou o proxy do sistema. Conexões locais sempre ignoram o proxy.",
  "settings.networkProxyInvalid": "Informe uma URL de proxy http:// ou https:// válida, ou deixe em branco.",
  "settings.networkProxySaved": "Configurações de proxy salvas.",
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
  "settings.catShortcuts": "Atalhos", // Shortcuts
  "settings.scOpenProject": "Abrir projeto", // Open project
  "settings.scNewTab": "Novo terminal", // New terminal
  "settings.scNewBrowserTab": "Nova aba do navegador", // New browser tab
  "settings.scNewAgentSession": "Nova sessão de agente",
  "settings.scClosePane": "Fechar painel / aba", // Close pane / tab
  "settings.scSplitRight": "Dividir à direita", // Split right
  "settings.scSplitDown": "Dividir abaixo", // Split down
  "settings.scSearch": "Buscar no terminal", // Find in terminal
  "settings.scGlobalSearch": "Buscar em todas as sessões", // Search all sessions
  "settings.scCopyTerminal": "Copiar seleção do terminal", // Copy terminal selection
  "settings.scSelectAllTerminal": "Selecionar tudo no terminal", // Select all in terminal
  "settings.scSaveDoc": "Salvar documento", // Save document
  "settings.scFocusSidebar": "Focar barra lateral", // Focus sidebar
  "settings.scRecording": "Pressione as teclas…", // Press keys…
  "settings.scHint":
    "Clique em um atalho e pressione uma nova combinação (Cmd/Ctrl obrigatório).", // hint
  "settings.scScreenshotSection": "Captura de tela",
  "settings.scScreenshot": "Capturar a tela",
  "settings.scOff": "Desativado",
  "settings.scScreenshotHint":
    "Funciona em qualquer app, mesmo com o VelaTerm em segundo plano. Para desativar, clique no atalho e pressione Delete.",
  "settings.scConflictTabs": "Já usado para alternar entre abas",
  "settings.scInUse": "Outro app já está usando este atalho",
  "settings.scReset": "Restaurar padrões", // Restore defaults
  "settings.scConflict": (label: string) => `Já usado por "${label}"`, // conflict

  // ── Screenshot overlay ──
  "screenshot.hint": "Arraste para selecionar uma área ou clique para capturar a tela inteira",
  "screenshot.rect": "Retângulo",
  "screenshot.ellipse": "Elipse",
  "screenshot.arrow": "Seta",
  "screenshot.pen": "Caneta",
  "screenshot.mosaic": "Mosaico",
  "screenshot.text": "Texto",
  "screenshot.undo": "Desfazer",
  "screenshot.save": "Salvar",
  "screenshot.cancel": "Cancelar",
  "screenshot.done": "Concluir",
  "screenshot.doneTip": "Copiar para a área de transferência (Enter)",
  "screenshot.small": "Pequeno",
  "screenshot.medium": "Médio",
  "screenshot.large": "Grande",
  "screenshot.failed": (detail: string) => `Não foi possível exportar a captura de tela: ${detail}`,

  // ── Remote access panel ──
  "remote.title": "Acesso remoto (navegador)", // Remote Access (Browser)
  "remote.desc":
    "Depois de ativado, dispositivos na mesma rede local podem abrir o endereço abaixo no navegador, digitar a senha e obter a mesma interface do desktop.", // Once enabled, devices on the same LAN…
  "remote.needPassword": "Defina primeiro uma senha de acesso", // Please set an access password first
  "remote.running": (port) => `Em execução · porta ${port}`, // Running · port {port}
  "remote.urlsHint":
    "Abra o endereço que esteja no mesmo WiFi / sub-rede do seu dispositivo (com várias interfaces de rede, escolha a correta; endereços VPN/túnel ficam por último e geralmente não são acessíveis de outros dispositivos):", // Open the address on the same WiFi / subnet…
  "remote.copyUrl": "Clique para copiar o endereço", // Click to copy address
  "remote.moreUrls": (n: number) => `mais ${n} link${n > 1 ? "s" : ""}`, // N more urls
  "remote.lessUrls": "Recolher", // Show less
  "remote.stop": "Parar servidor", // Stop Server
  "remote.passwordPlaceholder": "Definir senha de acesso", // Set access password
  "remote.starting": "Iniciando…", // Starting…
  "remote.start": "Iniciar servidor", // Start Server
  "remote.portLabel": "Porta", // Port
  "remote.portInvalid": "A porta deve estar entre 1 e 65535", // Port must be between 1 and 65535
  "remote.ipLabel": "IP", // IP address
  "remote.ipAuto": "Automático (primeiro endereço LAN)", // Automatic (first LAN address)
  "remote.ipVpn": "VPN", // VPN
  "remote.qrHint":
    "Escaneie com o celular para abrir o link de pareamento no endereço selecionado.", // Scan with your phone to open the pairing link on the selected address.
  "remote.fingerprintLabel": "Impressão digital do certificado (SHA-256)", // Certificate fingerprint (SHA-256)
  "remote.fingerprintHint":
    "Na primeira conexão, os navegadores avisam que o certificado não é confiável — normal em certificado autoassinado. Compare esta impressão digital para confirmar que é esta máquina.", // On first connect, browsers warn the certificate is untrusted…

  "remote.pairingCreate": "Criar link de emparelhamento", // Create pairing link
  "remote.pairingRegenerate": "Regenerar link (desconecta todos)", // Regenerate link (disconnects all)
  "remote.pairingCreating": "Gerando…", // Generating…
  "remote.pairingHint":
    "Abra no navegador e digite a senha. Este link contém credenciais de acesso; compartilhe apenas com seus dispositivos.", // Open in a browser, then enter the password…

  "remote.devicesLabel": "Dispositivos emparelhados", // Paired devices
  "remote.lastSeen": "Última conexão", // Last seen
  "remote.revoke": "Revogar", // Revoke
  "remote.deviceBlock": "Bloquear", // Block
  "remote.deviceBlockConfirm": "Confirmar bloqueio", // Confirm block
  "remote.deviceBlockHint":
    "Dispositivos bloqueados são desconectados e não podem reconectar (precisam de um novo link de emparelhamento). Os outros dispositivos não são afetados.", // Block hint
  "remote.devicesEmpty": "Nenhum dispositivo emparelhado", // No paired devices yet
  "remote.autoRestartHint":
    'O acesso remoto reinicia automaticamente ao reabrir o aplicativo. "Parar servidor" desativa isso.', // Remote access restarts automatically when the app is reopened. Stop Server turns this off.
  "remote.autostartFailed": "Falha no início automático:", // Automatic start failed:
  "remote.mirror": "Espelhar o layout em todos os dispositivos", // Mirror layout across devices
  "remote.mirrorHint":
    "Abas, divisões e a sessão ativa ficam iguais em todos os dispositivos conectados. O foco do teclado permanece onde está em cada um.", // Tabs, splits, and the active session stay the same on every connected device. Keyboard focus stays put on each one.
  "remote.listenLabel": "Escutar em", // Listen on
  "remote.listenAll": "Todas as redes", // All networks
  "remote.listenLoopback": "Somente este computador (túnel)", // This computer only (tunnel)
  "remote.listenUnavailable": (ip: string) => `${ip} (indisponível)`, // ${ip} (not available)
  "remote.reachAll": "Acessível a partir de todas as redes às quais este computador está conectado.", // Reachable from every network this computer is connected to.
  "remote.reachOnly": (addr: string) => `Acessível somente em ${addr}.`, // Reachable only at ${addr}.
  "remote.reachTunnel": "Acessível somente por um túnel ou proxy neste computador, como tailscale serve ou ssh -L.", // Reachable only through a tunnel or proxy on this computer, for example tailscale serve or ssh -L.
  "remote.pairingHostLabel": "Endereço para links de pareamento", // Address for pairing links
  "remote.pairingHostPlaceholder": "host.tailnet.ts.net", // host.tailnet.ts.net
  "remote.pairingHostNeeded": "Os clientes chegam a este computador por um túnel. Informe o nome de host ou IP que eles usam. Sem isso, os links de pareamento apontam para 127.0.0.1, o que só funciona com ssh -L.", // Clients reach this computer through a tunnel. Enter the host name or IP they use. Without it, pairing links point to 127.0.0.1, which only works with ssh -L.
  "remote.bindInvalid": (value: string) => `“${value}” não é um endereço de escuta válido. Escolha todas as redes, somente este computador, ou um endereço IPv4 deste computador.`, // "${value}" is not a valid listen address. Choose all networks, this computer only, or an IPv4 address of this computer.
  "remote.bindUnavailable": (ip: string) => `O endereço ${ip} não está disponível neste computador. Conecte a rede ou a VPN, ou escolha outro endereço. O acesso remoto nunca recorre a todas as redes.`, // The address ${ip} is not available on this computer. Connect the network or VPN, or choose another address. Remote access never falls back to all networks.
  "remote.pairingHostInvalid": (value: string) => `“${value}” não é um endereço válido para links de pareamento. Informe um nome de host ou endereço IPv4, sem esquema, porta ou caminho.`, // "${value}" is not a valid address for pairing links. Enter a host name or an IPv4 address, without scheme, port, or path.

  // ── Remote connection panel ──
  "connect.wslUpgrade": "Este espaço de trabalho está executando outra versão do servidor. Reiniciar o servidor encerra todas as sessões ativas neste espaço de trabalho WSL.",
  "connect.wslRestart": "Reiniciar o servidor e conectar",
  "connect.wsl": "WSL",
  "connect.wslTitle": "Conectar ao WSL",
  "connect.wslHint": "Abre um espaço de trabalho Linux separado com o usuário padrão desta distribuição. Agentes, arquivos e histórico permanecem no WSL.",
  "connect.wslUnsupported": "As conexões WSL estão disponíveis no aplicativo para Windows.",
  "connect.wslEmpty": "Nenhuma distribuição WSL encontrada. Instale e inicialize uma distribuição e atualize a lista.",
  "connect.wslDistribution": "Distribuição Linux",
  "connect.wslSelect": "Selecionar uma distribuição",
  "connect.wslMissing": "Esta distribuição não está mais disponível. Selecione outra.",
  "connect.wslSetup": "Ao conectar, a versão correspondente do servidor VelaTerm é baixada e iniciada no WSL, se necessário. Não é preciso configurar o SSH.",
  "conn.wslReconnecting": "Reconectando ao espaço de trabalho WSL…",
  "conn.wslDown": "O espaço de trabalho WSL está indisponível. Selecione “Reconectar agora” para tentar novamente.",
  "connect.title": "Conectar a servidor remoto", // Connect to Remote Server
  "connect.pairingPlaceholder": "Cole o link de emparelhamento", // Paste pairing link
  "connect.confirmConnect": "Impressão correta, conectar", // Fingerprint matches, connect
  "connect.desc":
    "Digite o endereço e a senha de um VelaTerm remoto para conectar e controlá-lo em uma nova janela.", // Enter the address and password…
  "connect.addressPlaceholder": "Endereço IP, ex.: 192.168.1.100", // IP address, e.g. 192.168.1.100
  "connect.portPlaceholder": "Porta", // Port
  "connect.connecting": "Conectando…", // Connecting…
  "connect.connect": "Conectar", // Connect
  "connect.stop": "Parar",
  "connect.stagePreparing": "Preparando servidor…",
  "connect.stageTransferring": "Transferindo servidor…",
  "connect.stageStarting": "Iniciando servidor…",
  "connect.sshFingerprintLabel": (kt: string) =>
    `Impressão digital da chave do host SSH (${kt})`,
  "connect.sshHostNew":
    "Primeira conexão com este host — verifique a impressão digital antes de continuar.",
  "connect.sshHostChanged":
    "⚠ A chave deste host mudou — pode ser uma reinstalação do servidor ou um ataque man-in-the-middle. Continue apenas se tiver certeza.",
  "connect.urlCertChanged":
    "⚠ A impressão digital do certificado deste servidor mudou desde a última confirmação — pode ser uma reinstalação do servidor ou um ataque man-in-the-middle. Continue apenas se tiver certeza.",
  "connect.sshPasswordLabel": "Senha SSH",
  "connect.sshPasswordPlaceholder": "Senha da conta",
  "connect.savedHosts": "Hosts recentes",
  "connect.savedHostsAll": "Todos os hosts recentes",
  "connect.showAllHosts": (n: number) => `Ver todos (${n})`,
  "connect.forgetHost": "Esquecer este host",
  "connect.savedHasPassword": "Senha salva",
  "connect.rememberPassword": "Lembrar senha",
  "connect.showPassword": "Mostrar senha",
  "connect.hidePassword": "Ocultar senha",
  "connect.urlPasswordPlaceholder": "Senha de login",
  "connect.mirror": "Espelhar o app de desktop remoto", // Mirror the remote desktop app
  "connect.mirrorHint":
    "Abas, divisões e a sessão ativa ficam iguais às do app de desktop na máquina remota; alterações de qualquer lado aparecem em ambos. Se o app de desktop não estiver em execução, esta conexão abre diretamente o banco de dados dele, ou um banco de dados separado se não houver nenhum.", // Same tabs, splits, and active session as the desktop app on the remote machine; changes on either side show on both. If the desktop app is not running, this connection opens its database directly, or a separate database when there is none.
  "connect.shareDesktopDb": "Usar o banco de dados do app de desktop remoto",
  "connect.shareDesktopDbHint":
    "Compartilha um banco de dados com o app de desktop da máquina remota (melhor quando ambos têm a mesma versão). Desativado = banco de dados isolado.",

  // ── Sidebar ──
  "tree.newSession": "Nova sessão", // New Session
  "tree.newTerminalSession": "Novo terminal", // New Terminal
  "tree.newBrowserPage": "Nova página de navegador", // New Browser Page
  "tree.newAgentSession": (agent) => `Nova sessão ${agent}`, // New {agent} Session
  "tree.newAgentSessionGroup": "Mais sessões de agente", // More Agent Session
  "tree.newAgentSessionCustom": "Novo com argumentos…", // New with launch args…
  "tree.resumeSession": "Retomar sessão…", // Resume Session…
  "tree.newGroup": "Novo grupo", // New Group
  "tree.newSubgroup": "Novo subgrupo", // New Subgroup
  "tree.newChildSession": "Nova sessão filha", // New Child Session
  "tree.openSelected": "Abrir sessões selecionadas", // Open Selected Sessions
  "tree.archiveSelected": "Arquivar sessões selecionadas", // Archive Selected Sessions
  "tree.archiveSelectedItems": (n) => `Arquivar ${n} itens selecionados`, // Archive {n} Selected Items
  "tree.moveSelected": "Mover selecionados para…", // Move Selected to…
  "tree.deleteSelected": (n) => `Excluir ${n} itens selecionados`, // Delete {n} Selected Items
  "tree.removeProject": "Remover projeto", // Remove Project
  "tree.deleteGroup": "Excluir grupo", // Delete Group
  "tree.deleteSession": "Excluir sessão", // Delete Session
  "tree.projectRoot": "Raiz do projeto (sem grupo)", // Project root (no group)
  "tree.collectionRoot": (name: string) => `${name} (sem grupo)`,
  "tree.moveToSession": "Mover para baixo de uma sessão (como filha)", // Move under a session (as child)
  "tree.moveTo": "Mover para…", // Move to…
  "tree.openNewTab": "Abrir em nova aba", // Open in New Tab
  "tree.openInSplit": "Abrir em painel dividido", // Open in Split
  "tree.openSplitRight": "Abrir em divisão à direita", // Open in Split Right
  "tree.openSplitDown": "Abrir em divisão abaixo", // Open in Split Down
  "tree.openInFocusedPane": "Abrir no painel ativo", // Open in Focused Pane
  "tree.tileSelected": "Organizar sessões selecionadas lado a lado", // Tile Selected Sessions
  "tree.tileSelectedTooMany": "Organizar lado a lado (até 4 sessões)", // Tile Selected Sessions (up to 4)
  "tree.forkSession": "Bifurcar sessão", // Fork Session
  "tree.exportSession": "Exportar sessão…", // Export Session…
  "sessionTitle.menu": "Renomear com IA…",
  "sessionTitle.rename": "Renomear com IA",
  "sessionTitle.confirmHint": "O agente selecionado lerá toda a conversa e substituirá o nome atual da sessão por um novo título. Revise o agente, o modelo e o esforço de raciocínio antes de confirmar.",
  "sessionTitle.invalidSelection": "O modelo ou o esforço de raciocínio é inválido. Revise sua seleção e tente novamente.",
  "sessionTitle.agentUnavailable": "O agente selecionado está indisponível. Selecione outro agente ou verifique as configurações dele.",
  "sessionTitle.generating": "Gerando título…",
  "sessionTitle.unavailable": "Esta sessão não tem uma conversa disponível para leitura.",
  "sessionTitle.noAgent": "Nenhum agente compatível está instalado. Instale Claude, Codex, OpenCode, Pi, OMP ou Grok para gerar títulos.",
  "sessionTitle.busy": "Já está sendo gerado um título para esta sessão.",
  "sessionTitle.tooLarge": "A conversa é longa demais para gerar um título. O título atual foi mantido.",
  "sessionTitle.timeout": "O tempo limite para gerar o título foi excedido. Tente novamente.",
  "sessionTitle.invalid": "O agente retornou um título inválido. Tente novamente.",
  "sessionTitle.changed": "A sessão foi alterada durante a geração do título, por isso ele não foi atualizado.",
  "sessionTitle.failed": "O agente não conseguiu gerar um título. Tente novamente.",
  "sessionTitle.menuSelected": (n) => `Renomear ${n} sessões selecionadas com IA…`,
  "sessionTitle.menuGroup": (n) => `Renomear ${n} sessões do grupo com IA…`,
  "sessionTitle.batchRename": "Renomear em lote com IA",
  "sessionTitle.batchConfirmHint": "O agente selecionado lerá cada conversa na íntegra e substituirá o nome de cada sessão por um novo título. Revise as sessões e as configurações antes de confirmar.",
  "sessionTitle.batchSessions": (selected, total) => `Sessões (${selected} de ${total} selecionadas)`,
  "sessionTitle.batchSelectAll": "Selecionar tudo",
  "sessionTitle.batchDeselectAll": "Limpar seleção",
  "sessionTitle.batchSubmit": (n) => (n === 1 ? "Renomear 1 sessão" : `Renomear ${n} sessões`),
  "sessionTitle.batchProgress": (done, total) => `Renomeando (${done}/${total})…`,
  "sessionTitle.batchQueued": "Na fila",
  "sessionTitle.batchCancelled": "Cancelado",
  "sessionTitle.batchSummary": (renamed, failed) => `${renamed} renomeada(s), ${failed} com falha.`,
  "sessionTitle.batchRetryFailed": (n) => (n === 1 ? "Tentar novamente 1 falha" : `Tentar novamente ${n} falhas`),
  "tree.sessionInfo": "Informações da sessão", // Session Info
  "tree.groupInfo": "Informações do grupo", // Group Info
  "tree.collectionInfo": "Informações da coleção", // Collection Info
  "tree.projectInfo": "Informações do projeto", // Project Info
  "tree.codeAudit": "Auditoria de código", // Code audit
  "info.branch": "Ramo", // Branch
  "info.path": "Caminho", // Path
  "info.recentCommits": "Commits recentes", // Recent Commits
  "info.noCommits": "Sem commits", // No commits
  "tree.killProcess": "Encerrar processo", // Kill Process
  "tree.killProcessSelected": (n: number) => `Encerrar ${n} processos`, // Kill {n} Processes
  "tree.killProcessConfirm": (name: string) => `Encerrar o processo de “${name}”? A tarefa atual será interrompida. O histórico da conversa e os arquivos salvos serão mantidos.`,
  "tree.killProcessConfirmMany": (n: number) => `Encerrar os processos de ${n} sessões em execução? As tarefas atuais serão interrompidas. O histórico das conversas e os arquivos salvos serão mantidos.`,
  "tree.confirmArchive": (count: number) => `Arquivar${count ? " " + count : ""}?`,
  "tree.confirmDelete": (count: number) => `Excluir${count ? " " + count : ""}?`,
  "tree.archiveFailed": "Não foi possível arquivar a sessão.",
  "tree.deleteFailed": "Não foi possível excluir a sessão.",
  "tree.chronological": "Sessões por última atividade (pendentes primeiro)",
  "tree.archiveSession": "Arquivar sessão", // Archive Session
  "tree.archiveGroup": "Arquivar grupo", // Archive Group
  "tree.archiveCollection": "Arquivar coleção", // Archive Collection
  // Temporary (draft) sessions
  "tree.scratchTag": "temp", // scratch
  "tree.persistSession": "Tornar sessão permanente…", // Make Permanent Session…
  "tree.persistDoc": "Salvar no disco…", // Save to Disk…
  "tree.closeScratch": "Fechar rascunho", // Close Scratch
  "tree.importProject": "Importar projeto", // Import Project
  "tree.createProject": "Criar projeto",
  "tree.dropFoldersHint": "Solte pastas aqui para adicioná-las como projetos",
  // New Collection / Collection name / research / Create Collection / No directory / Delete Collection
  "tree.newCollection": "Nova coleção",
  "tree.convertToCollection": "Converter em coleção",
  "tree.deleteCollection": "Excluir coleção",
  "collection.title": "Nova coleção",
  "collection.name": "Nome da coleção",
  "collection.namePlaceholder": "research",
  "collection.submit": "Criar coleção",
  "collection.duplicateName": "Já existe uma coleção com este nome.",
  "collection.tag": "Sem diretório",
  "collection.deleteTitle": "Excluir coleção",
  "collection.deleteBody": (name) =>
    `Excluir a coleção "${name}"? Seus projetos serão movidos para o nível superior com todo o conteúdo preservado. Os grupos e as sessões não arquivadas vinculados diretamente à coleção serão excluídos; as sessões arquivadas serão mantidas.`,
  "collection.projectCount": (count) => (count === 1 ? "1 projeto" : `${count} projetos`), // {count} projects
  "collection.renameTitle": "Renomear coleção",
  "collection.convertTitle": "Converter em coleção",
  "collection.convertDesc": "Converte este grupo em uma coleção para organizar projetos e subgrupos dentro dele. As sessões e os subgrupos existentes são mantidos.",
  "collection.convertSubmit": "Converter",
  "collection.moveTo": "Mover para coleção",
  "collection.none": "Nível superior",
  "collection.setWorkingDir": "Definir diretório de trabalho…",
  "collection.setWorkingDirTitle": "Diretório de trabalho da coleção",
  "collection.workingDir": "Diretório de trabalho",
  "collection.workingDirOptional": "Diretório de trabalho (opcional)",
  "collection.workingDirPlaceholder": "Deixe vazio para não definir diretório padrão",
  "collection.workingDirDesc": "As novas sessões criadas nesta coleção começam neste diretório. As subcoleções sem diretório próprio herdam esse caminho.",
  "collection.workingDirHint": "Deixe vazio para não vincular um diretório padrão. As sessões serão iniciadas no diretório inicial.",
  "collection.workingDirInheritHint": (parentName, path) =>
    `Deixe vazio para herdar de “${parentName}” (${path}).`,
  "collection.inheritedFrom": (parentName) => `Herdado de ${parentName}`,
  "group.setProject": "Definir projeto…",
  "group.setProjectTitle": "Projeto do grupo",
  "group.project": "Projeto",
  "group.projectNone": "Nenhum",
  "group.projectDesc":
    "Novas sessões neste grupo, e em subgrupos sem projeto próprio, iniciam na pasta do projeto e contam como trabalho dele.",
  "group.projectInherit": (groupName, projectName) => `Herdar de “${groupName}” (${projectName})`,
  "group.projectInheritedFrom": (projectName, groupName) => `${projectName} (herdado de ${groupName})`,
  "collection.clearWorkingDir": "Limpar",
  "tree.cloneProject": "Clonar do Git", // Clone from Git
  "createProject.title": "Criar projeto",
  "createProject.name": "Nome do projeto",
  "createProject.namePlaceholder": "meu-projeto",
  "createProject.choose": "Escolher…",
  "createProject.invalidName": "Digite um único nome de pasta sem / ou \\.",
  "createProject.creating": "Criando…",
  "createProject.submit": "Criar projeto",
  "clone.title": "Clonar repositório Git", // Clone Git Repository
  "clone.url": "URL do repositório", // Repository URL
  "clone.urlPlaceholder": "https://… ou git@…",
  "clone.branch": "Branch (opcional)", // Branch (optional)
  "clone.branchPlaceholder": "Branch padrão se vazio", // Default branch if empty
  "clone.folder": "Nome da pasta", // Folder name
  "clone.folderPlaceholder": "Automático pela URL", // Auto from URL
  "clone.cloning": "Clonando…", // Cloning…
  "clone.cancelling": "Cancelando…",
  "clone.stageStarting": "Iniciando o Git…",
  "clone.stageConnecting": "Conectando ao repositório…",
  "clone.stagePreparing": "Preparando objetos…",
  "clone.stageReceiving": "Recebendo objetos…",
  "clone.stageResolving": "Resolvendo deltas…",
  "clone.stageCheckout": "Extraindo arquivos…",
  "clone.stageFinalizing": "Finalizando…",
  "clone.stageImporting": "Importando projeto…",
  "clone.elapsed": (seconds: number) => `${seconds} s decorridos`,
  "clone.slowHint":
    "Sem progresso há 30 segundos. Verifique a rede ou o proxy da máquina remota; você pode cancelar e tentar novamente.",
  "clone.submit": "Clonar", // Clone
  "tree.archivedSessions": "Sessões arquivadas", // Archived Sessions
  "tree.searchPlaceholder": "Buscar sessões / grupos…", // Search sessions / groups…
  "tree.clearSearch": "Limpar busca", // Clear search
  "tree.filterWorking": "Em andamento", // Working
  "tree.filterAsking": "Pendente", // Pending
  "tree.filterWaiting": "Visto", // Viewed
  "tree.filterBackground": "Tarefas ativas", // Tasks running
  "tree.filterStatus": "Filtrar por status", // Filter by status
  "tree.refreshStatusFilter": "Atualizar filtro de status",
  "tree.refreshStatusMatch": "Atualizar status",
  "tree.setStatus": "Definir status", // Set Status
  "tree.muteSession": "Silenciar", // Mute
  "tree.unmuteSession": "Desativar silenciamento", // Unmute
  "tree.mutedHint": "Silenciada · nunca entra em Pendente", // Muted · never enters Pending
  "tree.filterStatusSection": "Status", // Status
  "tree.filterMarkSection": "Marca", // Mark
  "tree.sortSection": "Ordem", // Order
  "tree.sortByActivity": "Ordenar por atividade", // Sort by activity
  "tree.newSessionsAtTop": "Inserir novas sessões no topo",
  "tree.limitSidebarSessions": "Limitar a 5 sessões",
  "tree.showMoreSessions": "Mostrar mais",
  "tree.sortByActivityHint": "Mantém no topo os projetos e sessões com atividade mais recente; ao desativar, restaura a ordem manual.", // Keeps the most recently active projects and sessions at the top; off restores the manual order.
  "tree.viewMainName": "Principal",
  "tree.viewUntitled": "Visualização sem nome",
  "tree.viewDefaultName": (n) => `Visualização ${n}`,
  "tree.viewPrimary": "Visualização principal",
  "tree.viewManage": "Gerenciar visualização",
  "tree.viewSetPrimary": "Definir como principal",
  "tree.viewRename": "Renomear visualização",
  "tree.viewName": "Nome da visualização",
  "tree.viewDelete": "Excluir visualização",
  "tree.viewDeletePrimary": "A visualização principal não pode ser excluída",
  "tree.viewDeleteTitle": "Excluir visualização em árvore",
  "tree.viewDeleteConfirm": (name) =>
    `Excluir “${name}”? A busca e os filtros salvos serão removidos; projetos e sessões não serão afetados.`,
  "tree.viewSplitRight": "Dividir a visualização em árvore à direita",
  "tree.viewSplitDown": "Dividir a visualização em árvore abaixo",
  "tree.viewAdd": "Copiar a visualização atual para uma nova aba",
  "tree.viewCount": (n) => `${n} visualizaç${n === 1 ? "ão" : "ões"} em árvore`,
  "mark.menu": "Marca", // Mark
  "mark.urgent": "Urgente", // Urgent
  "mark.important": "Importante", // Important
  "mark.bug": "Bug", // Bug
  "mark.done": "Concluído", // Done
  "mark.wip": "Em andamento", // In progress
  "mark.pinned": "Fixado", // Pinned
  "mark.idea": "Ideia", // Idea
  "mark.caution": "Atenção", // Caution
  "tree.clearAllNotifications":
    "Limpar todos os indicadores de notificação (pontos de sessão e selo do Dock)", // Clear all notification badges…
  "tree.noProjectsPre":
    "Nenhum projeto ainda. Clique no ícone de pasta ou pressione ", // No projects yet. Click the folder button, or press
  "tree.noProjectsPost": " para importar um diretório.", // to import a directory.
  "tree.openProject": "Abrir projeto", // Open Project
  "tree.noAttention": "Nenhuma sessão corresponde ao filtro de status", // No sessions match the status filter
  "tree.noMatch": "Sem resultados", // No matches
  "tree.otherProjects": "Outros projetos", // Other projects

  // Dialog fields
  "tree.groupName": "Nome do grupo", // Group name
  "tree.sessionNameAuto": "Nome da sessão (vazio = automático)", // Session name (leave empty to auto-name)
  "tree.editSession": "Editar sessão", // Edit Session
  "tree.sessionName": "Nome da sessão", // Session name
  "tree.shellLabel": "Shell (vazio = padrão do sistema)", // Shell (leave empty for system default)
  "tree.shellMenu": "Shell",
  "tree.downloadFullGitbash": "Baixar Git Bash completo",
  "gitbash.title": "Git Bash",
  "gitbash.downloading": "Baixando Git Bash completo…",
  "gitbash.extracting": "Extraindo Git Bash completo…",
  "gitbash.done": "Git Bash completo está pronto.",
  "gitbash.failed": "Falha ao baixar o Git Bash",
  "tree.shellSystemDefault": "Padrão do sistema", // System default
  "tree.shellSystemDefaultWithName": (name: string) => `${name} (padrão)`,
  "form.customOption": "Personalizado…", // Custom…
  "tree.cwdLabel": "Diretório de trabalho (vazio = raiz do projeto)", // Working directory (leave empty for project root)
  "tree.initCmdLabel": "Comando de inicialização (opcional)", // Startup command (optional)
  "tree.engineLabel": "Abre em",
  "tree.engineTui": "Visão de terminal",
  "tree.engineChat": "Visão de conversa",
  // The agent runs its own terminal interface.
  "tree.engineTuiHint": "O agente usa a própria interface de terminal.",
  // Messages and tool cards, with buttons for permission questions.
  "tree.engineChatHint": "Apresentação com mensagens e cartões de ferramentas; as solicitações de permissão são respondidas na interface.",
  "tree.agentArgsLabel": "Argumentos de inicialização (opcional)", // Launch args (optional)
  // Working directory / Leave empty for the default
  "tree.workingDirLabel": "Diretório de trabalho",
  "tree.workingDirPlaceholder": "Deixe vazio para usar o padrão",
  "preset.savedTitle": "Predefinições salvas",
  "preset.empty": "Nenhuma predefinição salva.",
  "preset.deleteHint": "Excluir uma predefinição não exclui as sessões existentes.",
  "preset.deleteNamed": (name: string) => `Excluir a predefinição “${name}”`,
  "preset.deleteConfirm": (name: string) => `Excluir a predefinição “${name}”?`,
  "preset.execPathLabel": "Executável (opcional)",
  "preset.execPathPlaceholder": "/usr/local/bin/claude",
  "preset.execPathHint":
    "Deixe vazio para usar o comando configurado do agente. Informe para que apenas esta sessão use um substituto compatível.",
  "preset.saveLabel": "Salvar como predefinição",
  "preset.namePlaceholder": "Nomeie esta predefinição",
  "preset.iconChoose": "Escolher ícone",
  "preset.iconClear": "Remover",
  "preset.iconHint":
    "Imagens quadradas funcionam melhor; as demais são cortadas e reduzidas para 64x64.",
  "tree.permissionSkipLabel": "Pular todas as confirmações de permissão", // Skip all permission confirmations
  "tree.permissionSkipHint":
    "Inicia com a flag de bypass deste agente (ex.: Claude --dangerously-skip-permissions; o Codex também desativa o sandbox). Vale a cada inicialização — use com cuidado.",
  "tree.permissionUnsupported":
    "O OpenCode controla permissões pelo arquivo de configuração — sem flag de inicialização, então isto não se aplica.",
  "tree.permissionUnsupportedPi":
    "O Pi executa ferramentas sem solicitações de permissão por design — isto não se aplica.",

  // Diálogo "Nova sessão de agente"
  "newAgent.desc":
    "Opcionalmente, nomeie a sessão e adicione argumentos de inicialização personalizados (passados ao comando do agente, ex.: --model opus). Deixe ambos vazios e pressione Enter para iniciá-la normalmente.", // Optionally name the session and add custom launch args…

  // Delete confirmation
  "tree.batchDeleteTitle": "Exclusão em lote", // Batch Delete
  "tree.deleteProjectTitle": "Excluir projeto", // Delete Project
  "tree.deleteGroupTitle": "Excluir grupo", // Delete Group
  "tree.deleteSessionTitle": "Excluir sessão", // Delete Session
  "tree.batchDeleteBody": (n) =>
    `Excluir os ${n} itens selecionados (projetos/grupos excluem em cascata seus subgrupos e sessões). Esta ação não pode ser desfeita.`, // Delete the {n} selected items…
  "tree.deleteProjectBody": (name) =>
    `Excluir o projeto "${name}"? Todos os seus subgrupos e sessões também serão excluídos. Esta ação não pode ser desfeita.`, // Delete project "{name}"?…
  "tree.deleteGroupBody": (name) =>
    `Excluir o grupo "${name}"? Todos os seus subgrupos e sessões também serão excluídos. Esta ação não pode ser desfeita.`, // Delete group "{name}"?…
  "tree.deleteSessionBody": (name) =>
    `Excluir a sessão "${name}" (e todas as suas sessões filhas)? Esta ação não pode ser desfeita.`, // Delete session "{name}"…

  // Session information dialog
  "info.name": "Nome", // Name
  "info.type": "Tipo", // Type
  "info.status": "Estado", // Status
  "info.notYetCaptured":
    "Ainda não gerado (capturado após a primeira execução)", // Not yet generated (captured after first run)
  "info.sessionId": "ID da sessão", // Session ID
  "info.projectId": "ID do projeto", // Project ID
  "info.cwd": "Diretório", // Working dir
  "info.initCmd": "Comando", // Startup cmd
  "info.agentArgs": "Argumentos", // Launch args
  "info.launchCmd": "Comando completo", // Full launch command
  "info.permission": "Permissão", // Permission
  "info.permissionSkip": "Pular todas as confirmações", // Skip all confirmations
  "info.parentSessionId": "ID do pai", // Parent ID
  "info.termTitle": "Título do terminal", // Terminal title
  "info.notifications": "Notificações", // Notifications
  "info.muted": "Silenciada (nunca entra em Pendente)", // Muted (never enters Pending)
  "info.createdAt": "Criado em", // Created at

  // Resume-session dialog
  "importSessions.results": ({ count }: { count: number }) => `Resultados: ${count}`,
  "importSessions.selected": ({ count }: { count: number }) => `Selecionadas: ${count}`,
  "importSessions.clearSelection": "Limpar seleção",
  "importSessions.clearFilters": "Limpar filtros",
  "importSessions.agentFilter": "Filtrar por agente",
  "importSessions.allAgents": "Todos os agentes",
  "importSessions.noHistory": "Nenhuma sessão anterior foi encontrada para o diretório deste projeto.",
  "importSessions.title": "Importar sessões",
  "importSessions.description": "Encontre sessões existentes do Codex, Claude, OpenCode, Pi, OMP, ZCode, DeepSeek e Kiro cujo diretório de trabalho corresponda a este projeto. Selecione as sessões para adicioná-las ao projeto e abra uma delas para continuar a conversa. No momento, só é possível visualizar históricos do Kiro que contenham apenas texto.",
  "importSessions.search": "Pesquisar por título, agente ou ID da sessão",
  "importSessions.empty": "Nenhuma sessão correspondente encontrada.",
  "importSessions.imported": "Já importada",
  "importSessions.confirm": ({ count }: { count: number }) => `Importar (${count})`,
  "importSessions.success": ({ count }: { count: number }) => `Sessões adicionadas ao projeto: ${count}.`,
  "resume.title": "Retomar sessão", // Resume Session
  "resume.desc":
    "Escolha o tipo de agente e informe o session id próprio do agente; ao abrir, a conversa original é retomada.", // Pick the agent type and enter the agent's own session id…
  "resume.agentType": "Tipo de agente", // Agent type
  "resume.sessionIdPlaceholder": "Session id da conversa", // Conversation session id
  "resume.confirm": "Retomar e abrir", // Resume & Open

  // New worktree-session dialog
  "tree.newWorktreeSession": "Nova sessão de worktree…", // New Worktree Session…
  "worktree.worktreeNameLabel": "Nome do worktree", // Worktree name
  "worktree.worktreeNameHint":
    "Usado como nome do diretório e do branch do worktree.", // Used as the worktree directory and branch name.
  "worktree.createFailed": "Não foi possível criar o worktree", // Couldn't create the worktree
  "worktree.noRepoRoot":
    "Este projeto não tem um caminho de repositório git utilizável.", // This project has no usable git repository path.
  // ── Worktree selector for custom session creation ──
  "worktreeSel.label": "Worktree",
  "worktreeSel.modeNone": "Nenhum", // None
  "worktreeSel.modeNew": "Novo", // New
  "worktreeSel.modeExisting": "Existente", // Existing
  "worktreeSel.loading": "Carregando worktrees…", // Loading worktrees…
  "worktreeSel.empty": "Nenhum worktree existente neste repositório.", // No existing worktrees in this repository.
  "worktreeSel.loadFailed":
    "Não foi possível listar os worktrees (não é um repositório git?).", // Couldn't list worktrees (not a git repository?).
  "group.worktreeHint":
    "As sessões criadas neste grupo usarão este worktree por padrão.", // Sessions created in this group will use this worktree by default.
  "worktree.moveGroupTitle": "Mover o grupo para um worktree",
  "worktree.moveGroupHint":
    "As sessões criadas neste grupo a partir de agora usarão este worktree. As já existentes mantêm o diretório atual.",

  // ── Archive panel ──
  "archive.title": "Sessões arquivadas", // Archived Sessions
  "archive.empty1": "Nenhuma sessão arquivada.", // No archived sessions.
  "archive.empty2":
    'Clique com o botão direito em uma sessão na barra lateral e escolha "Arquivar sessão" para guardá-la aqui.', // Right-click a session in the sidebar…
  "archive.restore": "Restaurar como sessão normal", // Restore to normal session
  "archive.export": "Exportar contexto completo como Markdown", // Export full context as Markdown
  "archive.deleteForever": "Excluir permanentemente (com a gravação)", // Delete permanently (with recording)
  "archive.pickOne":
    "Selecione uma sessão arquivada à esquerda para ver a transcrição", // Select an archived session on the left…
  "archive.recordingEnd": "--- Fim da gravação ---", // --- End of recording ---
  "archive.readRecordingFailed": (err) => `Falha ao ler a gravação: ${err}`, // Failed to read recording: {err}
  "archive.searchRecording": "Buscar na gravação…", // Search in recording…
  "archive.searchTranscript": "Buscar na transcrição…", // Search transcript…
  "archive.searchPlaceholder": "Buscar conteúdo arquivado…", // Search archived content…
  "archive.msgCountAll": (n) => (n === 1 ? "1 mensagem" : `${n} mensagens`), // {n} messages
  "archive.msgCountFiltered": (shown, total) => `${shown} / ${total} mensagens`, // {shown} / {total} messages
  "archive.you": "Você", // You
  "archive.toolsUsed": (tools) => `Ferramentas: ${tools}`, // Tools: {tools}
  "archive.noMatch": "Nenhuma mensagem correspondente", // No matching messages
  "archive.emptyTranscript": "A transcrição está vazia", // Transcript is empty
  "archive.loadingTranscript": "Carregando transcrição…", // Loading transcript…

  // ── Global session-content search ──
  "search.allPlaceholder": "Pesquisar sessões, conteúdo e conhecimento…",
  "search.inLocationPlaceholder": (name) => `Pesquisar em ${name}…`, // Search in {name}…
  "search.allLocations": "Todos os projetos e coleções", // All projects & collections
  "search.filterLocation": "Filtrar por projeto ou coleção", // Filter by project or collection
  "search.hint":
    'Pesquise o conteúdo das sessões. As arquivadas são excluídas por padrão — marque "Incluir arquivadas" para incluí-las.', // Search session content. Archived sessions are excluded by default.
  "search.includeArchived": "Incluir arquivadas", // Include archived
  "search.includeArchivedHint":
    "Pesquisar também em sessões arquivadas (desativado por padrão)", // Also search archived sessions (off by default)
  "search.searching": "Pesquisando…", // Searching…
  "search.progress": (sessions, bytes) => `Pesquisando… ${sessions} sessões verificadas · ${bytes} lidos`,
  "search.noResults": "Nenhuma correspondência encontrada", // No matches found
  "search.sessionCount": (n) => (n === 1 ? "1 sessão" : `${n} sessões`), // n sessions
  "search.matchCount": (n) =>
    n === 1 ? "1 correspondência" : `${n} correspondências`, // n matches
  "search.pickSession":
    "Selecione uma sessão à esquerda para ver as correspondências", // Select a session on the left to see its matches
  "search.openSession": "Abrir sessão", // Open session
  "search.backToResults": "Voltar aos resultados", // Back to results
  "search.archivedBadge": "Arquivada", // Archived
  "search.summary": (m, s) =>
    `${m} ${m === 1 ? "correspondência" : "correspondências"} · ${s} ${s === 1 ? "sessão" : "sessões"}`, // X matches · N sessions
  "search.pending": (n) =>
    n === 1 ? "1 sessão ainda está sendo indexada, então os resultados podem estar incompletos." : `${n} sessões ainda estão sendo indexadas, então os resultados podem estar incompletos.`, // N sessions are still being indexed, so results may be incomplete
  "search.matchPosition": (n, total) => `${n} de ${total}`, // N of M
  "search.roleTerminal": "Terminal", // Terminal
  "search.collapseGroup": "Recolher", // Collapse
  "search.expandGroup": "Expandir", // Expand
  "search.cappedNote": (l, total) => `${l} de ${total} localizáveis`, // L of total locatable
  "search.resultCount": (n) => (n === 1 ? "1 resultado" : `${n} resultados`),
  "search.scopeAll": "Tudo",
  "search.scopeSessions": "Sessões",
  "search.scopeContent": "Conteúdo",
  "search.scopeKnowledge": "Conhecimento",
  "search.sectionAttention": "Requer atenção",
  "search.sectionRecent": "Abertas e recentes",
  "search.sectionSessions": "Sessões",
  "search.sectionContent": "Conteúdo das sessões",
  "search.sectionKnowledge": "Base de conhecimento",
  "search.sectionNotes": "Notas",
  "search.sectionMemories": "Conhecimento de sessão",
  "search.recentQueries": "Pesquisas recentes",
  "search.clearRecent": "Limpar",
  "search.clearInput": "Limpar pesquisa",
  "search.viewAll": (n) => `Ver todos (${n})`,
  "search.filterAgent": "Filtrar por tipo",
  "search.allAgents": "Todos os tipos",
  "search.badgeOpen": "Aberta",
  "search.badgeAttention": "Atenção",
  "search.openInArchive": "Abrir no arquivo",
  "search.openEntry": "Abrir entrada",
  "search.openNote": "Abrir nota",
  "search.keyNavigate": "Navegar",
  "search.keyOpen": "Abrir",
  "search.keyScope": "Escopo",
  "search.keyClose": "Fechar",
  "search.emptyLandingTitle": "Ir para qualquer lugar no VelaTerm",
  "search.emptyLandingDesc":
    "Encontre sessões por nome ou caminho, pesquise no histórico de conversas e terminais ou consulte notas da base de conhecimento.",
  "search.sectionAllSessions": "Todas as sessões",
  "search.emptyContentTitle": "Pesquisar conteúdo das sessões",
  "search.emptyContentDesc":
    "Digite palavras-chave para pesquisar no histórico de conversas e na saída do terminal.",
  "search.emptyKnowledgeTitle": "Ainda não há entradas de conhecimento nem notas",
  "search.emptyKnowledgeDesc":
    "As entradas de conhecimento de sessão e as notas Markdown locais aparecerão aqui assim que forem criadas.",
  "search.emptyKnowledge":
    "Digite para pesquisar entradas de conhecimento de sessão e notas locais.",
  "search.noKnowledgeResults": "Nenhuma entrada ou nota correspondente encontrada.",
  "search.lineLabel": (line) => `Linha ${line}`,

  // ── Center pane ──
  "center.noSession": "Sem sessão", // No session
  "center.createTerminal": "Criar terminal", // Create Terminal
  "center.startTitle": "Iniciar uma sessão", // Start a session
  "center.startHint": "Escolha uma sessão na barra lateral ou comece uma nova.", // Pick one from the sidebar, or start something new.
  "tab.unsavedDot": "Alterações não salvas", // Unsaved changes
  "tab.newTerminal": "Novo terminal", // New terminal
  "tab.listTabs": "Listar abas abertas",
  "tab.filterPlaceholder": "Filtrar abas abertas…",
  "tab.noMatchingTabs": "Nenhuma aba correspondente",
  "tab.newDocument": "Novo documento", // New document
  "tab.bgTitle": (n) =>
    `Abas em segundo plano: ${n} (processos ainda em execução)`, // Background keep-alive tabs: {n}…
  "tab.bgLabel": (n) => `Fundo ${n}`, // Background {n}
  "tab.scratchFallback": "(terminal temporário)", // (scratch terminal)
  "tab.killBgTab":
    "Encerrar esta aba em segundo plano (seus processos serão encerrados)", // Kill this background tab…
  "tab.newBrowserTab": "Nova aba", // New Tab
  "tab.refreshFile": "Recarregar arquivo", // Refresh File
  "tab.closeOthers": "Fechar outras abas", // Close Other Tabs
  "tab.closeRight": "Fechar abas à direita", // Close Tabs to the Right
  "tab.closeAll": "Fechar todas as abas", // Close All Tabs
  "tab.sendToBackground": "Enviar para segundo plano", // Send to Background

  // ── Navegador integrado ──
  "browser.back": "Voltar", // Back
  "browser.forward": "Avançar", // Forward
  "browser.reload": "Recarregar", // Reload
  "browser.desktopOnly":
    "As abas do navegador abrem apenas no aplicativo de desktop.", // Browser tabs open in the desktop app only.
  "browser.stop": "Parar o carregamento", // Stop loading
  "browser.openExternal": "Abrir no navegador do sistema", // Open in system browser
  "browser.addressPlaceholder": "Digite uma URL ou termos de busca", // Enter URL or search terms
  "browser.quickAccess": "Acesso rápido", // Quick access
  "browser.loading": "Carregando…", // Loading…
  // Application-exit confirmation and dormant restored sessions.
  "quit.title": "Sair do VelaTerm?", // Quit VelaTerm?
  "quit.closeWindowTitle": "Fechar a janela principal?", // Close the main window?
  "quit.body":
    "Todas as sessões de terminal e de agente em execução serão encerradas.", // Any running terminal and agent sessions will be stopped.
  "quit.remoteWindows": "As janelas remotas abertas também serão fechadas.", // Open remote windows will also be closed.
  "quit.saveWorkspace": "Salvar espaço de trabalho", // Save workspace
  "quit.saveWorkspaceHint":
    "Abrir as mesmas abas e divisões na próxima vez. Os terminais são restaurados, mas não reiniciados.", // Reopen the same tabs and splits next time. Terminals are restored but not restarted.
  "quit.confirm": "Sair", // Quit
  "dormant.body":
    "Restaurado do espaço de trabalho salvo. Nenhum processo em execução ainda.", // Restored from your saved workspace. No process is running yet.
  "dormant.start": "Iniciar", // Start
  "overlimit.title": (max) => `Limite de segundo plano excedido (${max})`, // Background keep-alive over limit ({max})
  "overlimit.body":
    "All background tabs are working or awaiting your reply. Choose one to end:", // All background tabs are working or awaiting your reply. Choose one to end:
  "overlimit.kill": "End Selected", // End Selected
  "overlimit.keep": "Keep for Now", // Keep for Now
  "overlimit.earliest": "earliest", // earliest
  "overlimit.statusWorking": "working", // working
  "overlimit.statusAsking": "awaiting reply", // awaiting reply
  "overlimit.statusWaiting": "waiting", // waiting

  // ── Terminal pane ──
  "term.paste": "Colar", // Paste
  "term.pasteUseShortcut": "Colar (pressione ⌘V)", // Paste (press ⌘V)
  "term.selectAll": "Selecionar tudo", // Select All
  "term.autoCopied": (n: number) => `${n} caracteres copiados · ⌘V para colar`,
  "term.clear": "Limpar", // Clear
  "term.searchMenu": "Buscar…", // Search…  ⌘F
  "term.splitRight": "Dividir à direita", // Split right (⌘D)
  "term.splitDown": "Dividir abaixo", // Split down (⌘⇧D)
  "term.closePane": "Fechar divisão", // Close split
  "term.redraw": "Redesenhar", // Redraw
  "pane.chatFontSettings": "Configurações de fonte da conversa", // Conversation font settings
  "pane.termFontSettings": "Configurações de fonte do terminal", // Terminal font settings
  "term.mirrorTooltip":
    "Exibindo em espelho (tamanho controlado por outro cliente). Clique para ajustar o PTY a esta janela", // Mirroring (size controlled by another client)…
  "term.mirrorBadge": (dims) =>
    `⤢ Espelho${dims} · clique para ajustar a esta janela`, // ⤢ Mirror{dims} · click to fit this window
  "term.mirrorBadgeMobile": (dims) =>
    `⤢ Espelho${dims} · ajustar a esta janela`, // ⤢ Mirror{dims} · fit this window
  "term.imgUploadFailed": (n, lastError) =>
    `Falha no envio de ${n} imagem${n === 1 ? "" : "ns"}${lastError ? `: ${lastError}` : ""}`, // Image upload failed for {n} images…
  "term.imgClipboardUnavailable":
    "Não foi possível ler a imagem da área de transferência. Copie-a novamente e tente outra vez.",
  "term.starting": (agent) => `Iniciando ${agent}…`, // Starting {agent}…
  "term.startFailed": (err) => `Falha ao iniciar: ${err}`, // Failed to start: {err}

  // ── Cartão de ajuda para instalar um agente ──
  "agentVersion.label": "Versão do agente",
  "agentVersion.loading": "Verificando a versão…",
  "agentVersion.unavailable": "Versão indisponível",
  "agentVersion.running": (version) => `Versão em execução: ${version}`,
  "agentVersion.installed": (version) => `Versão instalada: ${version}`,
  "agentVersion.update": (version) => `Atualização: v${version}`,
  "agentVersion.upgrade": (version) => `A versão ${version} está disponível. Abrir as instruções oficiais de atualização.`,
  "agentVersion.checkFailed": "Não foi possível verificar as atualizações.",
  "agentVersion.upgradeAction": (version) => `A versão ${version} está disponível. Clique para atualizar.`,
  "agentUpdate.title": (label) => `Atualizar ${label}`,
  "agentUpdate.commandHint": "O VelaTerm vai executar o comando de atualização do próprio agente:",
  "agentUpdate.confirm": "Atualizar",
  "agentUpdate.docs": "Instruções oficiais",
  "agentUpdate.running": "Atualizando…",
  "agentUpdate.background": "Você pode fechar esta janela; a atualização continuará.",
  "agentUpdate.waiting": "Aguardando a saída…",
  "agentUpdate.succeeded": (label, version) => `${label} foi atualizado para a v${version}.`,
  "agentUpdate.unchanged": (version) => `O comando terminou, mas a versão instalada ainda é a v${version}. Verifique a saída acima.`,
  "agentUpdate.finished": "O comando de atualização terminou. Verifique a saída acima.",
  "agentUpdate.failed": "A atualização não foi concluída. Verifique a saída acima ou copie o comando e execute-o em um terminal.",
  "agentUpdate.broken": (label) => `${label} não inicia após a atualização, então a atualização ficou incompleta. Verifique a saída acima ou reinstale ${label}.`,
  "agentUpdate.timedOut": "A atualização foi interrompida após 15 minutos. Copie o comando e execute-o em um terminal.",
  "agentUpdate.restartHint": "Esta conversa ainda usa a versão anterior. Reinicie o agente para trocar: a conversa é mantida e a nova versão será iniciada com sua próxima mensagem.",
  "agentUpdate.restart": "Reiniciar agente",
  "agentUpdate.startFailed": "Não foi possível iniciar a atualização. Tente novamente.",
  "agentInstall.title": (label) => `${label} não está instalado`, // {label} is not installed
  "agentInstall.desc": (label) =>
    `O VelaTerm não encontrou ${label} no seu PATH. Instale-o para iniciar esta sessão.`, // couldn't find {label} on PATH
  "agentInstall.install": "Instalar agora", // Install now
  "agentInstall.retry": "Tentar novamente", // Retry launch
  "agentInstall.dismiss": "Faço eu mesmo", // I'll do it myself
  "agentInstall.docs": "Documentação", // Install docs
  "agentInstall.needsNode": "Requer Node.js / npm", // Requires Node.js / npm
  "agentInstall.runInTerminal": "Execute este comando em um terminal para instalar e depois envie sua mensagem novamente.",
  "agentInstall.installing": "Instalando…", // Installing…
  "agentInstall.installingDesc": "Baixando e instalando. Isso pode levar alguns minutos.", // Downloading and installing. This can take a few minutes.
  "agentInstall.installFailed": "A instalação não foi concluída. Execute este comando em um terminal para ver o que deu errado e depois envie sua mensagem novamente.", // Installation didn't finish. Run this command in a terminal to see what went wrong, then send your message again.
  "agentInstall.afterInstall": "Após instalar:", // After install:
  "agentInstall.pathSaved": (label: string) =>
    `Caminho do executável de ${label} salvo nas Configurações:`, // executable path saved to Settings
  "agentInstall.doneTitle": (label: string) => `${label} está instalado`, // {label} is installed
  "agentInstall.doneDesc": "Reinicie esta sessão para começar a usá-lo.", // Relaunch this session to start using it.
  "agentInstall.restartNow": "Reiniciar agora", // Relaunch now
  "agentInstall.later": "Mais tarde", // Later
  "agentInstall.pathLabel": "Caminho do executável", // Executable path
  "agentInstall.pathPlaceholder": (bin: string) => `~/.local/bin/${bin}`,
  "agentInstall.pathHint": "Já instalado fora do PATH? Informe o caminho completo do executável.", // Already installed outside PATH?
  "agentInstall.pathSave": "Usar este caminho", // Use this path
  "agentInstall.pathBrowse": "Procurar…", // Browse…
  "agentInstall.openTerminal": "Instalar no terminal",
  "agentInstall.cancelling": "Cancelando…",
  "agentInstall.phaseDownload": "Download",
  "agentInstall.phaseExtract": "Extração",
  "agentInstall.phaseVerify": "Verificação",
  "agentInstall.phaseRemove": "Removendo…",
  "agentInstall.progressMb": (done: string, total: string) => `${done} / ${total} MB`,
  "agentInstall.progressDownloaded": (done: string) => `${done} MB baixados`,
  "agentInstall.notInstalledBadge": "Não instalado",
  "agentInstall.statusInstalled": "Instalado",
  "agentInstall.statusManaged": "Instalado pelo VelaTerm",
  "agentInstall.statusCustom": "Caminho personalizado",
  "agentInstall.statusBroken": "Não é possível iniciar",
  "agentInstall.reinstall": "Reinstalar",
  "agentInstall.removeManaged": "Remover",
  "agentInstall.managedReadyDesc": (label: string) =>
    `O VelaTerm baixou e verificou o ${label}. Reinicie esta sessão para começar a usá-lo.`,
  "agentInstall.errNetwork":
    "Não foi possível baixar o pacote de instalação. Verifique sua conexão de rede e tente novamente.",
  "agentInstall.errChecksum":
    "O pacote baixado falhou na verificação de integridade. Tente novamente.",
  "agentInstall.errCorrupt":
    "Não foi possível extrair o pacote de instalação baixado. Tente novamente.",
  "agentInstall.errBroken":
    "A instalação terminou, mas o executável não pôde ser iniciado. Tente reinstalar ou consulte a documentação oficial.",
  "agentInstall.errNodeMissing":
    "Node.js e npm são necessários para instalar este agente. Instale o Node.js primeiro e tente novamente.",
  "agentInstall.errIo":
    "Não foi possível gravar os arquivos de instalação no disco. Verifique o espaço livre e as permissões.",
  "agentInstall.errFailed":
    "Não foi possível concluir a instalação. Tente novamente ou execute o comando abaixo em um terminal.",
  "agentInstall.errUnsupported":
    "A instalação automática não está disponível para este agente no seu sistema.",
  "agentInstall.errBusy":
    "Outra tarefa de instalação deste agente ainda está sendo concluída. Aguarde um instante.",
  "agentInstall.errRemoveFailed":
    "Não foi possível remover os arquivos instalados. Feche as sessões em execução e tente novamente.",
  "agentInstall.errInUse": (label: string) =>
    `Feche as sessões em execução do ${label} antes de remover esta instalação.`,
  "agentInstall.errDiskFull": (mb: string) =>
    `Espaço livre em disco insuficiente (pelo menos ${mb} MB necessários). Libere espaço e tente novamente.`,
  "agentInstall.outdatedTitle": (label: string) => `${label} precisa ser atualizado`,
  "agentInstall.outdatedDesc": (label: string, current: string, minimum: string) =>
    `A versão instalada do ${label} (v${current}) é anterior à versão mínima compatível (v${minimum}) para a visualização de conversa.`,
  "agentInstall.updateNow": "Atualizar agora",
  "agentInstall.updateAvailable": "Atualizar",
  "agentInstall.statusOutdated": "Atualização necessária",
  "agentInstall.catalogInstalled": (count: number) => `Instalados (${count})`,
  "agentInstall.catalogAvailable": (count: number) => `Disponíveis para instalar (${count})`,
  "agentInstall.catalogRefresh": "Atualizar",
  "agentInstall.catalogRefreshing": "Atualizando…",
  "agentInstall.catalogConfigure": "Configurar",
  "agentInstall.catalogHideConfig": "Concluir",
  "agentInstall.autoUpdateLabel": "Atualizar automaticamente agentes instalados pelo VelaTerm",
  "agentInstall.autoUpdateHint":
    "Baixa novas versões silenciosamente em segundo plano quando um agente gerenciado pelo VelaTerm é usado, sem interromper sessões ativas.",
  "search.placeholder": "Buscar no terminal", // Search in terminal

  // ── Document tabs ──
  "doc.wysiwyg": "WYSIWYG", // WYSIWYG
  "doc.visual": "Visual",
  "doc.source": "Código-fonte",
  "doc.compare": "Comparação",
  "doc.editorLoadFailed": "Não foi possível carregar o editor Markdown.",
  "doc.imageOnly": "Só é possível inserir arquivos de imagem aqui.",
  "doc.searchPlaceholder": "Localizar", // Find
  "doc.searchReplacePlaceholder": "Substituir", // Replace
  "doc.searchReplace": "Substituir", // Replace
  "doc.searchReplaceAll": "Tudo", // All
  "doc.searchNoMatch": "Sem resultados", // No results
  "doc.searchCaseSensitive": "Diferenciar maiúsculas", // Match case
  "doc.searchToggleReplace": "Alternar substituição", // Toggle replace
  "doc.fileTree": "Árvore de arquivos", // File tree
  "doc.treeUp": "Pasta pai", // Parent folder
  "doc.sidebar": "Barra lateral", // Sidebar
  "doc.unsaved": "Não salvo", // Unsaved
  "doc.saveAsTitle": "Salvar como", // Save As
  "doc.saveAsName": "Nome do arquivo", // File name
  "doc.outline": "Estrutura", // Outline
  "doc.outlineEmpty": "Sem títulos", // No headings
  "doc.saving": "Salvando…", // Saving…
  "doc.overwriteConfirm":
    "Já existe um arquivo com esse nome. Clique em “Substituir” para substituí-lo.", // A file with this name already exists. Click "Overwrite" to replace it.
  "doc.saveTooltip": "Salvar", // Save
  "doc.externalChanged":
    "O arquivo foi modificado no disco (você tem alterações locais não salvas).", // The file was modified on disk…
  "doc.reloadDiscard": "Recarregar (descartar minhas alterações)", // Reload (discard my changes)
  "doc.externalChangedClean": "O arquivo foi modificado no disco.", // The file was modified on disk.
  "doc.reload": "Recarregar", // Reload
  "doc.ignore": "Ignorar", // Ignore
  "doc.loadingFile": (title) => `Carregando ${title}…`, // Loading {title}…
  "doc.closeTitle": "Fechar documento", // Close Document
  "doc.unsavedBody": (title) => `"${title}" tem alterações não salvas.`, // "{title}" has unsaved changes.
  "doc.saveAndClose": "Salvar e fechar", // Save & Close
  "doc.closeNoSave": "Fechar sem salvar", // Close Without Saving
  "doc.conflictTitle": "Conflito ao salvar", // Save Conflict
  "doc.conflictBody":
    "O arquivo no disco foi modificado externamente. Sobrescrever mesmo assim com o conteúdo atual?", // The file on disk was modified externally…
  "doc.overwrite": "Sobrescrever", // Overwrite
  "doc.saveFailed": (err) => `Falha ao salvar: ${err}`, // Save failed: {err}
  "doc.closeTab": "Fechar aba", // Close Tab
  "doc.truncatedReadonly": (size: string) =>
    `Somente leitura: mostrando os primeiros 10 MB de ${size}. Salvar está desativado para não sobrescrever o resto do arquivo.`,
  "doc.imgLoading": (title, size) => `Carregando ${title} (${size})…`, // Loading {title} ({size})…
  "doc.imgBeingWritten":
    "O arquivo está sendo gravado; será recarregado automaticamente quando estabilizar.", // The file is being written; it will reload automatically once it settles.
  "doc.imgDecodeFailed":
    "Não é possível exibir esta imagem (formato não suportado ou arquivo corrompido).", // Cannot display this image (unsupported or corrupted format).
  "doc.imgFit": "Ajustar", // Fit
  "doc.imgActual": "1:1", // 1:1
  "doc.mediaLoadFailed":
    "Não foi possível carregar este arquivo de mídia. Ele pode ter sido movido ou removido.", // Could not load this media file. It may have been moved or removed.
  "doc.mediaPlaybackFailed":
    "Não é possível reproduzir este arquivo de mídia no VelaTerm (formato ou codec não suportado).", // Cannot play this media file in VelaTerm (unsupported format or codec).
  "doc.binaryCannotPreview":
    "Este tipo de arquivo não pode ser visualizado no VelaTerm.", // This file type cannot be previewed in VelaTerm.
  "doc.exportPdf": "Exportar PDF", // Export PDF
  "doc.diagramError": "Erro de diagrama", // Diagram error
  "doc.frontMatter": "Metadados YAML", // Front matter
  "doc.focusMode": "Modo foco", // Focus Mode
  "doc.typewriterMode": "Modo máquina de escrever", // Typewriter Mode
  "doc.statsLabel": "Estatísticas do documento", // Document statistics
  "doc.statWords": (n: number, count: string) => (n === 1 ? "1 palavra" : `${count} palavras`), // N words
  "doc.statCharacters": (n: number, count: string) => (n === 1 ? "1 caractere" : `${count} caracteres`), // N characters
  "doc.statLines": (n: number, count: string) => (n === 1 ? "1 linha" : `${count} linhas`), // N lines
  "doc.statMinutes": (_n: number, count: string) => `${count} min de leitura`, // N min read

  // ── Right information panel ──
  "panel.noSession": "Nenhuma sessão selecionada", // No session selected
  "panel.collapseSection": "Recolher seção", // Collapse section
  "panel.expandSection": "Expandir seção", // Collapse section
  "panel.openInEditor": "Abrir no editor", // Open in Editor
  "panel.openInEditorTooltip":
    "Abrir no editor de documentos do painel central (igual ao comando view)", // Open in the document editor…
  "panel.preview": "Visualizar", // Preview
  "panel.cantRead": "(não foi possível ler este arquivo)", // (cannot read this file)
  "panel.binary": "(arquivo binário, sem pré-visualização)", // (binary file, no preview)
  "panel.truncated": "\n…(conteúdo truncado)", // …(content truncated)
  "panel.showHidden": "Mostrar arquivos ocultos", // Show hidden files
  "panel.hideHidden": "Ocultar arquivos ocultos", // Hide hidden files

  // ── File-tree actions (Files context menu and header add button) ──
  "files.newFile": "Novo arquivo", // New File
  "files.newFolder": "Nova pasta", // New Folder
  "files.addFolder": "Adicionar pasta ao espaço de trabalho", // Add Folder to Workspace
  "files.addFolderConfirm": "Adicionar pasta", // Add Folder
  "files.removeFolder": "Remover pasta do espaço de trabalho", // Remove Folder from Workspace
  "files.folderAlreadyAdded": "Esta pasta já está aberta na árvore de arquivos.", // This folder is already open in the file tree.
  "files.folderMissing": "Ausente", // Missing
  "files.nameLabel": "Nome", // Name
  "files.newTooltip": "Novo arquivo ou pasta", // New file or folder
  "files.openInTerminal": "Open in Terminal",
  "files.collapseAll": "Recolher tudo", // Collapse All
  "files.openInBrowser": "Abrir no explorador de arquivos",
  "files.revealInFinder": "Show in File Manager",
  "files.copyPath": "Copy Path",
  "files.copyRelPath": "Copy Relative Path",
  "files.filterPlaceholder": "Filter files…",
  "files.filterTruncated": "Apenas os primeiros resultados são exibidos. Digite mais para refinar a busca.",
  "files.dblClickOpen": "Clique duas vezes para abrir",
  "files.deleteConfirm": (name) =>
    `Excluir "${name}"? Isso não pode ser desfeito.`, // Delete "{name}"? This can't be undone.
  "files.deleteManyConfirm": (count) =>
    count === 1
      ? "Excluir 1 item? Isso não pode ser desfeito."
      : `Excluir ${count} itens? Isso não pode ser desfeito.`, // Delete {count} items? This can't be undone.
  "files.pasteConflictTitle": "O item já existe", // Item already exists
  "files.pasteConflictBody": (name) =>
    `Já existe um item chamado "${name}" na pasta de destino.`, // An item named "{name}" already exists in the destination folder.
  "files.pasteConflictProgress": (current, total) => `${current} de ${total}`, // {current} of {total}
  "files.pasteConflictApplyAll": "Aplicar a todos os conflitos restantes", // Apply to all remaining conflicts
  "files.pasteReplace": "Substituir", // Replace
  "files.pasteSkip": "Ignorar", // Skip
  "files.pasteKeepBoth": "Manter ambos", // Keep Both

  // ── File transfer (remote access) ──
  "transfer.title": "Transferências", // Transfers
  "transfer.download": "Baixar", // Download
  "transfer.upload": "Enviar arquivos…", // Upload Files…
  "transfer.uploadTooltip": "Enviar arquivos para esta pasta", // Upload files to this folder
  "transfer.clear": "Limpar", // Clear
  "transfer.cancelled": "Cancelado", // Cancelled
  "transfer.failed": "Falhou", // Failed
  "transfer.stalled": "Reconectando…", // Reconnecting…
  "transfer.downloading": "Baixando…", // Downloading…
  "transfer.savedToDownloads": "Salvo em Downloads", // Saved to Downloads
  "transfer.foldersUnsupported": "Não é possível enviar pastas.", // Folders can't be uploaded.
  "drop.browserFilesHint": "No navegador, só é possível soltar imagens aqui. Para usar outros arquivos, envie-os primeiro para o projeto.", // In the browser, only images can be dropped here. To use other files, upload them to the project first.
  "paste.browserFilesHint": "No navegador, só é possível colar imagens aqui. Para usar outros arquivos, envie-os primeiro para o projeto.", // In the browser, only images can be pasted here. To use other files, upload them to the project first.
  "files.copyFailed": "Não foi possível copiar alguns arquivos. Verifique se eles ainda existem e se você tem permissão de gravação nesta pasta.", // Some files could not be copied. Check that they still exist and that you can write to this folder.
  "files.pasteFailed": "Não foi possível colar alguns itens. Verifique se a origem ainda existe e se você tem permissão de gravação nesta pasta.", // Some items could not be pasted. Check that the sources exist and that you can write to this folder.

  // ── Status bar ──
  "statusbar.sessions": (n) => (n === 1 ? "1 sessão" : `${n} sessões`), // {n} sessions
  "statusbar.filterTooltip": (label) =>
    `Clique para mostrar apenas sessões "${label}" na barra lateral (clique novamente para limpar)`, // Click to show only "X" sessions…
  "statusbar.bgCount": (n, max) => `Fundo ${n}/${max}`, // Background {n}/{max}
  "statusbar.bgTooltip": (max) =>
    `Abas em segundo plano (limite ${max}; ao exceder, a aba inativa mais antiga é encerrada automaticamente)`, // Background keep-alive tabs (limit {max}…)
  "statusbar.bgEvicted": (name) =>
    `Aba em segundo plano encerrada: ${name} (limite excedido)`, // Ended background tab: {name} (over keep-alive limit)
  "statusbar.webTooltip": (url) =>
    `Acesso remoto pelo navegador ativado: ${url}`, // Browser remote access enabled: {url}
  "statusbar.permAsk": "Permissões: Perguntar", // Perms: Ask
  "statusbar.permSkip": "Permissões: Ignorar", // Perms: Skip
  "statusbar.notifyOn": "Notify: On", // TODO translate
  "statusbar.notifyOff": "Notify: Off", // TODO translate
  "statusbar.zoomGroup": "Zoom da interface",
  "statusbar.zoomOut": "Diminuir zoom",
  "statusbar.zoomIn": "Aumentar zoom",
  "statusbar.zoomEdit": "Zoom da interface · Clique para digitar uma porcentagem (80–200%)",
  "statusbar.zoomInput": "Porcentagem de zoom da interface, de 80 a 200",
  "statusbar.permTooltip":
    "Modo de permissão desta sessão · clique para alterar (somente esta sessão)", // This session's permission mode · click to change (this session only)
  "statusbar.permMenuTitle": "Permissões desta sessão", // This session's permissions
  "statusbar.permOptAsk": "Perguntar sempre (padrão)", // Ask each time (default)
  "statusbar.permScopeHint":
    "Aplica-se apenas a esta sessão. Para configurações globais, acesse Configurações ▸ Agentes.", // Applies to this session only. For global defaults, go to Settings ▸ Agents.
  "statusbar.permRestartMsg":
    "Permissão alterada. A sessão precisa ser reiniciada para aplicar. Reiniciar retoma a conversa atual, mas interrompe qualquer tarefa em andamento. Reiniciar agora?", // Permission changed. The session must restart to apply. Restart resumes the current conversation but interrupts any task in progress. Restart now?
  "statusbar.permRestartNow": "Reiniciar agora", // Restart now
  "statusbar.permRestartLater": "Mais tarde", // Later
  "statusbar.permScopeTitle": "Aplicar a?", // Apply to?
  "statusbar.permScopeSession": "Somente esta sessão", // This session only
  "statusbar.permScopeGlobal": "Padrão global", // Global default
  "statusbar.permScopeGlobalHint":
    "Aplica-se agora a esta sessão e passa a ser o padrão para futuras sessões deste tipo (sincronizado com as Configurações).", // Applies now to this session and becomes the default for future sessions of this kind (synced with Settings).

  // ── Store, notifications, and export ──
  "notify.working": "⏳ Processando…", // ⏳ Working…
  "notify.asking": "❓ Precisa da sua confirmação", // ❓ Needs your confirmation
  "notify.waiting": "✅ Respondido", // ✅ Replied
  "store.subtask": "Subtarefa", // Subtask
  "store.splitPane": "Divisão", // Split
  "export.failedTitle": "Falha ao exportar a sessão", // Failed to export session
  "export.contextSuffix": "contexto", // context

  // ── Error panel ──
  "err.renderTitle": "Erro de renderização", // Rendering Error
  "err.renderDesc":
    "Ocorreu um erro inesperado. As informações abaixo podem ajudar a localizar o problema.", // An unexpected error occurred…
  "err.reload": "Recarregar", // Reload
  "err.uncaughtTitle": "Erro não capturado", // Uncaught Error
  "err.uncaughtDesc":
    "As informações abaixo podem ajudar a localizar o problema.", // The information below can help locate the problem.

  // ── transport ──
  "transport.noReplayInBrowser":
    "A reprodução de gravações ainda não é suportada no navegador", // Recording playback is not yet supported in the browser
  "transport.imgUploadHttp": (status) => `Falha no envio da imagem (${status})`, // Image upload failed ({status})

  // ── Login gate, directory selection, and connection banner ──
  "login.showPassword": "Mostrar",
  "login.hidePassword": "Ocultar",
  "login.passwordSaveFailed": "Conexão estabelecida, mas não foi possível salvar a senha neste dispositivo. Tente novamente.",
  "login.connecting": "Conectando…", // Connecting…
  "login.remoteAccess": "Acesso remoto", // Remote Access
  "login.desc": "Digite a senha de acesso para se conectar a este terminal.", // Enter the access password to connect to this terminal.
  "login.passwordPlaceholder": "Senha de acesso", // Access password
  "login.connect": "Conectar", // Connect
  "login.wrongPassword": "Senha incorreta", // Wrong password
  "login.rateLimited":
    "Muitas tentativas. Aguarde um minuto e tente novamente.", // Too many attempts. Please wait a minute and try again.
  "login.failed": "Falha no login, tente novamente", // Login failed, please try again
  "login.pairingRequired":
    "Este servidor requer um link de emparelhamento. Abra o link gerado no painel de Acesso remoto do app de desktop.", // This server requires a pairing link
  "login.authFailed":
    "Falha na autenticação. Verifique a senha de acesso ou abra um novo link de emparelhamento se ele foi gerado novamente.", // Authentication failed, check password or use a new pairing link
  "dir.title": "Escolher diretório do projeto", // Choose Project Directory
  "dir.up": "Um nível acima", // Up one level
  "dir.newFolder": "Nova pasta", // New Folder
  "dir.newFolderPlaceholder": "Nome da pasta", // Folder name
  "dir.empty": "(pasta vazia)", // (empty folder)
  "dir.noMatch": "Nenhum item correspondente", // No matching items
  "dir.showHidden": "Mostrar itens ocultos", // Show hidden items
  "dir.importing": "Importando…", // Importing…
  "dir.choose": "Escolher", // Choose
  "dir.back": "Voltar", // Back
  "dir.forward": "Avançar", // Forward
  "dir.editPath": "Digitar um caminho", // Type a Path
  "dir.pathLabel": "Caminho da pasta", // Folder path
  "dir.filter": "Filtrar", // Filter
  "dir.places": "Atalhos", // Places
  "dir.sectionLocations": "Locais", // Locations
  "dir.sectionDrives": "Este computador", // This PC
  "dir.sectionProjects": "Projetos", // Projects
  "dir.sectionRecent": "Recentes", // Recent
  "dir.placeHome": "Pasta pessoal", // Home
  "dir.placeComputer": "Computador", // Computer
  "dir.placeFileSystem": "Sistema de arquivos", // File System
  "dir.cantOpen": "Não é possível abrir esta pasta.", // This folder cannot be opened.
  "dir.backTo": (path: string) => `Voltar para ${path}`, // Back to ${path}
  "dir.goHome": "Ir para a pasta pessoal", // Go to Home
  "dir.folder": "Pasta", // Folder
  "location.label": "Local", // Location
  "location.browse": "Procurar…", // Browse…
  "location.pickerTitle": "Escolher local", // Choose Location
  "location.ready": "Uma nova pasta será criada aqui.", // A new folder will be created here.
  "location.checking": "Verificando…", // Checking…
  "location.missing": (path: string) => `${path} não existe ou não pode ser aberto.`, // ${path} does not exist or cannot be opened.
  "location.notAbsolute": "Digite um caminho completo.", // Enter a full path.
  "location.exists": "Já existe um arquivo ou uma pasta com este nome.", // A file or folder with this name already exists.
  "dir.go": "Ir", // Go
  "dir.pathPending": "Pressione Enter ou clique em Ir para abrir este caminho.", // Press Enter or Go to open this path.
  "dir.selectedFolder": "Pasta selecionada", // Selected folder
  "dir.openFolder": "Abrir pasta", // Open Folder
  "location.local": "Local", // Local
  "location.server": "Servidor", // Server
  "location.host": "Host desconhecido", // Unknown host
  "location.unknownOs": "Sistema desconhecido", // Unknown system
  "location.hostUnavailable": "As informações do host não estão disponíveis.", // Host information is unavailable.
  "location.invalidName": "Este nome não pode ser usado.", // This name cannot be used.
  "location.validationFailed": "Não foi possível verificar este local.", // This location could not be checked.
  "location.enterTarget": "Digite um local e um nome.", // Enter a location and a name.
  "location.createTo": "Criar em", // Create at
  "clone.destination": "Clonar em", // Clone to
  "clone.ready": "Pronto para clonar", // Ready to clone
  "clone.defaultBranch": "Branch padrão", // Default branch
  "createProject.createdRetry": "A pasta foi criada, mas não foi possível importar o projeto.", // The folder was created, but the project could not be imported.
  "createProject.retryImport": "Tentar importar novamente", // Retry Import
  "doc.saveTo": "Salvar em", // Save to
  "doc.saveAsReopen": "Abra Salvar como novamente no documento para salvá-lo.", // Open Save As again from the document to save it.
  "clone.cancelClone": "Cancelar clonagem", // Cancel Clone
  "conn.reconnecting": "Conexão perdida, reconectando…", // Connection lost, reconnecting…
  "conn.reconnectNow": "Reconectar agora", // Reconnect now
  "conn.retrying": "Reconectando…", // Reconnecting…
  "conn.sshReconnecting": "Conexão SSH perdida, reconstruindo o túnel…", // SSH link lost, rebuilding the tunnel…
  "conn.sshDown":
    'A conexão SSH caiu — clique em "Reconectar agora" para tentar novamente', // SSH link is down — press Reconnect now to try again
  "reqerr.title": "Falha na solicitação", // Request failed
  "reqerr.dismiss": "Fechar", // Dismiss
  // ── Error Log panel ──
  "errlog.title": "Registro de erros", // Error Log
  "errlog.empty": "Nenhum erro registrado.", // No errors recorded.
  "errlog.copyAll": "Copiar tudo", // Copy all
  "errlog.clear": "Limpar", // Clear
  "errlog.close": "Fechar", // Close

  // ── Mobile ──
  "agentPicker.title": "Nova sessão de agente",
  "agentPicker.search": "Buscar agentes e predefinições",
  "agentPicker.sibling": "Mesmo nível",
  "agentPicker.child": "Sessão filha",
  "agentPicker.targetSibling": (session: string, location: string) => `Criar no mesmo nível de “${session}” em ${location}.`,
  "agentPicker.targetChild": (session: string, location: string) => `Criar dentro de “${session}” em ${location}.`,
  "agentPicker.targetProject": (project: string) => `Criar em ${project}.`,
  "agentPicker.noProject": "Selecione ou abra um projeto para criar uma sessão de agente.",
  "agentPicker.selectProject": "Selecionar projeto",
  "agentPicker.recent": "Último usado",
  "agentPicker.noResults": (query: string) => `Nenhum agente ou predefinição corresponde a “${query}”.`,
  "agentPicker.loadFailed": "Não foi possível carregar os agentes e as predefinições. Tente novamente.",
  "agentPicker.placementHint": "Na busca: Tab muda o nível; ↑/↓ seleciona; Enter cria. Esc fecha.",
  "agentPicker.invalidTarget": "O grupo ou a sessão principal selecionados não estão mais disponíveis. Selecione um projeto novamente.",
  "agentPicker.creating": "Criando…",
  "mobile.backConnections": "Voltar às conexões",
  "mobile.loadSlow": "O carregamento está demorando mais que o esperado. Você pode tentar novamente ou voltar às suas conexões.",
  "mobile.connectionUnavailable": "Conexão indisponível",
  "mobile.pushTitle": "Notificações de tarefas",
  "mobile.pushHint": "As notificações mostram o nome da sessão e uma breve prévia da resposta, inclusive em segundo plano ou com a tela bloqueada. Esse texto é enviado ao velaterm.com e ao serviço de notificações push. Senhas de conexão e chaves privadas SSH não são enviadas.",
  "mobile.pushEnable": "Ativar notificações",
  "mobile.pushDisable": "Desativar notificações",
  "mobile.pushTest": "Enviar notificação de teste",
  "mobile.pushTestSent": "A notificação de teste foi adicionada à fila. Confira a central de notificações do sistema.",
  "mobile.pushDisabled": "As notificações em segundo plano estão desativadas.",
  "mobile.pushEnabled": "As notificações em segundo plano estão ativadas.",
  "mobile.pushNotConfigured": "Esta compilação não tem um serviço de notificações push configurado.",
  "mobile.pushDenied": "Permita as notificações nas configurações do sistema.",
  "mobile.pushRegistrationFailed": "Não foi possível registrar o dispositivo. Tente novamente.",
  "mobile.pushRelayUnavailable": "O serviço de retransmissão de notificações está indisponível. Tente novamente.",
  "mobile.pushHostUnavailable": "O servidor remoto ainda não ativou as notificações em segundo plano. Atualize-o e conecte-se novamente.",
  "mobile.pushDisclosure": "As notificações em segundo plano usam o Getui e o serviço push do fabricante do dispositivo. Para entregá-las, esses serviços processam identificadores do dispositivo, informações de rede, nomes de sessões e breves prévias das respostas. Senhas de conexão e chaves privadas SSH não são enviadas.",
  "mobile.pushConnectHint": "Após ativar as notificações, abra cada conexão uma vez para concluir a inscrição.",
  "mobile.pushTarget": "Conexão de teste",
  "mobile.copyConnection": "Copiar e editar",
  "mobile.copyConnectionHint": "Edite as configurações a partir desta conexão. As credenciais salvas são reutilizadas com segurança. A conexão original permanece inalterada; se as configurações forem idênticas, a conexão existente será mantida.",
  "mobile.copyConnectionReused": "Estas configurações já estão salvas. A conexão existente foi mantida.",
  "mobile.inputOptions": "Opções da mensagem",
  "mobile.connections": "Gerenciar conexões",
  "mobile.more": "Mais ações",
  "mobile.empty1": "Nenhuma sessão.", // No sessions.
  "mobile.noMatch": "Nenhuma sessão correspondente", // No matching sessions
  "mobile.empty2":
    "Crie uma no aplicativo desktop ou no navegador de um computador e ela aparecerá aqui automaticamente.", // Create one on the desktop app or a computer browser…
  "mobile.back": "‹ Voltar", // ‹ Back
  "mobile.selCopy": "Copiar", // Copy
  "mobile.selCancel": "Cancelar", // Cancel
  "mobile.compose": "Escrever mensagem",
  "mobile.composePlaceholder": "Escreva uma mensagem para enviar ao terminal",
  "mobile.showTranscript": "Transcrição",
  "mobile.showTerminal": "Terminal",
  "mobile.newSession": "Nova sessão",
  "mobile.newTerminal": "Novo terminal",
  "mobile.directInput": "Entrada direta pelo teclado",
  "mobile.workspaceTools": "Espaço de trabalho",
  "mobile.filesTab": "Arquivos",
  "mobile.gitTab": "Git",
  "mobile.infoTab": "Detalhes",
  "mobile.switchServer": "Conexões",

  // ── Mobile connection client (apps/mobile start page) ──
  "mobile.phaseConnecting": "Conectando por SSH…",
  "mobile.phaseConfirming": "Confirme a impressão digital do host",
  "mobile.phasePreparing": "Verificando ou preparando o serviço remoto…",
  "mobile.phaseForwarding": "Abrindo o túnel SSH…",
  "mobile.phaseReady": "Conectado",
  "mobile.phaseDisconnected": "Desconectado",
  "mobile.phaseError": "Falha na conexão",
  "mobile.accountAndLogin": "Conta e login",
  "mobile.connectionService": "Serviço de conexão indisponível",
  "mobile.nativeOnly": "As conexões estão disponíveis apenas no aplicativo para iOS ou Android. O navegador serve apenas para visualizar a interface.",
  "mobile.managedRemotely": "Os projetos e as sessões são gerenciados pelo serviço remoto.",
  "mobile.buildInfo": (version: string, time: string) => `Aplicativo v${version} · Compilado em ${time}`,
  "mobile.myDevices": "Meus dispositivos",
  "mobile.account": "Conta",
  "mobile.signedInHint": "Você entrou na conta. Agora pode visualizar os espaços de trabalho, projetos e sessões compartilhados pelos dispositivos desta conta.",
  "mobile.manageAccount": "Gerenciar conta",
  "mobile.signOut": "Sair",
  "mobile.viewMyDevices": "Ver meus dispositivos",
  "mobile.noDevices": "Nenhum dispositivo está conectado a esta conta ainda.",
  "mobile.online": "On-line",
  "mobile.offline": "Off-line",
  "mobile.deviceNotSharing": "Este dispositivo ainda não está compartilhando conteúdo.",
  "mobile.scopeMachine": "Todo o espaço de trabalho",
  "mobile.scopeProject": "Projeto",
  "mobile.scopeSession": "Sessão",
  "mobile.sharingNotReady": "O conteúdo compartilhado ainda não está disponível. Verifique as configurações de compartilhamento nesse dispositivo.",
  "mobile.deviceOffline": "O dispositivo está off-line. Abra o VelaTerm nesse dispositivo e mantenha-o conectado à rede.",
  "mobile.viewShared": "Ver conteúdo compartilhado →",
  "mobile.devicesUnavailable": "Não foi possível carregar a lista de dispositivos. Tente novamente.",
  "mobile.accountUnavailable": "Não foi possível carregar o status da conta. Verifique sua conexão de rede e tente novamente.",
  "mobile.signInTitle": "Entrar no VelaTerm",
  "mobile.signInHint": "Entre com seu e-mail e senha ou com uma conta de terceiros para ver seus dispositivos e o conteúdo compartilhado.",
  "mobile.signIn": "Entrar",
  "mobile.checkSignIn": "Verificar status de login",
  "mobile.waitingSignIn": "Aguardando confirmação de login…",
  "mobile.workspaceTitle": "Seu espaço de trabalho",
  "mobile.workspaceHint": "Conecte-se a um host remoto e continue seu trabalho.",
  "mobile.newSsh": "+ Conexão SSH",
  "mobile.newUrl": "+ Conexão por URL",
  "mobile.scanToConnect": "Ler código QR para conectar",
  "mobile.noConnections": "Ainda não há conexões salvas. Adicione uma conexão SSH ou por URL, ou abra Meus dispositivos para ver o conteúdo compartilhado pelos dispositivos da sua conta.",
  "mobile.tapToConnect": "Toque para conectar →",
  "mobile.webPasswordSaved": "Senha de acesso salva",
  "mobile.deleteConnectionTitle": "Excluir conexão",
  "mobile.deleteConnectionConfirm": (name: string) => `Excluir “${name}” e suas credenciais salvas? Os projetos remotos não serão excluídos.`,
  "mobile.connectionMissing": "Conexão não encontrada",
  "mobile.editConnection": "Editar conexão",
  "mobile.addSshHost": "Adicionar conexão SSH",
  "mobile.addUrlConnection": "Adicionar conexão por URL",
  "mobile.connectionName": "Nome da conexão",
  "mobile.serviceUrl": "Endereço do serviço",
  "mobile.scanToFill": "Preencher com código QR",
  "mobile.openingCamera": "Abrindo a câmera…",
  "mobile.scanCancelled": "Leitura cancelada",
  "mobile.scanDone": "Endereço do serviço detectado. Confira-o e selecione Salvar e conectar.",
  "mobile.scanNativeOnly": "A leitura de códigos QR está disponível apenas no aplicativo para iOS ou Android.",
  "mobile.webPasswordOptional": "Senha de acesso (opcional)",
  "mobile.keepPassword": "Deixe em branco para manter a senha atual",
  "mobile.webPasswordLater": "Você também pode informá-la após conectar",
  "mobile.webPasswordSavedHint": "A senha de acesso está salva e é usada automaticamente ao reconectar. Deixar o campo em branco mantém a senha salva.",
  "mobile.webPasswordStorageHint": "A senha fica no armazenamento seguro do celular. Você também pode optar por lembrá-la ao informá-la após conectar.",
  "mobile.sshHost": "Host SSH",
  "mobile.sshHostPlaceholder": "Nome do host ou endereço IP",
  "mobile.sshPort": "Porta SSH",
  "mobile.username": "Nome de usuário",
  "mobile.authMethod": "Autenticação",
  "mobile.authPassword": "Senha",
  "mobile.authKeyAndroid": "Chave privada (OpenSSH Ed25519 / RSA)",
  "mobile.authKey": "Chave privada (OpenSSH Ed25519)",
  "mobile.sshPassword": "Senha SSH",
  "mobile.privateKey": "Chave privada",
  "mobile.keepPrivateKey": "Deixe em branco para manter a chave privada salva",
  "mobile.pastePrivateKey": "Cole uma chave privada OpenSSH",
  "mobile.passphraseOptional": "Frase secreta da chave (opcional)",
  "mobile.keepPassphrase": "Deixe em branco para manter a frase secreta atual",
  "mobile.sshSecretSavedHint": "As credenciais SSH ficam no armazenamento seguro do celular. Deixe os campos em branco ao editar para mantê-las.",
  "mobile.remoteService": "Serviço remoto",
  "mobile.serviceAuto": "Localizar o serviço VelaTerm automaticamente",
  "mobile.serviceManual": "Usar a porta de um serviço existente",
  "mobile.remotePort": "Porta HTTP de loopback do host remoto",
  "mobile.webPasswordAutoHint": "A senha de acesso está salva e é usada automaticamente ao reconectar.",
  "mobile.prepareService": "Baixar e iniciar o serviço VelaTerm quando nenhum estiver disponível",
  "mobile.prepareServiceHint": "A preparação automática grava um executável com assinatura verificada, configurações e logs em ~/.velaterm/ no host remoto e mantém o serviço em execução. Ela requer Python 3 e OpenSSL com suporte a Ed25519; reutilizar um serviço existente ou especificar sua porta não requer essas ferramentas.",
  "mobile.saveConnection": "Salvar conexão",
  "mobile.saveAndConnect": "Salvar e conectar",
  "mobile.loginOpening": "Abrindo a página de login no navegador…",
  "mobile.loginFinishInBrowser": "Conclua o login na janela do navegador e volte ao aplicativo.",
  "mobile.loginChecking": "Verificando status de login…",
  "mobile.loginSuccess": "Login concluído.",
  "mobile.loginWaiting": "Aguardando confirmação de login. Sua conta e a lista de dispositivos serão atualizadas automaticamente quando o login for concluído.",
  "mobile.loginExpired": "A solicitação de login expirou. Entre novamente.",
  "mobile.loginRetrying": "O serviço de contas está temporariamente inacessível. Tentando novamente. Você não precisa entrar de novo.",

  // ── Other shared components ──
  "splitter.dragToResize": "Arraste para redimensionar", // Drag to resize
  "transport.wsDisconnected": "WebSocket desconectado", // WebSocket disconnected
  "transport.wsConnectFailed": "Falha na conexão WebSocket", // WebSocket connection failed
  "transport.cmdFailed": "O comando falhou", // Command failed
  "transport.remoteCmdForbidden": (cmd: string) =>
    `Comando não disponível para clientes remotos: ${cmd}`, // Command not available to remote clients
  "transport.remoteSettingForbidden": (key: string) =>
    `Chave de configuração não gravável por clientes remotos: ${key}`, // Settings key not writable by remote clients
  "transport.remotePathForbidden": (path: string) =>
    `Clientes remotos não podem acessar arquivos no diretório de dados do aplicativo: ${path}`, // Remote clients cannot access files in the app data directory

  // ── Crepe（editor WYSIWYG）──
  "crepe.placeholder": "Digite texto ou pressione / para o menu de inserção", // Type text, or press / for the insert menu
  "crepe.textGroup": "Texto", // Text
  "crepe.paragraph": "Texto", // Text
  "crepe.h1": "Título 1", // Heading 1
  "crepe.h2": "Título 2", // Heading 2
  "crepe.h3": "Título 3", // Heading 3
  "crepe.h4": "Título 4", // Heading 4
  "crepe.h5": "Título 5", // Heading 5
  "crepe.h6": "Título 6", // Heading 6
  "crepe.quote": "Citação", // Quote
  "crepe.divider": "Divisor", // Divider
  "crepe.listGroup": "Lista", // List
  "crepe.bulletList": "Lista com marcadores", // Bullet List
  "crepe.orderedList": "Lista numerada", // Ordered List
  "crepe.taskList": "Lista de tarefas", // Task List
  "crepe.advancedGroup": "Inserir", // Insert
  "crepe.image": "Imagem", // Image
  "crepe.codeBlock": "Bloco de código", // Code Block
  "crepe.table": "Tabela", // Table
  "crepe.math": "Fórmula", // Math
  "crepe.linkPlaceholder": "Cole ou digite um link…", // Paste or type a link…
  "crepe.upload": "Enviar", // Upload
  "crepe.uploadImage": "Enviar imagem", // Upload Image
  "crepe.orPasteImageLink": "ou cole um link de imagem", // or paste an image link
  "crepe.imageCaption": "Legenda da imagem", // Image caption
  "crepe.confirm": "Confirmar", // Confirm
  "crepe.searchLanguage": "Buscar linguagem", // Search language
  "crepe.noResult": "Sem resultados", // No results
  "crepe.edit": "Editar", // Edit
  "crepe.collapse": "Recolher", // Collapse
  // ── Painel direito / barra inferior ──
  "info.project": "Projeto", // Project
  "info.collection": "Coleção", // Collection
  "panel.sessionInfo": "Informações da sessão", // Session info
  "panel.gitTitle": "Status do Git", // Git status
  "panel.gitProbing": "Verificando…", // Checking…
  "panel.gitNotRepo": "Não é um repositório Git", // Not a Git repository
  "panel.gitBranch": "Branch", // Branch
  "panel.gitStaged": "Preparado", // Staged
  "panel.gitUnstaged": "Modificado", // Changed
  "panel.gitUntracked": "Não rastreado", // Untracked
  "bottombar.running": "Em execução", // Running
  "bottombar.collapseTasks": "Recolher tarefas", // Collapse tasks
  "bottombar.expandTasks": "Expandir tarefas", // Expand tasks
  "bottombar.sound": "🔔 Som", // 🔔 Sound
  "bottombar.muted": "🔕 Mudo", // 🔕 Muted
  "bottombar.overview": "Visão geral das sessões", // Sessions overview
  "bottombar.noSessions": "Nenhuma sessão", // No sessions
  "doc.pdfFilter": "Arquivo PDF", // PDF file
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
  "updater.downloadManually": "Baixar manualmente",
  "updater.downloadManuallyHint": "Abre a página de download no navegador.",
  "updater.windowsNotice":
    "VelaTerm will close while the installer runs, then reopen on its own.", // TODO translate
  "updater.portableNotice":
    "Esta versão portátil não se atualiza automaticamente. Baixe a nova versão e substitua esta pasta por ela; suas configurações e sessões são mantidas.",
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
  "skills.subtitle": "Após a instalação, o Claude Code e o Codex podem usar os seguintes recursos do VelaTerm em uma conversa, por exemplo /vspawn no Claude Code ou $vspawn no Codex.",
  "skills.vspawn": "Cria uma sessão filha para cuidar de uma tarefa.",
  "skills.vspawnTree": "Cria uma sessão filha com seu próprio worktree.",
  "skills.vopen": "Abre um arquivo ou uma página web no VelaTerm.",
  "skills.vartifact": "Mostra o trabalho visual como uma página HTML ao vivo ao lado da sessão.", // Show visual work as a live HTML page beside the conversation.
  "skills.vrefer": "Lê a conversa de outra sessão.",
  "skills.vask": "Faz uma pergunta sobre outra sessão e obtém uma resposta objetiva.",
  "skills.vsearch": "Pesquisa as conversas de todas as sessões.",
  "skills.vstat": "Mostra quais sessões estão trabalhando ou aguardando uma entrada.",
  "skills.vtell": "Envia uma mensagem para outra sessão.",
  "skills.vkb": "Consulta o CodeGraph e a base de conhecimento do projeto.",
  "skills.vapp": "Permite que o agente opere o VelaTerm; você confirma cada ação.",
  "skills.settingsHint": "Você também pode instalá-las depois em Configurações > Avançado.",
  "skills.installFailed": (err) => `Falha na instalação: ${err}`,
  "skills.dontRemind": "Não lembrar novamente",
  "skills.later": "Mais tarde",
  "skills.install": "Instalar",
  "skills.installing": "Instalando…",

  // ── Visão de conversa (a sessão do agente lida como diálogo) ──
  "session.showConversation": "Visão de conversa",
  "session.showTerminal": "Visão de terminal",
  "session.switchTitle": "Trocar de visão reinicia o agente",
  "session.switchBody": "O turno em andamento será interrompido. A conversa é preservada.",
  "session.switchBodyBackground": "As tarefas em segundo plano iniciadas pelo agente podem ser interrompidas, e o agente não será avisado quando terminarem. A conversa é preservada.",
  "session.switchConfirm": "Trocar",
  "session.terminalViewHint": "Clique aqui para voltar à visão de terminal.",
  "session.loading": "Lendo a conversa…",
  "session.unavailable": "Esta conversa ainda não pode ser lida",
  "session.working": "Trabalhando…",
  "session.thinking": "Raciocínio",
  "session.toolRunning": "em andamento",
  "session.toolUnknown": "Ferramenta",
  "session.toolFailed": "Falhou",
  "session.toolNoDetail": "Nada mais foi registrado",
  "session.showMore": (n: number) => `Mostrar mais ${n} caracteres`,
  "session.showLess": "Mostrar menos",
  "session.composerHint": "Escreva para o agente · Enter envia, Shift+Enter quebra a linha",
  "session.send": "Enviar",

  // ── Motor de conversa (uma sessão conduzida por protocolo) ──
  "chat.empty": "Escreva no campo abaixo para iniciar a conversa.",
  "chat.interrupt": "Parar",
  "chat.interruptTooltip": "Parar · Esc",
  "chat.allow": "Permitir",
  "chat.deny": "Negar",
  "chat.permissionAsk": (tool: string) => `${tool} quer ser executado`,
  "chat.exited": (code: number) => `O agente parou (código ${code})`,
  "chat.modeNextTurn": "No próximo turno",
  "chat.modePendingHint": (current: string, next: string) =>
    `Permissões atuais: ${current}. ${next} será aplicado no próximo turno; o turno atual continuará sem alterações.`,
  "chat.modeTooltip": "Modo de permissão",
  "chat.collaborationModeTooltip": "Modo de colaboração",
  "chat.collaborationMode.default": "Padrão",
  "chat.collaborationMode.defaultHint":
    "Avança diretamente e só pergunta quando uma decisão é necessária",
  "chat.collaborationMode.plan": "Planejamento",
  "chat.collaborationMode.planHint":
    "Analisa a tarefa e prepara um plano; as perguntas podem usar cartões interativos",
  "chat.moreOptions": "Mais",
  "chat.modelTooltip": "Modelo",
  "chat.keepChoice": "Definir como padrão",
  "chat.keepChoiceFor": (model) => `Definir como padrão para ${model}`,
  "chat.followModelDefault": (agent: string) => `Usar o modelo padrão do ${agent}`,
  "chat.followModelDefaultHint": "Usa o modelo definido nas configurações do agente.",
  "chat.savedModelDefault": "Padrão do aplicativo",
  "chat.catalogWebsite": "Catálogo de modelos do site",
  "chat.catalogCache": "Catálogo de modelos em cache",
  "chat.catalogBundled": "Catálogo de modelos incluído",
  "chat.catalogChecked": (time: string) => `Última verificação: ${time}`,
  "chat.catalogFailed": "Falha na atualização. O catálogo anterior continua disponível.",
  "chat.catalogRefresh": "Atualizar",
  "chat.modelsCliOutdated": "Esta versão do Claude Code não consegue listar seus modelos. Atualize o Claude Code para ver todos os modelos disponíveis.",
  "chat.modelsLoadFailed": "Não foi possível carregar a lista de modelos.",
  "chat.modelsEmpty": "Nenhum modelo disponível.",
  "chat.modelDefault": "Modelo padrão",
  "chat.mode.default": "Sempre perguntar",
  "chat.mode.agentDefault": "Padrão do agente",
  "chat.mode.acceptEdits": "Aceitar edições",
  "chat.mode.plan": "Modo plano",
  "chat.permissionRestart.unconfirmed": "A conexão foi perdida. Não foi possível confirmar a alteração de permissão. Reconecte-se para verificar as permissões atuais da sessão.",
  "permission.stateUnavailable": "Estado das permissões indisponível",
  "permission.currentUnknown": "Permissões atuais não confirmadas",
  "permission.notRunning": "Não está em execução",
  "permission.applied": "Aplicado",
  "permission.nextTurn": "Aplica-se à próxima mensagem",
  "permission.restart": "Aplica-se após reiniciar esta sessão",
  "permission.nextStart": "Na próxima inicialização",
  "permission.defaultHint": "Permissão padrão para novas sessões. As sessões existentes mantêm suas próprias configurações de permissão.",
  "chat.permissionRestart.title": "Reiniciar para ignorar as confirmações?",
  "chat.permissionRestart.body": "O Claude precisa reiniciar para ignorar as confirmações. A resposta atual será interrompida, e o histórico da conversa será mantido. Após a alteração, as confirmações de permissão serão ignoradas.",
  "chat.permissionRestart.confirm": "Reiniciar e aplicar",
  "chat.permissionRestart.busy": "Reiniciando…",
  "chat.permissionRestart.failed": (detail: string) => "Não foi possível alterar a permissão. O modo anterior foi mantido. " + detail,
  "chat.permissionRestart.tasks": "Processe ou remova as mensagens na fila e interrompa as tarefas em segundo plano antes de reiniciar.",
  "chat.permissionRestart.stale": "O processo da sessão mudou. Selecione “Sem perguntar” novamente.",
  "chat.permissionRestart.noHistory": "Ainda não é possível retomar esta conversa. Aguarde a conclusão da inicialização e tente novamente.",
  "chat.mode.bypassPermissions": "Sem perguntar",
  "chat.mode.readOnly": "Somente leitura",
  "chat.mode.fullAccess": "Acesso total",
  "chat.placeholder": "Escreva para o agente, ou use /comandos, /habilidades e @arquivos",
  "chat.command.clearDescription": "Arquivar esta sessão e iniciar uma nova conversa",
  "chat.command.resumeDescription": "Retomar uma conversa anterior do Claude neste diretório",
  "chat.resume.title": "Retomar conversa anterior do Claude",
  "chat.resume.searchPlaceholder": "Filtrar por título ou ID da conversa…",
  "chat.resume.empty": "Nenhuma conversa anterior do Claude encontrada para este diretório.",
  "chat.resume.current": "Atual",
  "chat.resume.resuming": "Retomando…",
  "chat.command.renameDescription": "Renomear esta aba de sessão",
  "chat.command.renameHint": "<novo nome>",
  "chat.command.renameEmpty": "Informe um novo nome após /rename.",
  "chat.command.colorDescription": "Aplicar uma cor a esta aba de sessão (default para restaurar)",
  "chat.command.colorHint": "<red|blue|green|yellow|purple|orange|pink|cyan|default>",
  "chat.command.colorInvalid": "Escolha uma opção entre: red, blue, green, yellow, purple, orange, pink, cyan ou default.",
  "chat.command.rewindDescription": "Escolher o que desfazer a partir da última mensagem do usuário",
  "chat.command.rewindUnavailable":
    "Para desfazer, é preciso haver uma mensagem do usuário concluída e nenhum turno ativo, mensagem na fila ou pedido de permissão.",
  "chat.effortTooltip": "Esforço de raciocínio",
  "chat.effortDefault": "Raciocínio",
  "chat.effort.auto": "Automático",
  "chat.effort.low": "Baixo",
  "chat.effort.medium": "Médio",
  "chat.effort.high": "Alto",
  "chat.effort.xhigh": "Muito alto",
  "chat.effort.max": "Máximo",
  "chat.effort.ultra": "Extremo",
  "chat.effort.ultracode": "Ultra Code",
  "chat.agentTooltip": "Agente",
  "chat.effort.minimal": "Mínimo",
  "chat.filterPlaceholder": "Filtrar",
  "chat.placeholderOpencode": "Escreva para o agente; use /comandos e @arquivos, ou comece com ! para executar um comando de shell",
  "chat.command.compactDescription": "Resumir a conversa para liberar contexto",
  "chat.command.undoDescription": "Reverter a última mensagem e as alterações de arquivos que ela causou",
  "chat.command.redoDescription": "Restaurar o que o último desfazer reverteu",
  "chat.command.shareDescription": "Criar um link para compartilhar esta conversa",
  "chat.command.unshareDescription": "Parar de compartilhar esta conversa",
  "chat.mode.auto": "Modo automático",

  // ── Uma pergunta do agente, respondida como formulário ──
  "chat.question.heading": "O agente tem uma pergunta",
  "chat.question.submit": "Enviar",
  "chat.question.next": "Próxima",
  "chat.question.dismiss": "Dispensar",
  "chat.question.skip": "Pular",
  "chat.question.answerPlaceholder": "Digite sua resposta",
  "chat.question.otherPlaceholder": "Outra resposta",
  "chat.question.answeredHeading": (n: number) =>
    n === 1 ? "1 pergunta respondida" : `${n} perguntas respondidas`,
  "chat.question.blankAnswer": "Sem resposta",

  // ── Um plano aguardando aprovação ──
  "chat.plan.heading": "Plano aguardando aprovação",
  "chat.plan.tab": "Plano",
  "chat.plan.openTab": "Abrir em uma aba",
  "chat.plan.implement": "Aprovar e executar",
  "chat.plan.reject": "Rejeitar",

  "chat.delegatedPermission.fromExecutor": (name: string) =>
    `A sessão de execução “${name}” solicita permissão de execução`,
  "chat.delegatedPermission.fromReviewer": (name: string) =>
    `A sessão de revisão “${name}” solicita permissão de execução`,
  "chat.delegatedPermission.openExecutor": "Abrir sessão de execução",
  "chat.delegatedPermission.openReviewer": "Abrir sessão de revisão",
  "chat.delegatedPermission.ruleScope": (name: string) =>
    `Regras permanentes de permissão aplicam-se somente à sessão “${name}”.`,
  "chat.orchestratedExecutorNotice":
    "Esta sessão de execução é coordenada pela sessão de comando. Envie instruções ou confirmações na sessão de comando.",
  "chat.goToPlanningSession": "Ir para a sessão de comando",
  "chat.unlockExecutorInput": "Desbloquear entrada temporariamente",
  "chat.orchestratedExecutorUnlockedHint":
    "A entrada foi desbloqueada temporariamente para diagnóstico. Envie instruções de orquestração na sessão de comando.",
  "chat.backToPlanningSession": "Voltar para a sessão de comando",
  "chat.lockExecutorInput": "Bloquear entrada",

  // ── Mensagens escritas enquanto o agente trabalha ──
  "chat.placeholderBusy": "Digite uma mensagem; ela será enviada quando este turno terminar",
  "chat.queueTooltip": (combo: string) => `Será enviada quando este turno terminar · ${combo} envia agora`,
  "chat.queue.pending": "Mensagens pendentes",
  "chat.queue.view": "Ver mensagem completa",
  "chat.queue.edit": "Editar",
  "chat.queue.remove": "Remover",

  // ── Imagens coladas ou arrastadas para o campo de mensagem ──
  "chat.attach.remove": "Remover esta imagem",
  "chat.attach.tooMany": (max: number) => `Uma mensagem pode incluir até ${max} imagens`,
  "chat.attach.tooLarge": (name: string, mb: number) => `${name} excede ${mb} MB e não foi anexada`,
  "chat.attach.unreadable": (name: string) => `Não foi possível ler ${name}`,
  // ── Shell mode: `!` runs a command in the session's shell ──
  "chat.findings.count": (n: number) => (n === 1 ? "1 problema encontrado" : `${n} problemas encontrados`),
  "chat.findings.none": "Nenhum problema encontrado",
  "chat.shell.title": "Comando de shell",
  "chat.shell.running": "Em execução…",
  "chat.shell.cancel": "Cancelar",
  "chat.shell.cancelled": "Cancelado",
  "chat.shell.exitCode": (code: number) => `Código de saída ${code}`,
  "chat.shell.stderr": "stderr",
  "chat.shell.truncated": "A saída anterior foi truncada. Apenas a saída mais recente é mantida.",
  "chat.shell.outputIncomplete": "A captura terminou antes do fechamento de todos os fluxos de saída. Parte da saída pode estar ausente.",
  "chat.shell.emptyCommand": "Digite um comando após ! para executá-lo no shell.",
  "chat.shell.noImages": "Comandos de shell não podem incluir imagens. Remova o anexo ou envie-o como mensagem.",
  "chat.shell.alreadyRunning": "Um comando de shell ainda está em execução nesta conversa. Cancele-o ou aguarde a conclusão.",
  "chat.shell.unsupported": "A execução de comandos de shell com ! não está disponível no Windows.",
  // Compacting the conversation… / Context compacted / Context compacted automatically
  "chat.compaction.running": "Compactando a conversa…",
  "chat.compaction.manual": "Contexto compactado",
  "chat.compaction.auto": "Contexto compactado automaticamente",
  "chat.compaction.from": (tokens: string) => `de ${tokens} tokens`,
  "chat.wake.label": "Tarefa em segundo plano finalizada",
  // N steps
  "chat.subagent.steps": (n: number) => (n === 1 ? "1 passo" : `${n} passos`),
  "chat.subagent.tokens": (tokens: string) => `${tokens} tokens`,
  "chat.rewind.edit": "Editar",
  "chat.rewind.editSend": "Revisar e reenviar",
  "chat.rewind.editConfirm": "Excluir e reenviar",
  "chat.rewind.editWarning": "A mensagem original e todas as mensagens posteriores serão excluídas permanentemente. A mensagem editada será enviada a partir deste ponto. As alterações nos arquivos não serão desfeitas.",
  "chat.rewind.inactive": "O processo da conversa não está em execução. Estas ações estarão disponíveis após a inicialização.",
  "chat.rewind.unsupported": "O agente conectado não oferece esta ação no momento.",
  "chat.rewind.latestOnly": "O agente conectado só pode reverter a partir da última mensagem.",
  "chat.rewind.appliesOnSend": "O agente só aplica a reversão quando você enviar a próxima mensagem. Até lá, a conversa e os arquivos permanecem inalterados.",
  "chat.rewind.title": "Voltar para este ponto",
  "chat.rewind.warning": "Esta ação não pode ser desfeita.",
  "chat.rewind.conversation": "Reverter conversa",
  "chat.rewind.files": "Restaurar arquivos",
  "chat.rewind.both": "Reverter conversa e restaurar arquivos",
  "chat.rewind.confirm.conversation": "Remover esta mensagem e tudo o que veio depois?",
  "chat.rewind.confirm.files": "Restaurar os arquivos ao estado anterior a esta mensagem?",
  "chat.rewind.confirm.both": "Remover este turno e restaurar os arquivos que ele alterou?",
  "chat.rewind.unavailable": "Não há um ponto de restauração de arquivos para esta mensagem.",
  "chat.rewind.previewing": "Verificando o ponto de restauração…",
  "chat.rewind.cancel": "Manter como está",
  "chat.rewind.apply": "Reverter",
  "chat.rewind.applying": "Revertendo…",
  "chat.rewind.fileSummary": (files: number, insertions: number, deletions: number) =>
    `${files} ${files === 1 ? "arquivo será alterado" : "arquivos serão alterados"}: +${insertions} −${deletions}. Esta ação não pode ser desfeita.`,
  // ── Regras permanentes oferecidas por uma pergunta de permissão, adotadas com um clique ──
  "chat.suggest.modeSession": (mode: string) => `${mode} nesta sessão`,
  "chat.suggest.mode": (mode: string) => `Mudar para ${mode}`,
  "chat.suggest.allowSession": (rule: string) => `Permitir ${rule} nesta sessão`,
  "chat.suggest.allowAlways": (rule: string) => `Permitir ${rule} sempre`,
  "chat.suggest.dirSession": (dirs: string) => `Permitir acesso a ${dirs} nesta sessão`,
  "chat.suggest.dirAlways": (dirs: string) => `Permitir acesso a ${dirs} sempre`,
  // ── Codex: regras de rede permanentes, intervir, comandos próprios e os chips de velocidade e tom ──
  "chat.suggest.networkAlways": (host: string) => `Sempre permitir acesso de rede a ${host}`,
  "chat.steer": "Adicionar instrução",
  "chat.stopping": "Parando o turno atual…",
  "chat.stopped": "Turno atual interrompido",
  "chat.steerAccepted": "Instrução enviada",
  "chat.steerTooltip": (combo: string) => `${combo} adiciona ao turno em andamento`,
  "chat.command.reviewDescription": "Revisar o código e relatar o que precisa de atenção",
  "chat.command.reviewHint": "[branch <nome> | commit <sha> | instruções]",
  "chat.command.startTimeout": "O agente não abriu a sessão a tempo",
  "chat.serviceTierTooltip": "Velocidade",
  "chat.serviceTier.default": "Velocidade padrão",
  "chat.personalityTooltip": "Tom",
  "chat.personality.default": "Tom padrão",
  "chat.personality.none": "Neutro",
  "chat.personality.friendly": "Cordial",
  "chat.personality.pragmatic": "Pragmático",
  // ── Conversa longa: sequências de chamadas de ferramenta cabem em uma linha, com volta ao fim ──
  "chat.toolRun.count": (n: number) => `${n} chamadas de ferramenta`,
  "chat.toolRun.tooltip": "Ver cada chamada",
  "chat.backToEnd": "Voltar para a mensagem mais recente",
  "chat.turnFold.hide": "Ocultar passos",
  "chat.turnFold.show": (n: number) => (n === 1 ? "Mostrar 1 passo" : `Mostrar ${n} passos`),
  "chat.turnFold.hideAll": "Ocultar todos os passos",
  "chat.turnFold.showAll": "Mostrar todos os passos",
  "chat.elicitation.heading": (server: string) => `${server} solicita informações`,
  "chat.elicitation.cancel": "Cancelar",
  "chat.elicitation.decline": "Recusar",
  "chat.elicitation.submit": "Enviar",
  "chat.elicitation.done": "Concluído",
  "chat.elicitation.choose": "Escolher…",
  "chat.effort.off": "Desativado",
  "chat.effort.offHint": "Sem raciocínio estendido",
  "chat.fastMode.label": "Rápido",
  "chat.fastMode.on": "O modo rápido está ativado",
  "chat.fastMode.off": "O modo rápido está desativado",
  "chat.chrome.label": "Chrome",
  "chat.chrome.on": "Ativado",
  "chat.chrome.off": "Desativado",
  "chat.chrome.tooltipOn": "O Claude in Chrome está ativado",
  "chat.chrome.tooltipOff": "O Claude in Chrome está desativado",
  "chat.auth.login": "Entrar",
  "chat.auth.logout": "Sair",
  "chat.auth.confirmLogout": "Confirmar saída",
  "chat.auth.logoutConfirm": (provider: string) => `Sair do ${provider} neste host? As credenciais compartilhadas serão removidas, o que afetará outras sessões que as utilizam. O histórico das conversas será mantido.`,
  "chat.auth.signingOut": "Saindo…",
  "chat.auth.signedOut": (provider: string) => `Você saiu do ${provider}. Entre para continuar esta conversa.`,
  "chat.auth.logoutFailed": "Não foi possível confirmar a saída. Tente novamente.",
  "chat.auth.wait": "Aguarde a conclusão da tarefa atual antes de trocar de conta.",
  "chat.auth.title": (provider: string) => `Conta do ${provider}`,
  "chat.auth.start": "Entrar novamente",
  "chat.auth.required": (provider: string) => `Seu login no ${provider} não é mais válido. Entre novamente para continuar.`,
  "chat.auth.starting": "Preparando o login…",
  "chat.auth.pending": "Abra a página de autorização e insira este código. Esta tela será atualizada quando o login for concluído.",
  "chat.auth.success": "Login realizado. Você pode enviar uma mensagem para continuar esta conversa.",
  "chat.auth.failed": "Não foi possível concluir o login. Tente novamente. Verifique se a autenticação por código de dispositivo está ativada no ChatGPT e se sua versão do Codex CLI oferece suporte a ela.",
  "chat.auth.canceled": "Login cancelado. Você pode tentar novamente a qualquer momento.",
  "chat.auth.scope": (provider: string) => `O login atualiza a conta do ${provider} usada neste host. Outras sessões que compartilham estas credenciais também usarão essa conta.`,
  "chat.auth.canceling": "Cancelando o login…",
  "chat.auth.submitting": "Verificando o código de autorização…",
  "chat.auth.claude.pending": "Abra a página de autorização, entre na sua conta e cole o código completo exibido.",
  "chat.auth.claude.failed": "Não foi possível concluir o login. Tente novamente e verifique se sua versão do Claude CLI oferece suporte à autorização de contas.",
  "chat.auth.claude.code": "Código de autorização",
  "chat.auth.claude.submit": "Enviar código",
  "chat.auth.claude.invalidCode": "Cole o código completo desta tentativa de autorização, incluindo a parte após #.",
  "chat.auth.claude.externalAuth": "As chaves de API e os outros métodos de autenticação configurados não serão alterados.",
  "chat.auth.antigravity.pending": "Abra a página de autorização, entre com sua conta Google e cole o código de autorização ou a URL de retorno exibida.",
  "chat.auth.antigravity.failed": "Não foi possível concluir o login. Tente novamente e verifique se sua versão do Antigravity CLI oferece suporte à autorização de contas.",
  "chat.auth.antigravity.code": "Código de autorização ou URL de retorno",
  "chat.auth.antigravity.invalidCode": "Cole o código de autorização ou a URL de retorno desta tentativa de login, sem espaços.",
  "chat.auth.open": "Abrir página de autorização",
  "chat.auth.zcode.required": "Entre no ZCode com sua conta da Z.ai ou da BigModel para usar esta conversa.",
  "chat.auth.zcode.pending": "Abra a página de autorização e permita o acesso. Esta tela será atualizada quando o login for concluído.",
  "chat.auth.zcode.failed": "Não foi possível concluir o login. Tente novamente.",
  "chat.auth.zcode.zai": "Entrar com Z.ai",
  "chat.auth.zcode.bigmodel": "Entrar com BigModel",
  "chat.auth.zcode.noPlan.zai": "Você entrou no ZCode com a Z.ai, mas esta conta da Z.ai não tem um GLM Coding Plan disponível ou a cota do plano acabou. Se você assinou o plano na BigModel, abra o menu “Conta do ZCode” e escolha “Entrar com BigModel”.",
  "chat.auth.zcode.noPlan.bigmodel": "Você entrou no ZCode com a BigModel, mas esta conta da BigModel não tem um GLM Coding Plan disponível ou a cota do plano acabou. Se você assinou o plano na Z.ai, abra o menu “Conta do ZCode” e escolha “Entrar com Z.ai”.",
  "chat.auth.zcode.noModels.zai": "O ZCode não encontrou um GLM Coding Plan na sua sessão da Z.ai, por isso não há modelos disponíveis. Abra o menu “Conta do ZCode” e escolha “Entrar com Z.ai” para entrar novamente. Se você assinou o plano na BigModel, escolha “Entrar com BigModel”.",
  "chat.auth.zcode.noModels.bigmodel": "O ZCode não encontrou um GLM Coding Plan na sua sessão da BigModel, por isso não há modelos disponíveis. Abra o menu “Conta do ZCode” e escolha “Entrar com BigModel” para entrar novamente. Se você assinou o plano na Z.ai, escolha “Entrar com Z.ai”.",
  "chat.resetCredits.label": (n: string) => `Créditos de redefinição: ${n}`,
  "chat.resetCredits.title": "Créditos para redefinir os limites do Codex",
  "chat.resetCredits.unknown": "Não foi possível obter a quantidade de créditos de redefinição.",
  "chat.resetCredits.confirm": "Usar um crédito para redefinir os limites de uso elegíveis do Codex. Esta ação não pode ser desfeita.",
  "chat.resetCredits.reset": "Limites de uso redefinidos.",
  "chat.resetCredits.alreadyRedeemed": "Esta solicitação já foi concluída com sucesso.",
  "chat.resetCredits.nothingToReset": "Nenhum limite de uso está elegível para redefinição.",
  "chat.resetCredits.noCredit": "Nenhum crédito de redefinição disponível.",
  "chat.resetCredits.error": "A solicitação falhou ou o saldo atual está indisponível. Atualize o saldo ou tente novamente a redefinição pendente.",
  "chat.resetCredits.busy": "Processando…",
  "chat.resetCredits.retry": "Tentar redefinição novamente",
  "chat.resetCredits.use": "Usar um crédito",
  "chat.resetCredits.refresh": "Atualizar",
  "chat.usage.context": (used: string, max: string, pct: number) =>
    `Contexto: ${used} de ${max} tokens (${pct}%)`,
  "chat.usage.cost": (usd: string) => `Custo da sessão: $${usd}`,
  "chat.usage.rateLimited": (resets: string) => `Limite de uso atingido; redefinição ${resets}`,
  "chat.usage.rateWarning": (pct: number, resets: string) =>
    `Limite de uso: ${pct}% consumido; redefinição ${resets}`,
  "chat.autoContinue.fiveHour": (time: string) => `Limite de uso de 5 horas atingido. Retomada automática da tarefa: ${time}.`, // 5-hour usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.weekly": (time: string) => `Limite de uso semanal atingido. Retomada automática da tarefa: ${time}.`, // Weekly usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.generic": (time: string) => `Limite de uso atingido. Retomada automática da tarefa: ${time}.`, // Usage limit reached. The task will continue automatically at ${time}.
  "chat.autoContinue.unknownReset": "Limite de uso atingido. O horário de redefinição é desconhecido, então a tarefa não continuará automaticamente.", // Usage limit reached. The reset time is unknown, so the task will not continue automatically.
  "chat.autoContinue.repeated": "O limite de uso foi atingido novamente. A tarefa não continuará mais automaticamente.", // The usage limit was reached again. The task will no longer continue automatically.
  "chat.autoContinue.failed": "Não foi possível continuar a tarefa automaticamente. Envie uma mensagem para continuar.", // The task could not continue automatically. Send a message to continue.
  "chat.mcp.codexScope": "Esta ação altera sua configuração de usuário do Codex e afeta outras conversas que a utilizam. Continuar?",
  "chat.mcp.tooltip": "Servidores MCP",
  "chat.mcp.loading": "Lendo a lista de servidores…",
  "chat.mcp.backendUnsupported": "O servidor VelaTerm conectado não oferece suporte ao gerenciamento de MCP. Atualize e reinicie esse servidor e tente novamente.",
  "chat.mcp.none": "Nenhum servidor MCP configurado",
  "chat.mcp.tools": (n: number) => (n === 1 ? "1 ferramenta" : `${n} ferramentas`),
  "chat.mcp.reconnect": "Reconectar",
  "chat.mcp.disable": "Desativar",
  "chat.mcp.enable": "Ativar",
  "chat.mcp.status.connected": "Conectado",
  "chat.mcp.status.disabled": "Desativado",
  "chat.mcp.status.failed": "Com falha",
  "chat.mcp.status.pending": "Conectando",
  "chat.mcp.status.disconnected": "Desconectado",
  "chat.mcp.status.other": "Desconhecido",
  "chat.tasks.label": "Tarefas",
  "chat.tasks.tooltip": "Tarefas em segundo plano",
  "chat.tasks.backgroundAll": "Mover o trabalho em andamento para o segundo plano",
  "chat.tasks.none": "Nenhuma tarefa em segundo plano",
  "chat.tasks.stop": "Parar",
  "chat.chipAgentNotRunning": "O processo do agente não está em execução. Envie uma mensagem para iniciá-lo.",
  "chat.tasks.open": "Abrir tarefa",
  "chat.tasks.tabTooltip": "Tarefa em segundo plano",
  "chat.tasks.status.running": "Em execução",
  "chat.tasks.status.completed": "Concluída",
  "chat.tasks.status.failed": "Falhou",
  "chat.tasks.status.canceled": "Interrompida",
  "chat.tasks.status.ended": "Encerrada",
  "chat.tasks.stale": "O agente não informa mais sobre esta tarefa",
  "chat.tasks.elapsed": "Tempo decorrido",
  "chat.tasks.tokens": "Tokens",
  "chat.tasks.toolUses": "Chamadas de ferramentas",
  "chat.tasks.lastTool": "Última ferramenta registrada",
  "chat.tasks.lastUpdatedAgent": "Agente com a atualização mais recente",
  "chat.tasks.started": "Início",
  "chat.tasks.finished": "Término",
  "chat.tasks.summary": "Resumo",
  "chat.tasks.outputFile": "Arquivo de saída",
  "chat.tasks.command": "Comando",
  "chat.tasks.output": "Saída",
  "chat.tasks.noOutput": "Ainda não há saída.",
  "chat.tasks.conversation": "Conversa",
  "chat.tasks.noConversation": "Ainda não há nada registrado.",
  "chat.tasks.conversationUnavailable": "Esta conversa não está disponível.",
  "chat.tasks.outputTruncated": "Apenas a saída mais recente é exibida.",
  "chat.tasks.phases": "Fases",
  "chat.tasks.noProgress": "Esta tarefa não informa o progresso de cada agente.",
  "chat.tasks.attempt": (n: number) => `Tentativa ${n}`,
  "chat.tasks.prompt": "Instruções",
  "chat.tasks.result": "Resultado",
  "chat.tasks.agentState.start": "Em execução",
  "chat.tasks.agentState.done": "Concluído",
  "chat.retry.line": (attempt: number, max: number, seconds: number, message: string) =>
    `Nova tentativa (${attempt}/${max}) em ${seconds} s: ${message}`,
  "chat.notify.dismiss": "Fechar",
  "settings.completionMode": "Sugestões de comandos",
  "settings.completionAuto": "Em linha + Tab",
  "settings.completionTab": "Apenas Tab",
  "settings.completionOff": "Desativadas",
  "settings.completionUnavailable": "Não foi possível carregar ou salvar as configurações.",
  "settings.completionHint": "Ao digitar no Zsh, o comando mais recente do histórico que corresponde aparece esmaecido depois do cursor; pressione → ou End para aceitá-lo. Ele não aparece ao digitar por uma conexão remota. O Tab funciona como no shell: insere diretamente uma correspondência única, completa primeiro a parte em comum e mostra a lista quando restam várias opções. Aplica-se a novos terminais Zsh, Bash 4+, Fish e PowerShell.",
  "settings.completionTabOnlyHint": "Nenhuma sugestão aparece enquanto você digita. Pressione Tab para completar como no shell: insere diretamente uma correspondência única, completa primeiro a parte em comum e mostra a lista quando restam várias opções. Aplica-se a novos terminais Zsh, Bash 4+, Fish e PowerShell.",
  "settings.completionTabKey": "Tecla Tab",
  "settings.completionTabAccept": "Aceitar sugestão",
  "settings.completionTabComplete": "Completar comando",
  "settings.completionTabAcceptHint": "Enquanto uma sugestão esmaecida estiver visível, o Tab a aceita. Pressione Tab de novo logo em seguida para desfazer e ver a lista de correspondências. Você também pode aceitá-la com → ou End.",
  "settings.completionTabCompleteHint": "O Tab sempre completa o comando, mesmo com uma sugestão esmaecida visível. Pressione → ou End para aceitar a sugestão.",
  "term.completionTipAccept": "Aceitar sugestão",
  "term.completionTipComplete": "Completar comando",
  "term.completionTipUndo": "Desfazer e listar correspondências",

  // Native texts of the mobile remote plugin (iOS, Android, download bridge). They reach the apps through native-text.json; {name} placeholders are replaced natively.
  "mobile.native.trustTitle": "Confirmar impressão digital remota",
  "mobile.native.trustChangedTitle": "A impressão digital remota mudou",
  "mobile.native.trustBody": "{identity}\n\n{fingerprint}\n\nConfira esta impressão digital com o administrador do host antes de continuar.",
  "mobile.native.trustChangedBody": "{identity}\n\n{fingerprint}\n\nEsta impressão digital é diferente da que você aceitou anteriormente. Confira-a com o administrador do host antes de continuar. A impressão digital anteriormente aceita será substituída.",
  "mobile.native.trustAccept": "Confiar e continuar",
  "mobile.native.tlsIdentity": "Certificado HTTPS · {identity}",
  "mobile.native.ok": "OK",
  "mobile.native.reconnect": "Reconectar",
  "mobile.native.switchConnection": "Trocar conexão",
  "mobile.native.currentServer": "Servidor atual",
  "mobile.native.navigationBlocked": "A navegação para fora do serviço atual foi bloqueada: {host}",
  "mobile.native.pageUnavailable": "A página remota está temporariamente indisponível (HTTP {code}). Tente novamente ou volte à lista de conexões.",
  "mobile.native.pageLoadFailed": "Não foi possível carregar a página remota. Verifique a rede e tente novamente ou volte à lista de conexões.",
  "mobile.native.pageLoadFailedReason": "Não foi possível carregar a página remota. Verifique a rede e tente novamente ou volte à lista de conexões.\n\n{reason}\n{domain} {code}",
  "mobile.native.pageTerminated": "A página parou de funcionar. Reconecte ou volte à lista de conexões.",
  "mobile.native.certificateRejected": "Não foi possível verificar o certificado remoto. Reconecte ou volte à lista de conexões.",
  "mobile.native.webViewOutdated": "Atualize o Android System WebView e tente novamente ou volte à lista de conexões.",
  "mobile.native.downloadFailedTitle": "Falha no download",
  "mobile.native.downloadRetry": "O download falhou. Tente novamente.",
  "mobile.native.downloadTooLarge": "A exportação em dispositivos móveis aceita atualmente arquivos de até 64 MB.",
  "mobile.native.downloadFileFailed": "Não foi possível baixar o arquivo. Tente novamente.",
  "mobile.native.downloadCreateFailed": "Não foi possível criar o arquivo de download.",
  "mobile.native.saveLocationFailed": "Não foi possível abrir o local de salvamento.",
  "mobile.native.fileSaved": "Arquivo salvo",
  "mobile.native.fileSaveFailed": "Não foi possível salvar o arquivo. Tente novamente.",
  "mobile.native.savePickerFailed": "Não foi possível abrir a janela para salvar o arquivo.",
  "mobile.native.scanHint": "Aponte a câmera para o código QR da URL",
  "mobile.native.scanPrompt": "Leia o código QR do endereço do serviço. Pressione Voltar para cancelar.",
  "mobile.native.scanBusy": "Uma leitura já está em andamento. Feche primeiro a tela de leitura atual.",
  "mobile.native.scanUnavailable": "Não foi possível abrir o leitor. Volte à página de conexões e tente novamente.",
  "mobile.native.scannerNotReady": "O leitor ainda não está pronto.",
  "mobile.native.scanCancelled": "Leitura cancelada.",
  "mobile.native.cameraPermissionDenied": "O acesso à câmera não está permitido. Autorize o VelaTerm a usar a câmera nas configurações do sistema.",
  "mobile.native.cameraUnavailable": "Não é possível usar a câmera. Verifique o dispositivo e a permissão de acesso à câmera.",
  "mobile.native.cameraBusy": "A câmera está indisponível. Feche outros aplicativos que estejam usando a câmera e tente novamente.",
  "mobile.native.qrOutputUnavailable": "Este dispositivo não consegue ler códigos QR.",
  "mobile.native.qrTypeUnavailable": "Este dispositivo não oferece suporte à leitura de códigos QR.",
  "mobile.native.qrTooLong": "A URL no código QR é muito longa.",
  "mobile.native.qrInvalid": "O código QR não contém um endereço de serviço válido. Leia uma URL HTTPS sem nome de usuário nem senha.",
  "mobile.native.urlConnectionName": "Conexão por URL",
  "mobile.native.keychainReadFailed": "Não foi possível ler o chaveiro do sistema ({code}).",
  "mobile.native.keychainWriteFailed": "Não foi possível salvar no chaveiro do sistema ({code}).",
  "mobile.native.secureStorageWriteFailed": "Não foi possível salvar no armazenamento seguro.",
  "mobile.native.hostKeyUnreadable": "Não foi possível ler a chave pública do host.",
  "mobile.native.portRange": "A porta deve estar entre 1 e 65535.",
  "mobile.native.addressInvalid": "Digite um endereço HTTP ou HTTPS sem nome de usuário nem senha.",
  "mobile.native.httpsRequired": "Use HTTPS para conexões por URL. HTTP só é permitido para um túnel SSH local.",
  "mobile.native.nameRequired": "Digite um nome para a conexão.",
  "mobile.native.sshHostInvalid": "Digite um host SSH e um nome de usuário válidos.",
  "mobile.native.sshHostNameInvalid": "Digite um nome de host SSH válido.",
  "mobile.native.sshUsernameRequired": "Digite o nome de usuário SSH.",
  "mobile.native.sshCredentialsRequired": "Digite a senha SSH ou uma chave privada.",
  "mobile.native.privateKeyRequired": "Digite a chave privada.",
  "mobile.native.sshPasswordRequired": "Digite a senha SSH.",
  "mobile.native.serviceModeRequired": "Escolha como se conectar ao serviço.",
  "mobile.native.modeUnsupported": "Este tipo de conexão não é compatível.",
  "mobile.native.connectionMissing": "Esta conexão não existe.",
  "mobile.native.connectionConfigMissing": "As configurações da conexão estão ausentes.",
  "mobile.native.connectionIdMissing": "O ID da conexão está ausente.",
  "mobile.native.accountServiceUnavailable": "O serviço de contas está indisponível. Tente novamente.",
  "mobile.native.loginRequestExpired": "A solicitação de login expirou. Entre novamente.",
  "mobile.native.sessionExpired": "Sua sessão expirou. Entre novamente.",
  "mobile.authCodeTitle": "Entrar com código de autorização",
  "mobile.authCodeHint": "Gere um código de uso único no VelaTerm para desktop ou em velaterm.com/account e digite-o aqui.",
  "mobile.authCodeSignIn": "Entrar com código",
  "mobile.authCodeSigningIn": "Entrando…",
  "mobile.native.authCodeInvalid": "O código de autorização é inválido ou expirou. Verifique o código ou gere um novo.",
  "mobile.native.authCodeRateLimited": "Muitas tentativas. Aguarde um momento e tente novamente.",
  "mobile.native.authCodeInvalidRequest": "Não é possível entrar neste dispositivo no momento. Tente novamente.",
  "mobile.native.accountWindowBusy": "Não é possível abrir a janela da conta. Feche primeiro a janela atual.",
  "mobile.native.loginResponseInvalid": "Resposta de login inválida.",
  "mobile.native.loginRestart": "Inicie o processo de login novamente.",
  "mobile.native.signInFirst": "Entre na conta primeiro.",
  "mobile.native.deviceInvalid": "ID de dispositivo inválido.",
  "mobile.native.grantInvalid": "Escopo de compartilhamento inválido.",
  "mobile.native.connectResponseInvalid": "Resposta de conexão inválida.",
  "mobile.native.remoteWindowFailed": "Não foi possível abrir a janela remota.",
  "mobile.native.accountActionInvalid": "Ação de conta inválida.",
  "mobile.native.accountAddressInvalid": "URL do serviço de contas inválida.",
  "mobile.native.loginRequestInvalid": "Solicitação de login inválida.",
  "mobile.native.loginStateUpdateFailed": "Não foi possível atualizar o estado do login.",
  "mobile.native.loginFailed": "Falha ao entrar.",
  "mobile.native.connectionFailed": "Falha na conexão.",
  "mobile.native.resourceMissing": "Falta um recurso necessário para a configuração remota.",
  "mobile.native.hostKeyRejected": "A impressão digital do host SSH não foi aceita.",
  "mobile.native.rsaUnsupported": "A biblioteca SSH do iOS não oferece suporte à autenticação RSA SHA-2. Use uma chave privada Ed25519 ou uma senha.",
  "mobile.native.privateKeyUnreadable": "Não foi possível ler a chave privada. Verifique a frase secreta. São aceitas chaves OpenSSH Ed25519; as chaves criptografadas devem usar AES-CTR.",
  "mobile.native.connectionCancelled": "A conexão foi cancelada.",
  "mobile.native.sourceConnectionMissing": "A conexão de origem não está mais disponível. Volte à lista de conexões e tente novamente.",
  "mobile.native.pythonRequired": "A configuração remota requer Python 3. Como alternativa, informe a porta de um serviço que já esteja em execução.",
  "mobile.native.localPortFailed": "Não foi possível alocar uma porta local para SSH.",
  "mobile.native.healthCheckFailed": "O serviço remoto falhou na verificação de integridade.",
  "mobile.native.connectionClosed": "A conexão foi encerrada.",
  "mobile.native.responseTooLarge": "A resposta remota é muito grande.",
  "mobile.native.cameraUsageDescription": "O VelaTerm usa a câmera para ler códigos QR com endereços de serviços.",
  "mobile.native.localNetworkUsageDescription": "O VelaTerm se conecta a serviços VelaTerm e hosts SSH na sua rede local.",


  "term.runs.label": "Comandos em segundo plano",
  "term.runs.elapsed": (time) => `Em execução (${time})`,
  "term.runs.viewLog": "Registro",
  "term.runs.stop": "Parar",
  "term.runs.confirmStop": "Confirmar parada",
  "term.runs.stopFailed": "Não foi possível parar",
  "term.runs.logTitle": (label) => `Registro: ${label}`,
  "term.runs.logRunning": "Em execução",
  "term.runs.logFinished": (code) => `Concluído com código de saída ${code}`,
  "term.runs.logEnded": "Concluído",
  "term.runs.logEmpty": "Ainda não há saída",
  "chat.antigravity.placeholder": "Escreva para o Antigravity ou use @arquivos para fazer referência a arquivos",
  "chat.antigravity.textOnly": "A visualização de conversa do Antigravity atualmente aceita apenas mensagens de texto.",
  "chat.textOnly": (agent: string) => `A visualização de conversa do ${agent} aceita apenas mensagens de texto.`,
  "chat.attach.modelTextOnly": "O modelo selecionado não aceita imagens.",
  "chat.signInRequired": (agent: string) => `Entre no ${agent} para usar a visualização de conversa. Mude para a visualização de terminal para entrar e depois envie sua mensagem novamente.`,
  "chat.apiKeyRequired": "O DeepSeek precisa de uma chave de API. Abra «API» ao lado da caixa de mensagem e informe a chave, ou defina a variável de ambiente `DEEPSEEK_API_KEY`; depois, envie sua mensagem novamente.",
  "chat.codex.activeWriter": "Outro processo do Codex está usando esta conversa no momento. Feche a outra aba de terminal ou instância do Codex que a mantém aberta, ou aguarde um momento e tente novamente.",
  "chat.antigravity.permissionsHint": "Ferramentas que exigem aprovação devem ser autorizadas nas configurações do Antigravity ou usadas na visualização de terminal.",
  "chat.antigravity.settingsHint": "Altere o modelo, o nível de raciocínio ou as permissões entre os turnos.",
  "chat.antigravity.rewindTitle": "Reverter na visão de terminal",
  "chat.antigravity.rewindHint": "Ainda não é possível reverter nem editar mensagens enviadas na visão de conversa do Antigravity. Troque para a visão de terminal e execute /rewind; o estado será sincronizado ao voltar.",
  "chat.antigravity.rewindGuide": "Ainda não é possível reverter diretamente nem editar mensagens enviadas na visão de conversa do Antigravity. Troque para a visão de terminal e execute /rewind para reverter a conversa ou restaurar arquivos; o estado atualizado será carregado automaticamente ao voltar.",
  "chat.antigravity.rewindCommandDescription": "Trocar para a visão de terminal e reverter com /rewind",
  "chat.antigravity.switchToTerminal": "Trocar para a visão de terminal",
  "chat.history.imageDownloadRequired": "Não é possível abrir esta imagem aqui. Baixe o original para visualizá-la.",
  "chat.history.readBody": "Ler o conteúdo completo",
  "chat.history.selectDetail": "Selecionar um arquivo ou campo",
  "chat.history.part": "Parte",
  "chat.history.copyPart": "Copiar esta parte",

  "chat.history.searchMore": "Mais resultados",
  "chat.history.indexing": "Carregando a conversa…",
  "chat.history.newer": "Carregar mensagens mais recentes",

  "chat.history.copyComplete": "Copiar o conteúdo completo",
  "chat.history.downloadComplete": "Baixar o conteúdo completo",
  "chat.history.unavailable": "Os detalhes do histórico desta sessão não estão disponíveis.",
  "chat.history.openViewer": "Abra a visualização detalhada para ler o conteúdo completo.",
  "chat.history.copyBusy": "A cópia do conteúdo completo já está em andamento.",
  "chat.history.clipboardLimit": "Este conteúdo excede o limite da área de transferência. Baixe o arquivo completo.",
  "chat.history.contentChanged": "O conteúdo mudou durante a transferência. Carregue-o novamente.",
  "export.preparing": "Preparando a exportação da sessão…",
  "chat.history.windowLimit": "Esta mensagem excede o limite de exibição. Carregue ou baixe o conteúdo completo.",

  "chat.history.incomplete": "A conversa ainda não terminou de carregar. Tente novamente em instantes.",
  "chat.history.indexBusy": "Outro processo está usando o índice do histórico. Tente novamente em alguns instantes.",
  "chat.history.unsupported": "O formato de alguns registros do histórico não é compatível. O conteúdo original foi preservado.",
  "chat.history.canceled": "A leitura do histórico foi cancelada.",
  "chat.history.pagedRequired": "Leia este conteúdo no histórico paginado ou no visualizador de detalhes.",
  "chat.history.sourceMissing": "Uma fonte do histórico está ausente ou não pode ser acessada.",
  "chat.history.updateServer": "Atualize o servidor para ler o histórico de conversas com segurança.",
  "chat.history.storagePressure": "O armazenamento do histórico está cheio ou indisponível. Libere espaço e tente novamente. O agente continua disponível para controle.",

  "artifact.preview": "Visualização", // Preview
  "artifact.source": "Código-fonte", // Source
  "artifact.split": "Dividido", // Split
  "artifact.live": "Ao vivo", // Live
  "artifact.liveTitle": "Recarrega automaticamente quando o arquivo muda", // Reloads automatically when the file changes
  "artifact.offline": "Offline", // Offline
  "artifact.offlineTitle": "Esta página não pode carregar nada da internet. Clique para permitir neste arquivo.", // This page cannot load anything from the internet. Click to allow it for this file.
  "artifact.online": "Online", // Online
  "artifact.onlineTitle": "Esta página pode carregar arquivos da internet. Clique para bloqueá-los novamente.", // This page can load files from the internet. Click to block them again.
  "artifact.netBlocked": (n: number) => n === 1 ? "Esta página tentou carregar um arquivo da internet, que foi bloqueado." : `Esta página tentou carregar ${n} arquivos da internet, que foram bloqueados.`, // This page tried to load ${n} files from the internet. They were blocked.
  "artifact.allowForFile": "Permitir neste arquivo", // Allow for this file
  "artifact.errorCount": (n: number) => n === 1 ? "1 erro" : `${n} erros`, // ${n} errors
  "artifact.warningCount": (n: number) => n === 1 ? "1 aviso" : `${n} avisos`, // ${n} warnings
  "artifact.console": "Console", // Console
  "artifact.consoleEmpty": "Nenhum erro ou aviso.", // No errors or warnings.
  "artifact.clearConsole": "Limpar", // Clear
  "artifact.closeConsole": "Fechar console", // Close console
  "artifact.sendToSession": "Enviar para a sessão", // Send to session
  "artifact.sendToSessionTitle": "Coloca estes erros na caixa de mensagem da sessão que escreveu esta página", // Put these errors in the message box of the session that wrote this page
  "artifact.fileGone": "Este arquivo não está mais disponível", // This file is no longer available
  "artifact.fileGoneBody": (name: string) => `${name} foi movido ou excluído. Abra-o novamente no novo local ou feche esta aba.`, // ${name} was moved or deleted. Open it again from its new location, or close this tab.
  "artifact.reload": "Recarregar", // Reload
  "artifact.openInBrowser": "Abrir no navegador", // Open in browser
  "artifact.viewportFit": "Ajustar à aba", // Fit to tab
  "artifact.viewportDesktop": "Desktop", // Desktop
  "artifact.viewportTablet": "Tablet", // Tablet
  "artifact.viewportPhone": "Celular", // Phone
  "artifact.goToSession": "Ir para a sessão", // Go to session
  "artifact.versionTitle": (n: number, time: string) => `Versão ${n} · ${time}`, // Version ${n} · ${time}
  "artifact.viewingVersion": (n: number, time: string) => `Exibindo a versão ${n} (salva em ${time})`, // Viewing version ${n}, saved ${time}
  "artifact.restoreVersion": "Restaurar esta versão", // Restore this version
  "artifact.backToLatest": "Voltar à mais recente", // Back to latest
  "artifact.restoreBody": (n: number) => `O arquivo será substituído pela versão ${n}. O conteúdo atual continua no histórico de versões.`, // The file will be replaced with version ${n}. Its current content stays in the version history.
  "artifact.restore": "Restaurar", // Restore
  "artifact.restoreFailed": "Não foi possível restaurar a versão. Tente novamente.", // The version could not be restored. Please try again.
  "artifact.openAsTab": "Abrir em uma aba", // Open as tab
  "artifact.closePanel": "Fechar visualização", // Close preview
  "artifact.cardOpen": "Abrir", // Open
  "artifact.cardOpenTitle": "Abrir ao lado desta sessão", // Open beside this session
  "artifact.cardKind": "Página HTML", // HTML page
  "artifact.frameTitle": (name: string) => `Visualização de ${name}`, // Preview of ${name}
  "newSession.menu": "Nova sessão…", // New Session…
  "newSession.heading": "No que você quer trabalhar?", // What should we work on?
  "newSession.terminalOnly": "Somente visão de terminal", // Terminal view only
  "newSession.conversationOnly": "Somente visão de conversa", // Conversation view only
  "newSession.noConversationView": "Este agente não tem visão de conversa, então a sessão será aberta na visão de terminal.", // This agent has no conversation view, so the session opens in the terminal view.
  "newSession.noTerminalView": "Este agente não tem visão de terminal, então a sessão será aberta na visão de conversa.", // This agent has no terminal view, so the session opens in the conversation view.
  "newSession.taskLabel": "Primeira tarefa", // First task
  "newSession.placeholder": "Descreva uma tarefa ou faça uma pergunta", // Describe a task or ask a question
  "newSession.enterHint": "Enter para iniciar · Shift+Enter para nova linha", // Enter to start · Shift+Enter for a new line
  "newSession.start": "Iniciar", // Start
  "newSession.starting": "Iniciando…", // Starting…
  "newSession.viewLabel": "Visão", // View
  "newSession.worktreeHint": "Executa esta sessão em uma branch própria, em uma pasta separada.", // Runs this session on its own branch in a separate folder.
  "newSession.worktreeNotRepo": "Um worktree separado requer um repositório Git.", // A separate worktree needs a Git repository.
  "newSession.worktreeName": "Nome do worktree (opcional)", // Worktree name (optional)
  "newSession.worktreeNameHint": "Dá nome à nova pasta e ao novo branch. Deixe em branco para usar o nome da sessão.", // Names the new folder and branch. Leave empty to use the session name.
  "newSession.typeLabel": "Tipo de sessão",
  "newSession.typeTask": "Tarefa",
  "newSession.typeProject": "Projeto",
  "newSession.typeChat": "Chat",
  "newSession.typeTaskHint": "Realiza uma tarefa sem projeto, como importar um.",
  "newSession.typeProjectHint": "Trabalha na pasta de um projeto.",
  "newSession.typeChatHint": "Uma conversa simples, sem projeto nem arquivos.",
  "newSession.location": "Projeto ou coleção",
  "newSession.locationSearch": "Filtrar projetos e coleções",
  "newSession.collectionOption": "Coleção",
  "newSession.newTask": "Nova sessão de tarefa",
  "newSession.newChat": "Nova sessão de chat",
  "systemCollection.projects": "Projetos",
  "systemCollection.agents": "Agentes",
  "systemCollection.terminals": "Terminais",
  "systemCollection.tasks": "Tarefas",
  "systemCollection.chat": "Chats",
  "systemCollection.projectsHint": "Todos os projetos. Coleção integrada que não pode ser removida.",
  "systemCollection.agentsHint": "Agentes em execução em terminais. Um agente sai da lista quando é encerrado.",
  "systemCollection.terminalsHint": "Terminais em execução.",
  "systemCollection.tasksHint": "Sessões de tarefa, que não pertencem a nenhum projeto.",
  "systemCollection.chatHint": "Sessões de chat.",
  "sidebarSection.nav": "Seções da barra lateral",
  "sidebarSection.noTasks": "Ainda não há sessões de tarefa.",
  "sidebarSection.noChats": "Ainda não há sessões de chat.",
  "sidebarSection.setDefaultView": "Definir como visualização padrão",
  "sidebarSection.clearDefaultView": "Remover a visualização padrão",
  "sidebarSection.moveUp": "Mover para cima",
  "sidebarSection.moveDown": "Mover para baixo",
  "sidebarSection.addDividerAbove": "Adicionar divisória acima",
  "sidebarSection.removeDividerAbove": "Remover divisória acima",
  "sidebarSection.addDividerBelow": "Adicionar divisória abaixo",
  "sidebarSection.removeDividerBelow": "Remover divisória abaixo",
  "artifact.comment": "Comentar", // Comment
  "artifact.commentTitle": "Clique em elementos da página para deixar comentários para o agente", // Click elements in the page to leave comments for the agent
  "artifact.pickHint": "Clique em um elemento da página para comentá-lo. Pressione Esc para parar.", // Click an element in the page to comment on it. Press Esc to stop.
  "artifact.commentOn": (target: string) => `Comentário sobre ${target}`, // Comment on ${target}
  "artifact.commentPlaceholder": "O que deve mudar aqui?", // What should change here?
  "artifact.commentAdd": "Adicionar comentário", // Add comment
  "artifact.commentMore": "Comentar outro elemento", // Comment on another element
  "artifact.commentRemove": "Remover comentário", // Remove comment
  "artifact.showInPage": "Mostrar na página", // Show in page
  "artifact.sendCommentsTitle": "Coloca estes comentários na caixa de mensagem da sessão que escreveu esta página", // Put these comments in the message box of the session that wrote this page
  "artifact.copyCommentsTitle": "Copia estes comentários para enviar a um agente", // Copy these comments to send to an agent
  "artifact.options": "Opções", // Options
  "artifact.useOption": (id: string) => `Usar ${id}`, // Use ${id}
  "artifact.useOptionTitle": "Coloca na caixa de mensagem da sessão que escreveu esta página uma mensagem pedindo para manter esta opção", // Put a message asking to keep this option in the message box of the session that wrote this page
  "artifact.useOptionCopyTitle": "Copia uma mensagem pedindo para manter esta opção", // Copy a message asking to keep this option
  // Knowledge base and archived sessions pages.
  "kb.overview": "Visão geral",
  "kb.sources": "Fontes",
  "kb.searchAll": "Pesquisar conhecimento e notas…",
  "kb.localHint": "Pastas Markdown neste computador. Edite-as aqui ou em qualquer outro editor.",
  "kb.archiveHint": "Conversas encerradas. Adicione à base de conhecimento as que valem a pena manter.",
  "kb.recent": "Atualizado recentemente",
  "kb.openArchived": "Abrir sessão arquivada",
  "kb.editDetails": "Editar detalhes",
  "kb.moreActions": "Mais ações",
  "archive.allSessions": "Todas as sessões",
  "archive.projects": "Projetos",
  "archive.allProjects": "Todos os projetos",
  "archive.allAgents": "Todos os agentes",
  "archive.anyKnowledge": "Com ou sem conhecimento",
  "archive.withKnowledge": "Adicionada à base de conhecimento",
  "archive.withoutKnowledge": "Ainda não adicionada",
  "archive.view": "Visualização",
  "archive.viewTree": "Árvore",
  "archive.viewTime": "Por data",
  "archive.newest": "Mais recentes primeiro",
  "archive.oldest": "Mais antigas primeiro",
  "archive.colSession": "Sessão",
  "archive.colProject": "Projeto",
  "archive.colAgent": "Agente",
  "archive.colKnowledge": "Conhecimento",
  "archive.colArchived": "Arquivada",
  "archive.restoreShort": "Restaurar",
  "kb.needsAttention": (count: string) => `${count} ${count === "1" ? "requer" : "requerem"} atenção`,
  "kb.statusAttention": "Requer atenção",
  "kb.statusOrganized": "Organizada",
  "kb.organizedCount": (count: string) => `${count} ${count === "1" ? "organizada" : "organizadas"}`,
  "kb.failedTimes": (count: string) => `Falhou ${count} vezes`,
  "kb.succeededAfter": (count: string) => `Concluída após ${count} ${count === "1" ? "tentativa com falha" : "tentativas com falha"}`,
  "kb.fromSession": "Da sessão",
  "kb.showAllTags": "Mostrar todos os marcadores",
  "kb.inKnowledgeBase": (count: string) => `${count} na base de conhecimento`,
  "kb.entriesCount": (count: string) => `${count} ${count === "1" ? "artigo" : "artigos"}`,
  "kb.entriesFrom": (count: string, sessions: string) => `${count === "1" ? "artigo" : "artigos"} de ${sessions} ${sessions === "1" ? "sessão" : "sessões"}`,
  "kb.notesIn": (count: string, folders: string) => `${count === "1" ? "nota" : "notas"} em ${folders} ${folders === "1" ? "pasta" : "pastas"}`,
  "kb.sessionsIn": (count: string, projects: string) => `${count === "1" ? "sessão" : "sessões"} em ${projects} ${projects === "1" ? "projeto" : "projetos"}`,
  "kb.lastArchived": "Último arquivamento",
  "nb.notesWord": (count: string) => count === "1" ? "nota" : "notas",
  "archive.sessionsInProjects": (sessions: string, projects: string) => `${sessions} ${sessions === "1" ? "sessão" : "sessões"} em ${projects} ${projects === "1" ? "projeto" : "projetos"}`,
  "archive.collapseAll": "Recolher tudo",
  "kb.andMore": (count: string) => `e mais ${count}`,
  "kb.searchEntries": "Buscar artigos…",
  "kb.updatedOn": (date: string) => `Atualizado em ${date}`,
  "archive.sessionsCount": (count: string) => `${count} ${count === "1" ? "sessão" : "sessões"}`,


  "gw.title": "Área de trabalho Git",
  "gw.commitTemplate": "Carregar modelo de commit",
  "gw.conflicts": "Resolver conflitos",
  ...assist,
  "plugins.title": "Plugins",
  "plugins.subtitle": "Instale, vincule, ative ou recarregue plugins externos do VelaTerm. Cada plugin executa em seu próprio processo de backend isolado e carrega sua interface dinamicamente.",
  "plugins.installArchive": "Instalar de arquivo…",
  "plugins.linkDev": "Vincular plugin local…",
  "plugins.localOnlyHint": "Instalar, vincular ou alternar plugins está disponível apenas no host local.",
  "plugins.archivePathPrompt": "Informe o caminho completo para um arquivo .vlxplugin ou .zip:",
  "plugins.devPathPrompt": "Informe o caminho completo de um diretório de plugin local contendo manifest.json:",
  "plugins.empty": "Nenhum plugin instalado ainda. Instale um pacote .vlxplugin ou vincule um diretório local para começar.",
  "plugins.sourceInstalled": "Instalado",
  "plugins.sourceBuiltin": "Integrado",
  "plugins.sourceDev": "Dev local",
  "plugins.statusRunning": "Em execução",
  "plugins.statusStarting": "Iniciando…",
  "plugins.statusDisabled": "Desativado",
  "plugins.statusStopped": "Parado",
  "plugins.statusError": "Erro",
  "plugins.enable": "Ativar",
  "plugins.disable": "Desativar",
  "plugins.reload": "Recarregar",
  "plugins.restoreBuiltin": "Restaurar versão integrada",
  "plugins.uninstall": "Desinstalar",
  "plugins.uninstallConfirm": (name: string) => `Desinstalar o plugin "${name}"?`,
  "plugins.removeData": "Excluir também o diretório de dados local deste plugin",
  "plugins.loadFailed": "Falha ao carregar a interface do plugin",
  "ports.title": "Portas", // Ports
  "ports.active": "Encaminhadas", // Forwarded
  "ports.activeEmpty": "Nenhuma porta encaminhada", // No forwarded ports
  "ports.detected": "Detectadas", // Detected
  "ports.detectedEmpty": "Nenhuma porta em escuta encontrada", // No listening ports found
  "ports.selectDetected": "Selecionar uma porta…", // Select a port…
  "ports.filterDetected": "Filtrar portas…", // Filter ports…
  "ports.forwardDetected": "Encaminhar porta detectada", // Forward detected port
  "ports.detectionUnavailable": "A detecção de portas não está disponível neste host", // Port detection is not available on this host
  "ports.manual": "Encaminhar uma porta", // Forward a port
  "ports.portPlaceholder": "Porta remota", // Remote port
  "ports.forward": "Encaminhar", // Forward
  "ports.open": "Abrir no navegador", // Open in browser
  "ports.stop": "Parar", // Stop
  "ports.localChanged": (port) => `A porta local ${port} estava ocupada, então outra porta local é usada`, // Local port {port} was busy, so another local port is used
  "ports.unavailable": "Indisponível — atualize o VelaTerm", // Unavailable — update VelaTerm
  "ports.invalidPort": (port) => `Porta inválida: ${port}`, // Invalid port: {port}
  "ports.missingPort": "Informe uma porta", // Enter a port
  "ports.unknownAction": (action) => `Ação desconhecida: ${action}`, // Unknown action: {action}
  "ports.limit": (max) => `No máximo ${max} portas podem ser encaminhadas por conexão`, // At most {max} ports can be forwarded per connection
  "ports.notForwarded": (port) => `A porta ${port} não está encaminhada`, // Port {port} is not forwarded
  "statusbar.ports": (n) => (n === 1 ? "1 porta encaminhada" : `${n} portas encaminhadas`), // {n} forwarded ports
  "settings.showMobileRail": "App móvel na barra lateral", // Mobile App in sidebar
  "settings.showMobileRailHint": "Exibir o atalho do app móvel na barra de atividades à esquerda.", // Show the Mobile App shortcut in the left activity bar.
  "settings.quietViewedIndicator": "Ocultar indicador \"Visto\"", // Hide Viewed indicator
  "settings.quietViewedIndicatorHint":
    "Oculta o ponto roxo nas sessões vistas e a contagem \"Visto\" na barra de status, mantendo o filtro \"Visto\" disponível.",
  "settings.deleteNativeAgentSession": "Remover conversa nativa do agente ao excluir", // Remove agent conversation on delete
  "settings.deleteNativeAgentSessionHint":
    "Deixa marcada por padrão na confirmação de exclusão a opção para arquivar threads do Codex ou excluir conversas do Claude e Antigravity.",
  "tree.deleteNativeOption": (agents: string) =>
    `Remover também a conversa em ${agents}`,
  "tree.deleteNativeHintCodex":
    "Arquiva a thread no Codex para removê-la da lista ativa mantendo-a recuperável. Desmarque para remover apenas do VelaTerm.",
  "tree.deleteNativeHintDelete":
    "Exclui permanentemente a conversa no agente. Desmarque para remover apenas do VelaTerm.",
  "tree.deleteNativeHintMixed":
    "Arquiva threads no Codex e exclui permanentemente conversas no Claude e Antigravity. Desmarque para remover apenas do VelaTerm.",
  "mobileApp.railTitle": "App móvel", // Mobile App
  "mobileApp.eyebrow": "VELATERM MOBILE", // VELATERM MOBILE
  "mobileApp.headline": "Suas sessões, no seu bolso.", // Your sessions, in your pocket.
  "mobileApp.subtitle":
    "Controle o VelaTerm pelo celular. Acompanhe agentes, revise respostas, aprove ações e inicie tarefas mesmo longe da mesa.", // Control VelaTerm from your phone...
  "mobileApp.availableOn": "Disponível para", // Available on
  "mobileApp.ios": "iOS", // iOS
  "mobileApp.android": "Android", // Android
  "mobileApp.getStarted": "Começar", // Get started
  "mobileApp.hideFromSidebar": "Ocultar da barra lateral", // Hide from sidebar
  "mobileApp.back": "Voltar", // Back
  "mobileApp.setupTitle": "Conectar seu celular", // Connect your phone
  "mobileApp.setupSubtitle":
    "Instale o app móvel do VelaTerm e conecte-o a este computador via rede local, sua conta VelaTerm ou SSH.", // Install the VelaTerm mobile app...
  "mobileApp.step1Badge": "Passo 1", // Step 1
  "mobileApp.step1Title": "Baixe o app VelaTerm", // Get the VelaTerm app
  "mobileApp.step1Desc":
    "Baixe o VelaTerm para iOS ou Android, ou escaneie o código QR com a câmera do seu celular.", // Download VelaTerm for iOS or Android...
  "mobileApp.openDownloads": "Abrir página de downloads", // Open download page
  "mobileApp.scanToDownload": "Escaneie com seu celular", // Scan with your phone
  "mobileApp.step2Badge": "Passo 2", // Step 2
  "mobileApp.step2Title": "Conectar a este computador", // Connect to this computer
  "mobileApp.step2Desc": "Escolha como o celular acessará as sessões desta máquina.", // Choose how your phone reaches your sessions on this machine.
  "mobileApp.methodLan": "Rede local e QR", // LAN & QR
  "mobileApp.methodAccount": "Conta remota", // Account Remote
  "mobileApp.methodSsh": "SSH", // SSH
  "mobileApp.lanDesktopOnly":
    "O acesso remoto por rede local é iniciado no aplicativo desktop do VelaTerm. Abra-o no computador para iniciar o serviço e gerar o código QR de pareamento.", // LAN remote access is started from the VelaTerm desktop app...
  "mobileApp.accountDesktopOnly":
    "O compartilhamento por conta é gerenciado no aplicativo desktop do VelaTerm. Entre na sua conta no computador para escolher quais projetos ou sessões acessar pelo celular.", // Account Remote sharing is managed from the VelaTerm desktop app...
  "mobileApp.sshTitle": "Conectar via SSH", // Connect over SSH
  "mobileApp.sshDesc":
    "No app móvel do VelaTerm, escolha SSH e informe o endereço e as credenciais deste computador. O app abre um túnel SSH seguro sem expor uma porta HTTP.", // In the VelaTerm mobile app, choose SSH...
  "mobileApp.sshStep1": "Abra o app móvel do VelaTerm e toque em Nova conexão → SSH.", // Open the VelaTerm mobile app and tap New Connection -> SSH.
  "mobileApp.sshStep2": "Informe o nome do host ou endereço IP, a porta SSH e o nome de usuário.", // Enter this computer's hostname or IP address, SSH port, and username.
  "mobileApp.sshStep3": "Faça a autenticação com sua senha ou uma chave privada OpenSSH Ed25519.", // Authenticate with your password or an OpenSSH Ed25519 private key.
  "mobileApp.sshStep4":
    "O app encaminha o serviço local do VelaTerm com segurança por SSH e abre seu espaço de trabalho.", // The app forwards the local VelaTerm service securely over SSH...
  "mobileApp.previewHost": "Este computador", // This Computer
  "mobileApp.previewSample": "Prévia", // Preview
  "mobileApp.previewFilterAll": "Todas", // All
  "mobileApp.previewFilterActive": "Ativas", // Active
  "mobileApp.previewFilterAttention": "Pendentes", // Attention
  "mobileApp.previewSectionAttention": "Precisam de atenção", // Needs attention
  "mobileApp.previewSectionActive": "Ativas", // Active
  "mobileApp.previewEmptyFilter": "Nenhuma sessão correspondente", // No matching sessions
  "mobileApp.previewStatusWorking": "trabalhando", // working
  "mobileApp.previewStatusAsking": "aguardando resposta", // awaiting input
  "mobileApp.previewStatusWaiting": "respondida", // replied
  "mobileApp.previewStatusBackground": "em segundo plano", // running in background
  "mobileApp.previewStatusRunning": "em execução", // running
  "mobileApp.previewStatusIdle": "pronta", // ready
  "mobile.sessionActions": "Ações da sessão", // Session actions
  "mobile.sessionName": "Nome da sessão", // Session name
  "mobile.markRead": "Marcar como lida", // Mark as read
  "mobile.clearMark": "Limpar marcador", // Clear mark
  "mobile.pullToRefresh": "Puxe para atualizar", // Pull to refresh
  "mobile.releaseToRefresh": "Solte para atualizar", // Release to refresh
  "mobile.wordWrap": "Quebra de linha", // Wrap lines
  "mobile.copyPath": "Copiar caminho", // Copy path
  "mobile.quickSwitch": "Alternar sessão", // Switch session
  "mobile.otherSessions": "Outras sessões", // Other sessions
  "mobile.currentSession": "Atual", // Current
  "changes.unifiedDiff": "Diff unificado", // Unified diff
  "mobile.attachMedia": "Adicionar foto ou arquivo", // Add photo or file
  "mobile.regionTitle": "Região do serviço", // Service region
  "mobile.regionGlobal": "Global (velaterm.com)", // Global (velaterm.com)
  "mobile.regionChina": "China continental (velaterm.cn)", // China Mainland (velaterm.cn)
  "mobile.regionGlobalShort": "Global", // Global
  "mobile.regionChinaShort": "CN", // CN
  "mobile.passwordlessPairingDetected": "Pareamento criptografado de ponta a ponta sem senha detectado", // Passwordless end-to-end encrypted pairing detected
  "mobile.generateKey": "Gerar chave Ed25519", // Generate Ed25519 key
  "mobile.importKeyFile": "Importar arquivo de chave", // Import key file
  "mobile.keyGenerated": "Novo par de chaves Ed25519 gerado. Adicione a chave pública ao servidor antes de conectar.", // Generated a new Ed25519 key pair...
  "mobile.keyImported": "Chave privada importada.", // Private key imported.
  "mobile.generatedPublicKeyHint": "Adicione esta chave pública em ~/.ssh/authorized_keys no servidor remoto:", // Add this public key...
  "mobile.copyPublicKey": "Copiar chave pública", // Copy public key
  "mobile.copyAuthorizedKeysCmd": "Copiar comando de configuração", // Copy setup command
  "mobile.publicKeyCopied": "Copiado para a área de transferência.", // Copied to clipboard.
  "mobile.otaReady": (version: string) => `Atualização v${version} pronta`, // Update vX is ready
  "mobile.otaApplyNow": "Reiniciar para aplicar", // Restart to apply
  "mobile.showSessions": "Mostrar lista de sessões", // Show session list
  "mobile.hideSessions": "Ocultar lista de sessões", // Hide session list
  "mobile.selectSessionHint": "Selecione uma sessão na lista para começar.", // Select a session from the list to begin.
  "mobile.needsAttention": "Requer atenção", // Needs attention
  "mobile.searchContent": "Pesquisar conversas", // Search conversations
  "mobile.searchContentShort": "Conteúdo", // Content
  "mobile.searchContentPlaceholder": "Pesquisar em todas as mensagens…", // Search across all session messages…
  "mobile.searchContentHint": "Digite palavras-chave para pesquisar no histórico de todas as sessões.", // Enter keywords...
  "mobile.searchScopeLive": "Sessões ativas", // Active sessions
  "mobile.searchScopeAll": "Todas as sessões", // All sessions
  "mobile.searchFailed": "A pesquisa está temporariamente indisponível. Tente novamente.", // Search is temporarily unavailable.
  "mobile.noMatches": "Nenhuma mensagem correspondente encontrada.", // No matching messages found.
  "mobile.themeSwitchLight": "Alternar para tema claro", // Switch to light theme
  "mobile.themeSwitchDark": "Alternar para tema escuro", // Switch to dark theme
  "mobile.themeSwitchSystem": "Seguir tema do sistema", // Follow system theme
  "mobile.findInTerminal": "Localizar no terminal", // Find in terminal
  "mobile.resetZoom": "Redefinir", // Reset
  "mobile.symbolsKey": "Símbolos", // Symbols
  "mobile.pasteKey": "Colar", // Paste
  "mobile.zoomIn": "Ampliar", // Zoom in
  "mobile.termFontSize": "Tamanho da fonte do terminal", // Terminal font size
  "mobile.termFontSmaller": "Diminuir tamanho da fonte do terminal", // Decrease terminal font size
  "mobile.termFontLarger": "Aumentar tamanho da fonte do terminal", // Increase terminal font size
  "mobile.termFontReset": "Redefinir", // Reset
  "mobile.askingTerminalBanner": "Aguardando sua confirmação no terminal.", // Waiting for your confirmation in the terminal.
  "mobile.askingSwitchTerminal": "Abrir terminal", // Open terminal
  "mobile.linkActions": "Ações do link", // Link actions
  "mobile.linkOpen": "Abrir", // Open
  "mobile.linkType": "Digitar", // Type

  "explorer.view": "Exibição",
  "explorer.new": "Novo",
  "explorer.more": "Mais ações",
  "explorer.editPath": "Editar caminho",
  "explorer.running": "Em andamento",
  "explorer.dropMove": "Mover para",
  "explorer.dropCopy": "Copiar para",
  "explorer.dropUpload": "Enviar para",
  "explorer.unavailable": "Esta pasta não está disponível.",
  "explorer.selectItem": (name: string) => `Selecionar ${name}`,
  "explorer.title": "Gerenciador de arquivos",
  "explorer.trash": "Lixeira do VelaTerm",
  "explorer.newTab": "Nova aba",
  "explorer.operations": "Tarefas de arquivos",
  "explorer.up": "Pasta superior",
  "explorer.address": "Local",
  "explorer.search": "Pesquisar nesta pasta e nas subpastas…",
  "explorer.favorites": "Favoritos",
  "explorer.favorite": "Adicionar pasta atual",
  "explorer.unfavorite": "Remover dos favoritos",
  "explorer.locations": "Locais",
  "explorer.home": "Pasta pessoal",
  "explorer.desktop": "Área de trabalho",
  "explorer.documents": "Documentos",
  "explorer.downloads": "Downloads",
  "explorer.pictures": "Imagens",
  "explorer.music": "Música",
  "explorer.videos": "Vídeos",
  "explorer.list": "Exibição em lista",
  "explorer.icons": "Exibição em ícones",
  "explorer.sort": "Ordenar por",
  "explorer.name": "Nome",
  "explorer.modified": "Modificado",
  "explorer.size": "Tamanho",
  "explorer.type": "Tipo",
  "explorer.ascending": "Ordem crescente",
  "explorer.descending": "Ordem decrescente",
  "explorer.link": "Link simbólico",
  "explorer.folder": "Pasta",
  "explorer.file": "Arquivo",
  "explorer.items": (n: number) => `${n.toLocaleString()} ${n === 1 ? "item" : "itens"}`,
  "explorer.selected": (n: number) => `${n.toLocaleString()} ${n === 1 ? "selecionado" : "selecionados"}`,
  "explorer.empty": "Esta pasta está vazia.",
  "explorer.noResults": "Nenhum arquivo correspondente.",
  "explorer.skipped": "Ignorados",
  "explorer.restore": "Restaurar",
  "explorer.purge": "Excluir permanentemente",
  "explorer.moveToTrash": "Mover para a lixeira",
  "explorer.move": "Mover",
  "explorer.compress": "Compactar em ZIP",
  "explorer.extract": "Extrair arquivo",
  "explorer.properties": "Propriedades",
  "explorer.created": "Criado",
  "explorer.permissions": "Permissões",
  "explorer.openSystem": "Abrir com o aplicativo padrão",
  "explorer.uploadFolder": "Enviar pasta",
  "explorer.queued": "Na fila",
  "explorer.completed": "Concluído",
  "explorer.noOperations": "Ainda não há tarefas de arquivos.",
  "explorer.conflict": "Se o item já existir",
  "explorer.conflict.error": "Informar conflito",
  "explorer.conflict.skip": "Ignorar",
  "explorer.conflict.keepBoth": "Manter ambos",
  "explorer.conflict.replace": "Substituir",
  "explorer.trashHint": "Os itens excluídos aqui ficam na lixeira do VelaTerm e podem ser restaurados para o local original.",
  "explorer.purgeHint": "Estes itens serão excluídos permanentemente. Esta ação não pode ser desfeita.",
  "explorer.replaceHint": "Ao substituir, o item existente é movido para a lixeira do VelaTerm. As pastas são substituídas por inteiro, sem mesclagem.",
  "explorer.incomplete": "Não foi possível ler alguns itens ou o limite de pesquisa foi atingido. Refine a pesquisa ou abra uma subpasta.",
  "explorer.previewLimit": "A prévia de mídia aceita arquivos de até 32 MB. Abra ou baixe o arquivo para visualizá-lo.",
  "explorer.clipboardEmpty": "Primeiro copie ou recorte arquivos no gerenciador de arquivos.",
  "explorer.folderConflict": "Já existe um arquivo com o nome da pasta de destino.",
  "explorer.sessions": "Sessões",
  "explorer.free": (size: string) => `${size} livres`,
  "explorer.gitColumn": "Git",
  "explorer.git.changed": "Contém alterações",
  "explorer.git.M": "Modificado",
  "explorer.git.A": "Adicionado",
  "explorer.git.D": "Excluído",
  "explorer.git.R": "Renomeado",
  "explorer.git.U": "Não rastreado",
  "explorer.git.C": "Em conflito",
  "explorer.ahead": (n: number) => (n === 1 ? "1 commit à frente" : `${n} commits à frente`),
  "explorer.behind": (n: number) => (n === 1 ? "1 commit atrás" : `${n} commits atrás`),
  "explorer.inspector": "Inspetor",
  "explorer.changes": "Alterações",
  "explorer.info": "Informações",
  "explorer.noSelection": "Nenhum item selecionado",
  "explorer.notRepository": "Este arquivo não está em um repositório Git.",
  "explorer.binaryChanges": "Este arquivo binário tem alterações não confirmadas.",
  "explorer.noChanges": "Nenhuma alteração não confirmada",
  "explorer.uncommitted": "Alterações não confirmadas",
  "explorer.diffTruncated": "Somente o início das alterações é exibido.",
  "explorer.viewOptions": "Opções de exibição",
  "explorer.clearSelection": "Limpar seleção",
  "explorer.columnsView": "Exibição em colunas",
  "explorer.dualPane": "Exibição em dois painéis",
  "explorer.paneLayout": "Layout dos painéis",
  "explorer.closePane": "Fechar painel",
  "explorer.expandPane": "Ampliar painel",
  "explorer.restorePanes": "Restaurar exibição dividida",
  "explorer.fkey.view": "Visualizar",
  "explorer.fkey.edit": "Editar",
  "explorer.fkey.switch": "Alternar painel",
  "explorer.openInTerminal": "Abrir a pasta atual no terminal",
  "explorer.link.button": "Vincular a um terminal",
  "explorer.link.none": "Nenhum terminal em execução",
  "explorer.link.unlink": "Desvincular terminal",
  "explorer.link.linked": (name: string) => `Vinculado a ${name}`,
  "explorer.link.follows": "Acompanha a pasta do terminal",
  "explorer.link.cdHere": "Mudar o terminal para esta pasta",
  "explorer.link.busy": "O terminal está executando um comando.",
  "explorer.link.unavailable": "Não é possível ler a pasta deste terminal neste sistema.",
  "explorer.activity": "Atividade",
  "explorer.changes.others": "Outras alterações",
  "explorer.changes.count": (n: number) => (n === 1 ? "1 arquivo alterado" : `${n.toLocaleString()} arquivos alterados`),
  "explorer.changes.openSession": "Abrir sessão",
  "explorer.changes.discardTitle": "Descartar alterações",
  "explorer.changes.discardHint": "Os arquivos selecionados voltam ao último estado confirmado e os arquivos novos são excluídos. Esta ação não pode ser desfeita.",
  "explorer.changes.notRepository": "Esta pasta não está em um repositório Git.",
  "explorer.search.names": "Nomes",
  "explorer.search.contents": "Conteúdo",
  "explorer.search.case": "Diferenciar maiúsculas e minúsculas",
  "explorer.search.word": "Palavra inteira",
  "explorer.search.regex": "Usar expressão regular",
  "explorer.search.kind": "Tipo",
  "explorer.search.anyKind": "Qualquer tipo",
  "explorer.search.code": "Código",
  "explorer.search.documents": "Documentos",
  "explorer.search.images": "Imagens",
  "explorer.search.media": "Áudio e vídeo",
  "explorer.search.archives": "Arquivos compactados",
  "explorer.search.anyTime": "Qualquer data",
  "explorer.search.today": "Hoje",
  "explorer.search.week": "Últimos 7 dias",
  "explorer.search.month": "Últimos 30 dias",
  "explorer.search.year": "Último ano",
  "explorer.search.skipDeps": "Ignorar pastas de dependências",
  "explorer.search.searching": "Pesquisando…",
  "explorer.search.summary": (m: number, f: number, s: string) => `${m.toLocaleString()} ${m === 1 ? "ocorrência" : "ocorrências"} em ${f.toLocaleString()} ${f === 1 ? "arquivo" : "arquivos"} · ${s} s`,
  "explorer.search.save": "Salvar pesquisa",
  "explorer.search.saved": "Pesquisas salvas",
  "explorer.search.remove": "Remover pesquisa salva",
  "explorer.search.matchCount": (n: number) => `${n.toLocaleString()} ${n === 1 ? "ocorrência" : "ocorrências"}`,
  "explorer.search.moreFiles": (n: number) => (n === 1 ? "Mais 1 arquivo não é exibido." : `Mais ${n.toLocaleString()} arquivos não são exibidos.`),

  "settings.setupWizard": "Assistente de configuração",
  "settings.setupWizardHint": "Reabrir a configuração guiada para tema, fontes e importação de projetos de agentes.",
  "settings.setupWizardOpen": "Abrir assistente",

  "onboarding.ariaLabel": "Assistente de configuração do VelaTerm",
  "onboarding.stepsAria": "Etapas da configuração",
  "onboarding.skip": "Pular",
  "onboarding.stepTheme": "Tema",
  "onboarding.stepTypography": "Tipografia",
  "onboarding.stepProjects": "Projetos",
  "onboarding.stepReady": "Pronto",
  "onboarding.themeTitle": "Boas-vindas ao VelaTerm",
  "onboarding.themeSubtitle": "Um espaço de trabalho focado para seus terminais e agentes de código com IA. Escolha um visual confortável para longas sessões.",
  "onboarding.colorMode": "Modo de cor",
  "onboarding.modeSystem": "Sistema",
  "onboarding.modeLight": "Claro",
  "onboarding.modeDark": "Escuro",
  "onboarding.themePalette": "Paleta de tema",
  "onboarding.accentColor": "Cor de destaque",
  "onboarding.typographyTitle": "Ajuste fontes e tamanhos",
  "onboarding.typographySubtitle": "Defina as fontes e os tamanhos de leitura na interface, no terminal e na visualização de conversa.",
  "onboarding.densityCompactDesc": "Texto, ícones e barras mais compactos para exibir mais conteúdo",
  "onboarding.densityRegularDesc": "Escala equilibrada para telas de desktop no dia a dia",
  "onboarding.densityComfyDesc": "Texto, ícones e controles maiores para leitura mais confortável",
  "onboarding.fontsHeading": "Fontes e tamanhos",
  "onboarding.uiFontHint": "Menus, barra lateral, abas e diálogos",
  "onboarding.monoFont": "Fonte de terminal e código",
  "onboarding.monoFontHint": "Saída do terminal, diffs e blocos de código",
  "onboarding.typographyFootnote": "Você pode ajustar separadamente as fontes da interface, do terminal e da conversa a qualquer momento nas Configurações.",
  "onboarding.projectsTitle": "Importe seus projetos de agentes",
  "onboarding.projectsSubtitle": "Traga repositórios em que você já trabalha com outros agentes de código com IA para não começar com a tela vazia.",
  "onboarding.importSessionsToggle": "Importar também conversas nativas dos agentes",
  "onboarding.importSessionsHint": "Retome conversas anteriores direto no VelaTerm sem perder o contexto.",
  "onboarding.sessionsScopeAria": "Conversas para importar por projeto",
  "onboarding.sessionsRecent10": "10 mais recentes por projeto",
  "onboarding.sessionsRecent5": "5 mais recentes por projeto",
  "onboarding.sessionsAll": "Todas as conversas",
  "onboarding.discoveredCount": ({ count }: { count: number }) =>
    count === 1 ? "1 projeto encontrado" : `${count} projetos encontrados`,
  "onboarding.addLocalFolder": "Adicionar pasta local…",
  "onboarding.searchProjects": "Filtrar projetos por nome, caminho ou agente",
  "onboarding.scanningProjects": "Verificando históricos locais de agentes…",
  "onboarding.noMatchingProjects": "Nenhum projeto encontrado corresponde ao filtro.",
  "onboarding.noDiscoveredProjects": "Nenhum histórico de projeto de agente foi encontrado nesta máquina. Adicione qualquer pasta local para começar.",
  "onboarding.alreadyImported": "Importado",
  "onboarding.projectSessionsBadge": ({ count }: { count: number }) =>
    count === 1 ? "1 sessão" : `${count} sessões`,
  "onboarding.latestSessionPreview": (title: string) => `Última: ${title}`,
  "onboarding.discoveryBoundaryNote": "A detecção automática verifica os históricos nativos de Claude Code, Codex, OpenCode, Kiro, Pi, OMP, ZCode e DeepSeek. Agentes sem índice local de workspace (como Antigravity, Cursor e Copilot) funcionam imediatamente em qualquer pasta adicionada.",
  "onboarding.readyTitle": "Seu espaço de trabalho está pronto",
  "onboarding.readySubtitle": "Tudo foi configurado e salvo. Escolha como deseja iniciar sua primeira sessão.",
  "onboarding.importSummaryWithSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `${projects} ${projects === 1 ? "projeto" : "projetos"} e ${sessions} ${sessions === 1 ? "conversa" : "conversas"} importados para a barra lateral.`,
  "onboarding.importSummaryProjectsOnly": ({ projects }: { projects: number }) =>
    `${projects} ${projects === 1 ? "projeto adicionado" : "projetos adicionados"} à barra lateral.`,
  "onboarding.detectedAgentsTitle": "Agentes de IA detectados",
  "onboarding.detectedAgentsCount": ({ count }: { count: number }) =>
    count === 1 ? "1 pronto" : `${count} prontos`,
  "onboarding.noAgentsDetected": "Nenhuma CLI de agente local foi detectada ainda.",
  "onboarding.agentsInstallHint": "Você pode instalar, atualizar ou configurar Antigravity, Claude Code, Codex e outros agentes a qualquer momento em Configurações → Agentes.",
  "onboarding.launchpadTitle": "Escolha por onde começar",
  "onboarding.actionResumeLatest": "Retomar última conversa importada",
  "onboarding.actionNewSession": "Iniciar uma nova sessão com IA",
  "onboarding.actionNewSessionDesc": "Escolha agente, modelo e instrução para começar agora mesmo",
  "onboarding.actionEnterWorkspace": "Entrar no espaço de trabalho",
  "onboarding.actionEnterWorkspaceDesc": "Explore barra lateral, terminais e painéis no seu ritmo",
  "onboarding.back": "Voltar",
  "onboarding.stepProgress": ({ current, total }: { current: number; total: number }) =>
    `Etapa ${current} de ${total}`,
  "onboarding.nextTypography": "Próximo: Tipografia",
  "onboarding.nextProjects": "Próximo: Importar projetos",
  "onboarding.importing": "Importando…",
  "onboarding.importAndContinue": ({ count }: { count: number }) =>
    count === 1 ? "Importar 1 projeto e continuar" : `Importar ${count} projetos e continuar`,
  "onboarding.importProjectsAndSessions": ({ projects, sessions }: { projects: number; sessions: number }) =>
    `Importar ${projects} ${projects === 1 ? "projeto" : "projetos"} · ${sessions} ${sessions === 1 ? "sessão" : "sessões"}`,
  "onboarding.agentFilterLabel": "Selecionar por agente de IA",
  "onboarding.agentFilterAll": "Todos",
  "onboarding.sessionsSelectedBadge": ({ selected, total }: { selected: number; total: number }) =>
    `${selected} / ${total} ${total === 1 ? "sessão" : "sessões"}`,
  "onboarding.sessionsDrawerTitle": ({ selected, total }: { selected: number; total: number }) =>
    `Sessões para importar (${selected} / ${total})`,
  "onboarding.selectAllSessions": "Selecionar tudo",
  "onboarding.clearSessions": "Limpar",
  "onboarding.noAgentsSelected": "Selecione pelo menos um agente de IA acima para visualizar os projetos e sessões correspondentes.",
  "onboarding.continueWithoutImport": "Continuar",
  "onboarding.finish": "Entrar no VelaTerm",
  "onboarding.previewAria": "Prévia ao vivo do espaço de trabalho",
  "onboarding.previewLabel": "Prévia ao vivo",
  "onboarding.previewSearch": "Pesquisar sessões e comandos…",
  "onboarding.previewProjectsHeading": "Projetos",
  "onboarding.previewSessionOne": "Corrigir middleware de auth",
  "onboarding.previewSessionTwo": "Revisar esquema da API",
  "onboarding.previewUserPrompt": "Resuma os testes com falha e proponha uma correção limpa.",
  "onboarding.previewAssistantReply": "Encontrei a causa na renovação do token. Todos os testes passam após o ajuste:",
  "onboarding.previewFootnote": "As alterações são aplicadas imediatamente no VelaTerm e permanecem sincronizadas entre janelas.",
  "scheduler.title": "Tarefas agendadas",
  "scheduler.subtitle": "Automatize comandos de shell e conversas de agentes de IA conforme o relógio local.",
  "scheduler.overview": "Visão geral",
  "scheduler.back": "Voltar",
  "scheduler.saving": "Salvando…",
  "scheduler.searchPlaceholder": "Filtrar tarefas agendadas…",
  "scheduler.filterKind": "Filtrar por tipo de tarefa",
  "scheduler.filterAll": "Todas",
  "scheduler.kindCommand": "Comando",
  "scheduler.kindCommandDesc": "Executa um comando ou script de shell em um projeto ou diretório e registra os logs.",
  "scheduler.kindAgent": "Agente IA",
  "scheduler.kindAgentDesc": "Executa um prompt com Antigravity, Claude, Codex ou qualquer agente compatível em uma conversa nativa.",
  "scheduler.newTask": "Nova tarefa agendada",
  "scheduler.editTask": "Editar tarefa agendada",
  "scheduler.newCommandTask": "Nova tarefa de comando",
  "scheduler.newAgentTask": "Nova tarefa de agente",
  "scheduler.emptyTitle": "Nenhuma tarefa agendada ainda",
  "scheduler.emptyDesc": "Crie uma tarefa de comando ou de agente de IA para executar por cron, intervalo ou data única.",
  "scheduler.noMatches": "Nenhuma tarefa correspondente",
  "scheduler.kpiTotal": "Total",
  "scheduler.kpiEnabled": "Ativas",
  "scheduler.kpiRunning": "Em execução",
  "scheduler.kpiFailed": "Erros recentes",
  "scheduler.tasksHeading": "Tarefas",
  "scheduler.recentRunsHeading": "Execuções recentes",
  "scheduler.configHeading": "Configuração",
  "scheduler.historyHeading": "Histórico de execuções",
  "scheduler.noRunsYet": "Esta tarefa ainda não foi executada.",
  "scheduler.taskNotFound": "Tarefa agendada não encontrada.",
  "scheduler.runNow": "Executar agora",
  "scheduler.cancelRun": "Cancelar execução",
  "scheduler.enable": "Ativar",
  "scheduler.disable": "Pausar",
  "scheduler.confirmDelete": "Confirmar exclusão",
  "scheduler.nextRun": "Próxima execução",
  "scheduler.lastRun": "Última execução",
  "scheduler.runCount": "Total de execuções",
  "scheduler.openSession": "Abrir sessão",
  "scheduler.showOutput": "Mostrar saída",
  "scheduler.hideOutput": "Ocultar saída",
  "scheduler.outputLabel": "Saída",
  "scheduler.sectionType": "Tipo de tarefa",
  "scheduler.sectionBasic": "Detalhes",
  "scheduler.sectionSchedule": "Agendamento",
  "scheduler.sectionCommand": "Configurações do comando",
  "scheduler.sectionAgent": "Configurações do agente",
  "scheduler.fieldName": "Nome",
  "scheduler.namePlaceholderCommand": "ex.: Verificação noturna de backup",
  "scheduler.namePlaceholderAgent": "ex.: Resumo diário de PRs",
  "scheduler.fieldDescription": "Descrição",
  "scheduler.descriptionPlaceholder": "Observações opcionais sobre o objetivo desta tarefa",
  "scheduler.fieldEnabled": "Ativar agendamento imediatamente",
  "scheduler.scheduleCron": "Cron",
  "scheduler.scheduleInterval": "Intervalo",
  "scheduler.scheduleOnce": "Única vez",
  "scheduler.preset5m": "A cada 5 min",
  "scheduler.presetHourly": "A cada hora",
  "scheduler.presetDaily9": "Diário 09:00",
  "scheduler.presetWeekdays9": "Dias úteis 09:00",
  "scheduler.presetWeeklyMon": "Segundas 09:00",
  "scheduler.fieldCronExpr": "Expressão Cron",
  "scheduler.cronHint": "Formato padrão de 5 campos: minuto hora dia mês dia-da-semana (horário local) ou @hourly / @daily / @weekly.",
  "scheduler.cronRequired": "Informe uma expressão cron de 5 campos.",
  "scheduler.nextRunsPreview": "Próximas execuções",
  "scheduler.fieldIntervalValue": "Executar a cada",
  "scheduler.fieldIntervalUnit": "Unidade",
  "scheduler.unitMinutes": "Minutos",
  "scheduler.unitHours": "Horas",
  "scheduler.unitDays": "Dias",
  "scheduler.fieldOnceAt": "Executar em",
  "scheduler.onceHint": "Executa uma vez na data e hora locais selecionadas e pausa automaticamente em seguida.",
  "scheduler.fieldMissedPolicy": "Se perder enquanto offline",
  "scheduler.missedPolicyHint": "Define o comportamento quando o computador dorme ou o VelaTerm estava fechado.",
  "scheduler.missedSkip": "Ignorar execuções perdidas",
  "scheduler.missedRunOnce": "Executar uma vez ao acordar ou iniciar",
  "scheduler.fieldProject": "Projeto",
  "scheduler.noProject": "Nenhum",
  "scheduler.fieldCwd": "Diretório de trabalho",
  "scheduler.cwdHint": "Deixe em branco para usar a pasta do projeto selecionado ou o diretório pessoal.",
  "scheduler.fieldCommand": "Comando de shell",
  "scheduler.commandPlaceholder": "echo \"Verificação concluída\"",
  "scheduler.fieldShell": "Shell",
  "scheduler.defaultShell": "Shell padrão",
  "scheduler.fieldTimeout": "Tempo limite (segundos)",
  "scheduler.fieldAgent": "Agente",
  "scheduler.selectAgent": "Selecione um agente",
  "scheduler.fieldSessionMode": "Modo de sessão",
  "scheduler.sessionModeHint": "Inicie uma nova conversa a cada execução ou reutilize a mesma sessão persistente.",
  "scheduler.sessionModeNew": "Nova sessão a cada execução",
  "scheduler.sessionModeReuse": "Reutilizar a mesma sessão",
  "scheduler.fieldTargetSession": "Sessão de destino",
  "scheduler.autoCreateSession": "Criar automaticamente na primeira execução",
  "scheduler.fieldPrompt": "Prompt",
  "scheduler.promptPlaceholder": "Descreva a tarefa que o agente deve executar quando acionado…",
  "scheduler.statusScheduled": "Agendada",
  "scheduler.statusPaused": "Pausada",
  "scheduler.status.running": "Em execução",
  "scheduler.status.success": "Concluída",
  "scheduler.status.error": "Falhou",
  "scheduler.status.cancelled": "Cancelada",
  "scheduler.status.timeout": "Tempo esgotado",
  "scheduler.trigger.schedule": "Agendamento",
  "scheduler.trigger.manual": "Manual",
  "scheduler.trigger.catchup": "Compensação",
  "scheduler.trigger.cli": "CLI",
  "scheduler.everySeconds": (n: number) => `A cada ${n} s`,
  "scheduler.everyMinutes": (n: number) => `A cada ${n} min`,
  "scheduler.everyHours": (n: number) => `A cada ${n} h`,
  "scheduler.everyDays": (n: number) => `A cada ${n} d`,
  "scheduler.errorNameRequired": "Informe o nome da tarefa.",
  "scheduler.errorIntervalInvalid": "Informe um intervalo positivo válido.",
  "scheduler.errorOnceInvalid": "Escolha uma data e hora válidas.",
  "scheduler.errorCommandRequired": "Informe um comando de shell.",
  "scheduler.errorAgentRequired": "Selecione um agente de IA.",
  "scheduler.errorPromptRequired": "Informe um prompt para o agente.",
  "tree.gitOpenPanel": "Abrir painel do Git",
  "tree.gitSwitchBranchMenu": "Alternar / Criar branch…",
  "tree.gitSwitchBranchTitle": "Alternar ou criar branch",
  "tree.gitCurrentBranch": (branch: string) => `Branch atual: ${branch}`,
  "tree.gitDetachedHead": "HEAD destacado",
  "tree.gitSwitchTab": "Alternar branch",
  "tree.gitCreateBranchTab": "Nova branch",
  "tree.gitTargetBranchLabel": "Branch de destino",
  "tree.gitNewBranchNameLabel": "Nome da branch",
  "tree.gitBaseBranchLabel": "Branch de origem",
  "tree.gitBranchCurrentTag": "Atual",
  "tree.gitBranchWorktreeTag": "Em worktree",
  "tree.gitNoOtherBranches": "Não há outras branches locais disponíveis para alternar.",
  "tree.gitSwitchConfirm": "Alternar branch",
  "tree.gitCreateBranchConfirm": "Criar e alternar",
  "tree.gitBranchExists": (branch: string) => `A branch "${branch}" já existe.`,
  "tree.gitBranchInOtherWorktree": (branch: string) => `A branch "${branch}" já está em uso em outro worktree.`,
  "tree.gitBranchDirtyError": "Alterações não confirmadas seriam sobrescritas ao alternar de branch. Faça commit ou descarte-as primeiro.",
  "tree.gitBranchInvalidName": "Informe um nome de branch válido.",
  "tree.gitBranchNotFound": "A branch selecionada não foi encontrada.",
  "tree.gitBranchSwitchFailed": "Não foi possível alternar de branch agora. Verifique alterações pendentes ou operações do Git em andamento e tente novamente.",
  "tree.gitFetchDone": "Atualizações mais recentes buscadas do repositório remoto.",
  "tree.gitPullDone": "Alterações mais recentes recebidas.",
  "tree.gitPushDone": "Commits enviados ao repositório remoto.",
  "tree.gitPullDiverged": "As branches local e remota divergiram. Abra o painel do Git para atualizar com rebase ou mesclagem.",
  "tree.gitPushRejected": "O repositório remoto contém commits mais recentes. Faça Pull primeiro e envie novamente.",
  "tree.gitNoRemote": "Nenhum repositório remoto ou branch de upstream está configurado.",
  "tree.gitSyncDirtyError": "Alterações não confirmadas impedem esta operação. Faça commit ou descarte-as primeiro no painel do Git.",
  "tree.gitSyncFailed": "Não foi possível concluir a sincronização. Verifique sua conexão de rede ou abra o painel do Git.",
  "settings.chatPromptSuggestions": "Sugestões de mensagens",
  "settings.chatPromptSuggestionsHint": "Mostra sugestões para sua próxima mensagem no Claude Code. As alterações na geração de sugestões entram em vigor na próxima vez que o Claude Code for iniciado.",
  "chat.promptSuggestionHint": "Tab para inserir",
  "plugins.uploadArchive": "Enviar arquivo…",
  "connect.passwordlessDetected": "Link de pareamento com criptografia de ponta a ponta sem senha detectado.",
  "remoteClose.title": (host: string) => `Desconectar de ${host}`,
  "remoteClose.activeSummary": (agents: number, terminals: number) => {
    const parts: string[] = [];
    if (agents > 0) parts.push(agents === 1 ? "1 sessão de agente ativa" : `${agents} sessões de agente ativas`);
    if (terminals > 0) parts.push(terminals === 1 ? "1 terminal em execução" : `${terminals} terminais em execução`);
    return parts.length > 0 ? `Há ${parts.join(" e ")} neste host.` : "Há sessões ativas em execução neste host.";
  },
  "remoteClose.body": "“Parar servidor” encerra o serviço remoto e todas as sessões ativas neste espaço de trabalho. “Manter em execução” fecha apenas esta janela e preserva suas sessões para a próxima conexão.",
  "remoteClose.rememberKeep": "Sempre manter este host em execução em segundo plano",
  "remoteClose.rememberKeepHint": "Na próxima vez que fechar esta janela, desconectar sem perguntar mantendo o servidor remoto ativo.",
  "remoteClose.stopServer": "Parar servidor",
  "remoteClose.keepRunning": "Manter em execução",
  "conn.sshServerStopped": "O servidor remoto parou (o host pode ter sido reiniciado).",
  "conn.restartServer": "Reiniciar servidor e reconectar",
};

export default ptBR;
