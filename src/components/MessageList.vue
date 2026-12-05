<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { state, type UiMessage } from '../chat.ts'
import MessageGroup, { type Group } from './MessageGroup.vue'

const list = useTemplateRef<HTMLElement>('list')

// Consecutive messages from the same person are shown as one group.
const groups = computed(() => {
  const result: Group[] = []
  for (const message of state.messages) {
    const last = result.at(-1)
    if (last?.userId === message.userId) {
      last.messages.push(message)
    } else {
      result.push({
        userId: message.userId,
        firstName: message.firstName,
        lastName: message.lastName,
        time: message.time,
        mine: message.userId === state.me?.id,
        messages: [message] as UiMessage[]
      })
    }
  }
  return result
})

const content = useTemplateRef<HTMLElement>('content')

// Stay pinned to the bottom while the user is there, including when content grows
// later (an image finishing loading). Sending a message always jumps to the bottom.
let stick = true

function scrollToBottom() {
  const el = list.value
  if (el) el.scrollTop = el.scrollHeight
}

function onScroll() {
  const el = list.value!
  stick = el.scrollTop + el.clientHeight >= el.scrollHeight - 20
}

watch(
  () => state.messages.length,
  () => {
    if (state.messages.at(-1)?.userId === state.me?.id) stick = true
  }
)

const resizeObserver = new ResizeObserver(() => {
  if (stick) scrollToBottom()
})
onMounted(() => resizeObserver.observe(content.value!))
onBeforeUnmount(() => resizeObserver.disconnect())
</script>

<template>
  <div ref="list" @scroll="onScroll">
    <div ref="content" class="message-list chat-container">
      <MessageGroup v-for="(group, index) in groups" :key="index" :group="group" class="message-block" />
    </div>
  </div>
</template>

<style>
.message-list {
  padding-top: 1rem;
  .media-content {
    overflow: inherit;
  }
}
.message-block {
  padding-bottom: 10px;
  padding-left: 15px;
  padding-right: 15px;
}
</style>
