# 🤖 HƯỚNG DẪN SỬ DỤNG CHATBOT TƯ VẤN MÓN ĂN

## 📱 Giới thiệu
Chatbot AI của Hương Sen giúp bạn tìm kiếm và tư vấn món ăn nhanh chóng, thông minh. Chỉ cần gõ câu hỏi theo ngôn ngữ tự nhiên!

---

## 🎯 CÁC TÍNH NĂNG CHÍNH

### 1️⃣ TÌM KIẾM THEO GIÁ

#### 🔸 Tìm món dưới X
**Cách hỏi:**
- "Dưới 50k"
- "Món dưới 100 nghìn"
- "Có gì dưới 200k không"
- "< 50k"

**Ví dụ thực tế:**
```
User: "Dưới 50k"
Bot: 💸 Các món dưới 50k (tiết kiệm):
     📊 Tìm thấy 6 món
     💰 Giá trung bình: 35k
     [Hiển thị danh sách món]
```

#### 🔸 Tìm món trên X
**Cách hỏi:**
- "Trên 100k"
- "Món cao cấp trên 200 nghìn"
- "> 150k"

**Ví dụ thực tế:**
```
User: "Trên 150k"
Bot: ⭐ Các món trên 150k:
     📊 Tìm thấy 4 món
     💰 Giá trung bình: 180k
     [Hiển thị danh sách món]
```

#### 🔸 Tìm món trong khoảng giá
**Cách hỏi:**
- "Từ 50k đến 100k"
- "Khoảng 80k đến 120k"
- "50-100k"

**Ví dụ thực tế:**
```
User: "Từ 70k đến 150k"
Bot: 💰 Các món từ 70k đến 150k:
     📊 Tìm thấy 8 món
     💰 Giá trung bình: 110k
     [Hiển thị danh sách món]
```

---

### 2️⃣ TÌM KIẾM THEO DANH MỤC

#### 🍽️ Món chính
**Cách hỏi:**
- "Món chính"
- "Món mặn"
- "Có món cơm gì"
- "Gợi ý món chính"

**Ví dụ thực tế:**
```
User: "Món chính"
Bot: 🍽️ Gợi ý món chính:
     📊 Tìm thấy 6 món
     💵 Giá mềm (<50k): 2 món
     💰 Trung bình (50k-150k): 3 món
     ⭐ Cao cấp (>150k): 1 món
```

#### 🥗 Món khai vị
**Cách hỏi:**
- "Món khai vị"
- "Khai vị"
- "Gỏi"
- "Salad"
- "Nem"

#### 🍰 Món tráng miệng
**Cách hỏi:**
- "Tráng miệng"
- "Món ngọt"
- "Bánh"
- "Kem"
- "Chè"
- "Dessert"

#### 🥤 Đồ uống
**Cách hỏi:**
- "Đồ uống"
- "Nước uống"
- "Có nước gì"
- "Trà"
- "Cà phê"
- "Sinh tố"

**Ví dụ thực tế:**
```
User: "Có đồ uống gì"
Bot: 🥤 Gợi ý đồ uống:
     📊 Tìm thấy 5 món
     💰 Giá trung bình: 25k
     [Hiển thị nước ngọt, trà, cà phê...]
```

---

### 3️⃣ TÌM KIẾM THEO ĐỘ CAY

#### 😌 Món không cay
**Cách hỏi:**
- "Không cay"
- "K cay"
- "Ko cay"
- "Món nhạt"
- "Ít cay"

**Kết quả:** Hệ thống sẽ gợi ý món tráng miệng + đồ uống

**Ví dụ thực tế:**
```
User: "k cay"
Bot: 😌 Các món không cay (bánh, tráng miệng & đồ uống):
     📊 Tìm thấy 8 món
     💰 Giá trung bình: 35k
     [Hiển thị bánh, kem, nước ngọt...]
```

#### 🌶️ Món cay
**Cách hỏi:**
- "Món cay"
- "Cay"
- "Cay nóng"

---

### 4️⃣ TÌM KIẾM THEO ĐẶC ĐIỂM

#### 🥬 Món chay
**Cách hỏi:**
- "Món chay"
- "Chay"
- "Ăn chay"
- "Không thịt"

#### 🦐 Hải sản
**Cách hỏi:**
- "Hải sản"
- "Tôm"
- "Cua"
- "Cá"
- "Seafood"

---

### 5️⃣ TƯ VẤN THEO MỤC ĐÍCH

#### 👥 Cho nhóm
**Cách hỏi:**
- "Món cho 5 người"
- "Nhóm 8 người"
- "Đi nhóm"
- "Party 10 người"

**Ví dụ thực tế:**
```
User: "Món cho nhóm 6 người"
Bot: 👥 Gợi ý cho nhóm 6 người:
     💰 Ngân sách tham khảo: 900k
     Nên chọn món lẩu, nướng hoặc combo:
     [Hiển thị lẩu, món nướng...]
```

#### 💑 Cho cặp đôi
**Cách hỏi:**
- "Cặp đôi"
- "2 người"
- "Hai người"
- "Lãng mạn"

**Ví dụ thực tế:**
```
User: "Cặp đôi"
Bot: 💑 Gợi ý cho cặp đôi:
     ✨ Các món lãng mạn, nhẹ nhàng
     💰 Ngân sách: 300k-500k
     [Hiển thị món phù hợp]
```

#### 👨‍👩‍👧‍👦 Cho gia đình
**Cách hỏi:**
- "Gia đình"
- "Có trẻ em"
- "Cả nhà"
- "Family"

---

### 6️⃣ TÌM KIẾM THEO TÊN MÓN

