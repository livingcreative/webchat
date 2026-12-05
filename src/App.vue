<script setup lang="ts">
import ChatUI from './components/ChatUI.vue'
import Login from './components/Login.vue'
import { state } from './chat.ts'
</script>

<template>
  <ChatUI v-if="state.me" />
  <Login v-else />
</template>
