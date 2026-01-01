const express = require('express');
const router = express.Router();
const connection = require('../../index');

// ==================== UTILITY FUNCTIONS ====================

// Hàm chuẩn hóa tiếng Việt
function normalizeVietnamese(str) {
     return str.normalize('NFC').toLowerCase().trim();
}

// Hàm tạo slug từ tên món
function createSlug(name) {
     const from = 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềấệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ';
     const to = 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';

     let slug = name.toLowerCase();

     for (let i = 0; i < from.length; i++) {
          slug = slug.replace(new RegExp(from[i], 'g'), to[i]);
     }

     return slug
          .replace(/[^a-z0-9]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-+/, '')
          .replace(/-+$/, '');
}

// ==================== DATABASE QUERIES ====================

// Tìm kiếm món ăn thông minh (hỗ trợ nhiều điều kiện)
async function smartSearchDishes(options = {}) {
     return new Promise((resolve, reject) => {
          const {
               keyword,
               categoryId,
               minPrice,
               maxPrice,
               excludeIds = [],
               limit = 6,
               sortBy = 'random', // random, price_asc, price_desc, newest
          } = options;

          let sql = `
            SELECT 
                p.id, 
                p.name, 
                p.price, 
                p.sale_price, 
                p.image, 
                p.description,
                p.categories_id, 
                pc.name as category_name,
                CASE WHEN p.sale_price > 0 THEN p.price - p.sale_price ELSE p.price END as final_price
            FROM products p
            LEFT JOIN product_categories pc ON p.categories_id = pc.id
            WHERE p.status = 1
        `;

          const params = [];

          // Tìm theo từ khóa
          if (keyword) {
               sql += ` AND (
                LOWER(p.name) LIKE ? OR 
                LOWER(p.description) LIKE ? OR
                LOWER(pc.name) LIKE ?
            )`;
               const searchTerm = `%${keyword}%`;
               params.push(searchTerm, searchTerm, searchTerm);
          }

          // Lọc theo danh mục
          if (categoryId) {
               sql += ` AND p.categories_id = ?`;
               params.push(categoryId);
          }

          // Lọc theo giá (sử dụng final_price)
          if (minPrice !== undefined && maxPrice !== undefined) {
               sql += ` HAVING final_price BETWEEN ? AND ?`;
               params.push(minPrice, maxPrice);
          } else if (minPrice !== undefined) {
               sql += ` HAVING final_price >= ?`;
               params.push(minPrice);
          } else if (maxPrice !== undefined) {
               sql += ` HAVING final_price <= ?`;
               params.push(maxPrice);
          }

          // Loại trừ các món đã chọn
          if (excludeIds.length > 0) {
               sql += ` AND p.id NOT IN (${excludeIds.join(',')})`;
          }

          // Sắp xếp
          switch (sortBy) {
               case 'price_asc':
                    sql += ` ORDER BY final_price ASC`;
                    break;
               case 'price_desc':
                    sql += ` ORDER BY final_price DESC`;
                    break;
               case 'newest':
                    sql += ` ORDER BY p.created_at DESC`;
                    break;
               default:
                    sql += ` ORDER BY RAND()`;
          }

          sql += ` LIMIT ?`;
          params.push(limit);

          connection.query(sql, params, (err, results) => {
               if (err) reject(err);
               else resolve(results);
          });
     });
}

// Lấy thống kê món ăn theo giá
async function getPriceRangeStats() {
     return new Promise((resolve, reject) => {
          const sql = `
            SELECT 
                MIN(CASE WHEN sale_price > 0 THEN price - sale_price ELSE price END) as min_price,
                MAX(CASE WHEN sale_price > 0 THEN price - sale_price ELSE price END) as max_price,
                AVG(CASE WHEN sale_price > 0 THEN price - sale_price ELSE price END) as avg_price,
                COUNT(*) as total_dishes
            FROM products
            WHERE status = 1
        `;

          connection.query(sql, (err, results) => {
               if (err) reject(err);
               else resolve(results[0]);
          });
     });
}

