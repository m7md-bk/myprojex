const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { isAuthenticated, isDriver } = require('../middleware/auth');

// Driver dashboard
router.get('/dashboard', isAuthenticated, isDriver, (req, res) => {
    const userId = req.session.user.id;
    
    // Get driver info
    const driver = db.get('SELECT * FROM drivers WHERE user_id = ?', [userId]);
    
    if (!driver) {
        req.session.error = 'ملف السائق غير موجود';
        return res.redirect('/');
    }
    
    // Stats
    const stats = {
        totalDeliveries: driver.total_deliveries,
        totalEarnings: driver.total_earnings,
        pendingOrders: 0,
        completedToday: 0
    };
    
    // Get pending orders available for this driver
    const availableOrders = db.query(`
        SELECT o.*, s.name_ar as package_name, u.first_name as customer_name, u.phone as customer_phone,
               g.name_ar as governorate_name, o.delivery_address
        FROM orders o
        JOIN subscriptions s ON o.subscription_id = s.id
        JOIN users u ON o.user_id = u.id
        JOIN governorates g ON o.governorate_id = g.id
        WHERE o.status = 'pending' AND (o.driver_id IS NULL OR o.driver_id = ?)
        ORDER BY o.created_at ASC
    `, [userId]);
    
    // Get driver's active deliveries
    const activeDeliveries = db.query(`
        SELECT d.*, o.delivery_address, o.total_amount,
               u.first_name as customer_name, u.phone as customer_phone,
               s.name_ar as package_name
        FROM deliveries d
        JOIN orders o ON d.order_id = o.id
        JOIN users u ON o.user_id = u.id
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        WHERE d.driver_id = ? AND d.status IN ('assigned', 'picked_up')
        ORDER BY d.created_at DESC
    `, [userId]);
    
    res.render('pages/driver/dashboard', {
        title: 'لوحة تحكم السائق',
        driver: driver,
        stats: stats,
        availableOrders: availableOrders,
        activeDeliveries: activeDeliveries
    });
});

// Accept order
router.post('/accept-order/:id', isAuthenticated, isDriver, (req, res) => {
    const orderId = parseInt(req.params.id);
    const userId = req.session.user.id;
    const driver = db.get('SELECT * FROM drivers WHERE user_id = ?', [userId]);
    
    // Update order with driver
    db.run('UPDATE orders SET driver_id = ?, status = "preparing" WHERE id = ?', [driver.id, orderId]);
    
    // Update delivery
    db.run('UPDATE deliveries SET driver_id = ?, status = "assigned" WHERE order_id = ?', [driver.id, orderId]);
    
    req.session.success = 'تم قبول الطلب';
    res.redirect('/driver/dashboard');
});

// Start delivery
router.post('/start-delivery/:id', isAuthenticated, isDriver, (req, res) => {
    const deliveryId = parseInt(req.params.id);
    const userId = req.session.user.id;
    const driver = db.get('SELECT * FROM drivers WHERE user_id = ?', [userId]);
    
    // Update delivery status
    db.run('UPDATE deliveries SET status = "picked_up", picked_up_at = CURRENT_TIMESTAMP WHERE id = ? AND driver_id = ?',
        [deliveryId, driver.id]);
    
    // Update order status
    db.run('UPDATE orders SET status = "out_for_delivery" WHERE id IN (SELECT order_id FROM deliveries WHERE id = ?)', [deliveryId]);
    
    req.session.success = 'بدأ التوصيل';
    res.redirect('/driver/dashboard');
});

// Complete delivery
router.post('/complete-delivery/:id', isAuthenticated, isDriver, (req, res) => {
    const deliveryId = parseInt(req.params.id);
    const userId = req.session.user.id;
    const driver = db.get('SELECT * FROM drivers WHERE user_id = ?', [userId]);
    const { notes } = req.body;
    
    // Get order info
    const delivery = db.get('SELECT * FROM deliveries WHERE id = ? AND driver_id = ?', [deliveryId, driver.id]);
    
    if (!delivery) {
        req.session.error = 'التوصيل غير موجود';
        return res.redirect('/driver/dashboard');
    }
    
    const order = db.get('SELECT * FROM orders WHERE id = ?', [delivery.order_id]);
    
    // Update delivery status
    db.run('UPDATE deliveries SET status = "delivered", delivered_at = CURRENT_TIMESTAMP, notes = ? WHERE id = ?',
        [notes || '', deliveryId]);
    
    // Update order status
    db.run('UPDATE orders SET status = "delivered", delivered_at = CURRENT_TIMESTAMP WHERE id = ?', [delivery.order_id]);
    
    // Update driver stats
    const earnings = order ? order.delivery_fee : 0;
    db.run('UPDATE drivers SET total_deliveries = total_deliveries + 1, total_earnings = total_earnings + ? WHERE id = ?',
        [earnings, driver.id]);
    
    req.session.success = 'تم إكمال التوصيل';
    res.redirect('/driver/dashboard');
});

// Toggle online status
router.post('/toggle-status', isAuthenticated, isDriver, (req, res) => {
    const userId = req.session.user.id;
    
    const driver = db.get('SELECT * FROM drivers WHERE user_id = ?', [userId]);
    const newStatus = driver.is_online ? 0 : 1;
    
    db.run('UPDATE drivers SET is_online = ? WHERE user_id = ?', [newStatus, userId]);
    
    req.session.success = newStatus ? 'أصبحت متصلاً الآن' : 'أصبحت غير متصل';
    res.redirect('/driver/dashboard');
});

// Driver earnings
router.get('/earnings', isAuthenticated, isDriver, (req, res) => {
    const userId = req.session.user.id;
    const driver = db.get('SELECT * FROM drivers WHERE user_id = ?', [userId]);
    
    // Get delivery history
    const deliveries = db.query(`
        SELECT d.*, o.total_amount, o.delivery_fee, o.delivered_at,
               u.first_name as customer_name
        FROM deliveries d
        JOIN orders o ON d.order_id = o.id
        JOIN users u ON o.user_id = u.id
        WHERE d.driver_id = ? AND d.status = "delivered"
        ORDER BY d.delivered_at DESC
    `, [driver.id]);
    
    res.render('pages/driver/earnings', {
        title: 'أرباحي',
        driver: driver,
        deliveries: deliveries
    });
});

// Driver orders history
router.get('/orders', isAuthenticated, isDriver, (req, res) => {
    const userId = req.session.user.id;
    const driver = db.get('SELECT * FROM drivers WHERE user_id = ?', [userId]);
    
    const orders = db.query(`
        SELECT o.*, s.name_ar as package_name, u.first_name as customer_name,
               d.status as delivery_status, d.delivered_at
        FROM orders o
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        LEFT JOIN users u ON o.user_id = u.id
        LEFT JOIN deliveries d ON o.id = d.order_id
        WHERE d.driver_id = ?
        ORDER BY o.created_at DESC
    `, [driver.id]);
    
    res.render('pages/driver/orders', {
        title: 'سجل التوصيلات',
        driver: driver,
        orders: orders
    });
});

module.exports = router;
