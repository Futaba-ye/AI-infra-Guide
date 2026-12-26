<script setup lang="ts">
import { ref, computed } from 'vue'

interface TraceSegment {
  label: string
  left: number
  width: number
  tone: 'blue' | 'amber' | 'rose' | 'teal' | 'purple' | 'green'
}

interface ClinicalCase {
  id: string
  name: string
  symptom: string
  beforeMean: string
  beforeP99: string
  afterMean: string
  afterP99: string
  rootCause: string
  prescription: string
  beforeCpu: TraceSegment[]
  beforeGpu: TraceSegment[]
  afterCpu: TraceSegment[]
  afterGpu: TraceSegment[]
}

const cases: ClinicalCase[] = [
  {
    id: 'cpu_gc',
    name: '病灶 A：CPU Dispatch 稀疏气泡 + Python GC 尾延迟尖峰',
    symptom: 'nvidia-smi 显示 GPU 利用率忽高忽低仅 30%，Mean 14.1 ms，但 P99 突然飙到 40.9 ms 导致机械臂卡顿！',
    beforeMean: '14.09 ms',
    beforeP99: '40.89 ms',
    afterMean: '2.15 ms',
    afterP99: '2.48 ms',
    rootCause: 'GPU 轨上的小算子执行仅需几微秒，但算子之间全是空白气泡——因为 Python 解释器逐行查表发令太慢（CPU-Bound），且偶发垃圾回收（GC）直接让 CPU 停摆 25 ms，GPU 干等饿肚子！',
    prescription: '导出静态图交由 C++ TensorRT 编译融合（消除 Python 解释器与 GIL），冷路径一次性预分配显存，或用 CUDA Graph 整图捕获下发。',
    beforeCpu: [
      { label: 'PyDispatch', left: 2, width: 10, tone: 'blue' },
      { label: 'PyDispatch', left: 16, width: 10, tone: 'blue' },
      { label: '⚠️ Python GC 停顿 (25ms)!', left: 30, width: 38, tone: 'rose' },
      { label: 'PyDispatch', left: 72, width: 12, tone: 'blue' }
    ],
    beforeGpu: [
      { label: 'K1', left: 11, width: 4, tone: 'teal' },
      { label: 'K2', left: 25, width: 4, tone: 'teal' },
      { label: 'GPU 空转饿死区 (Bubble)', left: 31, width: 40, tone: 'amber' },
      { label: 'K3', left: 83, width: 5, tone: 'teal' }
    ],
    afterCpu: [
      { label: 'C++ enqueueV3 (零分配)', left: 2, width: 36, tone: 'green' }
    ],
    afterGpu: [
      { label: 'Fused TRT 满载执行 (无气泡)', left: 10, width: 52, tone: 'purple' }
    ]
  },
  {
    id: 'sync_memcpy',
    name: '病灶 B：循环内隐式 .cpu() 同步阻塞断流',
    symptom: '明明用了 FP16 模型，多步去噪循环跑 10 步却仍要 28 ms，PCIe 轨频繁出现细碎双向拷贝。',
    beforeMean: '28.40 ms',
    beforeP99: '33.10 ms',
    afterMean: '4.60 ms',
    afterP99: '4.95 ms',
    rootCause: '代码在每步去噪末尾写了日志打印 float(loss_or_norm.cpu()) 或在 CPU 上拼装下一步输入，迫使 CPU 每步都触发隐式 cudaStreamSynchronize() 死等 GPU 清空流水线！',
    prescription: '10 步去噪中间张量全程驻留 GPU 显存乒乓复用，严禁热路径内 .cpu() / cudaMemcpy 同步回传，仅在最后一步输出最终动作块时异步拷回 1 次。',
    beforeCpu: [
      { label: 'Step1+Sync死等', left: 0, width: 28, tone: 'rose' },
      { label: 'Step2+Sync死等', left: 32, width: 28, tone: 'rose' },
      { label: 'Step3+Sync死等', left: 64, width: 28, tone: 'rose' }
    ],
    beforeGpu: [
      { label: 'Step1', left: 4, width: 14, tone: 'teal' },
      { label: 'D2H阻塞', left: 19, width: 9, tone: 'amber' },
      { label: 'Step2', left: 36, width: 14, tone: 'teal' },
      { label: 'D2H阻塞', left: 51, width: 9, tone: 'amber' },
      { label: 'Step3', left: 68, width: 14, tone: 'teal' }
    ],
    afterCpu: [
      { label: 'CUDA Graph 单次发射', left: 2, width: 38, tone: 'green' }
    ],
    afterGpu: [
      { label: 'Step1', left: 6, width: 13, tone: 'purple' },
      { label: 'Step2', left: 20, width: 13, tone: 'purple' },
      { label: 'Step3..10 全驻留零回传', left: 34, width: 28, tone: 'purple' }
    ]
  },
  {
    id: 'precision_drift',
    name: '病灶 C：强开 FP16/INT8 后速度起飞，但任务成功率从 70% 暴跌至 5%',
    symptom: '延迟确实降了 4 倍，可一进仿真考场机械臂就疯狂抽搐乱挥，且未做离线精度契约校验就直接上考场排障困难。',
    beforeMean: '2.30 ms (但失控!)',
    beforeP99: '2.70 ms',
    afterMean: '2.55 ms (稳达 71%!)',
    afterP99: '2.90 ms',
    rootCause: '两类高频真凶：① C++ 预处理漏掉 /255.0 或把 HWC 当 NCHW 喂入；② Transformer 层内某些注意力累加值超过 FP16 上限 65504 溢出，或 INT8 对异常值层粗暴裁剪。',
    prescription: '严格执行双层回归评测：① 固定同一测试帧做逐层余弦相似度比对（锁定 Cosine >= 0.9999），将掉点的敏感 LayerNorm/Softmax 层回退至 FP32（混合精度）；② 跑 100 局闭环仿真回归并自动录存失败局视频。',
    beforeCpu: [
      { label: '无精度校验盲目全图强转 FP16/INT8', left: 2, width: 45, tone: 'rose' }
    ],
    beforeGpu: [
      { label: 'Conv(正常)', left: 8, width: 16, tone: 'teal' },
      { label: 'Attn累加 >65504 → Inf/NaN 污染全图!', left: 26, width: 42, tone: 'rose' }
    ],
    afterCpu: [
      { label: '离线余弦对齐 (>=0.9999) + 100局闭环回归通过', left: 2, width: 52, tone: 'green' }
    ],
    afterGpu: [
      { label: '95% 算子跑 FP16/INT8 TensorCore', left: 8, width: 24, tone: 'purple' },
      { label: '敏感层锁 FP32', left: 34, width: 10, tone: 'blue' }
    ]
  }
]

