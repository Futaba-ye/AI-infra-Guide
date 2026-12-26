<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { HARDWARE_SPECS, simulateWarpLatencyHiding, type ViewLevel, type FlowMode } from './gpu3dSpecs'
import { buildGraphicsCardBoard } from './gpu3dBoard'
import { buildGpuDieArchitecture, buildSingleSmArchitecture, createDataflowController } from './gpu3dSilicon'

const canvasWrap = ref<HTMLDivElement | null>(null)
const viewLevel = ref<ViewLevel>('board')
const flowMode = ref<FlowMode>('hbm')
const explodeAmount = ref<number>(0.72)
const showLabels = ref<boolean>(true)
const activeId = ref<string>('gpu_die')
const residentWarps = ref<number>(4)

const activeSpec = computed(() => HARDWARE_SPECS[activeId.value] || HARDWARE_SPECS.gpu_die)
const scheduleMatrix = computed(() => simulateWarpLatencyHiding(residentWarps.value))

const quickParts: { id: string; label: string; level?: ViewLevel }[] = [
  { id: 'gpu_die', label: 'GPU 核心裸晶 (Die)', level: 'board' },
  { id: 'vram', label: '6 颗多层 HBM3 显存' },
  { id: 'pcie', label: 'PCIe ×16 金手指', level: 'board' },
  { id: 'nvlink', label: 'NVLink 接口', level: 'board' },
  { id: 'vrm_heatsink', label: '供电与双风扇散热器', level: 'board' },
  { id: 'host', label: 'Host 主板/CPU', level: 'board' },
  { id: 'gigathread', label: 'GigaThread 调度器', level: 'die' },
  { id: 'l2', label: '中央 L2 Cache 走廊', level: 'die' },
  { id: 'sm_subcore', label: 'SM 子核与 64KB 寄存器堆', level: 'sm' },
  { id: 'compute_cores', label: 'CUDA Core 与 Tensor Core', level: 'sm' },
  { id: 'smem', label: 'Shared Memory / L1 底座', level: 'sm' }
]

let cleanupThree: (() => void) | null = null
let apiRef: {
  syncView: (lvl: ViewLevel) => void
  syncExplode: (val: number) => void
  syncLabels: (show: boolean) => void
  syncHighlight: (partId: string) => void
  resetCamera: () => void
} | null = null

function selectQuickPart(item: { id: string; level?: ViewLevel }) {
  if (item.level && item.level !== viewLevel.value) {
    viewLevel.value = item.level
  }
  activeId.value = item.id
}

function toggleHeatsink() {
  explodeAmount.value = explodeAmount.value > 0.4 ? 0 : 0.85
}

