const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { isAuthenticated } = require('../middleware/auth');

// Profile page
router.get('/', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    
    // Get user subscriptions
    const subscriptions = db.query(`
        SELECT us.*, s.name_ar as package_name, s.price_monthly, s.deliveries_per_week
        FROM user_subscriptions us
        JOIN subscriptions s ON us.subscription_id = s.id
        WHERE us.user_id = ?
        ORDER BY us.created_at DESC
    `, [userId]);
    
    // Get recent orders
    const recentOrders = db.query(`
        SELECT o.*, s.name_ar as package_name, d.status as delivery_status
        FROM orders o
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        LEFT JOIN deliveries d ON o.id = d.order_id
        WHERE o.user_id = ?
        ORDER BY o.created_at DESC
        LIMIT 5
    `, [userId]);
    
    res.render('pages/profile/index', {
        title: 'ملفي الشخصي',
        subscriptions: subscriptions,
        recentOrders: recentOrders
    });
});

// Edit profile
router.get('/edit', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    
    const user = db.get('SELECT * FROM users WHERE id = ?', [userId]);
    
    res.render('pages/profile/edit', {
        title: 'تعديل الملف الشخصي',
        user: user
    });
});

// Update profile
router.post('/update', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    const { first_name, last_name, phone } = req.body;
    
    db.run('UPDATE users SET first_name = ?, last_name = ?, phone = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [first_name, last_name, phone, userId]);
    
    // Update session
    req.session.user.firstName = first_name;
    req.session.user.lastName = last_name;
    req.session.user.phone = phone;
    
    req.session.success = 'تم تحديث بياناتك بنجاح';
    res.redirect('/profile');
});

// Change password
router.post('/change-password', isAuthenticated, async (req, res) => {
    const userId = req.session.user.id;
    const { current_password, new_password, confirm_password } = req.body;
    
    if (new_password !== confirm_password) {
        req.session.error = 'كلمات المرور الجديدة غير متطابقة';
        return res.redirect('/profile/edit');
    }
    
    const user = db.get('SELECT * FROM users WHERE id = ?', [userId]);
    
    const bcrypt = require('bcryptjs');
    const validPassword = await bcrypt.compare(current_password, user.password);
    
    if (!validPassword) {
        req.session.error = 'كلمة المرور الحالية غير صحيحة';
        return res.redirect('/profile/edit');
    }
    
    const hashedPassword = await bcrypt.hash(new_password, 10);
    db.run('UPDATE users SET password = ? WHERE id = ?', [hashedPassword, userId]);
    
    req.session.success = 'تم تغيير كلمة المرور بنجاح';
    res.redirect('/profile');
});

// Addresses management
router.get('/addresses', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    
    const addresses = db.query(`
        SELECT ua.*, g.name_ar as governorate_name
        FROM user_addresses ua
        LEFT JOIN governorates g ON ua.governorate_id = g.id
        WHERE ua.user_id = ?
        ORDER BY ua.is_default DESC, ua.created_at DESC
    `, [userId]);
    
    const governorates = db.query('SELECT * FROM governorates');
    
    res.render('pages/profile/addresses', {
        title: 'عناويني',
        addresses: addresses,
        governorates: governorates
    });
});

// Add address
router.post('/addresses/add', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    const { governorate_id, area, street, building_number, apartment_number, floor_number, is_default } = req.body;
    
    // If default, unset other defaults
    if (is_default) {
        db.run('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?', [userId]);
    }
    
    db.run(`
        INSERT INTO user_addresses (user_id, governorate_id, area, street, building_number, apartment_number, floor_number, is_default)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [userId, governorate_id || 1, area, street, building_number, apartment_number, floor_number, is_default ? 1 : 0]);
    
    req.session.success = 'تم إضافة العنوان بنجاح';
    res.redirect('/profile/addresses');
});

// Delete address
router.post('/addresses/delete/:id', isAuthenticated, (req, res) => {
    const addressId = parseInt(req.params.id);
    const userId = req.session.user.id;
    
    db.run('DELETE FROM user_addresses WHERE id = ? AND user_id = ?', [addressId, userId]);
    
    req.session.success = 'تم حذف العنوان';
    res.redirect('/profile/addresses');
});

module.exports = router;
