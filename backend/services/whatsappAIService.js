/**
 * WhatsApp AI Chatbot Service
 * Automatically replies to customer messages with AI-powered responses
 * Integrated with product catalog, order tracking, and business information
 * 
 * @module services/whatsappAIService
 */

const { pool } = require('../config/db');
const https = require('https');

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

class WhatsAppAIService {
    constructor() {
        this.isEnabled = true;
        this.responseDelay = 2000; // 2 seconds delay to seem natural
        this.maxTokens = 800; // Concise responses for WhatsApp
        this.temperature = 0.7;
        
        // Company branding
        this.companyName = 'NOREN Fashion';
        this.companyTagline = 'Where Style Meets Elegance';
        this.supportPhone = '+91 7984626447';
        this.website = 'https://www.norenfastion.shop';
        
        console.log('✅ WhatsApp AI Chatbot Service initialized');
    }

    /**
     * Main function to process incoming customer message and generate AI response
     */
    async processIncomingMessage(senderPhone, messageContent, senderName = 'Customer') {
        try {
            if (!this.isEnabled) {
                console.log('🤖 AI Chatbot disabled, skipping auto-reply');
                return null;
            }

            console.log(`🤖 Processing message from ${senderName} (${senderPhone}): "${messageContent}"`);

            // Determine message intent
            const intent = await this.detectIntent(messageContent);
            console.log(`🎯 Detected intent: ${intent}`);

            // Build context based on intent
            const context = await this.buildContext(intent, messageContent, senderPhone);

            // Generate AI response
            const aiResponse = await this.generateResponse(messageContent, context, intent, senderName);

            console.log(`✅ Generated AI response: "${aiResponse.substring(0, 100)}..."`);

            return {
                response: aiResponse,
                intent: intent,
                shouldReply: true
            };

        } catch (error) {
            console.error('❌ Error processing message:', error);
            return {
                response: this.getFallbackResponse(),
                intent: 'error',
                shouldReply: true
            };
        }
    }

    /**
     * Detect customer intent from message
     */
    async detectIntent(message) {
        const lowerMsg = message.toLowerCase();

        // Greeting intent
        if (/^(hi|hello|hey|hola|namaste|good morning|good afternoon|good evening)/i.test(lowerMsg)) {
            return 'greeting';
        }

        // Order tracking intent
        if (/order|tracking|track|status|delivery|shipped|package|courier/i.test(lowerMsg)) {
            return 'order_tracking';
        }

        // Product inquiry intent
        if (/product|item|show|photo|image|picture|detail|price|cost|available|stock|size|color/i.test(lowerMsg)) {
            return 'product_inquiry';
        }

        // Return/Exchange intent
        if (/return|exchange|refund|replace|not fit|wrong|damaged|defect/i.test(lowerMsg)) {
            return 'return_exchange';
        }

        // Payment intent
        if (/payment|pay|cod|online|upi|card|wallet|failed|pending/i.test(lowerMsg)) {
            return 'payment';
        }

        // Help/Support intent
        if (/help|support|problem|issue|complaint|contact|customer care/i.test(lowerMsg)) {
            return 'support';
        }

        // Business hours/Location
        if (/timing|hours|open|close|location|address|visit|store/i.test(lowerMsg)) {
            return 'business_info';
        }

        // Thanks/Appreciation
        if (/thank|thanks|appreciated|great|good|nice|awesome/i.test(lowerMsg)) {
            return 'thanks';
        }

        // Default to general inquiry
        return 'general_inquiry';
    }

    /**
     * Build context for AI based on intent
     */
    async buildContext(intent, message, senderPhone) {
        const context = {
            companyInfo: {
                name: this.companyName,
                tagline: this.companyTagline,
                phone: this.supportPhone,
                website: this.website
            }
        };

        try {
            // Fetch customer's order history
            const orderHistory = await this.getCustomerOrders(senderPhone);
            context.orderHistory = orderHistory;

            // For product inquiries, fetch relevant products
            if (intent === 'product_inquiry') {
                const products = await this.searchProducts(message);
                context.products = products;
            }

            // Fetch business policies
            context.policies = await this.getBusinessPolicies();

            // Get customer info if exists
            const customerInfo = await this.getCustomerInfo(senderPhone);
            context.customer = customerInfo;

        } catch (error) {
            console.error('Error building context:', error);
        }

        return context;
    }

    /**
     * Generate AI response using Groq
     */
    async generateResponse(message, context, intent, customerName) {
        const prompt = this.buildPrompt(message, context, intent, customerName);

        try {
            const aiResponse = await this.callGroq(prompt);
            return aiResponse;
        } catch (error) {
            console.error('AI generation error:', error);
            return this.getFallbackResponse();
        }
    }

