/**
 * MÓDULO: Modo Solver Automático Completo (Fases 1 a 5)
 * REFERÊNCIA NO PROGRAMA: Item de menu "Solver" — resolve automaticamente todas as 5 fases do jogo
 * em sequência, apresentando exatamente os mesmos elementos gráficos de cada fase.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Code2,
  FileDown,
  GitCompare,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Zap,
} from 'lucide-react';
import { solveWithBFS, solveWithDFSRecursive } from '../core/algorithms/search';
import { runSortingAlgorithm, verifyAuditOrder } from '../core/algorithms/sorting';
import {
  buildGraphFromScenario,
  createInitialGameState,
  PHASE2_INITIAL_EVIDENCES,
  SCENARIO_EXTENDED,
  SCENARIO_STANDARD,
} from '../core/data/scenarios';
import {
  canInsertIntoCustodyList,
  canMoveQueueToStack,
  computeCanonicalStateKey,
  isCustodyListComplete,
  TARGET_CUSTODY_SEQUENCE,
} from '../core/engine/gameRules';
import { generateFictitiousRecords, shuffleRecordsWithSeed } from '../core/prng';
import { AVLTree } from '../core/structures/AVLTree';
import { DoublyLinkedList } from '../core/structures/LinkedList';
import { Queue } from '../core/structures/Queue';
import { Stack } from '../core/structures/Stack';
import {
  AVLNodeSnapshot,
  AVLRotationEvent,
  EvidenceItem,
  GameState,
  PhaseId,
  SortAlgorithmName,
} from '../core/types';
import {
  AuditGraphSVG,
  AVLTreeSVG,
  SearchTreeSVG,
  SortingBarChart,
  TriageStructuresView,
} from './visualizers/SharedVisualizers';

interface SolverViewProps {
  seed: number;
  onSeedChange: (newSeed: number) => void;
  onPhaseSolved: (phase: PhaseId) => void;
  onOpenCode: (phase: PhaseId) => void;
  onExportPDF: () => void;
}

interface TriageStepFrame {
  description: string;
  queue: EvidenceItem[];
  stack: EvidenceItem[];
  archived: EvidenceItem[];
  list: EvidenceItem[];
  completed: boolean;
}

interface AVLStepFrame {
  description: string;
  insertedKey: string;
  snapshot: AVLNodeSnapshot | null;
  height: number;
  rotations: number;
  latestRotation: AVLRotationEvent | null;
  isValid: boolean;
}

/**
 * Gera os quadros reais da Fase 2 usando exatamente Queue, Stack, DoublyLinkedList e gameRules.ts.
 */
