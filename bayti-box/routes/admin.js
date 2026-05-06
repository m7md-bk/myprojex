const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { isAuthenticated, isAdmin } = require('../middleware/auth');

// Admin dashboard
router.get('/dashboard', isAuthenticated, isAdmin, (req, res) => {
    // Stats
    const stats = {
        totalUsers: db.get('SELECT COUNT(*) as count FROM users WHERE role = "customer"').count,
        totalDrivers: db.get('SELECT COUNT(*) as count FROM drivers').count,
        totalOrders: db.get('SELECT COUNT(*) as count FROM orders').count,
        activeSubscriptions: db.get('SELECT COUNT(*) as count FROM user_subscriptions WHERE status = "active"').count,
        pendingOrders: db.get('SELECT COUNT(*) as count FROM orders WHERE status = "pending"').count,
        totalRevenue: db.get('SELECT SUM(total_amount) as revenue FROM orders WHERE payment_status = "paid" OR payment_status IS NULL').revenue || 0,
        pendingDrivers: db.get('SELECT COUNT(*) as count FROM drivers WHERE status = "pending"').count
    };
    
    // Recent orders
    const recentOrders = db.query(`
        SELECT o.*, u.first_name as customer_name, u.email as customer_email,
               s.name_ar as package_name, d.status as delivery_status
        FROM orders o
        JOIN users u ON o.user_id = u.id
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        LEFT JOIN deliveries d ON o.id = d.order_id
        ORDER BY o.created_at DESC
        LIMIT 10
    `);
    
    // Pending drivers
    const pendingDrivers = db.query(`
        SELECT d.*, u.first_name, u.last_name, u.email, u.phone
        FROM drivers d
        JOIN users u ON d.user_id = u.id
        WHERE d.status = 'pending'
    `);
    
    // Revenue chart data (last 7 days)
    const revenueData = db.query(`
        SELECT DATE(created_at) as date, SUM(total_amount) as revenue
        FROM orders
        WHERE created_at >= DATE('now', '-7 days')
        GROUP BY DATE(created_at)
        ORDER BY date ASC
    `);
    
    res.render('pages/admin/dashboard', {
        title: 'لوحة التحكم',
        stats: stats,
        recentOrders: recentOrders,
        pendingDrivers: pendingDrivers,
        revenueData: revenueData
    });
});

// Products management
router.get('/products', isAuthenticated, isAdmin, (req, res) => {
    const products = db.query(`
        SELECT p.*, c.name_ar as category_name
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        ORDER BY p.created_at DESC
    `);
    
    const categories = db.query('SELECT * FROM categories');
    
    res.render('pages/admin/products', {
        title: 'إدارة المنتجات',
        products: products,
        categories: categories
    });
});

// Add product
router.post('/products/add', isAuthenticated, isAdmin, (req, res) => {
    const { name_ar, name_en, category_id, price, cost, stock_quantity } = req.body;
    
    db.run(`
        INSERT INTO products (name_ar, name_en, category_id, price, cost, stock_quantity)
        VALUES (?, ?, ?, ?, ?, ?)
    `, [name_ar, name_en, category_id, parseFloat(price), parseFloat(cost), parseInt(stock_quantity)]);
    
    req.session.success = 'تم إضافة المنتج بنجاح';
    res.redirect('/admin/products');
});

// Update product
router.post('/products/update/:id', isAuthenticated, isAdmin, (req, res) => {
    const productId = parseInt(req.params.id);
    const { name_ar, name_en, category_id, price, cost, stock_quantity } = req.body;
    
    db.run(`
        UPDATE products 
        SET name_ar = ?, name_en = ?, category_id = ?, price = ?, cost = ?, stock_quantity = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `, [name_ar, name_en, category_id, parseFloat(price), parseFloat(cost), parseInt(stock_quantity), productId]);
    
    req.session.success = 'تم تحديث المنتج بنجاح';
    res.redirect('/admin/products');
});

// Delete product
router.post('/products/delete/:id', isAuthenticated, isAdmin, (req, res) => {
    const productId = parseInt(req.params.id);
    db.run('DELETE FROM products WHERE id = ?', [productId]);
    
    req.session.success = 'تم حذف المنتج';
    res.redirect('/admin/products');
});

// Orders management
router.get('/orders', isAuthenticated, isAdmin, (req, res) => {
    const orders = db.query(`
        SELECT o.*, u.first_name as customer_name, u.email as customer_email, u.phone as customer_phone,
               s.name_ar as package_name, g.name_ar as governorate_name,
               dr.total_deliveries as driver_deliveries,
               CASE WHEN d.status = 'delivered' THEN u2.first_name ELSE NULL END as driver_name
        FROM orders o
        JOIN users u ON o.user_id = u.id
        LEFT JOIN subscriptions s ON o.subscription_id = s.id
        LEFT JOIN governorates g ON o.governorate_id = g.id
        LEFT JOIN deliveries d ON o.id = d.order_id
        LEFT JOIN drivers dr ON d.driver_id = dr.id
        LEFT JOIN users u2 ON dr.user_id = u2.id
        ORDER BY o.created_at DESC
    `);
    
    const drivers = db.query('SELECT d.*, u.first_name, u.last_name FROM drivers d JOIN users u ON d.user_id = u.id WHERE d.status = "approved"');
    const governorates = db.query('SELECT * FROM governorates');
    
    res.render('pages/admin/orders', {
        title: 'إدارة الطلبات',
        orders: orders,
        drivers: drivers,
        governorates: governorates
    });
});

