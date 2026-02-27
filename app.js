// ===============================================
// مش‌نت - شبکه محلی آفلاین
// نسخه ۲.۰ - ساخته شده توسط طاها قاسمی - ۱۴۰۴
// ===============================================

// ---------- تنظیمات اولیه ----------
const CONFIG = {
    MAX_HOPS: 3,                 // حداکثر hops برای پیام‌های مش
    BROADCAST_INTERVAL: 3000,     // فاصله پخش خودکار (ms)
    RECONNECT_DELAY: 5000,        // تأخیر اتصال مجدد
    STUN_SERVERS: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302'
    ]
};

// ---------- متغیرهای سراسری ----------
let peer = null;
let myId = '';
let myUsername = 'کاربر';
let connections = {};              // اتصالات فعال
let peers = [];                    // لیست کاربران شناخته شده
let messageHistory = [];           // تاریخچه پیام‌ها
let broadcastChannel = null;       // کانال پخش محلی
let reconnectTimers = {};          // تایمرهای اتصال مجدد
let pendingMessages = [];          // پیام‌های در انتظار ارسال

// تشخیص محیط گیت‌هاب
const IS_GITHUB = window.location.hostname.includes('github.io');
if (IS_GITHUB) {
    console.log('🌐 اجرا روی GitHub Pages - ساخته شده توسط طاها قاسمی ۱۴۰۴');
}

// ---------- ارجاع به المنت‌های DOM ----------
const elements = {
    myId: document.getElementById('my-id'),
    networkStatus: document.getElementById('network-status'),
    userCount: document.getElementById('user-count'),
    usersContainer: document.getElementById('users-container'),
    messages: document.getElementById('messages'),
    messageInput: document.getElementById('messageInput'),
    sendBtn: document.getElementById('sendBtn'),
    username: document.getElementById('username'),
    peerIdInput: document.getElementById('peerIdInput'),
    joinBtn: document.getElementById('joinNetworkBtn'),
    connectBtn: document.getElementById('connectDirectBtn'),
    copyBtn: document.getElementById('copyIdBtn'),
    installPrompt: document.getElementById('installPrompt'),
    installBtn: document.getElementById('installBtn')
};

// ===============================================
// راه‌اندازی اولیه
// ===============================================
function init() {
    loadSavedData();
    setupEventListeners();
    initPeer();
    setupBroadcastChannel();
    registerServiceWorker();
    setupPWAInstall();
    
    // اضافه کردن پیام خوش‌آمدگویی با نام سازنده
    addSystemMessage('🎨 ساخته شده توسط طاها قاسمی - زمستان ۱۴۰۴');
    addSystemMessage('📡 مش‌نت - شبکه محلی آفلاین');
    addSystemMessage('برنامه آماده است. برای ورود به شبکه نام خود را وارد کنید.');
}

// بارگذاری اطلاعات ذخیره شده
function loadSavedData() {
    try {
        const savedUsername = localStorage.getItem('mesh_username');
        if (savedUsername) {
            myUsername = savedUsername;
            elements.username.value = savedUsername;
        }
        
        const savedMessages = localStorage.getItem('mesh_messages');
        if (savedMessages) {
            messageHistory = JSON.parse(savedMessages);
            // نمایش آخرین پیام‌ها
            messageHistory.slice(-20).forEach(msg => {
                displayMessage(msg.text, msg.isOwn, msg.sender, msg.time);
            });
        }
    } catch (e) {
        console.log('خطا در بارگذاری اطلاعات:', e);
    }
}

// ثبت event listenerها
function setupEventListeners() {
    elements.joinBtn.addEventListener('click', joinNetwork);
    elements.connectBtn.addEventListener('click', connectDirect);
    elements.sendBtn.addEventListener('click', sendMessage);
    elements.messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });
    elements.copyBtn.addEventListener('click', copyMyId);
}

