<script setup lang="ts">
import { ref, computed } from 'vue'

const activeTab = ref<'coalesce' | 'stream'>('coalesce')

// Tab A: Memory Coalescing (16 threads mapped onto 48 float slots = 6 x 32-Byte DRAM sectors, 8 floats per sector)
const strideMode = ref<'s1' | 's3' | 's6'>('s1')

const strideConfig = computed(() => {
  if (strideMode.value === 's1') {
    return {
      stride: 1,
      title: '连续合并访存 (Stride = 1 · 如 NCHW 同通道相邻像素)',
      desc: '相邻线程读取物理上紧挨着的 float32 地址（T0→0, T1→1 ... T15→15），刚好填满前 2 个 32-Byte 显存扇区，0 字节浪费！'
    }
  }
  if (strideMode.value === 's3') {
    return {
      stride: 3,
      title: 'RGB 交错跨步访存 (Stride = 3 · 如直接按通道跳读 HWC 图像)',
      desc: '每个线程跳过 G/B 去抓 R（T0→0, T1→3, T2→6...），请求散落在 6 个扇区里，硬件被迫整扇区拉取，2/3 的总线带宽被浪费！'
    }
  }
  return {
    stride: 6,
    title: '大跨步离散访存 (Stride = 6+ · 如未分块直接按列读大矩阵)',
    desc: '线程访问地址严重分散，几乎每次读取都触发独立显存扇区事务，有效带宽利用率跌至谷底！'
  }
})

// 6 sectors * 8 float elements = 48 elements (capped wrap or clamp)
const accessedIndices = computed(() => {
  const s = strideConfig.value.stride
  const set = new Set<number>()
  for (let t = 0; t < 16; t++) {
    const addr = t * s
    if (addr < 48) set.add(addr)
  }
  return set
})

// For stride 6, some threads go up to 90 -> total unique 8-float sectors touched across full 16 threads:
const touchedSectorCount = computed(() => {
  const s = strideConfig.value.stride
  const sectors = new Set<number>()
  for (let t = 0; t < 16; t++) {
    sectors.add(Math.floor((t * s) / 8))
  }
  return sectors.size
})

const busEfficiency = computed(() => {
  // Useful bytes: 16 threads * 4B = 64 Bytes. Transferred bytes: touchedSectorCount * 32B.
  return Math.round((64 / (touchedSectorCount.value * 32)) * 100)
})

// Tab B: Async Stream & Kernel Fusion Evolution
const stageIdx = ref<number>(0)

interface OptStage {
  name: string
  latMs: number
  p99Ms: number
  vramTrips: number
  summary: string
  cpuBlocks: { label: string; left: number; width: number; color: string }[]
  pcieBlocks: { label: string; left: number; width: number; color: string }[]
  gpuBlocks: { label: string; left: number; width: number; color: string }[]
}

