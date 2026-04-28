/**
 * Transfer flow visualization: players as circles (size = transfer volume),
 * arrows between them (thickness = volume of that specific flow).
 */

import { useMemo, useState, useCallback } from 'react';
import type { TopTransfer } from '@/data/prices-data';

function nodeId(name: string, teamId: number): string {
  return `${name}|${teamId}`;
}

interface Node {
  id: string;
  name: string;
  teamId: number;
  volume: number;
  inVolume: number;  // total flow into this node (as target)
  outVolume: number; // total flow out of this node (as source)
  x: number;
  y: number;
  r?: number; // radius for layout overlap avoidance
}

interface Link {
  source: string;
  target: string;
  count: number;
  sourceNode: Node;
  targetNode: Node;
  strokeWidth?: number; // set per-island: min count = thin, scale up
}

function buildGraph(transfers: TopTransfer[]): { nodes: Node[]; links: Link[] } {
  const nodeMap = new Map<string, Node>();
  const links: Link[] = [];

  for (const t of transfers) {
    const outId = nodeId(t.playerOut, t.playerOutTeamId);
    const inId = nodeId(t.playerIn, t.playerInTeamId);

    if (!nodeMap.has(outId)) {
      nodeMap.set(outId, { id: outId, name: t.playerOut, teamId: t.playerOutTeamId, volume: 0, inVolume: 0, outVolume: 0, x: 0, y: 0 });
    }
    if (!nodeMap.has(inId)) {
      nodeMap.set(inId, { id: inId, name: t.playerIn, teamId: t.playerInTeamId, volume: 0, inVolume: 0, outVolume: 0, x: 0, y: 0 });
    }

    const outNode = nodeMap.get(outId)!;
    const inNode = nodeMap.get(inId)!;
    outNode.volume += t.count;
    outNode.outVolume += t.count;
    inNode.volume += t.count;
    inNode.inVolume += t.count;

    links.push({ source: outId, target: inId, count: t.count, sourceNode: outNode, targetNode: inNode });
  }

  const nodes = Array.from(nodeMap.values());
  return { nodes, links };
}

/** Keep only main trends: top N flows by count for a less condensed graph */
const TOP_FLOWS_LIMIT = 20;

function mainTrendsOnly(transfers: TopTransfer[], limit: number = TOP_FLOWS_LIMIT): TopTransfer[] {
  if (transfers.length <= limit) return transfers;
  return [...transfers]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

const MIN_R = 10;
const MAX_R = 48;

/** Connected components (islands): each is a set of node ids */
function getIslands(nodes: Node[], links: Link[]): Set<string>[] {
  const idToNode = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<string, Set<string>>();
  nodes.forEach((n) => adj.set(n.id, new Set()));
  links.forEach((l) => {
    adj.get(l.source)!.add(l.target);
    adj.get(l.target)!.add(l.source);
  });
  const visited = new Set<string>();
  const islands: Set<string>[] = [];
  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    const island = new Set<string>();
    const stack = [n.id];
    while (stack.length) {
      const id = stack.pop()!;
      if (visited.has(id)) continue;
      visited.add(id);
      island.add(id);
      for (const nb of adj.get(id)!) stack.push(nb);
    }
    islands.push(island);
  }
  return islands;
}

const ISLAND_GAP = 24;

/** Circle radius so adjacent nodes don't overlap: chord >= 2*maxR + padding */
function circleRadiusForNodes(n: number, maxR: number, padding: number): number {
  if (n <= 1) return 0;
  const chord = 2 * maxR + padding;
  return chord / (2 * Math.sin(Math.PI / n));
}

/**
 * Layout one island: node with most arrows at center, others on a circle around it. Returns the box size used.
 */
/** Scale transfer volume to [0,1]; sqrt makes size differences more visible than log */
function volumeToT(volume: number, volMin: number, volMax: number): number {
  const sMin = Math.sqrt(volMin);
  const sMax = Math.sqrt(volMax) || 1;
  const t = (Math.sqrt(volume) - sMin) / (sMax - sMin || 1);
  return Math.max(0, Math.min(1, t));
}

