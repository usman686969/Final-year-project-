/**
 * Real-time push (socket.io).
 *
 * Every signed-in browser tab opens one socket, authenticated with the same
 * JWT the REST API uses, and joins a private room "user:<id>". The server
 * pushes to that room whenever something happens for that user:
 *   - "notification:new"  a new bell notification
 *   - "message:new"       a new chat message in one of their threads
 *
 * If socket.io is unavailable (e.g. a proxy that blocks websockets) the
 * frontend still falls back to its slower polling, so nothing breaks.
 */
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const User = require("../models/User");

let io = null;

const room = (userId) => `user:${String(userId)}`;

const initRealtime = (httpServer, corsOrigin) => {
  io = new Server(httpServer, {
    cors: { origin: corsOrigin },
  });

  // Authenticate the handshake with the API's JWT.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("unauthorized"));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("_id isActive emailVerified");
      if (!user || !user.isActive || user.emailVerified === false) return next(new Error("unauthorized"));
      socket.data.userId = String(user._id);
      return next();
    } catch (err) {
      return next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(room(socket.data.userId));
  });

  return io;
};

// Push an event to every open tab of one user. A no-op before init (e.g. in
// the seed script), so callers never need to check.
const emitToUser = (userId, event, payload) => {
  if (io && userId) io.to(room(userId)).emit(event, payload);
};

// Signs a user out of real-time immediately (deactivated / deleted account).
const disconnectUser = (userId) => {
  if (io && userId) io.in(room(userId)).disconnectSockets(true);
};

module.exports = { initRealtime, emitToUser, disconnectUser };
