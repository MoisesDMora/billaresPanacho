<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { store } from './store/billiardStore'

const currentTime = ref('')

const updateTime = () => {
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }
  currentTime.value = new Date().toLocaleDateString('es-ES', options)
}

onMounted(() => {
  store.initializeStore()
  updateTime()
  setInterval(updateTime, 1000)
})
</script>

<template>
  <div id="app">
    <!-- Navbar -->
    <nav class="navbar">
      <router-link to="/" class="nav-brand">
        <span class="brand-icon">🎱</span>
        <span>Billares Panacho</span>
      </router-link>
      <div class="nav-time">
        <span>{{ currentTime }}</span>
      </div>
    </nav>

    <!-- Main Content Area -->
    <main class="main-container">
      <router-view v-slot="{ Component }">
        <transition name="fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
  </div>
</template>

<style>
/* Page transition animations */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