**Cách hỏi:**
- "Tìm lẩu"
- "Có bánh gì"
- "Gợi ý phở"
- "Muốn ăn bún"
- "Tìm canh chua"

**Ví dụ thực tế:**
```
User: "Tìm lẩu"
Bot: 🔍 Tìm thấy 3 món liên quan đến "lẩu":
     📊 Tìm thấy 3 món
     💰 Giá trung bình: 180k
     [Lẩu Thái, Lẩu cá, Lẩu nấm...]
```

---

### 7️⃣ CÂU HỎI TỔNG HỢP

**Kết hợp nhiều điều kiện:**

```
❌ SAI: "Tìm món"
✅ ĐÚNG: "Món chay dưới 80k"
✅ ĐÚNG: "Lẩu cho 6 người"
✅ ĐÚNG: "Bánh không cay dưới 50k"
✅ ĐÚNG: "Đồ uống dưới 30k"
```

---

## 🎓 KỊCH BẢN MẪU CHO KHÁCH HÀNG

### 📝 Kịch bản 1: Khách đi 1 mình, ngân sách thấp
```
User: "Xin chào"
Bot: 👋 Xin chào! Tôi là trợ lý ảo...

User: "Dưới 70k"
Bot: 💸 Các món dưới 70k...
     [Hiển thị 6 món phù hợp]

User: "Không cay"
Bot: 😌 Các món không cay...
     [Hiển thị món tráng miệng + đồ uống]

User: Chọn món → Đặt bàn
```

### 📝 Kịch bản 2: Đi nhóm bạn
```
User: "Món cho nhóm 5 người"
Bot: 👥 Gợi ý cho nhóm 5 người...
     [Hiển thị món lẩu, nướng]

User: "Từ 150k đến 250k"
Bot: 💰 Các món từ 150k đến 250k...
     [Hiển thị món phù hợp ngân sách]

User: Chọn món → Đặt bàn
```

### 📝 Kịch bản 3: Đi gia đình có trẻ em
```
User: "Gia đình"
Bot: 👨‍👩‍👧‍👦 Gợi ý cho gia đình...
     
User: "Không cay"
Bot: 😌 Các món không cay...
     [Món tráng miệng + đồ uống]

User: "Món chính"
Bot: 🍽️ Gợi ý món chính...
     [Món phù hợp cả nhà]
```

### 📝 Kịch bản 4: Hẹn hò cặp đôi
```
User: "Cặp đôi"
Bot: 💑 Gợi ý cho cặp đôi...

User: "Tráng miệng"
Bot: 🍰 Gợi ý món tráng miệng...
     [Bánh, kem lãng mạn]

User: "Đồ uống"
Bot: 🥤 Gợi ý đồ uống...
```

### 📝 Kịch bản 5: Khách muốn ăn chay
```
User: "Món chay"
Bot: 🥬 Gợi ý món chay...

User: "Dưới 100k"
Bot: 💸 Các món dưới 100k...
     [Lọc món chay theo giá]
```

### 📝 Kịch bản 6: Khách không biết hỏi gì
```
User: "Giúp tôi"
Bot: 💡 Hướng dẫn sử dụng:
     📌 Tìm theo giá: "Dưới 50k"...
     📌 Tìm theo loại: "Món chính"...
     📌 Tìm theo đặc điểm: "Không cay"...

User: "Món chính"
Bot: 🍽️ Gợi ý món chính...
```

---

## ⚡ MẸO SỬ DỤNG HIỆU QUẢ

### ✅ NÊN:
1. **Hỏi cụ thể:** "Dưới 100k" thay vì "Rẻ"
2. **Kết hợp điều kiện:** "Món chay dưới 80k"
3. **Dùng số người:** "Nhóm 5 người" thay vì "Đi đông"
4. **Hỏi từng bước:** Hỏi giá → Hỏi loại → Chọn món

### ❌ TRÁNH:
1. ❌ Câu quá mơ hồ: "Ngon gì"
2. ❌ Câu quá dài: "Tôi muốn tìm món ăn ngon mà không cay..."
3. ❌ Viết tắt khó hiểu: "mn cy"
4. ❌ Hỏi ngoài phạm vi: "Địa chỉ nhà hàng"

---

## 📞 HỖ TRỢ THÊM

**Nếu chatbot không hiểu hoặc không tìm thấy món:**
- 📱 Hotline: **078.546.8567**
- 💬 Hỏi lại cách khác: "Món tráng miệng" → "Bánh"
- 🔄 Thử các từ khóa tương tự

---

## 🎯 TỔNG KẾT CÁC CÂU HỎI PHỔ BIẾN

| Mục đích | Câu hỏi mẫu | Kết quả |
|----------|-------------|---------|
| Tìm theo giá | "Dưới 50k" | Món ≤ 50,000đ |
| Tìm theo loại | "Món chính" | Món mặn, cơm |
| Không cay | "k cay" | Bánh + Nước |
| Nhóm đông | "5 người" | Lẩu, nướng |
| Tìm tên món | "Tìm lẩu" | Các loại lẩu |
| Trợ giúp | "Giúp tôi" | Hướng dẫn |

---

## 🌟 LƯU Ý QUAN TRỌNG

1. **Chatbot chỉ tư vấn món ăn**, không xử lý:
   - ❌ Đặt bàn (cần vào trang đặt bàn)
   - ❌ Thanh toán
   - ❌ Khiếu nại/Phản hồi
   - ❌ Thông tin địa chỉ/giờ mở cửa

2. **Giá hiển thị** là giá sau khi giảm (nếu có)

3. **Món hiển thị** là món đang còn phục vụ (status = 1)

4. **Lịch sử chat** được lưu trong phiên làm việc

---

🎉 **Chúc bạn có trải nghiệm tuyệt vời với chatbot Hương Sen!**