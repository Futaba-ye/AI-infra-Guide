<script setup lang="ts">
import { ref, computed } from 'vue'

const passStep = ref<number>(0)

interface GraphNode {
  id: string
  label: string
  kind: 'core' | 'dead' | 'folded' | 'fused'
}

interface BufferSlot {
  name: string
  tensors: string
  sizeMB: number
  color: string
}

interface PassState {
  title: string
  badge: string
  kernels: number
  hbmTrafficMB: number
  peakActMB: number
  runtimeAllocs: number
  explanation: string
  nodes: GraphNode[]
  buffers: BufferSlot[]
}

const passStates: PassState[] = [
  {
    title: 'Pass 0：PyTorch 动态图原始形态 (Eager Mode)',
    badge: '未优化基线',
    kernels: 8,
    hbmTrafficMB: 96,
    peakActMB: 48,
    runtimeAllocs: 6,
    explanation: '保留了训练期才用到的辅助编码器（如 CVAE / Loss 分支），且 Conv → BatchNorm → ReLU → MatMul → AddBias → GELU 每个小算子各自独立发射 Kernel、各自申请中间显存缓冲区并落盘读写。',
    nodes: [
      { id: 'in', label: '输入图像 x', kind: 'core' },
      { id: 'vae', label: '训练辅助分支 (VAE/Loss)', kind: 'dead' },
      { id: 'conv', label: 'Conv2d', kind: 'core' },
      { id: 'bn', label: 'BatchNorm2d', kind: 'core' },
      { id: 'relu', label: 'ReLU', kind: 'core' },
      { id: 'mm', label: 'MatMul', kind: 'core' },
      { id: 'bias', label: 'AddBias', kind: 'core' },
      { id: 'gelu', label: 'GELU', kind: 'core' }
    ],
    buffers: [
      { name: 'Buf_1', tensors: 't_conv (8 MB)', sizeMB: 8, color: '#3b82f6' },
      { name: 'Buf_2', tensors: 't_bn (8 MB)', sizeMB: 8, color: '#0ea5e9' },
      { name: 'Buf_3', tensors: 't_relu (8 MB)', sizeMB: 8, color: '#06b6d4' },
      { name: 'Buf_4', tensors: 't_vae_unused (12 MB)', sizeMB: 12, color: '#f43f5e' },
      { name: 'Buf_5', tensors: 't_mm (6 MB)', sizeMB: 6, color: '#8b5cf6' },
      { name: 'Buf_6', tensors: 't_bias (6 MB)', sizeMB: 6, color: '#a855f7' }
    ]
  },
  {
    title: 'Pass 1：死代码与训练分支剥离 (Dead Code Elimination)',
    badge: '计算图瘦身',
    kernels: 6,
    hbmTrafficMB: 78,
    peakActMB: 36,
    runtimeAllocs: 5,
    explanation: '导出静态图（ONNX）时，编译器追踪从“推理输入”到“动作/分类输出”的真实可达路径，所有不参与前向输出贡献的训练分支（如 VAE Encoder、Dropout 恒等映射）及其静态权重被直接剪除。',
    nodes: [
      { id: 'in', label: '输入图像 x', kind: 'core' },
      { id: 'conv', label: 'Conv2d', kind: 'core' },
      { id: 'bn', label: 'BatchNorm2d', kind: 'core' },
      { id: 'relu', label: 'ReLU', kind: 'core' },
      { id: 'mm', label: 'MatMul', kind: 'core' },
      { id: 'bias', label: 'AddBias', kind: 'core' },
      { id: 'gelu', label: 'GELU', kind: 'core' }
    ],
    buffers: [
      { name: 'Buf_1', tensors: 't_conv (8 MB)', sizeMB: 8, color: '#3b82f6' },
      { name: 'Buf_2', tensors: 't_bn (8 MB)', sizeMB: 8, color: '#0ea5e9' },
      { name: 'Buf_3', tensors: 't_relu (8 MB)', sizeMB: 8, color: '#06b6d4' },
      { name: 'Buf_5', tensors: 't_mm (6 MB)', sizeMB: 6, color: '#8b5cf6' },
      { name: 'Buf_6', tensors: 't_bias (6 MB)', sizeMB: 6, color: '#a855f7' }
    ]
  },
  {
    title: 'Pass 2：常量折叠 (Constant Folding —— BN 数学吸进 Conv)',
    badge: '代数化简',
    kernels: 5,
    hbmTrafficMB: 62,
    peakActMB: 28,
    runtimeAllocs: 4,
    explanation: '推理期 BatchNorm 的均值 μ 和方差 σ² 已永久冻结为常数！编译器在构建期直接令新卷积权重 W_new = W · (γ / √(σ²+ε))，让 BatchNorm 从运行期彻底人间蒸发（零算力、零显存开销）。',
    nodes: [
      { id: 'in', label: '输入图像 x', kind: 'core' },
      { id: 'conv_bn', label: 'Conv2d (已吸收 BN 权重)', kind: 'folded' },
      { id: 'relu', label: 'ReLU', kind: 'core' },
      { id: 'mm', label: 'MatMul', kind: 'core' },
      { id: 'bias', label: 'AddBias', kind: 'core' },
      { id: 'gelu', label: 'GELU', kind: 'core' }
    ],
    buffers: [
      { name: 'Buf_1', tensors: 't_conv_bn (8 MB)', sizeMB: 8, color: '#0d9488' },
      { name: 'Buf_3', tensors: 't_relu (8 MB)', sizeMB: 8, color: '#06b6d4' },
      { name: 'Buf_5', tensors: 't_mm (6 MB)', sizeMB: 6, color: '#8b5cf6' },
      { name: 'Buf_6', tensors: 't_bias (6 MB)', sizeMB: 6, color: '#a855f7' }
    ]
  },
  {
    title: 'Pass 3：算子融合 (Operator Fusion —— 片上寄存器闭环)',
    badge: '打破内存墙',
    kernels: 2,
    hbmTrafficMB: 28,
    peakActMB: 14,
    runtimeAllocs: 2,
    explanation: 'TensorRT 将 Conv+ReLU 焊成单个 FusedConvReLU 核函数，将 MatMul+Bias+GELU 焊成单个 FusedGemmGelu 核函数：矩阵乘累加结果在 SM 寄存器里顺手加上偏置并激活，再写回显存！',
    nodes: [
      { id: 'in', label: '输入图像 x', kind: 'core' },
      { id: 'fused1', label: 'FusedConvBNReLU (单 Kernel)', kind: 'fused' },
      { id: 'fused2', label: 'FusedMatMulBiasGELU (单 Kernel)', kind: 'fused' }
    ],
    buffers: [
      { name: 'Buf_A', tensors: 't_fused_conv_out (8 MB)', sizeMB: 8, color: '#0d9488' },
      { name: 'Buf_B', tensors: 't_fused_gemm_out (6 MB)', sizeMB: 6, color: '#7c3aed' }
    ]
  },
  {
    title: 'Pass 4：静态显存生命周期规划与乒乓复用 (Static Memory Planning)',
    badge: '推理期 0 动态分配',
    kernels: 2,
    hbmTrafficMB: 28,
    peakActMB: 14,
    runtimeAllocs: 0,
    explanation: '编译器对整张静态图做全局张量生命周期分析：引擎加载初始化时一次性申请好 2 块固定激活槽（Slot 0 / Slot 1），后续数百层网络像打乒乓球一样交替覆写这两块显存——热路径 0 次 malloc，彻底消灭内存分配延迟毛刺！',
    nodes: [
      { id: 'in', label: '输入缓冲 [预分配]', kind: 'core' },
      { id: 'fused1', label: 'FusedConvBNReLU → 写 Slot 0', kind: 'fused' },
      { id: 'fused2', label: '读 Slot 0 → FusedGemmGelu → 覆写 Slot 1 (后续层再覆写 Slot 0)', kind: 'fused' }
    ],
    buffers: [
      { name: '乒乓显存槽 Slot 0 (常驻复用)', tensors: '第 1, 3, 5... 层输出交替覆写 (8 MB)', sizeMB: 8, color: '#10b981' },
      { name: '乒乓显存槽 Slot 1 (常驻复用)', tensors: '第 2, 4, 6... 层输出交替覆写 (6 MB)', sizeMB: 6, color: '#0d9488' }
    ]
  }
]

