---
layout: home

hero:
  name: "AI Infra 核心原理导论"
  text: "从硅片微架构到千卡算力底座"
  tagline: "面向初学者的交互式电子教材：以一条真实工业主线串联六层知识体系，用可交互硬件建模看清每一微秒与每一字节的物理去向。"
  actions:
    - theme: brand
      text: "从序章开启主线挑战 →"
      link: /chapters/00-preface
    - theme: alt
      text: "直接进入第 1 章：GPU 硬件建模"
      link: /chapters/01-gpu-architecture
    - theme: alt
      text: "全局速查与综合检验"
      link: /chapters/07-synthesis-handbook

features:
  - title: "一条真实工程主线贯穿全书"
    details: "拒绝零散名词堆砌。从“40ms 卡顿的端侧实时控制策略”与“显存爆炸的 70B 云端大模型”两大困局出发，每章只为解决上一章逼出的真实物理瓶颈。"
  - title: "七大交互式硬件与系统仿真台"
    details: "亲手点击解剖 SM 子核与寄存器堆、拖动滑块观察 Roofline 拐点、模拟 32B 显存扇区合并访存、推演编译器乒乓显存池、PagedAttention 与 Nsight 火焰图。"
  - title: "严格“二八分层”防信息过载"
    details: "帮你把 20% 跨框架十年不变的物理与系统第一性原理彻底吃透，将 80% 随版本更迭的工具 API 归入即用即查清单，建立真正抗过时的底层功底。"
---

## 全书六层知识阶梯总览

```mermaid
flowchart TB
    L6["第 6 章 · L6 性能火焰图诊断、Linux/容器底座与双层回归评测"]
    L5["第 5 章 · L5 多机多卡互联拓扑 (NVLink/RDMA)、NCCL 与多维并行 (DP/ZeRO/TP/PP)"]
    L4["第 4 章 · L4 双轨推理运行时：C++ 零分配硬实时引擎 vs LLM PagedAttention 服务化"]
    L3["第 3 章 · L3 静态计算图 IR、编译器四大优化 Pass 与混合精度量化"]
    L2["第 2 章 · L2 CUDA SIMT 映射、DRAM 合并访存、寄存器融合与异步流"]
    L1["第 1 章 · L1 GPU 硅片微架构、300 周期内存墙与 Roofline 定量性能模型"]
    P0["序章 · 确立主线工程危机、三大黄金标尺与二八学习心法"]

    P0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```
