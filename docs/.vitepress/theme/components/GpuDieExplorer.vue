<script setup lang="ts">
import { ref, computed } from 'vue'

interface ModuleSpec {
  id: string
  name: string
  badge: string
  bandwidth: string
  latency: string
  capacity: string
  role: string
  logicalMapping: string
  pitfall: string
}

const modules: Record<string, ModuleSpec> = {
  host: {
    id: 'host',
    name: 'Host CPU 与主内存 (System DDR RAM)',
    badge: '主机端 (Host)',
    bandwidth: 'DDR5 ~ 80–120 GB/s',
    latency: '~ 80–100 ns',
    capacity: '32 GB – 1 TB',
    role: '运行操作系统、Python/C++ 宿主程序、相机/网卡驱动收包，以及向 GPU 命令队列投递几十字节的核函数工单（Kernel Launch Descriptor）。',
    logicalMapping: '宿主控制线程；存放原始输入缓冲（可分页内存 Pageable 或锁页内存 Pinned）。',
    pitfall: '误区：以为 CPU 启动核函数时会把图像切成小块挨个发给 SM。真相：数据先整块经 PCIe 搬进 GPU 显存，CPU 只传首地址指针与 Grid/Block 尺寸，由 GPU 线程自己按坐标去显存拉取（Pull 模式）。'
  },
  pcie: {
    id: 'pcie',
    name: 'PCIe 总线桥 (PCIe Gen4 / Gen5 ×16)',
    badge: '异构咽喉要道',
    bandwidth: 'Gen4 ~ 32 GB/s | Gen5 ~ 64 GB/s (单向)',
    latency: '微秒级启动开销 (~ 2–8 μs)',
    capacity: '传输通道（无存储）',
    role: '连接 CPU 主内存与 GPU 全局显存的外部桥梁（H2D / D2H 拷贝必经之路）。带宽往往只有 GPU 内部显存带宽的 1/20 ~ 1/50。',
    logicalMapping: 'cudaMemcpy / cudaMemcpyAsync (DMA 硬件引擎独立搬运)。',
    pitfall: '高频性能灾难：在推理循环中间频繁调用 .cpu() / .numpy() 把张量拷回主机看一眼再拷回 GPU，瞬间让算力卡死在狭窄的 PCIe 桥上。'
  },
  gigathread: {
    id: 'gigathread',
    name: 'GigaThread Engine (全卡硬件级 Block 调度机)',
    badge: '芯片全局总控',
    bandwidth: '全芯片硬件广播',
    latency: '纳秒级硬件派发',
    capacity: '维护全网 Grid 待派发 Block 队列',
    role: '收到 CPU 投递的核函数工单后，按各个物理 SM 当前剩余的寄存器与 Shared Memory 槽位，把逻辑 Block 动态派发到空闲 SM 上；旧 Block 退场立刻补塞新 Block。',
    logicalMapping: '逻辑层 Grid → 物理层整张 GPU 的桥梁。',
    pitfall: '程序员无法指定某个 Block 去哪号 SM，也绝不能假设不同 Block 之间有执行先后顺序（除非用 Cooperative Groups 特殊同步）。'
  },
  vram: {
    id: 'vram',
    name: '全局显存 (Global Memory · HBM3 / GDDR6)',
    badge: '片外大容量冷库',
    bandwidth: 'T4: 320 GB/s | A100: 2039 GB/s | H100: 3350 GB/s',
    latency: '~ 300 – 500 个 GPU 时钟周期（极慢！）',
    capacity: '16 GB – 80/141 GB',
    role: '存放模型权重、输入张量、KV Cache 及算子间落盘的中间激活特征图。整卡所有 SM 均可读写。',
    logicalMapping: 'cudaMalloc 分配的设备指针 d_ptr；PyTorch 中 .to("cuda") 张量的栖身之地。',
    pitfall: '这就是著名的“内存墙”现场：SM 算一次乘加只需 1~4 个周期，去显存拿一次数却要干等 400 个周期！不合并访存、不融合算子就会让核心长期饿肚子。'
  },
  l2: {
    id: 'l2',
    name: 'L2 Cache (全芯片统一二级缓存)',
    badge: '片上中转枢纽',
    bandwidth: '~ 4,000 – 12,000 GB/s',
    latency: '~ 150 – 200 个时钟周期',
    capacity: 'T4: 4 MB | L4: 48 MB | A100: 40 MB | H100: 50 MB',
    role: '横跨在所有物理 SM 与外部 HBM/GDDR 显存之间，按 128 Bytes 缓存行（32 Bytes Sector）缓冲热点权重与跨 SM 通信数据。',
    logicalMapping: '硬件自动透明缓存（现代架构支持持久化驻留提示）。',
    pitfall: 'L4 显卡虽然显存带宽仅 300 GB/s，但靠高达 48 MB 的超大 L2 Cache 命中中等规模权重，实际推理表现远超纸面显存带宽。'
  },
  sm_subcore: {
    id: 'sm_subcore',
    name: 'SM 子核 (Sub-core ×4)：Warp 调度器 + 寄存器堆 + 计算单元',
    badge: '真正干活的车间',
    bandwidth: '寄存器带宽 > 80,000 GB/s (全芯片最快)',
    latency: '1 – 4 个时钟周期',
    capacity: '每 SM 共 65,536 个 32-bit 寄存器 (256 KB，4 子核平分)',
    role: '现代单个物理 SM 内部划分为 4 个独立 Sub-core：每个子核拥有专属 Warp Scheduler、64 KB 静态寄存器堆、FP32/INT32 CUDA Cores（标量乘加）与 Tensor Cores（矩阵块乘加）。',
    logicalMapping: '逻辑 Warp (32 线程硬锁步) 绑定至某 1 个 Sub-core；单颗 Thread 对应 1 条 ALU 通道与专属静态寄存器。',
    pitfall: 'GPU 切换 Warp 为什么是 0 开销？因为所有驻留 Warp 的变量从进场起就分好了各自的静态寄存器物理槽位，切换时无需像 CPU 线程切换那样把寄存器保存/恢复到内存！'
  },
  smem: {
    id: 'smem',
    name: 'Shared Memory / L1 Data Cache (SM 内置高速共享草稿区)',
    badge: '片上可编程 SRAM',
    bandwidth: '~ 15,000 – 30,000 GB/s',
    latency: '~ 20 – 30 个时钟周期',
    capacity: '每 SM 128 KB – 256 KB（与 L1 共用物理 SRAM）',
    role: '位于单个物理 SM 底部，由该 SM 的全部 4 个 Sub-core 共享。同一 Block 内的不同 Warp 可把显存数据分块搬到这里协同复用（如矩阵分块 GEMM 与 FlashAttention）。',
    logicalMapping: 'CUDA 中的 __shared__ float tile[...]，作用域严格限于单个 Thread Block 生命周期。',
    pitfall: '若单每个 Block 申请过多 Shared Memory 或每线程占用过多寄存器，会导致 1 个 SM 能同时驻留的活跃 Warp 数量骤降（Occupancy 暴跌），无法隐藏显存延迟。'
  }
}