// ===============================================
// راه‌اندازی PeerJS
// ===============================================
function initPeer() {
    updateStatus('در حال راه‌اندازی...', 'offline');
    
    peer = new Peer({
        config: {
            iceServers: CONFIG.STUN_SERVERS.map(url => ({ urls: url }))
        },
        debug: 2  // سطح لاگ برای دیباگ
    });

    peer.on('open', (id) => {
        myId = id;
        elements.myId.textContent = id;
        updateStatus('آنلاین - آماده اتصال', 'online');
        addSystemMessage(`✅ شناسه شما: ${id}`);
        addSystemMessage(`👤 سازنده: طاها قاسمی - ۱۴۰۴`);
        
        // شروع پخش خودکار
        startAutoBroadcast();
    });

    peer.on('connection', (conn) => {
        handleIncomingConnection(conn);
    });

    peer.on('error', (err) => {
        console.error('خطای Peer:', err);
        updateStatus('خطا در اتصال', 'offline');
        addSystemMessage(`❌ خطا: ${err.type}`);
        
        // تلاش مجدد بعد از ۵ ثانیه
        setTimeout(() => {
            if (peer.disconnected) {
                peer.reconnect();
            }
        }, CONFIG.RECONNECT_DELAY);
    });

    peer.on('disconnected', () => {
        updateStatus('قطع اتصال - تلاش مجدد...', 'offline');
        addSystemMessage('⚠️ ارتباط با سرور قطع شد. در حال تلاش مجدد...');
        
        setTimeout(() => {
            peer.reconnect();
        }, CONFIG.RECONNECT_DELAY);
    });
}

// ===============================================
// پخش در شبکه محلی (Broadcast)
// ===============================================
function setupBroadcastChannel() {
    try {
        broadcastChannel = new BroadcastChannel('mesh_network_local');
        
        broadcastChannel.onmessage = (event) => {
            const data = event.data;
            if (data.peerId && data.peerId !== myId) {
                // کاربر جدید پیدا شد
                handleDiscoveredPeer(data.peerId, data.username);
            }
        };
        
        // همچنین از localStorage برای کشف استفاده می‌کنیم
        window.addEventListener('storage', (e) => {
            if (e.key === 'mesh_peer_announce') {
                try {
                    const data = JSON.parse(e.newValue);
                    if (data.peerId && data.peerId !== myId) {
                        handleDiscoveredPeer(data.peerId, data.username);
                    }
                } catch (e) {}
            }
        });
    } catch (e) {
        console.log('BroadcastChannel پشتیبانی نمی‌شود:', e);
    }
}

function startAutoBroadcast() {
    // پخش در BroadcastChannel
    setInterval(() => {
        if (broadcastChannel) {
            broadcastChannel.postMessage({
                peerId: myId,
                username: myUsername,
                timestamp: Date.now()
            });
        }
        
        // پخش در localStorage
        try {
            localStorage.setItem('mesh_peer_announce', JSON.stringify({
                peerId: myId,
                username: myUsername,
                time: Date.now()
            }));
        } catch (e) {}
    }, CONFIG.BROADCAST_INTERVAL);
}

function handleDiscoveredPeer(peerId, username) {
    // اگه قبلاً نداریم و به خودمون نیست، به لیست اضافه کن
    if (!peers.find(p => p.id === peerId) && peerId !== myId) {
        peers.push({
            id: peerId,
            username: username || 'کاربر',
            discoveredAt: Date.now()
        });
        
        updateUsersList();
        addSystemMessage(`🔍 کاربر جدید پیدا شد: ${username || 'کاربر'}`);
        
        // اتصال خودکار به کاربر جدید
        if (!connections[peerId]) {
            setTimeout(() => connectToPeer(peerId), 1000);
        }
    }
}

// ===============================================
// مدیریت اتصالات
// ===============================================
function joinNetwork() {
    myUsername = elements.username.value.trim() || 'کاربر';
    localStorage.setItem('mesh_username', myUsername);
    
    elements.joinBtn.textContent = '✅ وارد شدید';
    elements.joinBtn.disabled = true;
    
    addSystemMessage(`👤 شما با نام "${myUsername}" وارد شبکه شدید`);
    addSystemMessage(`🎨 شبکه مش‌نت - ساخته طاها قاسمی ۱۴۰۴`);
    
    // فعال کردن چت اگر اتصالی هست
    checkAndEnableChat();
}

function connectToPeer(peerId) {
    if (connections[peerId] || peerId === myId) return;
    
    addSystemMessage(`🔄 در حال اتصال به ${peerId.substring(0, 8)}...`);
    
    const conn = peer.connect(peerId, {
        reliable: true,
        serialization: 'json'
    });
    
    setupConnection(conn);
}

function connectDirect() {
    const targetId = elements.peerIdInput.value.trim();
    if (targetId) {
        connectToPeer(targetId);
        elements.peerIdInput.value = '';
    }
}

function handleIncomingConnection(conn) {
    addSystemMessage(`📞 اتصال ورودی از ${conn.peer.substring(0, 8)}...`);
    setupConnection(conn);
}

