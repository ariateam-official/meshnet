// سرور سیگنالینگ اختصاصی با WebSocket
// اجرا با: node server/signaling-server.js

const WebSocket = require('ws');
const http = require('http');
const express = require('express');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const clients = new Map(); // id -> ws

wss.on('connection', (ws) => {
    const clientId = generateId();
    clients.set(clientId, ws);
    
    console.log(`✅ کلاینت متصل شد: ${clientId}`);
    
    ws.send(JSON.stringify({
        type: 'init',
        clientId: clientId
    }));
    
    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            
            switch(data.type) {
                case 'offer':
                case 'answer':
                case 'candidate':
                    // ارسال به مقصد
                    const targetWs = clients.get(data.targetId);
                    if (targetWs) {
                        targetWs.send(JSON.stringify({
                            ...data,
                            fromId: clientId
                        }));
                    }
                    break;
                    
                case 'list':
                    // لیست کلاینت‌ها
                    ws.send(JSON.stringify({
                        type: 'clients',
                        clients: Array.from(clients.keys())
                    }));
                    break;
            }
        } catch(e) {
            console.log('خطا در پردازش پیام:', e);
        }
    });
    
    ws.on('close', () => {
        clients.delete(clientId);
        console.log(`❌ کلاینت قطع شد: ${clientId}`);
    });
});

app.get('/', (req, res) => {
    res.send('سرور سیگنالینگ مش‌نت فعال است 🚀');
});

function generateId() {
    return Math.random().toString(36).substring(2, 10);
}

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`🚀 سرور سیگنالینگ روی پورت ${PORT} فعال شد`);
});