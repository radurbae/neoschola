self.addEventListener("push", (event) => {
  event.waitUntil(self.registration.showNotification("NeoSchola", {
    body: "Ada pemberitahuan baru. Buka NeoSchola untuk melihatnya.",
    icon: "/icon-192.png",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/notifications"));
});
