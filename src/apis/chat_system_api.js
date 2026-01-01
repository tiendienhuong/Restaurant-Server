const express = require('express');
const router = express.Router();
const connection = require('../../index');

// ==================== UTILITY FUNCTIONS ====================

function normalizeVietnamese(str) {
     return str.normalize('NFC').toLowerCase().trim();
}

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

function formatPrice(price) {
     if (price >= 1000000) return `${(price / 1000000).toFixed(1)} triệu`;
     return `${(price / 1000).toFixed(0)}k`;
}

// ==================== DATABASE QUERIES V4 ====================

async function smartSearchDishes(options = {}) {
     return new Promise((resolve, reject) => {
          const { keyword, categoryName, categoryNames, minPrice, maxPrice, excludeIds = [], limit = 8, sortBy = 'random' } = options;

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

          // Tìm theo nhiều danh mục
          if (categoryNames && categoryNames.length > 0) {
               const conditions = categoryNames.map(() => `LOWER(pc.name) LIKE ?`).join(' OR ');
               sql += ` AND (${conditions})`;
               categoryNames.forEach((cat) => params.push(`%${cat.toLowerCase()}%`));
          } else if (categoryName) {
               sql += ` AND LOWER(pc.name) LIKE ?`;
               params.push(`%${categoryName.toLowerCase()}%`);
          }

          // Tìm theo từ khóa
          if (keyword) {
               sql += ` AND (LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ?)`;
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

async function getAllCategories() {
     return new Promise((resolve, reject) => {
          connection.query(`SELECT id, name FROM product_categories WHERE status = 1 ORDER BY name ASC`, (err, results) => {
               if (err) reject(err);
               else resolve(results);
          });
     });
}

async function getPriceRangeStats() {
     return new Promise((resolve, reject) => {
          connection.query(
               `SELECT 
                    MIN(CASE WHEN sale_price > 0 THEN price - sale_price ELSE price END) as min_price,
                    MAX(CASE WHEN sale_price > 0 THEN price - sale_price ELSE price END) as max_price,
                    AVG(CASE WHEN sale_price > 0 THEN price - sale_price ELSE price END) as avg_price,
                    COUNT(*) as total_dishes
               FROM products WHERE status = 1`,
               (err, results) => {
                    if (err) reject(err);
                    else resolve(results[0]);
               }
          );
     });
}

// ==================== AI INTENT ANALYSIS V4 ====================

function analyzeIntent(message) {
     const normalized = normalizeVietnamese(message);
     const originalLower = message.toLowerCase();

     // 1. CHÀO HỎI
     if (normalized.match(/^(xin chào|chào|hello|hi|hey|chao|alo|dạ|vâng)$/)) {
          return { type: 'greeting', confidence: 1.0 };
     }

     // 2. TRỢ GIÚP
     if (normalized.match(/giúp|hỗ trợ|help|hướng dẫn|hdsd|cách dùng|không biết|huong dan/)) {
          return { type: 'help', confidence: 1.0 };
     }

     // 3. XEM MENU/TẤT CẢ MÓN
     if (normalized.match(/xem menu|tất cả món|all|toàn bộ|danh sách món|có món gì|co mon gi|menu la gi/)) {
          return { type: 'show_all', confidence: 0.9 };
     }

     // 4. PHÂN TÍCH GIÁ THÔNG MINH
     let priceMatch;

     // Rẻ nhất
     if (normalized.match(/rẻ nhất|re nhat|giá rẻ|gia re|tiết kiệm|tiet kiem|bình dân|binh dan|sinh viên|sinh vien/)) {
          return { type: 'price_cheapest', confidence: 0.95 };
     }

     // Đắt nhất / Cao cấp
     if (normalized.match(/đắt nhất|dat nhat|cao cấp|cao cap|sang trọng|sang trong|vip|premium|đặc biệt|dac biet/)) {
          return { type: 'price_expensive', confidence: 0.95 };
     }

     // Dưới X
     priceMatch = originalLower.match(/(?:dưới|duoi|<|nhỏ hơn|nho hon|ít hơn|it hon)\s*(\d+)\s*(k|nghìn|ngàn|triệu|tr)?/i);
     if (priceMatch) {
          let price = parseInt(priceMatch[1]);
          if (priceMatch[2] && priceMatch[2].match(/triệu|tr/i)) price *= 1000000;
          else price *= 1000;
          return { type: 'price_under', value: price, confidence: 1.0 };
     }

     // Trên X
     priceMatch = originalLower.match(/(?:trên|tren|>|lớn hơn|lon hon|nhiều hơn|nhieu hon)\s*(\d+)\s*(k|nghìn|ngàn|triệu|tr)?/i);
     if (priceMatch) {
          let price = parseInt(priceMatch[1]);
          if (priceMatch[2] && priceMatch[2].match(/triệu|tr/i)) price *= 1000000;
          else price *= 1000;
          return { type: 'price_over', value: price, confidence: 1.0 };
     }

     // Khoảng X đến Y
     priceMatch = originalLower.match(/(?:từ|tu|khoảng)\s*(\d+)\s*(?:đến|den|-|to)\s*(\d+)\s*(k|nghìn|ngàn|triệu|tr)?/i);
     if (priceMatch) {
          let minPrice = parseInt(priceMatch[1]);
          let maxPrice = parseInt(priceMatch[2]);
          if (priceMatch[3] && priceMatch[3].match(/triệu|tr/i)) {
               minPrice *= 1000000;
               maxPrice *= 1000000;
          } else {
               minPrice *= 1000;
               maxPrice *= 1000;
          }
          return { type: 'price_range', min: minPrice, max: maxPrice, confidence: 1.0 };
     }

     // Giá chính xác
     priceMatch = originalLower.match(/(?:giá|gia)?\s*(\d+)\s*(k|nghìn|ngàn|triệu|tr)/i);
     if (priceMatch) {
          let price = parseInt(priceMatch[1]);
          if (priceMatch[2].match(/triệu|tr/i)) price *= 1000000;
          else price *= 1000;
          return { type: 'price_exact', value: price, confidence: 0.9 };
     }

     // 5. DANH MỤC MÓN ĂN
     const categoryMap = {
          'món chính': {
               patterns: [/món chính|mon chinh|món mặn|mon man|^cơm$|^com$|cơm văn phòng|com van phong|ăn chính|an chinh/],
               emoji: '🍽️',
          },
          'món khai vị': {
               patterns: [/khai vị|khai vi|món khai vi|gỏi|goi|salad|nem|chả giò|cha gio|khai vi la gi/],
               emoji: '🥗',
          },
          'món tráng miệng': {
               patterns: [/tráng miệng|trang mieng|dessert|món ngọt|mon ngot|bánh|banh|kem|chè|che|trang mieng la gi/],
               emoji: '🍰',
          },
          'đồ uống': {
               patterns: [/đồ uống|do uong|nước|nuoc|^uống|^uong|trà|tra|cà phê|ca phe|cafe|nước ngọt|nuoc ngot|sinh tố|sinh to|đồ uống có gì|do uong co gi/],
               emoji: '🥤',
          },
     };

     for (const [category, config] of Object.entries(categoryMap)) {
          for (const pattern of config.patterns) {
               if (pattern.test(normalized)) {
                    return {
                         type: 'category',
                         value: category,
                         emoji: config.emoji,
                         confidence: 0.95,
                    };
               }
          }
     }

     // 6. ĐẶC ĐIỂM MÓN ĂN
     // Không cay (ưu tiên cao)
     if (normalized.match(/(?:không|khong|ko|k)\s*cay|nhạt|nhat|không매운/)) {
          return { type: 'feature_no_spicy', icon: '😌', confidence: 1.0 };
     }

     // Món cay
     if (originalLower.match(/\bcay\b|매운|spicy|nóng|매워/)) {
          return { type: 'feature_spicy', icon: '🌶️', confidence: 0.95 };
     }

     // Món chay
     if (normalized.match(/chay|vegetarian|vegan|rau|ăn chay|an chay/)) {
          return { type: 'feature_vegetarian', icon: '🥬', confidence: 0.95 };
     }

     // Hải sản
     if (normalized.match(/hải sản|hai san|seafood|tôm|tom|cua|ghẹ|ghe|sò|so|ốc|oc|mực|muc/)) {
          return { type: 'feature_seafood', icon: '🦐', confidence: 0.95 };
     }

     // 7. NGUYÊN LIỆU/LOẠI THỰC PHẨM (Dùng regex chính xác)
     const ingredientMap = {
          bò: {
               patterns: [/\bbò\b/, /\bbeef\b/, /thịt bò/, /bắp bò/, /nạm bò/, /sườn bò/, /bò kho/, /bò lúc lắc/, /bò xào/, /bò nướng/],
               icon: '🐄',
          },
          gà: {
               patterns: [/\bgà\b/, /\bchicken\b/, /thịt gà/, /gà rán/, /gà chiên/, /gà nướng/, /gà xào/, /gà kho/],
               icon: '🐔',
          },
          cá: {
               patterns: [/\bcá\b/, /\bfish\b/, /cá hồi/, /cá thu/, /cá chiên/, /cá kho/, /cá nướng/],
               icon: '🐟',
          },
          heo: {
               patterns: [/\bheo\b/, /\blợn\b/, /\bpork\b/, /thịt heo/, /thịt lợn/, /sườn heo/, /ba chỉ/, /heo quay/],
               icon: '🐷',
          },
          tôm: {
               patterns: [/\btôm\b/, /\bshrimp\b/, /tôm hùm/, /tôm càng/, /tôm sú/, /tôm rang/],
               icon: '🦐',
          },
          cua: {
               patterns: [/\bcua\b/, /\bcrab\b/, /ghẹ/],
               icon: '🦀',
          },
          lẩu: {
               patterns: [/\blẩu\b/, /\bhotpot\b/, /lẩu gà/, /lẩu hải sản/, /lẩu bò/],
               icon: '🍲',
          },
          nướng: {
               patterns: [/nướng/, /\bbbq\b/, /\bgrill\b/, /xiên nướng/, /nướng than/],
               icon: '🔥',
          },
          xào: {
               patterns: [/xào/, /stir fry/],
               icon: '🍳',
          },
          chiên: {
               patterns: [/chiên/, /rán/, /\bfried\b/],
               icon: '🍤',
          },
          súp: {
               patterns: [/\bsúp\b/, /\bsoup\b/, /canh/],
               icon: '🥣',
          },
          mì: {
               patterns: [/\bmì\b/, /\bmi\b/, /noodle/, /phở/, /pho/, /bún/, /bun/, /miến/, /mien/],
               icon: '🍜',
          },
     };

     for (const [ingredient, config] of Object.entries(ingredientMap)) {
          for (const pattern of config.patterns) {
               if (pattern.test(originalLower)) {
                    return {
                         type: 'ingredient',
                         value: ingredient,
                         icon: config.icon,
                         confidence: 0.95,
                    };
               }
          }
     }

     // 8. MỤC ĐÍCH/HOÀN CẢNH
     // Nhóm đông người
     const groupMatch = normalized.match(/(\d+)\s*người|nhóm|nhom|đông người|dong nguoi|party|tiệc|tiec/);
     if (groupMatch) {
          const people = groupMatch[1] ? parseInt(groupMatch[1]) : 5;
          return { type: 'group', value: people, confidence: 0.9 };
     }

     // Cặp đôi
     if (normalized.match(/cặp đôi|cap doi|hai người|2 người|romantic|lãng mạn|lang man|date/)) {
          return { type: 'couple', confidence: 0.9 };
     }

     // Gia đình
     if (normalized.match(/gia đình|gia dinh|trẻ em|tre em|family|cả nhà|ca nha/)) {
          return { type: 'family', confidence: 0.9 };
     }

     // Ăn nhanh
     if (normalized.match(/nhanh|fast|giao nhanh|ship nhanh|vội|voi|gấp|gap/)) {
          return { type: 'quick', confidence: 0.85 };
     }

     // 9. MÓN PHỔ BIẾN/BÁN CHẠY
     if (normalized.match(/phổ biến|pho bien|bán chạy|ban chay|nhiều người|nhieu nguoi|bestseller|nổi tiếng|noi tieng|hot/)) {
          return { type: 'popular', confidence: 0.9 };
     }

     // 10. TÌM KIẾM THEO TÊN (Lọc stop words)
     if (normalized.match(/tìm|tim|gợi ý|goi y|muốn|muon|thích|thich|có|co|món|mon|cho|gi/)) {
          const stopWords = ['tìm', 'tim', 'gợi', 'goi', 'ý', 'y', 'muốn', 'muon', 'thích', 'thich', 'món', 'mon', 'có', 'co', 'gì', 'gi', 'không', 'khong', 'cho', 'tôi', 'toi', 'mình', 'minh'];
          const words = normalized.split(/\s+/).filter((w) => !stopWords.includes(w) && w.length > 1);

          if (words.length > 0) {
               return { type: 'search', value: words.join(' '), confidence: 0.7 };
          }
     }

     // 11. TÌM KIẾM TỔNG QUÁT
     return { type: 'general', value: normalized, confidence: 0.5 };
}

// ==================== SMART RESPONSE GENERATOR V4 ====================

function generateSmartResponse(intent, dishes, stats) {
     let message = '';
     let suggestions = [];

     switch (intent.type) {
          case 'greeting':
               message = `👋 **Xin chào! Chào mừng bạn đến với Hương Sen!**\n\n`;
               message += `🤖 Tôi là trợ lý AI, có thể giúp bạn:\n\n`;
               message += `✨ **Tìm món ăn nhanh chóng:**\n`;
               message += `   • Theo giá: "dưới 100k", "từ 50k đến 150k"\n`;
               message += `   • Theo loại: "món chính", "đồ uống", "tráng miệng"\n`;
               message += `   • Theo nguyên liệu: "món bò", "món gà", "lẩu"\n`;
               message += `   • Theo độ cay: "món cay", "không cay"\n\n`;
               message += `💡 **Hãy thử hỏi tôi bất cứ điều gì!**`;

               suggestions = ['Món dưới 100k', 'Món bò', 'Tráng miệng', 'Món không cay', 'Xem menu'];
               break;

          case 'help':
               message = `💡 **HƯỚNG DẪN SỬ DỤNG CHATBOT**\n\n`;
               message += `🔍 **1. Tìm theo giá:**\n`;
               message += `   • "Rẻ nhất", "Dưới 50k", "Từ 50k đến 100k"\n\n`;
               message += `🍽️ **2. Tìm theo loại món:**\n`;
               message += `   • "Món chính", "Khai vị", "Tráng miệng", "Đồ uống"\n\n`;
               message += `🥩 **3. Tìm theo nguyên liệu:**\n`;
               message += `   • "Món bò", "Món gà", "Hải sản", "Lẩu"\n\n`;
               message += `🌶️ **4. Tìm theo đặc điểm:**\n`;
               message += `   • "Món cay", "Không cay", "Món chay"\n\n`;
               message += `👥 **5. Tìm theo hoàn cảnh:**\n`;
               message += `   • "Cho 5 người", "Cho gia đình", "Phổ biến"\n\n`;
               message += `📝 **6. Tìm theo tên:**\n`;
               message += `   • "Tìm phở", "Có bánh gì", "Nước ngọt"`;

               suggestions = ['Món rẻ nhất', 'Món phổ biến', 'Xem menu', 'Món bò'];
               break;

          case 'show_all':
               message = `📋 **DANH SÁCH TẤT CẢ MÓN ĂN**\n\n`;
               message += `🍽️ Tổng số món: **${stats.total_dishes}** món\n`;
               message += `💰 Giá từ: **${formatPrice(stats.min_price)}** - **${formatPrice(stats.max_price)}**\n\n`;
               message += `📌 Gợi ý: Hãy thử lọc theo danh mục để tìm nhanh hơn!`;
               suggestions = ['Món chính', 'Đồ uống', 'Tráng miệng', 'Món dưới 100k'];
               break;

          case 'price_cheapest':
               message = `💸 **MÓN ĂN RẺ NHẤT**\n\n`;
               message += `✨ Tiết kiệm mà vẫn ngon!`;
               suggestions = ['Món dưới 50k', 'Món chay', 'Đồ uống'];
               break;

          case 'price_expensive':
               message = `⭐ **MÓN ĂN CAO CẤP**\n\n`;
               message += `🌟 Những món đặc biệt nhất của chúng tôi!`;
               suggestions = ['Hải sản', 'Lẩu', 'Món bò'];
               break;

          case 'price_under':
               message = `💸 **Các món dưới ${formatPrice(intent.value)}**`;
               suggestions = ['Rẻ hơn nữa', 'Món chính', 'Đồ uống'];
               break;

          case 'price_over':
               message = `⭐ **Các món trên ${formatPrice(intent.value)}**`;
               suggestions = ['Cao cấp hơn', 'Hải sản', 'Lẩu'];
               break;

          case 'price_range':
               message = `💰 **Các món từ ${formatPrice(intent.min)} đến ${formatPrice(intent.max)}**`;
               suggestions = ['Món chính', 'Tráng miệng', 'Đồ uống'];
               break;

          case 'price_exact':
               message = `💰 **Các món khoảng ${formatPrice(intent.value)}**`;
               suggestions = ['Món bò', 'Món gà', 'Hải sản'];
               break;

          case 'category':
               message = `${intent.emoji} **GỢI Ý ${intent.value.toUpperCase()}**`;
               suggestions = getRelatedSuggestions(intent.value);
               break;

          case 'feature_no_spicy':
               message = `😌 **CÁC MÓN KHÔNG CAY**\n\n`;
               message += `🥗 Nhẹ nhàng, phù hợp mọi người!`;
               suggestions = ['Tráng miệng', 'Đồ uống', 'Món chay'];
               break;

          case 'feature_spicy':
               message = `🌶️ **CÁC MÓN CAY**\n\n`;
               message += `🔥 Đậm đà, cay nồng!`;
               suggestions = ['Món bò', 'Lẩu', 'Không cay'];
               break;

          case 'feature_vegetarian':
               message = `🥬 **MÓN CHAY**\n\n`;
               message += `🌱 Healthy & Tasty!`;
               suggestions = ['Không cay', 'Tráng miệng', 'Đồ uống'];
               break;

          case 'feature_seafood':
               message = `🦐 **HẢI SẢN TƯƠI NGON**\n\n`;
               message += `🌊 Tươi sống từ biển!`;
               suggestions = ['Lẩu hải sản', 'Cao cấp', 'Cho nhóm'];
               break;

          case 'ingredient':
               message = `${intent.icon} **CÁC MÓN ${intent.value.toUpperCase()}**`;
               suggestions = getIngredientSuggestions(intent.value);
               break;

          case 'group':
               const people = intent.value;
               message = `👥 **GỢI Ý CHO NHÓM ${people} NGƯỜI**\n\n`;
               message += `💰 Ngân sách: **${formatPrice(people * 100000)}** - **${formatPrice(people * 200000)}**\n`;
               message += `🍲 Nên chọn: Lẩu, món nướng, combo`;
               suggestions = ['Lẩu', 'Món nướng', 'Hải sản', 'Đồ uống'];
               break;

          case 'couple':
               message = `💑 **GỢI Ý CHO CẶP ĐÔI**\n\n`;
               message += `✨ Lãng mạn & Ấm cúng\n`;
               message += `💰 Ngân sách: 300k - 500k`;
               suggestions = ['Món cao cấp', 'Tráng miệng', 'Đồ uống'];
               break;

          case 'family':
               message = `👨‍👩‍👧‍👦 **GỢI Ý CHO GIA ĐÌNH**\n\n`;
               message += `🍽️ Đa dạng, phù hợp mọi lứa tuổi\n`;
               message += `✅ Không quá cay, dinh dưỡng`;
               suggestions = ['Không cay', 'Lẩu', 'Món chính', 'Đồ uống'];
               break;

          case 'quick':
               message = `⚡ **MÓN ĂN NHANH**\n\n`;
               message += `🚀 Phục vụ & giao hàng nhanh!`;
               suggestions = ['Cơm', 'Mì', 'Đồ uống'];
               break;

          case 'popular':
               message = `🔥 **MÓN PHỔ BIẾN - BÁN CHẠY**\n\n`;
               message += `⭐ Được khách hàng yêu thích nhất!`;
               suggestions = ['Món bò', 'Lẩu', 'Tráng miệng'];
               break;

          case 'search':
               message = `🔍 **Tìm kiếm: "${intent.value}"**`;
               suggestions = ['Món bò', 'Món gà', 'Tráng miệng', 'Đồ uống'];
               break;

          case 'general':
               message = `🍜 **MÓN ĂN GỢI Ý**\n\n`;
               message += `💡 Thử hỏi cụ thể hơn:\n`;
               message += `   • "Món dưới 100k"\n`;
               message += `   • "Món bò", "Món gà"\n`;
               message += `   • "Tráng miệng"\n`;
               message += `   • "Xem menu"`;
               suggestions = ['Món rẻ nhất', 'Món bò', 'Tráng miệng', 'Xem menu'];
               break;

          default:
               message = `🍽️ **GỢI Ý MÓN ĂN**`;
               suggestions = ['Món chính', 'Đồ uống', 'Tráng miệng'];
     }

     // Thêm thống kê nếu có món
     if (dishes.length > 0) {
          const avgPrice = dishes.reduce((sum, d) => sum + d.final_price, 0) / dishes.length;
          message += `\n\n📊 **Tìm thấy ${dishes.length} món**`;
          message += `\n💰 Giá TB: **${formatPrice(avgPrice)}**`;
     } else if (dishes.length === 0 && intent.type !== 'greeting' && intent.type !== 'help' && intent.type !== 'show_all') {
          message += `\n\n😔 **Không tìm thấy món phù hợp**`;
          message += `\n\n💡 **Thử các gợi ý sau:**`;
     }

     return { message, suggestions };
}

// Hàm gợi ý liên quan
function getRelatedSuggestions(category) {
     const suggestionMap = {
          'món chính': ['Món bò', 'Món gà', 'Hải sản', 'Dưới 100k'],
          'món khai vị': ['Salad', 'Nem', 'Chả giò', 'Tráng miệng'],
          'món tráng miệng': ['Bánh', 'Kem', 'Chè', 'Đồ uống'],
          'đồ uống': ['Trà', 'Cà phê', 'Sinh tố', 'Tráng miệng'],
     };
     return suggestionMap[category] || ['Xem thêm', 'Menu', 'Giá rẻ'];
}

function getIngredientSuggestions(ingredient) {
     const suggestionMap = {
          bò: ['Bò nướng', 'Bò xào', 'Lẩu bò', 'Phở bò'],
          gà: ['Gà rán', 'Gà nướng', 'Lẩu gà', 'Cơm gà'],
          cá: ['Cá nướng', 'Cá chiên', 'Lẩu cá', 'Cá kho'],
          lẩu: ['Lẩu bò', 'Lẩu gà', 'Lẩu hải sản', 'Cho nhóm'],
     };
     return suggestionMap[ingredient] || ['Món chính', 'Đồ uống', 'Tráng miệng'];
}

// ==================== API ROUTES V4 ====================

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
          const stats = await getPriceRangeStats();

          // Xử lý các case không cần query database
          if (intent.type === 'greeting' || intent.type === 'help') {
               const response = generateSmartResponse(intent, [], stats);
               return res.json({
                    success: true,
                    message: response.message,
                    dishes: [],
                    suggestions: response.suggestions,
                    stats: {
                         totalDishes: stats.total_dishes,
                         priceRange: {
                              min: stats.min_price,
                              max: stats.max_price,
                              avg: Math.round(stats.avg_price),
                         },
                    },
                    intent: intent.type,
                    confidence: intent.confidence,
               });
          }

          let dishes = [];
          let searchOptions = { limit: 8 };

          // Xử lý theo từng loại intent
          switch (intent.type) {
               case 'show_all':
                    searchOptions.limit = 12;
                    searchOptions.sortBy = 'popular';
                    break;

               case 'price_cheapest':
                    searchOptions.maxPrice = stats.min_price * 1.5;
                    searchOptions.sortBy = 'price_asc';
                    searchOptions.limit = 8;
                    break;

               case 'price_expensive':
                    searchOptions.minPrice = stats.max_price * 0.7;
                    searchOptions.sortBy = 'price_desc';
                    searchOptions.limit = 8;
                    break;

               case 'price_exact':
                    searchOptions.minPrice = intent.value * 0.7;
                    searchOptions.maxPrice = intent.value * 1.3;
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
                    searchOptions.sortBy = 'popular';
                    break;

               case 'feature_no_spicy':
                    searchOptions.categoryNames = ['món tráng miệng', 'đồ uống', 'món khai vị'];
                    searchOptions.limit = 10;
                    break;

               case 'feature_spicy':
                    searchOptions.categoryNames = ['món cay', 'món chính'];
                    searchOptions.keyword = 'cay';
                    searchOptions.limit = 10;
                    break;

               case 'feature_vegetarian':
                    searchOptions.keyword = 'chay';
                    searchOptions.limit = 8;
                    break;

               case 'feature_seafood':
                    searchOptions.keyword = 'hải sản';
                    searchOptions.sortBy = 'price_desc';
                    searchOptions.limit = 8;
                    break;

               case 'ingredient':
                    searchOptions.keyword = intent.value;
                    searchOptions.sortBy = 'popular';
                    searchOptions.limit = 10;
                    break;

               case 'group':
                    searchOptions.keyword = 'lẩu';
                    searchOptions.sortBy = 'price_desc';
                    searchOptions.limit = 6;
                    break;

               case 'couple':
                    searchOptions.minPrice = 100000;
                    searchOptions.maxPrice = 300000;
                    searchOptions.sortBy = 'price_desc';
                    searchOptions.limit = 6;
                    break;

               case 'family':
                    searchOptions.categoryNames = ['món chính', 'món khai vị'];
                    searchOptions.sortBy = 'popular';
                    searchOptions.limit = 10;
                    break;

               case 'quick':
                    searchOptions.categoryNames = ['món chính', 'đồ uống'];
                    searchOptions.sortBy = 'popular';
                    searchOptions.limit = 8;
                    break;

               case 'popular':
                    searchOptions.sortBy = 'popular';
                    searchOptions.limit = 10;
                    break;

               case 'search':
                    searchOptions.keyword = intent.value;
                    searchOptions.sortBy = 'popular';
                    searchOptions.limit = 8;
                    break;

               case 'general':
                    searchOptions.sortBy = 'random';
                    searchOptions.limit = 8;
                    break;
          }

          // Tìm món ăn
          dishes = await smartSearchDishes(searchOptions);

          // Tạo câu trả lời
          const response = generateSmartResponse(intent, dishes, stats);

          // Format response
          res.json({
               success: true,
               message: response.message,
               dishes: dishes.map((d) => ({
                    id: d.id,
                    name: d.name,
                    price: d.final_price,
                    originalPrice: d.sale_price > 0 ? d.price : null,
                    discount: d.sale_price > 0 ? Math.round((d.sale_price / d.price) * 100) : 0,
                    image: d.image,
                    description: d.description,
                    category: d.category_name,
                    slug: createSlug(d.name),
               })),
               suggestions: response.suggestions,
               stats: {
                    totalDishes: stats.total_dishes,
                    priceRange: {
                         min: stats.min_price,
                         max: stats.max_price,
                         avg: Math.round(stats.avg_price),
                    },
               },
               intent: intent.type,
               confidence: intent.confidence,
          });
     } catch (error) {
          console.error('Chat system error:', error);
          res.status(500).json({
               success: false,
               message: '😔 Xin lỗi, hệ thống đang bận. Vui lòng thử lại sau ít phút hoặc liên hệ hotline: 078.546.8567',
          });
     }
});

// Route lấy gợi ý nhanh
router.get('/quick-suggestions', async (req, res) => {
     try {
          const suggestions = [
               { text: 'Món dưới 100k', icon: '💸', type: 'price' },
               { text: 'Món bò', icon: '🐄', type: 'ingredient' },
               { text: 'Món gà', icon: '🐔', type: 'ingredient' },
               { text: 'Tráng miệng', icon: '🍰', type: 'category' },
               { text: 'Đồ uống', icon: '🥤', type: 'category' },
               { text: 'Món không cay', icon: '😌', type: 'feature' },
               { text: 'Lẩu', icon: '🍲', type: 'ingredient' },
               { text: 'Hải sản', icon: '🦐', type: 'feature' },
               { text: 'Món cá', icon: '🦐', type: 'feature' },
               { text: 'Món phổ biến', icon: '🔥', type: 'popular' },
               { text: 'Xem menu', icon: '📋', type: 'menu' },
          ];

          res.json({
               success: true,
               suggestions,
          });
     } catch (error) {
          console.error('Quick suggestions error:', error);
          res.status(500).json({
               success: false,
               message: 'Không thể lấy gợi ý',
          });
     }
});

// Route lấy danh mục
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