    /**
     * Build prompt for AI
     */
    buildPrompt(message, context, intent, customerName) {
        const { companyInfo, orderHistory, products, policies, customer } = context;

        let prompt = `You are a helpful WhatsApp customer service chatbot for ${companyInfo.name} - ${companyInfo.tagline}.

IMPORTANT INSTRUCTIONS:
- Keep responses SHORT and CONCISE (2-4 sentences max)
- Use emojis appropriately 😊 ✨ 🛍️ 📦 
- Be friendly, professional, and helpful
- Always end with asking if they need anything else
- Never be pushy or salesy
- Format responses for WhatsApp (no markdown except *bold*)

CUSTOMER INFORMATION:
${customer ? `- Name: ${customer.name || customerName}` : `- Name: ${customerName}`}
${customer ? `- Phone: ${customer.phone}` : `- Phone: Hidden for privacy`}
${customer ? `- Email: ${customer.email || 'Not provided'}` : ''}

CUSTOMER'S RECENT ORDERS:
${orderHistory && orderHistory.length > 0 ? 
  orderHistory.map(order => `
  - Order #${order.order_number} (${order.status})
    Amount: ₹${order.total}
    Date: ${new Date(order.created_at).toLocaleDateString('en-IN')}
    Tracking: ${order.tracking_number || 'Not yet assigned'}
  `).join('\n') 
  : '- No previous orders found'}

${products && products.length > 0 ? `
AVAILABLE PRODUCTS (matching customer query):
${products.map(p => `
  - ${p.title}
    Price: ₹${p.price} ${p.discount_percent ? `(${p.discount_percent}% off)` : ''}
    Category: ${p.category}
    ${p.first_image ? `Image: ${p.first_image}` : ''}
    ${p.avg_rating ? `Rating: ${p.avg_rating}⭐ (${p.review_count} reviews)` : ''}
`).join('\n')}

NOTE: Share product image URL in response if customer asked for photos.
` : ''}

BUSINESS POLICIES:
${policies.returnPolicy ? `- Return Policy: ${policies.returnPolicy}` : ''}
${policies.shippingPolicy ? `- Shipping: ${policies.shippingPolicy}` : ''}
${policies.paymentMethods ? `- Payment: ${policies.paymentMethods}` : ''}

COMPANY CONTACT:
- Phone: ${companyInfo.phone}
- Website: ${companyInfo.website}

CUSTOMER'S MESSAGE:
"${message}"

DETECTED INTENT: ${intent}

RESPONSE GUIDELINES:
${intent === 'greeting' ? '- Greet warmly and ask how you can help' : ''}
${intent === 'order_tracking' ? '- Provide order status from above data. If tracking number exists, share it.' : ''}
${intent === 'product_inquiry' ? '- Share product details and images. Ask what they prefer.' : ''}
${intent === 'return_exchange' ? '- Explain return policy clearly. Ask for order number if not provided.' : ''}
${intent === 'payment' ? '- Explain payment options. COD and Online payment available.' : ''}
${intent === 'support' ? '- Acknowledge issue and provide support contact number.' : ''}
${intent === 'thanks' ? '- Respond warmly and invite them to shop again.' : ''}

Generate a natural, helpful WhatsApp response (2-4 sentences):`;

        return prompt;
    }

    /**
     * Call Groq AI API
     */
    async callGroq(prompt) {
        const apiKey = process.env.GROQ_API_KEY;
        
        if (!apiKey || apiKey.startsWith('REPLACE')) {
            console.warn('⚠️  Groq API key not configured, using fallback responses');
            return this.getFallbackResponse();
        }

        const body = JSON.stringify({
            model: 'openai/gpt-oss-120b', // Groq's flagship model - same as main website chatbot
            messages: [
                {
                    role: 'system',
                    content: 'You are a helpful WhatsApp customer service bot for NOREN Fashion. Keep responses concise (2-4 sentences), friendly, and professional. Use emojis appropriately.'
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: this.temperature,
            max_tokens: this.maxTokens,
            top_p: 0.9,
        });

        return new Promise((resolve, reject) => {
            const req = https.request(
                GROQ_URL,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Length': Buffer.byteLength(body)
                    }
                },
                (res) => {
                    let data = '';
                    res.on('data', chunk => { data += chunk; });
                    res.on('end', () => {
                        try {
                            const json = JSON.parse(data);
                            if (res.statusCode !== 200) {
                                console.error('Groq API error:', json);
                                return resolve(this.getFallbackResponse());
                            }
                            const text = json?.choices?.[0]?.message?.content;
                            if (!text) {
                                return resolve(this.getFallbackResponse());
                            }
                            resolve(text.trim());
                        } catch (e) {
                            console.error('Failed to parse Groq response:', e);
                            resolve(this.getFallbackResponse());
                        }
                    });
                }
            );
            req.on('error', (err) => {
                console.error('Groq request error:', err);
                resolve(this.getFallbackResponse());
            });
            req.setTimeout(30000, () => {
                req.destroy();
                resolve(this.getFallbackResponse());
            });
            req.write(body);
            req.end();
        });
    }

