<script setup lang="ts">
import { ref, computed } from 'vue'

export interface QuizOption {
  label: string
  text: string
  isCorrect: boolean
  explanation: string
}

export interface QuizItem {
  question: string
  context?: string
  options: QuizOption[]
}

interface TextSegment {
  isCode: boolean
  content: string
}

const props = defineProps<{
  title?: string
  items: QuizItem[]
}>()

const selected = ref<Record<number, number>>({})
const revealed = ref<Record<number, boolean>>({})

function chooseOption(qIdx: number, optIdx: number) {
  selected.value[qIdx] = optIdx
  revealed.value[qIdx] = true
}

function resetQuiz() {
  selected.value = {}
  revealed.value = {}
}

function parseCodeSpans(raw: string): TextSegment[] {
  const parts = raw.split(/`([^`]+)`/g)
  const res: TextSegment[] = []
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue
    res.push({ isCode: i % 2 === 1, content: parts[i] })
  }
  return res
}

const scoreCount = computed(() => {
  let count = 0
  props.items.forEach((item, qIdx) => {
    const pick = selected.value[qIdx]
    if (pick !== undefined && item.options[pick]?.isCorrect) {
      count++
    }
  })
  return count
})

const answeredCount = computed(() => Object.keys(revealed.value).length)
</script>

<template>
  <div class="sim-card quiz-card">
    <div class="sim-header">
      <div class="sim-title-group">
        <span class="sim-tag">主线思考检验</span>
        <h4 class="sim-title">{{ title || '本章第一性原理自检' }}</h4>
      </div>
      <div class="quiz-meta">
        <span class="quiz-score">已答 {{ answeredCount }} / {{ items.length }} · 正确 {{ scoreCount }}</span>
        <button v-if="answeredCount > 0" class="sim-btn" @click="resetQuiz">重置作答</button>
      </div>
    </div>

    <div class="sim-body quiz-list">
      <div v-for="(item, qIdx) in items" :key="qIdx" class="quiz-item">
        <div class="quiz-q-header">
          <span class="q-num">Q{{ qIdx + 1 }}</span>
          <div class="q-text-wrap">
            <p class="q-text">
              <template v-for="(seg, sIdx) in parseCodeSpans(item.question)" :key="sIdx">
                <code v-if="seg.isCode">{{ seg.content }}</code>
                <span v-else>{{ seg.content }}</span>
              </template>
            </p>
            <p v-if="item.context" class="q-context">
              <template v-for="(seg, sIdx) in parseCodeSpans(item.context)" :key="sIdx">
                <code v-if="seg.isCode">{{ seg.content }}</code>
                <span v-else>{{ seg.content }}</span>
              </template>
            </p>
          </div>
        </div>

        <div class="quiz-options">
          <button
            v-for="(opt, optIdx) in item.options"
            :key="optIdx"
            class="quiz-opt-btn"
            :class="{
              chosen: selected[qIdx] === optIdx,
              correct: revealed[qIdx] && opt.isCorrect,
              wrong: revealed[qIdx] && selected[qIdx] === optIdx && !opt.isCorrect
            }"
            @click="chooseOption(qIdx, optIdx)"
          >
            <span class="opt-badge">{{ opt.label }}</span>
            <span class="opt-content">
              <template v-for="(seg, sIdx) in parseCodeSpans(opt.text)" :key="sIdx">
                <code v-if="seg.isCode">{{ seg.content }}</code>
                <span v-else>{{ seg.content }}</span>
              </template>
            </span>
          </button>
        </div>

        <div
          v-if="revealed[qIdx] && selected[qIdx] !== undefined"
          class="quiz-feedback"
          :class="item.options[selected[qIdx]].isCorrect ? 'fb-ok' : 'fb-err'"
        >
          <strong>
            {{ item.options[selected[qIdx]].isCorrect ? '推导正确：' : '再想一步（物理机制辨析）：' }}
          </strong>
          <span>
            <template v-for="(seg, sIdx) in parseCodeSpans(item.options[selected[qIdx]].explanation)" :key="sIdx">
              <code v-if="seg.isCode">{{ seg.content }}</code>
              <span v-else>{{ seg.content }}</span>
            </template>
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.quiz-meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.quiz-score {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--ai-text-secondary);
}
.quiz-list {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}
.quiz-item {
  padding-bottom: 1.25rem;
  border-bottom: 1px dashed var(--ai-border);
}
.quiz-item:last-child {
  padding-bottom: 0;
  border-bottom: none;
}
.quiz-q-header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  margin-bottom: 0.85rem;
}
.q-num {
  flex-shrink: 0;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
  background: var(--ai-blue-bg);
  color: var(--ai-blue);
  margin-top: 0.15rem;
}
.q-text {
  margin: 0;
  font-weight: 600;
  font-size: 0.96rem;
  color: var(--ai-text-primary);
  line-height: 1.6;
}
.q-context {
  margin: 0.3rem 0 0;
  font-size: 0.84rem;
  color: var(--ai-text-secondary);
}
.quiz-options {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.quiz-opt-btn {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  width: 100%;
  text-align: left;
  padding: 0.68rem 0.9rem;
  border-radius: 10px;
  border: 1px solid var(--ai-border);
  background: var(--ai-surface);
  color: var(--ai-text-primary);
  cursor: pointer;
  transition: all 0.15s ease;
  font-size: 0.9rem;
  line-height: 1.55;
}
.quiz-opt-btn:hover {
  border-color: var(--vp-c-brand-1);
}
.quiz-opt-btn.correct {
  border-color: #10b981;
  background: rgba(16, 185, 129, 0.12);
}
.quiz-opt-btn.wrong {
  border-color: #f43f5e;
  background: rgba(244, 63, 94, 0.12);
}
.opt-badge {
  flex-shrink: 0;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.78rem;
  font-weight: 700;
  background: var(--ai-surface-elevated);
  border: 1px solid var(--ai-border-strong);
}
.quiz-feedback {
  margin-top: 0.75rem;
  padding: 0.75rem 1rem;
  border-radius: 8px;
  font-size: 0.86rem;
  line-height: 1.65;
}
.fb-ok {
  background: rgba(16, 185, 129, 0.1);
  border-left: 4px solid #10b981;
  color: var(--ai-text-primary);
}
.fb-err {
  background: var(--ai-amber-bg);
  border-left: 4px solid var(--ai-amber);
  color: var(--ai-text-primary);
}
</style>
