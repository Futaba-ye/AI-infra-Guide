<script setup lang="ts">
import { ref, computed } from 'vue'

const activeTab = ref<'topo' | 'zero'>('topo')

// Tab A: 2-Node x 4-GPU Topology Placement
const placement = ref<'optimal' | 'bad_tp' | 'dp_only'>('optimal')

const placementInfo = computed(() => {
  if (placement.value === 'optimal') {
    return {
      title: '黄金 3D 并行切分：机内 TP=4 (走 NVLink 900 GB/s) + 跨机 PP=2 / DP (走 RDMA 100 GB/s)',
      mfu: '54% (高算力利用率)',
      status: 'ok',
      nvlinkLoad: '高频层内 AllReduce 全部锁在机内 NVSwitch 超高速总线上',
      rdmaLoad: '跨机网线仅传递层间边界微小的激活张量 (PP) 或反向末尾梯度 (DP)，完全不堵车！'
    }
  }
  if (placement.value === 'bad_tp') {
    return {
      title: '灾难错误切分：跨机张量并行 TP=8 (强行跨 RDMA 网线做每层 AllReduce)',
      mfu: '9% (GPU 90% 时间在等网线!)',
      status: 'bad',
      nvlinkLoad: '被跨机最慢链路拖死（木桶效应）',
      rdmaLoad: '⚠️ 严重拥塞！80 层 Transformer 每层前向/反向都要跨机同步两次大矩阵激活，100 GB/s 网卡带宽瞬间被打爆！'
    }
  }
  return {
    title: '纯数据并行 DP / ZeRO-3 (70B 大模型跨机全分片)',
    mfu: '38% (中规中矩，显存极省)',
    status: 'mid',
    nvlinkLoad: '机内梯度聚合顺畅',
    rdmaLoad: '每层前向需跨机 AllGather 拉取权重分片，需依赖计算与通信双流预取隐藏延迟。'
  }
})

// Tab B: Training 16*Phi Memory Ledger & NCCL Collectives
const zeroStage = ref<0 | 1 | 2 | 3>(0)

// For a 7B model (Phi = 7e9): 16*Phi bytes = 112 GB total in mixed-precision Adam training!
// Across 4 GPUs:
// Weights FP16: 2*Phi = 14 GB
// Gradients FP16: 2*Phi = 14 GB
// Adam States (FP32 master weights 4 + momentum 4 + variance 4) = 12*Phi = 84 GB
const zeroMemoryPerGpu = computed(() => {
  const N = 4
  const w = zeroStage.value === 3 ? 14 / N : 14
  const g = zeroStage.value >= 2 ? 14 / N : 14
  const opt = zeroStage.value >= 1 ? 84 / N : 84
  return {
    w: Number(w.toFixed(1)),
    g: Number(g.toFixed(1)),
    opt: Number(opt.toFixed(1)),
    total: Number((w + g + opt).toFixed(1))
  }
})

const collective = ref<'allreduce' | 'reducescatter' | 'allgather' | 'alltoall'>('allreduce')

