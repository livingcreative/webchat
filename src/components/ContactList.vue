<script setup lang="ts">
import type { UserInfo } from '../protocol.ts'
import Avatar from './Avatar.vue'

defineProps<{ contacts: Record<string, UserInfo> }>()
</script>

<template>
  <div>
    <div v-for="(contact, id) in contacts" :key="id" class="media contact-item">
      <div class="media-left">
        <Avatar :first-name="contact.firstName" :last-name="contact.lastName" />
      </div>
      <div class="media-content contact-info">
        <div class="no-wrap"><strong>{{ contact.firstName }} {{ contact.lastName }}</strong></div>
        <div class="no-wrap">{{ contact.lastMessage }}</div>
      </div>
    </div>
  </div>
</template>

<style>
.contact-item {
  padding-left: 15px;
  padding-right: 15px;
  position: relative;
  &:first-child {
    padding-top: 1rem;
  }
  &:last-child {
    padding-bottom: 1rem;
  }
  .contact-info {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    position: absolute;
    left: 76px;
    right: 6px;
  }
}
</style>