const caseIdx = ref(0)
const showOptimized = ref(false)

const curCase = computed(() => cases[caseIdx.value])
const cpuTrack = computed(() => (showOptimized.value ? curCase.value.afterCpu : curCase.value.beforeCpu))
const gpuTrack = computed(() => (showOptimized.value ? curCase.value.afterGpu : curCase.value.beforeGpu))

function selectCase(i: number) {
  caseIdx.value = i
  showOptimized.value = false
}
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">交互式排障建模 6</span>
        <h4 class="sim-title">Nsight Systems (<code>nsys</code>) 性能火焰图临床诊断实验室</h4>
      </div>
      <button class="sim-btn primary" @click="showOptimized = !showOptimized">
        {{ showOptimized ? '查看优化前病灶火焰图' : '⚡ 应用工程处方并对比火焰图' }}
      </button>
    </div>

    <div class="sim-body">
      <div class="btn-row">
        <button
          v-for="(c, i) in cases"
          :key="c.id"
          class="sim-btn"
          :class="{ active: caseIdx === i }"
          @click="selectCase(i)"
        >
          {{ c.name.split('：')[0] }}：{{ c.name.split('：')[1].slice(0, 12) }}…
        </button>
      </div>

      <div class="case-banner">
        <div><strong>线上故障表象：</strong>{{ curCase.symptom }}</div>
        <div class="telemetry-chips">
          <span class="t-chip">
            当前视图：<strong>{{ showOptimized ? '处方修复后' : '原始病灶态' }}</strong>
          </span>
          <span class="t-chip">
            Mean：<strong>{{ showOptimized ? curCase.afterMean : curCase.beforeMean }}</strong>
          </span>
          <span class="t-chip">
            P99：<strong>{{ showOptimized ? curCase.afterP99 : curCase.beforeP99 }}</strong>
          </span>
        </div>
      </div>

      <!-- Simulated Nsight Systems Timeline -->
      <div class="nsys-frame">
        <div class="nsys-ruler">
          <span>0 ms</span><span>20%</span><span>40%</span><span>60%</span><span>80%</span><span>Timeline →</span>
        </div>
        <div class="nsys-row">
          <div class="nsys-lbl">CPU Host Thread</div>
          <div class="nsys-lane">
            <div
              v-for="(s, idx) in cpuTrack"
              :key="idx"
              class="nsys-bar"
              :class="`t-${s.tone}`"
              :style="{ left: s.left + '%', width: s.width + '%' }"
            >
              {{ s.label }}
            </div>
          </div>
        </div>

        <div class="nsys-row">
          <div class="nsys-lbl">GPU CUDA Stream</div>
          <div class="nsys-lane">
            <div
              v-for="(s, idx) in gpuTrack"
              :key="idx"
              class="nsys-bar"
              :class="`t-${s.tone}`"
              :style="{ left: s.left + '%', width: s.width + '%' }"
            >
              {{ s.label }}
            </div>
          </div>
        </div>
      </div>

      <div class="rx-box">
        <p><strong>第一性原理根因剖析：</strong>{{ curCase.rootCause }}</p>
        <p class="rx-line"><strong>标准 AI Infra 工程处方：</strong>{{ curCase.prescription }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.btn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 0.9rem;
}
.case-banner {
  padding: 0.75rem 0.95rem;
  border-radius: 10px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
  font-size: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}
