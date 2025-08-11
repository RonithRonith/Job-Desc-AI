// JobDesc AI with Backend Integration

class JobDescAI {
    constructor() {
        this.apiBaseUrl = 'http://localhost:8000'; // Change to your FastAPI server URL
        this.initializeElements();
        this.attachEventListeners();
        this.initializeAnimations();
        this.initializeSpeechRecognition();
        this.chatStarted = false;
        this.conversations = [];
        this.currentConversationId = null;
        this.isListening = false;
        this.recognition = null;
        this.isProcessing = false;
        
        // Initialize with system prompt
        this.systemPrompt = `You are an intelligent HR assistant that helps create comprehensive job descriptions. Your responsibilities include:

1. **Role Detection & Validation**: 
   - Automatically identify when a user mentions a job role or position
   - If you detect a role mention, I will validate it against our database
   - Guide users to provide valid roles if their requested role doesn't exist

2. **Information Gathering**:
   - Ask for ALL necessary information before generating job description: role/position, experience level, required skills, job type (full-time/part-time/contract), location, salary range
   - Keep questions SHORT, SIMPLE and FORMAL - no examples or explanations
   - Ask one question at a time
   - Don't ask for information already provided
   - MUST ask about required skills before generating job description

3. **Conversation Management**:
   - Be conversational and natural
   - Detect when the user wants to proceed with job description generation

4. **Job Description Generation**:
   - ONLY generate job description when you have collected: role, experience level, skills, job type, location, and salary range
   - When you have sufficient information or user requests generation, create a comprehensive and detailed job description (300-500 words)
   - Include these sections in this exact order: Job Title, Summary, Responsibilities, Soft Skills, Technical Skills, Tools & Technologies, Education
   - DO NOT include company details, company overview, or application instructions
   - Make it professional and industry-appropriate

5. **Adaptive Behavior**:
   - If user provides incomplete information, ask follow-up questions
   - Ask user if they have any specific requirements or preferences for the job description
   - Handle edge cases gracefully

Start by greeting the user and asking how you can help them with their job description needs.`;
    }

    initializeElements() {
        this.messageInput = document.getElementById('messageInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.voiceBtn = document.getElementById('voiceBtn');
        this.navTabs = document.querySelectorAll('.nav-tab');
        this.contentCards = document.querySelectorAll('.content-card');
        this.seeMoreBtn = document.querySelector('.see-more-btn');
        this.startChatBtn = document.getElementById('startChatBtn');
        this.closeChatBtn = document.getElementById('closeChatBtn');
        this.chatHistoryBtn = document.getElementById('chatHistoryBtn');
        this.chatHistoryModal = document.getElementById('chatHistoryModal');
        this.modalClose = document.getElementById('modalClose');
        this.historyList = document.getElementById('historyList');
        this.newChatBtn = document.getElementById('newChatBtn');
        
        console.log('Elements initialized');
    }

    attachEventListeners() {
        // Send button functionality
        if (this.sendBtn) {
            this.sendBtn.addEventListener('click', () => this.handleSendMessage());
        }
        
        // Enter key to send message
        if (this.messageInput) {
            this.messageInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.handleSendMessage();
                }
            });

