/**
 * Database-backed Auth State for Baileys 7.x
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * Render (and any container host) wipes /tmp on every redeploy, so the
 * default useMultiFileAuthState (filesystem) loses the session on every
 * deploy.  This module stores auth state in PostgreSQL (wa_instances.session_data
 * JSONB column) so the session survives restarts.
 *
 * CRITICAL DESIGN NOTES for Baileys 7.x
 * --------------------------------------
 * 1. Baileys 7.x calls `await authState.keys.set(...)` everywhere in its
 *    Signal protocol layer.  The `set()` method MUST be async and MUST
 *    return a Promise, otherwise pairing completes on the client side but
 *    the session keys are never persisted → connection drops immediately
 *    after QR scan.
 *
 * 2. The underlying store must be wrapped with makeCacheableSignalKeyStore()
 *    so Baileys gets the in-memory cache + mutex it expects for concurrent
 *    key reads/writes during the pairing handshake.
 *
 * 3. PostgreSQL's pg driver returns JSONB columns as already-parsed JS objects
 *    (not strings).  BufferJSON.replacer converts Buffers to
 *    {type:'Buffer',data:'<base64>'} on write; BufferJSON.reviver restores
 *    them on read.  We must JSON.stringify → JSON.parse with the reviver
 *    even when the value arrives as an object (not a string).
 */

const {
    initAuthCreds,
    BufferJSON,
    proto,
    makeCacheableSignalKeyStore
} = require('@whiskeysockets/baileys');
const pino   = require('pino');
const { pool } = require('../config/db');

const logger = pino({ level: 'silent' });

// ─────────────────────────────────────────────────────────────────────────────
// Serialization helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Serialize auth state for storage in PostgreSQL JSONB.
 * Converts all Uint8Array / Buffer values to {type:'Buffer',data:'<b64>'}.
 */
function serialize(data) {
    return JSON.parse(JSON.stringify(data, BufferJSON.replacer));
}

/**
 * Deserialize auth state read from PostgreSQL JSONB.
 * pg returns JSONB columns as already-parsed JS objects, so we cannot
 * call JSON.parse directly — we re-stringify first to get a string we
 * can parse with BufferJSON.reviver.
 */
function deserialize(data) {
    if (!data) return null;
    try {
        const str = typeof data === 'string' ? data : JSON.stringify(data);
        return JSON.parse(str, BufferJSON.reviver);
    } catch (err) {
        console.error('[databaseAuthState] deserialize error:', err.message);
        return null;
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main export
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create a database-backed auth state for a WhatsApp instance.
 *
 * @param {string} instanceName - matches wa_instances.instance_name
 * @returns {{ state: { creds, keys }, saveCreds: () => Promise<void> }}
 */
async function useDatabaseAuthState(instanceName) {
    console.log(`🔑 Loading auth state for: ${instanceName}`);

    let creds;
    let rawKeys = {};   // flat map: '<type>-<id>' → value

    // ── Load existing session from DB ────────────────────────────────────────
    try {
        const result = await pool.query(
            'SELECT session_data FROM wa_instances WHERE instance_name = $1',
            [instanceName]
        );

        if (result.rows.length > 0 && result.rows[0].session_data) {
            const deserialized = deserialize(result.rows[0].session_data);

            if (deserialized && deserialized.creds) {
                creds   = deserialized.creds;
                rawKeys = deserialized.keys || {};

                const keyCount = Object.keys(rawKeys).length;
                console.log(`✅ Session loaded for ${instanceName} (${keyCount} keys)`);

                // A creds-only save with 0 keys = corrupted / mid-pairing state.
                // Wipe it so we start fresh and show a new QR.
                if (keyCount === 0) {
                    console.warn(`⚠️  Session for ${instanceName} has 0 keys — clearing and starting fresh`);
                    await _clearSessionData(instanceName);
                    creds   = initAuthCreds();
                    rawKeys = {};
                }
            } else {
                console.log(`🆕 No valid session data — fresh credentials for ${instanceName}`);
                creds   = initAuthCreds();
                rawKeys = {};
            }
        } else {
            console.log(`🆕 No existing session — fresh credentials for ${instanceName}`);
            creds   = initAuthCreds();
            rawKeys = {};
        }
    } catch (err) {
        console.error(`❌ Error loading session for ${instanceName}:`, err.message);
        creds   = initAuthCreds();
        rawKeys = {};
    }

    // ── saveCreds — write credentials to DB ─────────────────────────────────
    const saveCreds = async () => {
        try {
            const payload = serialize({ creds, keys: rawKeys });
            await pool.query(
                `UPDATE wa_instances
                 SET session_data = $1, updated_at = CURRENT_TIMESTAMP
                 WHERE instance_name = $2`,
                [payload, instanceName]
            );
            console.log(`💾 Creds saved for ${instanceName} (${Object.keys(rawKeys).length} keys)`);
        } catch (err) {
            console.error(`❌ Error saving creds for ${instanceName}:`, err.message);
        }
    };

    // ── Raw key store (async set() — required by Baileys 7.x) ───────────────
    // Baileys calls `await keys.set(...)` throughout the Signal protocol layer.
    // set() MUST return a Promise; synchronous set() silently breaks pairing.
    const rawKeyStore = {
        /**
         * Get key values by type + id list.
         * Returns a plain object { [id]: value }.
         */
        async get(type, ids) {
            const data = {};
            for (const id of ids) {
                let value = rawKeys[`${type}-${id}`];
                if (value !== undefined) {
                    // app-state-sync-key values must be proto-decoded
                    if (type === 'app-state-sync-key') {
                        value = proto.Message.AppStateSyncKeyData.fromObject(value);
                    }
                    data[id] = value;
                }
            }
            return data;
        },

        /**
         * Set / delete key values.
         * MUST be async — Baileys awaits this in the Signal layer.
         * Persists to DB after each update so keys survive a crash mid-pairing.
         */
        async set(data) {
            let changed = false;
            for (const type in data) {
                for (const id in data[type]) {
                    const key   = `${type}-${id}`;
                    const value = data[type][id];
                    if (value != null) {
                        rawKeys[key] = value;
                        changed = true;
                    } else {
                        // null = delete
                        if (key in rawKeys) {
                            delete rawKeys[key];
                            changed = true;
                        }
                    }
                }
            }

            if (changed) {
                // Persist synchronously within the await so callers wait for DB write
                await saveCreds();
            }
        }
    };

    // ── Wrap with Baileys' cache + mutex layer ───────────────────────────────
    // makeCacheableSignalKeyStore adds an in-memory LRU cache and a Mutex so
    // concurrent Signal operations don't race each other.  Baileys expects
    // the keys object it receives to have this wrapper.
    const keys = makeCacheableSignalKeyStore(rawKeyStore, logger);

    return {
        state: { creds, keys },
        saveCreds
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

async function _clearSessionData(instanceName) {
    try {
        await pool.query(
            `UPDATE wa_instances
             SET session_data = NULL, updated_at = CURRENT_TIMESTAMP
             WHERE instance_name = $1`,
            [instanceName]
        );
    } catch (err) {
        console.error(`❌ Error clearing session for ${instanceName}:`, err.message);
    }
}

module.exports = { useDatabaseAuthState };
