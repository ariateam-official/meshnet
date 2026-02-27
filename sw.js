/**
 * ===============================================
 * مش‌نت - سرویس ورکر (Service Worker)
 * شبکه محلی آفلاین - PWA
 * ===============================================
 * 
 * ساخته شده توسط: طاها قاسمی
 * سال ساخت: ۱۴۰۴
 * نسخه: ۲.۰
 * 
 * این سرویس ورکر مسئول موارد زیر است:
 * ✅ کش کردن فایل‌ها برای اجرای آفلاین
 * ✅ مدیریت درخواست‌های شبکه
 * ✅ پشتیبانی از حالت آفلاین کامل
 * ✅ به‌روزرسانی خودکار کش
 * 
 * ===============================================
 */

const CACHE_NAME = 'meshnet-v2-1404';
const CACHE_VERSION = '1404.1';

// لیست فایل‌هایی که باید کش شوند
const urlsToCache = [
    '/',
    '/index.html',
    '/style.css',
    '/app.js',
    '/manifest.json',
    '/libs/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.2/dist/peerjs.min.js'
];

// ===============================================
// رویداد نصب (Install)
// ===============================================
self.addEventListener('install', event => {
    console.log('📦 سرویس ورکر مش‌نت در حال نصب... - طاها قاسمی ۱۴۰۴');
    
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                console.log('✅ کش با موفقیت ایجاد شد:', CACHE_NAME);
                console.log('👤 سازنده: طاها قاسمی');
                console.log('📅 سال ساخت: ۱۴۰۴');
                
                // اضافه کردن همه فایل‌ها به کش
                return cache.addAll(urlsToCache).then(() => {
                    console.log('📁 فایل‌های زیر با موفقیت کش شدند:');
                    urlsToCache.forEach(url => console.log('   - ' + url));
                });
            })
            .catch(error => {
                console.error('❌ خطا در کش کردن فایل‌ها:', error);
            })
    );
    
    // فعال‌سازی سریع سرویس ورکر
    self.skipWaiting();
});

// ===============================================
// رویداد فعال‌سازی (Activate)
// ===============================================
self.addEventListener('activate', event => {
    console.log('⚡ سرویس ورکر مش‌نت فعال شد - طاها قاسمی ۱۴۰۴');
    
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    // پاک کردن کش‌های قدیمی (غیر از نسخه فعلی)
                    if (cacheName !== CACHE_NAME) {
                        console.log('🗑️ پاک کردن کش قدیمی:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => {
            console.log('✅ سرویس ورکر آماده کار است');
            console.log('🎨 مش‌نت - ساخته شده توسط طاها قاسمی');
            console.log('📅 نسخه ۱۴۰۴');
            
            // کنترل تمام صفحات باز بدون نیاز به رفرش
            return self.clients.claim();
        })
    );
});

// ===============================================
// رویداد دریافت درخواست (Fetch)
// ===============================================
self.addEventListener('fetch', event => {
    // نادیده گرفتن درخواست‌های غیر HTTP
    if (!event.request.url.startsWith('http')) {
        return;
    }
    
    // استراتژی: Cache First, سپس Network
    event.respondWith(
        caches.match(event.request)
            .then(response => {
                // اگر در کش موجود بود، از کش برگردون
                if (response) {
                    console.log('📥 از کش:', event.request.url);
                    return response;
                }
                
                // وگرنه از شبکه بگیر
                console.log('🌐 از شبکه:', event.request.url);
                return fetch(event.request)
                    .then(networkResponse => {
                        // بررسی کن که پاسخ معتبر باشه
                        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
                            return networkResponse;
                        }
                        
                        // کش کردن پاسخ جدید برای استفاده بعدی
                        const responseToCache = networkResponse.clone();
                        caches.open(CACHE_NAME)
                            .then(cache => {
                                cache.put(event.request, responseToCache);
                                console.log('💾 ذخیره در کش:', event.request.url);
                            })
                            .catch(err => console.log('خطا در کش کردن:', err));
                        
                        return networkResponse;
                    })
                    .catch(error => {
                        console.log('❌ خطا در دریافت از شبکه:', event.request.url, error);
                        
                        // اگه آفلاین بود و درخواست HTML بود، صفحه اصلی رو برگردون
                        if (event.request.url.includes('.html') || event.request.mode === 'navigate') {
                            console.log('🔄 برگرداندن صفحه اصلی آفلاین');
                            return caches.match('/index.html');
                        }
                        
                        // برای فایل‌های دیگه، خطا برگردون
                        return new Response('آفلاین - مش‌نت', {
                            status: 503,
                            statusText: 'Service Unavailable',
                            headers: new Headers({
                                'Content-Type': 'text/plain',
                                'X-Generated-By': 'Taha Ghasemi - 1404'
                            })
                        });
                    });
            })
    );
});

