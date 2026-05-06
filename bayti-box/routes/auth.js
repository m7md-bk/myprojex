const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../database/db');
const { isAuthenticated, redirectIfLoggedIn } = require('../middleware/auth');

// Login page
router.get('/login', redirectIfLoggedIn, (req, res) => {
    res.render('pages/auth/login', { title: 'تسجيل الدخول' });
});

// Register page
router.get('/register', redirectIfLoggedIn, (req, res) => {
    res.render('pages/auth/register', { title: 'إنشاء حساب جديد' });
});

// Driver registration page
router.get('/driver-register', redirectIfLoggedIn, (req, res) => {
    res.render('pages/auth/driver-register', { title: 'التسجيل كسائق' });
});

// Handle login
router.post('/login', async (req, res) => {
    try {
        const { email, password, remember } = req.body;

        if (!email || !password) {
            req.session.error = 'يرجى إدخال البريد الإلكتروني وكلمة المرور';
            return res.redirect('/auth/login');
        }

        const user = db.get('SELECT * FROM users WHERE email = ?', [email]);

        if (!user) {
            req.session.error = 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
            return res.redirect('/auth/login');
        }

        const validPassword = await bcrypt.compare(password, user.password);

        if (!validPassword) {
            req.session.error = 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
            return res.redirect('/auth/login');
        }

        // Set session
        req.session.user = {
            id: user.id,
            email: user.email,
            firstName: user.first_name,
            lastName: user.last_name,
            role: user.role,
            phone: user.phone
        };

        if (remember) {
            req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
        }

        req.session.success = 'تم تسجيل الدخول بنجاح';
        
        // Redirect based on role
        if (user.role === 'admin') {
            return res.redirect('/admin/dashboard');
        } else if (user.role === 'driver') {
            return res.redirect('/driver/dashboard');
        }
        
        res.redirect('/profile');
    } catch (error) {
        console.error('Login error:', error);
        req.session.error = 'حدث خطأ أثناء تسجيل الدخول';
        res.redirect('/auth/login');
    }
});

// Handle register
router.post('/register', async (req, res) => {
    try {
        const { first_name, last_name, email, password, confirm_password, phone } = req.body;

        // Validation
        if (!first_name || !last_name || !email || !password) {
            req.session.error = 'يرجى ملء جميع الحقول المطلوبة';
            return res.redirect('/auth/register');
        }

        if (password !== confirm_password) {
            req.session.error = 'كلمات المرور غير متطابقة';
            return res.redirect('/auth/register');
        }

        if (password.length < 6) {
            req.session.error = 'كلمة المرور يجب أن تكون 6 أحرف على الأقل';
            return res.redirect('/auth/register');
        }

        // Check if email exists
        const existingUser = db.get('SELECT * FROM users WHERE email = ?', [email]);
        if (existingUser) {
            req.session.error = 'البريد الإلكتروني مسجل مسبقاً';
            return res.redirect('/auth/register');
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user
        const result = db.run(
            'INSERT INTO users (first_name, last_name, email, password, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
            [first_name, last_name, email, hashedPassword, phone || null, 'customer']
        );

        // Auto login
        req.session.user = {
            id: result.lastInsertRowid,
            email: email,
            firstName: first_name,
            lastName: last_name,
            role: 'customer',
            phone: phone
        };

        req.session.success = 'تم إنشاء الحساب بنجاح';
        res.redirect('/profile');
    } catch (error) {
        console.error('Register error:', error);
        req.session.error = 'حدث خطأ أثناء إنشاء الحساب';
        res.redirect('/auth/register');
    }
});

// Handle driver registration
router.post('/driver-register', async (req, res) => {
    try {
        const { first_name, last_name, email, password, confirm_password, phone, license_number, vehicle_type, vehicle_plate } = req.body;

        // Validation
        if (!first_name || !last_name || !email || !password || !license_number) {
            req.session.error = 'يرجى ملء جميع الحقول المطلوبة';
            return res.redirect('/auth/driver-register');
        }

        if (password !== confirm_password) {
            req.session.error = 'كلمات المرور غير متطابقة';
            return res.redirect('/auth/driver-register');
        }

        // Check if email exists
        const existingUser = db.get('SELECT * FROM users WHERE email = ?', [email]);
        if (existingUser) {
            req.session.error = 'البريد الإلكتروني مسجل مسبقاً';
            return res.redirect('/auth/driver-register');
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user with driver role
        const result = db.run(
            'INSERT INTO users (first_name, last_name, email, password, phone, role) VALUES (?, ?, ?, ?, ?, ?)',
            [first_name, last_name, email, hashedPassword, phone || null, 'driver']
        );

        const userId = result.lastInsertRowid;

        // Create driver profile
        db.run(
            'INSERT INTO drivers (user_id, license_number, vehicle_type, vehicle_plate, status) VALUES (?, ?, ?, ?, ?)',
            [userId, license_number, vehicle_type || '', vehicle_plate || '', 'pending']
        );

        req.session.success = 'تم إرسال طلبك للمراجعة. سنقوم بالتواصل معك قريباً';
        res.redirect('/auth/login');
    } catch (error) {
        console.error('Driver register error:', error);
        req.session.error = 'حدث خطأ أثناء التسجيل';
        res.redirect('/auth/driver-register');
    }
});

// Logout
router.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Logout error:', err);
        }
        res.redirect('/');
    });
});

module.exports = router;