onMounted(async () => {
  if (!canvasWrap.value || typeof window === 'undefined') return
  const THREE = await import('three')
  const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')

  const container = canvasWrap.value
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x2b2520)

  const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.1, 120)
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(container.clientWidth, container.clientHeight)
  container.appendChild(renderer.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.maxDistance = 28
  controls.minDistance = 4

  // Balanced High-Contrast Warm Studio Lighting
  scene.add(new THREE.AmbientLight(0xfff6e5, 1.55))
  const keyLight = new THREE.DirectionalLight(0xfff8eb, 2.2)
  keyLight.position.set(8, 13, 11)
  scene.add(keyLight)
  const rimLight = new THREE.DirectionalLight(0xaad0d4, 1.2)
  rimLight.position.set(-9, 7, -8)
  scene.add(rimLight)

  const gridHelper = new THREE.GridHelper(20, 20, 0x544a3f, 0x3b332b)
  gridHelper.position.y = -2.18
  scene.add(gridHelper)

  const boardRes = buildGraphicsCardBoard(THREE)
  const dieRes = buildGpuDieArchitecture(THREE)
  const smRes = buildSingleSmArchitecture(THREE)
  const dieGroup = dieRes.group
  const smGroup = smRes.group
  const flowCtrl = createDataflowController(THREE)

  scene.add(boardRes.group, dieGroup, smGroup, flowCtrl.points)

  const syncAllLabels = (show: boolean) => {
    boardRes.setLabelsVisible(show)
    dieRes.setLabelsVisible(show)
    smRes.setLabelsVisible(show)
  }
  syncAllLabels(showLabels.value)

  const applyHighlight = (targetPartId: string) => {
    ;[boardRes.group, dieGroup, smGroup].forEach((grp) => {
      grp.traverse((obj: any) => {
        if (obj.isMesh && obj.material && 'emissive' in obj.material) {
          if (!obj.userData.clonedMat) {
            obj.material = obj.material.clone()
            obj.userData.clonedMat = true
          }
          const hit = obj.userData.partId === targetPartId
          obj.material.emissive.setHex(hit ? 0x3a6b56 : 0x000000)
          obj.material.emissiveIntensity = hit ? 0.65 : 0
        }
      })
    })
  }

  const positionCameraForLevel = (lvl: ViewLevel) => {
    boardRes.group.visible = lvl === 'board'
    dieGroup.visible = lvl === 'die'
    smGroup.visible = lvl === 'sm'
    gridHelper.position.y = lvl === 'board' ? -2.18 : -0.32

    if (lvl === 'board') {
      camera.position.set(3.2, 2.2, 12.2)
      controls.target.set(0, 0.35, 0)
    } else if (lvl === 'die') {
      camera.position.set(0, 7.8, 8.6)
      controls.target.set(0, 0, 0)
    } else {
      camera.position.set(0, 7.4, 8.2)
      controls.target.set(0, 0.2, 0.1)
    }
    controls.update()
    applyHighlight(activeId.value)
  }

  positionCameraForLevel(viewLevel.value)
  boardRes.updateExplode(explodeAmount.value)

  // Raycaster 3D Click Picking
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let downPos = { x: 0, y: 0 }

  const onPointerDown = (e: PointerEvent) => {
    downPos = { x: e.clientX, y: e.clientY }
  }
  const onPointerUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    const activeRoot = viewLevel.value === 'board' ? boardRes.group : viewLevel.value === 'die' ? dieGroup : smGroup
    const hits = raycaster.intersectObjects(activeRoot.children, true)
    const valid = hits.find((h) => {
      if (!h.object.visible || !h.object.userData?.partId) return false
      if (viewLevel.value === 'board' && explodeAmount.value > 0.35 && h.object.userData?.isHeatsink) {
        return false
      }
      return true
    })
    if (valid?.object.userData.partId) {
      activeId.value = valid.object.userData.partId
    }
  }
  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointerup', onPointerUp)

  const ro = new ResizeObserver(() => {
    if (!container.clientWidth || !container.clientHeight) return
    camera.aspect = container.clientWidth / container.clientHeight
    camera.updateProjectionMatrix()
    renderer.setSize(container.clientWidth, container.clientHeight)
  })
  ro.observe(container)

  let rafId = 0
  const t0 = performance.now()
  const animate = () => {
    rafId = requestAnimationFrame(animate)
    const elapsed = (performance.now() - t0) / 1000
    if (viewLevel.value === 'board') boardRes.spinFans(elapsed)
    flowCtrl.tick(elapsed, viewLevel.value, flowMode.value)
    controls.update()
    renderer.render(scene, camera)
  }
  animate()

  apiRef = {
    syncView: positionCameraForLevel,
    syncExplode: (val) => boardRes.updateExplode(val),
    syncLabels: syncAllLabels,
    syncHighlight: applyHighlight,
    resetCamera: () => positionCameraForLevel(viewLevel.value)
  }

  cleanupThree = () => {
    cancelAnimationFrame(rafId)
    ro.disconnect()
    renderer.domElement.removeEventListener('pointerdown', onPointerDown)
    renderer.domElement.removeEventListener('pointerup', onPointerUp)
    controls.dispose()
    renderer.dispose()
  }
})

watch(viewLevel, (lvl) => apiRef?.syncView(lvl))
watch(explodeAmount, (val) => apiRef?.syncExplode(val))
watch(showLabels, (show) => apiRef?.syncLabels(show))
watch(activeId, (id) => apiRef?.syncHighlight(id))

