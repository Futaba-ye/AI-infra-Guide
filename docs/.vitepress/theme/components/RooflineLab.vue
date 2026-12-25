<script setup lang="ts">
import { ref, computed } from 'vue'

const activeTab = ref<'roofline' | 'precision'>('roofline')

interface GpuProfile {
  id: string
  name: string
  arch: string
  bwGBs: number
  fp32Tflops: number
  fp16TcTflops: number
}

const gpus: GpuProfile[] = [
  { id: 't4', name: 'Tesla T4 (16GB)', arch: 'Turing SM 7.5', bwGBs: 320, fp32Tflops: 8.1, fp16TcTflops: 65.0 },
  { id: 'l4', name: 'NVIDIA L4 (24GB)', arch: 'Ada SM 8.9', bwGBs: 300, fp32Tflops: 30.3, fp16TcTflops: 121.0 },
  { id: 'a100', name: 'A100 SXM (80GB)', arch: 'Ampere SM 8.0', bwGBs: 2039, fp32Tflops: 19.5, fp16TcTflops: 312.0 },
  { id: 'h100', name: 'H100 SXM (80GB)', arch: 'Hopper SM 9.0', bwGBs: 3350, fp32Tflops: 67.0, fp16TcTflops: 989.0 }
]

interface WorkloadPreset {
  name: string
  intensity: number
  desc: string
}

const workloads: WorkloadPreset[] = [
  { name: '逐元素算子 (ReLU / Add / 归一化)', intensity: 0.5, desc: '每读 4 字节浮点数只做 1~2 次加减乘，计算强度极低，100% 卡在显存带宽斜坡上！' },
  { name: 'LLM 自回归 Decode (Batch=1)', intensity: 1.0, desc: '每生成 1 个新 Token 都要把几十 GB 权重从显存完整搬一遍，却只乘 1 个向量——典型极端访存受限。' },
  { name: '中等卷积 / 小 Batch 注意力', intensity: 32.0, desc: '在 FP32 模式下已接近算力上限，但开启 FP16 Tensor Core 后天花板暴涨 8~16 倍，可能重新退化为访存受限。' },
  { name: '大矩阵乘 GEMM / LLM Prefill', intensity: 260.0, desc: '分块复用极充分，每字节显存读取支撑数百次乘加，稳稳顶在 Tensor Core 算力天花板上（算力受限）。' }
]

const selectedGpuIdx = ref(0)
const useTensorCore = ref(true)
const customIntensity = ref(1.0)

const gpu = computed(() => gpus[selectedGpuIdx.value])
const peakTflops = computed(() => (useTensorCore.value ? gpu.value.fp16TcTflops : gpu.value.fp32Tflops))
// Ridge point: Peak FLOP/s / Bandwidth Byte/s => (TFLOPS * 1000) / GB/s
const ridgeIntensity = computed(() => Number(((peakTflops.value * 1000) / gpu.value.bwGBs).toFixed(1)))

const attainableTflops = computed(() => {
  const memBoundTflops = (customIntensity.value * gpu.value.bwGBs) / 1000
  return Math.min(peakTflops.value, memBoundTflops)
})

const isMemoryBound = computed(() => customIntensity.value < ridgeIntensity.value)

function applyPreset(w: WorkloadPreset) {
  customIntensity.value = w.intensity
}

// SVG Log-Log Chart coordinates: x in [0.125, 1024] FLOPs/Byte, y in [0.05, 1200] TFLOPS
function logX(val: number) {
  const minL = Math.log10(0.125)
  const maxL = Math.log10(1024)
  const clamped = Math.max(0.125, Math.min(1024, val))
  return 55 + ((Math.log10(clamped) - minL) / (maxL - minL)) * 485
}

function logY(val: number) {
  const minL = Math.log10(0.05)
  const maxL = Math.log10(1400)
  const clamped = Math.max(0.05, Math.min(1400, val))
  return 215 - ((Math.log10(clamped) - minL) / (maxL - minL)) * 185
}

const roofPolyline = computed(() => {
  const xStart = 0.125
  const yStart = (xStart * gpu.value.bwGBs) / 1000
  const xRidge = ridgeIntensity.value
  const yPeak = peakTflops.value
  return `${logX(xStart)},${logY(yStart)} ${logX(xRidge)},${logY(yPeak)} ${logX(1024)},${logY(yPeak)}`
})

const pointCoords = computed(() => ({
  cx: logX(customIntensity.value),
  cy: logY(attainableTflops.value)
}))

// Tab B: Precision Bit Inspector
const testValue = ref<number>(70000)
const sampleValues = [
  { label: '常规激活 3.14159', val: 3.1415926 },
  { label: '微小梯度 0.00003', val: 0.00003 },
  { label: 'Attention 累加 70000 (溢出测试)', val: 70000 },
  { label: '关节微调 -0.0425', val: -0.0425 }
]