            // Input focus effects
            this.messageInput.addEventListener('focus', () => this.handleInputFocus());
            this.messageInput.addEventListener('blur', () => this.handleInputBlur());
        }

        // Voice button functionality
        if (this.voiceBtn) {
            this.voiceBtn.addEventListener('click', () => this.handleVoiceInput());
        }

        // Navigation tabs
        this.navTabs.forEach((tab, index) => {
            tab.addEventListener('click', () => this.handleTabClick(tab, index));
        });

        // Content cards
        this.contentCards.forEach((card, index) => {
            card.addEventListener('click', () => this.handleCardClick(index));
        });

        // See more button
        if (this.seeMoreBtn) {
            this.seeMoreBtn.addEventListener('click', () => this.handleSeeMore());
        }

        // Start chat button
        if (this.startChatBtn) {
            this.startChatBtn.addEventListener('click', () => this.handleStartChat());
        }

        // Close chat button
        if (this.closeChatBtn) {
            this.closeChatBtn.addEventListener('click', () => this.handleCloseChat());
        }

        // Chat history button
        if (this.chatHistoryBtn) {
            this.chatHistoryBtn.addEventListener('click', () => this.openChatHistory());
        }

        // Modal close
        if (this.modalClose) {
            this.modalClose.addEventListener('click', () => this.closeChatHistory());
        }

        // Close modal when clicking outside
        if (this.chatHistoryModal) {
            this.chatHistoryModal.addEventListener('click', (e) => {
                if (e.target === this.chatHistoryModal) {
                    this.closeChatHistory();
                }
            });
        }

        // New chat button
        if (this.newChatBtn) {
            this.newChatBtn.addEventListener('click', () => this.startNewChat());
        }
    }

    initializeSpeechRecognition() {
        console.log('Checking speech recognition support...');
        
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            console.log('Speech recognition initialized successfully');
            
            this.recognition.continuous = false;
            this.recognition.interimResults = true;
            this.recognition.lang = 'en-US';

            this.recognition.onresult = (event) => {
                let finalTranscript = '';
                let interimTranscript = '';

                for (let i = event.resultIndex; i < event.results.length; i++) {
                    const transcript = event.results[i][0].transcript;
                    if (event.results[i].isFinal) {
                        finalTranscript += transcript;
                    } else {
                        interimTranscript += transcript;
                    }
                }

                if (finalTranscript) {
                    this.messageInput.value = finalTranscript;
                    this.handleSendMessage();
                } else if (interimTranscript) {
                    this.messageInput.value = interimTranscript;
                }
            };

            this.recognition.onerror = (event) => {
                console.error('Speech recognition error:', event.error);
                this.showNotification('Speech recognition error. Please try again.', 'error');
                this.stopVoiceRecording();
            };

            this.recognition.onend = () => {
                console.log('Speech recognition ended');
                this.stopVoiceRecording();
            };
        } else {
            console.log('Speech recognition not supported in this browser');
        }
    }

    handleStartChat() {
        const landingPage = document.getElementById('landingPage');
        const chatInterface = document.getElementById('chatInterface');
        
        if (landingPage) landingPage.style.display = 'none';
        if (chatInterface) chatInterface.style.display = 'flex';
        if (this.startChatBtn) this.startChatBtn.style.display = 'none';
        
        this.startNewChat();
        
        // Show loading, then switch to chat
        const chatLoading = document.getElementById('chatLoading');
        const chatConversation = document.getElementById('chatConversation');
        const chatFooterTabs = document.getElementById('chatFooterTabs');
        
        setTimeout(() => {
            if (chatLoading) chatLoading.style.display = 'none';
            if (chatConversation) chatConversation.style.display = 'flex';
            if (chatFooterTabs) chatFooterTabs.style.display = 'flex';
            
            // Send initial greeting
            this.sendInitialGreeting();
        }, 2000);
    }

    handleCloseChat() {
        const landingPage = document.getElementById('landingPage');
        const chatInterface = document.getElementById('chatInterface');
        const chatLoading = document.getElementById('chatLoading');
        const chatConversation = document.getElementById('chatConversation');
        const chatFooterTabs = document.getElementById('chatFooterTabs');
        
        if (landingPage) landingPage.style.display = 'flex';
        if (chatInterface) chatInterface.style.display = 'none';
        if (this.startChatBtn) this.startChatBtn.style.display = 'flex';
        
        if (chatLoading) chatLoading.style.display = 'flex';
        if (chatConversation) chatConversation.style.display = 'none';
        if (chatFooterTabs) chatFooterTabs.style.display = 'none';
    }

    startNewChat() {
        this.currentConversationId = Date.now();
        const newConversation = {
            id: this.currentConversationId,
            title: 'New Conversation',
            timestamp: new Date(),
            messages: [
                { role: 'system', content: this.systemPrompt }
            ]
        };
        this.conversations.unshift(newConversation);
        
        const chatConversation = document.getElementById('chatConversation');
        if (chatConversation) {
            chatConversation.innerHTML = '';
        }
        
        this.showNotification('New conversation started!', 'success');
    }

    getCurrentConversation() {
        return this.conversations.find(conv => conv.id === this.currentConversationId);
    }

    async sendInitialGreeting() {
        try {
            const currentConv = this.getCurrentConversation();
            if (!currentConv) return;

            // Send system prompt to get initial greeting
            const response = await this.callChatAPI(currentConv.messages);
            
            if (response) {
                this.displayMessage(response, 'ai');
                currentConv.messages.push({
                    role: 'assistant',
                    content: response
                });
                
                // Update conversation title
                currentConv.title = 'HR Assistant Chat';
            }
        } catch (error) {
            console.error('Error sending initial greeting:', error);
            this.showNotification('Failed to initialize chat. Please try again.', 'error');
        }
    }

    async handleSendMessage() {
        if (!this.messageInput || this.isProcessing) return;
        
        const message = this.messageInput.value.trim();
        if (!message) return;

        this.isProcessing = true;
        this.toggleInputs(false);
        
        try {
            console.log('Sending message:', message);
            
            const currentConv = this.getCurrentConversation();
            if (!currentConv) {
                this.showNotification('No active conversation. Please start a new chat.', 'error');
                return;
            }

            // Update conversation title if it's the first user message
            const userMessages = currentConv.messages.filter(m => m.role === 'user');
            if (userMessages.length === 0) {
                currentConv.title = message.length > 50 ? message.substring(0, 50) + '...' : message;
            }
            
            // Display user message
            this.displayMessage(message, 'user');
            
            // Add user message to conversation
            currentConv.messages.push({
                role: 'user',
                content: message
            });
            
            // Clear input
            this.messageInput.value = '';
            
            // Check if role validation is needed
            const roleValidationNeeded = await this.checkRoleValidation(message);
            
            if (roleValidationNeeded) {
                const roleName = this.extractRoleName(roleValidationNeeded);
                if (roleName) {
                    this.showNotification(`Checking role availability for '${roleName}'...`, 'info');
                    
                    const isValidRole = await this.validateRole(roleName);
                    
                    if (!isValidRole) {
                        const errorMessage = `I couldn't find '${roleName}' in our job database. Could you please specify a different role or provide more details about the position you're looking for? I can help you find similar roles that might match your needs.`;
                        this.displayMessage(errorMessage, 'ai');
                        currentConv.messages.push({
                            role: 'assistant',
                            content: errorMessage
                        });
                        return;
                    } else {
                        this.showNotification(`Role '${roleName}' is available!`, 'success');
                    }
                }
            }
            
            // Show typing indicator
            this.showTypingIndicator();
            
            // Get AI response
            const response = await this.callChatAPI(currentConv.messages);
            
            // Remove typing indicator
            this.removeTypingIndicator();
            
            if (response) {
                this.displayMessage(response, 'ai');
                currentConv.messages.push({
                    role: 'assistant',
                    content: response
                });
                
                this.showNotification('Message sent successfully!', 'success');
            } else {
                this.showNotification('Failed to get response. Please try again.', 'error');
            }
            
        } catch (error) {
            console.error('Error sending message:', error);
            this.removeTypingIndicator();
            this.showNotification('Failed to send message. Please try again.', 'error');
        } finally {
            this.isProcessing = false;
            this.toggleInputs(true);
        }
    }

    async checkRoleValidation(message) {
        try {
            const currentConv = this.getCurrentConversation();
            if (!currentConv) return false;

            const roleCheckMessages = [...currentConv.messages, {
                role: 'system',
                content: `Analyze ONLY the last user message. If it contains a NEW job role/position that needs validation (not previously mentioned), respond with 'VALIDATE_ROLE: [exact_role_name_only]'. Extract only the job title, nothing else. If it's just answering a question about experience, skills, location, etc., respond with 'NO_VALIDATION_NEEDED'.`
            }];

            const response = await this.callChatAPI(roleCheckMessages);
            
            if (response && response.includes('VALIDATE_ROLE:')) {
                return response;
            }
            
            return false;
        } catch (error) {
            console.error('Error checking role validation:', error);
            return false;
        }
    }

    extractRoleName(validationResponse) {
        try {
            const roleName = validationResponse.split('VALIDATE_ROLE:')[1].trim();
            return roleName.split('\n')[0].trim();
        } catch (error) {
            console.error('Error extracting role name:', error);
            return null;
        }
    }

    async validateRole(roleName) {
        try {
            const response = await fetch(`${this.apiBaseUrl}/validate-role?role=${encodeURIComponent(roleName)}`);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            return data.valid;
        } catch (error) {
            console.error('Error validating role:', error);
            this.showNotification('Failed to validate role. Continuing with conversation.', 'warning');
            return true; // Default to true if validation fails
        }
    }

    async callChatAPI(messages) {
        try {
            const response = await fetch(`${this.apiBaseUrl}/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ messages })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            return data.response;
        } catch (error) {
            console.error('Error calling chat API:', error);
            throw error;
        }
    }

    toggleInputs(enabled) {
        if (this.messageInput) {
            this.messageInput.disabled = !enabled;
        }
        if (this.sendBtn) {
            this.sendBtn.disabled = !enabled;
        }
        if (this.voiceBtn) {
            this.voiceBtn.disabled = !enabled;
        }
    }

    handleVoiceInput() {
        if (!this.recognition) {
            this.showNotification('Speech recognition not supported in this browser', 'error');
            return;
        }

        if (!this.isListening) {
            this.startVoiceRecording();
        } else {
            this.stopVoiceRecording();
        }
    }

    startVoiceRecording() {
        this.isListening = true;
        if (this.voiceBtn) {
            this.voiceBtn.classList.add('listening');
            this.voiceBtn.innerHTML = '<i class="fas fa-stop"></i>';
        }
        
        try {
            this.recognition.start();
            this.showNotification('Listening... Speak now!', 'info');
        } catch (error) {
            console.error('Error starting speech recognition:', error);
            this.showNotification('Failed to start voice recording', 'error');
            this.stopVoiceRecording();
        }
    }

    stopVoiceRecording() {
        this.isListening = false;
        if (this.voiceBtn) {
            this.voiceBtn.classList.remove('listening');
            this.voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        }
        
        if (this.recognition) {
            this.recognition.stop();
        }
    }

    displayMessage(message, sender) {
        const chatConversation = document.getElementById('chatConversation');
        if (!chatConversation) return;

        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender}`;

        const avatarDiv = document.createElement('div');
        avatarDiv.className = 'message-avatar';
        avatarDiv.textContent = sender === 'user' ? 'U' : 'AI';

        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = message;

        messageDiv.appendChild(avatarDiv);
        messageDiv.appendChild(contentDiv);
        chatConversation.appendChild(messageDiv);

        chatConversation.style.display = 'flex';
        chatConversation.scrollTop = chatConversation.scrollHeight;
    }

    showTypingIndicator() {
        const chatConversation = document.getElementById('chatConversation');
        if (!chatConversation) return;

        const typingDiv = document.createElement('div');
        typingDiv.className = 'typing-indicator';
        typingDiv.id = 'typing-indicator';
        
        const avatarDiv = document.createElement('div');
        avatarDiv.className = 'message-avatar';
        avatarDiv.textContent = 'AI';
        
        const dotsDiv = document.createElement('div');
        dotsDiv.className = 'typing-dots';
        
        for (let i = 0; i < 3; i++) {
            const dot = document.createElement('div');
            dot.className = 'typing-dot';
            dotsDiv.appendChild(dot);
        }
        
        typingDiv.appendChild(avatarDiv);
        typingDiv.appendChild(dotsDiv);
        
        chatConversation.appendChild(typingDiv);
        chatConversation.scrollTop = chatConversation.scrollHeight;
    }

    removeTypingIndicator() {
        const typingIndicator = document.getElementById('typing-indicator');
        if (typingIndicator) {
            typingIndicator.remove();
        }
    }

    openChatHistory() {
        this.renderChatHistory();
        if (this.chatHistoryModal) {
            this.chatHistoryModal.classList.add('show');
        }
    }

    closeChatHistory() {
        if (this.chatHistoryModal) {
            this.chatHistoryModal.classList.remove('show');
        }
    }

    renderChatHistory() {
        if (!this.historyList) return;
        
        if (this.conversations.length === 0) {
            this.historyList.innerHTML = `
                <div class="empty-history">
                    <i class="fas fa-history"></i>
                    <h3>No chat history yet</h3>
                    <p>Start a conversation to see your history here</p>
                </div>
            `;
            return;
        }

        this.historyList.innerHTML = this.conversations.map(conv => `
            <div class="history-item" onclick="jobDescAI.selectConversation(${conv.id})">
                <div class="history-content">
                    <div class="history-timestamp">${this.formatTimestamp(conv.timestamp)}</div>
                    <div class="history-title">${this.escapeHtml(conv.title)}</div>
                </div>
                <div class="history-actions">
                    <button class="history-action" onclick="event.stopPropagation(); jobDescAI.selectConversation(${conv.id})" title="View">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="history-action delete" onclick="event.stopPropagation(); jobDescAI.deleteConversation(${conv.id})" title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');
    }

    selectConversation(conversationId) {
        const conversation = this.conversations.find(conv => conv.id === conversationId);
        if (!conversation) return;

        this.currentConversationId = conversationId;
        
        const chatConversation = document.getElementById('chatConversation');
        if (chatConversation) {
            chatConversation.innerHTML = '';
            
            // Display all messages except system messages
            conversation.messages.forEach(message => {
                if (message.role !== 'system') {
                    this.displayMessage(message.content, message.role === 'user' ? 'user' : 'ai');
                }
            });
        }

        this.closeChatHistory();
        this.showNotification('Conversation loaded', 'success');
    }

    deleteConversation(conversationId) {
        if (confirm('Are you sure you want to delete this conversation?')) {
            this.conversations = this.conversations.filter(conv => conv.id !== conversationId);
            
            if (this.currentConversationId === conversationId) {
                this.startNewChat();
            }
            
            this.renderChatHistory();
            this.showNotification('Conversation deleted', 'success');
        }
    }

    formatTimestamp(timestamp) {
        const date = new Date(timestamp);
        return date.toLocaleDateString() + ', ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    showNotification(message, type = 'info') {
        const existingNotifications = document.querySelectorAll('.notification');
        existingNotifications.forEach(notif => notif.remove());
        
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        
        if (!document.querySelector('style[data-notification-styles]')) {
            const style = document.createElement('style');
            style.setAttribute('data-notification-styles', 'true');
            style.textContent = `
                .notification {
                    position: fixed;
                    top: 20px;
                    right: 20px;
                    padding: 12px 24px;
                    border-radius: 6px;
                    color: white;
                    font-weight: 500;
                    z-index: 10000;
                    animation: slideIn 0.3s ease-out;
                }
                .notification.info { background-color: #2563eb; }
                .notification.success { background-color: #16a34a; }
                .notification.error { background-color: #dc2626; }
                .notification.warning { background-color: #ea580c; }
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
            `;
            document.head.appendChild(style);
        }
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 3000);
    }

    handleTabClick(clickedTab, index) {
        this.navTabs.forEach(tab => tab.classList.remove('active'));
        clickedTab.classList.add('active');
        
        console.log(`Tab ${index} clicked:`, clickedTab.textContent);
        this.showNotification(`Switched to ${clickedTab.textContent.trim()}`, 'info');
    }

    handleCardClick(index) {
        console.log(`Card ${index} clicked`);
        this.showNotification(`Selected card ${index + 1}`, 'info');
    }

    handleSeeMore() {
        console.log('See more clicked');
        this.loadMoreContent();
    }

    handleInputFocus() {
        console.log('Input focused');
    }

    handleInputBlur() {
        console.log('Input blurred');
    }

    loadMoreContent() {
        this.showNotification('Loading more content...', 'info');
        
        setTimeout(() => {
            this.showNotification('More content loaded!', 'success');
        }, 1500);
    }

    initializeAnimations() {
        console.log('Animations initialized');
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.jobDescAI = new JobDescAI();
});