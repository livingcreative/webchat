<script lang="ts">
import type { UiMessage } from '../chat.ts'

export interface Group {
  userId: string
  firstName: string
  lastName: string
  time: Date
  mine: boolean
  messages: UiMessage[]
}
</script>

<script setup lang="ts">
import { ATT_FILE, ATT_IMAGE } from '../protocol.ts'
import { download, formatSize, formatTime } from '../chat.ts'
import Avatar from './Avatar.vue'

defineProps<{ group: Group }>()
</script>

<template>
  <div>
    <div :class="group.mine ? 'inner-messages my' : 'media'">
      <div v-if="!group.mine" class="media-left">
        <Avatar :first-name="group.firstName" :last-name="group.lastName" />
      </div>

      <div :class="{ 'media-content inner-messages': !group.mine }">
        <div>
          <small>
            <template v-if="!group.mine">{{ group.firstName }} {{ group.lastName }}, </template>
            {{ formatTime(group.time) }}
          </small>
        </div>

        <div :class="group.mine ? 'my' : 'party'">
          <div v-for="(msg, index) in group.messages" :key="index">
            <div v-for="att in msg.attachments" :key="att.id" class="attachments">
              <div class="message">
                <div class="attachment">
                  <i class="fa-solid" :class="att.type === ATT_IMAGE ? 'fa-image' : 'fa-file'"></i>

                  <a v-if="att.type === ATT_FILE && att.url" :href="att.url" :download="att.name">{{ att.name }}</a>
                  <span v-else>{{ att.name }}</span>

                  <button
                    v-if="!group.mine && att.status !== 'done'"
                    class="button download"
                    :class="{ 'is-loading': att.status === 'downloading' }"
                    :title="att.status === 'failed' ? 'Try again' : 'Download'"
                    @click="download(att, group.userId)"
                  >
                    <i class="fa-solid" :class="att.status === 'failed' ? 'fa-rotate-right' : 'fa-download'"></i>
                  </button>
                  <i v-else-if="att.status === 'done'" class="fa-solid fa-check"></i>
                </div>

                <img v-if="att.type === ATT_IMAGE && att.url" class="preview" :src="att.url" :alt="att.name">

                <div class="att-info">
                  {{ formatSize(att.size) }}
                  <span v-if="att.status === 'failed'" class="has-text-danger">· {{ att.error ?? 'not available' }}</span>
                </div>
              </div>
            </div>

            <div v-if="msg.text" class="message"><div class="text">{{ msg.text }}</div></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.inner-messages.my {
  text-align: right;
}

.my .message {
  background-color: #fff;
  border-top-right-radius: 0;
  margin-left: 100px;
  > .text {
    text-align: left;
  }
}

.party .message {
  background-color: #ececec;
  border-top-left-radius: 0;
  margin-right: 30px;
}

.message .text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.attachments .message {
  .attachment {
    display: flex;
    align-items: center;
    gap: 5px;
    > i {
      color: #aaa;
    }
    > .button.download {
      border: none;
      background: none;
      color: #8ac;
      width: 24px;
      height: 24px;
      padding: 0;
      &:hover {
        background: #8cf;
        color: #fff;
        border-radius: 12px;
      }
    }
  }
  .att-info {
    text-align: right;
    color: #aaa;
    font-size: 0.75em;
  }
  .preview {
    display: block;
    max-width: 200px;
    margin: 4px 0;
  }
}
</style>