// Lấy danh mục với số lượng món
async function getCategoriesWithCount() {
     return new Promise((resolve, reject) => {
          const sql = `
            SELECT 
                pc.id, 
                pc.name, 
                COUNT(p.id) as dish_count
            FROM product_categories pc
            LEFT JOIN products p ON pc.id = p.categories_id AND p.status = 1
            WHERE pc.status = 1
            GROUP BY pc.id, pc.name
            HAVING dish_count > 0
            ORDER BY dish_count DESC
        `;

          connection.query(sql, (err, results) => {
               if (err) reject(err);
               else resolve(results);
          });
     });
}

// Lấy món ăn tương tự (cùng danh mục hoặc cùng khoảng giá)
async function getSimilarDishes(dishId, limit = 4) {
     return new Promise((resolve, reject) => {
          const sql = `
            SELECT 
                p2.id, 
                p2.name, 
                p2.price, 
                p2.sale_price, 
                p2.image, 
                p2.description, 
                pc.name as category_name,
                CASE WHEN p2.sale_price > 0 THEN p2.price - p2.sale_price ELSE p2.price END as final_price,
                CASE WHEN p1.sale_price > 0 THEN p1.price - p1.sale_price ELSE p1.price END as ref_price
            FROM products p1
            INNER JOIN products p2 ON (
                p2.categories_id = p1.categories_id OR
                ABS((CASE WHEN p2.sale_price > 0 THEN p2.price - p2.sale_price ELSE p2.price END) - 
                    (CASE WHEN p1.sale_price > 0 THEN p1.price - p1.sale_price ELSE p1.price END)) < 
                (CASE WHEN p1.sale_price > 0 THEN p1.price - p1.sale_price ELSE p1.price END) * 0.3
            )
            LEFT JOIN product_categories pc ON p2.categories_id = pc.id
            WHERE p1.id = ? AND p2.id != ? AND p2.status = 1
            GROUP BY p2.id
            ORDER BY RAND()
            LIMIT ?
        `;

          connection.query(sql, [dishId, dishId, limit], (err, results) => {
               if (err) reject(err);
               else resolve(results);
          });
     });
}

// ==================== INTELLIGENT ANALYSIS ====================

