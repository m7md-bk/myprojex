const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

class DB {
    constructor() {
        this.db = null;
    }

    initialize() {
        this.db = new Database(path.join(__dirname, 'baytibox.db'));
        this.db.pragma('journal_mode = WAL');
        
        this.createTables();
        this.seedData();
        
        console.log('Database initialized successfully');
    }

    createTables() {
        // Users table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                first_name TEXT NOT NULL,
                last_name TEXT NOT NULL,
                phone TEXT,
                role TEXT DEFAULT 'customer',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Drivers table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS drivers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                license_number TEXT,
                vehicle_type TEXT,
                vehicle_plate TEXT,
                status TEXT DEFAULT 'pending',
                is_online INTEGER DEFAULT 0,
                total_deliveries INTEGER DEFAULT 0,
                total_earnings REAL DEFAULT 0,
                approved_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id)
            )
        `);

        // Driver documents table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS driver_documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                driver_id INTEGER NOT NULL,
                document_type TEXT NOT NULL,
                document_path TEXT NOT NULL,
                status TEXT DEFAULT 'pending',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (driver_id) REFERENCES drivers(id)
            )
        `);

        // Governorates table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS governorates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name_ar TEXT NOT NULL,
                name_en TEXT NOT NULL,
                delivery_fee REAL DEFAULT 1.5,
                delivery_time_minutes INTEGER DEFAULT 60
            )
        `);

        // Categories table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name_ar TEXT NOT NULL,
                name_en TEXT NOT NULL,
                description TEXT
            )
        `);

        // Products table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name_ar TEXT NOT NULL,
                name_en TEXT NOT NULL,
                category_id INTEGER,
                price REAL NOT NULL,
                cost REAL NOT NULL,
                stock_quantity INTEGER DEFAULT 0,
                min_stock_alert INTEGER DEFAULT 10,
                image_url TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (category_id) REFERENCES categories(id)
            )
        `);

        // Subscriptions (Packages) table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS subscriptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name_ar TEXT NOT NULL,
                name_en TEXT NOT NULL,
                description_ar TEXT,
                description_en TEXT,
                price_monthly REAL NOT NULL,
                target_audience TEXT,
                deliveries_per_week INTEGER DEFAULT 1,
                savings_percentage REAL DEFAULT 0,
                badge_type TEXT,
                is_active INTEGER DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Subscription items (products in each package)
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS subscription_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                subscription_id INTEGER NOT NULL,
                product_id INTEGER NOT NULL,
                quantity INTEGER DEFAULT 1,
                is_customizable INTEGER DEFAULT 0,
                FOREIGN KEY (subscription_id) REFERENCES subscriptions(id),
                FOREIGN KEY (product_id) REFERENCES products(id)
            )
        `);

        // User subscriptions
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS user_subscriptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                subscription_id INTEGER NOT NULL,
                status TEXT DEFAULT 'active',
                start_date DATETIME,
                end_date DATETIME,
                deliveries_used INTEGER DEFAULT 0,
                deliveries_remaining INTEGER DEFAULT 0,
                reset_date DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (subscription_id) REFERENCES subscriptions(id)
            )
        `);

        // Cart table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS cart (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                subscription_id INTEGER,
                customizations TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (subscription_id) REFERENCES subscriptions(id)
            )
        `);

        // Orders table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                subscription_id INTEGER,
                total_amount REAL NOT NULL,
                delivery_fee REAL DEFAULT 0,
                governorate_id INTEGER,
                delivery_address TEXT NOT NULL,
                delivery_notes TEXT,
                status TEXT DEFAULT 'pending',
                driver_id INTEGER,
                scheduled_date DATETIME,
                delivered_at DATETIME,
                payment_method TEXT DEFAULT 'cod',
                payment_status TEXT DEFAULT 'pending',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (subscription_id) REFERENCES subscriptions(id),
                FOREIGN KEY (governorate_id) REFERENCES governorates(id),
                FOREIGN KEY (driver_id) REFERENCES drivers(id)
            )
        `);

        // Order items table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS order_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                product_id INTEGER NOT NULL,
                quantity INTEGER NOT NULL,
                price REAL NOT NULL,
                FOREIGN KEY (order_id) REFERENCES orders(id),
                FOREIGN KEY (product_id) REFERENCES products(id)
            )
        `);

        // Inventory table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS inventory (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                quantity INTEGER DEFAULT 0,
                reserved_quantity INTEGER DEFAULT 0,
                last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (product_id) REFERENCES products(id)
            )
        `);

        // Deliveries table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS deliveries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER NOT NULL,
                driver_id INTEGER,
                status TEXT DEFAULT 'assigned',
                picked_up_at DATETIME,
                delivered_at DATETIME,
                notes TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES orders(id),
                FOREIGN KEY (driver_id) REFERENCES drivers(id)
            )
        `);

        // Analytics table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS analytics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                event_data TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // User addresses table
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS user_addresses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                governorate_id INTEGER,
                area TEXT NOT NULL,
                street TEXT NOT NULL,
                building_number TEXT,
                apartment_number TEXT,
                floor_number TEXT,
                is_default INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id),
                FOREIGN KEY (governorate_id) REFERENCES governorates(id)
            )
        `);

        console.log('All tables created successfully');
    }

    seedData() {
        // Check if data already exists
        const checkQuery = this.db.prepare('SELECT COUNT(*) as count FROM governorates');
        const result = checkQuery.get();
        
        if (result.count > 0) {
            console.log('Seed data already exists');
            return;
        }

        console.log('Seeding database...');

        // Insert Governorates
        const governorates = [
            { name_ar: 'عمان', name_en: 'Amman', delivery_fee: 1.50, delivery_time: 60 },
            { name_ar: 'الزرقاء', name_en: 'Zarqa', delivery_fee: 1.00, delivery_time: 90 },
            { name_ar: 'إربد', name_en: 'Irbid', delivery_fee: 1.75, delivery_time: 120 },
            { name_ar: 'المفرق', name_en: 'Mafraq', delivery_fee: 2.00, delivery_time: 120 },
            { name_ar: 'السلط', name_en: 'Salt', delivery_fee: 1.25, delivery_time: 60 },
            { name_ar: 'جرش', name_en: 'Jerash', delivery_fee: 1.50, delivery_time: 90 },
            { name_ar: 'عجلون', name_en: 'Ajloun', delivery_fee: 1.75, delivery_time: 120 },
            { name_ar: 'العقبة', name_en: 'Aqaba', delivery_fee: 3.00, delivery_time: 180 },
            { name_ar: 'الكرك', name_en: 'Karak', delivery_fee: 2.50, delivery_time: 150 },
            { name_ar: 'مادبا', name_en: 'Madaba', delivery_fee: 1.50, delivery_time: 60 },
            { name_ar: 'معان', name_en: 'Maan', delivery_fee: 3.00, delivery_time: 180 },
            { name_ar: 'الطفيلة', name_en: 'Tafilah', delivery_fee: 2.75, delivery_time: 150 }
        ];

        const insertGovernorate = this.db.prepare(`
            INSERT INTO governorates (name_ar, name_en, delivery_fee, delivery_time_minutes)
            VALUES (?, ?, ?, ?)
        `);

        governorates.forEach(gov => {
            insertGovernorate.run(gov.name_ar, gov.name_en, gov.delivery_fee, gov.delivery_time);
        });

        // Insert Admin User
        const adminPassword = bcrypt.hashSync('Admin123!', 10);
        this.db.exec(`
            INSERT INTO users (email, password, first_name, last_name, role)
            VALUES ('admin@baytibox.jo', '${adminPassword}', 'مدير', 'النظام', 'admin')
        `);

        // Insert Categories
        const categories = [
            { name_ar: 'مشروبات', name_en: 'Beverages' },
            { name_ar: 'تنظيف', name_en: 'Cleaning' },
            { name_ar: 'ورق ومحارم', name_en: 'Paper & Tissues' },
            { name_ar: 'أكياس نفايات', name_en: 'Garbage Bags' },
            { name_ar: 'قهوة وشاي', name_en: 'Coffee & Tea' },
            { name_ar: 'سناكات', name_en: 'Snacks' },
            { name_ar: 'مساحيق غسيل', name_en: 'Laundry Detergent' },
            { name_ar: 'مناديل مطبخ', name_en: 'Kitchen Towels' }
        ];

        const insertCategory = this.db.prepare(`
            INSERT INTO categories (name_ar, name_en) VALUES (?, ?)
        `);

        categories.forEach(cat => {
            insertCategory.run(cat.name_ar, cat.name_en);
        });

        // Insert Products
        const products = [
            { name_ar: 'كرتونة مياه 1.5L', name_en: 'Water Carton 1.5L', category_id: 1, price: 3.50, cost: 2.00, stock: 500 },
            { name_ar: 'جلي سائل 750ml', name_en: 'Liquid Dish Soap 750ml', category_id: 2, price: 1.20, cost: 0.60, stock: 300 },
            { name_ar: 'كلور 1L', name_en: 'Bleach 1L', category_id: 2, price: 0.80, cost: 0.40, stock: 200 },
            { name_ar: 'محارم ورقية 8 حبات', name_en: 'Paper Tissues 8pcs', category_id: 3, price: 2.50, cost: 1.20, stock: 400 },
            { name_ar: 'رول نفايات كبير', name_en: 'Large Garbage Bags', category_id: 4, price: 1.50, cost: 0.70, stock: 350 },
            { name_ar: 'قهوة عربية 200g', name_en: 'Arabic Coffee 200g', category_id: 5, price: 4.50, cost: 2.50, stock: 150 },
            { name_ar: 'سناك بطاطس', name_en: 'Potato Chips Snack', category_id: 6, price: 0.50, cost: 0.25, stock: 600 },
            { name_ar: 'مسحوق غسيل 3kg', name_en: 'Laundry Powder 3kg', category_id: 7, price: 5.00, cost: 2.80, stock: 100 },
            { name_ar: 'مناديل مطبخ 2 رول', name_en: 'Kitchen Towels 2 Rolls', category_id: 8, price: 1.80, cost: 0.90, stock: 250 }
        ];

        const insertProduct = this.db.prepare(`
            INSERT INTO products (name_ar, name_en, category_id, price, cost, stock_quantity)
            VALUES (?, ?, ?, ?, ?, ?)
        `);

        products.forEach(prod => {
            insertProduct.run(prod.name_ar, prod.name_en, prod.category_id, prod.price, prod.cost, prod.stock);
        });

        // Insert Subscriptions (Packages)
        const subscriptions = [
            {
                name_ar: 'باقة عزابية',
                name_en: 'Bachelor Package',
                description_ar: 'مثالية للشخص الواحد، طلاب وموظفين. توفر كل احتياجاتك الأساسية بأسبوعياً.',
                description_en: 'Perfect for single person, students and employees. Provides all your basic needs weekly.',
                price_monthly: 19.99,
                target_audience: 'شخص واحد، طلاب، موظفين',
                deliveries_per_week: 1,
                savings_percentage: 15,
                badge_type: 'مناسب للطلاب'
            },
            {
                name_ar: 'باقة عائلة صغيرة',
                name_en: 'Small Family Package',
                description_ar: 'مثالية للعائلات من 3-4 أشخاص. الباقة الأكثر طلباً مع توصيلين أسبوعياً.',
                description_en: 'Perfect for families of 3-4 people. Most popular package with 2 weekly deliveries.',
                price_monthly: 39.99,
                target_audience: '3 إلى 4 أشخاص',
                deliveries_per_week: 2,
                savings_percentage: 20,
                badge_type: 'الأكثر طلبًا'
            },
            {
                name_ar: 'باقة عائلة كبيرة',
                name_en: 'Large Family Package',
                description_ar: 'مثالية للعائلات الكبيرة من 5-7 أشخاص. الأفضل توفيراً مع 3 توصيلات أسبوعياً.',
                description_en: 'Perfect for large families of 5-7 people. Best savings with 3 weekly deliveries.',
                price_monthly: 69.99,
                target_audience: '5 إلى 7 أشخاص',
                deliveries_per_week: 3,
                savings_percentage: 25,
                badge_type: 'الأكثر توفيرًا'
            }
        ];

        const insertSubscription = this.db.prepare(`
            INSERT INTO subscriptions (name_ar, name_en, description_ar, description_en, price_monthly, target_audience, deliveries_per_week, savings_percentage, badge_type)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        subscriptions.forEach((sub, index) => {
            insertSubscription.run(
                sub.name_ar, sub.name_en, sub.description_ar, sub.description_en,
                sub.price_monthly, sub.target_audience, sub.deliveries_per_week,
                sub.savings_percentage, sub.badge_type
            );

            // Insert subscription items based on package
            const items = this.getPackageItems(index + 1);
            const insertItem = this.db.prepare(`
                INSERT INTO subscription_items (subscription_id, product_id, quantity, is_customizable)
                VALUES (?, ?, ?, ?)
            `);

            items.forEach(item => {
                insertItem.run(index + 1, item.product_id, item.quantity, item.is_customizable || 0);
            });
        });

        console.log('Seed data completed successfully');
    }

    getPackageItems(packageId) {
        // Product IDs based on our seed data
        // 1: Water, 2: Dish Soap, 3: Bleach, 4: Tissues, 5: Garbage Bags, 6: Coffee, 7: Snacks, 8: Laundry Powder, 9: Kitchen Towels
        
        if (packageId === 1) {
            // Bachelor Package
            return [
                { product_id: 1, quantity: 2 }, // Water
                { product_id: 2, quantity: 2 }, // Dish Soap
                { product_id: 3, quantity: 2 }, // Bleach
                { product_id: 4, quantity: 4 }, // Tissues
                { product_id: 5, quantity: 2 }, // Garbage Bags
                { product_id: 6, quantity: 1 }, // Coffee
                { product_id: 7, quantity: 8 }  // Snacks
            ];
        } else if (packageId === 2) {
            // Small Family Package
            return [
                { product_id: 1, quantity: 5 }, // Water
                { product_id: 2, quantity: 4 }, // Dish Soap
                { product_id: 3, quantity: 4 }, // Bleach
                { product_id: 4, quantity: 8 }, // Tissues
                { product_id: 8, quantity: 2 }, // Laundry Powder
                { product_id: 5, quantity: 4 }, // Garbage Bags
                { product_id: 7, quantity: 15 }, // Snacks
                { product_id: 6, quantity: 2 }  // Coffee
            ];
        } else if (packageId === 3) {
            // Large Family Package
            return [
                { product_id: 1, quantity: 10 }, // Water
                { product_id: 2, quantity: 6 }, // Dish Soap
                { product_id: 3, quantity: 6 }, // Bleach
                { product_id: 4, quantity: 12 }, // Tissues
                { product_id: 8, quantity: 3 }, // Laundry Powder
                { product_id: 5, quantity: 6 }, // Garbage Bags
                { product_id: 7, quantity: 25 }, // Snacks
                { product_id: 6, quantity: 3 }, // Coffee
                { product_id: 9, quantity: 4 }  // Kitchen Towels
            ];
        }
        return [];
    }

    // Helper methods
    prepare(sql) {
        return this.db.prepare(sql);
    }

    exec(sql) {
        return this.db.exec(sql);
    }

    query(sql, params = []) {
        const stmt = this.db.prepare(sql);
        return stmt.all(...params);
    }

    get(sql, params = []) {
        const stmt = this.db.prepare(sql);
        return stmt.get(...params);
    }

    run(sql, params = []) {
        const stmt = this.db.prepare(sql);
        return stmt.run(...params);
    }

    close() {
        this.db.close();
    }
}

module.exports = DB;