const ncclView = computed(() => {
  if (collective.value === 'allreduce') {
    return {
      desc: 'AllReduce（梯度求和并广播到所有卡，等价于 ReduceScatter + AllGather）：常用于传统 DP 梯度同步与 TP 行切矩阵乘结果合并。',
      before: ['[A0, A1, A2, A3]', '[B0, B1, B2, B3]', '[C0, C1, C2, C3]', '[D0, D1, D2, D3]'],
      after: ['[Σ0, Σ1, Σ2, Σ3]', '[Σ0, Σ1, Σ2, Σ3]', '[Σ0, Σ1, Σ2, Σ3]', '[Σ0, Σ1, Σ2, Σ3]']
    }
  }
  if (collective.value === 'reducescatter') {
    return {
      desc: 'ReduceScatter（先跨卡求和，再按块切分各领 1/N）：ZeRO-2/3 反向传播汇总梯度分片的核心原语，通信量仅为朴素汇总的一半！',
      before: ['[A0, A1, A2, A3]', '[B0, B1, B2, B3]', '[C0, C1, C2, C3]', '[D0, D1, D2, D3]'],
      after: ['[Σ0] (仅留第0块)', '[Σ1] (仅留第1块)', '[Σ2] (仅留第2块)', '[Σ3] (仅留第3块)']
    }
  }
  if (collective.value === 'allgather') {
    return {
      desc: 'AllGather（每卡亮出自己的 1/N 分片，拼成完整张量）：ZeRO-3 前向计算前临时拼齐单层完整权重的核心原语。',
      before: ['[W0]', '[W1]', '[W2]', '[W3]'],
      after: ['[W0, W1, W2, W3]', '[W0, W1, W2, W3]', '[W0, W1, W2, W3]', '[W0, W1, W2, W3]']
    }
  }
  return {
    desc: 'AllToAll（全交换路由，类似矩阵转置分发）：MoE（混合专家模型）专家并行 EP 中，把不同 Token 精准投递给对应卡上的专属 Expert！',
    before: ['[发给G0, 发给G1, 发给G2, 发给G3]', '[发给G0, 发给G1, 发给G2, 发给G3]', '[发给G0, 发给G1, 发给G2, 发给G3]', '[发给G0, 发给G1, 发给G2, 发给G3]'],
    after: ['[收齐4卡发给Expert0的Token]', '[收齐4卡发给Expert1的Token]', '[收齐4卡发给Expert2的Token]', '[收齐4卡发给Expert3的Token]']
  }
})
</script>

