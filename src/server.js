import express from 'express';
import gtts from 'gtts'
import http from 'http';
import { WebSocketServer } from 'ws';
import donateRouter from './routes/donate.js';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import tnthai from 'tnthai';
import topupRouter from './routes/topup.js';
import fileUpload from 'express-fileupload';
import prisma from './dbs.js'

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });


var analyzer = new tnthai()


let latestDonation = null;

let SwearWords = [
    "สัส", "หี", "เหี้ย", "ควาย", "บ้า", "ตอแหล", "โง่", "ลามก", "ชั่ว", "ห่า", "แดก", "เย็ด", "อีดอก", "อีห่า", "อีสัส", "อีเหี้ย", "หี", "จิ๋ม", "แตกใน", "เย็ดหี", "เย็ดแม่ง", "เย็ดมึง", "กรูจะเย็ดมึง", "กรูจะเย็ดแม่มึง", "ไอ้สัส", "ไอ้เหี้ย", "ไอ้ควาย", "ไอ้บ้า", "ไอ้ตอแหล", "ไอ้โง่", "ไอ้ลามก", "ไอ้ชั่ว", "ไอ้ห่า", "แดกหี", "แดกหีมึง", "แดกหีแม่มึง", "แดกโคตรมัน", "แดกโคตรเสียว", "แตกในหี", "แตกในมึง", "แตกในแม่มึง", "ควย", "ไอ้ควย", "เย็ดควย", "เย็ดควยมึง", "เย็ดควยแม่มึง", "ไอ้",
    "หีมึง", "หีแม่มึง", "จิ๋มมึง", "จิ๋มแม่มึง","ส้นตีน","ส้นตีนนัง","ส้นตีนไอ้","นังส้นตีน","ตีนมึง","ตีนแม่มึง",
    "เยส็ด","เย็ดนัง","เย็ดไอ้","เย็ดกรู","เย็ดกู","เย็ดมึง","เย็ดแม่มึง","เย็ดมัน","เย็ดนม","เย็ดตูด",
    "เอากัน","เอากู","เอามัน","เอานัง","เอาไอ้","เอาแม่ง","เอาสะเลย","เอาสะให้","เอาสะดวก","เอาสะหน่อย",
    "ช้างตีน","ช้างตีนมึง","ช้างตีนแม่มึง","ช้างตีนไอ้","ช้างตีนสัส","หีบาน","หีบานมาก","หีบานจัง",
    "หีบวม","หีบวมมาก","หีบวมจัง","จิ๋มบาน","จิ๋มบานมาก","จิ๋มบานจัง","จิ๋มบวม","จิ๋มบวมมาก","จิ๋มบวมจัง",
    "เยส","แม่ม", "กรู", "ไอ้หมา", "นังหมา", "หมา"
];


app.use(express.json())
app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:3000', 'https://ts.sdevz.me'], 
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(fileUpload());
app.use(express.urlencoded({ extended: true }));


app.locals.wss = wss;
app.locals.latestDonation = null;



wss.on('connection', (ws) => {
    console.log('New WebSocket connection established');

    ws.on('message', (message) => {
        console.log('Received message:', message.toString());
        try {
            const data = JSON.parse(message);
            if (data.type === 'donation') {
                latestDonation = data;
                app.locals.latestDonation = data;
            }
        } catch (err) {
            console.error('Error parsing WebSocket message:', err);
        }
    });

    ws.on('close', () => {
        console.log('WebSocket connection closed');
    });

    
    ws.send(JSON.stringify({
        type: 'connection',
        message: 'Connected to donation WebSocket'
    }));
});


app.use('/api/donate', donateRouter);
app.use('/api/topup', topupRouter);

app.get('/yobro' , (req, res) => {
    res.json({ message: 'Hello' });
});


let stopTTSFlag = false;
app.post('/api/stop-tts', (req, res) => {
    stopTTSFlag = true;
    setTimeout(() => {
        stopTTSFlag = false;
    }, 3000); 
    res.json({ success: true });
});

app.get('/api/check-stop-tts', (req, res) => {
    const shouldStop = stopTTSFlag;
    if (shouldStop) {
        stopTTSFlag = false; 
    }
    res.json({ shouldStop });
});


app.get('/api/latest-donation', (req, res) => {
    if (req.app.locals.latestDonation) {
        res.json({ donation: req.app.locals.latestDonation });
    } else {
        res.json({ donation: null });
    }
});