    /**
     * Get customer orders by phone
     */
    async getCustomerOrders(phone) {
        try {
            // Remove country code and format - extract last 10 digits
            const cleanPhone = phone.replace(/\D/g, '').slice(-10);

            const result = await pool.query(
                `SELECT o.id, o.order_id as order_number, o.status, o.total, 
                        o.payment_status, o.created_at,
                        COALESCE(o.tracking_id, '') as tracking_number
                 FROM src_orders o
                 JOIN src_users u ON o.user_id = u.id
                 WHERE u.phone LIKE $1
                 ORDER BY o.created_at DESC
                 LIMIT 5`,
                [`%${cleanPhone}%`]
            );

            return result.rows;
        } catch (error) {
            console.error('Error fetching customer orders:', error);
            return [];
        }
    }

    /**
     * Search products based on query
     */
    async searchProducts(query) {
        try {
            const searchTerm = `%${query}%`;
            
            const result = await pool.query(
                `SELECT p.id, p.title, p.description, p.price, p.discount_percent, p.gender,
                        c.name as category,
                        (SELECT image_url FROM src_product_images 
                         WHERE product_id = p.id 
                         ORDER BY is_primary DESC, sort_order ASC 
                         LIMIT 1) as first_image,
                        (SELECT AVG(rating)::NUMERIC(3,1) FROM src_reviews 
                         WHERE product_id = p.id AND is_hidden = FALSE) as avg_rating,
                        (SELECT COUNT(*) FROM src_reviews 
                         WHERE product_id = p.id AND is_hidden = FALSE) as review_count
                 FROM src_products p
                 LEFT JOIN src_categories c ON p.category_id = c.id
                 WHERE p.deleted_at IS NULL 
                   AND p.status = 'approved'
                   AND (LOWER(p.title) LIKE LOWER($1) 
                        OR LOWER(c.name) LIKE LOWER($1) 
                        OR LOWER(p.description) LIKE LOWER($1))
                 ORDER BY p.views DESC
                 LIMIT 5`,
                [searchTerm]
            );

            return result.rows;
        } catch (error) {
            console.error('Error searching products:', error);
            return [];
        }
    }

    /**
     * Get customer info by phone
     */
    async getCustomerInfo(phone) {
        try {
            // Extract last 10 digits
            const cleanPhone = phone.replace(/\D/g, '').slice(-10);

            const result = await pool.query(
                `SELECT name, email, phone, role
                 FROM src_users
                 WHERE phone LIKE $1
                 LIMIT 1`,
                [`%${cleanPhone}%`]
            );

            return result.rows[0] || null;
        } catch (error) {
            console.error('Error fetching customer info:', error);
            return null;
        }
    }

    /**
     * Get business policies
     */
    async getBusinessPolicies() {
        return {
            returnPolicy: '7 days return/exchange available. Product should be unused with tags.',
            shippingPolicy: 'Free shipping on orders above ₹999. Delivery in 3-7 business days.',
            paymentMethods: 'COD, UPI, Credit/Debit Cards, Net Banking available.'
        };
    }

    /**
     * Fallback response when AI fails
     */
    getFallbackResponse() {
        const responses = [
            `Hello! 👋 Thank you for contacting ${this.companyName}! I'm here to help you. How can I assist you today? 😊`,
            `Hi there! ✨ Welcome to ${this.companyName}. I'm your virtual assistant. What can I help you find today? 🛍️`,
            `Hey! 😊 Thanks for reaching out to ${this.companyName}. I'm here to help with orders, products, and any questions you have! 💬`
        ];

        return responses[Math.floor(Math.random() * responses.length)];
    }

    /**
     * Enable/disable chatbot
     */
    setEnabled(enabled) {
        this.isEnabled = enabled;
        console.log(`🤖 AI Chatbot ${enabled ? 'enabled' : 'disabled'}`);
    }

    /**
     * Get chatbot status
     */
    getStatus() {
        return {
            enabled: this.isEnabled,
            companyName: this.companyName,
            responseDelay: this.responseDelay,
            hasGroqKey: !!(process.env.GROQ_API_KEY && !process.env.GROQ_API_KEY.startsWith('REPLACE'))
        };
    }
}

// Export singleton instance
module.exports = new WhatsAppAIService();