// ===============================================
// رویداد سینک پس‌زمینه (Background Sync)
// ===============================================
self.addEventListener('sync', event => {
    console.log('🔄 رویداد سینک:', event.tag);
    
    if (event.tag === 'sync-messages') {
        event.waitUntil(syncMessages());
    }
});

// تابع سینک کردن پیام‌ها
async function syncMessages() {
    console.log('📤 تلاش برای سینک کردن پیام‌های آفلاین...');
    
    try {
        // اینجا می‌تونی منطق ارسال پیام‌های ذخیره شده رو پیاده‌سازی کنی
        const clients = await self.clients.matchAll();
        clients.forEach(client => {
            client.postMessage({
                type: 'SYNC_MESSAGES',
                timestamp: Date.now(),
                from: 'Taha Ghasemi - 1404'
            });
        });
        
        console.log('✅ سینک با موفقیت انجام شد');
    } catch (error) {
        console.log('❌ خطا در سینک:', error);
    }
}

// ===============================================
// رویداد پوش نوتیفیکیشن (Push)
// ===============================================
self.addEventListener('push', event => {
    console.log('📬 نوتیفیکیشن دریافت شد');
    
    const options = {
        body: event.data ? event.data.text() : 'پیام جدید در مش‌نت',
        icon: 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 100 100\'%3E%3Ccircle cx=\'50\' cy=\'50\' r=\'45\' fill=\'%231a73e8\'/%3E%3Ctext x=\'50\' y=\'70\' font-size=\'50\' text-anchor=\'middle\' fill=\'white\'%3E📡%3C/text%3E%3C/svg%3E',
        badge: 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 100 100\'%3E%3Ccircle cx=\'50\' cy=\'50\' r=\'45\' fill=\'%231a73e8\'/%3E%3Ctext x=\'50\' y=\'70\' font-size=\'50\' text-anchor=\'middle\' fill=\'white\'%3E📡%3C/text%3E%3C/svg%3E',
        vibrate: [200, 100, 200],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: 1,
            sender: 'طاها قاسمی - ۱۴۰۴'
        },
        actions: [
            {
                action: 'open',
                title: 'باز کردن مش‌نت'
            },
            {
                action: 'close',
                title: 'بستن'
            }
        ]
    };

    event.waitUntil(
        self.registration.showNotification('📡 مش‌نت - طاها قاسمی ۱۴۰۴', options)
    );
});

// ===============================================
// رویداد کلیک روی نوتیفیکیشن
// ===============================================
self.addEventListener('notificationclick', event => {
    console.log('🔔 کلیک روی نوتیفیکیشن');
    
    event.notification.close();
    
    if (event.action === 'open') {
        event.waitUntil(
            clients.openWindow('/')
        );
    }
});

// ===============================================
// رویداد دریافت پیام از کلاینت
// ===============================================
self.addEventListener('message', event => {
    console.log('💬 پیام از کلاینت:', event.data);
    
    if (event.data === 'SKIP_WAITING') {
        self.skipWaiting();
    }
    
    // پاسخ به کلاینت
    if (event.ports && event.ports[0]) {
        event.ports[0].postMessage({
            status: 'ok',
            message: 'سرویس ورکر مش‌نت فعال است',
            author: 'طاها قاسمی',
            year: '۱۴۰۴'
        });
    }
});

// ===============================================
// توابع کمکی
// ===============================================

// پاک کردن کش‌های اضافی
async function cleanupCaches() {
    const cacheNames = await caches.keys();
    const oldCaches = cacheNames.filter(name => name !== CACHE_NAME);
    
    return Promise.all(
        oldCaches.map(name => caches.delete(name))
    );
}

// بررسی وضعیت کش
async function checkCacheStatus() {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    
    console.log(`📊 وضعیت کش: ${keys.length} فایل ذخیره شده`);
    console.log('👤 سازنده: طاها قاسمی');
    console.log('📅 سال: ۱۴۰۴');
    
    return keys.length;
}

// ===============================================
// اجرای اولیه
// ===============================================
console.log('🚀 سرویس ورکر مش‌نت بارگذاری شد');
console.log('👤 طاها قاسمی - ۱۴۰۴');
console.log('📡 شبکه محلی آفلاین');

// چک کردن وضعیت اولیه کش
checkCacheStatus().then(count => {
    console.log(`✨ سرویس ورکر آماده کار با ${count} فایل کش شده است`);
});

// ===============================================
// پایان فایل سرویس ورکر
// ===============================================