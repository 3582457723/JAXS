// Service Worker for J-Alert Disaster System
// Enables background operation and push notifications

const CACHE_NAME = 'j-alert-v1';
const urlsToCache = [
    '/',
    '/static/app.js',
    '/static/styles.css'
];

// Install Service Worker
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(urlsToCache))
    );
});

// Fetch event - serve from cache when offline
self.addEventListener('fetch', (event) => {
    event.respondWith(
        caches.match(event.request)
            .then((response) => {
                // Return cached version or fetch from network
                return response || fetch(event.request);
            })
    );
});

// Background sync for real-time alerts
self.addEventListener('sync', (event) => {
    if (event.tag === 'earthquake-check') {
        event.waitUntil(checkForEmergencies());
    }
});

// Push notification handling
self.addEventListener('push', (event) => {
    const options = {
        body: event.data ? event.data.text() : 'New disaster alert',
        icon: '/static/alert-icon.png',
        badge: '/static/badge-icon.png',
        vibrate: [200, 100, 200, 100, 200],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: 1
        },
        actions: [
            {
                action: 'explore',
                title: '詳細を見る',
                icon: '/static/view-icon.png'
            },
            {
                action: 'close',
                title: '閉じる',
                icon: '/static/close-icon.png'
            }
        ]
    };

    event.waitUntil(
        self.registration.showNotification('J-アラート', options)
    );
});

// Notification click handling
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    if (event.action === 'explore') {
        // Open the app and focus on disaster information
        event.waitUntil(
            clients.openWindow('/')
        );
    } else if (event.action === 'close') {
        // Just close the notification
        return;
    } else {
        // Default action - open the app
        event.waitUntil(
            clients.matchAll().then((clientList) => {
                for (const client of clientList) {
                    if (client.url === '/' && 'focus' in client) {
                        return client.focus();
                    }
                }
                if (clients.openWindow) {
                    return clients.openWindow('/');
                }
            })
        );
    }
});

// Background emergency check function
async function checkForEmergencies() {
    try {
        const response = await fetch('/api/earthquake');
        const earthquakes = await response.json();
        
        // Check for high-magnitude earthquakes (震度4以上)
        const emergencyEarthquakes = earthquakes.filter(eq => 
            eq.earthquake && eq.earthquake.maxScale >= 40
        );

        if (emergencyEarthquakes.length > 0) {
            const latest = emergencyEarthquakes[0];
            const magnitude = latest.earthquake.maxScale;
            const location = latest.earthquake.hypocenter.name;
            
            // Show emergency notification
            self.registration.showNotification('緊急地震速報', {
                body: `震度${magnitude} ${location}で地震が発生しました`,
                icon: '/static/emergency-icon.png',
                badge: '/static/badge-icon.png',
                vibrate: [300, 100, 300, 100, 300],
                tag: 'emergency-earthquake',
                requireInteraction: true,
                silent: false,
                data: {
                    earthquake: latest,
                    type: 'emergency'
                }
            });
        }
    } catch (error) {
        console.error('Background check failed:', error);
    }
}

// Periodic background sync (if supported)
self.addEventListener('periodicsync', (event) => {
    if (event.tag === 'disaster-monitor') {
        event.waitUntil(checkForEmergencies());
    }
});

// Message handling from main thread
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

// Update cache when new version is available
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
});