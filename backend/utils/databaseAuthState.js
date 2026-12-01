/**
 * Database-backed Auth State for Baileys 6.7.x
 *
 * Stores WhatsApp session in PostgreSQL (wa_instances.session_data JSONB)
 * instead of the filesystem so sessions survive Render/container restarts.
 *
 * Key rules this file obeys for Baileys 6.7.x:
 *  1. keys.set() MUST be async and return a Promise. Baileys calls
 *     `await keys.set(...)` in the Signal layer during pairing.
 *     A sync set() causes silent key-loss → "please try again" after scan.
 *  2. Wrap the raw store with makeCacheableSignalKeyStore() so Baileys
 *     gets the in-memory LRU cache + Mutex it uses for concurrent ops.
 *  3. pg returns JSONB as an already-parsed JS object. Re-stringify before
 *     JSON.parse with BufferJSON.reviver to restore Buffer types.
 */

const {
    initAuthCreds,
    BufferJSON,
    proto,
    makeCacheableSignalKeyStore
} = require('@whiskeysockets/baileys');
const pino     = require('pino');
const { pool } = require('../config/db');

const logger = pino({ level: 'silent' });

// ─── serialization ────────────────────────────────────────────────────────────

function serialize(obj) {
    // Convert Buffer / Uint8Array → { type:'Buffer', data:'<base64>' }
    return JSON.parse(JSON.stringify(obj, BufferJSON.replacer));
}

function deserialize(obj) {
    if (!obj) return null;
    try {
        // pg returns JSONB as a JS object (already parsed), so we re-stringify
        // first so JSON.parse can run with BufferJSON.reviver.
        const str = typeof obj === 'string' ? obj : JSON.stringify(obj);
        return JSON.parse(str, BufferJSON.reviver);
    } catch (e) {
        console.error('[databaseAuthState] deserialize failed:', e.message);
        return null;
    }
}

// ─── main ─────────────────────────────────────────────────────────────────────

async function useDatabaseAuthState(instanceName) {
    console.log(`🔑 Loading auth state: ${instanceName}`);

    let creds;
    let rawKeys = {};   // flat map  "type-id" → value

    // Load saved session from DB
    try {
        const { rows } = await pool.query(
            'SELECT session_data FROM wa_instances WHERE instance_name = $1',
            [instanceName]
        );

        if (rows.length && rows[0].session_data) {
            const saved = deserialize(rows[0].session_data);

            if (saved?.creds) {
                creds   = saved.creds;
                rawKeys = saved.keys || {};
                const n = Object.keys(rawKeys).length;
                console.log(`✅ Session loaded: ${instanceName} (${n} keys)`);

                // 0 keys + creds = interrupted mid-pairing. Clear and re-QR.
                if (n === 0) {
                    console.warn(`⚠️  0 keys for ${instanceName} — clearing corrupted session`);
                    await pool.query(
                        `UPDATE wa_instances SET session_data = NULL,
                             updated_at = CURRENT_TIMESTAMP
                         WHERE instance_name = $1`, [instanceName]
                    );
                    creds   = initAuthCreds();
                    rawKeys = {};
                }
            } else {
                console.log(`🆕 Invalid session data — fresh creds: ${instanceName}`);
                creds = initAuthCreds(); rawKeys = {};
            }
        } else {
            console.log(`🆕 No session — fresh creds: ${instanceName}`);
            creds = initAuthCreds();
            rawKeys = {};
            console.log(`🔍 Fresh creds fields: ${Object.keys(creds).join(', ')}`);
            console.log(`🔍 Fresh creds.me: ${JSON.stringify(creds.me)}`);
            console.log(`🔍 Fresh creds.signedIdentityKey: ${creds.signedIdentityKey ? 'EXISTS' : 'NULL'}`);
        }
    } catch (err) {
        console.error(`❌ Load session error (${instanceName}):`, err.message);
        creds = initAuthCreds(); rawKeys = {};
    }

    // Persist creds + keys to DB
    const saveCreds = async () => {
        try {
            const payload = serialize({ creds, keys: rawKeys });
            await pool.query(
                `UPDATE wa_instances SET session_data = $1,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE instance_name = $2`,
                [payload, instanceName]
            );
            console.log(`💾 [${instanceName}] Saved to DB: ${Object.keys(rawKeys).length} keys, creds fields: ${Object.keys(creds).length}`);
        } catch (err) {
            console.error(`❌ saveCreds error (${instanceName}):`, err.message);
        }
    };

    // Raw key store — set() is async so Baileys' awaits complete properly
    const rawStore = {
        async get(type, ids) {
            console.log(`🔍 [${instanceName}] keys.get() called: type=${type}, ids=[${ids.join(', ')}]`);
            const out = {};
            for (const id of ids) {
                let v = rawKeys[`${type}-${id}`];
                if (v !== undefined) {
                    if (type === 'app-state-sync-key') {
                        v = proto.Message.AppStateSyncKeyData.fromObject(v);
                    }
                    out[id] = v;
                }
            }
            console.log(`🔍 [${instanceName}] keys.get() returning ${Object.keys(out).length} keys`);
            return out;
        },

        async set(data) {
            const types = Object.keys(data);
            console.log(`🔑 [${instanceName}] keys.set() called with types: ${types.join(', ')}`);
            let dirty = false;
            let keysAdded = 0;
            for (const type in data) {
                for (const id in data[type]) {
                    const v = data[type][id];
                    if (v != null) {
                        rawKeys[`${type}-${id}`] = v;
                        dirty = true;
                        keysAdded++;
                    } else if (`${type}-${id}` in rawKeys) {
                        delete rawKeys[`${type}-${id}`];
                        dirty = true;
                    }
                }
            }
            if (dirty) {
                console.log(`🔑 [${instanceName}] keys.set() saving: +${keysAdded} keys, total=${Object.keys(rawKeys).length}`);
                await saveCreds();
            } else {
                console.log(`🔑 [${instanceName}] keys.set() no changes, skipping save`);
            }
        }
    };

    // Don't wrap - return raw store directly for Baileys 6.7.7
    // The makeCacheableSignalKeyStore wrapper might be interfering
    const keys = rawStore;

    return { state: { creds, keys }, saveCreds };
}

module.exports = { useDatabaseAuthState };