function simulateFp16(v: number) {
  if (Math.abs(v) > 65504) {
    return { text: v > 0 ? '+Infinity (上溢崩溃!)' : '-Infinity (下溢崩溃!)', overflow: true, err: 'NaN / 动作失控' }
  }
  if (v !== 0 && Math.abs(v) < 6e-8) {
    return { text: '0.0 (下溢归零)', overflow: true, err: '100%' }
  }
  // Approximate 10-bit mantissa rounding (~3.3 decimal digits)
  if (v === 0) return { text: '0.0', overflow: false, err: '0%' }
  const exp = Math.floor(Math.log2(Math.abs(v)))
  const step = Math.pow(2, exp - 10)
  const q = Math.round(v / step) * step
  const relErr = ((Math.abs(q - v) / Math.abs(v)) * 100).toFixed(4) + '%'
  return { text: q.toPrecision(5), overflow: false, err: relErr }
}

function simulateBf16(v: number) {
  if (v === 0) return { text: '0.0', overflow: false, err: '0%' }
  // 8-bit exponent (same range as FP32 ~3.4e38), 7-bit mantissa
  const exp = Math.floor(Math.log2(Math.abs(v)))
  const step = Math.pow(2, exp - 7)
  const q = Math.round(v / step) * step
  const relErr = ((Math.abs(q - v) / Math.abs(v)) * 100).toFixed(3) + '%'
  return { text: q.toPrecision(4), overflow: false, err: relErr }
}

