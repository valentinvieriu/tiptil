<template>
  <Preferences :preferences="[colorScheme]">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </Preferences>
</template>

<script setup lang="ts">
import { colorScheme } from '~/utils/colorScheme'
</script>