// Phân tích ý định nâng cao
function analyzeIntent(message) {
     const normalized = normalizeVietnamese(message);

     // 1. PHÂN TÍCH GIÁ (nâng cao)
     const pricePatterns = [
          { regex: /(\d+)[\s]*(k|nghìn|ngàn)/i, multiplier: 1000 },
          { regex: /(\d+)[\s]*(triệu|tr)/i, multiplier: 1000000 },
          { regex: /dưới[\s]*(\d+)[\s]*(k|nghìn|triệu)/i, type: 'under' },
          { regex: /trên[\s]*(\d+)[\s]*(k|nghìn|triệu)/i, type: 'over' },
          { regex: /từ[\s]*(\d+)[\s]*đến[\s]*(\d+)[\s]*(k|nghìn|triệu)/i, type: 'range' },
     ];

     for (const pattern of pricePatterns) {
          const match = normalized.match(pattern.regex);
          if (match) {
               let price = parseInt(match[1]) * (pattern.multiplier || 1);

               if (match[2] && match[2].match(/triệu|tr/i)) {
                    price = parseInt(match[1]) * 1000000;
               }

               if (pattern.type === 'under') {
                    return { type: 'price_under', value: price };
               } else if (pattern.type === 'over') {
                    return { type: 'price_over', value: price };
               } else if (pattern.type === 'range') {
                    const maxPrice = parseInt(match[2]) * price;
                    return { type: 'price_range', min: price, max: maxPrice };
               }

               return { type: 'price', value: price };
          }
     }

     // 2. PHÂN TÍCH DANH MỤC (mở rộng)
     const categoryMap = {
          chính: {
               keywords: ['món chính', 'món mặn', 'cơm', 'thịt', 'cá', 'tôm', 'gà', 'bò', 'heo', 'lẩu', 'nướng', 'chiên', 'xào'],
               emoji: '🍽️',
          },
          'khai vị': {
               keywords: ['khai vị', 'gỏi', 'salad', 'nem', 'chả giò', 'khai vi', 'appetizer'],
               emoji: '🥗',
          },
          'tráng miệng': {
               keywords: ['tráng miệng', 'dessert', 'ngọt', 'bánh', 'kem', 'chè', 'tráng mieng'],
               emoji: '🍰',
          },
          'đồ uống': {
               keywords: ['đồ uống', 'nước', 'uống', 'trà', 'cà phê', 'nước ngọt', 'sinh tố', 'drink', 'beverage'],
               emoji: '🥤',
          },
     };

     for (const [category, data] of Object.entries(categoryMap)) {
          if (data.keywords.some((kw) => normalized.includes(kw))) {
               return {
                    type: 'category',
                    value: category,
                    emoji: data.emoji,
               };
          }
     }

     // 3. ĐẶC ĐIỂM MÓN ĂN (nâng cao)
     const featureMap = {
          cay: {
               keywords: ['cay', '매운', 'spicy', 'nóng'],
               icon: '🌶️',
          },
          'không cay': {
               keywords: ['không cay', 'nhạt', 'ít cay', 'ko cay'],
               icon: '😌',
          },
          chay: {
               keywords: ['chay', 'vegetarian', 'rau', 'ko thịt', 'không thịt'],
               icon: '🥬',
          },
          'hải sản': {
               keywords: ['hải sản', 'seafood', 'tôm', 'cua', 'ghẹ', 'sò', 'ốc'],
               icon: '🦐',
          },
          nhẹ: {
               keywords: ['nhẹ', 'light', 'ít calo', 'giảm cân', 'healthy'],
               icon: '🥗',
          },
     };

     for (const [feature, data] of Object.entries(featureMap)) {
          if (data.keywords.some((kw) => normalized.includes(kw))) {
               return {
                    type: 'feature',
                    value: feature,
                    icon: data.icon,
               };
          }
     }

     

     // 4. MỤC ĐÍCH SỬ DỤNG
     if (normalized.match(/nhóm|đông người|từ \d+ người|party|tiệc/i)) {
          const peopleMatch = normalized.match(/(\d+)\s*người/i);
          const people = peopleMatch ? parseInt(peopleMatch[1]) : 5;
          return { type: 'group', value: people };
     }

     if (normalized.match(/cặp đôi|hai người|2 người|romantic|lãng mạn/i)) {
          return { type: 'couple' };
     }

     if (normalized.match(/gia đình|trẻ em|family/i)) {
          return { type: 'family' };
     }

     // 5. SO SÁNH VÀ GỢI Ý
     if (normalized.match(/so sánh|khác nhau|tốt hơn|compare/i)) {
          return { type: 'compare' };
     }

     if (normalized.match(/combo|set|menu nhóm/i)) {
          return { type: 'combo' };
     }

     // 6. TÌM KIẾM CHUNG
     if (normalized.match(/tìm|gợi ý|muốn|thích|recommend|có món gì/i)) {
          const words = normalized.split(/\s+/).filter((w) => !['tìm', 'gợi', 'ý', 'muốn', 'thích', 'món', 'có', 'gì'].includes(w));
          return { type: 'search', value: words.join(' ') };
     }

     return { type: 'general', value: normalized };
}

