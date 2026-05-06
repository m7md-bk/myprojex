const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { isAuthenticated } = require('../middleware/auth');

// Packages listing page
router.get('/', (req, res) => {
    const packages = db.query(`
        SELECT s.*, 
               (SELECT COUNT(*) FROM subscription_items WHERE subscription_id = s.id) as item_count
        FROM subscriptions s 
        WHERE s.is_active = 1
    `);
    
    res.render('pages/packages/index', {
        title: 'الباقات الشهرية',
        packages: packages
    });
});

// Single package details
router.get('/:id', (req, res) => {
    const packageId = parseInt(req.params.id);
    
    const pkg = db.get('SELECT * FROM subscriptions WHERE id = ? AND is_active = 1', [packageId]);
    
    if (!pkg) {
        req.session.error = 'الباقة غير موجودة';
        return res.redirect('/packages');
    }
    
    // Get package items with product details
    const items = db.query(`
        SELECT si.*, p.name_ar as product_name, p.price as product_price, p.image_url
        FROM subscription_items si
        JOIN products p ON si.product_id = p.id
        WHERE si.subscription_id = ?
    `, [packageId]);
    
    // Calculate total value of items
    let totalValue = 0;
    items.forEach(item => {
        totalValue += item.product_price * item.quantity;
    });
    
    res.render('pages/packages/show', {
        title: pkg.name_ar,
        pkg: pkg,
        items: items,
        totalValue: totalValue.toFixed(2)
    });
});

// Add package to cart
router.post('/:id/cart', isAuthenticated, (req, res) => {
    const packageId = parseInt(req.params.id);
    const userId = req.session.user.id;
    
    const pkg = db.get('SELECT * FROM subscriptions WHERE id = ?', [packageId]);
    
    if (!pkg) {
        req.session.error = 'الباقة غير موجودة';
        return res.redirect('/packages');
    }
    
    // Check if user already has this in cart
    const existingCart = db.get('SELECT * FROM cart WHERE user_id = ? AND subscription_id = ?', [userId, packageId]);
    
    if (existingCart) {
        req.session.error = 'هذه الباقة موجودة بالفعل في سلتك';
        return res.redirect('/cart');
    }
    
    // Add to cart
    db.run('INSERT INTO cart (user_id, subscription_id, customizations) VALUES (?, ?, ?)',
        [userId, packageId, JSON.stringify([])]);
    
    req.session.success = 'تمت إضافة الباقة إلى السلة';
    res.redirect('/cart');
});

module.exports = router;
