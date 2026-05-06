const express = require('express');
const router = express.Router();
const db = require('../database/db');

// Get governorates
router.get('/governorates', (req, res) => {
    const governorates = db.query('SELECT * FROM governorates ORDER BY name_ar');
    res.json(governorates);
});

// Get packages
router.get('/packages', (req, res) => {
    const packages = db.query(`
        SELECT s.*, 
               (SELECT COUNT(*) FROM subscription_items WHERE subscription_id = s.id) as item_count
        FROM subscriptions s 
        WHERE s.is_active = 1
    `);
    res.json(packages);
});

// Get package details
router.get('/packages/:id', (req, res) => {
    const packageId = parseInt(req.params.id);
    
    const pkg = db.get('SELECT * FROM subscriptions WHERE id = ?', [packageId]);
    
    if (!pkg) {
        return res.status(404).json({ error: 'Package not found' });
    }
    
    const items = db.query(`
        SELECT si.*, p.name_ar as product_name, p.price as product_price
        FROM subscription_items si
        JOIN products p ON si.product_id = p.id
        WHERE si.subscription_id = ?
    `, [packageId]);
    
    res.json({ ...pkg, items });
});

// Check cart count for user
router.get('/cart/count', (req, res) => {
    // This would need session access, returning 0 for public API
    res.json({ count: 0 });
});

module.exports = router;