// Tạo câu trả lời thông minh
function generateSmartResponse(intent, dishes, stats) {
     let message = '';

     switch (intent.type) {
          case 'price':
               const budget = intent.value;
               const budgetText = budget >= 1000000 ? `${(budget / 1000000).toFixed(1)} triệu` : `${(budget / 1000).toFixed(0)}k`;

               if (dishes.length > 0) {
                    message = `💰 Tìm thấy ${dishes.length} món ăn phù hợp với ngân sách ${budgetText}:\n\n`;

                    // Phân loại theo giá (sử dụng final_price)
                    const cheap = dishes.filter((d) => d.final_price < budget * 0.9);
                    const perfect = dishes.filter((d) => d.final_price >= budget * 0.9 && d.final_price <= budget * 1.1);
                    const higher = dishes.filter((d) => d.final_price > budget * 1.1);

                    if (perfect.length > 0) {
                         message += `✨ Đúng ngân sách: ${perfect.length} món\n`;
                    }
                    if (cheap.length > 0) {
                         message += `💵 Tiết kiệm hơn: ${cheap.length} món\n`;
                    }
                    if (higher.length > 0) {
                         message += `⭐ Cao cấp hơn: ${higher.length} món\n`;
                    }
               } else {
                    message = `😔 Xin lỗi, không tìm thấy món phù hợp với ${budgetText}.\n\n`;

                    if (stats && stats.min_price > 0) {
                         message += `📊 Tham khảo:\n`;
                         message += `- Giá thấp nhất: ${(stats.min_price / 1000).toFixed(0)}k\n`;
                         message += `- Giá cao nhất: ${(stats.max_price / 1000).toFixed(0)}k\n`;
                         message += `- Giá trung bình: ${(stats.avg_price / 1000).toFixed(0)}k`;
                    }
               }
               break;

          case 'price_under':
               message = `💸 Các món dưới ${(intent.value / 1000).toFixed(0)}k (tiết kiệm):`;
               break;

          case 'price_over':
               message = `⭐ Các món cao cấp trên ${(intent.value / 1000).toFixed(0)}k:`;
               break;

          case 'category':
               message = `${intent.emoji || '🍽️'} Đây là các ${intent.value} đặc biệt:\n\n`;

               if (dishes.length > 0) {
                    // Nhóm theo khoảng giá (sử dụng final_price)
                    const byPrice = {
                         cheap: dishes.filter((d) => d.final_price < 50000),
                         medium: dishes.filter((d) => d.final_price >= 50000 && d.final_price < 150000),
                         high: dishes.filter((d) => d.final_price >= 150000),
                    };

                    if (byPrice.cheap.length > 0) {
                         message += `💵 Giá mềm (<50k): ${byPrice.cheap.length} món\n`;
                    }
                    if (byPrice.medium.length > 0) {
                         message += `💰 Trung bình (50k-150k): ${byPrice.medium.length} món\n`;
                    }
                    if (byPrice.high.length > 0) {
                         message += `⭐ Cao cấp (>150k): ${byPrice.high.length} món\n`;
                    }
               }
               break;

          case 'feature':
               message = `${intent.icon || '👨‍🍳'} Gợi ý món ${intent.value}:\n\n`;

               if (dishes.length > 0) {
                    const avgPrice = dishes.reduce((sum, d) => sum + d.final_price, 0) / dishes.length;
                    message += `📋 Tìm thấy ${dishes.length} món phù hợp\n`;
                    message += `💰 Giá trung bình: ${(avgPrice / 1000).toFixed(0)}k`;
               }
               break;

          case 'group':
               const people = intent.value;
               const totalBudget = people * 150000; // 150k/người
               message = `👥 Gợi ý cho nhóm ${people} người:\n\n`;
               message += `💰 Ngân sách tham khảo: ${(totalBudget / 1000000).toFixed(1)} triệu\n`;
               message += `📋 Nên chọn các món lẩu, nướng hoặc combo`;
               break;

          case 'couple':
               message = `💑 Gợi ý cho cặp đôi:\n\n`;
               message += `✨ Các món lãng mạn, không quá no\n`;
               message += `🍷 Ngân sách: 300k-500k là vừa phải`;
               break;

          case 'family':
               message = `👨‍👩‍👧‍👦 Gợi ý cho gia đình:\n\n`;
               message += `🍽️ Món đa dạng, phù hợp mọi lứa tuổi\n`;
               message += `✅ Nên chọn các món không quá cay`;
               break;

          case 'search':
               message = `🔍 Tìm thấy ${dishes.length} món liên quan đến "${intent.value}":`;
               break;

          default:
               message = `🍜 Đây là một số gợi ý món ăn.\n\n`;
               message += `💡 Bạn có thể hỏi:\n`;
               message += `- "Món dưới 100k"\n`;
               message += `- "Món chính cho 5 người"\n`;
               message += `- "Tìm lẩu"\n`;
               message += `- "Món không cay"`;
     }

     return message;
}

