const express = require('express');
const router = express.Router();
const db = require('../database/db');

// Home page
router.get('/', (req, res) => {
    const packages = db.query('SELECT * FROM subscriptions WHERE is_active = 1');
    
    res.render('pages/home', {
        title: 'Bayti Box - اشتراكات منزلك الشهرية',
        packages: packages
    });
});

// How it works page
router.get('/how-it-works', (req, res) => {
    res.render('pages/how-it-works', {
        title: 'كيف يعمل النظام'
    });
});

// About page
router.get('/about', (req, res) => {
    res.render('pages/about', {
        title: 'عن Bayti Box'
    });
});

// Contact page
router.get('/contact', (req, res) => {
    res.render('pages/contact', {
        title: 'اتصل بنا'
    });
});

module.exports = router;
