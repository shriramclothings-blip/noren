/**
 * Apply runtime patches to Baileys to fix Rust bridge dependency
 * 
 * Run this BEFORE importing @whiskeysockets/baileys in your code:
 *   require('./patches/apply-baileys-patches');
 *   const makeWASocket = require('@whiskeysockets/baileys').default;
 */

const Module = require('module');
const originalRequire = Module.prototype.require;

// Our pure JS fallback implementations
const cryptoFallback = require('./baileys-crypto-fallback');

Module.prototype.require = function(id) {
    // Intercept whatsapp-rust-bridge imports and provide fallback
    if (id === 'whatsapp-rust-bridge') {
        console.log('⚡ [PATCH] whatsapp-rust-bridge not available, using pure JS crypto fallback');
        return cryptoFallback;
    }
    
    return originalRequire.apply(this, arguments);
};

console.log('✅ [PATCH] Baileys crypto fallback patch applied');