function buildPhase2SolverFrames(): TriageStepFrame[] {
  const queue = new Queue<EvidenceItem>();
  const stack = new Stack<EvidenceItem>();
  const list = new DoublyLinkedList<EvidenceItem>();
  const archived: EvidenceItem[] = [];

  PHASE2_INITIAL_EVIDENCES.forEach((ev) => queue.enqueue(ev));

  const frames: TriageStepFrame[] = [
    {
      description: 'Estado inicial: E1..E6 aguardando na Fila de entrada (FIFO).',
      queue: queue.toArray(),
      stack: stack.toArray(),
      archived: [...archived],
      list: list.traverse(),
      completed: false,
    },
  ];

  // Algoritmo de triagem automático guiado exclusivamente pelas funções de regra
  let safety = 0;
  while (!isCustodyListComplete(list, TARGET_CUSTODY_SEQUENCE) && safety < 20) {
    safety++;
    const stackTop = stack.peek();
    const queueFront = queue.front();

    // 1. Verifica se o topo da Pilha já é o próximo elo esperado na Lista
    if (stackTop && canInsertIntoCustodyList(stackTop, list, TARGET_CUSTODY_SEQUENCE).allowed) {
      const moved = stack.pop()!;
      list.insertAtEnd(moved);
      frames.push({
        description: `Topo da Pilha (${moved.id}) aceito na Lista Duplamente Ligada.`,
        queue: queue.toArray(),
        stack: stack.toArray(),
        archived: [...archived],
        list: list.traverse(),
        completed: isCustodyListComplete(list, TARGET_CUSTODY_SEQUENCE),
      });
      continue;
    }

    // 2. Verifica se a frente da Fila já é o próximo elo esperado na Lista
    if (queueFront && canInsertIntoCustodyList(queueFront, list, TARGET_CUSTODY_SEQUENCE).allowed) {
      const moved = queue.dequeue()!;
      list.insertAtEnd(moved);
      frames.push({
        description: `Frente da Fila (${moved.id}) inserida diretamente na Lista Duplamente Ligada.`,
        queue: queue.toArray(),
        stack: stack.toArray(),
        archived: [...archived],
        list: list.traverse(),
        completed: isCustodyListComplete(list, TARGET_CUSTODY_SEQUENCE),
      });
      continue;
    }

    // 3. Se a frente da Fila não pertence à trilha principal, arquiva como log auxiliar
    if (queueFront && !TARGET_CUSTODY_SEQUENCE.includes(queueFront.id)) {
      const item = queue.dequeue()!;
      archived.push(item);
      frames.push({
        description: `Item auxiliar ${item.id} (${item.label}) arquivado fora da trilha de custódia.`,
        queue: queue.toArray(),
        stack: stack.toArray(),
        archived: [...archived],
        list: list.traverse(),
        completed: false,
      });
      continue;
    }

    // 4. Caso contrário, reserva a frente da Fila na Pilha (LIFO)
    if (canMoveQueueToStack(queue, stack).allowed) {
      const item = queue.dequeue()!;
      stack.push(item);
      frames.push({
        description: `${item.id} reservado temporariamente no topo da Pilha (LIFO) para liberar o próximo da Fila.`,
        queue: queue.toArray(),
        stack: stack.toArray(),
        archived: [...archived],
        list: list.traverse(),
        completed: false,
      });
    }
  }

  return frames;
}

