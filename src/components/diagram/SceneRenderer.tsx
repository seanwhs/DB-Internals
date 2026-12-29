import { useEffect, useMemo, useRef, useState } from 'react';
import type { Callout, NodeState, SceneEdge, SceneNode, SceneSpec, SceneToken } from '../../data/types';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { cn } from '../../lib/utils';

/**
 * Pure SVG SceneSpec renderer. Elements are keyed by stable ids and glide
 * between coordinates via CSS transitions on transform/opacity only.
 * Includes mouse/wheel pan + zoom with reset, and collapses to instant
 * state swaps under prefers-reduced-motion.
 */

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;
const STEP = 1.25;

interface View {
  k: number;
  x: number;
  y: number;
}

const STATE_COLOR: Record<NodeState, string> = {
  idle: 'var(--c-line)',
  active: 'var(--c-accent)',
  mutated: 'var(--c-good)',
  locked: 'var(--c-warn)',
  conflict: 'var(--c-warn)',
  dead: 'var(--c-danger)',
  hit: 'var(--c-good)',
  spill: 'var(--c-ghost)',
};

function stateStroke(state: NodeState | undefined): string {
  return state ? STATE_COLOR[state] : 'var(--c-line)';
}

function stateDash(state: NodeState | undefined): string | undefined {
  if (state === 'spill' || state === 'dead') return '5 3';
  return undefined;
}

function stateFillOpacity(state: NodeState | undefined): number {
  if (!state || state === 'idle') return 0;
  return state === 'conflict' || state === 'dead' ? 0.16 : 0.08;
}

const MARKERS = [
  { id: 'm-accent', color: 'var(--c-accent)' },
  { id: 'm-muted', color: 'var(--c-muted)' },
  { id: 'm-warn', color: 'var(--c-warn)' },
  { id: 'm-danger', color: 'var(--c-danger)' },
  { id: 'm-good', color: 'var(--c-good)' },
  { id: 'm-ghost', color: 'var(--c-ghost)' },
] as const;

interface EdgeVisual {
  stroke: string;
  dash?: string;
  width: number;
  marker: string;
  opacity: number;
}

function edgeVisual(e: SceneEdge): EdgeVisual {
  if (e.state === 'dashed') {
    return { stroke: 'var(--c-ghost)', dash: '4 3', width: 1.5, marker: 'm-ghost', opacity: 0.9 };
  }
  switch (e.kind) {
    case 'wait-for':
      return {
        stroke: e.state === 'conflict' ? 'var(--c-danger)' : 'var(--c-warn)',
        width: 2,
        marker: e.state === 'conflict' ? 'm-danger' : 'm-warn',
        opacity: 1,
      };
    case 'spill':
      return { stroke: 'var(--c-ghost)', dash: '6 4', width: 2, marker: 'm-ghost', opacity: e.state ? 1 : 0.5 };
    case 'wal-append':
      return { stroke: 'var(--c-accent)', width: 2, marker: 'm-accent', opacity: 1 };
    case 'sibling':
      return {
        stroke: 'var(--c-good)',
        dash: '2 3',
        width: e.state === 'active' ? 2 : 1.5,
        marker: 'm-good',
        opacity: 1,
      };
    case 'fk':
      return { stroke: 'var(--c-muted)', dash: '4 4', width: 1.5, marker: 'm-muted', opacity: 1 };
    case 'pointer':
    default:
      return e.state === 'conflict'
        ? { stroke: 'var(--c-warn)', width: 2, marker: 'm-warn', opacity: 1 }
        : e.state === 'active'
          ? { stroke: 'var(--c-accent)', width: 2, marker: 'm-accent', opacity: 1 }
          : { stroke: 'var(--c-muted)', width: 1.5, marker: 'm-muted', opacity: 0.8 };
  }
}

interface Anchors {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx: number;
  my: number;
}