const fp16Result = computed(() => simulateFp16(testValue.value))
const bf16Result = computed(() => simulateBf16(testValue.value))
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">交互式硬件建模 1-B</span>
        <h4 class="sim-title">Roofline 屋顶线性能计算器 & 浮点精度位宽实验室</h4>
      </div>
      <div class="tab-switch">
        <button class="sim-btn" :class="{ active: activeTab === 'roofline' }" @click="activeTab = 'roofline'">Roofline 算力/带宽模型</button>
        <button class="sim-btn" :class="{ active: activeTab === 'precision' }" @click="activeTab = 'precision'">FP32 / FP16 / BF16 溢出探测</button>
      </div>
    </div>

    <div class="sim-body" v-if="activeTab === 'roofline'">
      <div class="controls-grid">
        <div class="ctrl-block">
          <label class="ctrl-label">1. 选择物理 GPU 卡型</label>
          <div class="btn-row">
            <button
              v-for="(g, idx) in gpus"
              :key="g.id"
              class="sim-btn"
              :class="{ active: selectedGpuIdx === idx }"
              @click="selectedGpuIdx = idx"
            >
              {{ g.name }}
            </button>
          </div>
        </div>

        <div class="ctrl-block">
          <label class="ctrl-label">2. 硬件执行单元开关</label>
          <div class="btn-row">
            <button class="sim-btn" :class="{ active: !useTensorCore }" @click="useTensorCore = false">
              FP32 普通 CUDA Core ({{ gpu.fp32Tflops }} TFLOPS)
            </button>
            <button class="sim-btn" :class="{ active: useTensorCore }" @click="useTensorCore = true">
              FP16 Tensor Core ({{ gpu.fp16TcTflops }} TFLOPS)
            </button>
          </div>
        </div>
      </div>

      <div class="preset-section">
        <label class="ctrl-label">3. 载入典型算子 或 拖动调节计算强度（I = FLOPs / Bytes）：</label>
        <div class="btn-row">
          <button
            v-for="w in workloads"
            :key="w.name"
            class="sim-btn"
            :class="{ active: Math.abs(customIntensity - w.intensity) < 0.05 }"
            @click="applyPreset(w)"
          >
            {{ w.name }} (I={{ w.intensity }})
          </button>
        </div>
        <div class="slider-inline">
          <span>当前算子计算强度：<strong>{{ customIntensity.toFixed(1) }} FLOPs / Byte</strong></span>
          <input v-model.number="customIntensity" type="range" min="0.2" max="400" step="0.2" class="range-input" />
        </div>
      </div>

      <!-- SVG Roofline Plot -->
      <div class="chart-box">
        <svg viewBox="0 0 570 250" class="roof-svg">
          <!-- Axes -->
          <line x1="55" y1="215" x2="545" y2="215" stroke="currentColor" stroke-opacity="0.35" />
          <line x1="55" y1="25" x2="55" y2="215" stroke="currentColor" stroke-opacity="0.35" />

          <!-- Ridge vertical guide -->
          <line
            :x1="logX(ridgeIntensity)"
            y1="25"
            :x2="logX(ridgeIntensity)"
            y2="215"
            stroke="#f59e0b"
            stroke-dasharray="4 4"
            stroke-width="1.5"
          />
          <text
            :x="logX(ridgeIntensity) > 390 ? logX(ridgeIntensity) - 8 : logX(ridgeIntensity) + 8"
            :text-anchor="logX(ridgeIntensity) > 390 ? 'end' : 'start'"
            y="38"
            font-size="11"
            fill="#f59e0b"
            font-weight="600"
          >
            拐点 I = {{ ridgeIntensity }} FLOPs/B
          </text>

          <!-- Roofline curve -->
          <polyline
            :points="roofPolyline"
            fill="none"
            stroke="#0d9488"
            stroke-width="3.2"
          />

          <!-- Current operator point -->
          <line
            :x1="pointCoords.cx"
            y1="215"
            :x2="pointCoords.cx"
            :y2="pointCoords.cy"
            :stroke="isMemoryBound ? '#e11d48' : '#10b981'"
            stroke-dasharray="3 3"
          />
          <circle
            :cx="pointCoords.cx"
            :cy="pointCoords.cy"
            r="6.5"
            :fill="isMemoryBound ? '#e11d48' : '#10b981'"
          />

          <!-- Labels -->
          <text x="295" y="242" text-anchor="middle" font-size="11.5" fill="currentColor" opacity="0.75">
            计算强度 Arithmetic Intensity (FLOPs / Byte, 对数坐标)
          </text>
          <text x="16" y="125" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.75" transform="rotate(-90 16 125)">
            实达算力 (TFLOPS)
          </text>
          <text x="65" y="195" font-size="11" fill="#e11d48" font-weight="600">斜坡区：访存带宽受限 ({{ gpu.bwGBs }} GB/s)</text>
          <text
            x="535"
            text-anchor="end"
            :y="logY(peakTflops) < 62 ? logY(peakTflops) + 16 : logY(peakTflops) - 10"
            font-size="11"
            fill="#0d9488"
            font-weight="700"
          >
            屋顶天花板：峰值算力 {{ peakTflops }} TFLOPS
          </text>
        </svg>
      </div>

      <div class="diagnosis-banner" :class="isMemoryBound ? 'diag-mem' : 'diag-comp'">
        <div class="diag-head">
          <strong>当前瓶颈诊断：{{ isMemoryBound ? '访存受限 (Memory-Bound) —— 卡在显存搬运斜坡上！' : '算力受限 (Compute-Bound) —— 已吃满芯片计算核心！' }}</strong>
          <span>实达算力：<strong>{{ attainableTflops.toFixed(2) }} TFLOPS</strong>（峰值算力发挥率 {{ ((attainableTflops / peakTflops) * 100).toFixed(1) }}%）</span>
        </div>
        <p v-if="isMemoryBound">
          物理因果：该算子每搬运 1 字节只做 {{ customIntensity.toFixed(1) }} 次运算，小于硬件拐点 {{ ridgeIntensity }}。此时哪怕把芯片峰值算力再翻 10 倍，速度也几乎不变！<strong>有效处方：算子融合（省掉中间显存读写，向右推高计算强度）或权重量化（减少搬运字节数）。</strong>
        </p>
        <p v-else>
          物理因果：该算子的计算强度（{{ customIntensity.toFixed(1) }}）已越过拐点（{{ ridgeIntensity }}），显存带宽不再拖后腿，速度直接由核心吞吐决定。<strong>有效处方：开启更低位宽 Tensor Core（FP16 / FP8 / INT8）抬高屋顶天花板。</strong>
        </p>
      </div>
    </div>

    <!-- Tab B: Precision Bit Layout & Overflow -->
    <div class="sim-body" v-else>
      <p class="prec-intro">
        为什么工业界把模型转成 <code>FP16</code> 时，卷积和矩阵乘很稳，遇到 <code>Softmax / LayerNorm</code> 平方累加却常常突然吐出 <code>NaN</code>？关键就在<strong>指数位（Exponent）决定的动态范围上限</strong>：
      </p>

      <div class="btn-row">
        <button
          v-for="s in sampleValues"
          :key="s.label"
          class="sim-btn"
          :class="{ active: testValue === s.val }"
          @click="testValue = s.val"
        >
          {{ s.label }}
        </button>
      </div>

      <div class="num-input-row">
        <label>输入任意测试实数：</label>
        <input v-model.number="testValue" type="number" step="any" class="num-box" />
      </div>

      <div class="format-cards">
        <div class="fmt-card">
          <div class="fmt-title">FP32 (单精度 · 4 Bytes)</div>
          <div class="bit-bar">
            <span class="b-sign" style="flex:1">S(1)</span>
            <span class="b-exp" style="flex:8">Exponent (8 bits · 范围 ±3.4×10³⁸)</span>
            <span class="b-man" style="flex:23">Mantissa 尾数 (23 bits · ~7 位有效十进制)</span>
          </div>
          <div class="fmt-out">存储结果：<strong>{{ testValue }}</strong>（基准参考值）</div>
        </div>

        <div class="fmt-card" :class="{ 'fmt-danger': fp16Result.overflow }">
          <div class="fmt-title">FP16 (半精度 · 2 Bytes · Turing T4 主力)</div>
          <div class="bit-bar">
            <span class="b-sign" style="flex:1">S(1)</span>
            <span class="b-exp warn" style="flex:5">Exp (5 bits · 上限仅 65504!)</span>
            <span class="b-man" style="flex:10">Mantissa (10 bits · ~3.3 位精度)</span>
          </div>
          <div class="fmt-out">
            存储结果：<strong>{{ fp16Result.text }}</strong> · 相对误差：<span>{{ fp16Result.err }}</span>
          </div>
        </div>

        <div class="fmt-card">
          <div class="fmt-title">BF16 (Brain Float 16 · 2 Bytes · Ampere A100+ 支持)</div>
          <div class="bit-bar">
            <span class="b-sign" style="flex:1">S(1)</span>
            <span class="b-exp" style="flex:8">Exponent (保留完整 8 bits · 永不轻易溢出!)</span>
            <span class="b-man" style="flex:7">Mantissa (7 bits · ~2.4 位)</span>
          </div>
          <div class="fmt-out">
            存储结果：<strong>{{ bf16Result.text }}</strong> · 相对误差：<span>{{ bf16Result.err }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tab-switch {
  display: flex;
  gap: 0.45rem;
  flex-wrap: wrap;
}
.controls-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-bottom: 1rem;
}
@media (max-width: 760px) {
  .controls-grid {
    grid-template-columns: 1fr;
  }
}
.ctrl-label {
  display: block;
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--ai-text-secondary);
  margin-bottom: 0.45rem;
}
.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}
.preset-section {
  margin-bottom: 1rem;
}
.slider-inline {
  margin-top: 0.7rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.85rem;
  font-size: 0.85rem;
}
.range-input {
  flex: 1;
  min-width: 180px;
  accent-color: var(--vp-c-brand-1);
}
.chart-box {
  border: 1px solid var(--ai-border);
  border-radius: 10px;
  background: var(--ai-surface);
  padding: 0.6rem;
}
.roof-svg {
  width: 100%;
  height: auto;
  display: block;
  color: var(--ai-text-primary);
}
.diagnosis-banner {
  margin-top: 0.9rem;
  padding: 0.85rem 1rem;
  border-radius: 10px;
  font-size: 0.85rem;
  line-height: 1.65;
}
.diagnosis-banner p {
  margin: 0.4rem 0 0;
}
.diag-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem;
}
.diag-mem {
  background: var(--ai-rose-bg);
  border-left: 4px solid var(--ai-rose);
}
.diag-comp {
  background: rgba(16, 185, 129, 0.12);
  border-left: 4px solid #10b981;
}