export const SolverView: React.FC<SolverViewProps> = ({
  seed,
  onSeedChange,
  onPhaseSolved,
  onOpenCode,
  onExportPDF,
}) => {
  const [sortAlg, setSortAlg] = useState<SortAlgorithmName>('merge');
  const [searchMode, setSearchMode] = useState<'BFS' | 'DFS'>('BFS');
  const [speedMs, setSpeedMs] = useState<number>(320);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Estado da linha do tempo unificada (fase atual 1..5 e passo dentro da fase)
  const [currentPhase, setCurrentPhase] = useState<PhaseId>(1);
  const [stepInPhase, setStepInPhase] = useState<number>(0);
  const [solvedSet, setSolvedSet] = useState<Set<PhaseId>>(() => new Set());

  // Computa os dados reais de todas as 5 fases usando os módulos oficiais do jogo
  const pipeline = useMemo(() => {
    // FASE 1: Ordenação
    const baseRecords = generateFictitiousRecords(10, seed);
    const shuffledRecords = shuffleRecordsWithSeed(baseRecords, seed + 17);
    const sortRes = runSortingAlgorithm(sortAlg, shuffledRecords, 'composta', true);
    const sortAudit = verifyAuditOrder(shuffledRecords, sortRes.sorted, 'composta');

    // FASE 2: Triagem (Fila, Pilha, Lista Duplamente Ligada)
    const triageFrames = buildPhase2SolverFrames();

    // FASE 3: Grafo (Cenário Padrão 8V / 11E)
    const graph3 = buildGraphFromScenario(SCENARIO_STANDARD);
    const init3 = createInitialGameState(SCENARIO_STANDARD);
    const search3 =
      searchMode === 'BFS'
        ? solveWithBFS(
            graph3,
            init3,
            SCENARIO_STANDARD.goalVertex,
            SCENARIO_STANDARD.requiredFinalClues
          )
        : solveWithDFSRecursive(
            graph3,
            init3,
            SCENARIO_STANDARD.goalVertex,
            SCENARIO_STANDARD.requiredFinalClues
          );

    // FASE 4: Árvore AVL populada com chaves canônicas reais + prova do enigma (C sem pista vs C com pista)
    const avlTree = new AVLTree<string>();
    const keysToInsert = Array.from(
      new Set([
        ...search3.statePath.map((st) => computeCanonicalStateKey(st)),
        'C|P:[]|D:[]',
        'C|P:[PISTA_SEQUENCIA]|D:[PORTA_OESTE]',
      ])
    );
    const avlFrames: AVLStepFrame[] = [];
    for (const k of keysToInsert) {
      const res = avlTree.insert(k, k);
      avlFrames.push({
        description: res.rotated
          ? `Inseriu "${k}" → Desbalanceamento corrigido por rotação ${avlTree.rotationEvents[avlTree.rotationEvents.length - 1]?.type}.`
          : `Inseriu chave canônica "${k}" na AVL (sem rotação necessária).`,
        insertedKey: k,
        snapshot: avlTree.createSnapshot(),
        height: avlTree.treeHeight(),
        rotations: avlTree.rotationCount,
        latestRotation:
          avlTree.rotationEvents.length > 0
            ? avlTree.rotationEvents[avlTree.rotationEvents.length - 1]
            : null,
        isValid: avlTree.isValidAVL(),
      });
    }
    // Último passo demonstra tentativa de estado duplicado barrada pela AVL
    const duplicateKey = keysToInsert[0];
    const dupCheck = avlTree.insert(duplicateKey, duplicateKey);
    avlFrames.push({
      description: `Tentativa de reinserir "${duplicateKey}": inserted=${dupCheck.inserted} (estado repetido bloqueado pela AVL!).`,
      insertedKey: duplicateKey,
      snapshot: avlTree.createSnapshot(),
      height: avlTree.treeHeight(),
      rotations: avlTree.rotationCount,
      latestRotation:
        avlTree.rotationEvents.length > 0
          ? avlTree.rotationEvents[avlTree.rotationEvents.length - 1]
          : null,
      isValid: avlTree.isValidAVL(),
    });

    // FASE 5: Auditoria Final (Cenário Estendido 10V / 15E + Árvore de Busca + Ordenação Final)
    const graph5 = buildGraphFromScenario(SCENARIO_EXTENDED);
    const init5 = createInitialGameState(SCENARIO_EXTENDED);
    const search5 =
      searchMode === 'BFS'
        ? solveWithBFS(
            graph5,
            init5,
            SCENARIO_EXTENDED.goalVertex,
            SCENARIO_EXTENDED.requiredFinalClues
          )
        : solveWithDFSRecursive(
            graph5,
            init5,
            SCENARIO_EXTENDED.goalVertex,
            SCENARIO_EXTENDED.requiredFinalClues
          );

    return {
      phase1: { sortRes, sortAudit, totalSteps: Math.max(1, sortRes.steps.length) },
      phase2: { frames: triageFrames, totalSteps: triageFrames.length },
      phase3: {
        graph: graph3,
        search: search3,
        totalSteps: Math.max(1, search3.statePath.length),
      },
      phase4: { frames: avlFrames, totalSteps: avlFrames.length },
      phase5: {
        graph: graph5,
        search: search5,
        totalSteps: Math.max(1, search5.searchTree.length),
      },
    };
  }, [seed, sortAlg, searchMode]);

  const getMaxStepForPhase = (p: PhaseId): number => {
    if (p === 1) return pipeline.phase1.totalSteps - 1;
    if (p === 2) return pipeline.phase2.totalSteps - 1;
    if (p === 3) return pipeline.phase3.totalSteps - 1;
    if (p === 4) return pipeline.phase4.totalSteps - 1;
    return pipeline.phase5.totalSteps - 1;
  };

  // Reinicia quando mudam seed ou estratégias
  const handleReset = () => {
    setIsRunning(false);
    setCurrentPhase(1);
    setStepInPhase(0);
    setSolvedSet(new Set());
  };

  useEffect(() => {
    handleReset();
  }, [seed, sortAlg, searchMode]);

  const markSolved = (p: PhaseId) => {
    setSolvedSet((prev) => {
      if (prev.has(p)) return prev;
      const next = new Set(prev);
      next.add(p);
      return next;
    });
    onPhaseSolved(p);
  };

  const advanceOneStep = () => {
    const maxStep = getMaxStepForPhase(currentPhase);
    if (stepInPhase < maxStep) {
      const nextStep = stepInPhase + 1;
      setStepInPhase(nextStep);
      if (nextStep === maxStep) {
        markSolved(currentPhase);
      }
    } else {
      markSolved(currentPhase);
      if (currentPhase < 5) {
        const nextPhase = (currentPhase + 1) as PhaseId;
        setCurrentPhase(nextPhase);
        setStepInPhase(0);
      } else {
        setIsRunning(false);
      }
    }
  };

  // Loop de execução automática contínua pelas 5 fases
  useEffect(() => {
    if (!isRunning) return;
    const maxStep = getMaxStepForPhase(currentPhase);
    if (currentPhase === 5 && stepInPhase >= maxStep) {
      markSolved(5);
      setIsRunning(false);
      return;
    }

    const timer = setTimeout(() => {
      advanceOneStep();
    }, speedMs);

    return () => clearTimeout(timer);
  });

  const handleSolveAllImmediately = () => {
    setIsRunning(false);
    setCurrentPhase(5);
    setStepInPhase(getMaxStepForPhase(5));
    ([1, 2, 3, 4, 5] as PhaseId[]).forEach((p) => markSolved(p));
  };

  // Determina o passo visível de cada fase (fases anteriores ficam no último passo concluído)
  const getEffectiveStep = (phase: PhaseId): number => {
    if (solvedSet.has(phase) && currentPhase !== phase) {
      return getMaxStepForPhase(phase);
    }
    if (currentPhase > phase) return getMaxStepForPhase(phase);
    if (currentPhase < phase) return 0;
    return Math.min(stepInPhase, getMaxStepForPhase(phase));
  };

  const p1StepIdx = getEffectiveStep(1);
  const p1Step = pipeline.phase1.sortRes.steps[p1StepIdx];

  const p2StepIdx = getEffectiveStep(2);
  const p2Frame = pipeline.phase2.frames[p2StepIdx];

  const p3StepIdx = getEffectiveStep(3);
  const p3State: GameState =
    pipeline.phase3.search.statePath[p3StepIdx] ?? createInitialGameState(SCENARIO_STANDARD);
  const p3PathSoFar = pipeline.phase3.search.path.slice(0, p3StepIdx + 1);

  const p4StepIdx = getEffectiveStep(4);
  const p4Frame = pipeline.phase4.frames[p4StepIdx];

  const p5StepIdx = getEffectiveStep(5);
  const p5VisibleTree = pipeline.phase5.search.searchTree.slice(0, p5StepIdx + 1);

  const allSolved = solvedSet.size === 5;

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Controles Globais do Solver */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <Bot className="w-4 h-4 text-sky-700" />
              <span className="font-semibold text-sky-700">Modo Solver Integrado</span>
              <span aria-hidden="true">·</span>
              <span>Resolução automática das Fases 1 a 5</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              Solver Completo: Demonstração Automática das 5 Fases
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Executa os algoritmos reais de ordenação, triagem, busca em grafo, balanceamento AVL e
              auditoria final passo a passo utilizando os mesmos gráficos do jogo manual.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => setIsRunning((r) => !r)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isRunning ? 'Pausar Solver' : 'Executar Tudo (Fases 1 → 5)'}</span>
            </button>

            <button
              onClick={advanceOneStep}
              disabled={isRunning || (currentPhase === 5 && stepInPhase >= getMaxStepForPhase(5))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg disabled:opacity-40 whitespace-nowrap"
            >
              <SkipForward className="w-4 h-4" />
              <span>Próximo Passo</span>
            </button>

            <button
              onClick={handleSolveAllImmediately}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
            >
              <Zap className="w-4 h-4" />
              <span>Resolver Tudo Agora</span>
            </button>

            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reiniciar</span>
            </button>
          </div>
        </div>

        {/* Configurações do Solver */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Semente Reproduzível (Seed)
            </label>
            <input
              type="number"
              value={seed}
              onChange={(e) => onSeedChange(Number(e.target.value) || 1)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ordenação (Fase 1)
            </label>
            <select
              value={sortAlg}
              onChange={(e) => setSortAlg(e.target.value as SortAlgorithmName)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="merge">Merge Sort — O(n log n)</option>
              <option value="quick">Quick Sort — O(n log n) médio</option>
              <option value="bubble">Bubble Sort — O(n²)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Busca no Grafo (Fases 3 e 5)
            </label>
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value as 'BFS' | 'DFS')}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="BFS">BFS — Busca em Largura (Fila)</option>
              <option value="DFS">DFS Recursiva — Busca em Profundidade</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Velocidade da Animação
            </label>
            <select
              value={speedMs}
              onChange={(e) => setSpeedMs(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value={650}>Lenta (didática)</option>
              <option value={320}>Normal</option>
              <option value={120}>Rápida</option>
            </select>
          </div>
        </div>

        {/* Barra de Progresso das 5 Fases */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
          {(
            [
              [1, 'Fase 1 · Ordenação'],
              [2, 'Fase 2 · Triagem'],
              [3, 'Fase 3 · Grafo'],
              [4, 'Fase 4 · AVL'],
              [5, 'Fase 5 · Auditoria'],
            ] as Array<[PhaseId, string]>
          ).map(([pid, label]) => {
            const isActive = currentPhase === pid;
            const isDone = solvedSet.has(pid);
            return (
              <button
                key={pid}
                onClick={() => {
                  setIsRunning(false);
                  setCurrentPhase(pid);
                  setStepInPhase(0);
                }}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between transition-colors ${
                  isActive
                    ? 'bg-sky-50 border-sky-400 text-sky-900'
                    : isDone
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="truncate">{label}</span>
                {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Veredito Final quando todas as 5 fases forem resolvidas */}
      {allSolved && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-emerald-950">
                Auditoria Completa Resolvida pelo Solver (5/5 Selos Desbloqueados!)
              </h2>
              <p className="text-xs text-emerald-900 mt-0.5">
                Todas as etapas de Verídia foram validadas sem intervenção manual, respeitando as
                mesmas regras do modo jogador.
              </p>
            </div>
          </div>
          <button
            onClick={onExportPDF}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors"
          >
            <FileDown className="w-4 h-4" />
            <span>Exportar Relatório Técnico (PDF)</span>
          </button>
        </div>
      )}

      {/* BLOCO FASE 1: Gráfico de Barras do Vetor */}
      <section
        className={`bg-white border rounded-xl p-5 space-y-4 ${
          currentPhase === 1 ? 'border-sky-400 ring-2 ring-sky-100' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">Fase 1</span>
              <span aria-hidden="true">·</span>
              <span>
                {solvedSet.has(1) ? 'Resolvida' : currentPhase === 1 ? 'Executando' : 'Aguardando'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Passo {p1StepIdx + 1}/{pipeline.phase1.totalSteps}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              01. O Arquivo Embaralhado — Chave Composta ({sortAlg.toUpperCase()} Sort)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {p1Step?.description ?? 'Aguardando início da ordenação.'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {pipeline.phase1.sortRes.comparisons} comp · {pipeline.phase1.sortRes.movements} mov
            </span>
            <button
              onClick={() => onOpenCode(1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Ver Código</span>
            </button>
          </div>
        </div>

        <SortingBarChart
          records={p1Step ? p1Step.arraySnapshot : []}
          comparedIndices={p1Step?.comparedIndices ?? null}
          swappedIndices={p1Step?.swappedIndices ?? null}
        />
      </section>

      {/* BLOCO FASE 2: Fila (FIFO), Pilha (LIFO) e Lista Duplamente Ligada */}
      <section
        className={`bg-white border rounded-xl p-5 space-y-4 ${
          currentPhase === 2 ? 'border-sky-400 ring-2 ring-sky-100' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">Fase 2</span>
              <span aria-hidden="true">·</span>
              <span>
                {solvedSet.has(2) ? 'Resolvida' : currentPhase === 2 ? 'Executando' : 'Aguardando'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Passo {p2StepIdx + 1}/{pipeline.phase2.totalSteps}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              02. A Central de Triagem — Fila, Pilha e Lista Duplamente Ligada
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">{p2Frame.description}</p>
          </div>
          <button
            onClick={() => onOpenCode(2)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Ver Código</span>
          </button>
        </div>

        <TriageStructuresView
          queueItems={p2Frame.queue}
          stackItems={p2Frame.stack}
          archivedItems={p2Frame.archived}
          listItems={p2Frame.list}
        />
      </section>

      {/* BLOCO FASE 3: Mapa SVG do Grafo de Verídia */}
      <section
        className={`bg-white border rounded-xl p-5 space-y-4 ${
          currentPhase === 3 ? 'border-sky-400 ring-2 ring-sky-100' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">Fase 3</span>
              <span aria-hidden="true">·</span>
              <span>
                {solvedSet.has(3) ? 'Resolvida' : currentPhase === 3 ? 'Executando' : 'Aguardando'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Passo {p3StepIdx + 1}/{pipeline.phase3.totalSteps}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              03. O Mapa das Seções — Travessia Automática ({pipeline.phase3.search.algorithm})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 font-mono">
              Rota percorrida: {p3PathSoFar.join(' → ')} · Pistas: [
              {p3State.collectedClues.join(', ') || 'nenhuma'}] · Energia restante:{' '}
              {p3State.energyRemaining}
            </p>
          </div>
          <button
            onClick={() => onOpenCode(3)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Ver Código</span>
          </button>
        </div>

        <AuditGraphSVG
          graph={pipeline.phase3.graph}
          scenario={SCENARIO_STANDARD}
          currentVertex={p3State.currentVertex}
          collectedClues={p3State.collectedClues}
          highlightedPath={p3PathSoFar}
        />
      </section>

      {/* BLOCO FASE 4: Árvore AVL + Evidência de Rotação */}
      <section
        className={`bg-white border rounded-xl p-5 space-y-4 ${
          currentPhase === 4 ? 'border-sky-400 ring-2 ring-sky-100' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">Fase 4</span>
              <span aria-hidden="true">·</span>
              <span>
                {solvedSet.has(4) ? 'Resolvida' : currentPhase === 4 ? 'Executando' : 'Aguardando'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Passo {p4StepIdx + 1}/{pipeline.phase4.totalSteps}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              04. O Cofre dos Estados — Indexação na Árvore AVL (h={p4Frame.height} · Rotações:{' '}
              {p4Frame.rotations})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">{p4Frame.description}</p>
          </div>
          <button
            onClick={() => onOpenCode(4)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Ver Código</span>
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 overflow-x-auto">
          <AVLTreeSVG snapshot={p4Frame.snapshot} highlightPath={[p4Frame.insertedKey]} />
        </div>

        {p4Frame.latestRotation && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 mb-2">
              <GitCompare className="w-4 h-4 text-amber-600" />
              <span>Última Rotação Executada: {p4Frame.latestRotation.type}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white border border-red-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-red-900 mb-1">Antes da Rotação</div>
                <AVLTreeSVG
                  snapshot={p4Frame.latestRotation.beforeSnapshot}
                  width={380}
                  height={210}
                />
              </div>
              <div className="bg-white border border-emerald-200 rounded-lg p-2.5">
                <div className="text-[11px] font-semibold text-emerald-900 mb-1">
                  Depois da Rotação
                </div>
                <AVLTreeSVG
                  snapshot={p4Frame.latestRotation.afterSnapshot}
                  width={380}
                  height={210}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* BLOCO FASE 5: Árvore de Busca do Cenário Estendido (10 Vértices) */}
      <section
        className={`bg-white border rounded-xl p-5 space-y-4 ${
          currentPhase === 5 ? 'border-sky-400 ring-2 ring-sky-100' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">Fase 5</span>
              <span aria-hidden="true">·</span>
              <span>
                {solvedSet.has(5) ? 'Resolvida' : currentPhase === 5 ? 'Executando' : 'Aguardando'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Nós na árvore: {p5VisibleTree.length}/{pipeline.phase5.totalSteps}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900">
              05. A Auditoria Final — Árvore de Busca Integrada (10 Vértices · 2 Pistas)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 font-mono">
              Solução ({pipeline.phase5.search.algorithm}):{' '}
              {pipeline.phase5.search.path.join(' → ')} · Explorados:{' '}
              {pipeline.phase5.search.statesExplored} · Podas AVL:{' '}
              {pipeline.phase5.search.duplicatesAvoided} · Custo:{' '}
              {pipeline.phase5.search.totalCost}
            </p>
          </div>
          <button
            onClick={() => onOpenCode(5)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Ver Código</span>
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 overflow-x-auto">
          <SearchTreeSVG nodes={p5VisibleTree} />
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs border border-sky-600 bg-white inline-block" />{' '}
            Estado explorado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs border border-red-600 bg-red-50 inline-block" />{' '}
            Estado repetido podado pela AVL
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-emerald-600 inline-block" /> Objetivo validado
          </span>
        </div>
      </section>
    </div>
  );
};