/** Rect-border anchors + midpoint for an edge between two nodes (pure math). */
function edgeAnchors(from: SceneNode, to: SceneNode): Anchors {
  const ax = from.x + from.width / 2;
  const ay = from.y + from.height / 2;
  const bx = to.x + to.width / 2;
  const by = to.y + to.height / 2;
  const dx = bx - ax;
  const dy = by - ay;

  const exit = (n: SceneNode, cx: number, cy: number, ex: number, ey: number): [number, number] => {
    const tx = ex > 0 ? (n.x + n.width - cx) / ex : ex < 0 ? (n.x - cx) / ex : Number.POSITIVE_INFINITY;
    const ty = ey > 0 ? (n.y + n.height - cy) / ey : ey < 0 ? (n.y - cy) / ey : Number.POSITIVE_INFINITY;
    const t = Math.min(tx, ty);
    if (!Number.isFinite(t)) return [cx, cy];
    return [cx + ex * t, cy + ey * t];
  };

  const [x1, y1] = exit(from, ax, ay, dx, dy);
  const [x2, y2] = exit(to, bx, by, -dx, -dy);
  return { x1, y1, x2, y2, mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
}

/** Deterministic cell grid: wide short nodes → 4 columns, tall nodes → 2, else 1. */
function gridCols(n: SceneNode): number {
  if (n.height <= 80 && n.width >= 600) return 4;
  return n.height >= 100 ? 2 : 1;
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (candidate.length <= maxChars) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 6);
}

const CALLOUT_TONE: Record<Callout['tone'], { stroke: string; dot: string }> = {
  info: { stroke: 'var(--c-accent)', dot: 'var(--c-accent)' },
  warn: { stroke: 'var(--c-warn)', dot: 'var(--c-warn)' },
  error: { stroke: 'var(--c-danger)', dot: 'var(--c-danger)' },
  ok: { stroke: 'var(--c-good)', dot: 'var(--c-good)' },
};

const MONO = { fontFamily: 'var(--font-mono)' } as const;

function EdgeView({ edge, nodesById }: { edge: SceneEdge; nodesById: Map<string, SceneNode> }) {
  const from = nodesById.get(edge.from);
  const to = nodesById.get(edge.to);
  if (!from || !to) return null;
  const a = edgeAnchors(from, to);
  const v = edgeVisual(edge);
  return (
    <g className="scene-edge">
      <line
        x1={a.x1}
        y1={a.y1}
        x2={a.x2}
        y2={a.y2}
        stroke={v.stroke}
        strokeWidth={v.width}
        strokeDasharray={v.dash}
        markerEnd={`url(#${v.marker})`}
        opacity={v.opacity}
      />
      {edge.label ? (
        <text
          x={a.mx}
          y={a.my - 4}
          textAnchor="middle"
          fontSize={9.5}
          fill="var(--c-muted)"
          stroke="var(--c-canvas)"
          strokeWidth={3}
          paintOrder="stroke"
          style={MONO}
        >
          {edge.label}
        </text>
      ) : null}
    </g>
  );
}

function NodeGlyph({ node }: { node: SceneNode }) {
  switch (node.kind) {
    case 'disk':
      return (
        <g>
          <ellipse cx={node.width / 2} cy={9} rx={node.width / 2 - 10} ry={6} fill="var(--c-surface)" stroke={stateStroke(node.state)} strokeWidth={1.5} />
          <path
            d={`M10 9 v${node.height - 18} M${node.width - 10} 9 v${node.height - 18}`}
            stroke={stateStroke(node.state)}
            strokeWidth={1.5}
            fill="none"
          />
        </g>
      );
    case 'lock':
      return (
        <g transform={`translate(${node.width / 2 - 8}, ${node.height / 2 - 4})`}>
          <path d="M3 7 V5 a5 5 0 0 1 10 0 v2" fill="none" stroke="var(--c-ink)" strokeWidth={1.6} />
          <rect x={0} y={7} width={16} height={11} rx={2.5} fill={stateStroke(node.state)} opacity={0.85} />
        </g>
      );
    default:
      return null;
  }
}