/* Precision tab */
.prec-intro {
  margin-top: 0;
  font-size: 0.88rem;
}
.num-input-row {
  margin: 0.85rem 0;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  font-size: 0.86rem;
  font-weight: 600;
}
.num-box {
  padding: 0.38rem 0.7rem;
  border-radius: 8px;
  border: 1px solid var(--ai-border-strong);
  background: var(--ai-surface);
  color: var(--ai-text-primary);
  font-size: 0.9rem;
  width: 180px;
}
.format-cards {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.fmt-card {
  padding: 0.8rem 1rem;
  border-radius: 10px;
  border: 1px solid var(--ai-border);
  background: var(--ai-surface);
}
.fmt-danger {
  border-color: var(--ai-rose);
  background: var(--ai-rose-bg);
}
.fmt-title {
  font-size: 0.84rem;
  font-weight: 700;
  margin-bottom: 0.45rem;
}
.bit-bar {
  display: flex;
  gap: 3px;
  font-size: 0.72rem;
  font-weight: 600;
  text-align: center;
  margin-bottom: 0.45rem;
}
.b-sign {
  padding: 0.28rem 0.2rem;
  border-radius: 4px;
  background: var(--ai-purple-bg);
  color: var(--ai-purple);
}
.b-exp {
  padding: 0.28rem 0.4rem;
  border-radius: 4px;
  background: var(--ai-blue-bg);
  color: var(--ai-blue);
}
.b-exp.warn {
  background: var(--ai-amber-bg);
  color: var(--ai-amber);
}
.b-man {
  padding: 0.28rem 0.4rem;
  border-radius: 4px;
  background: var(--ai-accent-bg);
  color: var(--vp-c-brand-1);
}
.fmt-out {
  font-size: 0.84rem;
}
</style>
