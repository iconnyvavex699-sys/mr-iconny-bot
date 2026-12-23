const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const express = require('express');
const pino = require('pino');
const qrcode = require('qrcode-terminal');

const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (req, res) => res.send('Mr.ICONNY Bot is Live!'));
app.listen(PORT, () => console.log('Server running on ' + PORT));

const OWNER = '255699257505';
const PREFIX = '.';

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session');
    const { version } = await fetchLatestBaileysVersion();
    
    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true,
        auth: state,
        browser: ['Mr.ICONNY', 'Chrome', '1.0'],
        markOnlineOnConnect: false,
    });

    sock.ev.on('creds.update', saveCreds);

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                let code = await sock.requestPairingCode('255699257505');
                console.log('\n================================');
                console.log('CODE YAKO YA MTEJA: ' + code);
                console.log('================================\n');
            } catch (e) { console.log('Pairing error:', e.message); }
        }, 3000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) { console.log('QR MPYA IMETOKA'); qrcode.generate(qr, { small: true }); }
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('✅ Mr.ICONNY IMEUNGANISHWA! Bot iko ACTIVE!');
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message) return;

        // 1. AUTO-STATUS VIEWER + AUTO-LIKE
        if (msg.key.remoteJid === 'status@broadcast') {
            try {
                await sock.readMessages([msg.key]);
                await sock.sendMessage(msg.key.remoteJid, { react: { text: '❤️', key: msg.key } }, { statusJidList: [msg.key.participant] });
                console.log('Status viewed + liked: ' + msg.key.participant);
            } catch(e) {}
            return;
        }

        if (msg.key.fromMe) return;
        const from = msg.key.remoteJid;
        const isGroup = from.endsWith('@g.us');
        const sender = msg.key.participant || msg.key.remoteJid;
        const senderNum = sender.split('@')[0];
        const isOwner = senderNum === OWNER;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || '';
        if (!text.startsWith(PREFIX)) return;
        
        const args = text.slice(1).trim().split(' ');
        const cmd = args[0].toLowerCase();
        const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: msg });

        // 2. MENU
        if (cmd === 'menu' || cmd === 'help') {
            await reply(`*🤖 Mr.ICONNY BOT*\n\n*Kawaida:*\n.menu - Menu\n.ping - Bot iko hai?\n.owner - Mmiliki\n.sticker - Tengeneza sticker\n\n*Admin (Wewe tu):*\n.add 255xxx - Add mtu group\n.kick - Kick mtu (reply)\n.promote - Mfanye admin (reply)\n.demote - Mtoe admin (reply)\n.tagall - Taja wote\n.link - Link ya group\n\n*Auto Features:*\n✅ Auto-Status Viewer ON\n✅ Auto-Like Status ❤️ ON\n\n_Made by Mr.ICONNY_`);
        } else if (cmd === 'ping') {
            await reply('Pong! 🏓 Bot iko ACTIVE!');
        } else if (cmd === 'owner') {
            await reply('Mmiliki: Mr.ICONNY\nNamba: 0699257505');
        } else if (cmd === 'sticker') {
            await reply('Tuma picha na caption .sticker');

        // 3. ADMIN COMMANDS - WEWE TU
        } else if (cmd === 'add') {
            if (!isOwner) return reply('Wewe si Admin!');
            if (!isGroup) return reply('Hii ni kwa group tu!');
            if (!args[1]) return reply('Tumia: .add 255699xxxxxx');
            let num = args[1].replace(/[^0-9]/g, '');
            try { await sock.groupParticipantsUpdate(from, [num + '@s.whatsapp.net'], 'add'); await reply('✅ Amesha-addwa ' + num); } catch(e){ await reply('Imeshindwa ku-add. Labda namba si sahihi au bot si admin.'); }
        } else if (cmd === 'kick') {
            if (!isOwner) return reply('Wewe si Admin!');
            const target = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!target) return reply('Reply / Tag mtu wa kumtoa');
            await sock.groupParticipantsUpdate(from, [target], 'remove'); await reply('✅ Ametolewa!');
        } else if (cmd === 'promote') {
            if (!isOwner) return reply('Wewe si Admin!');
            const target = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!target) return reply('Reply / Tag mtu wa kumfanya admin');
            await sock.groupParticipantsUpdate(from, [target], 'promote'); await reply('✅ Sasa ni Admin!');
        } else if (cmd === 'demote') {
            if (!isOwner) return reply('Wewe si Admin!');
            const target = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || msg.message.extendedTextMessage?.contextInfo?.participant;
            if (!target) return reply('Reply / Tag mtu wa kumtoa admin');
            await sock.groupParticipantsUpdate(from, [target], 'demote'); await reply('✅ Ameshushwa kutoka Admin!');
        } else if (cmd === 'tagall') {
            if (!isGroup) return reply('Group tu!');
            const metadata = await sock.groupMetadata(from);
            let mentions = metadata.participants.map(p => p.id);
            let txt = '*📢 TAG ALL*\n\n' + mentions.map(m => '@' + m.split('@')[0]).join('\n');
            await sock.sendMessage(from, { text: txt, mentions });
        } else if (cmd === 'link') {
            if (!isGroup) return reply('Group tu!');
            try { let code = await sock.groupInviteCode(from); await reply('Link ya group:\nhttps://chat.whatsapp.com/' + code); } catch(e){ await reply('Bot si admin, haiwezi kutoa link'); }
        }
    });
}
startBot();