const cur = computed(() => passStates[passStep.value])
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">交互式编译建模 3</span>
        <h4 class="sim-title">AI 编译器四大优化 Pass & 静态乒乓显存池演化台</h4>
      </div>
      <span class="pass-pill">{{ cur.badge }}</span>
    </div>

    <div class="sim-body">
      <div class="step-nav">
        <button
          v-for="(p, idx) in passStates"
          :key="idx"
          class="sim-btn"
          :class="{ active: passStep === idx }"
          @click="passStep = idx"
        >
          Pass {{ idx }}
        </button>
      </div>

      <h5 class="pass-heading">{{ cur.title }}</h5>
      <p class="pass-desc">{{ cur.explanation }}</p>

      <!-- Metrics Bar -->
      <div class="metrics-row">
        <div class="m-card">
          <span>GPU 核函数发射次数</span>
          <strong>{{ cur.kernels }} 次</strong>
        </div>
        <div class="m-card">
          <span>HBM 显存中间读写总量</span>
          <strong>{{ cur.hbmTrafficMB }} MB</strong>
        </div>
        <div class="m-card">
          <span>峰值中间激活显存</span>
          <strong>{{ cur.peakActMB }} MB</strong>
        </div>
        <div class="m-card">
          <span>推理期动态显存分配</span>
          <strong :class="cur.runtimeAllocs === 0 ? 'ok' : 'warn'">{{ cur.runtimeAllocs }} 次 / 帧</strong>
        </div>
      </div>

      <!-- Visual DAG -->
      <div class="dag-section">
        <div class="sec-label">当前计算图拓扑 (Computational Graph IR)</div>
        <div class="dag-chain">
          <template v-for="(n, i) in cur.nodes" :key="n.id">
            <div class="dag-node" :class="`nk-${n.kind}`">
              {{ n.label }}
            </div>
            <span v-if="i < cur.nodes.length - 1" class="dag-arrow">→</span>
          </template>
        </div>
      </div>

      <!-- Visual VRAM Buffer Map -->
      <div class="vram-section">
        <div class="sec-label">物理显存缓冲区布局 (Physical VRAM Activation Pool)</div>
        <div class="buf-bar-wrap">
          <div
            v-for="b in cur.buffers"
            :key="b.name"
            class="buf-block"
            :style="{ flex: b.sizeMB, background: b.color }"
          >
            <div class="b-name">{{ b.name }}</div>
            <div class="b-sub">{{ b.tensors }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pass-pill {
  font-size: 0.76rem;
  font-weight: 700;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}
.step-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-bottom: 0.85rem;
}
.pass-heading {
  margin: 0 0 0.4rem;
  font-size: 1rem;
  font-weight: 700;
}
.pass-desc {
  margin: 0 0 1rem;
  font-size: 0.86rem;
  line-height: 1.65;
}
.metrics-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.6rem;
  margin-bottom: 1.1rem;
}
@media (max-width: 760px) {
  .metrics-row {
    grid-template-columns: repeat(2, 1fr);
  }
}
.m-card {
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
  display: flex;
  flex-direction: column;
}
.m-card span {
  font-size: 0.74rem;
  color: var(--ai-text-secondary);
}
.m-card strong {
  font-size: 1rem;
  margin-top: 0.15rem;
}
.m-card strong.ok { color: #10b981; }
.m-card strong.warn { color: var(--ai-amber); }

.sec-label {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--ai-text-secondary);
  margin-bottom: 0.45rem;
}
.dag-section {
  margin-bottom: 1rem;
  padding: 0.8rem;
  border-radius: 10px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
}
.dag-chain {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}
.dag-node {
  padding: 0.42rem 0.75rem;
  border-radius: 8px;
  font-size: 0.8rem;
  font-weight: 600;
  border: 1.5px solid var(--ai-border-strong);
  background: var(--ai-surface-elevated);
}
.nk-dead {
  border-color: var(--ai-rose);
  background: var(--ai-rose-bg);
  color: var(--ai-rose);
  text-decoration: line-through;
}
.nk-folded {
  border-color: #0d9488;
  background: var(--ai-accent-bg);
  color: var(--vp-c-brand-1);
}
.nk-fused {
  border-color: #7c3aed;
  background: var(--ai-purple-bg);
  color: var(--ai-purple);
}
.dag-arrow {
  font-weight: 700;
  color: var(--ai-text-secondary);
}
.buf-bar-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.buf-block {
  min-width: 110px;
  padding: 0.55rem 0.7rem;
  border-radius: 8px;
  color: #ffffff;
}
.b-name {
  font-size: 0.76rem;
  font-weight: 700;
}
.b-sub {
  font-size: 0.7rem;
  opacity: 0.92;
}
</style>