const activeId = ref<string>('sm_subcore')
const activeSpec = computed(() => modules[activeId.value])

// Latency Hiding Simulation State
const residentWarps = ref<number>(4)
const memLatencySlots = 6 // simplified visual slots representing 300-400 cycles of memory stall

// Build a 14-slot timeline for each warp & resulting Sub-core ALU occupancy
const scheduleMatrix = computed(() => {
  const totalSlots = 16
  const wCount = residentWarps.value
  // Each warp state per slot: 'compute' | 'mem_wait' | 'ready_queue'
  // Simple realistic scheduler simulation:
  // Every warp executes 1 compute instruction (address/prep), issues 1 Global Load (stalls for 6 slots), then executes 2 fused compute instructions!
  const warpPhases = Array.from({ length: wCount }, () => ({
    pc: 0, // 0: addr_calc (1 slot), 1: load_issue (1 slot -> wait 6), 2: fused_alu_1, 3: fused_alu_2, 4: store (done, loops next batch)
    waitRemaining: 0
  }))

  const grid: string[][] = Array.from({ length: wCount }, () => Array(totalSlots).fill('idle'))
  const aluOwner: (number | null)[] = Array(totalSlots).fill(null)

  for (let t = 0; t < totalSlots; t++) {
    // Tick down memory waits first (for waits started before this cycle)
    // Pick first ready warp in round-robin / greedy order
    let issuedWarp: number | null = null
    for (let w = 0; w < wCount; w++) {
      if (warpPhases[w].waitRemaining === 0) {
        issuedWarp = w
        break
      }
    }

    for (let w = 0; w < wCount; w++) {
      if (warpPhases[w].waitRemaining > 0) {
        grid[w][t] = 'mem_wait'
        warpPhases[w].waitRemaining--
      } else if (w === issuedWarp) {
        aluOwner[t] = w
        const pc = warpPhases[w].pc
        if (pc === 1) {
          grid[w][t] = 'issue_load'
          warpPhases[w].waitRemaining = memLatencySlots
          warpPhases[w].pc = 2
        } else {
          grid[w][t] = 'compute'
          warpPhases[w].pc = (pc + 1) % 5
        }
      } else {
        grid[w][t] = 'ready'
      }
    }
  }

  const busySlots = aluOwner.filter(x => x !== null).length
  const utilization = Math.round((busySlots / totalSlots) * 100)
  return { grid, aluOwner, utilization }
})
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">交互式硬件建模 1-A</span>
        <h4 class="sim-title">GPU 芯片微架构分层解剖台 & Warp 零开销延迟隐藏推演</h4>
      </div>
      <span class="hint-pill">点击任意硬件模块查看物理参数与映射关系</span>
    </div>

    <div class="sim-body">
      <!-- Part 1: Interactive Spatial Hardware Blueprint -->
      <div class="die-layout">
        <!-- Left Host Box -->
        <div
          class="hw-box host-box"
          :class="{ selected: activeId === 'host' }"
          @click="activeId = 'host'"
        >
          <div class="hw-box-label">Host 主机侧</div>
          <div class="hw-box-main">CPU + DDR 主内存</div>
          <div class="hw-box-sub">投递核函数工单 / 存原始数据</div>
        </div>

        <!-- PCIe Bridge -->
        <div
          class="hw-box pcie-box"
          :class="{ selected: activeId === 'pcie' }"
          @click="activeId = 'pcie'"
        >
          <div class="pcie-arrows">⇄</div>
          <div class="hw-box-main">PCIe 总线</div>
          <div class="hw-box-sub">32~64 GB/s</div>
        </div>

        <!-- GPU Package Die -->
        <div class="gpu-package">
          <div class="gpu-pkg-title">NVIDIA GPU 物理硅片封装 (Device)</div>

          <div
            class="hw-box giga-bar"
            :class="{ selected: activeId === 'gigathread' }"
            @click="activeId = 'gigathread'"
          >
            <strong>GigaThread Engine</strong> · 全卡硬件级 Block 叫号派发机 (Grid → SMs)
          </div>

          <!-- Inside zoomed SM -->
          <div class="sm-zoom-frame">
            <div class="sm-frame-header">
              <span>单个物理 SM 放大视图 (全卡共数十～上百个并列 SM)</span>
              <span class="sm-tag">Thread Block 驻留载体</span>
            </div>

            <div
              class="subcores-grid"
              :class="{ selected: activeId === 'sm_subcore' }"
              @click="activeId = 'sm_subcore'"
            >
              <div v-for="idx in 4" :key="idx" class="subcore-cell">
                <div class="sc-title">Sub-core {{ idx - 1 }}</div>
                <div class="sc-part">Warp 调度器 (PC)</div>
                <div class="sc-part highlight-reg">静态寄存器堆 (64 KB)</div>
                <div class="sc-part">CUDA Cores + Tensor Cores</div>
              </div>
            </div>

            <div
              class="hw-box smem-bar"
              :class="{ selected: activeId === 'smem' }"
              @click="activeId = 'smem'"
            >
              <strong>Shared Memory / L1 Data Cache (128~256 KB SRAM)</strong> · 全 SM 4 个子核高速共享
            </div>
          </div>

          <div
            class="hw-box l2-bar"
            :class="{ selected: activeId === 'l2' }"
            @click="activeId = 'l2'"
          >
            <strong>全芯片统一 L2 Cache (4~50 MB)</strong> · 跨 SM 高速数据中转站
          </div>

          <div
            class="hw-box vram-bar"
            :class="{ selected: activeId === 'vram' }"
            @click="activeId = 'vram'"
          >
            <strong>全局显存 Global Memory (HBM / GDDR6 · 320~3350 GB/s)</strong> · 延迟高达 300~500 周期
          </div>
        </div>
      </div>

      <!-- Detail Inspector Panel -->
      <div class="spec-inspector">
        <div class="spec-top">
          <div>
            <span class="spec-badge">{{ activeSpec.badge }}</span>
            <h5 class="spec-name">{{ activeSpec.name }}</h5>
          </div>
          <div class="spec-metrics">
            <div class="metric-chip"><span>典型带宽</span><strong>{{ activeSpec.bandwidth }}</strong></div>
            <div class="metric-chip"><span>访问延迟</span><strong>{{ activeSpec.latency }}</strong></div>
            <div class="metric-chip"><span>容量量级</span><strong>{{ activeSpec.capacity }}</strong></div>
          </div>
        </div>
        <div class="spec-details">
          <p><strong>物理职责：</strong>{{ activeSpec.role }}</p>
          <p><strong>软件逻辑映射：</strong>{{ activeSpec.logicalMapping }}</p>
          <p class="pitfall-line"><strong>工程避坑指南：</strong>{{ activeSpec.pitfall }}</p>
        </div>
      </div>

      <!-- Part 2: Warp Zero-Overhead Latency Hiding Simulator -->
      <div class="latency-sim">
        <div class="lat-header">
          <div>
            <h5 class="lat-title">动态推演：为什么显存慢达 400 周期，GPU 却能不卡顿？（多 Warp 零开销延迟隐藏）</h5>
            <p class="lat-desc">拖动滑块改变单个 Sub-core 上同时驻留的活跃 Warp 数量，观察计算单元（ALU）是否还会因为等待显存而空转：</p>
          </div>
          <div class="util-meter" :class="scheduleMatrix.utilization >= 85 ? 'good' : scheduleMatrix.utilization >= 50 ? 'mid' : 'bad'">
            <span>计算单元有效利用率</span>
            <strong>{{ scheduleMatrix.utilization }}%</strong>
          </div>
        </div>

        <div class="slider-row">
          <label>当前 Sub-core 驻留活跃 Warp 数：<strong>{{ residentWarps }} 个 Warp ({{ residentWarps * 32 }} 线程)</strong></label>
          <input v-model.number="residentWarps" type="range" min="1" max="8" step="1" class="range-input" />
        </div>

        <div class="timeline-wrap">
          <div class="tl-row alu-summary-row">
            <div class="tl-label">Sub-core ALU 状态</div>
            <div class="tl-slots">
              <div
                v-for="(owner, t) in scheduleMatrix.aluOwner"
                :key="t"
                class="tl-cell"
                :class="owner !== null ? 'cell-active' : 'cell-bubble'"
              >
                {{ owner !== null ? `W${owner}` : '空转' }}
              </div>
            </div>
          </div>

          <div v-for="(row, w) in scheduleMatrix.grid" :key="w" class="tl-row">
            <div class="tl-label">Warp {{ w }} (专属寄存器)</div>
            <div class="tl-slots">
              <div
                v-for="(st, t) in row"
                :key="t"
                class="tl-cell"
                :class="`st-${st}`"
              >
                <span v-if="st === 'compute'">计算</span>
                <span v-else-if="st === 'issue_load'">访存</span>
                <span v-else-if="st === 'mem_wait'">等待</span>
                <span v-else>就绪</span>
              </div>
            </div>
          </div>
        </div>

        <div class="tl-legend">
          <span><i class="dot d-compute"></i>ALU 锁步计算 / 发起访存</span>
          <span><i class="dot d-wait"></i>等待显存数据返回（约 300~500 周期）</span>
          <span><i class="dot d-ready"></i>寄存器数据已就绪（排队候命）</span>
          <span><i class="dot d-bubble"></i>硬件计算单元饿肚子空转（Bubble）</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hint-pill {
  font-size: 0.76rem;
  color: var(--ai-text-secondary);
}
.die-layout {
  display: grid;
  grid-template-columns: 150px 88px 1fr;
  gap: 0.65rem;
  align-items: stretch;
}
@media (max-width: 820px) {
  .die-layout {
    grid-template-columns: 1fr;
  }
}
.hw-box {
  border: 1.5px solid var(--ai-border-strong);
  border-radius: 10px;
  padding: 0.6rem 0.75rem;
  background: var(--ai-surface);
  cursor: pointer;
  transition: all 0.16s ease;
  font-size: 0.82rem;
}
.hw-box:hover,
.subcores-grid:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-1px);
}
.hw-box.selected,
.subcores-grid.selected {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 2px var(--vp-c-brand-soft);
  background: var(--ai-accent-bg);
}
.host-box,
.pcie-box {
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: center;
}
.pcie-arrows {
  font-size: 1.3rem;
  font-weight: 700;
  color: var(--ai-amber);
}
.hw-box-label {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--ai-text-secondary);
}
.hw-box-main {
  font-weight: 700;
  font-size: 0.88rem;
  margin: 0.25rem 0;
  color: var(--ai-text-primary);
}
.hw-box-sub {
  font-size: 0.74rem;
  color: var(--ai-text-secondary);
}
.gpu-package {
  border: 2px solid var(--vp-c-brand-1);
  border-radius: 12px;
  padding: 0.75rem;
  background: var(--ai-surface);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
.gpu-pkg-title {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--vp-c-brand-1);
  letter-spacing: 0.03em;
}
.giga-bar,
.smem-bar,
.l2-bar,
.vram-bar {
  text-align: center;
  padding: 0.48rem 0.65rem;
}
.vram-bar {
  border-color: var(--ai-amber);
}
.sm-zoom-frame {
  border: 1.5px dashed var(--ai-border-strong);
  border-radius: 10px;
  padding: 0.6rem;
  background: var(--ai-surface-elevated);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.sm-frame-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--ai-text-secondary);
}
.sm-tag {
  font-size: 0.7rem;
  padding: 0.1rem 0.45rem;
  border-radius: 4px;
  background: var(--ai-blue-bg);
  color: var(--ai-blue);
}
.subcores-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.45rem;
  padding: 0.45rem;
  border-radius: 8px;
  border: 1.5px solid var(--ai-border);
  cursor: pointer;
  transition: all 0.16s ease;
}
@media (max-width: 680px) {
  .subcores-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
.subcore-cell {
  border: 1px solid var(--ai-border);
  border-radius: 6px;
  padding: 0.4rem;
  background: var(--ai-surface);
  text-align: center;
}
.sc-title {
  font-size: 0.74rem;
  font-weight: 700;
  color: var(--vp-c-brand-1);
  margin-bottom: 0.25rem;
}
.sc-part {
  font-size: 0.68rem;
  padding: 0.18rem 0.25rem;
  margin-top: 0.2rem;
  border-radius: 4px;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border);
}
.highlight-reg {
  border-color: var(--ai-blue);
  color: var(--ai-blue);
  font-weight: 600;
}