<template>
  <div class="sim-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">交互式集群建模 5</span>
        <h4 class="sim-title">双机八卡物理互联拓扑 (NVLink vs RDMA)、ZeRO 账本与 NCCL 原语台</h4>
      </div>
      <div class="tab-switch">
        <button class="sim-btn" :class="{ active: activeTab === 'topo' }" @click="activeTab = 'topo'">多机硬件拓扑与并行放置</button>
        <button class="sim-btn" :class="{ active: activeTab === 'zero' }" @click="activeTab = 'zero'">16Φ 显存分片 & NCCL 原语</button>
      </div>
    </div>

    <!-- Tab A: Hardware Topology -->
    <div class="sim-body" v-if="activeTab === 'topo'">
      <div class="btn-row">
        <button class="sim-btn" :class="{ active: placement === 'optimal' }" @click="placement = 'optimal'">黄金切分：机内 TP=4 + 跨机 PP=2</button>
        <button class="sim-btn" :class="{ active: placement === 'bad_tp' }" @click="placement = 'bad_tp'">反面教材：跨机 TP=8</button>
        <button class="sim-btn" :class="{ active: placement === 'dp_only' }" @click="placement = 'dp_only'">跨机 ZeRO-3 数据并行</button>
      </div>

      <div class="topo-diagram">
        <!-- Node 0 -->
        <div class="node-box">
          <div class="node-title">计算节点 Node 0 (单机 4 卡服务器)</div>
          <div class="gpus-row">
            <div v-for="g in 4" :key="g" class="gpu-chip">
              <strong>GPU {{ g - 1 }}</strong>
              <span>{{ placement === 'optimal' ? 'Stage 0 (前40层)' : 'Shard ' + (g - 1) }}</span>
            </div>
          </div>
          <div class="nvswitch-bar">
            ⚡ 机内 NVLink + NVSwitch 全互联矩阵 (双向 900 GB/s · 超低延迟)
          </div>
        </div>

        <!-- Inter-node RDMA Link -->
        <div class="rdma-bridge" :class="{ congested: placement === 'bad_tp' }">
          <div class="rdma-icon">{{ placement === 'bad_tp' ? '🔥 严重堵车' : '⇄ RDMA 畅通' }}</div>
          <div class="rdma-bw">InfiniBand / RoCE 网卡</div>
          <div class="rdma-sub">50~100 GB/s (慢 9~18 倍!)</div>
        </div>

        <!-- Node 1 -->
        <div class="node-box">
          <div class="node-title">计算节点 Node 1 (单机 4 卡服务器)</div>
          <div class="gpus-row">
            <div v-for="g in 4" :key="g" class="gpu-chip">
              <strong>GPU {{ g + 3 }}</strong>
              <span>{{ placement === 'optimal' ? 'Stage 1 (后40层)' : 'Shard ' + (g + 3) }}</span>
            </div>
          </div>
          <div class="nvswitch-bar">
            ⚡ 机内 NVLink + NVSwitch 全互联矩阵 (双向 900 GB/s · 超低延迟)
          </div>
        </div>
      </div>

      <div class="topo-report" :class="`rep-${placementInfo.status}`">
        <div class="rep-head">
          <strong>{{ placementInfo.title }}</strong>
          <span>集群有效算力利用率 (MFU)：<strong>{{ placementInfo.mfu }}</strong></span>
        </div>
        <p><strong>机内 NVLink 状态：</strong>{{ placementInfo.nvlinkLoad }}</p>
        <p><strong>跨机 RDMA 状态：</strong>{{ placementInfo.rdmaLoad }}</p>
      </div>
    </div>

    <!-- Tab B: ZeRO 16*Phi & NCCL -->
    <div class="sim-body" v-else>
      <div class="sub-sec">
        <h5 class="sub-h">1. 混合精度训练 16Φ 显存账本（以 7B 模型 × 4 卡为例，单卡 80GB 红线）</h5>
        <div class="btn-row">
          <button class="sim-btn" :class="{ active: zeroStage === 0 }" @click="zeroStage = 0">传统 DDP (每卡全存 112GB 💥)</button>
          <button class="sim-btn" :class="{ active: zeroStage === 1 }" @click="zeroStage = 1">ZeRO-1 (切优化器状态)</button>
          <button class="sim-btn" :class="{ active: zeroStage === 2 }" @click="zeroStage = 2">ZeRO-2 (+切梯度)</button>
          <button class="sim-btn" :class="{ active: zeroStage === 3 }" @click="zeroStage = 3">ZeRO-3 / FSDP (全切仅 28GB!)</button>
        </div>

        <div class="zero-bar-box">
          <div class="zb-top">
            <span>单张 GPU 静态训练状态占用</span>
            <strong :class="zeroMemoryPerGpu.total > 80 ? 'bad-c' : 'ok-c'">
              {{ zeroMemoryPerGpu.total }} GB / 卡 {{ zeroMemoryPerGpu.total > 80 ? '(超出 80GB OOM!)' : '(轻松装下!)' }}
            </strong>
          </div>
          <div class="stack-bar">
            <div class="seg s-w" :style="{ width: (zeroMemoryPerGpu.w / 115) * 100 + '%' }">FP16 权重 {{ zeroMemoryPerGpu.w }}G</div>
            <div class="seg s-g" :style="{ width: (zeroMemoryPerGpu.g / 115) * 100 + '%' }">FP16 梯度 {{ zeroMemoryPerGpu.g }}G</div>
            <div class="seg s-o" :style="{ width: (zeroMemoryPerGpu.opt / 115) * 100 + '%' }">Adam 优化器状态(12Φ) {{ zeroMemoryPerGpu.opt }}G</div>
          </div>
        </div>
      </div>

      <div class="sub-sec" style="margin-top: 1.2rem">
        <h5 class="sub-h">2. NCCL 四大集合通信原语数据块流转图解</h5>
        <div class="btn-row">
          <button class="sim-btn" :class="{ active: collective === 'allreduce' }" @click="collective = 'allreduce'">AllReduce</button>
          <button class="sim-btn" :class="{ active: collective === 'reducescatter' }" @click="collective = 'reducescatter'">ReduceScatter</button>
          <button class="sim-btn" :class="{ active: collective === 'allgather' }" @click="collective = 'allgather'">AllGather</button>
          <button class="sim-btn" :class="{ active: collective === 'alltoall' }" @click="collective = 'alltoall'">AllToAll (MoE)</button>
        </div>
        <p class="nccl-desc">{{ ncclView.desc }}</p>
        <div class="nccl-grid">
          <div v-for="i in 4" :key="i" class="nccl-card">
            <div class="nc-gpu">GPU {{ i - 1 }}</div>
            <div class="nc-line"><span>通信前：</span><code>{{ ncclView.before[i - 1] }}</code></div>
            <div class="nc-line after"><span>通信后：</span><code>{{ ncclView.after[i - 1] }}</code></div>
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
.topo-diagram {
  margin: 1rem 0;
  display: grid;
  grid-template-columns: 1fr 140px 1fr;
  gap: 0.65rem;
  align-items: center;
}
@media (max-width: 860px) {
  .topo-diagram {
    grid-template-columns: 1fr;
  }
}
.node-box {
  padding: 0.75rem;
  border-radius: 10px;
  border: 1.5px solid var(--vp-c-brand-1);
  background: var(--ai-surface);
}
.node-title {
  font-size: 0.78rem;
  font-weight: 700;
  margin-bottom: 0.5rem;
  color: var(--vp-c-brand-1);
}
.gpus-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.4rem;
  margin-bottom: 0.55rem;
}
.gpu-chip {
  padding: 0.4rem;
  border-radius: 6px;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border);
  text-align: center;
  display: flex;
  flex-direction: column;
  font-size: 0.74rem;
}
.gpu-chip span {
  font-size: 0.68rem;
  color: var(--ai-text-secondary);
}
.nvswitch-bar {
  padding: 0.38rem 0.5rem;
  border-radius: 6px;
  background: rgba(16, 185, 129, 0.14);
  color: #10b981;
  font-size: 0.72rem;
  font-weight: 700;
  text-align: center;
}
.rdma-bridge {
  padding: 0.6rem;
  border-radius: 10px;
  border: 1.5px dashed var(--ai-border-strong);
  background: var(--ai-surface);
  text-align: center;
}
.rdma-bridge.congested {
  border-color: var(--ai-rose);
  background: var(--ai-rose-bg);
  color: var(--ai-rose);
}
.rdma-icon {
  font-weight: 700;
  font-size: 0.84rem;
}
.rdma-bw {
  font-size: 0.74rem;
  font-weight: 600;
  margin-top: 0.2rem;
}
.rdma-sub {
  font-size: 0.68rem;
  color: var(--ai-text-secondary);
}
.topo-report {
  padding: 0.85rem 1rem;
  border-radius: 10px;
  font-size: 0.85rem;
  line-height: 1.6;
}
.topo-report p {
  margin: 0.3rem 0 0;
}
.rep-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem;
}
.rep-ok {
  background: rgba(16, 185, 129, 0.12);
  border-left: 4px solid #10b981;
}
.rep-bad {
  background: var(--ai-rose-bg);
  border-left: 4px solid var(--ai-rose);
}
.rep-mid {
  background: var(--ai-blue-bg);
  border-left: 4px solid var(--ai-blue);
}

