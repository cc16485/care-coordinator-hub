/* TEAM LINE NOTIFICATIONS (Samantha 2026-12-18, "Start with those"). The phone or computer runs this in the background
   to show a Team Line notification and open the conversation when it is tapped. Registered by teamline.html with
   scope /teamline only, so it never touches the Hub's other pages. No fetch handler: nothing is cached, the page
   always loads fresh. The words come from the job team-line-nudge (Staffing repo) and never say what the message says. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });

self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch(err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Team Line', {
    body: d.body || 'New message. Open Team Line.',
    tag: d.tag || 'team-line',
    renotify: true,
    icon: '/cc-office-icon-180.png',
    badge: '/cc-office-icon-180.png',
    data: { url: d.url || '/teamline' }
  }));
});

self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || '/teamline', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf('/teamline') !== -1 && 'focus' in c) {
        c.postMessage({ teamLineOpen: url });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
