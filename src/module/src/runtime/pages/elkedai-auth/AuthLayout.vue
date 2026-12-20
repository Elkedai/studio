<script setup lang="ts">
import { computed, useFetch, useHead, useRuntimeConfig } from '#imports'
import { readablePrimary } from '../../auth/contrast'

/**
 * Elkedai fork (`elkedai.auth`): frame of the login pages. Own styles (classes `sa-*`), so the pages look the same
 * whatever CSS the site has. Colours meet WCAG AA on white; the brand colour is `elkedai.brandColor` (default #111827; one below 4.5:1 on white falls back to it).
 */
const config = useRuntimeConfig()
const brandColor = computed(() => readablePrimary((config.public.studio as { elkedai?: { brandColor?: string } }).elkedai?.brandColor))
const { data: site } = await useFetch<{ name: string }>('/api/auth/site', { key: 'studio-auth-site' })

// Account pages are not for search engines (the server also sends X-Robots-Tag).
useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
</script>

<template>
  <div
    class="studio-auth"
    :style="{ '--sa-primary': brandColor }"
  >
    <main
      id="main"
      class="sa-card"
    >
      <NuxtLink
        to="/"
        class="sa-site"
      >{{ site?.name ?? 'Website' }}</NuxtLink>
      <slot />
    </main>
  </div>
</template>

<style>
.studio-auth {
  --sa-text: #1a1a1a;
  --sa-muted: #4a4a4a;
  --sa-bg: #ffffff;
  --sa-surface: #f4f5f7;
  --sa-focus: #b35c00;
  --sa-border: #6b7280; /* 4.8:1 on white */
  --sa-error: #b91c1c; /* 6.5:1 on white */
  --sa-success: #15803d;
  --sa-radius: 0.5rem;
  box-sizing: border-box;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 2rem 1rem;
  background: var(--sa-surface);
  color: var(--sa-text);
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 1rem;
  line-height: 1.6;
}
.studio-auth *, .studio-auth *::before, .studio-auth *::after { box-sizing: border-box; }
.studio-auth a { color: var(--sa-primary); }
.studio-auth :focus-visible { outline: 3px solid var(--sa-focus); outline-offset: 2px; }
.studio-auth p { margin: 0; }
.sa-card { width: min(26rem, 100%); padding: 2rem; background: var(--sa-bg); border: 1px solid #d0d4da; border-radius: 0.75rem; }
.studio-auth .sa-site { display: inline-block; margin-bottom: 1.5rem; font-weight: 700; color: var(--sa-text); text-decoration: none; }
.sa-title { margin: 0 0 1.25rem; font-size: 1.5rem; line-height: 1.3; }
.studio-auth .sa-intro { margin: 0 0 1.25rem; color: var(--sa-muted); }
.studio-auth .sa-notice { padding: 1rem 1.25rem; border: 2px solid var(--sa-success); border-radius: var(--sa-radius); }
.studio-auth .sa-links { margin: 1.5rem 0 0; }
.sa-form { display: grid; gap: 1.25rem; }
.sa-field { display: grid; gap: 0.375rem; }
.sa-label { font-weight: 600; }
.studio-auth .sa-help { color: var(--sa-muted); font-size: 0.9375rem; }
.sa-input {
  width: 100%;
  min-height: 2.75rem; /* 44px target */
  padding: 0.625rem 0.75rem;
  font: inherit;
  color: var(--sa-text);
  background: var(--sa-bg);
  border: 1px solid var(--sa-border); /* meets 3:1 for UI components */
  border-radius: var(--sa-radius);
}
.sa-input[aria-invalid='true'] { border: 2px solid var(--sa-error); }
.studio-auth .sa-summary { padding: 1rem 1.25rem; border: 2px solid var(--sa-error); border-radius: var(--sa-radius); }
.sa-turnstile:empty { display: none; }
.sa-submit {
  width: 100%;
  min-height: 2.75rem;
  padding: 0.75rem 1.25rem;
  font: inherit;
  font-weight: 600;
  text-align: center;
  color: #fff;
  background: var(--sa-primary);
  border: 0;
  border-radius: var(--sa-radius);
  cursor: pointer;
}
.sa-submit:hover { filter: brightness(1.15); }
.sa-submit:disabled { opacity: 0.7; cursor: progress; }
.sa-password { display: flex; gap: 0.5rem; }
.sa-toggle {
  flex-shrink: 0;
  min-width: 4.5rem;
  min-height: 2.75rem;
  padding: 0 0.75rem;
  font: inherit;
  font-weight: 600;
  color: var(--sa-primary);
  background: var(--sa-bg);
  border: 1px solid var(--sa-border);
  border-radius: var(--sa-radius);
  cursor: pointer;
}
.sa-code { font-size: 1.5rem; letter-spacing: 0.4em; font-variant-numeric: tabular-nums; }
.sa-link-button { padding: 0; border: 0; background: none; font: inherit; color: var(--sa-primary); text-decoration: underline; cursor: pointer; }
.sa-visually-hidden {
  position: absolute !important;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
@media (prefers-reduced-motion: reduce) {
  .studio-auth * { transition: none !important; animation: none !important; }
}
</style>
