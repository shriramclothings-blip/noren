/**
 * WhatsApp API Configuration
 * 
 * ⚙️ CUSTOMIZE THIS FILE FOR YOUR PROJECT
 * Copy this entire folder to your project and update these values
 */

module.exports = {
  // ═══════════════════════════════════════════════════════════════
  // 🔗 Backend Configuration (REQUIRED)
  // ═══════════════════════════════════════════════════════════════
  
  // Your NOREN backend URL
  BACKEND_URL: 'https://noren-iqk3.onrender.com',
  
  // API endpoint prefix (usually /api)
  API_PREFIX: '/api',
  
  // WhatsApp API route prefix
  WHATSAPP_ROUTE: '/whatsapp',
  
  // ═══════════════════════════════════════════════════════════════
  // 🔐 Authentication (REQUIRED)
  // ═══════════════════════════════════════════════════════════════
  
  // Your admin/API credentials
  // Option 1: Provide auth token directly
  AUTH_TOKEN: null, // Set this to your JWT token if you have one
  
  // Option 2: Provide credentials to auto-login
  AUTH_EMAIL: 'admin@norenfashion.in',
  AUTH_PASSWORD: 'Noren@Admin2024',
  
  // ═══════════════════════════════════════════════════════════════
  // 🎨 Custom Branding (OPTIONAL)
  // ═══════════════════════════════════════════════════════════════
  
  BRANDING: {
    // Your business name (used in WhatsApp)
    businessName: 'NOREN Fashion',
    
    // Support phone number (displayed to users)
    supportPhone: '+917984626447',
    
    // Your website URL
    websiteUrl: 'https://www.norenfastion.shop',
    
    // Company info for message footers
    companyInfo: {
      name: 'NOREN Fashion',
      address: 'SURAT, GUJARAT, 395001',
      email: 'supportnoren1@gmail.com'
    }
  },
  
  // ═══════════════════════════════════════════════════════════════
  // ⚡ WhatsApp Instance Settings (OPTIONAL)
  // ═══════════════════════════════════════════════════════════════
  
  // Default WhatsApp instance name (use 'default' or create custom)
  DEFAULT_INSTANCE: 'default',
  
  // Automatically create instance if it doesn't exist
  AUTO_CREATE_INSTANCE: true,
  
  // ═══════════════════════════════════════════════════════════════
  // 🔧 Advanced Settings (OPTIONAL)
  // ═══════════════════════════════════════════════════════════════
  
  // Request timeout in milliseconds
  REQUEST_TIMEOUT: 30000,
  
  // Retry failed requests
  RETRY_FAILED_REQUESTS: true,
  MAX_RETRIES: 3,
  
  // Enable debug logging
  DEBUG: false,
  
  // Rate limiting
  RATE_LIMIT: {
    enabled: true,
    maxRequestsPerMinute: 20
  }
};
