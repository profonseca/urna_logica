/**
 * MÓDULO: Visualizadores Gráficos Compartilhados (Camada de Visualização)
 * REFERÊNCIA NO PROGRAMA: Utilizados tanto nas Fases manuais (1 a 5) quanto no modo Solver Automático Completo,
 * garantindo que os mesmos elementos gráficos representem o estado real dos algoritmos.
 */

import React from 'react';
import { Archive, ArrowLeftRight, ArrowRight } from 'lucide-react';
import { MapScenarioConfig } from '../../core/data/scenarios';
import { AuditGraph } from '../../core/structures/Graph';
import {
  AVLNodeSnapshot,
  EvidenceItem,
  SearchTreeNode,
  VotingRecord,
} from '../../core/types';

/**
 * 1. Gráfico de Barras do Vetor (Fase 1 & Solver Fase 1)
 */
export const SortingBarChart: React.FC<{
  records: VotingRecord[];
  comparedIndices?: [number, number] | null;
  swappedIndices?: [number, number] | null;
  errorIndex?: number | null;
}> = ({ records, comparedIndices = null, swappedIndices = null, errorIndex = null }) => {
  const getBarHeightPercent = (rec: VotingRecord) => {
    const z = parseInt(rec.zona, 10) || 1;
    const s = parseInt(rec.secao, 10) || 1;
    const score = z * 35 + s;
    return Math.min(96, Math.max(18, Math.round((score / 180) * 100)));
  };

  return (
    <div>
      <div className="h-52 bg-slate-50 border border-slate-200/80 rounded-lg p-4 flex items-end gap-2 overflow-x-auto">
        {records.map((rec, idx) => {
          const isCompared = comparedIndices?.[0] === idx || comparedIndices?.[1] === idx;
          const isSwapped = swappedIndices?.[0] === idx || swappedIndices?.[1] === idx;
          const isErrorPoint = errorIndex === idx;

          let barColor = 'bg-sky-600';
          if (isErrorPoint) barColor = 'bg-red-600';
          else if (isSwapped) barColor = 'bg-emerald-600';
          else if (isCompared) barColor = 'bg-amber-500';

          return (
            <div
              key={rec.id_registro}
              className="flex-1 min-w-[44px] h-full flex flex-col justify-end items-center gap-1"
            >
              <span className="text-[10px] font-mono tabular-nums text-slate-500">
                Z{rec.zona}·S{rec.secao}
              </span>
              <div
                className={`w-full rounded-t-md transition-transform duration-150 ${barColor}`}
                style={{ height: `${getBarHeightPercent(rec)}%` }}
                title={`${rec.id_registro} | Zona ${rec.zona} | Seção ${rec.secao} | ${rec.timestamp}`}
              />
              <span className="text-[10px] font-mono text-slate-700 truncate max-w-full">
                {rec.id_registro.replace('VR-', '')}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-sky-600 inline-block" /> Registro em repouso
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-amber-500 inline-block" /> Em comparação
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-emerald-600 inline-block" /> Movimentado / Trocado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-red-600 inline-block" /> Primeiro erro detectado
        </span>
      </div>
    </div>
  );
};

/**
 * 2. Visualizador das Estruturas Lineares: Fila (FIFO), Pilha (LIFO), Arquivo e Lista Duplamente Ligada (Fase 2 & Solver Fase 2)
 */
export const TriageStructuresView: React.FC<{
  queueItems: EvidenceItem[];
  stackItems: EvidenceItem[];
  archivedItems: EvidenceItem[];
  listItems: EvidenceItem[];
}> = ({ queueItems, stackItems, archivedItems, listItems }) => {
  const headId = listItems[0]?.id ?? 'null';
  const tailId = listItems[listItems.length - 1]?.id ?? 'null';

  return (
    <div className="space-y-4">
      {/* 1. FILA (FIFO) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              1. Fila de Entrada (FIFO — First In, First Out)
            </h3>
            <p className="text-xs text-slate-500">
              Apenas o primeiro item à esquerda (Frente) pode ser consultado ou removido.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">Tamanho: {queueItems.length}</span>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3.5 flex items-center gap-2 overflow-x-auto min-h-[78px]">
          {queueItems.length === 0 ? (
            <span className="text-xs text-slate-400 italic">Fila vazia (Empty)</span>
          ) : (
            queueItems.map((item, idx) => (
              <React.Fragment key={item.id}>
                <div
                  className={`shrink-0 px-3 py-2 rounded-lg border text-xs ${
                    idx === 0
                      ? 'bg-sky-700 text-white border-sky-800 shadow-xs'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  <div className="font-mono font-bold">
                    {item.id} {idx === 0 && '· FRENTE'}
                  </div>
                  <div className={`text-[11px] ${idx === 0 ? 'text-sky-100' : 'text-slate-500'}`}>
                    {item.label}
                  </div>
                </div>
                {idx < queueItems.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </React.Fragment>
            ))
          )}
        </div>
      </div>

      {/* 2. PILHA (LIFO) + ARQUIVO AUXILIAR */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">2. Pilha de Reserva (LIFO)</h3>
              <p className="text-xs text-slate-500">Último a entrar sai primeiro.</p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Topo: {stackItems[stackItems.length - 1]?.id ?? 'Vazio'}
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 min-h-[120px] flex flex-col-reverse gap-2 justify-start">
            {stackItems.length === 0 ? (
              <span className="text-xs text-slate-400 italic m-auto">Pilha vazia</span>
            ) : (
              stackItems.map((item, idx) => {
                const isTop = idx === stackItems.length - 1;
                return (
                  <div
                    key={item.id}
                    className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between ${
                      isTop
                        ? 'bg-amber-50 border-amber-300 text-amber-950 font-semibold'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <span className="font-mono">
                      {item.id} · {item.label}
                    </span>
                    {isTop && <span className="text-[10px] font-mono text-amber-800">TOPO</span>}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Itens Auxiliares Arquivados
              </h3>
              <p className="text-xs text-slate-500">Logs técnicos fora da trilha principal.</p>
            </div>
            <Archive className="w-4 h-4 text-slate-400" />
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 min-h-[120px] space-y-2">
            {archivedItems.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                Nenhum item auxiliar arquivado (E3 e E5 são auxiliares).
              </p>
            ) : (
              archivedItems.map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-600 flex justify-between"
                >
                  <span className="font-mono font-semibold">{item.id}</span>
                  <span>{item.label}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. LISTA DUPLAMENTE LIGADA */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              3. Lista Duplamente Ligada de Custódia (Meta: E2 → E4 → E1 → E6)
            </h3>
            <p className="text-xs text-slate-500">
              Ponteiros bidirecionais prev e next com acesso O(1) nas extremidades.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600">
            head: {headId} · tail: {tailId}
          </span>
        </div>

        <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3.5 flex items-center gap-2 overflow-x-auto min-h-[86px]">
          {listItems.length === 0 ? (
            <span className="text-xs text-slate-400 italic">
              Lista vazia (head = null, tail = null)
            </span>
          ) : (
            listItems.map((item, idx) => (
              <React.Fragment key={item.id}>
                <div className="shrink-0 bg-emerald-700 text-white px-3.5 py-2 rounded-lg border border-emerald-800 text-xs">
                  <div className="font-mono font-bold">
                    {item.id}
                    {idx === 0 ? ' [HEAD]' : ''}
                    {idx === listItems.length - 1 ? ' [TAIL]' : ''}
                  </div>
                  <div className="text-[11px] text-emerald-100">{item.label}</div>
                </div>
                {idx < listItems.length - 1 && (
                  <ArrowLeftRight className="w-4 h-4 text-emerald-700 shrink-0" />
                )}
              </React.Fragment>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * 3. Mapa SVG Interativo do Grafo de Verídia (Fase 3 & Solver Fase 3)
 */
export const AuditGraphSVG: React.FC<{
  graph: AuditGraph;
  scenario: MapScenarioConfig;
  currentVertex: string;
  collectedClues: string[];
  highlightedPath?: string[];
  reachableNeighbors?: string[];
  onVertexClick?: (vertexId: string) => void;
}> = ({
  graph,
  scenario,
  currentVertex,
  collectedClues,
  highlightedPath = [],
  reachableNeighbors = [],
  onVertexClick,
}) => {
  const edges = graph.getUniqueEdges();

  const isEdgeInPath = (from: string, to: string) => {
    for (let i = 0; i < highlightedPath.length - 1; i++) {
      const a = highlightedPath[i];
      const b = highlightedPath[i + 1];
      if ((a === from && b === to) || (a === to && b === from)) return true;
    }
    return false;
  };

  return (
    <div className="bg-slate-50 border border-slate-200/80 rounded-lg overflow-hidden">
      <svg viewBox="0 0 800 410" className="w-full h-auto select-none">
        <defs>
          <marker
            id="shared-arrow-dir"
            viewBox="0 0 10 10"
            refX="22"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
          </marker>
        </defs>

        {edges.map((edge, idx) => {
          const vFrom = graph.getVertex(edge.from)!;
          const vTo = graph.getVertex(edge.to)!;
          const midX = (vFrom.x + vTo.x) / 2;
          const midY = (vFrom.y + vTo.y) / 2;
          const isLocked = edge.requiredClue && !collectedClues.includes(edge.requiredClue);
          const inPath = isEdgeInPath(edge.from, edge.to);

          return (
            <g key={idx}>
              <line
                x1={vFrom.x}
                y1={vFrom.y}
                x2={vTo.x}
                y2={vTo.y}
                stroke={inPath ? '#059669' : isLocked ? '#dc2626' : '#cbd5e1'}
                strokeWidth={inPath ? 4 : 2.5}
                strokeDasharray={isLocked || !edge.bidirectional ? '6 4' : undefined}
                markerEnd={!edge.bidirectional ? 'url(#shared-arrow-dir)' : undefined}
              />
              <rect
                x={midX - 18}
                y={midY - 10}
                width={36}
                height={20}
                rx={6}
                fill="#ffffff"
                stroke={isLocked ? '#fca5a5' : '#e2e8f0'}
              />
              <text
                x={midX}
                y={midY + 4}
                textAnchor="middle"
                className="text-[10px] font-mono fill-slate-700 font-semibold"
              >
                {isLocked ? `🔒${edge.cost}` : `${edge.cost}⚡`}
              </text>
            </g>
          );
        })}

        {scenario.vertices.map((v) => {
          const isCurrent = currentVertex === v.id;
          const isReachable = reachableNeighbors.includes(v.id);
          const inPath = highlightedPath.includes(v.id);
          const isGoal = v.id === scenario.goalVertex;

          let fill = '#ffffff';
          let stroke = '#94a3b8';
          let textFill = '#0f172a';

          if (isCurrent) {
            fill = '#0369a1';
            stroke = '#0c4a6e';
            textFill = '#ffffff';
          } else if (isGoal) {
            fill = '#ecfdf5';
            stroke = '#059669';
          } else if (isReachable) {
            fill = '#e0f2fe';
            stroke = '#0284c7';
          } else if (inPath) {
            fill = '#f0fdf4';
            stroke = '#16a34a';
          }

          return (
            <g
              key={v.id}
              onClick={() => onVertexClick?.(v.id)}
              className={onVertexClick ? 'cursor-pointer' : undefined}
            >
              {isReachable && !isCurrent && (
                <circle
                  cx={v.x}
                  cy={v.y}
                  r={30}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
              )}
              <circle
                cx={v.x}
                cy={v.y}
                r={24}
                fill={fill}
                stroke={stroke}
                strokeWidth={isCurrent || inPath ? 3 : 2}
              />
              <text
                x={v.x}
                y={v.y + 5}
                textAnchor="middle"
                fill={textFill}
                className="text-sm font-bold font-mono"
              >
                {v.id}
              </text>
              <text
                x={v.x}
                y={v.y + 40}
                textAnchor="middle"
                className="text-[11px] font-semibold fill-slate-800"
              >
                {v.name}
              </text>
              {v.clueGranted && (
                <text
                  x={v.x}
                  y={v.y - 31}
                  textAnchor="middle"
                  className="text-[10px] font-mono font-semibold fill-amber-700"
                >
                  🔑 {v.clueGranted.replace('PISTA_', '')}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

/**
 * 4. Visualizador SVG da Árvore AVL (Fase 4 & Solver Fase 4)
 */
export const AVLTreeSVG: React.FC<{
  snapshot: AVLNodeSnapshot | null;
  highlightPath?: string[];
  width?: number;
  height?: number;
}> = ({ snapshot, highlightPath = [], width = 760, height = 300 }) => {
  if (!snapshot) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400 italic">
        Árvore AVL vazia (root = null)
      </div>
    );
  }

  interface PositionedNode {
    node: AVLNodeSnapshot;
    x: number;
    y: number;
    parentX?: number;
    parentY?: number;
  }

  const placed: PositionedNode[] = [];
  const walk = (
    n: AVLNodeSnapshot | null,
    depth: number,
    xMin: number,
    xMax: number,
    px?: number,
    py?: number
  ) => {
    if (!n) return;
    const x = (xMin + xMax) / 2;
    const y = 36 + depth * 64;
    placed.push({ node: n, x, y, parentX: px, parentY: py });
    walk(n.left, depth + 1, xMin, x, x, y);
    walk(n.right, depth + 1, x, xMax, x, y);
  };

  walk(snapshot, 0, 20, width - 20);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
      {placed.map((p, idx) =>
        p.parentX !== undefined && p.parentY !== undefined ? (
          <line
            key={`edge-${idx}`}
            x1={p.parentX}
            y1={p.parentY}
            x2={p.x}
            y2={p.y}
            stroke="#cbd5e1"
            strokeWidth={2}
          />
        ) : null
      )}

      {placed.map((p, idx) => {
        const isHighlighted = highlightPath.includes(p.node.key);
        const unbalanced = Math.abs(p.node.balanceFactor) > 1;
        return (
          <g key={`node-${idx}`}>
            <rect
              x={p.x - 48}
              y={p.y - 18}
              width={96}
              height={36}
              rx={8}
              fill={unbalanced ? '#fef2f2' : isHighlighted ? '#e0f2fe' : '#ffffff'}
              stroke={unbalanced ? '#dc2626' : isHighlighted ? '#0284c7' : '#64748b'}
              strokeWidth={isHighlighted || unbalanced ? 2.5 : 1.5}
            />
            <text
              x={p.x}
              y={p.y - 2}
              textAnchor="middle"
              className="text-[11px] font-mono font-bold fill-slate-900"
            >
              {p.node.key.length > 14 ? `${p.node.key.slice(0, 12)}…` : p.node.key}
            </text>
            <text
              x={p.x}
              y={p.y + 12}
              textAnchor="middle"
              className="text-[9.5px] font-mono fill-slate-500"
            >
              h={p.node.height} · BF=
              {p.node.balanceFactor >= 0 ? `+${p.node.balanceFactor}` : p.node.balanceFactor}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/**
 * 5. Visualizador SVG da Árvore de Busca do Espaço de Estados (Fase 5 & Solver Fase 5)
 */
export const SearchTreeSVG: React.FC<{ nodes: SearchTreeNode[] }> = ({ nodes }) => {
  if (nodes.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-slate-400 italic">
        Execute o Solver para visualizar a Árvore de Busca construída.
      </div>
    );
  }

  const visibleNodes = nodes.slice(0, 36);
  const levels = new Map<number, SearchTreeNode[]>();
  for (const n of visibleNodes) {
    const arr = levels.get(n.depth) ?? [];
    arr.push(n);
    levels.set(n.depth, arr);
  }

  const maxDepth = Math.max(...Array.from(levels.keys()), 1);
  const width = 800;
  const height = Math.max(280, (maxDepth + 1) * 70 + 30);

  const coords = new Map<string, { x: number; y: number; node: SearchTreeNode }>();
  for (const [depth, levelNodes] of levels.entries()) {
    const count = levelNodes.length;
    levelNodes.forEach((n, idx) => {
      const x = ((idx + 1) / (count + 1)) * (width - 60) + 30;
      const y = 35 + depth * 68;
      coords.set(n.stateKey, { x, y, node: n });
    });
  }

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
      {visibleNodes.map((n, idx) => {
        if (!n.parentKey) return null;
        const parent = coords.get(n.parentKey);
        const child = coords.get(n.stateKey);
        if (!parent || !child) return null;
        return (
          <line
            key={`link-${idx}`}
            x1={parent.x}
            y1={parent.y}
            x2={child.x}
            y2={child.y}
            stroke={n.isPrunedDuplicate ? '#fca5a5' : n.isGoal ? '#059669' : '#cbd5e1'}
            strokeWidth={n.isGoal ? 2.5 : 1.5}
            strokeDasharray={n.isPrunedDuplicate ? '4 3' : undefined}
          />
        );
      })}

      {visibleNodes.map((n, idx) => {
        const pos = coords.get(n.stateKey);
        if (!pos) return null;
        const fill = n.isGoal ? '#059669' : n.isPrunedDuplicate ? '#fef2f2' : '#ffffff';
        const stroke = n.isGoal ? '#065f46' : n.isPrunedDuplicate ? '#dc2626' : '#0284c7';
        const textFill = n.isGoal ? '#ffffff' : '#0f172a';

        return (
          <g key={`tree-node-${idx}`}>
            <rect
              x={pos.x - 28}
              y={pos.y - 14}
              width={56}
              height={28}
              rx={6}
              fill={fill}
              stroke={stroke}
              strokeWidth={n.isGoal ? 2.5 : 1.5}
            />
            <text
              x={pos.x}
              y={pos.y + 3}
              textAnchor="middle"
              fill={textFill}
              className="text-[11px] font-mono font-bold"
            >
              {n.vertexId}({n.cluesCount}p)
            </text>
            <title>{`${n.actionLabel} | Custo: ${n.cost} | Chave: ${n.stateKey}`}</title>
          </g>
        );
      })}
    </svg>
  );
};