/* ZeRO & NCCL */
.sub-h {
  margin: 0 0 0.55rem;
  font-size: 0.92rem;
  font-weight: 700;
}
.zero-bar-box {
  margin-top: 0.75rem;
  padding: 0.8rem;
  border-radius: 10px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
}
.zb-top {
  display: flex;
  justify-content: space-between;
  font-size: 0.82rem;
  margin-bottom: 0.5rem;
}
.bad-c { color: var(--ai-rose); }
.ok-c { color: #10b981; }
.stack-bar {
  height: 32px;
  border-radius: 6px;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border);
  display: flex;
  overflow: hidden;
}
.seg {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 0.7rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  padding: 0 5px;
}
.s-w { background: #2563eb; }
.s-g { background: #0d9488; }
.s-o { background: #d97706; }

.nccl-desc {
  font-size: 0.84rem;
  margin: 0.6rem 0;
}
.nccl-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.55rem;
}
@media (max-width: 680px) {
  .nccl-grid {
    grid-template-columns: 1fr;
  }
}
.nccl-card {
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  background: var(--ai-surface);
  border: 1px solid var(--ai-border);
  font-size: 0.8rem;
}
.nc-gpu {
  font-weight: 700;
  color: var(--vp-c-brand-1);
  margin-bottom: 0.25rem;
}
.nc-line {
  margin-top: 0.2rem;
}
.nc-line.after code {
  color: #10b981;
  font-weight: 700;
}
</style>