// ==================== API ROUTES ====================

// Route tư vấn thông minh
router.post('/consult', async (req, res) => {
     try {
          const { message } = req.body;

          if (!message || typeof message !== 'string') {
               return res.status(400).json({
                    success: false,
                    message: 'Vui lòng nhập tin nhắn',
               });
          }

          // Phân tích ý định
          const intent = analyzeIntent(message);

          // Lấy thống kê
          const stats = await getPriceRangeStats();

          let dishes = [];
          let searchOptions = { limit: 6 };

          // Xử lý theo từng loại intent
          switch (intent.type) {
               case 'price':
                    searchOptions.minPrice = intent.value * 0.8;
                    searchOptions.maxPrice = intent.value * 1.2;
                    searchOptions.sortBy = 'price_asc';
                    break;

               case 'price_under':
                    searchOptions.maxPrice = intent.value;
                    searchOptions.sortBy = 'price_asc';
                    break;

               case 'price_over':
                    searchOptions.minPrice = intent.value;
                    searchOptions.sortBy = 'price_desc';
                    break;

               case 'category':
                    searchOptions.keyword = intent.value;
                    break;

               case 'feature':
                    searchOptions.keyword = intent.value;
                    break;

               case 'group':
                    // Ưu tiên món lẩu, nướng
                    searchOptions.keyword = 'lẩu';
                    searchOptions.limit = 4;
                    break;

               case 'search':
                    searchOptions.keyword = intent.value;
                    break;
          }

          // Tìm món ăn
          dishes = await smartSearchDishes(searchOptions);

          // Tạo câu trả lời
          const aiMessage = generateSmartResponse(intent, dishes, stats);

          // Format response
          res.json({
               success: true,
               message: aiMessage,
               dishes: dishes.map((d) => ({
                    id: d.id,
                    name: d.name,
                    price: d.final_price, // Sử dụng giá đã tính
                    originalPrice: d.sale_price > 0 ? d.price : null,
                    image: d.image,
                    description: d.description,
                    category: d.category_name,
                    slug: createSlug(d.name),
               })),
               stats: {
                    totalDishes: stats.total_dishes,
                    priceRange: {
                         min: stats.min_price,
                         max: stats.max_price,
                         avg: Math.round(stats.avg_price),
                    },
               },
               intent: intent.type, // Để debug
          });
     } catch (error) {
          console.error('Chat system error:', error);
          res.status(500).json({
               success: false,
               message: '😔 Xin lỗi, hệ thống đang bận. Vui lòng liên hệ 078.546.8567',
          });
     }
});

// Route gợi ý món tương tự
router.get('/similar/:dishId', async (req, res) => {
     try {
          const { dishId } = req.params;
          const dishes = await getSimilarDishes(dishId);

          res.json({
               success: true,
               dishes: dishes.map((d) => ({
                    id: d.id,
                    name: d.name,
                    price: d.final_price, // Sử dụng giá đã tính
                    originalPrice: d.sale_price > 0 ? d.price : null,
                    image: d.image,
                    description: d.description,
                    category: d.category_name,
                    slug: createSlug(d.name),
               })),
          });
     } catch (error) {
          console.error('Similar dishes error:', error);
          res.status(500).json({
               success: false,
               message: 'Không thể lấy món tương tự',
          });
     }
});

// Route lấy thống kê
router.get('/stats', async (req, res) => {
     try {
          const stats = await getPriceRangeStats();
          const categories = await getCategoriesWithCount();

          res.json({
               success: true,
               stats: {
                    totalDishes: stats.total_dishes,
                    priceRange: {
                         min: stats.min_price,
                         max: stats.max_price,
                         avg: Math.round(stats.avg_price),
                    },
                    categories: categories,
               },
          });
     } catch (error) {
          console.error('Stats error:', error);
          res.status(500).json({
               success: false,
               message: 'Không thể lấy thống kê',
          });
     }
});

module.exports = router;
