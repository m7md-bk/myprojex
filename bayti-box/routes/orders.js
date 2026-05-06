const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { isAuthenticated } = require('../middleware/auth');

// Orders list page
router.get('/', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    
    const orders = db.query(`
        SELECT o.*, 
               s.name_ar as package_name,
               g.name_ar as governorate_name,
               d.status as delivery_status,
               u.first_name as driver_name
        FROM orders o
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        LEFT JOIN governorates g ON o.governorate_id = g.id
        LEFT JOIN deliveries d ON o.id = d.order_id
        LEFT JOIN drivers dr ON d.driver_id = dr.id
        LEFT JOIN users u ON dr.user_id = u.id
        WHERE o.user_id = ?
        ORDER BY o.created_at DESC
    `, [userId]);
    
    res.render('pages/orders/index', {
        title: 'طلباتي',
        orders: orders
    });
});

// Single order details
router.get('/:id', isAuthenticated, (req, res) => {
    const orderId = parseInt(req.params.id);
    const userId = req.session.user.id;
    
    const order = db.get(`
        SELECT o.*, 
               s.name_ar as package_name, s.price_monthly,
               g.name_ar as governorate_name, g.delivery_fee as gov_delivery_fee,
               d.status as delivery_status, d.delivered_at,
               u.first_name as driver_name, u.phone as driver_phone
        FROM orders o
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        LEFT JOIN governorates g ON o.governorate_id = g.id
        LEFT JOIN deliveries d ON o.id = d.order_id
        LEFT JOIN drivers dr ON d.driver_id = dr.id
        LEFT JOIN users u ON dr.user_id = u.id
        WHERE o.id = ? AND o.user_id = ?
    `, [orderId, userId]);
    
    if (!order) {
        req.session.error = 'الطلب غير موجود';
        return res.redirect('/orders');
    }
    
    // Get order items
    const items = db.query(`
        SELECT oi.*, p.name_ar as product_name
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = ?
    `, [orderId]);
    
    res.render('pages/orders/show', {
        title: 'تفاصيل الطلب #' + orderId,
        order: order,
        items: items
    });
});

// Track order
router.get('/track/:id', isAuthenticated, (req, res) => {
    const orderId = parseInt(req.params.id);
    const userId = req.session.user.id;
    
    const order = db.get(`
        SELECT o.*, 
               s.name_ar as package_name,
               g.name_ar as governorate_name,
               d.status as delivery_status, d.picked_up_at, d.delivered_at, d.notes,
               u.first_name as driver_name, u.phone as driver_phone
        FROM orders o
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        LEFT JOIN governorates g ON o.governorate_id = g.id
        LEFT JOIN deliveries d ON o.id = d.order_id
        LEFT JOIN drivers dr ON d.driver_id = dr.id
        LEFT JOIN users u ON dr.user_id = u.id
        WHERE o.id = ? AND o.user_id = ?
    `, [orderId, userId]);
    
    if (!order) {
        req.session.error = 'الطلب غير موجود';
        return res.redirect('/orders');
    }
    
    res.render('pages/orders/track', {
        title: 'تتبع الطلب #' + orderId,
        order: order
    });
});

module.exports = router;
