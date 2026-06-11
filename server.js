const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

app.use(express.static(path.join(__dirname, 'public')));


const rooms = new Map();


function generateRoomId() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}


function getUserList(room) {
  return Object.values(room.users);
}

// Helper: broadcast user list to a room
function broadcastUserList(roomId, room) {
  io.to(roomId).emit('user list', getUserList(room));
}

// Helper: broadcast system message
function systemMessage(roomId, text) {
  io.to(roomId).emit('system message', text);
}

io.on('connection', (socket) => {
  let currentRoomId = null;
  let currentUsername = null;

  // Create a new room
  socket.on('create room', ({ username, password }, callback) => {
    if (!username || !password) {
      return callback({ success: false, error: 'Username and password required' });
    }
    username = username.trim().substring(0, 20);
    if (username === '') return callback({ success: false, error: 'Invalid username' });

    const roomId = generateRoomId();
    rooms.set(roomId, {
      password: password,
      users: { [socket.id]: username },
      messages: [],
      typingUsers: new Set()
    });
    currentRoomId = roomId;
    currentUsername = username;
    socket.join(roomId);

    callback({ success: true, roomId: roomId });
    systemMessage(roomId, `✨ ${username} created the room`);
    broadcastUserList(roomId, rooms.get(roomId));
  });

  // Join an existing room
  socket.on('join room', ({ username, roomId, password }, callback) => {
    if (!username || !roomId || !password) {
      return callback({ success: false, error: 'All fields required' });
    }
    username = username.trim().substring(0, 20);
    if (username === '') return callback({ success: false, error: 'Invalid username' });

    const room = rooms.get(roomId);
    if (!room) return callback({ success: false, error: 'Room not found' });
    if (room.password !== password) return callback({ success: false, error: 'Wrong password' });

    // Leave previous room if any
    if (currentRoomId) {
      const oldRoom = rooms.get(currentRoomId);
      if (oldRoom) {
        delete oldRoom.users[socket.id];
        oldRoom.typingUsers.delete(socket.id);
        socket.leave(currentRoomId);
        systemMessage(currentRoomId, `🔸 ${currentUsername} left`);
        broadcastUserList(currentRoomId, oldRoom);
        if (Object.keys(oldRoom.users).length === 0) {
          rooms.delete(currentRoomId); 
        }
      }
    }

    currentRoomId = roomId;
    currentUsername = username;
    room.users[socket.id] = username;
    socket.join(roomId);

    callback({ success: true, messages: room.messages, users: getUserList(room) });
    systemMessage(roomId, `🟢 ${username} joined`);
    broadcastUserList(roomId, room);
  });

  // Handle chat message
  socket.on('chat message', (text) => {
    if (!currentRoomId || !currentUsername) return;
    if (typeof text !== 'string') return;
    const clean = text.trim();
    if (clean === '') return;

    const room = rooms.get(currentRoomId);
    if (!room) return;

    const messageObj = {
      id: Date.now(),
      username: currentUsername,
      text: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    room.messages.push(messageObj);
    if (room.messages.length > 50) room.messages.shift();

    io.to(currentRoomId).emit('new message', messageObj);
  });

  // Typing indicator
  socket.on('typing', (isTyping) => {
    if (!currentRoomId || !currentUsername) return;
    const room = rooms.get(currentRoomId);
    if (!room) return;
    if (isTyping) {
      room.typingUsers.add(socket.id);
    } else {
      room.typingUsers.delete(socket.id);
    }
    const typingUsers = Array.from(room.typingUsers)
      .map(id => room.users[id])
      .filter(name => name && name !== currentUsername);
    io.to(currentRoomId).emit('user typing', typingUsers);
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    if (currentRoomId && currentUsername) {
      const room = rooms.get(currentRoomId);
      if (room) {
        delete room.users[socket.id];
        room.typingUsers.delete(socket.id);
        systemMessage(currentRoomId, `🔴 ${currentUsername} left`);
        broadcastUserList(currentRoomId, room);
        if (Object.keys(room.users).length === 0) {
          rooms.delete(currentRoomId);
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Chat server running on http://localhost:${PORT}`);
});