/**
 * Baileys 7.x crypto fallback for when whatsapp-rust-bridge fails to load
 * 
 * On Linux environments (like Render), the Rust native bridge may fail to compile/load.
 * This provides pure JS fallbacks using Node.js built-in crypto module.
 */

const crypto = require('crypto');

/**
 * HKDF (HMAC-based Key Derivation Function) - RFC 5869
 * Pure JS implementation using Node.js crypto.hkdfSync
 */
function hkdf(buffer, expandedLength, info) {
    const salt = info?.salt || Buffer.alloc(0);
    const infoBuffer = typeof info?.info === 'string' ? Buffer.from(info.info) : (info?.info || Buffer.alloc(0));
    
    const result = crypto.hkdfSync(
        'sha256',
        buffer,
        salt,
        infoBuffer,
        expandedLength
    );
    
    return Buffer.from(result);
}

/**
 * MD5 hash
 */
function md5(buffer) {
    return crypto.createHash('md5').update(buffer).digest();
}

module.exports = { hkdf, md5 };
