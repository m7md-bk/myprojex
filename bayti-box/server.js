const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const Database = require('./database/db');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize database
const db = new Database();
db.initialize();

// Middleware
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// Session configuration
app.use(session({
    secret: 'bayti-box-secret-key-2024-jordan',
    resave: false,
    saveUninitialized: false,
    cookie: { 
        secure: false,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});
const upload = multer({ storage: storage });

// Global middleware to make user available in all views
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    res.locals.success = req.session.success;
    res.locals.error = req.session.error;
    delete req.session.success;
    delete req.session.error;
    next();
});

// Routes
const authRoutes = require('./routes/auth');
const homeRoutes = require('./routes/home');
const packageRoutes = require('./routes/packages');
const cartRoutes = require('./routes/cart');
const orderRoutes = require('./routes/orders');
const profileRoutes = require('./routes/profile');
const driverRoutes = require('./routes/driver');
const adminRoutes = require('./routes/admin');
const apiRoutes = require('./routes/api');

app.use('/', homeRoutes);
app.use('/auth', authRoutes);
app.use('/packages', packageRoutes);
app.use('/cart', cartRoutes);
app.use('/orders', orderRoutes);
app.use('/profile', profileRoutes);
app.use('/driver', driverRoutes);
app.use('/admin', adminRoutes);
app.use('/api', apiRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>Error - Bayti Box</title><link rel="stylesheet" href="/css/style.css"></head><body style="text-align:center;padding:4rem;"><h1>خطأ</h1><p style="color:var(--danger-color);">${err.message}</p><a href="/" class="btn btn-primary" style="margin-top:1rem;">العودة للرئيسية</a></body></html>`;
    res.status(500).send(html);
});

// 404 handler
app.use((req, res) => {
    res.status(404).send('<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>404 - Bayti Box</title><link rel="stylesheet" href="/css/style.css"></head><body style="text-align:center;padding:4rem;"><h1>404</h1><p style="color:var(--text-secondary);">الصفحة غير موجودة</p><a href="/" class="btn btn-primary" style="margin-top:1rem;">العودة للرئيسية</a></body></html>');
});

app.listen(PORT, () => {
    console.log(`Bayti Box server running on http://localhost:${PORT}`);
    console.log('Admin credentials: admin@baytibox.jo / Admin123!');
});

module.exports = app;
