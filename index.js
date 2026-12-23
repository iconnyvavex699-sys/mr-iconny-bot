const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const express = require('express');
const pino = require('pino');
const qrcode = require('qrcode-terminal');

const app = express();
const PORT = process.env.PORT || 3000;
let lastQR = '';
let botStatus = 'OFFLINE - Inasubiri QR';
let connectedNumber = '';

// ===== CONTROL PORTAL =====
app.get('/', (req, res) => {
  res.send(`
  <html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="15">
  <style>body{font-family:sans-serif;background:#111;color:#fff;text-align:center;padding:20px} .card{background:#222;padding:20px;border-radius:15px;max-width:450px;margin:auto} .btn{background:#25D366;color:#000;padding:12px 20px;border-radius:10px;text-decoration:none;display:block;margin:10px 0;font-weight:bold} .red{background:#ff4444;color:#fff} h1{color:#25D366}</style></head>
  <body><div class="card">
  <h1>🤖 Mr.ICONNY PORTAL</h1>
  <p><b>Status:</b> ${botStatus}</p>
  <p><b>Number:</b> ${connectedNumber || '0699257505'}</p>
  ${lastQR ? `<img src="https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(lastQR)}" style="background:#fff;padding:10px;border-radius:10px"><p>Scan hii na WhatsApp > Linked Devices</p>` : `<p>✅ Bot imeshaunganishwa au QR bado haijatoka</p>`}
  <a class="btn" href="/">🔄 REFRESH PORTAL</a>
  <a class="btn" href="/qr">📷 FUNGUA QR PEKEE</a>
  <a class="btn red" href="https://dashboard.render.com" target="_blank">⚙️ RENDER DASHBOARD</a>
  <hr><p><b>Commands (WhatsApp):</b><br>.menu .ping .owner<br>.add .kick .promote .demote .tagall .link</p>
  <p>✅ Auto-Status Viewer ON<br>✅ Auto-Like ❤️ ON</p>
  </div></body></html>`);
});

app.get('/qr', (req, res) => {
  if (!lastQR) return res.send('<h1>QR bado haijatoka, refresh baada ya sekunde 10</h1><a href="/">Rudi Portal</a>');
  res.send(`<h1>Scan hii na 0699257505</h1><img src="https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(lastQR)}"><br><br><a href="/">Rudi Portal</a>`);
});
app.get('/status', (req, res) => res.json({ status: botStatus, number: connectedNumber, hasQR: !!lastQR }));
app.listen(PORT, () => console.log('Portal running on ' + PORT));

const OWNER = '255699257505';
const PREFIX = '.';

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session');
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({ version, logger: pino({ level: 'silent' }), printQRInTerminal: true, auth: state, browser: ['Mr.ICONNY', 'Chrome', '1.0'], markOnlineOnConnect: false });
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) { lastQR = qr; botStatus = '⏳ SCAN QR - Kwenye Portal'; qrcode.generate(qr, { small: true }); }
        if (connection === 'close') {
            botStatus = '❌ IMEDISCONNECT - Inajaribu tena...';
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            botStatus = '✅ ONLINE - Mr.ICONNY ACTIVE';
            connectedNumber = '0699257505';
            lastQR = '';
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message) return;
        if (msg.key.remoteJid === 'status@broadcast') {
            try { await sock.readMessages([msg.key]); await sock.sendMessage(msg.key.remoteJid, { react: { text: '❤️', key: msg.key } }, { statusJidList: [msg.key.participant] }); } catch(e) {}
            return;
        }
        if (msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const sender = msg.key.participant || msg.key.remoteJid;
        const isOwner = sender.split('@')[0] === OWNER;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || '';
        if (!text.startsWith(PREFIX)) return;
        const args = text.slice(1).trim().split(' ');
        const cmd = args[0].toLowerCase();
        const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: msg });
        if (cmd === 'menu') await reply(`*🤖 Mr.ICONNY BOT*\n\n.menu\n.ping\n.owner\n.add 255xxx\n.kick\n.promote\n.demote\n.tagall\n.link\n\n✅ Auto-Status Viewer ON\n✅ Auto-Like ❤️ ON`);
        else if (cmd === 'ping') await reply('Pong! Bot iko ACTIVE!');
        else if (cmd === 'owner') await reply('Mmiliki: Mr.ICONNY 0699257505');
        else if (cmd === 'add') {
            if (!isOwner) return reply('Wewe si Admin!');
            if (!isGroup) return reply('Group tu!');
            if (!args[1]) return reply('Tumia: .add 255699xxxxxx');
            let num = args[1].replace(/[^0-9]/g, '');
            try { await sock.groupParticipantsUpdate(from, [num + '@s.whatsapp.net'], 'add'); await reply('✅ Amesha-addwa ' + num); } catch(e){ await reply('Imeshindwa, bot si admin'); }
        } else if (cmd === 'kick') {
            if (!isOwner) return reply('Wewe si Admin!');
            const target = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!target) return reply('Reply/Tag mtu');
            await sock.groupParticipantsUpdate(from, [target], 'remove'); await reply('✅ Ametolewa!');
        } else if (cmd === 'promote') {
            if (!isOwner) return reply('Wewe si Admin!');
            const target = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!target) return reply('Reply/Tag mtu');
            await sock.groupParticipantsUpdate(from, [target], 'promote'); await reply('✅ Sasa ni Admin!');
        } else if (cmd === 'demote') {
            if (!isOwner) return reply('Wewe si Admin!');
            const target = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!target) return reply('Reply/Tag mtu');
            await sock.groupParticipantsUpdate(from, [target], 'demote'); await reply('✅ Ameshushwa!');
        } else if (cmd === 'tagall') {
            if (!isGroup) return reply('Group tu!');
            const metadata = await sock.groupMetadata(from);
            let mentions = metadata.participants.map(p => p.id);
            await sock.sendMessage(from, { text: '*TAG ALL*\n\n' + mentions.map(m => '@' + m.split('@')[0]).join('\n'), mentions });
        } else if (cmd === 'link') {
            if (!isGroup) return reply('Group tu!');
            try { let code = await sock.groupInviteCode(from); await reply('https://chat.whatsapp.com/' + code); } catch(e){ await reply('Bot si admin'); }
        }
    });
}
startBot();
