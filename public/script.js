(() => {
    'use strict';

    // ============================================================
    // Socket.IO
    // ============================================================

    const socket = io();

    // ============================================================
    // Application State
    // ============================================================

    const state = {
        roomId: null,
        username: null,
        mode: 'create',
        typingTimeout: null
    };

    // ============================================================
    // DOM Elements
    // ============================================================

    const elements = {
        messages: document.getElementById('messagesContainer'),
        usersList: document.getElementById('usersList'),
        typingIndicator: document.getElementById('typingIndicator'),
        messageInput: document.getElementById('messageInput'),
        sendButton: document.getElementById('sendBtn'),
        roomDisplay: document.getElementById('roomIdDisplay'),

        createButton: document.getElementById('createRoomBtn'),
        joinButton: document.getElementById('joinRoomBtn'),

        modal: document.getElementById('modal'),
        modalTitle: document.getElementById('modalTitle'),
        modalUsername: document.getElementById('modalUsername'),
        modalRoomId: document.getElementById('modalRoomId'),
        modalPassword: document.getElementById('modalPassword'),
        modalConfirm: document.getElementById('modalConfirm'),
        modalCancel: document.getElementById('modalCancel'),

        themeToggle: document.getElementById('themeToggle')
    };

    // ============================================================
    // Configuration
    // ============================================================

    const CONFIG = {
        typingDelay: 1500,
        storageKey: 'chatTheme',
        themes: {
            DARK: 'dark',
            LIGHT: 'light'
        }
    };

    // ============================================================
    // Utility Functions
    // ============================================================

    function escapeHtml(value = '') {
        return String(value).replace(/[&<>"']/g, character => {
            const entities = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#039;'
            };

            return entities[character];
        });
    }

    function getInputValue(input) {
        return input.value.trim();
    }

    function clearInputs() {
        elements.modalUsername.value = '';
        elements.modalRoomId.value = '';
        elements.modalPassword.value = '';
    }

    function showError(message) {
        window.alert(message);
    }

    // ============================================================
    // Chat State
    // ============================================================

    function setRoom(roomId, username) {
        state.roomId = roomId;
        state.username = username;

        elements.roomDisplay.textContent = `📡 Room ID: ${roomId}`;
    }

    function hasActiveRoom() {
        return Boolean(state.roomId);
    }

    // ============================================================
    // Chat UI
    // ============================================================

    function enableChat() {
        elements.messageInput.disabled = false;
        elements.sendButton.disabled = false;
        elements.messageInput.focus();
    }

    function disableChat() {
        elements.messageInput.disabled = true;
        elements.sendButton.disabled = true;
    }

    function scrollToBottom(element) {
        element.scrollIntoView({
            behavior: 'smooth',
            block: 'end'
        });
    }

    function addMessage(message) {
        const isOwnMessage = message.username === state.username;

        const messageElement = document.createElement('div');

        messageElement.className = [
            'message',
            isOwnMessage ? 'message-right' : 'message-left'
        ].join(' ');

        messageElement.innerHTML = `
            <div class="sender-name">
                ${escapeHtml(message.username)}
            </div>

            <div class="bubble">
                ${escapeHtml(message.text)}
            </div>

            <div class="message-time">
                ${escapeHtml(message.timestamp)}
            </div>
        `;

        elements.messages.appendChild(messageElement);
        scrollToBottom(messageElement);
    }

    function addSystemMessage(message) {
        const systemElement = document.createElement('div');

        systemElement.className = 'system-message';
        systemElement.textContent = message;

        elements.messages.appendChild(systemElement);
        scrollToBottom(systemElement);
    }

    function renderHistory(messages = []) {
        elements.messages.replaceChildren();

        if (messages.length === 0) {
            addSystemMessage('💬 No messages yet — be the first!');
            return;
        }

        messages.forEach(addMessage);
    }

    // ============================================================
    // Users
    // ============================================================

    function updateUsers(users = []) {
        elements.usersList.replaceChildren();

        if (users.length === 0) {
            const emptyState = document.createElement('span');

            emptyState.textContent = '—';
            emptyState.style.opacity = '0.6';

            elements.usersList.appendChild(emptyState);
            return;
        }

        users.forEach(username => {
            const userChip = document.createElement('span');

            userChip.className = 'user-chip';
            userChip.textContent = username;

            elements.usersList.appendChild(userChip);
        });
    }

    // ============================================================
    // Modal
    // ============================================================

    function openModal(mode) {
        state.mode = mode;

        const isCreateMode = mode === 'create';

        elements.modalTitle.textContent = isCreateMode
            ? '✨ Create a new server'
            : '🔑 Join a server';

        elements.modalRoomId.style.display = isCreateMode
            ? 'none'
            : 'block';

        elements.modalConfirm.textContent = isCreateMode
            ? 'Create'
            : 'Join';

        clearInputs();

        elements.modal.classList.remove('hidden');
        elements.modalUsername.focus();
    }

    function closeModal() {
        elements.modal.classList.add('hidden');
        clearInputs();
    }

    // ============================================================
    // Room Creation
    // ============================================================

    function createRoom() {
        const username = getInputValue(elements.modalUsername);
        const password = getInputValue(elements.modalPassword);

        if (!username) {
            showError('Username is required.');
            return;
        }

        if (!password) {
            showError('Password is required.');
            return;
        }

        elements.modalConfirm.disabled = true;

        socket.emit(
            'create room',
            {
                username,
                password
            },
            response => {
                elements.modalConfirm.disabled = false;

                if (!response?.success) {
                    showError(response?.error || 'Unable to create room.');
                    return;
                }

                setRoom(response.roomId, username);
                closeModal();
                enableChat();

                addSystemMessage(
                    `✅ Server created! Share ID: ${response.roomId} and password.`
                );
            }
        );
    }

    // ============================================================
    // Room Joining
    // ============================================================

    function joinRoom() {
        const username = getInputValue(elements.modalUsername);
        const roomId = getInputValue(elements.modalRoomId).toUpperCase();
        const password = getInputValue(elements.modalPassword);

        if (!username) {
            showError('Username is required.');
            return;
        }

        if (!roomId) {
            showError('Room ID is required.');
            return;
        }

        if (!password) {
            showError('Password is required.');
            return;
        }

        elements.modalConfirm.disabled = true;

        socket.emit(
            'join room',
            {
                username,
                roomId,
                password
            },
            response => {
                elements.modalConfirm.disabled = false;

                if (!response?.success) {
                    showError(response?.error || 'Unable to join room.');
                    return;
                }

                setRoom(roomId, username);

                closeModal();

                renderHistory(response.messages);
                updateUsers(response.users);

                enableChat();

                addSystemMessage(
                    `✅ Joined server ${roomId}`
                );
            }
        );
    }

    // ============================================================
    // Room Actions
    // ============================================================

    function handleModalConfirm() {
        if (state.mode === 'create') {
            createRoom();
        } else {
            joinRoom();
        }
    }

    // ============================================================
    // Messaging
    // ============================================================

    function sendMessage() {
        const text = getInputValue(elements.messageInput);

        if (!text || !hasActiveRoom()) {
            return;
        }

        socket.emit('chat message', text);

        elements.messageInput.value = '';

        stopTyping();

        elements.messageInput.focus();
    }

    // ============================================================
    // Typing Indicator
    // ============================================================

    function emitTyping() {
        if (!hasActiveRoom()) {
            return;
        }

        socket.emit('typing', true);

        clearTimeout(state.typingTimeout);

        state.typingTimeout = setTimeout(() => {
            socket.emit('typing', false);
        }, CONFIG.typingDelay);
    }

    function stopTyping() {
        clearTimeout(state.typingTimeout);

        if (hasActiveRoom()) {
            socket.emit('typing', false);
        }
    }

    function updateTypingIndicator(usernames = []) {
        if (usernames.length === 0) {
            elements.typingIndicator.textContent = '';
            return;
        }

        const users = usernames.join(', ');
        const verb = usernames.length === 1 ? 'is' : 'are';

        elements.typingIndicator.textContent =
            `${users} ${verb} typing...`;
    }

    // ============================================================
    // Theme
    // ============================================================

    function setTheme(theme) {
        const isDark = theme === CONFIG.themes.DARK;

        document.body.classList.toggle('dark', isDark);

        localStorage.setItem(
            CONFIG.storageKey,
            isDark
                ? CONFIG.themes.DARK
                : CONFIG.themes.LIGHT
        );

        elements.themeToggle.textContent = isDark
            ? '☀️ Light'
            : '🌙 Dark';
    }

    function initializeTheme() {
        const savedTheme = localStorage.getItem(CONFIG.storageKey);

        setTheme(
            savedTheme === CONFIG.themes.DARK
                ? CONFIG.themes.DARK
                : CONFIG.themes.LIGHT
        );
    }

    function toggleTheme() {
        const isDark = document.body.classList.contains('dark');

        setTheme(
            isDark
                ? CONFIG.themes.LIGHT
                : CONFIG.themes.DARK
        );
    }

    // ============================================================
    // Socket.IO Events
    // ============================================================

    function initializeSocketEvents() {
        socket.on('new message', message => {
            if (!hasActiveRoom()) {
                return;
            }

            addMessage(message);
        });

        socket.on('system message', message => {
            if (!hasActiveRoom()) {
                return;
            }

            addSystemMessage(message);
        });

        socket.on('user list', users => {
            if (!hasActiveRoom()) {
                return;
            }

            updateUsers(users);
        });

        socket.on('user typing', usernames => {
            if (!hasActiveRoom()) {
                return;
            }

            updateTypingIndicator(usernames);
        });

        socket.on('connect', () => {
            console.log('Connected to server:', socket.id);
        });

        socket.on('disconnect', reason => {
            console.warn('Disconnected from server:', reason);
        });

        socket.on('connect_error', error => {
            console.error('Socket connection error:', error);
        });
    }

    // ============================================================
    // Event Listeners
    // ============================================================

    function initializeEventListeners() {
        elements.createButton.addEventListener(
            'click',
            () => openModal('create')
        );

        elements.joinButton.addEventListener(
            'click',
            () => openModal('join')
        );

        elements.modalCancel.addEventListener(
            'click',
            closeModal
        );

        elements.modalConfirm.addEventListener(
            'click',
            handleModalConfirm
        );

        elements.sendButton.addEventListener(
            'click',
            sendMessage
        );

        elements.messageInput.addEventListener(
            'input',
            () => {
                if (getInputValue(elements.messageInput)) {
                    emitTyping();
                } else {
                    stopTyping();
                }
            }
        );

        elements.messageInput.addEventListener(
            'keydown',
            event => {
                if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                }
            }
        );

        elements.themeToggle.addEventListener(
            'click',
            toggleTheme
        );

        elements.modal.addEventListener(
            'click',
            event => {
                if (event.target === elements.modal) {
                    closeModal();
                }
            }
        );
    }

    // ============================================================
    // Application Initialization
    // ============================================================

    function initializeApp() {
        initializeTheme();
        initializeSocketEvents();
        initializeEventListeners();

        disableChat();
    }

    initializeApp();

})();
