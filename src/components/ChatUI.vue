<script setup lang="ts">
import { ref } from 'vue'
import { ATT_FILE, ATT_IMAGE, type AttachmentType } from '../protocol.ts'
import { logOut, sendMessage, state, type PendingFile } from '../chat.ts'
import ContactList from './ContactList.vue'
import MessageList from './MessageList.vue'

const contactsActive = ref(true)
const menuActive = ref(false)
const text = ref('')
const pending = ref<PendingFile[]>([])

function attach(type: AttachmentType, event: Event) {
  const input = event.target as HTMLInputElement
  for (const file of input.files ?? []) {
    pending.value.push({ type, file })
  }
  input.value = ''
}

function send() {
  sendMessage(text.value, pending.value)
  text.value = ''
  pending.value = []
}

// Enter sends, Shift+Enter starts a new line.
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    send()
  }
}
</script>

<template>
  <div class="chat-ui" :class="{ 'contacts-active': contactsActive }">
    <div class="header">
      <div class="contacts-toggle" @click="contactsActive = !contactsActive">
        <div></div><div></div><div></div>
      </div>
      <div class="chat-info">
        <div>{{ state.title }}</div>
        <div>This chat is awesome!</div>
      </div>
      <div class="menu">
        <div class="dropdown-background" :class="{ 'is-active': menuActive }" @click="menuActive = false"></div>
        <div class="dropdown is-right" :class="{ 'is-active': menuActive }">
          <div class="dropdown-trigger">
            <div class="menu-btn" :class="{ 'is-active': menuActive }" @click="menuActive = !menuActive">
              <ul><li></li><li></li><li></li></ul>
            </div>
          </div>
          <div class="dropdown-menu" role="menu">
            <div class="dropdown-content">
              <a class="dropdown-item" @click.prevent="logOut">Log out</a>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="contacts">
      <div class="media you">
        <div class="media-left">
          <div class="avatar"><span>You</span></div>
        </div>
        <div class="media-content">
          <div class="no-wrap"><strong>{{ state.me?.firstName }} {{ state.me?.lastName }}</strong></div>
        </div>
      </div>
      <div class="contact-container">
        <ContactList :contacts="state.contacts" />
      </div>
    </div>

    <div class="messages">
      <MessageList class="chat-area" />

      <div class="input-area">
        <div class="chat-container input-controls">
          <div>
            <div>
              <div v-if="pending.length > 0" class="attachments">
                <div v-for="(item, index) in pending" :key="index" class="attachment">
                  <i class="fa-solid" :class="item.type === ATT_IMAGE ? 'fa-image' : 'fa-file'"></i>
                  <span>{{ item.file.name }}</span>
                  <button class="delete" @click="pending.splice(index, 1)"></button>
                </div>
              </div>
              <textarea v-model="text" class="textarea" rows="3" placeholder="Type some text" @keydown="onKeydown"></textarea>
            </div>
            <div>
              <div class="input-buttons">
                <label class="input-button" title="Attach image">
                  <input type="file" accept="image/*" multiple @change="attach(ATT_IMAGE, $event)">
                  <i class="fa-regular fa-image"></i>
                </label>
                <label class="input-button" title="Attach file">
                  <input type="file" multiple @change="attach(ATT_FILE, $event)">
                  <i class="fa-solid fa-paperclip"></i>
                </label>
                <button class="input-button send" title="Send" @click="send">
                  <i class="fa-solid fa-arrow-right"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.chat-ui {
  position: fixed;
  inset: 0;

  .header {
    position: absolute;
    left: 0;
    top: 0;
    right: 0;
    height: 80px;
    background-color: #444;
    padding: 15px;
    box-shadow: 0 0 10px rgba(0, 0, 0, 0.2);
    z-index: 1000;
    display: flex;
    justify-content: space-between;

    .contacts-toggle {
      display: inline-flex;
      width: 50px;
      height: 50px;
      flex-direction: column;
      justify-content: space-around;
      align-items: stretch;
      padding: 10px;
      cursor: pointer;

      div {
        height: 4px;
        background-color: #fff;
      }
    }

    .chat-info {
      overflow: hidden;
      flex-shrink: 100;
      display: inline-block;
      color: #fff;
      padding: 0 15px;

      div {
        white-space: nowrap;
        text-overflow: ellipsis;
        overflow: hidden;
        &:first-child {
          font-size: 1.25em;
        }
        &:last-child {
          font-size: 0.75em;
          color: #aaa;
        }
      }
    }

    .menu {
      display: inline-block;
      margin: 9px;

      .dropdown-background {
        background-color: rgba(0, 0, 0, 0.2);
        display: none;
        &.is-active {
          position: fixed;
          inset: 0;
          display: block;
        }
      }

      .menu-btn {
        width: 32px;
        height: 32px;
        text-align: center;
        cursor: pointer;

        &:hover {
          background-color: #ececec;
        }
        &.is-active {
          background-color: #8cf;
          li {
            border-color: #24c;
          }
        }

        ul {
          line-height: 32px;
        }

        li {
          display: inline-block;
          width: 4px;
          height: 4px;
          border: #ccc solid 1px;
          background-color: #fff;
          margin-right: 5px;
          &:last-child {
            margin-right: 0;
          }
        }
      }
    }
  }

  .contacts {
    position: absolute;
    left: 0;
    top: 80px;
    width: 0;
    bottom: 0;
    background-color: #fff;
    display: flex;
    flex-flow: column;

    .you {
      flex-shrink: 0;
      border-bottom: 1px solid rgba(219, 219, 219, 0.5);
      overflow: hidden;
      align-items: center;

      .avatar {
        border: 1px solid #ccc;
        background-color: #ececec;
        > span {
          font-size: 0.75em;
          color: #888;
        }
      }
    }

    .contact-container {
      overflow-x: hidden;
      overflow-y: auto;
    }
  }

  &.contacts-active {
    .contacts {
      width: auto;
      right: 0;
    }
    .messages {
      left: auto;
      width: 0;
    }
    .you {
      padding: 15px;
    }
    @media screen and (min-width: 768px) {
      .contacts {
        width: 300px;
      }
      .messages {
        left: 300px;
        width: auto;
      }
      .chat-info {
        position: absolute;
        left: 300px;
      }
    }
  }

  .messages {
    position: absolute;
    left: 0;
    top: 80px;
    bottom: 0;
    right: 0;
    background-color: #eaeaea;
    display: flex;
    flex-direction: column;

    .chat-area {
      overflow-x: hidden;
      overflow-y: auto;
      flex-grow: 100;
      background-color: #f8f8f8;
    }

    .input-area {
      padding: 1rem 0;

      .input-controls {
        padding: 0 15px;

        .attachments {
          margin: -2px;
          margin-bottom: 10px;

          .attachment {
            display: inline-flex;
            flex-wrap: nowrap;
            align-items: center;
            background-color: #fff;
            border-radius: 10px;
            padding: 2px 5px;
            box-shadow: 5px 5px 5px rgba(0, 0, 0, 0.2);
            margin: 2px;

            > * {
              margin: 2px 5px;
            }
          }
        }

        > div {
          display: flex;
          > div {
            &:first-child {
              flex-grow: 100;
            }
            &:last-child {
              display: flex;
              align-items: flex-end;
            }
          }
        }

        .input-buttons {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-left: 10px;

          .input-button {
            width: 40px;
            height: 40px;
            flex: none;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 0;
            border: none;
            border-radius: 50%;
            background: none;
            color: #8ac;
            font-size: 1rem;
            line-height: 1;
            cursor: pointer;

            > input {
              display: none;
            }

            &:hover {
              color: #fff;
              background-color: #8cf;
            }
          }
        }
      }
    }
  }
}
</style>
