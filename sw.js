// Offline support. Network first (so updates appear immediately when online),
// falling back to the cached copy when offline. Bump CACHE when the file list changes.

const CACHE = 'smit-v1';

const ASSETS = [
  './',
  'index.html',
  'students.html',
  'student.html',
  'attendance.html',
  'fees.html',
  'receipt.html',
  'courses.html',
  'settings.html',
  'css/base.css',
  'css/layout.css',
  'css/components.css',
  'css/print.css',
  'assets/favicon.svg',
  'assets/icons.svg',
  'js/core/dates.js',
  'js/core/errors.js',
  'js/core/ids.js',
  'js/core/migrations.js',
  'js/core/money.js',
  'js/core/storage.js',
  'js/core/validate.js',
  'js/domain/activity.js',
  'js/domain/attendance.js',
  'js/domain/backup.js',
  'js/domain/courses.js',
  'js/domain/fees.js',
  'js/domain/students.js',
  'js/ui/dialog.js',
  'js/ui/dom.js',
  'js/ui/form.js',
  'js/ui/nav.js',
  'js/ui/table.js',
  'js/ui/toast.js',
  'js/pages/attendance.js',
  'js/pages/courses.js',
  'js/pages/dashboard.js',
  'js/pages/fees.js',
  'js/pages/receipt.js',
  'js/pages/settings.js',
  'js/pages/student-detail.js',
  'js/pages/student-form.js',
  'js/pages/students.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/dev/')) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match('index.html');
        return Response.error();
      }),
  );
});
