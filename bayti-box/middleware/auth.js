const db = require('../database/db');

module.exports = {
    // Check if user is authenticated
    isAuthenticated: (req, res, next) => {
        if (req.session.user) {
            return next();
        }
        req.session.error = 'يرجى تسجيل الدخول أولاً';
        res.redirect('/auth/login');
    },

    // Check if user is admin
    isAdmin: (req, res, next) => {
        if (req.session.user && req.session.user.role === 'admin') {
            return next();
        }
        req.session.error = 'ليس لديك صلاحية الوصول';
        res.redirect('/');
    },

    // Check if user is driver
    isDriver: (req, res, next) => {
        if (req.session.user && req.session.user.role === 'driver') {
            return next();
        }
        req.session.error = 'يجب أن تكون سائق للوصول';
        res.redirect('/');
    },

    // Check if user is customer
    isCustomer: (req, res, next) => {
        if (req.session.user && req.session.user.role === 'customer') {
            return next();
        }
        req.session.error = 'يجب أن تكون عميل للوصول';
        res.redirect('/');
    },

    // Redirect if already logged in
    redirectIfLoggedIn: (req, res, next) => {
        if (req.session.user) {
            if (req.session.user.role === 'admin') {
                return res.redirect('/admin/dashboard');
            } else if (req.session.user.role === 'driver') {
                return res.redirect('/driver/dashboard');
            }
            return res.redirect('/profile');
        }
        next();
    }
};
