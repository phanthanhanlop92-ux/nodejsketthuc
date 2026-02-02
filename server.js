/**
 * SERVER.JS - TRAVELMATE (MSQUARE EDITION)
 * Backend: Node.js + Express + SQLite (Tự động tạo Database)
 */

const express = require('express');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const path = require('path');
const app = express();
const port = 3000;

// Cấu hình Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public'))); // Nếu có folder public

// Biến Database toàn cục
let db;

// --- DỮ LIỆU MẪU ĐỂ TEST (SEED DATA) ---
const SEED_ITEMS = [
    { name: 'Vali TravelLink 24 inch - Black', category: 'Vali', weight: 3.5, is_shopping: 0, assigned_to: 'Bố' },
    { name: 'Túi đựng mỹ phẩm Msquare Business', category: 'Phụ kiện', weight: 0.3, is_shopping: 1, assigned_to: 'Mẹ' },
    { name: 'Gối hơi kê cổ chữ U cao cấp', category: 'Phụ kiện', weight: 0.1, is_shopping: 0, assigned_to: 'Tôi' },
    { name: 'Bao da hộ chiếu Passport Cover', category: 'Ví', weight: 0.1, is_shopping: 0, assigned_to: 'Bố' },
    { name: 'Bộ chiết mỹ phẩm Silicon (3 lọ)', category: 'Mỹ phẩm', weight: 0.2, is_shopping: 1, assigned_to: 'Mẹ' },
    { name: 'Túi đựng giày chống nước', category: 'Túi', weight: 0.2, is_shopping: 0, assigned_to: 'Tôi' }
];

// --- 1. KHỞI TẠO DATABASE (QUAN TRỌNG) ---
async function initializeDB() {
    try {
        // Mở hoặc tạo file database.sqlite
        db = await open({
            filename: 'database.sqlite',
            driver: sqlite3.Database
        });

        console.log('✅ Đã kết nối tới SQLite Database.');

        // Tạo bảng Users nếu chưa có
        await db.exec(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE,
                password TEXT,
                fullname TEXT
            )
        `);

        // Tạo bảng Items nếu chưa có
        await db.exec(`
            CREATE TABLE IF NOT EXISTS items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                name TEXT,
                category TEXT,
                weight REAL,
                is_shopping INTEGER DEFAULT 0,
                assigned_to TEXT,
                packed INTEGER DEFAULT 0,
                FOREIGN KEY(user_id) REFERENCES users(id)
            )
        `);

        console.log('✅ Đã kiểm tra và tạo bảng dữ liệu thành công.');

    } catch (error) {
        console.error('❌ Lỗi khởi tạo Database:', error);
    }
}

// Gọi hàm khởi tạo ngay khi chạy server
initializeDB();


// --- 2. CÁC API AUTH (Đăng ký / Đăng nhập) ---

// API Đăng ký
app.post('/api/register', async (req, res) => {
    try {
        const { username, password, fullname } = req.body;
        
        // Kiểm tra user tồn tại chưa
        const existingUser = await db.get('SELECT * FROM users WHERE username = ?', [username]);
        if (existingUser) {
            return res.status(400).json({ success: false, message: 'Tên đăng nhập đã tồn tại!' });
        }

        // Tạo user mới
        const result = await db.run(
            'INSERT INTO users (username, password, fullname) VALUES (?, ?, ?)',
            [username, password, fullname]
        );

        // Lấy ID user vừa tạo để nạp dữ liệu mẫu cho họ
        const newUserId = result.lastID;

        // Tự động thêm dữ liệu mẫu cho user mới này dùng thử luôn
        for (const item of SEED_ITEMS) {
            await db.run(
                'INSERT INTO items (user_id, name, category, weight, is_shopping, assigned_to) VALUES (?, ?, ?, ?, ?, ?)',
                [newUserId, item.name, item.category, item.weight, item.is_shopping, item.assigned_to]
            );
        }

        res.json({ success: true, message: 'Đăng ký thành công! Đã nạp dữ liệu mẫu.' });

    } catch (error) {
        res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
    }
});

// API Đăng nhập
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await db.get('SELECT * FROM users WHERE username = ? AND password = ?', [username, password]);

        if (user) {
            // Trả về thông tin user (để frontend lưu vào localStorage)
            res.json({ 
                success: true, 
                user: { id: user.id, fullname: user.fullname, username: user.username } 
            });
        } else {
            res.status(401).json({ success: false, message: 'Sai tài khoản hoặc mật khẩu' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


// --- 3. CÁC API QUẢN LÝ ITEMS (CRUD) ---

// Lấy danh sách đồ (Cần user_id từ header)
app.get('/api/items', async (req, res) => {
    try {
        const userId = req.headers['x-user-id']; // Lấy ID từ frontend gửi lên
        if (!userId) return res.status(401).json({ error: 'Chưa đăng nhập' });

        // Lấy list đồ của user đó, sắp xếp cái mới lên đầu
        const items = await db.all('SELECT * FROM items WHERE user_id = ? ORDER BY id DESC', [userId]);
        res.json(items);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Thêm món đồ mới
app.post('/api/items', async (req, res) => {
    try {
        const userId = req.headers['x-user-id'];
        const { name, category, weight, is_shopping, assigned_to } = req.body;

        await db.run(
            'INSERT INTO items (user_id, name, category, weight, is_shopping, assigned_to) VALUES (?,?,?,?,?,?)',
            [userId, name, category, weight, is_shopping, assigned_to]
        );
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Cập nhật trạng thái "Đã gói" / "Chưa gói" (Toggle Packed)
app.patch('/api/items/:id', async (req, res) => {
    try {
        const userId = req.headers['x-user-id'];
        const itemId = req.params.id;

        // Tìm item để xem trạng thái hiện tại
        const item = await db.get('SELECT packed FROM items WHERE id=? AND user_id=?', [itemId, userId]);
        
        if (item) {
            // Đảo ngược trạng thái (0 thành 1, 1 thành 0)
            const newStatus = item.packed ? 0 : 1;
            await db.run('UPDATE items SET packed = ? WHERE id = ?', [newStatus, itemId]);
            res.json({ success: true, packed: newStatus });
        } else {
            res.status(404).json({ error: 'Không tìm thấy món đồ' });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Xóa món đồ
app.delete('/api/items/:id', async (req, res) => {
    try {
        const userId = req.headers['x-user-id'];
        await db.run('DELETE FROM items WHERE id = ? AND user_id = ?', [req.params.id, userId]);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


// --- 4. TRẢ VỀ FILE GIAO DIỆN CHÍNH ---
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Khởi động server
app.listen(port, () => {
    console.log(`==========================================`);
    console.log(`🚀 Server Msquare đang chạy tại: http://localhost:${port}`);
    console.log(`🗃️  Database file: database.sqlite`);
    console.log(`==========================================`);
});