interface ZoomState {
  scale: number
  fitScale: number
  tx: number
  ty: number
  svgW: number
  svgH: number
  dragging: boolean
  startX: number
  startY: number
  origTx: number
  origTy: number
  isOpen: boolean
}

let modalEl: HTMLDivElement | null = null
let viewportEl: HTMLDivElement | null = null
let stageEl: HTMLDivElement | null = null
let pctEl: HTMLSpanElement | null = null
let prevBodyOverflow = ''

const state: ZoomState = {
  scale: 1,
  fitScale: 1,
  tx: 0,
  ty: 0,
  svgW: 800,
  svgH: 600,
  dragging: false,
  startX: 0,
  startY: 0,
  origTx: 0,
  origTy: 0,
  isOpen: false
}

const MIN_SCALE = 0.25
const MAX_SCALE = 5.0

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v))
}

function applyTransform() {
  if (!stageEl || !pctEl) return
  stageEl.style.transform = `translate(${state.tx}px, ${state.ty}px) scale(${state.scale})`
  pctEl.textContent = `${Math.round(state.scale * 100)}%`
}

function centerAtScale(targetScale: number) {
  if (!viewportEl) return
  const vw = viewportEl.clientWidth || 800
  const vh = viewportEl.clientHeight || 600
  state.scale = clamp(targetScale, MIN_SCALE, MAX_SCALE)
  state.tx = (vw - state.svgW * state.scale) / 2
  state.ty = (vh - state.svgH * state.scale) / 2
  applyTransform()
}

function fitToViewport() {
  if (!viewportEl) return
  const vw = viewportEl.clientWidth || 800
  const vh = viewportEl.clientHeight || 600
  const pad = 40
  const rawFit = Math.min((vw - pad * 2) / state.svgW, (vh - pad * 2) / state.svgH)
  state.fitScale = clamp(rawFit, MIN_SCALE, 1.6)
  centerAtScale(state.fitScale)
}

function zoomAroundPoint(factor: number, clientX: number, clientY: number) {
  if (!viewportEl) return
  const rect = viewportEl.getBoundingClientRect()
  const cx = clientX - rect.left
  const cy = clientY - rect.top
  const px = (cx - state.tx) / state.scale
  const py = (cy - state.ty) / state.scale
  const nextScale = clamp(state.scale * factor, MIN_SCALE, MAX_SCALE)
  state.scale = nextScale
  state.tx = cx - px * nextScale
  state.ty = cy - py * nextScale
  applyTransform()
}

function zoomFromCenter(factor: number) {
  if (!viewportEl) return
  const rect = viewportEl.getBoundingClientRect()
  zoomAroundPoint(factor, rect.left + rect.width / 2, rect.top + rect.height / 2)
}

export function closeMermaidZoom() {
  if (!modalEl || !state.isOpen) return
  state.isOpen = false
  state.dragging = false
  modalEl.classList.remove('open')
  document.body.style.overflow = prevBodyOverflow
  if (stageEl) stageEl.innerHTML = ''
}

