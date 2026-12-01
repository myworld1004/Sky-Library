/* Sky Library 알림 서비스 워커: 새 책 알림을 보여주고, 누르면 부모 메뉴를 연다 */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { notification: { title: "Sky Library", body: event.data ? event.data.text() : "" } };
  }
  const n = data.notification || {};
  const link = (data.fcmOptions && data.fcmOptions.link) || (data.fcm_options && data.fcm_options.link) || "/parent";
  event.waitUntil(
    self.registration.showNotification(n.title || "Sky Library", {
      body: n.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { link },
      tag: "sky-new-book",
      renotify: true,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || "/parent";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(link);
          return c.focus();
        }
      }
      return self.clients.openWindow(link);
    }),
  );
});