function setupConnection(conn) {
    conn.on('open', () => {
        connections[conn.peer] = conn;
        
        // ارسال اطلاعات خودم
        conn.send({
            type: 'handshake',
            username: myUsername,
            id: myId,
            timestamp: Date.now()
        });
        
        updateUsersList();
        checkAndEnableChat();
        
        // پاک کردن تایمر reconnect اگه هست
        if (reconnectTimers[conn.peer]) {
            clearTimeout(reconnectTimers[conn.peer]);
            delete reconnectTimers[conn.peer];
        }
        
        addSystemMessage(`✅ متصل شد به ${conn.peer.substring(0, 8)}`);
        
        // ارسال پیام‌های در انتظار
        sendPendingMessages(conn.peer);
    });

    conn.on('data', (data) => {
        handleReceivedData(data, conn.peer);
    });

    conn.on('close', () => {
        delete connections[conn.peer];
        updateUsersList();
        checkAndEnableChat();
        addSystemMessage(`🔌 اتصال با ${conn.peer.substring(0, 8)} قطع شد`);
        
        // تلاش برای اتصال مجدد
        reconnectTimers[conn.peer] = setTimeout(() => {
            if (!connections[conn.peer]) {
                connectToPeer(conn.peer);
            }
        }, CONFIG.RECONNECT_DELAY);
    });

    conn.on('error', (err) => {
        console.log('خطای اتصال:', err);
    });
}

// ===============================================
// مدیریت داده‌ها
// ===============================================
function handleReceivedData(data, fromPeerId) {
    switch(data.type) {
        case 'handshake':
            // دریافت اطلاعات کاربر
            updatePeerInfo(fromPeerId, data.username);
            break;
            
        case 'message':
            // پیام چت
            displayMessage(data.text, false, data.username, data.time);
            saveMessage({
                text: data.text,
                isOwn: false,
                sender: data.username,
                time: data.time
            });
            
            // فوروارد به بقیه (شبکه مش)
            if (data.hops < CONFIG.MAX_HOPS) {
                forwardMessage(data, fromPeerId);
            }
            break;
            
        case 'relay':
            // پیام رله شده
            if (data.target === myId) {
                // مال منه
                displayMessage(data.text, false, data.originalSender, data.time);
                saveMessage({
                    text: data.text,
                    isOwn: false,
                    sender: data.originalSender,
                    time: data.time
                });
            } else if (data.hops < CONFIG.MAX_HOPS) {
                // رله به بقیه
                data.hops++;
                forwardMessage(data, fromPeerId);
            }
            break;
            
        case 'ping':
            // برای بررسی وضعیت
            if (connections[fromPeerId]) {
                connections[fromPeerId].send({ type: 'pong' });
            }
            break;
    }
}

function forwardMessage(message, excludePeer) {
    Object.keys(connections).forEach(peerId => {
        if (peerId !== excludePeer && connections[peerId]) {
            try {
                connections[peerId].send(message);
            } catch (e) {}
        }
    });
}

function updatePeerInfo(peerId, username) {
    const peerIndex = peers.findIndex(p => p.id === peerId);
    if (peerIndex >= 0) {
        peers[peerIndex].username = username;
    } else {
        peers.push({ id: peerId, username: username, discoveredAt: Date.now() });
    }
    updateUsersList();
}

// ===============================================
// ارسال پیام
// ===============================================
function sendMessage() {
    const text = elements.messageInput.value.trim();
    if (!text || Object.keys(connections).length === 0) return;
    
    const messageData = {
        type: 'message',
        text: text,
        username: myUsername,
        time: new Date().toLocaleTimeString('fa-IR'),
        hops: 0,
        id: generateMessageId()
    };
    
    // نمایش در صفحه خودم
    displayMessage(text, true, myUsername, messageData.time);
    
    // ذخیره در تاریخچه
    saveMessage({
        text: text,
        isOwn: true,
        sender: myUsername,
        time: messageData.time
    });
    
    // ارسال به همه
    let sent = false;
    Object.keys(connections).forEach(peerId => {
        try {
            connections[peerId].send(messageData);
            sent = true;
        } catch (e) {}
    });
    
    if (!sent) {
        // اگه کسی آنلاین نبود، برای بعد ذخیره کن
        pendingMessages.push(messageData);
        addSystemMessage('📦 پیام برای ارسال بعدی ذخیره شد');
    }
    
    elements.messageInput.value = '';
}

function sendPendingMessages(toPeerId) {
    if (pendingMessages.length === 0) return;
    
    pendingMessages.forEach(msg => {
        if (connections[toPeerId]) {
            connections[toPeerId].send(msg);
        }
    });
    
    pendingMessages = pendingMessages.filter(msg => {
        return !connections[toPeerId]; // نگه دار اگه هنوز ارسال نشده
    });
}

