/**
 * WhatsApp Service - Industrial Grade Implementation
 * Using @whiskeysockets/baileys for WhatsApp Web API
 *
 * Session strategy:
 *   - Auth state is stored in PostgreSQL (wa_instances.session_data) via
 *     databaseAuthState.js, NOT in /tmp.  This means sessions survive
 *     container restarts / Render redeployments without any manual QR scan.
 *   - On startup, restoreSessionsFromDB() reads every 'connected' or
 *     'connecting' instance from the DB and reconnects them automatically.
 *   - When WhatsApp sends a hard-reject code (401, 403, 405, 428, 440) the
 *     session_data is wiped from the DB and the instance is marked
 *     'disconnected', ready for a fresh QR scan.
 *   - Transient errors (500, 503, 515) are retried with exponential backoff
 *     (3 s → 6 s → 12 s → 24 s → 48 s), capped at 5 attempts.
 *
 * Features:
 *   - Multi-instance support
 *   - DB-persisted session (survives redeployment)
 *   - Automatic startup reconnection
 *   - Automatic reconnection after transient errors
 *   - Clean reset: wipes DB session + generates fresh QR
 *   - Rate limiting (20 msg/min)
 *   - Message queuing with retry
 *   - QR code generation to DB
 *
 * @module services/whatsappService
 */

const makeWASocket = require('@whiskeysockets/baileys').default;
const {
    DisconnectReason,
    fetchLatestBaileysVersion,
    delay
} = require('@whiskeysockets/baileys');
const { useDatabaseAuthState } = require('../utils/databaseAuthState');
const pino = require('pino');
const { pool } = require('../config/db');

