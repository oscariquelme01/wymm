/// <reference lib="webworker" />
// The service worker (vite-plugin-pwa, injectManifest): the app shell precached, every navigation
// answered with index.html, `/api/*` never touched (straight to the network), and Web Push.

import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { readPushMessage } from '@shared/lib/push-message'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] }

// A new version takes over at once; pages pick it up on their next navigation.
void self.skipWaiting()
clientsClaim()

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/api(\/|$)/] }))

self.addEventListener('push', (event) => {
  const { title, body, url } = readPushMessage(event.data?.text(), self.location.origin)
  event.waitUntil(self.registration.showNotification(title, { body, icon: '/pwa-192x192.png', badge: '/pwa-64x64.png', data: { url } }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data as { url?: string } | null)?.url ?? '/', self.location.origin).href
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find((client) => client.url.startsWith(self.location.origin))
    if (open) {
      await open.focus()
      // Only pages this worker controls can be navigated; others are just focused.
      await open.navigate(url).catch(() => null)
      return
    }
    await self.clients.openWindow(url)
  })())
})
