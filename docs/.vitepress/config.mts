import { defineConfig } from 'vitepress'

const isGitHubActions = process.env.GITHUB_ACTIONS === 'true'

export default defineConfig({
  lang: 'zh-CN',
  title: 'AI Infra 核心原理与硬件建模导论',
  description: '面向初学者的交互式 AI Infra 电子教材：沿着一条真实工程主线，从硅片微架构、CUDA 异构并行、编译量化到双轨推理服务与千卡分布式系统',
  base: isGitHubActions ? '/AI-infra-Guide/' : '/',
  cleanUrls: true,
  lastUpdated: false,
  markdown: {
    math: true,
    lineNumbers: true
  },
  head: [
    ['meta', { name: 'theme-color', content: '#0f766e' }],
    ['meta', { name: 'viewport', content: 'width=device-width, initial-scale=1.0' }]
  ],
  themeConfig: {
    siteTitle: 'AI Infra 交互式教材',
    nav: [
      { text: '首页', link: '/' },
      { text: '序章：主线定调', link: '/chapters/00-preface' },
      {
        text: '六层知识体系',
        items: [
          { text: '第 1 章 · L1 硬件微架构与 Roofline', link: '/chapters/01-gpu-architecture' },
          { text: '第 2 章 · L2 CUDA 异构并行与异步流', link: '/chapters/02-cuda-heterogeneous' },
          { text: '第 3 章 · L3 计算图编译与模型量化', link: '/chapters/03-compiler-quantization' },
          { text: '第 4 章 · L4 确定性引擎与 LLM 服务化', link: '/chapters/04-inference-serving' },
          { text: '第 5 章 · L5 分布式互联与多维并行', link: '/chapters/05-distributed-systems' },
          { text: '第 6 章 · L6 性能火焰图与双层评测', link: '/chapters/06-profiling-evaluation' }
        ]
      },
      { text: '终章：全局贯通', link: '/chapters/07-synthesis-handbook' }
    ],
    sidebar: [
      {
        text: '开篇与方法论',
        items: [
          { text: '序章：从 model(x) 到工业级算力底座', link: '/chapters/00-preface' }
        ]
      },
      {
        text: '第一部分：单卡硅片与异构执行底座',
        items: [
          { text: '第 1 章（L1）：硅片上的物理真相——GPU 架构、内存墙与 Roofline', link: '/chapters/01-gpu-architecture' },
          { text: '第 2 章（L2）：跨越总线与榨干核心——CUDA 执行模型、访存与异步流', link: '/chapters/02-cuda-heterogeneous' }
        ]
      },
      {
        text: '第二部分：编译压缩与双轨推理运行时',
        items: [
          { text: '第 3 章（L3）：从动态解释到固化电路——计算图、编译器与量化', link: '/chapters/03-compiler-quantization' },
          { text: '第 4 章（L4）：从硬实时到万人并发——C++ 引擎与 LLM Serving', link: '/chapters/04-inference-serving' }
        ]
      },
      {
        text: '第三部分：多机集群扩展与工程闭环',
        items: [
          { text: '第 5 章（L5）：突破单卡物理极限——集群互联、集合通信与多维并行', link: '/chapters/05-distributed-systems' },
          { text: '第 6 章（L6）：不做盲人摸象的调优——火焰图排障、系统与回归评测', link: '/chapters/06-profiling-evaluation' },
          { text: '终章：全局因果贯通、二八速查与综合诊断题库', link: '/chapters/07-synthesis-handbook' }
        ]
      }
    ],
    outline: {
      level: [2, 3],
      label: '本章目录导航'
    },
    docFooter: {
      prev: '上一章',
      next: '下一章'
    },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索知识点 / 术语',
            buttonAriaLabel: '搜索知识点'
          },
          modal: {
            noResultsText: '未找到相关内容',
            resetButtonTitle: '清除查询',
            footer: {
              selectText: '跳转',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/Futaba-ye/AI-infra-Guide' }
    ],
    footer: {
      message: '基于第一性原理与交互式硬件建模的 AI Infra 入门电子教材',
      copyright: 'MIT Licensed · AI-infra-Guide'
    }
  }
})
