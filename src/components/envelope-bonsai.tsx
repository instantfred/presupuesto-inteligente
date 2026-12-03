'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import type { BonsaiState } from '@/utils/envelope-bonsai'

const CLUSTERS = [[54, 64, 22, 10], [116, 54, 27, 12], [88, 35, 27, 12], [53, 87, 17, 8], [126, 83, 18, 8], [83, 69, 23, 10]]

function Blossom({ x, y, radius: r }: { x: number; y: number; radius: number }) {
  return <g transform={`translate(${x} ${y})`}>
    <g className="bonsai-blossom" fill="var(--bonsai-flower)">
      <circle cy={-r} r={r} /><circle cx={r} r={r} /><circle cy={r} r={r} /><circle cx={-r} r={r} />
      <circle r={r * 0.6} fill="var(--card)" />
    </g>
  </g>
}

export function EnvelopeBonsai({ state, growth, motion }: { state: BonsaiState; growth: number; motion: boolean }) {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const node = ref.current
    if (!node || !motion) return
    let inView = typeof IntersectionObserver === 'undefined'
    function update() { node!.dataset.playing = String(inView && !document.hidden) }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      inView = entries.some(entry => entry.isIntersecting)
      update()
    })
    observer?.observe(node)
    document.addEventListener('visibilitychange', update)
    update()
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', update)
      node.dataset.playing = 'false'
    }
  }, [motion])

  const dry = state === 'overdrawn'
  const young = state === 'sprout'
  const branches = young ? 'M87 115Q93 93 93 61' : 'M85 117C77 101 99 94 91 78C85 66 84 55 90 38M91 88Q65 87 53 69M88 70Q107 63 118 53M88 58L72 44M86 99Q113 99 126 82M81 105Q64 95 52 88'

  return <svg ref={ref} className="envelope-bonsai" viewBox="24 12 132 132" aria-hidden="true" focusable="false"
    data-state={state} data-motion={motion ? 'system' : 'off'} style={{ '--bonsai-growth': growth } as CSSProperties}>
    <ellipse cx="89" cy="140" rx="45" ry="4" fill="var(--foreground)" opacity=".06" />
    <g className="bonsai-growth"><g className="bonsai-crown">
      <path d={branches} fill="none" stroke="var(--bonsai-bark)" strokeWidth={young ? 4 : 7} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M84 117Q77 124 69 125M87 116Q92 124 104 125" fill="none" stroke="var(--bonsai-bark)" strokeWidth="5" strokeLinecap="round" />
      {young ? <>
        <path d="M90 67Q56 50 66 40Q91 38 94 62Q97 28 115 28Q126 46 94 67Z" fill="var(--bonsai-leaf)" />
        <path d="M94 65L107 39M91 60L72 46" fill="none" stroke="var(--bonsai-lit)" strokeWidth="2" />
      </> : CLUSTERS.map(([x, y, rx, ry], i) => dry && [0, 1, 3].includes(i) ? null : (
        <g key={i} className="bonsai-sprig" style={{ animationDelay: `${-i * .8}s` }}>
          <path d={`M${x-rx} ${y+3} Q${x-rx-3} ${y-ry*.6} ${x-rx*.5} ${y-ry*.65} Q${x-rx*.35} ${y-ry*1.5} ${x+rx*.1} ${y-ry} Q${x+rx*.65} ${y-ry*1.1} ${x+rx*.7} ${y-ry*.25} Q${x+rx*1.3} ${y+ry*.3} ${x+rx*.5} ${y+ry*.7} Q${x-rx*.1} ${y+ry*1.3} ${x-rx} ${y+3}Z`} fill="var(--bonsai-foliage)" />
          <ellipse cx={x-3} cy={y-ry*.3} rx={rx*.65} ry={ry*.48} fill="var(--bonsai-highlight)" opacity=".55" />
          <path d={`M${x-8} ${y+3}q7 -4 15 -2`} fill="none" stroke="var(--bonsai-leaf)" strokeWidth="1" opacity=".35" />
        </g>
      ))}
      {state === 'blooming' && <>
        <Blossom x={73} y={29} radius={3} /><Blossom x={112} y={49} radius={3.3} /><Blossom x={43} y={63} radius={2.8} /><Blossom x={132} y={80} radius={3} /><Blossom x={87} y={65} radius={2.7} />
      </>}
      {state === 'recovering' && <path d="M59 67Q43 42 56 45Q68 47 59 67M115 53Q108 33 120 36Q129 42 115 53" fill="var(--bonsai-lit)" />}
    </g></g>
    {dry && <g fill="var(--caution-foreground)" opacity=".7"><ellipse cx="131" cy="129" rx="5" ry="2" transform="rotate(-25 131 129)" /><ellipse cx="51" cy="132" rx="4" ry="1.8" /></g>}
    <ellipse cx="88" cy="122" rx="29" ry="5" fill="var(--bonsai-bark)" />
    <path d="M57 122L63 137Q88 145 114 137L120 122Z" fill="var(--bonsai-pot)" />
    <path d="M63 127Q87 134 114 127" fill="none" stroke="var(--card)" strokeWidth="1.5" opacity=".3" />
    <path d="M65 138v3M111 138v3" stroke="var(--bonsai-pot)" strokeWidth="4" strokeLinecap="round" />
    <ellipse cx="88" cy="122" rx="31" ry="5" fill="none" stroke="var(--bonsai-pot)" strokeWidth="3" />
  </svg>
}
