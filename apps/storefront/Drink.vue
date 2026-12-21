<script setup lang="ts">
import type { Product } from './catalog'
defineProps<{ p: Product }>()
</script>
<template>
  <svg viewBox="0 0 190 190" aria-hidden="true" :style="{ color: p.ink }">
    <defs>
      <linearGradient id="glass">
        <stop stop-opacity=".45" />
        <stop offset=".09" stop-color="#fff" stop-opacity=".19" />
        <stop offset=".2" stop-color="#fff" stop-opacity=".44" />
        <stop offset=".28" stop-color="#fff" stop-opacity=".06" />
        <stop offset=".6" stop-color="#fff" stop-opacity="0" />
        <stop offset=".86" stop-opacity=".18" />
        <stop offset=".96" stop-opacity=".32" />
        <stop offset="1" stop-color="white" stop-opacity=".15" />
      </linearGradient>
      <linearGradient id="tin">
        <stop stop-color="#666" />
        <stop offset=".25" stop-color="#fff" />
        <stop offset=".55" stop-color="#aaa" />
        <stop offset=".75" stop-color="#eee" />
        <stop offset="1" stop-color="#666" />
      </linearGradient>
      <radialGradient id="shadow">
        <stop stop-opacity=".26" />
        <stop offset="1" stop-opacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="99" cy="176" rx="54" ry="7" fill="url(#shadow)" />
    <g v-if="p.shape === 'wine'">
      <path
        :id="'b' + p.id"
        d="M86 10H104V53C104 69 117 67 117 87V170Q117 178 112 178H78Q73 178 73 170V87C73 67 86 69 86 53Z"
        :fill="p.color"
      />
      <rect x="85" y="9" width="20" height="32" fill="#222e22" rx="2" />
      <path stroke="#b6945c" d="M85 34h20M85 14h20" />
      <rect x="73" y="94" width="44" height="58" fill="#fdf7e5" />
      <g fill="currentColor" text-anchor="middle" font-family="Georgia">
        <text x="95" y="106" font-size="5">DOMAINE</text>
        <text x="95" y="117" font-size="12">VERT</text>
        <text x="95" y="145" font-size="3.6">{{ p.sub }}</text>
      </g>
      <path d="M78 137l9-10 5 4 7-10 13 16Z" fill="#abb082" />
      <path d="M76 138q12-9 24-7l14 7" fill="#768263" />
      <path
        d="M86 10H104V53C104 69 117 67 117 87V170Q117 178 112 178H78Q73 178 73 170V87C73 67 86 69 86 53Z"
        fill="url(#glass)"
      />
    </g>
    <g v-else :transform="p.shape === 'slim' ? 'translate(9 -6) scale(.905 1.035)' : ''">
      <path d="M67 28H123L128 38V162L122 173H68L62 162V38Z" :fill="p.color" />
      <rect x="65" y="25" width="60" height="5" rx="2.5" fill="url(#tin)" />
      <rect x="67" y="171" width="56" height="5" rx="2" fill="url(#tin)" />
      <g fill="currentColor" text-anchor="middle">
        <template v-if="p.brand === 'Alpine'">
          <path d="M62 112l18-25 7 6 13-21 28 39v50H62Z" />
          <path d="M69 107l11-17 1 8 6-3 13-19 10 18-11-8-4 9-4-1-12 17 2-10Z" fill="#fff9db" />
          <text x="95" y="48" font-size="5" letter-spacing="1">EST. 1892</text>
          <text
            x="95"
            y="70"
            font-family="Georgia"
            font-style="italic"
            font-weight="bold"
            font-size="18"
            letter-spacing="-1"
          >
            Alpine
          </text>
          <text x="95" y="127" font-weight="bold" font-size="6.4" fill="white">{{ p.sub }}</text>
          <path stroke="#ffdf91" d="M76 133h38M84 136h22" />
          <text x="95" y="152" font-size="5" fill="white">{{ p.volume }}</text>
        </template>
        <template v-else-if="p.brand === 'Luma'">
          <circle cx="95" cy="113" r="29" fill="#ffe391" />
          <circle cx="95" cy="113" r="24" fill="#fb6925" />
          <path
            v-for="i in 10"
            :key="i"
            :transform="'rotate(' + 36 * i + ' 95 113)'"
            d="M95 113v-25"
            stroke="#fff0b0"
            stroke-width="2"
          />
          <path d="M95 87q-3-18 25-13-5 15-25 13" fill="#24573b" />
          <text
            x="95"
            y="69"
            transform="rotate(-9 95 69)"
            font-size="25"
            font-weight="900"
            letter-spacing="-2"
          >
            Luma
          </text>
          <text x="95" y="155" font-size="6" font-weight="bold">{{ p.sub }}</text>
        </template>
        <template v-else>
          <path
            v-for="i in 9"
            :key="i"
            :transform="'translate(0 ' + i * 5 + ')'"
            d="M62 99q17-13 33 0t33 0"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          />
          <text x="95" y="78" font-size="25" font-weight="800" letter-spacing="-2">fonte</text>
          <text x="95" y="157" font-size="6">{{ p.sub }}</text>
        </template>
      </g>
      <path d="M67 28H123L128 38V162L122 173H68L62 162V38Z" fill="url(#glass)" />
    </g>
  </svg>
</template>