// ===============================================
// نمایش‌ها و رابط کاربری
// ===============================================
function displayMessage(text, isOwn, sender, time) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'own' : 'other'}`;
    messageDiv.innerHTML = `
        <strong>${sender || 'ناشناس'}</strong>: ${escapeHtml(text)}
        <small>${time || new Date().toLocaleTimeString('fa-IR')}</small>
    `;
    elements.messages.appendChild(messageDiv);
    elements.messages.scrollTop = elements.messages.scrollHeight;
}

function addSystemMessage(text) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message system';
    messageDiv.textContent = text;
    elements.messages.appendChild(messageDiv);
    elements.messages.scrollTop = elements.messages.scrollHeight;
}

function updateUsersList() {
    elements.usersContainer.innerHTML = '';
    
    // خودم
    const meCard = document.createElement('div');
    meCard.className = 'user-card online';
    meCard.innerHTML = `
        <div style="font-size: 24px; margin-bottom: 5px;">👤</div>
        <div><strong>${myUsername}</strong></div>
        <div style="font-size: 10px; color: #666;">${myId.substring(0, 6)}...</div>
        <div style="color: #34a853; font-size: 12px; margin-top: 5px;">● من</div>
    `;
    elements.usersContainer.appendChild(meCard);
    
    // کاربران متصل
    let onlineCount = 0;
    peers.forEach(peer => {
        if (connections[peer.id]) {
            onlineCount++;
            const card = document.createElement('div');
            card.className = 'user-card online';
            card.innerHTML = `
                <div style="font-size: 24px; margin-bottom: 5px;">👥</div>
                <div><strong>${peer.username}</strong></div>
                <div style="font-size: 10px; color: #666;">${peer.id.substring(0, 6)}...</div>
                <div style="color: #34a853; font-size: 12px; margin-top: 5px;">● آنلاین</div>
            `;
            elements.usersContainer.appendChild(card);
        }
    });
    
    // کاربران آفلاین (شناخته شده ولی disconnected)
    peers.forEach(peer => {
        if (!connections[peer.id]) {
            const card = document.createElement('div');
            card.className = 'user-card offline';
            card.innerHTML = `
                <div style="font-size: 24px; margin-bottom: 5px;">👤</div>
                <div><strong>${peer.username}</strong></div>
                <div style="font-size: 10px; color: #666;">${peer.id.substring(0, 6)}...</div>
                <div style="color: #999; font-size: 12px; margin-top: 5px;">● آفلاین</div>
            `;
            elements.usersContainer.appendChild(card);
        }
    });
    
    if (onlineCount === 0 && peers.length === 0) {
        elements.usersContainer.innerHTML = '<div class="user-card offline">🔍 کاربری پیدا نشده</div>';
    }
    
    elements.userCount.textContent = onlineCount;
}

function checkAndEnableChat() {
    if (Object.keys(connections).length > 0 && elements.joinBtn.disabled) {
        elements.messageInput.disabled = false;
        elements.sendBtn.disabled = false;
        elements.messageInput.placeholder = 'پیام خود را بنویسید...';
    } else {
        elements.messageInput.disabled = true;
        elements.sendBtn.disabled = true;
        elements.messageInput.placeholder = 'ابتدا وارد شبکه شوید...';
    }
}

function updateStatus(text, statusClass) {
    elements.networkStatus.textContent = text;
    elements.networkStatus.className = `badge ${statusClass}`;
}

// ===============================================
// توابع کمکی
// ===============================================
function copyMyId() {
    navigator.clipboard.writeText(myId).then(() => {
        addSystemMessage('📋 شناسه کپی شد');
    }).catch(() => {
        alert('شناسه: ' + myId);
    });
}

function generateMessageId() {
    return Date.now() + '-' + Math.random().toString(36).substr(2, 9);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function saveMessage(message) {
    messageHistory.push(message);
    if (messageHistory.length > 100) {
        messageHistory = messageHistory.slice(-100);
    }
    try {
        localStorage.setItem('mesh_messages', JSON.stringify(messageHistory));
    } catch (e) {}
}

// ===============================================
// PWA و Service Worker
// ===============================================
function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js')
            .then(reg => console.log('✅ Service Worker ثبت شد - طاها قاسمی ۱۴۰۴'))
            .catch(err => console.log('❌ خطا در ثبت Service Worker:', err));
    }
}

function setupPWAInstall() {
    let deferredPrompt;
    
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        elements.installPrompt.style.display = 'flex';
        
        elements.installBtn.addEventListener('click', async () => {
            elements.installPrompt.style.display = 'none';
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            console.log('نتیجه نصب:', outcome);
        });
    });
}

// ===============================================
// شروع برنامه
// ===============================================
document.addEventListener('DOMContentLoaded', init);