/* Inspector */
.spec-inspector {
  margin-top: 1rem;
  padding: 1rem 1.15rem;
  border-radius: 10px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
}
.spec-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid var(--ai-border);
}
.spec-badge {
  display: inline-block;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.12rem 0.5rem;
  border-radius: 4px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}
.spec-name {
  margin: 0.25rem 0 0;
  font-size: 1rem;
  font-weight: 700;
}
.spec-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.metric-chip {
  padding: 0.3rem 0.65rem;
  border-radius: 8px;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border);
  display: flex;
  flex-direction: column;
  font-size: 0.74rem;
}
.metric-chip span {
  color: var(--ai-text-secondary);
}
.metric-chip strong {
  color: var(--ai-text-primary);
  font-size: 0.8rem;
}
.spec-details {
  margin-top: 0.75rem;
  font-size: 0.86rem;
  line-height: 1.65;
}
.spec-details p {
  margin: 0.35rem 0;
}
.pitfall-line {
  padding: 0.45rem 0.7rem;
  border-radius: 6px;
  background: var(--ai-amber-bg);
  border-left: 3px solid var(--ai-amber);
}

/* Latency Hiding Sim */
.latency-sim {
  margin-top: 1.25rem;
  padding-top: 1.15rem;
  border-top: 1px dashed var(--ai-border-strong);
}
.lat-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.8rem;
}
.lat-title {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 700;
}
.lat-desc {
  margin: 0.25rem 0 0;
  font-size: 0.82rem;
  color: var(--ai-text-secondary);
}
.util-meter {
  padding: 0.45rem 0.9rem;
  border-radius: 10px;
  text-align: center;
  border: 1.5px solid var(--ai-border);
}
.util-meter span {
  display: block;
  font-size: 0.72rem;
}
.util-meter strong {
  font-size: 1.25rem;
}
.util-meter.good {
  background: rgba(16, 185, 129, 0.12);
  border-color: #10b981;
  color: #10b981;
}
.util-meter.mid {
  background: var(--ai-amber-bg);
  border-color: var(--ai-amber);
  color: var(--ai-amber);
}
.util-meter.bad {
  background: var(--ai-rose-bg);
  border-color: var(--ai-rose);
  color: var(--ai-rose);
}
.slider-row {
  margin: 0.85rem 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  font-size: 0.85rem;
}
.range-input {
  flex: 1;
  min-width: 180px;
  accent-color: var(--vp-c-brand-1);
}
.timeline-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  overflow-x: auto;
  padding-bottom: 0.3rem;
}
.tl-row {
  display: grid;
  grid-template-columns: 150px 1fr;
  gap: 0.5rem;
  align-items: center;
  min-width: 660px;
}
.alu-summary-row {
  padding-bottom: 0.35rem;
  margin-bottom: 0.2rem;
  border-bottom: 1px solid var(--ai-border);
}
.tl-label {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--ai-text-secondary);
}
.tl-slots {
  display: grid;
  grid-template-columns: repeat(16, 1fr);
  gap: 3px;
}
.tl-cell {
  height: 26px;
  border-radius: 4px;
  font-size: 0.68rem;
  font-weight: 600;
  white-space: nowrap;
  display: flex;
  align-items: center;
  justify-content: center;
}
.cell-active,
.st-compute,
.st-issue_load {
  background: #0d9488;
  color: #ffffff;
}
.cell-bubble {
  background: rgba(244, 63, 94, 0.2);
  color: var(--ai-rose);
  border: 1px dashed var(--ai-rose);
}
.st-mem_wait {
  background: var(--ai-amber-bg);
  color: var(--ai-amber);
  border: 1px solid rgba(217, 119, 6, 0.35);
}
.st-ready {
  background: var(--ai-blue-bg);
  color: var(--ai-blue);
}
.tl-legend {
  margin-top: 0.65rem;
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  font-size: 0.76rem;
  color: var(--ai-text-secondary);
}
.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 3px;
  margin-right: 5px;
  vertical-align: middle;
}
.d-compute { background: #0d9488; }
.d-wait { background: #f59e0b; }
.d-ready { background: #3b82f6; }
.d-bubble { background: #f43f5e; }
</style>
