import { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, Send, Search, RefreshCw, Phone, Clock, 
  CheckCheck, Check, Circle, User, ArrowLeft, Loader, XCircle
} from 'lucide-react';
import api from '../../utils/api';
import toast from 'react-hot-toast';

export default function AdminWhatsAppChat() {
  const [conversations, setConversations] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [replyMessage, setReplyMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [unreadCount, setUnreadCount] = useState({ conversations: 0, messages: 0 });
  const [whatsappStatus, setWhatsappStatus] = useState(null);
  const messagesEndRef = useRef(null);
  const autoRefreshRef = useRef(null);

  // Format phone number for display
  const formatPhoneDisplay = (phone) => {
    if (!phone) return 'Unknown';
    
    // Remove all non-digit characters
    let cleaned = phone.replace(/\D/g, '');
    
    // Handle WhatsApp prefix (1119)
    if (cleaned.length === 15 && cleaned.startsWith('1119')) {
      cleaned = cleaned.substring(4);
    }
    
    // Extract last 10 digits if it's a valid Indian number
    if (cleaned.length >= 10) {
      const last10 = cleaned.slice(-10);
      // Format as +91 XXXXX XXXXX
      return `+91 ${last10.substring(0, 5)} ${last10.substring(5)}`;
    }
    
    // Fallback to adding + prefix
    return `+${cleaned}`;
  };

  useEffect(() => {
    fetchConversations();
    fetchUnreadCount();
    fetchWhatsAppStatus();
    
    // Auto-refresh every 10 seconds
    autoRefreshRef.current = setInterval(() => {
      fetchConversations(true); // Silent refresh
      fetchUnreadCount();
      fetchWhatsAppStatus();
      if (selectedConversation) {
        fetchConversationHistory(selectedConversation.sender_phone, true);
      }
    }, 10000);

    return () => {
      if (autoRefreshRef.current) {
        clearInterval(autoRefreshRef.current);
      }
    };
  }, [selectedConversation, searchQuery, unreadOnly]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchWhatsAppStatus = async () => {
    try {
      const res = await api.get('/whatsapp/instances/default/status');
      setWhatsappStatus(res.data);
    } catch (err) {
      console.error('Failed to fetch WhatsApp status:', err);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchConversations = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (unreadOnly) params.append('unreadOnly', 'true');
      
      const res = await api.get(`/whatsapp/conversations?${params}`);
      setConversations(res.data.conversations || []);
    } catch (err) {
      if (!silent) {
        console.error('Failed to fetch conversations:', err);
        toast.error('Failed to load conversations');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const res = await api.get('/whatsapp/conversations/unread/count');
      setUnreadCount({
        conversations: res.data.unreadConversations || 0,
        messages: res.data.unreadMessages || 0
      });
    } catch (err) {
      console.error('Failed to fetch unread count:', err);
    }
  };

  const fetchConversationHistory = async (phone, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get(`/whatsapp/conversations/${phone}`);
      setMessages(res.data.messages || []);
    } catch (err) {
      if (!silent) {
        console.error('Failed to fetch conversation history:', err);
        toast.error('Failed to load messages');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleSelectConversation = async (conversation) => {
    setSelectedConversation(conversation);
    await fetchConversationHistory(conversation.sender_phone);
    
    // Mark as read
    if (conversation.unread_count > 0) {
      try {
        await api.put(`/whatsapp/conversations/${conversation.sender_phone}/mark-read`);
        fetchConversations(true);
        fetchUnreadCount();
      } catch (err) {
        console.error('Failed to mark as read:', err);
      }
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyMessage.trim() || !selectedConversation) return;

    setSending(true);
    try {
      await api.post(`/whatsapp/conversations/${selectedConversation.sender_phone}/reply`, {
        message: replyMessage.trim()
      });
      
      setReplyMessage('');
      toast.success('Message sent!');
      
      // Refresh messages after a short delay to allow backend to process
      setTimeout(() => {
        fetchConversationHistory(selectedConversation.sender_phone, true);
        fetchConversations(true);
      }, 1000);
    } catch (err) {
      console.error('Failed to send message:', err);
      
      // Show helpful error message
      const errorData = err.response?.data;
      if (errorData?.needsConnection) {
        toast.error(
          errorData.message || 'WhatsApp not connected. Please go to Connection Status tab and connect WhatsApp first.',
          { duration: 6000 }
        );
      } else {
        toast.error(errorData?.message || 'Failed to send message. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const formatMessageTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const getStatusIcon = (status, direction) => {
    if (direction === 'incoming') return null;
    
    switch (status) {
      case 'sent':
        return <Check size={14} style={{ color: '#9e9a94' }} />;
      case 'delivered':
      case 'read':
        return <CheckCheck size={14} style={{ color: '#25D366' }} />;
      case 'failed':
        return <Circle size={14} style={{ color: '#ef4444' }} />;
      default:
        return <Clock size={14} style={{ color: '#9e9a94' }} />;
    }
  };

  // Styles
  const containerStyle = {
    display: 'grid',
    gridTemplateColumns: '400px 1fr',
    height: 'calc(100vh - 100px)',
    gap: 0,
    border: '1px solid #e6e0d8',
    background: '#fff',
    overflow: 'hidden'
  };

  const sidebarStyle = {
    borderRight: '1px solid #e6e0d8',
    display: 'flex',
    flexDirection: 'column',
    background: '#faf9f7'
  };

  const chatAreaStyle = {
    display: 'flex',
    flexDirection: 'column',
    background: '#fff'
  };

  const headerStyle = {
    padding: '20px',
    borderBottom: '1px solid #e6e0d8',
    background: '#faf9f7'
  };

  const conversationItemStyle = (isActive, hasUnread) => ({
    padding: '16px 20px',
    borderBottom: '1px solid #e6e0d8',
    cursor: 'pointer',
    background: isActive ? '#f5f0e8' : hasUnread ? '#fff' : '#faf9f7',
    transition: 'all 0.2s',
    position: 'relative',
    '&:hover': {
      background: '#f5f0e8'
    }
  });

  const messageStyle = (direction) => ({
    maxWidth: '70%',
    padding: '10px 14px',
    marginBottom: '12px',
    borderRadius: '8px',
    background: direction === 'outgoing' ? '#dcf8c6' : '#fff',
    alignSelf: direction === 'outgoing' ? 'flex-end' : 'flex-start',
    border: direction === 'incoming' ? '1px solid #e6e0d8' : 'none',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
  });

  if (loading && !selectedConversation) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <RefreshCw size={32} className="spin" style={{ color: '#c9a96e' }} />
        <p style={{ marginTop: 16, color: '#9e9a94' }}>Loading conversations...</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px', maxWidth: 1600, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <MessageSquare size={28} style={{ color: '#25D366' }} />
            <div>
              <h1 style={{ fontSize: 28, fontWeight: 600, color: '#1a1a18', margin: 0 }}>
                WhatsApp Live Chat
              </h1>
              <p style={{ color: '#9e9a94', fontSize: 14, margin: 0 }}>
                Manage customer conversations and replies
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* WhatsApp Connection Status */}
            {whatsappStatus && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 16px',
                background: whatsappStatus.status === 'connected' ? '#f0fdf4' : '#fef2f2',
                border: `1px solid ${whatsappStatus.status === 'connected' ? '#86efac' : '#fecaca'}`,
                borderRadius: 4
              }}>
                <div style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: whatsappStatus.status === 'connected' ? '#22c55e' : '#ef4444'
                }} />
                <span style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: whatsappStatus.status === 'connected' ? '#166534' : '#991b1b',
                  textTransform: 'capitalize'
                }}>
                  WhatsApp {whatsappStatus.status === 'connected' ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            )}
            {unreadCount.conversations > 0 && (
              <div style={{ 
                padding: '8px 16px', 
                background: '#ef4444', 
                color: '#fff', 
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 600
              }}>
                {unreadCount.conversations} Unread
              </div>
            )}
            <button
              onClick={() => {
                fetchConversations();
                fetchUnreadCount();
                fetchWhatsAppStatus();
                if (selectedConversation) {
                  fetchConversationHistory(selectedConversation.sender_phone);
                }
              }}
              style={{
                padding: '10px 16px',
                background: '#fff',
                border: '1px solid #e6e0d8',
                cursor: 'pointer',
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Chat Interface */}
      <div style={containerStyle}>
        {/* Sidebar - Conversations List */}
        <div style={sidebarStyle}>
          <div style={{ padding: '16px', borderBottom: '1px solid #e6e0d8', background: '#fff' }}>
            <div style={{ position: 'relative', marginBottom: 12 }}>
              <Search size={16} style={{ 
                position: 'absolute', 
                left: 12, 
                top: '50%', 
                transform: 'translateY(-50%)',
                color: '#9e9a94'
              }} />
              <input
                type="text"
                placeholder="Search conversations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px 10px 40px',
                  border: '1px solid #e6e0d8',
                  fontSize: 13,
                  outline: 'none',
                  fontFamily: 'inherit'
                }}
              />
            </div>
            <label style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: 8,
              fontSize: 12,
              color: '#5a5750',
              cursor: 'pointer'
            }}>
              <input
                type="checkbox"
                checked={unreadOnly}
                onChange={(e) => setUnreadOnly(e.target.checked)}
              />
              Show unread only
            </label>
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            {conversations.length === 0 ? (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#9e9a94' }}>
                <MessageSquare size={40} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
                <p style={{ fontSize: 13 }}>No conversations yet</p>
              </div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.sender_phone}
                  style={conversationItemStyle(
                    selectedConversation?.sender_phone === conv.sender_phone,
                    conv.unread_count > 0
                  )}
                  onClick={() => handleSelectConversation(conv)}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{
                      width: 48,
                      height: 48,
                      borderRadius: '50%',
                      background: '#c9a96e',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#fff',
                      fontWeight: 600,
                      flexShrink: 0
                    }}>
                      {conv.sender_name ? conv.sender_name[0].toUpperCase() : <User size={20} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <h3 style={{ 
                          fontSize: 14, 
                          fontWeight: 600, 
                          color: '#1a1a18', 
                          margin: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {conv.sender_name || 'Unknown'}
                        </h3>
                        <span style={{ fontSize: 11, color: '#9e9a94', flexShrink: 0 }}>
                          {formatTime(conv.last_message_time)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Phone size={12} style={{ color: '#9e9a94' }} />
                        <p style={{ fontSize: 12, color: '#9e9a94', margin: 0 }}>
                          {formatPhoneDisplay(conv.sender_phone)}
                        </p>
                      </div>
                      <p style={{ 
                        fontSize: 13, 
                        color: '#5a5750', 
                        margin: '6px 0 0 0',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontWeight: conv.unread_count > 0 ? 600 : 400
                      }}>
                        {conv.last_message_type === 'outgoing' ? 'You: ' : ''}
                        {conv.last_message || 'No messages'}
                      </p>
                      {conv.unread_count > 0 && (
                        <div style={{
                          display: 'inline-block',
                          marginTop: 6,
                          padding: '2px 8px',
                          background: '#25D366',
                          color: '#fff',
                          borderRadius: 10,
                          fontSize: 11,
                          fontWeight: 600
                        }}>
                          {conv.unread_count} new
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div style={chatAreaStyle}>
          {selectedConversation ? (
            <>
              {/* Chat Header */}
              <div style={headerStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button
                    onClick={() => setSelectedConversation(null)}
                    style={{
                      padding: 8,
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    <ArrowLeft size={20} style={{ color: '#5a5750' }} />
                  </button>
                  <div style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: '#c9a96e',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontWeight: 600
                  }}>
                    {selectedConversation.sender_name ? 
                      selectedConversation.sender_name[0].toUpperCase() : 
                      <User size={18} />
                    }
                  </div>
                  <div>
                    <h2 style={{ fontSize: 16, fontWeight: 600, color: '#1a1a18', margin: 0 }}>
                      {selectedConversation.sender_name || 'Unknown Customer'}
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Phone size={12} style={{ color: '#9e9a94' }} />
                      <p style={{ fontSize: 12, color: '#9e9a94', margin: 0 }}>
                        {formatPhoneDisplay(selectedConversation.sender_phone)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Messages Area */}
              <div style={{ 
                flex: 1, 
                overflowY: 'auto', 
                padding: '20px',
                background: '#f5f5f5',
                display: 'flex',
                flexDirection: 'column'
              }}>
                {messages.length === 0 ? (
                  <div style={{ 
                    textAlign: 'center', 
                    color: '#9e9a94',
                    padding: '60px 20px'
                  }}>
                    <MessageSquare size={48} style={{ margin: '0 auto 16px', opacity: 0.3 }} />
                    <p>No messages in this conversation yet</p>
                  </div>
                ) : (
                  <>
                    {messages.map((msg, idx) => (
                      <div key={idx} style={messageStyle(msg.direction)}>
                        <p style={{ 
                          fontSize: 14, 
                          color: '#1a1a18', 
                          margin: '0 0 6px 0',
                          wordBreak: 'break-word'
                        }}>
                          {msg.content}
                        </p>
                        <div style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          gap: 6,
                          justifyContent: 'flex-end'
                        }}>
                          <span style={{ fontSize: 11, color: '#9e9a94' }}>
                            {formatMessageTime(msg.timestamp)}
                          </span>
                          {getStatusIcon(msg.status, msg.direction)}
                        </div>
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {/* Reply Input */}
              <form onSubmit={handleSendReply} style={{ 
                borderTop: '1px solid #e6e0d8',
                padding: '16px',
                background: '#fff',
                display: 'flex',
                gap: 12,
                alignItems: 'flex-end'
              }}>
                {whatsappStatus?.status !== 'connected' ? (
                  <div style={{
                    flex: 1,
                    padding: '16px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 4,
                    textAlign: 'center'
                  }}>
                    <XCircle size={24} style={{ color: '#ef4444', margin: '0 auto 8px' }} />
                    <p style={{ fontSize: 14, color: '#991b1b', fontWeight: 600, margin: 0 }}>
                      WhatsApp is not connected
                    </p>
                    <p style={{ fontSize: 12, color: '#991b1b', margin: '4px 0 0 0' }}>
                      Go to Connection Status tab to connect WhatsApp before sending messages
                    </p>
                  </div>
                ) : (
                  <>
                    <textarea
                      value={replyMessage}
                      onChange={(e) => setReplyMessage(e.target.value)}
                      placeholder="Type your message..."
                      disabled={sending}
                      rows={3}
                      style={{
                        flex: 1,
                        padding: '12px',
                        border: '1px solid #e6e0d8',
                        fontSize: 14,
                        fontFamily: 'inherit',
                        resize: 'none',
                        outline: 'none'
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendReply(e);
                        }
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!replyMessage.trim() || sending}
                      style={{
                        padding: '12px 24px',
                        background: sending ? '#9e9a94' : '#25D366',
                        color: '#fff',
                        border: 'none',
                        cursor: sending ? 'not-allowed' : 'pointer',
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        opacity: !replyMessage.trim() ? 0.5 : 1
                      }}
                    >
                      {sending ? (
                        <>
                          <Loader size={16} className="spin" />
                          Sending...
                        </>
                      ) : (
                        <>
                          <Send size={16} />
                          Send
                        </>
                      )}
                    </button>
                  </>
                )}
              </form>
            </>
          ) : (
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              height: '100%',
              color: '#9e9a94',
              flexDirection: 'column',
              gap: 12
            }}>
              <MessageSquare size={64} style={{ opacity: 0.2 }} />
              <p style={{ fontSize: 16 }}>Select a conversation to start chatting</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
