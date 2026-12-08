import { useEffect, useRef } from 'react'
import { onTick, prefersReducedMotion } from '../lib/clock'

/**
 * The sports-analytics GCNN's visual: players as nodes on a pitch, edges drawn
 * from proximity each frame, two rounds of message passing, then a pooled
 * readout. Deliberately generic: no sport, features or target are named.
 */

// Two sides of five. Base positions on the pitch, plus a phase for drift.
const PLAYERS = [
  [70, 110], [95, 200], [140, 150], [150, 250], [200, 95],
  [210, 190], [250, 135], [255, 240], [300, 175], [295, 90],
].map(([x, y], i) => ({ x, y, side: i % 2, phase: i * 1.7 }))

const PAIRS = []
for (let i = 0; i < PLAYERS.length; i++)
  for (let j = i + 1; j < PLAYERS.length; j++) PAIRS.push([i, j])

const REACH = 92 // edge appears inside this distance
const DIMS = 8
const LAYERS = ['h⁽⁰⁾', 'h⁽¹⁾', 'h⁽²⁾', 'POOL']
const CYCLE = 8

export default function GraphDiagram() {
  const nodesRef = useRef([])
  const edgesRef = useRef([])
  const cellsRef = useRef([])
  const outRef = useRef(null)

  useEffect(() => {
    const place = (t) => {
      const c = (t % CYCLE) / CYCLE
      // Phase 0–0.25 input, 0.25–0.5 layer 1, 0.5–0.75 layer 2, 0.75–1 readout.
      const stage = Math.min(3, Math.floor(c * 4))
      const within = (c * 4) % 1
      const hop = Math.sin(within * Math.PI) // brightness of messages mid-hop

      const pos = PLAYERS.map((p) => ({
        x: p.x + 9 * Math.sin(t * 0.35 + p.phase),
        y: p.y + 7 * Math.cos(t * 0.29 + p.phase * 1.3),
      }))

      PAIRS.forEach(([a, b], k) => {
        const e = edgesRef.current[k]
        if (!e) return
        const d = Math.hypot(pos[a].x - pos[b].x, pos[a].y - pos[b].y)
        const near = Math.max(0, 1 - d / REACH)
        const passing = stage === 1 || stage === 2 ? 0.35 + 0.65 * hop : 0.25
        e.setAttribute('x1', pos[a].x.toFixed(1))
        e.setAttribute('y1', pos[a].y.toFixed(1))
        e.setAttribute('x2', pos[b].x.toFixed(1))
        e.setAttribute('y2', pos[b].y.toFixed(1))
        e.setAttribute('stroke-opacity', (near * passing).toFixed(3))
      })

      // Nodes warm as they absorb more neighbourhood.
      const depth = stage === 0 ? 0 : stage === 1 ? within : stage === 2 ? 1 + within : 2
      pos.forEach((p, i) => {
        const n = nodesRef.current[i]
        if (!n) return
        n.setAttribute('cx', p.x.toFixed(1))
        n.setAttribute('cy', p.y.toFixed(1))
        n.setAttribute('r', (4.5 + depth * 1.1).toFixed(2))
      })

      LAYERS.forEach((_, row) => {
        for (let d = 0; d < DIMS; d++) {
          const cell = cellsRef.current[row * DIMS + d]
          if (!cell) continue
          const lit = row < stage || (row === stage && d / DIMS < within)
          // Deterministic per-cell shade so embeddings look like values, not a bar.
          const v = 0.3 + 0.6 * Math.abs(Math.sin(row * 2.3 + d * 1.9))
          cell.setAttribute('fill', lit ? `rgba(99,198,155,${v.toFixed(2)})` : 'rgba(255,255,255,0.07)')
        }
      })

      const out = outRef.current
      if (out) out.setAttribute('width', (stage === 3 ? within * 116 : 0).toFixed(1))
    }

    if (prefersReducedMotion()) {
      place(CYCLE * 0.9)
      return
    }
    return onTick(place)
  }, [])

  return (
    <svg
      viewBox="0 0 520 348"
      className="h-full w-full"
      role="img"
      aria-label="Schematic of a graph convolutional network for sports analytics: players become nodes linked by proximity, two rounds of message passing build each player's embedding, and the graph is pooled into a single prediction."
    >
      <text x="30" y="40" className="fill-[var(--ink-3)] font-data text-[8px] tracking-[0.16em]">
        PLAYERS → GRAPH
      </text>

      {/* Pitch */}
      <rect x="30" y="54" width="310" height="240" rx="2" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <line x1="185" y1="54" x2="185" y2="294" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
      <circle cx="185" cy="174" r="30" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

      <g>
        {PAIRS.map(([a, b], k) => (
          <line
            key={k}
            ref={(el) => (edgesRef.current[k] = el)}
            x1={PLAYERS[a].x}
            y1={PLAYERS[a].y}
            x2={PLAYERS[b].x}
            y2={PLAYERS[b].y}
            stroke="#63c69b"
            strokeWidth="1"
            strokeOpacity="0"
          />
        ))}
      </g>
      <g>
        {PLAYERS.map((p, i) => (
          <circle
            key={i}
            ref={(el) => (nodesRef.current[i] = el)}
            cx={p.x}
            cy={p.y}
            r="4.5"
            fill={p.side ? 'rgba(255,255,255,0.75)' : '#63c69b'}
            stroke="var(--ground-raised, #0c0f14)"
            strokeWidth="1.5"
          />
        ))}
      </g>

      {/* Embeddings, layer by layer */}
      <text x="368" y="40" className="fill-[var(--ink-3)] font-data text-[8px] tracking-[0.16em]">
        GRAPH CONV ×2
      </text>
      {LAYERS.map((label, row) => {
        const y = 70 + row * 46
        return (
          <g key={label}>
            <text x="368" y={y - 6} className="fill-[var(--ink-3)] font-data text-[7.5px] tracking-[0.12em]">
              {label}
            </text>
            {Array.from({ length: DIMS }, (_, d) => (
              <rect
                key={d}
                ref={(el) => (cellsRef.current[row * DIMS + d] = el)}
                x={368 + d * 15}
                y={y}
                width="11"
                height="11"
                rx="1.5"
                fill="rgba(255,255,255,0.07)"
              />
            ))}
          </g>
        )
      })}

      {/* Readout */}
      <text x="368" y="262" className="fill-[var(--ink-3)] font-data text-[7.5px] tracking-[0.12em]">
        ŷ
      </text>
      <rect x="368" y="268" width="116" height="8" rx="1.5" fill="rgba(255,255,255,0.07)" />
      <rect ref={outRef} x="368" y="268" width="0" height="8" rx="1.5" fill="#63c69b" />

      <text x="30" y="316" className="fill-[var(--ink-3)] font-data text-[8px] tracking-[0.16em]">
        EDGES FROM PROXIMITY · REBUILT EVERY FRAME
      </text>
    </svg>
  )
}