// Update order status
router.post('/orders/update-status/:id', isAuthenticated, isAdmin, (req, res) => {
    const orderId = parseInt(req.params.id);
    const { status, driver_id } = req.body;
    
    db.run('UPDATE orders SET status = ? WHERE id = ?', [status, orderId]);
    
    if (driver_id) {
        db.run('UPDATE orders SET driver_id = ? WHERE id = ?', [driver_id, orderId]);
        db.run('UPDATE deliveries SET driver_id = ?, status = "assigned" WHERE order_id = ?', [driver_id, orderId]);
    }
    
    req.session.success = 'تم تحديث حالة الطلب';
    res.redirect('/admin/orders');
});

// Drivers management
router.get('/drivers', isAuthenticated, isAdmin, (req, res) => {
    const drivers = db.query(`
        SELECT d.*, u.first_name, u.last_name, u.email, u.phone,
               (SELECT COUNT(*) FROM deliveries WHERE driver_id = d.id AND status = 'delivered') as completed_deliveries
        FROM drivers d
        JOIN users u ON d.user_id = u.id
        ORDER BY d.created_at DESC
    `);
    
    res.render('pages/admin/drivers', {
        title: 'إدارة السواقين',
        drivers: drivers
    });
});

// Approve driver
router.post('/drivers/approve/:id', isAuthenticated, isAdmin, (req, res) => {
    const driverId = parseInt(req.params.id);
    
    db.run('UPDATE drivers SET status = "approved", approved_at = CURRENT_TIMESTAMP WHERE id = ?', [driverId]);
    
    req.session.success = 'تم الموافقة على السائق';
    res.redirect('/admin/drivers');
});

// Reject driver
router.post('/drivers/reject/:id', isAuthenticated, isAdmin, (req, res) => {
    const driverId = parseInt(req.params.id);
    
    db.run('UPDATE drivers SET status = "rejected" WHERE id = ?', [driverId]);
    
    req.session.success = 'تم رفض السائق';
    res.redirect('/admin/drivers');
});

// Subscriptions management
router.get('/subscriptions', isAuthenticated, isAdmin, (req, res) => {
    const subscriptions = db.query(`
        SELECT s.*, 
               (SELECT COUNT(*) FROM subscription_items WHERE subscription_id = s.id) as item_count,
               (SELECT COUNT(*) FROM user_subscriptions WHERE subscription_id = s.id AND status = 'active') as active_users
        FROM subscriptions s
        ORDER BY s.created_at DESC
    `);
    
    res.render('pages/admin/subscriptions', {
        title: 'إدارة الباقات',
        subscriptions: subscriptions
    });
});

// Add/Edit subscription
router.post('/subscriptions/save', isAuthenticated, isAdmin, (req, res) => {
    const { id, name_ar, name_en, description_ar, description_en, price_monthly, target_audience, deliveries_per_week, savings_percentage, badge_type } = req.body;
    
    if (id) {
        db.run(`
            UPDATE subscriptions 
            SET name_ar = ?, name_en = ?, description_ar = ?, description_en = ?, price_monthly = ?, 
                target_audience = ?, deliveries_per_week = ?, savings_percentage = ?, badge_type = ?
            WHERE id = ?
        `, [name_ar, name_en, description_ar, description_en, parseFloat(price_monthly), target_audience, 
            parseInt(deliveries_per_week), parseFloat(savings_percentage), badge_type, parseInt(id)]);
        req.session.success = 'تم تحديث الباقة';
    } else {
        db.run(`
            INSERT INTO subscriptions (name_ar, name_en, description_ar, description_en, price_monthly, target_audience, deliveries_per_week, savings_percentage, badge_type)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [name_ar, name_en, description_ar, description_en, parseFloat(price_monthly), target_audience, 
            parseInt(deliveries_per_week), parseFloat(savings_percentage), badge_type]);
        req.session.success = 'تم إضافة الباقة';
    }
    
    res.redirect('/admin/subscriptions');
});

// Analytics page
router.get('/analytics', isAuthenticated, isAdmin, (req, res) => {
    // Top packages
    const topPackages = db.query(`
        SELECT s.name_ar, COUNT(us.id) as subscribers
        FROM subscriptions s
        LEFT JOIN user_subscriptions us ON s.id = us.subscription_id
        GROUP BY s.id
        ORDER BY subscribers DESC
    `);
    
    // Monthly revenue
    const monthlyRevenue = db.query(`
        SELECT strftime('%Y-%m', created_at) as month, SUM(total_amount) as revenue, COUNT(*) as orders
        FROM orders
        GROUP BY strftime('%Y-%m', created_at)
        ORDER BY month DESC
        LIMIT 12
    `);
    
    // Daily orders
    const dailyOrders = db.query(`
        SELECT DATE(created_at) as date, COUNT(*) as orders, SUM(total_amount) as revenue
        FROM orders
        WHERE created_at >= DATE('now', '-30 days')
        GROUP BY DATE(created_at)
        ORDER BY date DESC
    `);
    
    res.render('pages/admin/analytics', {
        title: 'التحليلات والإحصائيات',
        topPackages: topPackages,
        monthlyRevenue: monthlyRevenue,
        dailyOrders: dailyOrders
    });
});

// Users management
router.get('/users', isAuthenticated, isAdmin, (req, res) => {
    const users = db.query(`
        SELECT *, 
               (SELECT COUNT(*) FROM orders WHERE user_id = u.id) as total_orders,
               (SELECT SUM(total_amount) FROM orders WHERE user_id = u.id) as total_spent
        FROM users u
        WHERE role = 'customer'
        ORDER BY created_at DESC
    `);
    
    res.render('pages/admin/users', {
        title: 'إدارة المستخدمين',
        users: users
    });
});

module.exports = router;
