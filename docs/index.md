---
layout: home

hero:
  name: "AI Infra 导论"
  text: "硬件架构、编译优化与分布式系统"
  tagline: "面向初学者的电子教材：以真实系统的延迟与显存瓶颈为主线，结合三维硬件建模与交互实验，系统梳理从单卡微架构到多机集群的底层原理。"
  actions:
    - theme: brand
      text: "开始阅读：序章"
      link: /chapters/00-preface
    - theme: alt
      text: "第 1 章 GPU 架构"
      link: /chapters/01-gpu-architecture
    - theme: alt
      text: "终章复盘与自测"
      link: /chapters/07-synthesis-handbook

features:
  - title: "问题驱动的知识主线"
    details: "围绕端侧实时控制延迟与云端大模型显存并发两类真实工程问题展开，每一章均由上一章遗留的物理瓶颈自然引出。"
  - title: "三维显卡解剖与系统建模"
    details: "内置可 360° 旋转拆解的 Three.js 3D 显卡与 SM 微架构立体沙盘，以及 Roofline、合并访存、编译器显存池、PagedAttention 等交互实验。"
  - title: "核心原理与工具细节分层"
    details: "严格区分跨平台长期有效的硬件与系统基本原理，以及随版本演进的框架 API 与配置细节，降低初学记忆负担。"
---

## 知识体系结构

```mermaid
flowchart TB
    L6["第 6 章 · 性能剖析与评测（nsys 时间轴诊断、容器透传与回归门禁）"]
    L5["第 5 章 · 分布式通信与并行（NVLink/RDMA 拓扑、NCCL 与 ZeRO/TP/PP）"]
    L4["第 4 章 · 推理引擎与服务化（C++ 确定性引擎、KV Cache 与 PagedAttention）"]
    L3["第 3 章 · 计算图编译与量化（静态图提纯、常量折叠、算子融合与混合精度）"]
    L2["第 2 章 · CUDA 并行与异步流（坐标映射、合并访存、锁页内存与流队列）"]
    L1["第 1 章 · GPU 架构与 Roofline（硅片微架构、延迟隐藏与性能屋顶模型）"]
    P0["序章 · 学习主线与导论（工程目标、核心标尺与学习方法）"]

    P0 --> L1 --> L2 --> L3 --> L4 --> L5 --> L6
```
