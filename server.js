const express = require('express');
const http = require('http');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { Server } = require('socket.io');

const { connectDB, getLastConnectionError } = require('./src/config/db');
const { errorHandler } = require('./src/middleware/errorMiddleware');
const { socketHandler } = require('./src/sockets/socketHandler');

const likeController = require('./src/controllers/likeController');
const messageController = require('./src/controllers/messageController');
const profileController = require('./src/controllers/profileController');
const adminController = require('./src/controllers/adminController');

// Load environment variables
dotenv.config();

// Connect to Database
connectDB();

const app = express();
const server = http.createServer(app);

// Socket.io configuration
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT']
  }
});

// Pass IO instance to controllers that need it
likeController.setIO(io);
messageController.setIO(io);
profileController.setIO(io);
adminController.setIO(io);

// Initialize Socket Handler
socketHandler(io);

// Security Middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));
app.use(cors({
  origin: '*',
  credentials: true
}));

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5000, // Increased for development to prevent "Cannot reach server" issues during testing
});
app.use(limiter);

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Custom request logger per user requirements
app.use((req, res, next) => {
  console.log(`[API Request Received] ${req.method} ${req.originalUrl}`);
  next();
});

// Body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static folder for uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Middleware to check database connection status
const mongoose = require('mongoose');
app.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    const error = getLastConnectionError();
    return res.status(500).json({
      success: false,
      message: `Database connection is not established. Status: ${mongoose.connection.readyState}`,
      error: error ? error.message : 'Unknown connection error'
    });
  }
  next();
});

// Routes
app.get(['/health', '/api/health'], (req, res) => {
  res.status(200).json({ status: 'ok' });
});
app.get('/', (req, res) => {
  res.status(200).json({ status: 'ok', message: 'DatingApp API Server is running' });
});
app.get(['/api', '/api/'], (req, res) => {
  res.status(200).json({ status: 'ok', message: 'DatingApp API Base Endpoint' });
});
app.use('/api/auth', require('./src/routes/authRoutes'));
app.use('/api/users', require('./src/routes/userRoutes'));
app.use('/api/profile', require('./src/routes/profileRoutes'));
app.use('/api/likes', require('./src/routes/likeRoutes'));
app.use('/api/chats', require('./src/routes/chatRoutes'));
app.use('/api/messages', require('./src/routes/messageRoutes'));
app.use('/api/notifications', require('./src/routes/notificationRoutes'));
app.use('/api/settings', require('./src/routes/settingsRoutes'));
app.use('/api/verification', require('./src/routes/verificationRoutes'));
app.use('/api/payments', require('./src/routes/paymentRoutes'));
app.use('/api/live', require('./src/routes/liveRoutes'));
app.use('/api/admin', require('./src/routes/adminRoutes'));
app.use('/api/banner', require('./src/routes/bannerRoutes'));

// Error handling middleware (must be after routes)
app.use(errorHandler);

const os = require('os');
const PORT = process.env.PORT || 5000;

// Get local Wi-Fi IP dynamically
function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

server.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIp();
  console.log(`✅ Server running on http://${localIp}:${PORT}`);
  console.log(`📡 API Base:    http://${localIp}:${PORT}/api`);
  console.log(`🔌 Socket.IO:   http://${localIp}:${PORT}`);
});

module.exports = app;