function runIslandLayout(nodes: Node[], links: Link[], radiusScale: number): number {
  const volMin = Math.min(...nodes.map((n) => n.volume), 1);
  const volMax = Math.max(...nodes.map((n) => n.volume), 1);
  nodes.forEach((n) => {
    const t = volumeToT(n.volume, volMin, volMax);
    n.r = (MIN_R + t * (MAX_R - MIN_R)) * radiusScale;
  });

  const n = nodes.length;
  const maxR = Math.max(...nodes.map((node) => node.r ?? MIN_R));

  // Degree = number of links touching this node (in or out)
  const degree = new Map<string, number>();
  nodes.forEach((node) => degree.set(node.id, 0));
  links.forEach((l) => {
    degree.set(l.source, (degree.get(l.source) ?? 0) + 1);
    degree.set(l.target, (degree.get(l.target) ?? 0) + 1);
  });

  const centerNode = nodes.reduce((best, node) =>
    (degree.get(node.id) ?? 0) > (degree.get(best.id) ?? 0) ? node : best
  );
  const ringNodes = nodes.filter((node) => node.id !== centerNode.id);
  const nRing = ringNodes.length;

  const centerR = centerNode.r ?? MIN_R;
  const padding = 14;
  const R =
    nRing === 0
      ? 0
      : Math.max(
          centerR + maxR + padding,
          circleRadiusForNodes(nRing, maxR, padding)
        );
  const boxSize = Math.ceil(2 * (R + maxR) + 24);
  const center = boxSize / 2;

  centerNode.x = center;
  centerNode.y = center;

  ringNodes.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / nRing - Math.PI / 2;
    node.x = center + R * Math.cos(angle);
    node.y = center + R * Math.sin(angle);
  });

  return boxSize;
}

/** Pack islands: on mobile one per row centered; on desktop in a grid */
function packIslands(
  islands: Set<string>[],
  nodeMap: Map<string, Node>,
  boxSizes: number[],
  mobile: boolean
): { width: number; height: number } {
  const maxBox = boxSizes.length ? Math.max(...boxSizes) : 120;
  const cols = mobile ? 1 : Math.min(islands.length, Math.max(1, Math.ceil(Math.sqrt(islands.length * 1.2))));
  const rows = Math.ceil(islands.length / cols);
  const totalW = cols * (maxBox + ISLAND_GAP) - ISLAND_GAP;
  const totalH = rows * (maxBox + ISLAND_GAP) - ISLAND_GAP;

  islands.forEach((island, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const boxSize = boxSizes[idx] ?? maxBox;
    const ox = col * (maxBox + ISLAND_GAP) + (maxBox - boxSize) / 2;
    const oy = row * (maxBox + ISLAND_GAP) + (maxBox - boxSize) / 2;
    island.forEach((id) => {
      const n = nodeMap.get(id)!;
      n.x += ox;
      n.y += oy;
    });
  });

  return { width: totalW, height: totalH };
}

const MOBILE_BREAKPOINT = 480;
const MIN_GRAPH_WIDTH = 260;
const MIN_GRAPH_HEIGHT = 200;

