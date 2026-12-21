<script setup lang="ts">
import { ref } from 'vue'
import { UiButton, UiBadge, UiCard, UiInput, UiDialog, UiPrice } from './index'
const query = ref(''),
  dialog = ref<InstanceType<typeof UiDialog>>()
</script>
<template>
  <UiCard data-example="UiCard">
    <small>GROVE MARKET</small>
    <h1>Fresh arrivals</h1>
    <div class="samples">
      <UiPrice data-example="UiPrice" :amount="2.49" :old="3.49" /><UiBadge variant="discount"
        >−29%</UiBadge
      >
    </div>
  </UiCard>
  <section data-example="UiButton">
    <code>UiButton</code>
    <div class="samples">
      <UiButton>Add to cart</UiButton><UiButton variant="soft">Save</UiButton
      ><UiButton variant="plain">Cancel</UiButton>
    </div>
  </section>
  <section data-example="UiBadge">
    <code>UiBadge</code>
    <div class="samples">
      <UiBadge>Organic</UiBadge><UiBadge variant="warning">18+</UiBadge
      ><UiBadge variant="danger">Sold out</UiBadge><UiBadge variant="success">In stock</UiBadge>
    </div>
  </section>
  <section data-example="UiInput">
    <code>UiInput</code
    ><UiInput v-model="query" aria-label="Search example" placeholder="Search drinks…" />
  </section>
  <section data-example="UiDialog">
    <code>UiDialog</code><UiButton variant="soft" @click="dialog?.showModal()">Open example</UiButton
    ><UiDialog ref="dialog" aria-label="Example dialog"
      ><h2>Product details</h2>
      <UiButton @click="dialog?.close()">Close example</UiButton></UiDialog
    >
  </section>
</template>
<style>
body {
  margin: 0;
  background: var(--surface);
  color: var(--ink);
  font: var(--font-size) var(--font-body);
}
article {
  padding: var(--space-6);
  background: var(--banner) !important;
  color: var(--brand) !important;
}
h1,
h2 {
  font-family: var(--font-heading);
  margin: var(--space-2) 0;
}
small {
  font-size: 10px;
  font-weight: bold;
  letter-spacing: 2px;
}
.samples {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;
}
section {
  padding: var(--space-4) var(--space-1);
  border-bottom: 1px solid var(--border);
}
code {
  display: block;
  color: var(--muted);
  margin-bottom: var(--space-2);
}
</style>