const stages: OptStage[] = [
  {
    name: '阶段 0：可分页内存同步拷贝 + 4 个散装算子',
    latMs: 6.8,
    p99Ms: 15.4,
    vramTrips: 8,
    summary: 'Pageable 内存必须先在 CPU 内核态临时拷一份到锁页缓冲才能上 DMA；且 4 个独立算子（转浮点/缩放/减均值/转置）反复读写显存 8 趟，全程串行等待。',
    cpuBlocks: [
      { label: 'CPU 临时拷贝+阻塞等 H2D', left: 0, width: 32, color: 'amber' },
      { label: '发射 K1..K4 (间隙气泡)', left: 33, width: 42, color: 'blue' },
      { label: '同步阻塞等结果', left: 76, width: 22, color: 'rose' }
    ],
    pcieBlocks: [
      { label: '慢速同步 H2D (含二次拷贝)', left: 10, width: 22, color: 'amber' }
    ],
    gpuBlocks: [
      { label: 'K1', left: 35, width: 10, color: 'teal' },
      { label: 'K2', left: 48, width: 10, color: 'teal' },
      { label: 'K3', left: 61, width: 10, color: 'teal' },
      { label: 'K4', left: 74, width: 12, color: 'teal' }
    ]
  },
  {
    name: '阶段 1：启用锁页内存 (Pinned Memory) DMA 直通',
    latMs: 4.6,
    p99Ms: 8.9,
    vramTrips: 8,
    summary: '用 cudaMallocHost 锁定物理内存页，操作系统承诺绝不换出到磁盘，GPU DMA 引擎直接按物理地址满速拉取，省掉 CPU 临时拷贝并解锁异步传输前提。',
    cpuBlocks: [
      { label: '发起异步 DMA (立即返回)', left: 0, width: 8, color: 'blue' },
      { label: '逐个发射 K1..K4', left: 20, width: 36, color: 'blue' }
    ],
    pcieBlocks: [
      { label: 'Pinned DMA 满速 H2D', left: 4, width: 15, color: 'teal' }
    ],
    gpuBlocks: [
      { label: 'K1', left: 21, width: 9, color: 'teal' },
      { label: 'K2', left: 32, width: 9, color: 'teal' },
      { label: 'K3', left: 43, width: 9, color: 'teal' },
      { label: 'K4', left: 54, width: 10, color: 'teal' }
    ]
  },
  {
    name: '阶段 2：手写单核寄存器融合 (Kernel Fusion)',
    latMs: 2.1,
    p99Ms: 3.5,
    vramTrips: 2,
    summary: '将“uint8 读取 → /255 → 减均值除方差 → HWC 转 NCHW”焊进 1 个核函数：只读 1 次显存原图，中间值全留 SM 静态寄存器，写回 1 次显存，显存往返从 8 趟骤降至 2 趟！',
    cpuBlocks: [
      { label: '投递 DMA + 融合核 + 主干网', left: 0, width: 16, color: 'blue' }
    ],
    pcieBlocks: [
      { label: '紧凑 uint8 DMA H2D', left: 3, width: 12, color: 'teal' }
    ],
    gpuBlocks: [
      { label: 'FusedPreprocess (单核)', left: 16, width: 9, color: 'purple' },
      { label: '主干网络推理', left: 26, width: 20, color: 'teal' }
    ]
  },
  {
    name: '阶段 3：双 cudaStream_t 流水重叠 + CUDA Graph',
    latMs: 1.35,
    p99Ms: 1.52,
    vramTrips: 2,
    summary: 'Stream 1 在 GPU SM 上计算第 N 帧的同时，PCIe DMA 引擎在 Stream 2 上并发搬运第 N+1 帧（传输与计算硬件级重叠）；配合 CUDA Graph 单次提交整图，彻底削平 CPU 发射毛刺！',
    cpuBlocks: [
      { label: 'GraphLaunch F1', left: 0, width: 6, color: 'purple' },
      { label: 'GraphLaunch F2', left: 14, width: 6, color: 'purple' },
      { label: 'CPU 空闲跑控制律', left: 22, width: 40, color: 'green' }
    ],
    pcieBlocks: [
      { label: 'Stream1: H2D(帧1)', left: 2, width: 11, color: 'teal' },
      { label: 'Stream2: H2D(帧2) 并行重叠!', left: 15, width: 11, color: 'purple' }
    ],
    gpuBlocks: [
      { label: 'Stream1: 帧1 融合+推理', left: 14, width: 20, color: 'teal' },
      { label: 'Stream2: 帧2 融合+推理 (无缝衔接)', left: 34, width: 20, color: 'purple' }
    ]
  }
]

