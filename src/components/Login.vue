<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import * as api from '../api.ts'
import { logIn } from '../chat.ts'

type NickState = 'unknown' | 'checking' | 'available' | 'taken'

const nick = ref('')
const firstName = ref('')
const lastName = ref('')
const nickState = ref<NickState>('unknown')
const loading = ref(false)
const error = ref('')

const ready = computed(() => nickState.value === 'available' && firstName.value !== '' && lastName.value !== '')

// Check the nickname 500 ms after the user stops typing; ignore answers to older checks.
let timer: number | undefined
let checkId = 0
watch(nick, id => {
  const current = ++checkId
  clearTimeout(timer)

  if (id.length < 3) {
    nickState.value = 'unknown'
    return
  }

  nickState.value = 'checking'
  timer = window.setTimeout(async () => {
    const available = await api.isNickAvailable(id).catch(() => false)
    if (current === checkId) nickState.value = available ? 'available' : 'taken'
  }, 500)
})

async function submit() {
  if (!ready.value) return

  loading.value = true
  error.value = ''
  try {
    await logIn({ id: nick.value, firstName: firstName.value, lastName: lastName.value })
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Login failed'
    loading.value = false
  }
}
</script>

<template>
  <div class="modal is-active login">
    <div class="modal-background"></div>
    <form class="modal-content box" @submit.prevent="submit">
      <div class="field is-grouped is-grouped-centered">
        <figure class="image logo"><img src="../assets/img/logo.png" alt=""></figure>
      </div>
      <div class="field">
        <h1 class="title">Welcome to WebRTC chat!</h1>
      </div>
      <div class="field">
        <p class="control has-icons-left has-icons-right" :class="{ 'is-loading': nickState === 'checking' }">
          <input v-model.trim="nick" class="input" type="text" placeholder="Nickname" :disabled="loading">
          <span class="icon is-small is-left"><i class="fa-solid fa-user"></i></span>
          <span class="icon is-small is-right">
            <i v-if="nickState === 'available'" class="fa-solid fa-check has-text-success"></i>
            <i v-else-if="nickState === 'taken'" class="fa-solid fa-xmark has-text-danger"></i>
          </span>
        </p>
        <p v-if="nickState === 'taken'" class="help is-danger">This nickname is taken</p>
      </div>
      <div class="field">
        <input v-model.trim="firstName" class="input" type="text" placeholder="First name" :disabled="loading">
      </div>
      <div class="field">
        <input v-model.trim="lastName" class="input" type="text" placeholder="Last name" :disabled="loading">
      </div>
      <div class="field is-grouped is-grouped-right">
        <p v-if="error" class="help is-danger login-error">{{ error }}</p>
        <p class="control">
          <button class="button is-info" :class="{ 'is-loading': loading }" :disabled="!ready">Login</button>
        </p>
      </div>
    </form>
  </div>
</template>

<style>
.login {
  .title {
    padding: 20px 0;
    text-align: center;
  }
  .button {
    width: 100px;
  }
  .login-error {
    flex-grow: 1;
    align-self: center;
  }
  .modal-background {
    background-color: #ccc;
  }
  .modal-content.box {
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.1);
    max-height: none;
  }
  .image.logo {
    width: 290px;
    height: 171px;
    @media screen and (max-height: 735px) {
      width: 145px;
      height: 85px;
    }
  }
}
</style>
