<script setup lang="ts">
import { ref, computed } from 'vue'

const activeTab = ref<'kv' | 'batch'>('kv')

interface ModelArch {
  name: string
  paramsB: number
  layers: number
  kvHeads: number
  headDim: number
  archNote: string
}

const models: ModelArch[] = [
  { name: '7B 标准 MHA (32 KV 头)', paramsB: 7, layers: 32, kvHeads: 32, headDim: 128, archNote: '早期 Llama-7B 结构：每个注意力头都保留独立 K/V，长文本下 KV Cache 极易反超权重本身！' },
  { name: '8B 现代 GQA (8 KV 头)', paramsB: 8, layers: 32, kvHeads: 8, headDim: 128, archNote: '分组查询注意力 (Grouped-Query Attention)：每 4 个 Query 头共享 1 组 K/V，KV Cache 直接砍掉 75%！' },
  { name: '70B 旗舰 GQA (8 KV 头)', paramsB: 70, layers: 80, kvHeads: 8, headDim: 128, archNote: '单套 FP16 权重即高达 140 GB，必须多卡张量并行或量化才能装入 80 GB A100/H100。' }
]

const modelIdx = ref(1)
const kvBytes = ref(2) // 2 for FP16, 1 for FP8/INT8
const maxSeqLen = ref(8192)
const batchSize = ref(16)
const usePaged = ref(true)

const curModel = computed(() => models[modelIdx.value])

// Weight memory in GB (FP16 weights = 2 bytes/param)
const weightGB = computed(() => Number((curModel.value.paramsB * 2).toFixed(1)))

// Actual active tokens on average across requests ~ 45% of maxSeqLen
const fullReservedKvGB = computed(() => {
  // 2 (K+V) * layers * kvHeads * headDim * maxSeqLen * batchSize * kvBytes
  const bytes =
    2 *
    curModel.value.layers *
    curModel.value.kvHeads *
    curModel.value.headDim *
    maxSeqLen.value *
    batchSize.value *
    kvBytes.value
  return Number((bytes / 1024 ** 3).toFixed(2))
})

const actualUsedKvGB = computed(() => {
  // With PagedAttention, only actual generated tokens + tiny <4% last-block waste
  return Number((fullReservedKvGB.value * 0.44).toFixed(2))
})

const wastedFragGB = computed(() => {
  return usePaged.value ? Number((actualUsedKvGB.value * 0.04).toFixed(2)) : Number((fullReservedKvGB.value - actualUsedKvGB.value).toFixed(2))
})

const totalVramGB = computed(() => {
  return Number((weightGB.value + actualUsedKvGB.value + wastedFragGB.value + 1.5).toFixed(2))
})

// Tab B: Static Batching vs Continuous Batching
// 8 iteration steps, 3 GPU batch lanes
const staticGrid = [
  ['Req A (生成完)', 'Req A', 'Req A (EOS)', '空闲等待气泡', '空闲等待气泡', '空闲等待气泡', '空闲等待气泡', 'Req D (新批次)'],
  ['Req B (长回答)', 'Req B', 'Req B', 'Req B', 'Req B', 'Req B', 'Req B (EOS)', 'Req E (新批次)'],
  ['Req C', 'Req C', 'Req C', 'Req C (EOS)', '空闲等待气泡', '空闲等待气泡', '空闲等待气泡', 'Req F (新批次)']
]

const continuousGrid = [
  ['Req A', 'Req A', 'Req A (EOS)', 'Req D (立刻插队!)', 'Req D', 'Req D (EOS)', 'Req G (无缝接力!)', 'Req G'],
  ['Req B', 'Req B', 'Req B', 'Req B', 'Req B', 'Req B', 'Req B (EOS)', 'Req H (立刻插队!)'],
  ['Req C', 'Req C', 'Req C', 'Req C (EOS)', 'Req E (立刻插队!)', 'Req E', 'Req E', 'Req E']
]

