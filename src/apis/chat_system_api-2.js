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

// Format giá tiền
function formatPrice(price) {
     if (price >= 1000000) {
          return `${(price / 1000000).toFixed(1)} triệu`;
     }
     return `${(price / 1000).toFixed(0)}k`;
}

// ==================== DATABASE QUERIES ====================

// Tìm kiếm món ăn thông minh v3
async function smartSearchDishes(options = {}) {
     return new Promise((resolve, reject) => {
          const {
               keyword,
               categoryName,
               categoryNames, // Thêm tham số mới để tìm nhiều category
               minPrice,
               maxPrice,
               excludeIds = [],
               limit = 6,
               sortBy = 'random',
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

          // Tìm theo nhiều danh mục (cho trường hợp món cay + món chính)
          if (categoryNames && categoryNames.length > 0) {
               const conditions = categoryNames.map(() => `LOWER(pc.name) LIKE ?`).join(' OR ');
               sql += ` AND (${conditions})`;
               categoryNames.forEach((cat) => {
                    params.push(`%${cat.toLowerCase()}%`);
               });
          }
          // Tìm theo tên danh mục chính xác
          else if (categoryName) {
               sql += ` AND LOWER(pc.name) LIKE ?`;
               params.push(`%${categoryName.toLowerCase()}%`);
          }

          // Tìm theo từ khóa (tên món hoặc mô tả)
          if (keyword) {
               sql += ` AND (
                    LOWER(p.name) LIKE ? OR 
                    LOWER(p.description) LIKE ?
               )`;
               const searchTerm = `%${keyword.toLowerCase()}%`;
               params.push(searchTerm, searchTerm);
          }

          // Lọc theo giá
          if (minPrice !== undefined && maxPrice !== undefined) {
               sql += ` AND (CASE WHEN p.sale_price > 0 THEN p.price - p.sale_price ELSE p.price END) BETWEEN ? AND ?`;
               params.push(minPrice, maxPrice);
          } else if (minPrice !== undefined) {
               sql += ` AND (CASE WHEN p.sale_price > 0 THEN p.price - p.sale_price ELSE p.price END) >= ?`;
               params.push(minPrice);
          } else if (maxPrice !== undefined) {
               sql += ` AND (CASE WHEN p.sale_price > 0 THEN p.price - p.sale_price ELSE p.price END) <= ?`;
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

// Lấy tất cả danh mục
async function getAllCategories() {
     return new Promise((resolve, reject) => {
          const sql = `
               SELECT id, name 
               FROM product_categories 
               WHERE status = 1
               ORDER BY name ASC
          `;

          connection.query(sql, (err, results) => {
               if (err) reject(err);
               else resolve(results);
          });
     });
}

// Lấy thống kê món ăn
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

// ==================== INTELLIGENT ANALYSIS V3 ====================

// Phân tích ý định thông minh v3
function analyzeIntent(message) {
     const normalized = normalizeVietnamese(message);

     // 1. CHÀO HỎI & TRỢ GIÚP
     if (normalized.match(/^(xin chào|chào|hello|hi|hey|chao)$/)) {
          return { type: 'greeting' };
     }

     if (normalized.match(/giúp|hỗ trợ|help|hướng dẫn/)) {
          return { type: 'help' };
     }

     // 2. PHÂN TÍCH GIÁ NÂNG CAO
     // Dưới X
     let match = normalized.match(/(?:dưới|duoi|<|nhỏ hơn|nho hon)\s*(\d+)\s*(k|nghìn|ngàn|triệu|tr)?/i);
     if (match) {
          let price = parseInt(match[1]);
          if (match[2] && match[2].match(/triệu|tr/i)) {
               price *= 1000000;
          } else {
               price *= 1000;
          }
          return { type: 'price_under', value: price };
     }

     // Trên X
     match = normalized.match(/(?:trên|tren|>|lớn hơn|lon hon)\s*(\d+)\s*(k|nghìn|ngàn|triệu|tr)?/i);
     if (match) {
          let price = parseInt(match[1]);
          if (match[2] && match[2].match(/triệu|tr/i)) {
               price *= 1000000;
          } else {
               price *= 1000;
          }
          return { type: 'price_over', value: price };
     }

     // Khoảng X đến Y
     match = normalized.match(/(?:từ|tu)\s*(\d+)\s*(?:đến|den)\s*(\d+)\s*(k|nghìn|ngàn|triệu|tr)?/i);
     if (match) {
          let minPrice = parseInt(match[1]) * 1000;
          let maxPrice = parseInt(match[2]) * 1000;
          if (match[3] && match[3].match(/triệu|tr/i)) {
               minPrice = parseInt(match[1]) * 1000000;
               maxPrice = parseInt(match[2]) * 1000000;
          }
          return { type: 'price_range', min: minPrice, max: maxPrice };
     }

     // Giá X
     match = normalized.match(/(\d+)\s*(k|nghìn|ngàn|triệu|tr)/i);
     if (match) {
          let price = parseInt(match[1]);
          if (match[2].match(/triệu|tr/i)) {
               price *= 1000000;
          } else {
               price *= 1000;
          }
          return { type: 'price_exact', value: price };
     }

     // 3. PHÂN TÍCH DANH MỤC (ƯU TIÊN CAO)
     const categoryKeywords = {
          'món chính': ['món chính', 'mon chinh', 'món mặn', 'mon man', 'cơm', 'com', 'cơm văn phòng', 'com van phong'],
          'món khai vị': ['khai vị', 'khai vi', 'món khai vi', 'gỏi', 'goi', 'salad', 'nem', 'chả giò', 'cha gio'],
          'món tráng miệng': ['tráng miệng', 'trang mieng', 'dessert', 'ngọt', 'ngot', 'bánh', 'banh', 'kem', 'chè', 'che'],
          'đồ uống': ['đồ uống', 'do uong', 'nước', 'nuoc', 'uống', 'uong', 'trà', 'tra', 'cà phê', 'ca phe', 'nước ngọt', 'nuoc ngot', 'sinh tố', 'sinh to'],
     };

     for (const [category, keywords] of Object.entries(categoryKeywords)) {
          for (const keyword of keywords) {
               if (normalized.includes(keyword)) {
                    return {
                         type: 'category',
                         value: category,
                         emoji: category === 'món chính' ? '🍽️' : category === 'món khai vị' ? '🥗' : category === 'món tráng miệng' ? '🍰' : '🥤',
                    };
               }
          }
     }

     // 4. ĐẶC ĐIỂM MÓN ĂN (ƯU TIÊN CAO)
     // Kiểm tra "không cay" trước "cay"
     if (normalized.match(/(?:không|khong|ko|k)\s*cay/)) {
          return {
               type: 'feature_no_spicy',
               value: 'không cay',
               icon: '😌',
          };
     }

     // ✅ SỬA: Món cay → tìm trong danh mục "món cay" VÀ "món chính"
     if (normalized.match(/\bcay\b|매운|spicy|nóng/)) {
          return {
               type: 'feature_spicy',
               value: 'cay',
               icon: '🌶️',
          };
     }

     if (normalized.match(/chay|vegetarian|rau/)) {
          return {
               type: 'feature',
               value: 'chay',
               icon: '🥬',
          };
     }

     if (normalized.match(/hải sản|hai san|seafood|tôm|tom|cua|ghẹ|ghe|sò|so|ốc|oc/)) {
          return {
               type: 'feature',
               value: 'hải sản',
               icon: '🦐',
          };
     }

     // ✅ THÊM MỚI: TÌM THEO TÊN NGUYÊN LIỆU/LOẠI THỊT
     // Sử dụng message GỐC (chưa chuẩn hóa) để tìm chính xác
     const originalLower = message.toLowerCase();

     const ingredientKeywords = {
          bò: {
               patterns: [/\bbò\b/, /\bbeef\b/, /thịt bò/, /bắp bò/, /nạm bò/, /sườn bò/, /bò kho/, /bò lúc lắc/, /bò xào/],
               searchTerm: 'bò', // Dùng có dấu để tìm trong database
          },
          gà: {
               patterns: [/\bgà\b/, /\bchicken\b/, /thịt gà/, /gà rán/, /gà nướng/, /gà xào/],
               searchTerm: 'gà',
          },
          cá: {
               patterns: [/\bcá\b/, /\bfish\b/, /cá hồi/, /cá thu/, /cá chiên/, /cá kho/],
               searchTerm: 'cá',
          },
          heo: {
               patterns: [/\bheo\b/, /\blợn\b/, /\bpork\b/, /thịt heo/, /thịt lợn/, /sườn heo/, /ba chỉ/],
               searchTerm: 'heo',
          },
          tôm: {
               patterns: [/\btôm\b/, /\bshrimp\b/, /tôm hùm/, /tôm càng/, /tôm sú/],
               searchTerm: 'tôm',
          },
          cua: {
               patterns: [/\bcua\b/, /\bcrab\b/, /ghẹ/],
               searchTerm: 'cua',
          },
          lẩu: {
               patterns: [/\blẩu\b/, /\bhotpot\b/],
               searchTerm: 'lẩu',
          },
          nướng: {
               patterns: [/nướng/, /\bbbq\b/, /\bgrill\b/],
               searchTerm: 'nướng',
          },
          xào: {
               patterns: [/xào/, /stir fry/],
               searchTerm: 'xào',
          },
          chiên: {
               patterns: [/chiên/, /rán/, /\bfried\b/],
               searchTerm: 'chiên',
          },
          súp: {
               patterns: [/\bsúp\b/, /\bsoup\b/, /canh/],
               searchTerm: 'súp',
          },
     };

     for (const [ingredient, config] of Object.entries(ingredientKeywords)) {
          for (const pattern of config.patterns) {
               if (pattern.test(originalLower)) {
                    return {
                         type: 'ingredient',
                         value: config.searchTerm, // Dùng từ có dấu để search
                         displayName: ingredient,
                         icon: getIngredientIcon(ingredient),
                    };
               }
          }
     }

     // 5. MỤC ĐÍCH SỬ DỤNG
     match = normalized.match(/(\d+)\s*người|nhóm|nhom|đông người|dong nguoi|party|tiệc|tiec/);
     if (match) {
          const people = match[1] ? parseInt(match[1]) : 5;
          return { type: 'group', value: people };
     }

     if (normalized.match(/cặp đôi|cap doi|hai người|2 người|romantic|lãng mạn|lang man/)) {
          return { type: 'couple' };
     }

     if (normalized.match(/gia đình|gia dinh|trẻ em|tre em|family/)) {
          return { type: 'family' };
     }

     // 6. TÌM KIẾM THEO TÊN MÓN
     if (normalized.match(/tìm|tim|gợi ý|goi y|muốn|muon|thích|thich|có|co|món|mon/)) {
          // Lọc bỏ stop words
          const stopWords = ['tìm', 'tim', 'gợi', 'goi', 'ý', 'y', 'muốn', 'muon', 'thích', 'thich', 'món', 'mon', 'có', 'co', 'gì', 'gi', 'không', 'khong'];
          const words = normalized.split(/\s+/).filter((w) => !stopWords.includes(w) && w.length > 1);

          if (words.length > 0) {
               return { type: 'search', value: words.join(' ') };
          }
     }

     // 7. TÌM KIẾM TỔNG QUÁT
     return { type: 'general', value: normalized };
}

// ✅ THÊM HÀM PHỤ: Lấy icon cho nguyên liệu
function getIngredientIcon(ingredient) {
     const icons = {
          bò: '🐄',
          gà: '🐔',
          cá: '🐟',
          heo: '🐷',
          tôm: '🦐',
          cua: '🦀',
          lẩu: '🍲',
          nướng: '🔥',
          xào: '🍳',
          chiên: '🍤',
          súp: '🥣',
     };
     return icons[ingredient] || '🍽️';
}

// Tạo câu trả lời thông minh v3
function generateSmartResponse(intent, dishes, stats) {
     let message = '';

     switch (intent.type) {
          case 'greeting':
               message = `👋 Xin chào! Tôi là trợ lý ảo của nhà hàng Hương Sen.\n\n`;
               message += `Tôi có thể giúp bạn:\n`;
               message += `• Tìm món theo giá (VD: "dưới 100k")\n`;
               message += `• Gợi ý món chính, khai vị, tráng miệng, đồ uống\n`;
               message += `• Tìm món theo nguyên liệu (VD: "món bò", "món gà")\n`;
               message += `• Tìm món không cay, món chay, hải sản\n`;
               message += `• Tư vấn cho nhóm/gia đình\n\n`;
               message += `Bạn muốn tìm món gì? 😊`;
               return message;

          case 'help':
               message = `💡 Hướng dẫn sử dụng:\n\n`;
               message += `📌 Tìm theo giá:\n`;
               message += `- "Dưới 50k", "Trên 100k"\n`;
               message += `- "Từ 50k đến 100k"\n\n`;
               message += `📌 Tìm theo loại:\n`;
               message += `- "Món chính", "Khai vị", "Tráng miệng", "Đồ uống"\n\n`;
               message += `📌 Tìm theo nguyên liệu:\n`;
               message += `- "Món bò", "Món gà", "Món cá", "Lẩu", "Nướng"\n\n`;
               message += `📌 Tìm theo đặc điểm:\n`;
               message += `- "Không cay", "Món cay", "Món chay", "Hải sản"\n\n`;
               message += `📌 Tìm theo tên:\n`;
               message += `- "Tìm lẩu", "Có bánh gì", "Nước ngọt"`;
               return message;

          case 'price_under':
               message = `💸 Các món dưới ${formatPrice(intent.value)}:`;
               break;

          case 'price_over':
               message = `⭐ Các món trên ${formatPrice(intent.value)}:`;
               break;

          case 'price_range':
               message = `💰 Các món từ ${formatPrice(intent.min)} đến ${formatPrice(intent.max)}:`;
               break;

          case 'price_exact':
               message = `💰 Các món khoảng ${formatPrice(intent.value)}:`;
               break;

          case 'category':
               message = `${intent.emoji} Gợi ý ${intent.value}:`;
               break;

          case 'feature_no_spicy':
               message = `😌 Các món không cay (bao gồm bánh, tráng miệng):`;
               break;

          // ✅ SỬA: Thông báo cho món cay
          case 'feature_spicy':
               message = `🌶️ Các món cay (từ danh mục món cay & món chính):`;
               break;

          case 'feature':
               message = `${intent.icon} Gợi ý món ${intent.value}:`;
               break;

          // ✅ THÊM: Thông báo cho tìm theo nguyên liệu
          case 'ingredient':
               message = `${intent.icon} Các món ${intent.value}:`;
               break;

          case 'group':
               const people = intent.value;
               message = `👥 Gợi ý cho nhóm ${people} người:\n\n`;
               message += `💰 Ngân sách tham khảo: ${formatPrice(people * 150000)}\n`;
               message += `Nên chọn món lẩu, nướng hoặc combo:`;
               break;

          case 'couple':
               message = `💑 Gợi ý cho cặp đôi:\n\n`;
               message += `✨ Các món lãng mạn, nhẹ nhàng\n`;
               message += `💰 Ngân sách: 300k-500k`;
               break;

          case 'family':
               message = `👨‍👩‍👧‍👦 Gợi ý cho gia đình:\n\n`;
               message += `🍽️ Món đa dạng, phù hợp mọi lứa tuổi\n`;
               message += `✅ Ưu tiên món không quá cay`;
               break;

          case 'search':
               message = `🔍 Tìm thấy ${dishes.length} món liên quan đến "${intent.value}":`;
               break;

          case 'general':
               message = `🍜 Có ${dishes.length} món ăn phù hợp.\n\n`;
               message += `💡 Gợi ý: Hãy thử hỏi cụ thể hơn như:\n`;
               message += `- "Món dưới 100k"\n`;
               message += `- "Món bò", "Món gà"\n`;
               message += `- "Món tráng miệng"\n`;
               message += `- "Tìm lẩu"`;
               break;

          default:
               message = `🍜 Đây là một số gợi ý món ăn cho bạn:`;
     }

     // Thêm thống kê nếu có món
     if (dishes.length > 0) {
          const avgPrice = dishes.reduce((sum, d) => sum + d.final_price, 0) / dishes.length;
          message += `\n\n📊 Tìm thấy ${dishes.length} món`;
          message += `\n💰 Giá trung bình: ${formatPrice(avgPrice)}`;
     } else if (stats) {
          message += `\n\n😔 Không tìm thấy món phù hợp`;
          message += `\n\n📊 Tham khảo:`;
          message += `\n• Giá thấp nhất: ${formatPrice(stats.min_price)}`;
          message += `\n• Giá cao nhất: ${formatPrice(stats.max_price)}`;
     }

     return message;
}

// ==================== API ROUTES ====================

// Route tư vấn thông minh v3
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

          // Xử lý các case đặc biệt không cần query database
          if (intent.type === 'greeting' || intent.type === 'help') {
               return res.json({
                    success: true,
                    message: generateSmartResponse(intent, [], stats),
                    dishes: [],
                    stats: {
                         totalDishes: stats.total_dishes,
                         priceRange: {
                              min: stats.min_price,
                              max: stats.max_price,
                              avg: Math.round(stats.avg_price),
                         },
                    },
                    intent: intent.type,
               });
          }

          let dishes = [];
          let searchOptions = { limit: 6 };

          // Xử lý theo từng loại intent
          switch (intent.type) {
               case 'price_exact':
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

               case 'price_range':
                    searchOptions.minPrice = intent.min;
                    searchOptions.maxPrice = intent.max;
                    searchOptions.sortBy = 'price_asc';
                    break;

               case 'category':
                    searchOptions.categoryName = intent.value;
                    break;

               case 'feature_no_spicy':
                    // Tìm món tráng miệng VÀ đồ uống (không cay)
                    searchOptions.categoryNames = ['tráng miệng', 'đồ uống'];
                    searchOptions.limit = 8;
                    break;

               // ✅ SỬA: Món cay → tìm trong "món cay" VÀ "món chính"
               case 'feature_spicy':
                    searchOptions.categoryNames = ['món cay', 'món chính'];
                    searchOptions.keyword = 'cay'; // Tìm thêm trong tên/mô tả
                    searchOptions.limit = 8;
                    break;

               case 'feature':
                    searchOptions.keyword = intent.value;
                    break;

               // ✅ THÊM: Xử lý tìm theo nguyên liệu
               case 'ingredient':
                    searchOptions.keyword = intent.value; // Dùng từ có dấu để tìm chính xác
                    searchOptions.limit = 8;
                    break;

               case 'group':
                    searchOptions.keyword = 'lẩu';
                    searchOptions.limit = 4;
                    break;

               case 'search':
                    searchOptions.keyword = intent.value;
                    break;

               case 'general':
                    // Random món
                    searchOptions.limit = 6;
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
                    price: d.final_price,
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
               intent: intent.type,
          });
     } catch (error) {
          console.error('Chat system error:', error);
          res.status(500).json({
               success: false,
               message: '😔 Xin lỗi, hệ thống đang bận. Vui lòng liên hệ hotline: 078.546.8567',
          });
     }
});

// Route lấy danh sách danh mục
router.get('/categories', async (req, res) => {
     try {
          const categories = await getAllCategories();
          res.json({
               success: true,
               categories: categories,
          });
     } catch (error) {
          console.error('Categories error:', error);
          res.status(500).json({
               success: false,
               message: 'Không thể lấy danh mục',
          });
     }
});

// Route lấy thống kê
router.get('/stats', async (req, res) => {
     try {
          const stats = await getPriceRangeStats();
          const categories = await getAllCategories();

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