function ensureModal() {
  if (modalEl || typeof document === 'undefined') return

  const overlay = document.createElement('div')
  overlay.id = 'mermaid-zoom-overlay'
  overlay.className = 'mermaid-zoom-overlay'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-label', '图表放大查看器')

  overlay.innerHTML = `
    <div class="mermaid-zoom-dialog">
      <div class="mermaid-zoom-toolbar">
        <span class="mermaid-zoom-hint">滚轮缩放 · 拖拽平移 · 双击切换清晰度 · Esc 关闭</span>
        <div class="mermaid-zoom-controls">
          <button type="button" class="mermaid-zoom-btn" data-action="out" title="缩小 (-)">−</button>
          <span class="mermaid-zoom-pct">100%</span>
          <button type="button" class="mermaid-zoom-btn" data-action="in" title="放大 (+)">+</button>
          <button type="button" class="mermaid-zoom-btn" data-action="fit" title="适应窗口 (0)">适应窗口</button>
          <button type="button" class="mermaid-zoom-btn" data-action="actual" title="100% 原始清晰度">1:1</button>
          <button type="button" class="mermaid-zoom-btn mermaid-zoom-close" data-action="close" title="关闭 (Esc)">✕ 关闭</button>
        </div>
      </div>
      <div class="mermaid-zoom-viewport">
        <div class="mermaid-zoom-stage"></div>
      </div>
    </div>
  `

  document.body.appendChild(overlay)
  modalEl = overlay
  viewportEl = overlay.querySelector('.mermaid-zoom-viewport')
  stageEl = overlay.querySelector('.mermaid-zoom-stage')
  pctEl = overlay.querySelector('.mermaid-zoom-pct')

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeMermaidZoom()
  })

  overlay.querySelector('.mermaid-zoom-controls')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]')
    if (!btn) return
    const action = btn.dataset.action
    if (action === 'in') zoomFromCenter(1.25)
    else if (action === 'out') zoomFromCenter(0.8)
    else if (action === 'fit') fitToViewport()
    else if (action === 'actual') centerAtScale(1)
    else if (action === 'close') closeMermaidZoom()
  })

  viewportEl?.addEventListener(
    'wheel',
    (e) => {
      if (!state.isOpen) return
      e.preventDefault()
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
      zoomAroundPoint(factor, e.clientX, e.clientY)
    },
    { passive: false }
  )

  viewportEl?.addEventListener('pointerdown', (e) => {
    if (!state.isOpen || e.button !== 0 || !viewportEl) return
    state.dragging = true
    state.startX = e.clientX
    state.startY = e.clientY
    state.origTx = state.tx
    state.origTy = state.ty
    viewportEl.classList.add('grabbing')
    viewportEl.setPointerCapture(e.pointerId)
  })

  viewportEl?.addEventListener('pointermove', (e) => {
    if (!state.dragging) return
    state.tx = state.origTx + (e.clientX - state.startX)
    state.ty = state.origTy + (e.clientY - state.startY)
    applyTransform()
  })

  const endDrag = (e: PointerEvent) => {
    if (!state.dragging || !viewportEl) return
    state.dragging = false
    viewportEl.classList.remove('grabbing')
    if (viewportEl.hasPointerCapture(e.pointerId)) {
      viewportEl.releasePointerCapture(e.pointerId)
    }
  }
  viewportEl?.addEventListener('pointerup', endDrag)
  viewportEl?.addEventListener('pointercancel', endDrag)

  viewportEl?.addEventListener('dblclick', (e) => {
    if (!state.isOpen) return
    const isNearFit = Math.abs(state.scale - state.fitScale) < 0.08
    if (isNearFit) {
      const target = Math.max(1.15, state.fitScale * 1.9)
      zoomAroundPoint(target / state.scale, e.clientX, e.clientY)
    } else {
      fitToViewport()
    }
  })

  window.addEventListener('keydown', (e) => {
    if (!state.isOpen) return
    if (e.key === 'Escape') {
      e.preventDefault()
      closeMermaidZoom()
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      zoomFromCenter(1.2)
    } else if (e.key === '-') {
      e.preventDefault()
      zoomFromCenter(1 / 1.2)
    } else if (e.key === '0') {
      e.preventDefault()
      fitToViewport()
    }
  })
}

function parseSvgSize(svgEl: SVGSVGElement): { w: number; h: number } {
  const vb = svgEl.viewBox?.baseVal
  if (vb && vb.width > 0 && vb.height > 0) {
    return { w: vb.width, h: vb.height }
  }
  const attrVb = svgEl.getAttribute('viewBox')
  if (attrVb) {
    const parts = attrVb.trim().split(/[\s,]+/).map(Number)
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      return { w: parts[2], h: parts[3] }
    }
  }
  const rect = svgEl.getBoundingClientRect()
  return { w: rect.width || 800, h: rect.height || 600 }
}

function openMermaidZoom(sourceSvg: SVGSVGElement) {
  ensureModal()
  if (!modalEl || !stageEl || !viewportEl) return

  const { w, h } = parseSvgSize(sourceSvg)
  state.svgW = w
  state.svgH = h

  // Deduplicate SVG IDs so markers/arrowheads never collide with inline SVG
  const origId = sourceSvg.id
  let html = sourceSvg.outerHTML
  if (origId) {
    const escaped = origId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    html = html.replace(new RegExp(escaped, 'g'), `${origId}-zoom`)
  }

  stageEl.innerHTML = html
  const clonedSvg = stageEl.querySelector('svg')
  if (clonedSvg) {
    clonedSvg.style.maxWidth = 'none'
    clonedSvg.style.width = `${w}px`
    clonedSvg.style.height = `${h}px`
    clonedSvg.setAttribute('width', `${w}`)
    clonedSvg.setAttribute('height', `${h}`)
  }

  prevBodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  state.isOpen = true
  modalEl.classList.add('open')

  requestAnimationFrame(() => {
    fitToViewport()
  })
}

export function attachMermaidZoom(container: HTMLElement) {
  const svg = container.querySelector<SVGSVGElement>('svg')
  if (!svg) return

  container.classList.add('mermaid-zoomable')
  container.title = '点击放大查看（支持滚轮缩放与拖拽平移）'

  let btn = container.querySelector<HTMLButtonElement>('.mermaid-expand-btn')
  if (!btn) {
    btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'mermaid-expand-btn'
    btn.textContent = '放大查看'
    btn.setAttribute('aria-label', '放大查看图表')
    container.appendChild(btn)
  }

  btn.onclick = (e) => {
    e.stopPropagation()
    const currentSvg = container.querySelector<SVGSVGElement>('svg')
    if (currentSvg) openMermaidZoom(currentSvg)
  }

  container.onclick = () => {
    const currentSvg = container.querySelector<SVGSVGElement>('svg')
    if (currentSvg) openMermaidZoom(currentSvg)
  }
}