const isContinuous = ref(true)
const activeGrid = computed(() => (isContinuous.value ? continuousGrid : staticGrid))
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">交互式服务建模 4</span>
        <h4 class="sim-title">LLM KV Cache 显存账本、PagedAttention 与连续批处理实验室</h4>
      </div>
      <div class="tab-switch">
        <button class="sim-btn" :class="{ active: activeTab === 'kv' }" @click="activeTab = 'kv'">KV Cache & PagedAttention</button>
        <button class="sim-btn" :class="{ active: activeTab === 'batch' }" @click="activeTab = 'batch'">静态批处理 vs Continuous Batching</button>
      </div>
    </div>

    <!-- Tab A: KV Cache & PagedAttention -->
    <div class="sim-body" v-if="activeTab === 'kv'">
      <div class="ctrl-row">
        <div class="ctrl-col">
          <label class="c-lbl">模型结构选择</label>
          <div class="btn-row">
            <button
              v-for="(m, i) in models"
              :key="m.name"
              class="sim-btn"
              :class="{ active: modelIdx === i }"
              @click="modelIdx = i"
            >
              {{ m.name }}
            </button>
          </div>
        </div>

        <div class="ctrl-col">
          <label class="c-lbl">KV Cache 存储精度 & 显存管理机制</label>
          <div class="btn-row">
            <button class="sim-btn" :class="{ active: kvBytes === 2 }" @click="kvBytes = 2">FP16 KV (2B)</button>
            <button class="sim-btn" :class="{ active: kvBytes === 1 }" @click="kvBytes = 1">FP8 / INT8 KV (1B)</button>
            <button class="sim-btn" :class="{ active: !usePaged }" @click="usePaged = false">传统连续预留</button>
            <button class="sim-btn" :class="{ active: usePaged }" @click="usePaged = true">PagedAttention 分页</button>
          </div>
        </div>
      </div>

      <div class="sliders-box">
        <div class="sl-item">
          <span>最大上下文长度 (Max Context)：<strong>{{ maxSeqLen }} Tokens</strong></span>
          <input v-model.number="maxSeqLen" type="range" min="2048" max="32768" step="2048" class="range-input" />
        </div>
        <div class="sl-item">
          <span>并发请求数 (Batch Size)：<strong>{{ batchSize }} 路并发</strong></span>
          <input v-model.number="batchSize" type="range" min="1" max="32" step="1" class="range-input" />
        </div>
      </div>

      <p class="arch-tip">{{ curModel.archNote }}</p>

      <!-- VRAM Breakdown Meter vs 80GB A100 -->
      <div class="vram-meter-card">
        <div class="vm-head">
          <span>总显存占用账本（对比单卡 80 GB A100 / H100 容量红线）</span>
          <strong :class="totalVramGB > 80 ? 'oom-txt' : 'ok-txt'">
            总计 {{ totalVramGB }} GB {{ totalVramGB > 80 ? '⚠️ 超出 80GB 触发 OOM 崩溃！' : '✅ 单卡可容纳' }}
          </strong>
        </div>

        <div class="stack-bar">
          <div class="seg seg-weight" :style="{ width: Math.min(100, (weightGB / 80) * 100) + '%' }" :title="`FP16 权重 ${weightGB} GB`">
            <span v-if="(weightGB / 80) * 100 >= 14">权重 {{ weightGB }}G</span>
          </div>
          <div class="seg seg-kv" :style="{ width: Math.min(100, (actualUsedKvGB / 80) * 100) + '%' }" :title="`有效 KV ${actualUsedKvGB} GB`">
            <span v-if="(actualUsedKvGB / 80) * 100 >= 14">有效 KV {{ actualUsedKvGB }}G</span>
          </div>
          <div v-if="wastedFragGB > 0.2" class="seg seg-waste" :style="{ width: Math.min(100, (wastedFragGB / 80) * 100) + '%' }" :title="`碎片浪费 ${wastedFragGB} GB`">
            <span v-if="(wastedFragGB / 80) * 100 >= 14">碎片浪费 {{ wastedFragGB }}G</span>
          </div>
        </div>

        <div class="vm-legend">
          <span><i class="sq s-w"></i>FP16 静态权重 ({{ weightGB }} GB)</span>
          <span><i class="sq s-k"></i>真实已生成 Token 的 KV Cache ({{ actualUsedKvGB }} GB)</span>
          <span><i class="sq s-f"></i>{{ usePaged ? '页末极小余量 (<4%)' : '预留未用内部/外部显存碎片浪费!' }} ({{ wastedFragGB }} GB)</span>
        </div>
      </div>
    </div>

    <!-- Tab B: Continuous Batching -->
    <div class="sim-body" v-else>
      <div class="btn-row" style="margin-bottom: 0.9rem">
        <button class="sim-btn" :class="{ active: !isContinuous }" @click="isContinuous = false">
          传统静态批处理 (Static Batching · 整批同进同出)
        </button>
        <button class="sim-btn" :class="{ active: isContinuous }" @click="isContinuous = true">
          连续批处理 (Continuous Batching · Token 级动态插队)
        </button>
      </div>

      <p class="arch-tip">
        {{
          isContinuous
            ? '连续批处理（Iteration-level Scheduling）：每吐出 1 个 Token 后调度器都重新检查——Req A 一旦吐出结束符 EOS，立刻释放槽位并在下一步把排队中的 Req D 塞进来，GPU 槽位 100% 满载！'
            : '静态批处理木桶效应：哪怕 Req A 在第 3 步就早早回答完毕，它的显存槽位和算力通道也必须陪跑填零（Padding 空转气泡），死等整批里最啰嗦的 Req B 在第 7 步结束才能接下一批客！'
        }}
      </p>

      <div class="cb-grid-wrap">
        <div v-for="(lane, lIdx) in activeGrid" :key="lIdx" class="cb-row">
          <div class="cb-lane-lbl">并发槽位 #{{ lIdx + 1 }}</div>
          <div class="cb-cells">
            <div
              v-for="(cell, step) in lane"
              :key="step"
              class="cb-cell"
              :class="{
                bubble: cell.includes('气泡'),
                eos: cell.includes('EOS'),
                inject: cell.includes('插队') || cell.includes('接力')
              }"
            >
              {{ cell }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tab-switch,
.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.ctrl-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9rem;
  margin-bottom: 0.9rem;
}
@media (max-width: 760px) {
  .ctrl-row {
    grid-template-columns: 1fr;
  }
}
.c-lbl {
  display: block;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--ai-text-secondary);
  margin-bottom: 0.4rem;
}
.sliders-box {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9rem;
  margin-bottom: 0.8rem;
}
@media (max-width: 760px) {
  .sliders-box {
    grid-template-columns: 1fr;
  }
}
.sl-item {
  font-size: 0.84rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.range-input {
  width: 100%;
  accent-color: var(--vp-c-brand-1);
}
.arch-tip {
  font-size: 0.85rem;
  margin: 0.5rem 0 0.9rem;
  padding: 0.6rem 0.85rem;
  border-radius: 8px;
  background: var(--ai-surface);
  border-left: 3px solid var(--vp-c-brand-1);
}
.vram-meter-card {
  padding: 0.9rem 1rem;
  border-radius: 10px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
}
.vm-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.84rem;
  margin-bottom: 0.65rem;
}
.oom-txt { color: var(--ai-rose); }
.ok-txt { color: #10b981; }
.stack-bar {
  height: 34px;
  border-radius: 8px;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border-strong);
  display: flex;
  overflow: hidden;
}
.seg {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.72rem;
  font-weight: 700;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  padding: 0 6px;
}
.seg-weight { background: #2563eb; }
.seg-kv { background: #0d9488; }
.seg-waste { background: #e11d48; }
.vm-legend {
  margin-top: 0.65rem;
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  font-size: 0.76rem;
  color: var(--ai-text-secondary);
}
.sq {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 5px;
}
.s-w { background: #2563eb; }
.s-k { background: #0d9488; }
.s-f { background: #e11d48; }

/* Continuous Batching Grid */
.cb-grid-wrap {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  overflow-x: auto;
}
.cb-row {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 0.45rem;
  align-items: center;
  min-width: 560px;
}
.cb-lane-lbl {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--ai-text-secondary);
}
.cb-cells {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 4px;
}
.cb-cell {
  padding: 0.45rem 0.3rem;
  border-radius: 6px;
  font-size: 0.7rem;
  font-weight: 600;
  text-align: center;
  background: var(--ai-blue-bg);
  color: var(--ai-blue);
  border: 1px solid rgba(37, 99, 235, 0.25);
}
.cb-cell.eos {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
  border-color: #10b981;
}
.cb-cell.inject {
  background: var(--ai-purple-bg);
  color: var(--ai-purple);
  border-color: var(--ai-purple);
}
.cb-cell.bubble {
  background: var(--ai-rose-bg);
  color: var(--ai-rose);
  border: 1px dashed var(--ai-rose);
}
</style>