const curStage = computed(() => stages[stageIdx.value])
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">交互式系统建模 2</span>
        <h4 class="sim-title">CUDA Warp 合并访存事务 & 异构异步流重叠建模台</h4>
      </div>
      <div class="tab-switch">
        <button class="sim-btn" :class="{ active: activeTab === 'coalesce' }" @click="activeTab = 'coalesce'">Warp 合并访存建模</button>
        <button class="sim-btn" :class="{ active: activeTab === 'stream' }" @click="activeTab = 'stream'">Pinned + 融合 + 异步流时间轴</button>
      </div>
    </div>

    <!-- Tab A: Memory Coalescing -->
    <div class="sim-body" v-if="activeTab === 'coalesce'">
      <div class="btn-row">
        <button class="sim-btn" :class="{ active: strideMode === 's1' }" @click="strideMode = 's1'">连续合并访存 (Stride=1)</button>
        <button class="sim-btn" :class="{ active: strideMode === 's3' }" @click="strideMode = 's3'">RGB 交错跳读 (Stride=3)</button>
        <button class="sim-btn" :class="{ active: strideMode === 's6' }" @click="strideMode = 's6'">列跨步离散访存 (Stride=6)</button>
      </div>

      <div class="coal-stats">
        <div class="c-stat">
          <span>16 个线程请求有效数据</span>
          <strong>64 Bytes (16 × float32)</strong>
        </div>
        <div class="c-stat">
          <span>触发硬件 32B 显存扇区事务数</span>
          <strong :class="touchedSectorCount <= 2 ? 'txt-ok' : 'txt-bad'">{{ touchedSectorCount }} 次 DRAM 扇区传输 ({{ touchedSectorCount * 32 }} Bytes)</strong>
        </div>
        <div class="c-stat">
          <span>显存总线有效带宽利用率</span>
          <strong :class="busEfficiency >= 80 ? 'txt-ok' : 'txt-bad'">{{ busEfficiency }}%</strong>
        </div>
      </div>

      <p class="coal-desc">{{ strideConfig.desc }}</p>

      <!-- Visual Sectors -->
      <div class="sectors-grid">
        <div
          v-for="sec in 6"
          :key="sec"
          class="sector-box"
          :class="{ 'sec-active': Array.from({ length: 8 }, (_, k) => (sec - 1) * 8 + k).some(idx => accessedIndices.has(idx)) }"
        >
          <div class="sec-head">
            <span>DRAM 扇区 #{{ sec - 1 }} (32 Bytes 最小突发传输粒度)</span>
          </div>
          <div class="word-cells">
            <div
              v-for="k in 8"
              :key="k"
              class="word-cell"
              :class="{ hit: accessedIndices.has((sec - 1) * 8 + (k - 1)) }"
            >
              [{{ (sec - 1) * 8 + (k - 1) }}]
            </div>
          </div>
        </div>
      </div>
      <p class="micro-note">
        注：绿色格为线程真正需要的 4B 元素；但只要扇区内有 <strong>哪怕 1 个格被命中</strong>，显存控制器就必须把整个橙框扇区（32 Bytes）搬上总线！
      </p>
    </div>

    <!-- Tab B: Stream & Fusion Timeline -->
    <div class="sim-body" v-else>
      <div class="stage-tabs">
        <button
          v-for="(st, i) in stages"
          :key="st.name"
          class="sim-btn"
          :class="{ active: stageIdx === i }"
          @click="stageIdx = i"
        >
          {{ i }}. {{ st.name.split('：')[1] }}
        </button>
      </div>

      <div class="coal-stats">
        <div class="c-stat">
          <span>单帧平均端到端延迟 (Mean)</span>
          <strong class="txt-ok">{{ curStage.latMs }} ms</strong>
        </div>
        <div class="c-stat">
          <span>P99 尾延迟 (控制抖动指标)</span>
          <strong :class="curStage.p99Ms < 4 ? 'txt-ok' : 'txt-bad'">{{ curStage.p99Ms }} ms</strong>
        </div>
        <div class="c-stat">
          <span>预处理阶段显存读写趟数</span>
          <strong>{{ curStage.vramTrips }} 趟</strong>
        </div>
      </div>

      <p class="coal-desc">{{ curStage.summary }}</p>

      <div class="tracks-box">
        <div class="track-row">
          <div class="track-name">Host CPU 线程轨</div>
          <div class="track-canvas">
            <div
              v-for="(b, idx) in curStage.cpuBlocks"
              :key="idx"
              class="t-bar"
              :class="`bar-${b.color}`"
              :style="{ left: b.left + '%', width: b.width + '%' }"
            >
              {{ b.label }}
            </div>
          </div>
        </div>

        <div class="track-row">
          <div class="track-name">PCIe DMA 传输轨</div>
          <div class="track-canvas">
            <div
              v-for="(b, idx) in curStage.pcieBlocks"
              :key="idx"
              class="t-bar"
              :class="`bar-${b.color}`"
              :style="{ left: b.left + '%', width: b.width + '%' }"
            >
              {{ b.label }}
            </div>
          </div>
        </div>

        <div class="track-row">
          <div class="track-name">GPU SM 计算轨</div>
          <div class="track-canvas">
            <div
              v-for="(b, idx) in curStage.gpuBlocks"
              :key="idx"
              class="t-bar"
              :class="`bar-${b.color}`"
              :style="{ left: b.left + '%', width: b.width + '%' }"
            >
              {{ b.label }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tab-switch,
.btn-row,
.stage-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.coal-stats {
  margin: 0.9rem 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.65rem;
}
@media (max-width: 720px) {
  .coal-stats {
    grid-template-columns: 1fr;
  }
}
.c-stat {
  padding: 0.65rem 0.85rem;
  border-radius: 10px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}
.c-stat span {
  font-size: 0.75rem;
  color: var(--ai-text-secondary);
}
.c-stat strong {
  font-size: 0.96rem;
}
.txt-ok { color: #10b981; }
.txt-bad { color: var(--ai-rose); }
.coal-desc {
  font-size: 0.86rem;
  margin: 0.5rem 0 0.9rem;
  line-height: 1.65;
}
.sectors-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.65rem;
}
@media (max-width: 720px) {
  .sectors-grid {
    grid-template-columns: 1fr;
  }
}
.sector-box {
  padding: 0.55rem 0.7rem;
  border-radius: 8px;
  border: 1.5px solid var(--ai-border);
  background: var(--ai-surface);
  opacity: 0.65;
  transition: all 0.16s ease;
}
.sector-box.sec-active {
  opacity: 1;
  border-color: var(--ai-amber);
  background: var(--ai-amber-bg);
}
.sec-head {
  font-size: 0.72rem;
  font-weight: 700;
  margin-bottom: 0.35rem;
  color: var(--ai-text-secondary);
}
.word-cells {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 3px;
}
.word-cell {
  padding: 0.25rem 0;
  text-align: center;
  font-size: 0.68rem;
  border-radius: 4px;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border);
}
.word-cell.hit {
  background: #10b981;
  color: #ffffff;
  border-color: #059669;
  font-weight: 700;
}
.micro-note {
  margin: 0.75rem 0 0;
  font-size: 0.78rem;
  color: var(--ai-text-secondary);
}

/* Timeline Tracks */
.tracks-box {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.85rem;
  border-radius: 10px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
  overflow-x: auto;
}
.track-row {
  display: grid;
  grid-template-columns: 125px 1fr;
  gap: 0.6rem;
  align-items: center;
  min-width: 600px;
}
.track-name {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--ai-text-secondary);
}
.track-canvas {
  position: relative;
  height: 34px;
  background: var(--ai-surface-elevated);
  border-radius: 6px;
  border: 1px dashed var(--ai-border-strong);
}
.t-bar {
  position: absolute;
  top: 3px;
  bottom: 3px;
  border-radius: 5px;
  font-size: 0.7rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #ffffff;
}
.bar-amber { background: #d97706; }
.bar-blue { background: #2563eb; }
.bar-rose { background: #e11d48; }
.bar-teal { background: #0d9488; }
.bar-purple { background: #7c3aed; }
.bar-green { background: #10b981; }
</style>