app.get('/api/donations', async (req, res) => {
    try {
        const donations = await prisma.donation.findMany({
            orderBy: { createdAt: 'desc' },
            take: 50
        });
        res.json({ donations });
    } catch (error) {
        console.error('Error fetching donations:', error);
        res.status(500).json({ error: 'Failed to fetch donations' });
    }
});


app.post('/api/replay-donation/:id', async (req, res) => {
    try {
        const donation = await prisma.donation.findUnique({
            where: { id: req.params.id }
        });
        
        if (!donation) {
            return res.status(404).json({ error: 'Donation not found' });
        }
        
        
        const websocketData = {
            type: 'donation',
            id: donation.id,
            data: {
                name: donation.name,
                amount: donation.amount,
                message: donation.message,
                method: donation.method
            },
            timestamp: new Date().toISOString()
        };
        
        
        req.app.locals.latestDonation = websocketData;
        
        
        if (req.app.locals.wss) {
            req.app.locals.wss.clients.forEach(client => {
                if (client.readyState === 1) {
                    client.send(JSON.stringify(websocketData));
                }
            });
        }
        
        res.json({ success: true, donation: websocketData });
    } catch (error) {
        console.error('Error replaying donation:', error);
        res.status(500).json({ error: 'Failed to replay donation' });
    }
});


app.get('/api/tts', (req, res) => {
    const text = req.query.text || 'ขอบคุณสำหรับการสนับสนุน';
    const gttsInstance = new gtts(text, 'th');

    res.set({
        'Content-Type': 'audio/mpeg',
        'Transfer-Encoding': 'chunked'
    });

    gttsInstance.stream().pipe(res);
});

