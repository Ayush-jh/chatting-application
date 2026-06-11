const socket = io();
let currentRoom = null;
let currentUsername = null;


const messagesDiv = document.getElementById('messagesContainer');
const usersListDiv = document.getElementById('usersList');
const typingDiv = document.getElementById('typingIndicator');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const roomIdSpan = document.getElementById('roomIdDisplay');
const createBtn = document.getElementById('createRoomBtn');
const joinBtn = document.getElementById('joinRoomBtn');
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modalTitle');
const modalUsername = document.getElementById('modalUsername');
const modalRoomId = document.getElementById('modalRoomId');
const modalPassword = document.getElementById('modalPassword');
const modalConfirm = document.getElementById('modalConfirm');
const modalCancel = document.getElementById('modalCancel');

let mode = 'create'; 

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function (m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

function addMessage(msg, isOwn) {
    const div = document.createElement('div');
    div.className = `message ${isOwn ? 'message-right' : 'message-left'}`;
    div.innerHTML = `
            <div class="sender-name">${escapeHtml(msg.username)}</div>
            <div class="bubble">${escapeHtml(msg.text)}</div>
            <div class="message-time">${escapeHtml(msg.timestamp)}</div>
        `;
    messagesDiv.appendChild(div);
    div.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

function addSystemMessage(text) {
    const sys = document.createElement('div');
    sys.className = 'system-message';
    sys.textContent = text;
    messagesDiv.appendChild(sys);
    sys.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

function updateUsers(users) {
    usersListDiv.innerHTML = '';
    if (!users || users.length === 0) {
        usersListDiv.innerHTML = '<span style="opacity:0.6">—</span>';
        return;
    }
    users.forEach(u => {
        const chip = document.createElement('span');
        chip.className = 'user-chip';
        chip.textContent = escapeHtml(u);
        usersListDiv.appendChild(chip);
    });
}

function renderHistory(messages) {
    messagesDiv.innerHTML = '';
    if (!messages || messages.length === 0) {
        addSystemMessage('💬 No messages yet — be the first!');
    } else {
        messages.forEach(msg => {
            addMessage(msg, msg.username === currentUsername);
        });
    }
}

function enableChat() {
    messageInput.disabled = false;
    sendBtn.disabled = false;
    messageInput.focus();
}

function disableChat() {
    messageInput.disabled = true;
    sendBtn.disabled = true;
}

// Modal handlers
function openModal(type) {
    mode = type;
    if (type === 'create') {
        modalTitle.innerText = '✨ Create a new server';
        modalRoomId.style.display = 'none';
        modalConfirm.innerText = 'Create';
    } else {
        modalTitle.innerText = '🔑 Join a server';
        modalRoomId.style.display = 'block';
        modalRoomId.placeholder = 'Room ID';
        modalConfirm.innerText = 'Join';
    }
    modalUsername.value = '';
    modalRoomId.value = '';
    modalPassword.value = '';
    modal.classList.remove('hidden');
}

modalCancel.onclick = () => modal.classList.add('hidden');

modalConfirm.onclick = () => {
    const username = modalUsername.value.trim();
    const password = modalPassword.value.trim();
    if (!username) return alert('Username required');
    if (!password) return alert('Password required');

    if (mode === 'create') {
        socket.emit('create room', { username, password }, (res) => {
            if (!res.success) return alert(res.error);
            currentRoom = res.roomId;
            currentUsername = username;
            roomIdSpan.innerText = `📡 room-Id: ${currentRoom}`;
            modal.classList.add('hidden');
            enableChat();
            addSystemMessage(`✅ Server created! Share ID: ${currentRoom} and password.`);
        });
    } else {
        const roomId = modalRoomId.value.trim().toUpperCase();
        if (!roomId) return alert('Room ID required');
        socket.emit('join room', { username, roomId, password }, (res) => {
            if (!res.success) return alert(res.error);
            currentRoom = roomId;
            currentUsername = username;
            roomIdSpan.innerText = `📡 room Id: ${currentRoom}`;
            modal.classList.add('hidden');
            renderHistory(res.messages);
            updateUsers(res.users);
            enableChat();
            addSystemMessage(`✅ Joined server ${currentRoom}`);
        });
    }
};

createBtn.onclick = () => openModal('create');
joinBtn.onclick = () => openModal('join');

// Socket events
socket.on('new message', (msg) => {
    if (currentRoom) addMessage(msg, msg.username === currentUsername);
});

socket.on('system message', (text) => {
    if (currentRoom) addSystemMessage(text);
});

socket.on('user list', (users) => {
    if (currentRoom) updateUsers(users);
});

socket.on('user typing', (typingUsernames) => {
    if (!currentRoom) return;
    if (typingUsernames.length === 0) {
        typingDiv.innerText = '';
    } else {
        const list = typingUsernames.join(', ');
        typingDiv.innerText = `${list} ${typingUsernames.length === 1 ? 'is' : 'are'} typing...`;
    }
});

// Typing indicator sending
let typingTimeout;
function emitTyping() {
    if (!currentRoom) return;
    socket.emit('typing', true);
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => socket.emit('typing', false), 1500);
}
function stopTyping() {
    clearTimeout(typingTimeout);
    socket.emit('typing', false);
}

messageInput.addEventListener('input', () => {
    if (messageInput.value.trim()) emitTyping();
    else stopTyping();
});

function sendMessage() {
    const text = messageInput.value.trim();
    if (!text || !currentRoom) return;
    socket.emit('chat message', text);
    messageInput.value = '';
    stopTyping();
    messageInput.focus();
}

sendBtn.onclick = sendMessage;
messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

// Dark mode
const themeToggle = document.getElementById('themeToggle');
function setTheme(theme) {
    if (theme === 'dark') {
        document.body.classList.add('dark');
        localStorage.setItem('chatTheme', 'dark');
        themeToggle.innerText = '☀️ Light';
    } else {
        document.body.classList.remove('dark');
        localStorage.setItem('chatTheme', 'light');
        themeToggle.innerText = '🌙 Dark';
    }
}
const saved = localStorage.getItem('chatTheme');
if (saved === 'dark') setTheme('dark');
else setTheme('light');
themeToggle.onclick = () => {
    const isDark = document.body.classList.contains('dark');
    setTheme(isDark ? 'light' : 'dark');
};

disableChat();