.telemetry-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.t-chip {
  padding: 0.22rem 0.6rem;
  border-radius: 6px;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border-strong);
  font-size: 0.78rem;
}
.nsys-frame {
  margin: 0.95rem 0;
  padding: 0.85rem;
  border-radius: 6px;
  background: var(--ai-surface);
  color: var(--ai-text-primary);
  border: 1px solid var(--ai-border-strong);
  overflow-x: auto;
}
.nsys-ruler {
  display: flex;
  justify-content: space-between;
  font-size: 0.7rem;
  color: var(--ai-text-secondary);
  padding-left: 120px;
  margin-bottom: 0.45rem;
  min-width: 540px;
}
.nsys-row {
  display: grid;
  grid-template-columns: 115px 1fr;
  gap: 0.5rem;
  align-items: center;
  margin-bottom: 0.5rem;
  min-width: 540px;
}
.nsys-row:last-child {
  margin-bottom: 0;
}
.nsys-lbl {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--ai-text-primary);
}
.nsys-lane {
  position: relative;
  height: 32px;
  background: var(--ai-surface-elevated);
  border-radius: 4px;
  border: 1px solid var(--ai-border);
}
.nsys-bar {
  position: absolute;
  top: 3px;
  bottom: 3px;
  border-radius: 4px;
  font-size: 0.7rem;
  font-weight: 600;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.t-blue { background: #365f80; }
.t-amber { background: #a8651e; }
.t-rose { background: #a13a3a; }
.t-teal { background: #2d5a4c; }
.t-purple { background: #5e4775; }
.t-green { background: #2f6b4f; }

.rx-box {
  font-size: 0.85rem;
  line-height: 1.65;
}
.rx-box p {
  margin: 0.4rem 0;
}
.rx-line {
  padding: 0.55rem 0.8rem;
  border-radius: 8px;
  background: var(--ai-accent-bg);
  border-left: 4px solid var(--vp-c-brand-1);
}
</style>