app.post('/api/analyze', (req, res) => {
    const text = req.body.text || '';
    if (!text) {
        return res.json({ analysis: [], hasSpam: false, cleanText: '' });
    }
    
    const tests = analyzer.segmenting(text);
    console.log(tests);
    const analysis = analywords(tests.solution || []);
    
    
    let cleanText = text;
    
    
    cleanText = cleanText.replace(/([!@#$%^&*()_+=\-\[\]{};:'",.<>?\/\\|`~])\1{2,}/g, '');
    
    
    cleanText = cleanText.replace(/[!@#$%^&*()_+=\-\[\]{};:'",.<>?\/\\|`~]{5,}/g, '');
    
    const hasSpam = cleanText !== text;
    
    
    if (analysis.length > 0) {
        analysis.forEach(swearWord => {
            const regex = new RegExp(swearWord, 'gi');
            cleanText = cleanText.replace(regex, '');
        });
    }
    
    
    cleanText = cleanText.replace(/\s+/g, ' ').trim();
    
    res.json({ 
        analysis, 
        hasSpam,
        cleanText
    });
});


const analywords = (wordArray) => {
    if (!wordArray || !Array.isArray(wordArray)) return [];

    const foundWords = [];
    for (const word of wordArray) {
        const lowerWord = word.toLowerCase();
        if (SwearWords.some(swear => lowerWord.includes(swear.toLowerCase()))) {
            foundWords.push(word);
        }
    }
    return foundWords;
}


app.get('/mikudayoooo.mp3', (req, res) => {
    const filePath = path.join(__dirname, '.', 'mikudayoooo.mp3');
    res.sendFile(filePath, (err) => {
        if (err) {
            console.error('Error sending file:', err);
            res.status(404).send('File not found');
        }
    });
});



app.get('/control', (req, res) => {
    const htmlTemplate = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Donation Control Panel</title>
        <style>
            * {
                margin: 0;
                padding: 0;
                box-sizing: border-box;
            }
            
            body {
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                background: #1a1a2e;
                color: #eee;
                padding: 20px;
            }
            
            .container {
                max-width: 1200px;
                margin: 0 auto;
            }
            
            h1 {
                color: #FFD700;
                margin-bottom: 30px;
                text-align: center;
            }
            
            .controls {
                background: #16213e;
                padding: 20px;
                border-radius: 10px;
                margin-bottom: 30px;
                display: flex;
                gap: 15px;
                flex-wrap: wrap;
            }
            
            button {
                padding: 12px 24px;
                font-size: 16px;
                border: none;
                border-radius: 5px;
                cursor: pointer;
                font-weight: bold;
                transition: all 0.3s;
            }
            
            .btn-stop {
                background: #e74c3c;
                color: white;
            }
            
            .btn-stop:hover {
                background: #c0392b;
            }
            
            .btn-refresh {
                background: #3498db;
                color: white;
            }
            
            .btn-refresh:hover {
                background: #2980b9;
            }
            
            .btn-replay {
                background: #27ae60;
                color: white;
                padding: 8px 16px;
                font-size: 14px;
            }
            
            .btn-replay:hover {
                background: #229954;
            }
            
            .donations-list {
                background: #16213e;
                border-radius: 10px;
                overflow: hidden;
            }
            
            .donation-item {
                padding: 15px 20px;
                border-bottom: 1px solid #0f3460;
                display: flex;
                justify-content: space-between;
                align-items: center;
                transition: background 0.2s;
            }
            
            .donation-item:hover {
                background: #0f3460;
            }
            
            .donation-item:last-child {
                border-bottom: none;
            }
            
            .donation-info {
                flex: 1;
            }
            
            .donation-name {
                font-weight: bold;
                color: #FFD700;
                font-size: 18px;
                margin-bottom: 5px;
            }
            
            .donation-amount {
                color: #27ae60;
                font-weight: bold;
                font-size: 16px;
                margin-bottom: 5px;
            }
            
            .donation-message {
                color: #bbb;
            let currentAudio = null;
            
            
            function stopAllAudio() {
                if (currentAudio) {
                    currentAudio.pause();
                    currentAudio.currentTime = 0;
                    currentAudio = null;
                }
                console.log('All audio stopped');
            }
            
            
            setInterval(() => {
                const stopCommand = localStorage.getItem('stopTTS');
                if (stopCommand) {
                    const commandTime = parseInt(stopCommand);
                    if (Date.now() - commandTime < 2000) { 
                        stopAllAudio();
                        localStorage.removeItem('stopTTS');
                    }
                }
            }, 100);
                font-style: italic;
                margin-bottom: 5px;
            }
            
            .donation-time {
                color: #888;
                font-size: 12px;
            }
            
            .status {
                padding: 10px 20px;
                background: #0f3460;
                border-radius: 5px;
                margin-bottom: 20px;
                text-align: center;
            }
            
            .loading {
                text-align: center;
                padding: 40px;
                color: #888;
            }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>🎮 Donation Control Panel</h1>
            
            <div class="controls">
                <button class="btn-stop" onclick="stopTTS()">⏹️ หยุด TTS</button>
                <button class="btn-refresh" onclick="loadDonations()">🔄 รีเฟรช</button>
            </div>
            <p>ยอดเงินรวม: <span id="totalAmount">0</span> บาท</p>
            
            <div class="status" id="status">
                พร้อมใช้งาน
            </div>
            
            <div class="donations-list" id="donationsList">
                <div class="loading">กำลังโหลด...</div>
            </div>
        </div>

        <script>
            function showStatus(message, type = 'info') {
                const status = document.getElementById('status');
                status.textContent = message;
                status.style.background = type === 'error' ? '#e74c3c' : 
                                        type === 'success' ? '#27ae60' : '#0f3460';
                
                setTimeout(() => {
                    status.style.background = '#0f3460';
                    status.textContent = 'พร้อมใช้งาน';
                }, 3000);
            }
            
            function stopTTS() {
                
                fetch('/api/stop-tts', {
                    method: 'POST'
                }).then(() => {
                    showStatus('ส่งคำสั่งหยุด TTS แล้ว', 'success');
                }).catch(err => {
                    console.error('Error stopping TTS:', err);
                    showStatus('เกิดข้อผิดพลาด', 'error');
                });
            }
            
            async function loadDonations() {
                try {
                    showStatus('กำลังโหลดข้อมูล...', 'info');
                    const response = await fetch('/api/donations');
                    const data = await response.json();
                    
                    const list = document.getElementById('donationsList');
                    const totalAmountElement = document.getElementById('totalAmount');
                    let totalAmount = 0;
                    data.donations.forEach(donation => {
                        totalAmount += donation.amount;
                    });
                    totalAmountElement.textContent = totalAmount.toFixed(2);
                    
                    if (data.donations && data.donations.length > 0) {
                        list.innerHTML = data.donations.map(donation => \`
                            <div class="donation-item">
                                <div class="donation-info">
                                    <div class="donation-name">\${donation.name || 'ผู้มีใจดี'}</div>
                                    <div class="donation-amount">💰 \${donation.amount} บาท</div>
                                    <div class="donation-message">"\${donation.message || 'ไม่มีข้อความ'}"</div>
                                    <div class="donation-time">🕐 \${new Date(donation.createdAt).toLocaleString('th-TH')}</div>
                                </div>
                                <button class="btn-replay" onclick="replayDonation('\${donation.id}')">
                                    ▶️ แสดงซ้ำ
                                </button>
                            </div>
                        \`).join('');
                        showStatus('โหลดข้อมูลสำเร็จ', 'success');
                    } else {
                        list.innerHTML = '<div class="loading">ยังไม่มี donation</div>';
                    }
                } catch (error) {
                    console.error('Error loading donations:', error);
                    document.getElementById('donationsList').innerHTML = 
                        '<div class="loading">เกิดข้อผิดพลาดในการโหลดข้อมูล</div>';
                    showStatus('เกิดข้อผิดพลาด', 'error');
                }
            }
            
            async function replayDonation(id) {
                try {
                    showStatus('กำลังแสดง donation ซ้ำ...', 'info');
                    const response = await fetch(\`/api/replay-donation/\${id}\`, {
                        method: 'POST'
                    });
                    const data = await response.json();
                    
                    if (data.success) {
                        showStatus('แสดง donation ซ้ำสำเร็จ', 'success');
                    } else {
                        showStatus('เกิดข้อผิดพลาด', 'error');
                    }
                } catch (error) {
                    console.error('Error replaying donation:', error);
                    showStatus('เกิดข้อผิดพลาด', 'error');
                }
            }
            
            
            loadDonations();
            
            
            setInterval(loadDonations, 10000);
        </script>
    </body>
    </html>
    `;
    res.send(htmlTemplate);
});


app.get('/meow', (req, res) => {
    const htmlTemplate = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Donation Alert</title>
        <style>
            @import url('https://fonts.googleapis.com/css2?family=Kanit:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,100;1,200;1,300;1,400;1,500;1,600;1,700;1,800;1,900&display=swap');
            body {
                margin: 0;
                padding: 0;
                background: rgba(0, 0, 0, 0.6);
                font-family: 'Kanit', sans-serif;
                overflow: hidden;
            }
            
            .donation-alert {
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%) scale(0);
                opacity: 0;
                text-align: center;
                z-index: 9999;
                transition: all 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55);
            }
            
            .donation-alert.show {
                transform: translate(-50%, -50%) scale(1);
                opacity: 1;
            }
            
            .donation-alert.hide {
                transform: translate(-50%, -50%) scale(0.8);
                opacity: 0;
                transition: all 0.3s ease-in;
            }
            
            .donation-container {
               
                backdrop-filter: blur(10px);
                
                padding: 50px;
                
                
                max-width: 800px;
        
            }
            
            @keyframes glow {
                from { box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(255, 215, 0, 0.3); }
                to { box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5), 0 0 40px rgba(255, 215, 0, 0.6); }
            }
            
            .gif-container {
                margin-bottom: 30px;
            }
            
            .donation-gif {
                max-width: 350px;
                width: 100%;
                height: auto;
                border-radius: 15px;
                animation: bounce 0.6s ease-out;
            }
            
            @keyframes bounce {
                0% { transform: translateY(-100px) scale(0.3); opacity: 0; }
                50% { transform: translateY(0) scale(1.1); }
                100% { transform: translateY(0) scale(1); opacity: 1; }
            }
            
            .donation-text {
                font-size: 36px;
                font-weight: bold;
                margin-bottom: 20px;
                color: white;
                text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.8);
                animation: slideIn 0.8s ease-out 0.3s both;
            }
            
            .donation-message {
                font-size: 28px;
                font-style: italic;
                color: #f0f0f0;
                line-height: 1.5;
                animation: slideIn 0.8s ease-out 0.6s both;
            }
            
            @keyframes slideIn {
                from { 
                    transform: translateY(30px); 
                    opacity: 0; 
                }
                to { 
                    transform: translateY(0); 
                    opacity: 1; 
                }
            }
            
            .highlight {
                color: #FFD700;
                font-weight: bold;
                text-shadow: 0 0 10px rgba(255, 215, 0, 0.5);
            }
        </style>
    </head>
    <body>
        <div id="donationAlert" class="donation-alert">
            <div class="donation-container">
                <div class="gif-container">
                    <img src="https://media.giphy.com/media/MDJ9IbxxvDUQM/giphy.gif" alt="CAT GIF" class="donation-gif">
                    <!--img src="https://media.tenor.com/mD7VT2yqwdIAAAAM/%E0%B8%88%E0%B8%B2%E0%B8%A3%E0%B9%81%E0%B8%94%E0%B8%87.gif" alt="JAN RED" class="donation-gif"-->
                </div>
                <div class="donation-text" id="donationText">
                    ได้รับค่าขนม จาก <span class="highlight" id="donorName">ผู้มีใจดี</span> จำนวน <span class="" id="donationAmount">0</span>
                </div>
                <div class="donation-message" id="donationMessage">
                    ขอบคุณสำหรับการสนับสนุน
                </div>
            </div>
        </div>

        <script>
            let currentDonationId = null;
            let currentAudio = null;
            let donationQueue = [];
            let isShowing = false;
            
            
            function stopAllAudio() {
                if (currentAudio) {
                    currentAudio.pause();
                    currentAudio.currentTime = 0;
                    currentAudio = null;
                }
                console.log('All audio stopped');
            }
            
            
            setInterval(() => {
                fetch('/api/check-stop-tts')
                    .then(response => response.json())
                    .then(data => {
                        if (data.shouldStop) {
                            stopAllAudio();
                            console.log('Received stop command from server');
                        }
                    })
                    .catch(err => console.log('Check stop TTS error:', err));
            }, 2000);
            
            
            function processQueue() {
                if (isShowing || donationQueue.length === 0) {
                    return;
                }
                
                isShowing = true;
                const donation = donationQueue.shift();
                console.log('Processing from queue:', donation.id, 'Remaining:', donationQueue.length);
                
                showDonationAlert(donation);
            }
            
            function checkForNewDonation() {
                fetch('/api/latest-donation')
                    .then(response => response.json())
                    .then(data => {
                        if (data.donation && data.donation.id !== currentDonationId) {
                            currentDonationId = data.donation.id;
                            
                            
                            donationQueue.push(data.donation);
                            console.log('Added to queue:', data.donation.id, 'Queue length:', donationQueue.length);
                            
                            
                            processQueue();
                        }
                    })
                    .catch(error => console.log('No new donation'));
            }
            
            function showDonationAlert(donation) {
                const alert = document.getElementById('donationAlert');
                const donorName = document.getElementById('donorName');
                const donationAmount = document.getElementById('donationAmount');
                const donationMessage = document.getElementById('donationMessage');          
                
                
                const name = donation.data.name || 'ผู้มีใจดี';
                const amount = donation.data.amount || '0 THB';
                const message = donation.data.message || 'ขอบคุณสำหรับการสนับสนุน';
                
                donationMessage.textContent = '';
                donorName.textContent = name;
                donationAmount.textContent = amount+' บาท';
                
                
                currentAudio = new Audio('/mikudayoooo.mp3');
                currentAudio.play().catch(err => console.log('Miku audio play error:', err));
                
                
                currentAudio.addEventListener('ended', () => {
                    
                    fetch('/api/analyze', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ text: message })
                    })
                    .then(response => response.json())
                    .then(data => {
                        let cleanMessage = data.cleanText || message;
                        let displayMessage = message;
                        
                        
                        if(data.analysis && data.analysis.length > 0) {
                            console.log('Found swear words:', data.analysis);
                            
                            data.analysis.forEach(swearWord => {
                                const regex = new RegExp(swearWord, 'gi');
                                const replacement = '#'.repeat(swearWord.length);
                                displayMessage = displayMessage.replace(regex, replacement);
                            });
                        }
                        
                        
                        donationMessage.textContent = displayMessage;
                        
                        
                        if(cleanMessage && cleanMessage.trim()) {
                            currentAudio = new Audio('/api/tts?text=' + encodeURIComponent(cleanMessage));
                            currentAudio.play().catch(err => console.log('TTS play error:', err));
                        }
                    })
                    .catch(err => {
                        console.log('Analysis error:', err);
                        
                        donationMessage.textContent = '"' + message + '"';
                        currentAudio = new Audio('/api/tts?text=' + encodeURIComponent(message));
                        currentAudio.play().catch(err => console.log('TTS play error:', err));
                    });
                });
                
                
                alert.classList.add('show');
                
                
                setTimeout(() => {
                    alert.classList.remove('show');
                    alert.classList.add('hide');
                    
                    setTimeout(() => {
                        alert.classList.remove('hide');
                        
                        
                        isShowing = false;
                        
                        
                        setTimeout(() => {
                            processQueue();
                        }, 2000);
                    }, 300);
                }, 10000);
            }
            
            
            setInterval(checkForNewDonation, 2000);
            
            
            checkForNewDonation();
        </script>
    </body>
    </html>
    `;
    res.send(htmlTemplate);
});


const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`WebSocket server ready`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
    console.log('\nShutting down gracefully...');
    server.close(() => {
        console.log('HTTP server closed');
        process.exit(0);
    });
});

process.on('SIGTERM', async () => {
    console.log('\nShutting down gracefully...');
    server.close(() => {
        console.log('HTTP server closed');
        process.exit(0);
    });
});