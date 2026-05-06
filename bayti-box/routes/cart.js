const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { isAuthenticated } = require('../middleware/auth');

// Cart page
router.get('/', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    
    const cartItems = db.query(`
        SELECT c.*, s.name_ar as package_name, s.price_monthly, s.deliveries_per_week
        FROM cart c
        JOIN subscriptions s ON c.subscription_id = s.id
        WHERE c.user_id = ?
    `, [userId]);
    
    // Calculate total
    let total = 0;
    cartItems.forEach(item => {
        total += item.price_monthly;
    });
    
    res.render('pages/cart/index', {
        title: 'سلة التسوق',
        cartItems: cartItems,
        total: total.toFixed(2)
    });
});

// Add to cart (from packages)
router.post('/add', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    const { subscription_id } = req.body;
    
    if (!subscription_id) {
        req.session.error = 'يرجى اختيار باقة';
        return res.redirect('/packages');
    }
    
    // Check if already in cart
    const existing = db.get('SELECT * FROM cart WHERE user_id = ? AND subscription_id = ?', [userId, subscription_id]);
    
    if (existing) {
        req.session.error = 'هذه الباقة موجودة بالفعل في سلتك';
        return res.redirect('/cart');
    }
    
    // Add to cart
    db.run('INSERT INTO cart (user_id, subscription_id, customizations) VALUES (?, ?, ?)',
        [userId, subscription_id, JSON.stringify([])]);
    
    req.session.success = 'تمت إضافة الباقة إلى السلة';
    res.redirect('/cart');
});

// Remove from cart
router.post('/remove/:id', isAuthenticated, (req, res) => {
    const cartId = parseInt(req.params.id);
    const userId = req.session.user.id;
    
    db.run('DELETE FROM cart WHERE id = ? AND user_id = ?', [cartId, userId]);
    
    req.session.success = 'تم حذف العنصر من السلة';
    res.redirect('/cart');
});

// Update cart customizations
router.post('/update/:id', isAuthenticated, (req, res) => {
    const cartId = parseInt(req.params.id);
    const userId = req.session.user.id;
    const { customizations } = req.body;
    
    db.run('UPDATE cart SET customizations = ? WHERE id = ? AND user_id = ?',
        [JSON.stringify(customizations), cartId, userId]);
    
    req.session.success = 'تم تحديث التخصيصات';
    res.redirect('/cart');
});

// Checkout
router.post('/checkout', isAuthenticated, (req, res) => {
    const userId = req.session.user.id;
    const { address, governorate_id, notes } = req.body;
    
    // Get cart items
    const cartItems = db.query('SELECT * FROM cart WHERE user_id = ?', [userId]);
    
    if (cartItems.length === 0) {
        req.session.error = 'سلتك فارغة';
        return res.redirect('/cart');
    }
    
    // Get governorate info
    const governorate = db.get('SELECT * FROM governorates WHERE id = ?', [governorate_id || 1]);
    
    // Create order for each cart item
    cartItems.forEach(cartItem => {
        const subscription = db.get('SELECT * FROM subscriptions WHERE id = ?', [cartItem.subscription_id]);
        
        const totalAmount = subscription.price_monthly;
        const deliveryFee = governorate ? governorate.delivery_fee : 1.5;
        
        // Create order
        const result = db.run(`
            INSERT INTO orders (user_id, subscription_id, total_amount, delivery_fee, governorate_id, delivery_address, delivery_notes, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [userId, cartItem.subscription_id, totalAmount, deliveryFee, governorate_id || 1, address, notes || '', 'pending']);
        
        const orderId = result.lastInsertRowid;
        
        // Get subscription items
        const subItems = db.query(`
            SELECT si.*, p.name_ar, p.price
            FROM subscription_items si
            JOIN products p ON si.product_id = p.id
            WHERE si.subscription_id = ?
        `, [cartItem.subscription_id]);
        
        // Create order items
        const insertOrderItem = db.prepare(`
            INSERT INTO order_items (order_id, product_id, quantity, price)
            VALUES (?, ?, ?, ?)
        `);
        
        subItems.forEach(item => {
            insertOrderItem.run(orderId, item.product_id, item.quantity, item.price);
        });
        
        // Create delivery record
        db.run(`
            INSERT INTO deliveries (order_id, status)
            VALUES (?, ?)
        `, [orderId, 'assigned']);
    });
    
    // Clear cart
    db.run('DELETE FROM cart WHERE user_id = ?', [userId]);
    
    req.session.success = 'تم إنشاء طلبك بنجاح! سنقوم بالتواصل معك قريباً';
    res.redirect('/orders');
});

module.exports = router;