function NodeView({ node }: { node: SceneNode }) {
  const cols = gridCols(node);
  const cells = node.cells ?? [];
  const cellH = 18;
  const gap = 4;
  const pad = 10;
  const rows = cells.length > 0 ? Math.ceil(cells.length / cols) : 0;
  const gridH = rows > 0 ? rows * cellH + (rows - 1) * gap : 0;
  const gridTop = gridH > 0 ? (node.height - 30 - gridH >= 8 ? node.height - 8 - gridH : 30) : 0;
  const gridW = node.width - pad * 2;
  const cellW = cols > 1 ? (gridW - (cols - 1) * gap) / cols : gridW;
  const stroke = stateStroke(node.state);
  const dash = stateDash(node.state);

  return (
    <g className="scene-node" style={{ transform: `translate(${node.x}px, ${node.y}px)` }}>
      <title>{[node.label, node.sublabel].filter(Boolean).join(' — ')}</title>
      <rect
        width={node.width}
        height={node.height}
        rx={node.kind === 'txn' ? 16 : 10}
        fill="var(--c-surface)"
        stroke={stroke}
        strokeWidth={node.state && node.state !== 'idle' ? 2 : 1.5}
        strokeDasharray={dash}
        fillOpacity={1}
      />
      <rect
        width={node.width}
        height={node.height}
        rx={node.kind === 'txn' ? 16 : 10}
        fill={stroke}
        fillOpacity={stateFillOpacity(node.state)}
      />
      {node.kind === 'index-node' ? (
        <rect x={0} y={8} width={4} height={node.height - 16} rx={2} fill="var(--c-accent)" opacity={0.85} />
      ) : null}
      <NodeGlyph node={node} />
      <text x={pad + (node.kind === 'index-node' ? 6 : 0)} y={18} fontSize={11.5} fontWeight={600} fill="var(--c-ink)">
        {node.label}
      </text>
      {node.sublabel ? (
        <text
          x={pad + (node.kind === 'index-node' ? 6 : 0)}
          y={node.height <= 60 ? 30 : 31}
          fontSize={9.5}
          fill="var(--c-muted)"
          style={MONO}
        >
          {node.sublabel}
        </text>
      ) : null}
      {cells.map((c, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = pad + col * (cellW + gap);
        const y = gridTop + row * (cellH + gap);
        const label = [c.key, c.val].filter(Boolean).join(' · ');
        const cStroke = stateStroke(c.state);
        return (
          <g
            key={`${node.id}:${c.key}`}
            className="scene-cell"
            style={{ transform: `translate(${x}px, ${y}px)` }}
          >
            <rect
              width={cellW}
              height={cellH}
              rx={4}
              fill="var(--c-canvas)"
              stroke={cStroke}
              strokeWidth={c.state && c.state !== 'idle' ? 1.6 : 1}
              strokeDasharray={stateDash(c.state)}
            />
            <text x={cellW / 2} y={cellH / 2 + 3.2} textAnchor="middle" fontSize={9} fill="var(--c-ink)" style={MONO}>
              {label.length > 20 ? `${label.slice(0, 19)}\u2026` : label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

const TOKEN_KIND_COLOR: Record<SceneToken['kind'], string> = {
  query: 'var(--c-accent)',
  read: 'var(--c-good)',
  write: 'var(--c-warn)',
  'lock-req': 'var(--c-danger)',
  flush: 'var(--c-ghost)',
};

const TOKEN_STATE_COLOR: Record<NonNullable<SceneToken['state']>, string> = {
  moving: 'var(--c-accent)',
  waiting: 'var(--c-warn)',
  blocked: 'var(--c-danger)',
  done: 'var(--c-good)',
};

function TokenView({ token }: { token: SceneToken }) {
  const fill = token.state ? TOKEN_STATE_COLOR[token.state] : TOKEN_KIND_COLOR[token.kind];
  return (
    <g
      className={cn('scene-token', token.state === 'moving' && 'scene-pulse')}
      style={{ transform: `translate(${token.x}px, ${token.y}px)` }}
    >
      <title>{token.label}</title>
      <circle r={11} fill="var(--c-surface)" stroke={fill} strokeWidth={2} />
      <text x={0} y={-16} textAnchor="middle" fontSize={10} fontWeight={600} fill={fill} style={MONO}>
        {token.label}
      </text>
    </g>
  );
}

function CalloutView({ callout }: { callout: Callout }) {
  const lines = wrapText(callout.text, 46);
  const w = 330;
  const h = lines.length * 15 + 16;
  const tone = CALLOUT_TONE[callout.tone];
  return (
    <g className="scene-node" style={{ transform: `translate(${callout.x}px, ${callout.y}px)` }}>
      <rect width={w} height={h} rx={10} fill="var(--c-surface)" stroke={tone.stroke} strokeWidth={1.5} fillOpacity={0.97} />
      <circle cx={14} cy={14} r={4} fill={tone.dot} />
      {lines.map((line, i) => (
        <text key={i} x={26} y={22 + i * 15} fontSize={10.5} fill="var(--c-ink)">
          {line}
        </text>
      ))}
    </g>
  );
}

export interface SceneRendererProps {
  scene: SceneSpec;
  /** Accessible description of what the diagram shows (role="img" label). */
  title: string;
}

export function SceneRenderer({ scene, title }: SceneRendererProps) {
  const reducedMotion = useReducedMotion();
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent): void => {
      ev.preventDefault();
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const [vw] = scene.viewBox;
      const [vh] = scene.viewBox;
      const px = ((ev.clientX - rect.left) / rect.width) * vw;
      const py = ((ev.clientY - rect.top) / rect.height) * vh;
      setView((v) => {
        const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * (ev.deltaY < 0 ? STEP : 1 / STEP)));
        const x = px - ((px - v.x) * k) / v.k;
        const y = py - ((py - v.y) * k) / v.k;
        return { k, x, y };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scene.viewBox]);

  const nodesById = useMemo(() => new Map(scene.nodes.map((n) => [n.id, n])), [scene.nodes]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0) return;
    drag.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y };
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>): void => {
    const d = drag.current;
    if (!d) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const sx = scene.viewBox[0] / rect.width;
    const sy = scene.viewBox[1] / rect.height;
    setView((v) => ({ ...v, x: d.vx + (e.clientX - d.px) * sx, y: d.vy + (e.clientY - d.py) * sy }));
  };
  const onPointerEnd = (): void => {
    drag.current = null;
  };
  const resetView = (): void => setView({ k: 1, x: 0, y: 0 });
  const zoom = (dir: 1 | -1): void =>
    setView((v) => {
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.k * (dir === 1 ? STEP : 1 / STEP)));
      const cx = scene.viewBox[0] / 2;
      const cy = scene.viewBox[1] / 2;
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });

  return (
    <div className="relative" data-reduced-motion={reducedMotion ? 'true' : 'false'}>
      <svg
        ref={svgRef}
        role="img"
        aria-label={title}
        viewBox={`0 0 ${scene.viewBox[0]} ${scene.viewBox[1]}`}
        className={cn(
          'block w-full cursor-grab touch-none select-none rounded-xl border border-line bg-canvas active:cursor-grabbing',
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerLeave={onPointerEnd}
      >
        <defs>
          {MARKERS.map((m) => (
            <marker key={m.id} id={m.id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill={m.color} />
            </marker>
          ))}
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {scene.edges.map((e) => (
            <EdgeView key={e.id} edge={e} nodesById={nodesById} />
          ))}
          {scene.nodes.map((n) => (
            <NodeView key={n.id} node={n} />
          ))}
          {(scene.tokens ?? []).map((t) => (
            <TokenView key={t.id} token={t} />
          ))}
          {scene.callout ? <CalloutView callout={scene.callout} /> : null}
        </g>
      </svg>
      <div className="absolute right-2 top-2 flex gap-1">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => zoom(1)}
          className="rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink hover:bg-canvas"
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => zoom(-1)}
          className="rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink hover:bg-canvas"
        >
          −
        </button>
        <button
          type="button"
          onClick={resetView}
          className="rounded-md border border-line bg-surface px-2 py-1 text-xs text-ink hover:bg-canvas"
        >
          Reset view
        </button>
      </div>
    </div>
  );
}