class WhatsAppService {
    constructor() {
        this.instances        = new Map();   // instanceName → { socket, state, qr, phoneNumber, ... }
        this.messageQueue     = [];
        this.isProcessingQueue = false;
        this.rateLimitPerMinute   = 20;
        this.messagesSentThisMinute = 0;
        this.reconnectAttempts    = new Map(); // instanceName → attempt count
        this.maxReconnectAttempts = 5;

        this._initializeAsync();
        console.log('✅ WhatsApp Service initialized (DB-persisted sessions)');
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Boot
    // ─────────────────────────────────────────────────────────────────────────

    async _initializeAsync() {
        try {
            // Rate-limit reset
            setInterval(() => { this.messagesSentThisMinute = 0; }, 60000);
            // Queue processor
            setInterval(() => this.processQueue(), 3000);

            this.initialized = true;
            console.log('✅ WhatsApp Service timers started');

            // Restore sessions after a short boot delay
            // (gives the DB pool time to settle on first startup)
            setTimeout(() => this.restoreSessionsFromDB(), 5000);
        } catch (err) {
            console.error('⚠️ WhatsApp Service init error (non-fatal):', err.message);
        }
    }

    /**
     * On every server startup, reconnect instances that were previously
     * connected or were in the middle of connecting.  Because auth state is
     * stored in the DB, no QR scan is needed — Baileys resumes the existing
     * session transparently.
     */
    async restoreSessionsFromDB() {
        try {
            console.log('🔄 Restoring WhatsApp sessions from database...');

            const result = await pool.query(
                `SELECT instance_name, status, session_data
                 FROM wa_instances
                 WHERE is_active = true
                   AND status IN ('connected', 'connecting', 'reconnecting')
                   AND session_data IS NOT NULL`
            );

            if (result.rows.length === 0) {
                console.log('ℹ️  No active WhatsApp sessions to restore');
                return;
            }

            console.log(`📦 Found ${result.rows.length} session(s) to restore`);

            for (const row of result.rows) {
                // Stagger reconnects by 2 s each to avoid hammering WA servers
                await delay(2000);
                try {
                    console.log(`🔄 Restoring session: ${row.instance_name}`);
                    await this.createInstance(row.instance_name);
                } catch (err) {
                    console.error(`❌ Failed to restore ${row.instance_name}:`, err.message);
                }
            }
        } catch (err) {
            console.error('❌ Error restoring sessions from DB:', err.message);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Instance lifecycle
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Create (or reconnect) a WhatsApp instance.
     * Auth state is loaded from / saved to the database.
     */
    async createInstance(instanceName) {
        try {
            if (this.instances.has(instanceName)) {
                console.log(`⚠️  Instance ${instanceName} already exists in memory, skipping`);
                return { success: false, message: 'Instance already exists' };
            }

            // Upsert row in DB
            const existing = await pool.query(
                'SELECT id FROM wa_instances WHERE instance_name = $1',
                [instanceName]
            );

            if (existing.rows.length === 0) {
                await pool.query(
                    `INSERT INTO wa_instances (instance_name, status)
                     VALUES ($1, 'connecting')`,
                    [instanceName]
                );
            } else {
                await pool.query(
                    `UPDATE wa_instances
                     SET status = 'connecting', updated_at = CURRENT_TIMESTAMP
                     WHERE instance_name = $1`,
                    [instanceName]
                );
            }

            // Load auth state from DB (no filesystem needed)
            const { state, saveCreds } = await useDatabaseAuthState(instanceName);
            const { version }          = await fetchLatestBaileysVersion();

            console.log(`🔧 Creating WhatsApp socket for ${instanceName} (DB auth)...`);

            const sock = makeWASocket({
                version,
                auth: state,
                printQRInTerminal: false,
                logger: pino({ level: 'silent' }),
                browser: ['NOREN Fashion', 'Chrome', '10.0'],
                markOnlineOnConnect: true,
                syncFullHistory: false,
                defaultQueryTimeoutMs: undefined,
                connectTimeoutMs: 60000,
                keepAliveIntervalMs: 25000,
                emitOwnEvents: false,
                fireInitQueries: true,
                generateHighQualityLinkPreview: false,
                shouldSyncHistoryMessage: () => false,
                getMessage: async () => ({ conversation: 'Message not available' }),
                retryRequestDelayMs: 250,
                maxMsgRetryCount: 3,
                appStateMacVerification: { patch: false, snapshot: false }
            });

            // Keep in memory
            this.instances.set(instanceName, {
                socket: sock,
                state: 'connecting',
                qr: null,
                phoneNumber: null,
                connectedAt: null,
                lastError: null
            });

            console.log(`✅ WhatsApp socket created for ${instanceName}`);

            sock.ev.on('connection.update', update => this.handleConnectionUpdate(instanceName, update));
            sock.ev.on('creds.update', saveCreds);
            sock.ev.on('messages.upsert', ({ messages, type }) =>
                this.handleIncomingMessages(instanceName, messages, type));
            sock.ev.on('messages.update', updates =>
                this.handleMessageStatusUpdates(instanceName, updates));

            return { success: true, message: 'Instance created', instanceName };
        } catch (err) {
            console.error('Error creating WhatsApp instance:', err);
            await pool.query(
                `UPDATE wa_instances
                 SET status = 'error', updated_at = CURRENT_TIMESTAMP
                 WHERE instance_name = $1`,
                [instanceName]
            ).catch(() => {});
            return { success: false, message: err.message };
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Connection event handler
    // ─────────────────────────────────────────────────────────────────────────

    async handleConnectionUpdate(instanceName, update) {
        try {
            const { connection, lastDisconnect, qr } = update;
            const instance = this.instances.get(instanceName);

            if (!instance) {
                console.error(`❌ Instance ${instanceName} not found in memory`);
                return;
            }

            console.log(`📡 Connection update for ${instanceName}:`, {
                connection,
                hasQR:   !!qr,
                hasError: !!lastDisconnect?.error
            });

            // ── QR Code ──────────────────────────────────────────────────
            if (qr) {
                console.log(`📱 QR Code generated for ${instanceName}`);
                try {
                    const QRCode   = require('qrcode');
                    const qrDataUrl = await QRCode.toDataURL(qr);

                    instance.qr        = qrDataUrl;
                    instance.state     = 'qr_generated';
                    instance.lastError = null;

                    await pool.query(
                        `UPDATE wa_instances
                         SET qr_code          = $1,
                             qr_generated_at  = CURRENT_TIMESTAMP,
                             status           = 'connecting',
                             updated_at       = CURRENT_TIMESTAMP
                         WHERE instance_name  = $2`,
                        [qrDataUrl, instanceName]
                    );
                    console.log(`✅ QR code saved to DB for ${instanceName}`);
                } catch (qrErr) {
                    console.error(`❌ QR generation error for ${instanceName}:`, qrErr.message);
                    instance.lastError = `QR generation failed: ${qrErr.message}`;
                }
            }

            // ── Connected ─────────────────────────────────────────────────
            if (connection === 'open') {
                console.log(`✅✅✅ WhatsApp CONNECTED: ${instanceName} ✅✅✅`);

                // Reset reconnect counter on success
                this.reconnectAttempts.delete(instanceName);

                instance.state      = 'connected';
                instance.connectedAt = new Date();
                instance.qr         = null;
                instance.lastError  = null;

                const phoneNumber = instance.socket.user?.id?.split(':')[0] || null;
                instance.phoneNumber = phoneNumber;

                console.log(`📞 Phone: ${phoneNumber}`);

                await pool.query(
                    `UPDATE wa_instances
                     SET status               = 'connected',
                         phone_number         = $1,
                         connected_at         = CURRENT_TIMESTAMP,
                         qr_code              = NULL,
                         session_restored_at  = CURRENT_TIMESTAMP,
                         updated_at           = CURRENT_TIMESTAMP
                     WHERE instance_name      = $2`,
                    [phoneNumber, instanceName]
                );
                console.log(`💾 DB updated — ${instanceName} CONNECTED`);
            }

            // ── Disconnected ──────────────────────────────────────────────
            if (connection === 'close') {
                const statusCode     = lastDisconnect?.error?.output?.statusCode;
                const errorMessage   = lastDisconnect?.error?.message || 'Unknown error';
                // loggedOut (401) is the only code where shouldReconnect is false in Baileys itself
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

                console.log(`❌ WhatsApp disconnected: ${instanceName}`, {
                    statusCode, errorMessage, shouldReconnect
                });

                instance.lastError = `Disconnected: ${errorMessage} (code: ${statusCode ?? 'N/A'})`;

                // Hard-reject codes — session is invalid; wipe and require new QR
                // 405 specifically = "Connection Failure" (server rejected session)
                const HARD_REJECT_CODES = [401, 403, 405, 428, 440];

                // Soft/transient codes — safe to retry
                const TRANSIENT_CODES = [500, 503, 515];

                if (HARD_REJECT_CODES.includes(statusCode) || !shouldReconnect) {
                    await this._clearSessionFully(instanceName, statusCode);

                } else if (TRANSIENT_CODES.includes(statusCode) || shouldReconnect) {
                    await this._scheduleReconnect(instanceName, statusCode);
                }
            }
        } catch (err) {
            console.error(`❌ CRITICAL in handleConnectionUpdate(${instanceName}):`, err);
            const inst = this.instances.get(instanceName);
            if (inst) inst.lastError = `Critical error: ${err.message}`;
        }
    }

    /**
     * Wipe the session completely from memory AND database.
     * Does NOT auto-restart — the admin must call createInstance() or use
     * the Reset button to get a new QR.  This prevents reconnect loops on
     * hard-rejected sessions.
     */
    async _clearSessionFully(instanceName, statusCode) {
        console.log(`🚪 ${instanceName} session hard-rejected (code ${statusCode}) — wiping session`);

        // 1. Remove from memory
        this.instances.delete(instanceName);
        this.reconnectAttempts.delete(instanceName);

        // 2. Wipe session_data, phone, QR from DB — keep the row so the UI shows 'disconnected'
        await pool.query(
            `UPDATE wa_instances
             SET status              = 'disconnected',
                 session_data        = NULL,
                 phone_number        = NULL,
                 qr_code             = NULL,
                 disconnected_at     = CURRENT_TIMESTAMP,
                 updated_at          = CURRENT_TIMESTAMP
             WHERE instance_name     = $1`,
            [instanceName]
        );

        console.log(`🧹 Session fully wiped for ${instanceName} — go to admin panel and click "Generate QR" to reconnect`);
    }

    /**
     * Schedule a reconnect with exponential backoff.
     * Gives up after maxReconnectAttempts, then calls _clearSessionFully.
     */
    async _scheduleReconnect(instanceName, statusCode) {
        const attempts = (this.reconnectAttempts.get(instanceName) || 0) + 1;
        this.reconnectAttempts.set(instanceName, attempts);

        if (attempts > this.maxReconnectAttempts) {
            console.error(`❌ ${instanceName}: max reconnect attempts (${this.maxReconnectAttempts}) reached — giving up`);
            await this._clearSessionFully(instanceName, statusCode);
            return;
        }

        // 3s, 6s, 12s, 24s, 48s
        const backoffMs = 3000 * Math.pow(2, attempts - 1);
        console.log(
            `🔄 Transient error (${statusCode}) — reconnecting ${instanceName} ` +
            `in ${backoffMs / 1000}s (attempt ${attempts}/${this.maxReconnectAttempts})`
        );

        this.instances.delete(instanceName);

        await pool.query(
            `UPDATE wa_instances
             SET status = 'reconnecting', updated_at = CURRENT_TIMESTAMP
             WHERE instance_name = $1`,
            [instanceName]
        );

        setTimeout(() => {
            console.log(`🔄 Reconnecting ${instanceName}...`);
            this.createInstance(instanceName).catch(err =>
                console.error(`❌ Reconnection failed for ${instanceName}:`, err.message)
            );
        }, backoffMs);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Manual reset (called from controller)
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Hard-reset an instance:
     *   1. Logout + remove from memory
     *   2. Wipe session_data, phone, QR from DB
     *   3. Wait 2 s for WA servers to register the logout
     *   4. Start a new createInstance() so a fresh QR appears
     *
     * This is what the admin "Reset / Generate New QR" button calls.
     */
    async resetInstance(instanceName) {
        console.log(`🔁 Manual reset requested for ${instanceName}`);

        // Graceful logout — tell WA server this session is gone
        const instance = this.instances.get(instanceName);
        if (instance) {
            try { await instance.socket.logout(); } catch (_) { /* ignore — socket may already be dead */ }
            this.instances.delete(instanceName);
        }
        this.reconnectAttempts.delete(instanceName);

        // Wipe entire session from DB
        await pool.query(
            `UPDATE wa_instances
             SET status              = 'disconnected',
                 session_data        = NULL,
                 phone_number        = NULL,
                 qr_code             = NULL,
                 disconnected_at     = CURRENT_TIMESTAMP,
                 updated_at          = CURRENT_TIMESTAMP
             WHERE instance_name     = $1`,
            [instanceName]
        );

        console.log(`🧹 ${instanceName} wiped — starting fresh connection for new QR`);

        // Wait 2 s so WA servers register the logout before we reconnect
        setTimeout(() => {
            this.createInstance(instanceName).catch(err =>
                console.error(`❌ Post-reset createInstance failed for ${instanceName}:`, err.message)
            );
        }, 2000);

        return {
            success: true,
            message: 'Instance reset. A new QR code is being generated — refresh status in a few seconds.'
        };
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Incoming messages
    // ─────────────────────────────────────────────────────────────────────────

    async handleIncomingMessages(instanceName, messages, type) {
        try {
            if (type !== 'notify') return;

            const instRow = await pool.query(
                'SELECT id FROM wa_instances WHERE instance_name = $1',
                [instanceName]
            );
            if (instRow.rows.length === 0) return;
            const instanceId = instRow.rows[0].id;

            for (const msg of messages) {
                if (!msg.message || msg.key.fromMe) continue;

                const senderPhone  = msg.key.remoteJid?.split('@')[0];
                const messageType  = Object.keys(msg.message)[0];
                let   messageContent = '';

                if (messageType === 'conversation') {
                    messageContent = msg.message.conversation;
                } else if (messageType === 'extendedTextMessage') {
                    messageContent = msg.message.extendedTextMessage.text;
                }

                await pool.query(
                    `INSERT INTO wa_incoming_messages
                     (instance_id, sender_phone, sender_name, message_type,
                      message_content, whatsapp_message_id, received_at)
                     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)`,
                    [instanceId, senderPhone, msg.pushName || 'Unknown',
                     messageType, messageContent, msg.key.id]
                );

                console.log(`📩 Incoming from ${senderPhone}: ${messageContent}`);
            }
        } catch (err) {
            console.error('Error handling incoming messages:', err);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Message status updates
    // ─────────────────────────────────────────────────────────────────────────

    async handleMessageStatusUpdates(instanceName, updates) {
        try {
            for (const update of updates) {
                const messageId   = update.key.id;
                const status      = update.update.status;
                let   updateField = '';

                if (status === 3) updateField = 'delivered_at';
                if (status === 4) updateField = 'read_at';

                if (updateField) {
                    await pool.query(
                        `UPDATE wa_message_logs
                         SET status       = $1,
                             ${updateField} = CURRENT_TIMESTAMP,
                             updated_at   = CURRENT_TIMESTAMP
                         WHERE whatsapp_message_id = $2`,
                        [status === 3 ? 'delivered' : 'read', messageId]
                    );
                }
            }
        } catch (err) {
            console.error('Error handling message status updates:', err);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Sending
    // ─────────────────────────────────────────────────────────────────────────

    async sendMessage(instanceName, recipientPhone, message, options = {}) {
        const instance = this.instances.get(instanceName);
        if (!instance || instance.state !== 'connected') {
            throw new Error('WhatsApp instance not connected');
        }

        const formattedPhone = this.formatPhoneNumber(recipientPhone);
        const jid = `${formattedPhone}@s.whatsapp.net`;

        const sent = await instance.socket.sendMessage(jid, { text: message, ...options });
        this.messagesSentThisMinute++;

        return {
            success:   true,
            messageId: sent.key.id,
            timestamp: sent.messageTimestamp
        };
    }

    async sendTemplateMessage(templateName, recipientPhone, variables = {}, instanceName = 'default') {
        const tmpl = await pool.query(
            'SELECT * FROM wa_message_templates WHERE template_name = $1 AND is_active = true',
            [templateName]
        );

        if (tmpl.rows.length === 0) throw new Error(`Template '${templateName}' not found`);

        const t = tmpl.rows[0];
        let body = t.message_body;
        for (const [k, v] of Object.entries(variables)) {
            body = body.replace(new RegExp(`{{${k}}}`, 'g'), v);
        }

        const item = {
            instanceName,
            recipientPhone,
            message: body,
            templateId:  t.id,
            messageType: t.template_type,
            metadata:    variables,
            priority:    t.category === 'transactional' ? 1 : 5
        };

        this.messageQueue.push(item);
        this.messageQueue.sort((a, b) => a.priority - b.priority);

        return {
            success:       true,
            message:       'Message queued',
            queuePosition: this.messageQueue.length
        };
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Queue processor
    // ─────────────────────────────────────────────────────────────────────────

    async processQueue() {
        if (this.isProcessingQueue || this.messageQueue.length === 0) return;
        if (this.messagesSentThisMinute >= this.rateLimitPerMinute) return;

        // Skip silently — no connected instance available yet.
        // Items stay in the queue and will be processed once a connection opens.
        const hasConnectedInstance = [...this.instances.values()]
            .some(inst => inst.state === 'connected');
        if (!hasConnectedInstance) return;

        this.isProcessingQueue = true;
        try {
            const batchSize = Math.min(
                5,
                this.rateLimitPerMinute - this.messagesSentThisMinute,
                this.messageQueue.length
            );
            const batch = this.messageQueue.splice(0, batchSize);

            for (const item of batch) {
                // Check the specific instance is connected before each send
                const inst = this.instances.get(item.instanceName);
                if (!inst || inst.state !== 'connected') {
                    // Put it back — will retry on next tick when connected
                    this.messageQueue.unshift(item);
                    continue;
                }

                try {
                    const instRow = await pool.query(
                        'SELECT id FROM wa_instances WHERE instance_name = $1',
                        [item.instanceName]
                    );
                    if (instRow.rows.length === 0) continue;
                    const instanceId = instRow.rows[0].id;

                    const logResult = await pool.query(
                        `INSERT INTO wa_message_logs
                         (instance_id, template_id, message_type, recipient_phone,
                          message_content, status, metadata)
                         VALUES ($1, $2, $3, $4, $5, 'pending', $6)
                         RETURNING id`,
                        [instanceId, item.templateId, item.messageType,
                         item.recipientPhone, item.message,
                         JSON.stringify(item.metadata || {})]
                    );
                    const logId = logResult.rows[0].id;

                    const result = await this.sendMessage(
                        item.instanceName, item.recipientPhone, item.message
                    );

                    await pool.query(
                        `UPDATE wa_message_logs
                         SET status               = 'sent',
                             whatsapp_message_id  = $1,
                             sent_at              = CURRENT_TIMESTAMP,
                             updated_at           = CURRENT_TIMESTAMP
                         WHERE id = $2`,
                        [result.messageId, logId]
                    );

                    console.log(`✅ WhatsApp sent to ${item.recipientPhone}`);
                    await delay(1000);

                } catch (err) {
                    const retryCount = (item.retryCount || 0) + 1;
                    item.retryCount  = retryCount;

                    if (retryCount <= 3) {
                        // Re-queue for retry — don't log as error yet
                        console.warn(`⚠️ Queue item failed (attempt ${retryCount}/3), will retry: ${err.message}`);
                        this.messageQueue.push(item);
                    } else {
                        // Exhausted retries — mark failed in DB
                        console.error(`❌ Queue item permanently failed after 3 retries (${item.recipientPhone}): ${err.message}`);
                        await pool.query(
                            `UPDATE wa_message_logs
                             SET status        = 'failed',
                                 error_message = $1,
                                 failed_at     = CURRENT_TIMESTAMP,
                                 retry_count   = retry_count + 1,
                                 updated_at    = CURRENT_TIMESTAMP
                             WHERE recipient_phone = $2 AND status = 'pending'`,
                            [err.message, item.recipientPhone]
                        ).catch(() => {});
                    }
                }
            }
        } catch (err) {
            console.error('Queue processing error:', err);
        } finally {
            this.isProcessingQueue = false;
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Status / info
    // ─────────────────────────────────────────────────────────────────────────

    async getInstanceStatus(instanceName) {
        const instance  = this.instances.get(instanceName);
        const dbResult  = await pool.query(
            'SELECT * FROM wa_instances WHERE instance_name = $1',
            [instanceName]
        );

        if (dbResult.rows.length === 0) {
            return { success: false, message: 'Instance not found' };
        }

        const row = dbResult.rows[0];
        return {
            success: true,
            instance: {
                name:              instanceName,
                status:            instance?.state || row.status,
                phoneNumber:       instance?.phoneNumber || row.phone_number,
                qrCode:            instance?.qr || row.qr_code,
                connectedAt:       row.connected_at,
                sessionRestoredAt: row.session_restored_at,
                isActive:          !!instance,
                lastError:         instance?.lastError || null
            }
        };
    }

    async disconnectInstance(instanceName) {
        try {
            const instance = this.instances.get(instanceName);
            if (instance) {
                try { await instance.socket.logout(); } catch (_) {}
                this.instances.delete(instanceName);
            }
            this.reconnectAttempts.delete(instanceName);

            // Wipe session so it doesn't auto-restore on next boot
            await pool.query(
                `UPDATE wa_instances
                 SET status          = 'disconnected',
                     session_data    = NULL,
                     phone_number    = NULL,
                     qr_code         = NULL,
                     disconnected_at = CURRENT_TIMESTAMP,
                     updated_at      = CURRENT_TIMESTAMP
                 WHERE instance_name = $1`,
                [instanceName]
            );

            return { success: true, message: 'Instance disconnected' };
        } catch (err) {
            console.error('Error disconnecting instance:', err);
            return { success: false, message: err.message };
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Utilities
    // ─────────────────────────────────────────────────────────────────────────

    formatPhoneNumber(phone) {
        let cleaned = phone.replace(/\D/g, '');
        if (cleaned.length === 10) cleaned = '91' + cleaned;
        return cleaned;
    }
}

// Singleton
const whatsappService = new WhatsAppService();
module.exports = whatsappService;