export function TransferFlowGraph({ transfers }: { transfers: TopTransfer[] }) {
  const [dimensions, setDimensions] = useState({ width: 640, height: 400 });
  const measureRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0]?.contentRect ?? { width: 640, height: 400 };
      setDimensions({
        width: Math.max(MIN_GRAPH_WIDTH, width),
        height: Math.max(MIN_GRAPH_HEIGHT, height),
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { nodes, links, viewBox, scale } = useMemo(() => {
    const isNarrow = dimensions.width < MOBILE_BREAKPOINT;
    const main = mainTrendsOnly(transfers, TOP_FLOWS_LIMIT);
    if (main.length === 0) return { nodes: [] as Node[], links: [] as Link[], viewBox: '0 0 640 400', scale: { r: (v: number) => 12 } };

    const { nodes, links } = buildGraph(main);
    const radiusScale = isNarrow ? 1.44 : 1;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    const islands = getIslands(nodes, links);
    const boxSizes: number[] = [];
    islands.forEach((island) => {
      const islandNodes = nodes.filter((n) => island.has(n.id));
      const islandLinks = links.filter((l) => island.has(l.source) && island.has(l.target));
      const boxSize = runIslandLayout(islandNodes, islandLinks, radiusScale);
      boxSizes.push(boxSize);
    });
    const { width: totalW, height: totalH } = packIslands(islands, nodeMap, boxSizes, isNarrow);

    const volMin = Math.min(...nodes.map((n) => n.volume), 1);
    const volMax = Math.max(...nodes.map((n) => n.volume), 1);
    const rScale = (v: number) => {
      const t = volumeToT(v, volMin, volMax);
      return (MIN_R + t * (MAX_R - MIN_R)) * radiusScale;
    };

    const MIN_STROKE = 1;
    const MAX_STROKE = 14;
    islands.forEach((island) => {
      const islandLinks = links.filter((l) => island.has(l.source) && island.has(l.target));
      if (islandLinks.length === 0) return;
      const countMin = Math.min(...islandLinks.map((l) => l.count), 1);
      const countMax = Math.max(...islandLinks.map((l) => l.count), 1);
      const range = countMax - countMin || 1;
      islandLinks.forEach((l) => {
        const t = (l.count - countMin) / range;
        l.strokeWidth = MIN_STROKE + t * (MAX_STROKE - MIN_STROKE);
      });
    });

    const pad = 8;
    return {
      nodes,
      links,
      viewBox: `${-pad} ${-pad} ${totalW + pad * 2} ${totalH + pad * 2}`,
      scale: { r: rScale },
    };
  }, [transfers, dimensions]);

  if (nodes.length === 0 && links.length === 0) return null;

  const isNarrow = dimensions.width < MOBILE_BREAKPOINT;
  return (
    <div
      ref={measureRef}
      className={`w-full rounded-lg border border-border bg-muted/20 [-webkit-overflow-scrolling:touch] ${isNarrow ? 'min-h-[280px] overflow-auto' : 'min-h-[220px] sm:min-h-[320px] overflow-x-auto overflow-y-hidden'}`}
      style={isNarrow ? { minHeight: '280px', maxHeight: 'min(70vh, 800px)' } : { minHeight: 'clamp(220px, 50vw, 400px)' }}
    >
      <svg
        viewBox={viewBox}
        className={isNarrow ? 'w-full min-h-[280px]' : 'w-full h-full min-h-[220px] sm:min-h-[320px]'}
        style={{ display: 'block', ...(isNarrow ? { minHeight: '280px' } : { minHeight: 'clamp(220px, 50vw, 400px)' }) }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          {/* Clear arrow tip: flow source → target (playerOut → playerIn) */}
          <marker
            id="transfer-arrow"
            markerWidth="10"
            markerHeight="10"
            refX="9"
            refY="5"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <path d="M0,0 L0,10 L10,5 z" fill="currentColor" className="text-foreground" />
          </marker>
        </defs>
        {/* Links: thickness = volume of that node-to-node transfer */}
        <g className="text-muted-foreground">
          {links.map((link, i) => {
            const sw = link.strokeWidth ?? 1;
            const dx = link.targetNode.x - link.sourceNode.x;
            const dy = link.targetNode.y - link.sourceNode.y;
            const dist = Math.hypot(dx, dy) || 1;
            const ux = dx / dist;
            const uy = dy / dist;
            const sr = scale.r(link.sourceNode.volume);
            const tr = scale.r(link.targetNode.volume);
            const x1 = link.sourceNode.x + ux * sr;
            const y1 = link.sourceNode.y + uy * sr;
            const x2 = link.targetNode.x - ux * tr;
            const y2 = link.targetNode.y - uy * tr;
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            const qx = midX + (uy * dist * 0.15);
            const qy = midY - (ux * dist * 0.15);
            const d = `M ${x1} ${y1} Q ${qx} ${qy} ${x2} ${y2}`;
            return (
              <path
                key={`${link.source}-${link.target}-${i}`}
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth={sw}
                strokeLinecap="round"
                markerEnd="url(#transfer-arrow)"
                opacity={0.9}
                style={{ vectorEffect: 'non-scaling-stroke' }}
              />
            );
          })}
        </g>
        {/* Nodes: one color = net in, other = net out. Circles only, no extra marks. */}
        <g>
          {nodes.map((node) => {
            const r = scale.r(node.volume);
            const fontSize = Math.max(5, Math.min(10, r * 0.34));
            const maxChars = Math.max(2, Math.floor((r * 1.6) / (fontSize * 0.55)));
            const label = node.name.length > maxChars ? node.name.slice(0, maxChars - 1) + '…' : node.name;
            const isNetReceiver = node.inVolume > node.outVolume;
            const nodeClass = isNetReceiver
              ? 'fill-primary/20 stroke-primary dark:fill-primary/30 stroke-2'
              : 'fill-muted-foreground/20 stroke-muted-foreground dark:fill-muted-foreground/25 stroke-2';
            return (
              <g key={node.id}>
                <circle cx={node.x} cy={node.y} r={r} className={nodeClass} />
                <text
                  x={node.x}
                  y={node.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={fontSize}
                  className="fill-foreground font-medium pointer-events-none"
                >
                  {label}
                </text>
                <title>{`${node.name} — ${isNetReceiver ? 'Net in' : 'Net out'} (in ${node.inVolume}, out ${node.outVolume})`}</title>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
