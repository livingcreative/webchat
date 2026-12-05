<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ firstName: string; lastName: string }>()

const initials = computed(() => (props.firstName.charAt(0) + props.lastName.charAt(0)).toLocaleUpperCase())
</script>

<template>
  <div class="avatar"><span>{{ initials }}</span></div>
</template>

<style>
.media .avatar {
  font-size: 1.5em;
  color: #fff;
}
</style>