onBeforeUnmount(() => cleanupThree?.())
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">三维硬件沙盘 1-A</span>
        <h4 class="sim-title">3D 显卡立体拆解与芯片微架构解剖台</h4>
      </div>
      <div class="lvl-tabs">
        <button class="sim-btn" :class="{ active: viewLevel === 'board' }" @click="viewLevel = 'board'">① 3D 显卡整卡拆解</button>
        <button class="sim-btn" :class="{ active: viewLevel === 'die' }" @click="viewLevel = 'die'">② GPU Die 硅片立体阵列</button>
        <button class="sim-btn" :class="{ active: viewLevel === 'sm' }" @click="viewLevel = 'sm'">③ 单个 SM 内部立体车间</button>
      </div>
    </div>

    <div class="sim-body">
      <!-- 3D Controls Toolbar -->
      <div class="toolbar-3d">
        <div class="flow-group">
          <span class="tb-lbl">3D 动态粒子数据流：</span>
          <button class="sim-btn" :class="{ active: flowMode === 'pcie' }" @click="flowMode = 'pcie'">PCIe DMA 搬运</button>
          <button class="sim-btn" :class="{ active: flowMode === 'hbm' }" @click="flowMode = 'hbm'">HBM → L2 → SM 访存</button>
          <button class="sim-btn" :class="{ active: flowMode === 'fusion' }" @click="flowMode = 'fusion'">SM 寄存器/TensorCore 融合</button>
        </div>

        <div class="right-ctrls">
          <div v-if="viewLevel === 'board'" class="explode-group">
            <button class="sim-btn" @click="toggleHeatsink">{{ explodeAmount > 0.4 ? '合上散热器' : '拆开散热器' }}</button>
            <span class="tb-lbl">拆解度</span>
            <input v-model.number="explodeAmount" type="range" min="0" max="1" step="0.02" class="mini-range" />
          </div>
          <button class="sim-btn" :class="{ active: showLabels }" @click="showLabels = !showLabels">
            {{ showLabels ? '隐藏 3D 标注' : '显示 3D 标注' }}
          </button>
          <button class="sim-btn" @click="apiRef?.resetCamera()">重置视角</button>
        </div>
      </div>

      <!-- True Three.js WebGL 3D Canvas -->
      <div class="stage-shell">
        <div ref="canvasWrap" class="webgl-canvas"></div>
        <div class="canvas-hud">左键拖拽 360° 旋转 · 滚轮缩放 · 右键平移 · 点击 3D 硬件部件直接拾取</div>
      </div>

      <!-- Quick Part Locator Chips -->
      <div class="part-chips">
        <button
          v-for="p in quickParts"
          :key="p.id"
          class="chip-btn"
          :class="{ active: activeId === p.id }"
          @click="selectQuickPart(p)"
        >
          {{ p.label }}
        </button>
      </div>

      <!-- Synchronized Hardware Spec Card -->
      <div class="spec-panel">
        <div class="spec-head">
          <div>
            <span class="spec-badge">{{ activeSpec.badge }}</span>
            <h5 class="spec-title">{{ activeSpec.name }}</h5>
          </div>
          <div class="spec-kpis">
            <div class="kpi"><span>带宽</span><strong>{{ activeSpec.bandwidth }}</strong></div>
            <div class="kpi"><span>延迟</span><strong>{{ activeSpec.latency }}</strong></div>
            <div class="kpi"><span>容量</span><strong>{{ activeSpec.capacity }}</strong></div>
          </div>
        </div>
        <p><strong>实体外观与位置：</strong>{{ activeSpec.appearance }}</p>
        <p><strong>硬件职责：</strong>{{ activeSpec.role }}</p>
        <p><strong>CUDA 逻辑映射：</strong>{{ activeSpec.logicalMapping }}</p>
        <p class="pitfall-box"><strong>工程避坑要点：</strong>{{ activeSpec.pitfall }}</p>
        <div v-if="viewLevel === 'board'" class="drill-row">
          <button class="sim-btn primary" @click="viewLevel = 'die'; activeId = 'l2'">
            深入查看该 GPU Die 内部微架构 →
          </button>
        </div>
        <div v-else-if="viewLevel === 'die'" class="drill-row">
          <button class="sim-btn primary" @click="viewLevel = 'sm'; activeId = 'compute_cores'">
            深入查看单个 SM 内部立体车间 →
          </button>
        </div>
      </div>

      <!-- Linked Multi-Warp Zero-Overhead Latency Hiding Timeline -->
      <div class="warp-sim">
        <div class="ws-head">
          <div>
            <h5 class="ws-title">联动时序推演：Sub-core 多 Warp 零开销切换如何隐藏 400 周期显存延迟</h5>
            <span class="ws-sub">调节单个子核驻留活跃 Warp 数：<strong>{{ residentWarps }} 个 Warp ({{ residentWarps * 32 }} 线程)</strong></span>
          </div>
          <div class="ws-util">ALU 有效利用率：<strong>{{ scheduleMatrix.utilization }}%</strong></div>
        </div>
        <input v-model.number="residentWarps" type="range" min="1" max="8" step="1" class="full-range" />

        <div class="tl-scroll">
          <div class="tl-row tl-top">
            <div class="tl-lbl">子核 ALU 状态</div>
            <div class="tl-cells">
              <div v-for="(w, t) in scheduleMatrix.aluOwner" :key="t" class="tl-c" :class="w !== null ? 'c-run' : 'c-idle'">
                {{ w !== null ? `W${w}` : '空转' }}
              </div>
            </div>
          </div>
          <div v-for="(row, w) in scheduleMatrix.grid" :key="w" class="tl-row">
            <div class="tl-lbl">Warp {{ w }} (专属寄存器)</div>
            <div class="tl-cells">
              <div v-for="(st, t) in row" :key="t" class="tl-c" :class="`c-${st}`">
                {{ st === 'compute' ? '计算' : st === 'issue_load' ? '访存' : st === 'mem_wait' ? '等待' : '就绪' }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lvl-tabs, .flow-group, .part-chips, .right-ctrls { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.drill-row { margin-top: 0.65rem; display: flex; justify-content: flex-end; }
.toolbar-3d {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
  gap: 0.6rem; margin-bottom: 0.75rem;
}
.tb-lbl { font-size: 0.78rem; font-weight: 600; color: var(--ai-text-secondary); }
.explode-group { display: flex; align-items: center; gap: 0.45rem; }
.mini-range { width: 95px; accent-color: var(--vp-c-brand-1); }
.stage-shell {
  position: relative; border-radius: 6px; overflow: hidden;
  border: 1px solid var(--ai-border-strong); background: #2b2520;
}
.webgl-canvas { width: 100%; height: 390px; cursor: grab; }
.webgl-canvas:active { cursor: grabbing; }
.canvas-hud {
  position: absolute; left: 10px; bottom: 8px; padding: 0.22rem 0.6rem;
  border-radius: 4px; background: rgba(28, 25, 22, 0.78); color: #e8dfd1;
  font-size: 0.73rem; pointer-events: none;
}
.part-chips { margin: 0.75rem 0; }
.chip-btn {
  padding: 0.26rem 0.6rem; font-size: 0.76rem; border-radius: 4px; cursor: pointer;
  border: 1px solid var(--ai-border-strong); background: var(--ai-surface); color: var(--ai-text-primary);
}
.chip-btn.active { background: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); color: #faf6ed; font-weight: 600; }
.spec-panel {
  padding: 0.9rem 1.05rem; border-radius: 6px; background: var(--ai-surface);
  border: 1px solid var(--ai-border); font-size: 0.85rem; line-height: 1.65;
}
.spec-panel p { margin: 0.35rem 0; }
.spec-head {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
  gap: 0.6rem; padding-bottom: 0.6rem; margin-bottom: 0.45rem; border-bottom: 1px solid var(--ai-border);
}
.spec-badge {
  font-size: 0.7rem; font-weight: 700; padding: 0.1rem 0.45rem; border-radius: 3px;
  background: var(--ai-surface-muted); border: 1px solid var(--ai-border-strong);
}
.spec-title { margin: 0.2rem 0 0; font-size: 0.98rem; font-weight: 700; }
.spec-kpis { display: flex; flex-wrap: wrap; gap: 0.45rem; }
.kpi {
  padding: 0.25rem 0.55rem; border-radius: 4px; background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border); font-size: 0.73rem; display: flex; flex-direction: column;
}
.kpi span { color: var(--ai-text-secondary); }
.pitfall-box {
  padding: 0.45rem 0.7rem; border-radius: 4px; background: var(--ai-amber-bg);
  border-left: 3px solid var(--ai-amber);
}
.warp-sim { margin-top: 1.1rem; padding-top: 1rem; border-top: 1px dashed var(--ai-border-strong); }
.ws-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem; }
.ws-title { margin: 0; font-size: 0.92rem; font-weight: 700; }
.ws-sub { font-size: 0.8rem; color: var(--ai-text-secondary); }
.ws-util { padding: 0.3rem 0.7rem; border-radius: 4px; background: var(--ai-accent-bg); border: 1px solid var(--vp-c-brand-1); font-size: 0.82rem; }
.full-range { width: 100%; margin: 0.55rem 0; accent-color: var(--vp-c-brand-1); }
.tl-scroll { overflow-x: auto; display: flex; flex-direction: column; gap: 3px; }
.tl-row { display: grid; grid-template-columns: 140px 1fr; gap: 0.45rem; align-items: center; min-width: 580px; }
.tl-top { padding-bottom: 4px; margin-bottom: 2px; border-bottom: 1px solid var(--ai-border); }
.tl-lbl { font-size: 0.74rem; font-weight: 600; color: var(--ai-text-secondary); }
.tl-cells { display: grid; grid-template-columns: repeat(16, 1fr); gap: 3px; }
.tl-c {
  height: 24px; border-radius: 3px; font-size: 0.67rem; font-weight: 600;
  display: flex; align-items: center; justify-content: center; white-space: nowrap;
}
.c-run, .c-compute, .c-issue_load { background: #2d5a4c; color: #faf6ed; }
.c-idle { background: var(--ai-rose-bg); color: var(--ai-rose); border: 1px dashed var(--ai-rose); }
.c-mem_wait { background: var(--ai-amber-bg); color: var(--ai-amber); border: 1px solid rgba(154, 91, 19, 0.35); }
.c-ready { background: var(--ai-blue-bg); color: var(--ai-blue); }
</style>
