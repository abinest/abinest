<script setup lang="ts">
import { Toaster } from "@/components/ui/sonner";
</script>

<template>
  <RouterView />
  <toaster position="top-right" rich-colors close-button />
</template>
