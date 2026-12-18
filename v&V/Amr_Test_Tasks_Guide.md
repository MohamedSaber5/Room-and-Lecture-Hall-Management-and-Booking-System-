# دليل مهام عمرو — نظام إدارة وحجز القاعات (`ARMS`)

- **المسؤول:** عمرو
- **الـ User Stories المسؤولة عنها:**
  1. **`ARMS-213` (`US-01`)**: المصادقة وإدارة حسابات الموظفين (`FR-001`) — **6 Tests**
  2. **`ARMS-214` (`US-02`)**: التحكم بالصلاحيات وتفويض الأدوار (`FR-002`) — **8 Tests**
- **إجمالي الـ Test Cases:** **14 Black-Box Test Cases** (تغطي 14 Sub-Task تحت `ARMS-213` و`ARMS-214`).
- **النظام المختبر:** `https://aast-rooms.duckdns.org/` (أو النسخة المحلية مع MongoDB + Express).

---

## جدول ملخص الـ 14 Test Case

| # | كود Xray Test | User Story | التكنيك | الأولوية | العنوان |
|---:|---|---|---|---|---|
| 1 | [ARMS-141](https://yshehata047.atlassian.net/browse/ARMS-141) | `ARMS-213` (`US-01`) | Equivalence Partitioning | High | Submit login with both fields empty |
| 2 | [ARMS-142](https://yshehata047.atlassian.net/browse/ARMS-142) | `ARMS-213` (`US-01`) | Equivalence Partitioning | High | Reject invalid login credentials |
| 3 | [ARMS-189](https://yshehata047.atlassian.net/browse/ARMS-189) | `ARMS-213` (`US-01`) | Equivalence Partitioning | High | Admin adds new employee successfully |
| 4 | [ARMS-190](https://yshehata047.atlassian.net/browse/ARMS-190) | `ARMS-213` (`US-01`) | Boundary Value Analysis | High | Reject employee password below 6 characters |
| 5 | [ARMS-191](https://yshehata047.atlassian.net/browse/ARMS-191) | `ARMS-213` (`US-01`) | Equivalence Partitioning | High | Reject duplicate employee ID when admin adds employee |
| 6 | [ARMS-192](https://yshehata047.atlassian.net/browse/ARMS-192) | `ARMS-213` (`US-01`) | Security Testing | High | Block non-admin from calling users management API |
| 7 | [ARMS-143](https://yshehata047.atlassian.net/browse/ARMS-143) | `ARMS-214` (`US-02`) | State Transition | Medium | Redirect employee away from admin route |
| 8 | [ARMS-151](https://yshehata047.atlassian.net/browse/ARMS-151) | `ARMS-214` (`US-02`) | State Transition | High | Logout authenticated user |
| 9 | [ARMS-171](https://yshehata047.atlassian.net/browse/ARMS-171) | `ARMS-214` (`US-02`) | Equivalence Partitioning | Medium | Search employee found |
| 10 | [ARMS-172](https://yshehata047.atlassian.net/browse/ARMS-172) | `ARMS-214` (`US-02`) | Equivalence Partitioning | High | Search employee not found |
| 11 | [ARMS-173](https://yshehata047.atlassian.net/browse/ARMS-173) | `ARMS-214` (`US-02`) | Equivalence Partitioning | High | Delegate temporary admin without end date |
| 12 | [ARMS-174](https://yshehata047.atlassian.net/browse/ARMS-174) | `ARMS-214` (`US-02`) | Equivalence Partitioning | High | Delegate temporary admin with end date |
| 13 | [ARMS-177](https://yshehata047.atlassian.net/browse/ARMS-177) | `ARMS-214` (`US-02`) | State Transition | High | Revoke extra role |
| 14 | [ARMS-193](https://yshehata047.atlassian.net/browse/ARMS-193) | `ARMS-214` (`US-02`) | Boundary Value Analysis | Medium | Reject temp_admin delegation when end date <= start date |

---

## القسم الأول: `ARMS-213` (`US-01` — المصادقة وإدارة الموظفين)

### 1) `ARMS-141` — Submit login with both fields empty
- **الميزة:** التحقق من حقول تسجيل الدخول الفاضية.
- **الخطوات (Action):** افتح صفحة `/login` ← سيب الرقم الوظيفي وكلمة المرور فاضيين ← اضغط «تسجيل الدخول».
- **الـ Input:** `employeeId = ""` | `password = ""`.
- **الـ Expected Output:** ظهور رسالة التحقق: `يرجى إدخال الرقم الوظيفي وكلمة المرور`، وعدم إرسال أي طلب للخادم.
- **Evidence:** Screenshot لرسالة الخطأ على صفحة الدخول.

### 2) `ARMS-142` — Reject invalid login credentials
- **الميزة:** رفض بيانات الدخول الغلط عبر `/api/auth/login` ومقارنتها بـ MongoDB.
- **الخطوات:** افتح صفحة `/login` ← أدخل رقم وظيفي غير صحيح أو كلمة مرور غلط ← اضغط «تسجيل الدخول».
- **الـ Input:** `employeeId = "invalid-user"` | `password = "wrong123"`.
- **الـ Expected Output:** رجوع استجابة `401`، وظهور رسالة خطأ مناسبة، وبقاء المستخدم في صفحة `/login`.
- **Evidence:** Screenshot للرسالة بعد محاولة الدخول.

### 3) `ARMS-189` — Admin adds new employee successfully
- **الميزة:** إضافة موظف جديد بواسطة الأدمن (`AdminEmployees` ← `POST /api/users`).
- **الخطوات:** سجل دخول كأدمن ← افتح صفحة إدارة الموظفين ← اضغط «إضافة موظف» ← املأ البيانات واضغط حفظ.
- **الـ Input:** اسم موظف جديد + رقم وظيفي فريد (مثل `emp_test_99`) + الدور `employee` + كلمة مرور `123456` (6 أحرف أو أكثر).
- **الـ Expected Output:** استجابة `201 Created`، حفظ المستخدم في MongoDB بتشفير `bcrypt`، وظهور الموظف في قائمة الموظفين.
- **Evidence:** Screenshot للموظف الجديد وهو ظاهر في الجدول / رسالة النجاح.

### 4) `ARMS-190` — Reject employee password below 6 characters
- **الميزة:** رفض كلمة مرور أقل من 6 أحرف عند إضافة موظف (`BVA`).
- **الخطوات:** من نافذة إضافة موظف في `AdminEmployees` ← اكتب كل البيانات صح بس كلمة المرور 5 أحرف ← اضغط حفظ.
- **الـ Input:** `password = "12345"` (5 أحرف).
- **الـ Expected Output:** رفض الطلب (`400 Bad Request`) وظهور رسالة: `كلمة المرور يجب أن تكون 6 أحرف على الأقل`.
- **Evidence:** Screenshot لرسالة الخطأ.

### 5) `ARMS-191` — Reject duplicate employee ID when admin adds employee
- **الميزة:** منع الأدمن من إضافة موظف برقم وظيفي مكرر.
- **الخطوات:** من نافذة إضافة موظف ← أدخل رقماً وظيفياً موجوداً مسبقاً في MongoDB ← اضغط حفظ.
- **الـ Input:** `employeeId` مسجل بالفعل في النظام + باقي البيانات سليمة.
- **الـ Expected Output:** رفض الطلب (`409 Conflict`) وظهور رسالة: `الرقم الوظيفي مسجل مسبقاً`.
- **Evidence:** Screenshot لرسالة الخطأ.

### 6) `ARMS-192` — Block non-admin from calling users management API
- **الميزة:** حماية API إدارة الموظفين بالـ Middleware (`requireAdmin`).
- **الخطوات:** سجل دخول بحساب `employee` عادي ← انسخ الـ JWT Token بتاعه ← ابعت طلب `POST /api/users` بالـ Token ده (عبر Postman أو DevTools Console).
- **الـ Input:** JWT Token لدور `employee` + Body لإنشاء مستخدم جديد.
- **الـ Expected Output:** الخادم يرد بـ `403 Forbidden` والرسالة: `غير مصرح: هذه العملية لمسؤول النظام فقط`.
- **Evidence:** Screenshot من DevTools / Postman توضح كود `403`.

---

## القسم الثاني: `ARMS-214` (`US-02` — الصلاحيات وتفويض الأدوار)

### 7) `ARMS-143` — Redirect employee away from admin route
- **الميزة:** حماية مسارات الأدمن (`RoleRouteGuard`) من الموظف العادي.
- **الخطوات:** سجل دخول بحساب `employee` ← اكتب رابط `/admin` (أو `/admin/requests`) في شريط المتصفح واضغط Enter.
- **الـ Input:** جلسة `employee` + محاولة فتح `/admin`.
- **الـ Expected Output:** منع فتح صفحة الأدمن وإعادة التوجيه فوراً لصفحة الموظف المسموحة.
- **Evidence:** Screenshot بعد التوجيه توضح إن الرابط اتغير ومفتحش `/admin`.

### 8) `ARMS-151` — Logout authenticated user
- **الميزة:** تسجيل الخروج ومسح جلسة الـ JWT.
- **الخطوات:** سجل دخول بأي حساب ← من الشريط العلوي/الجانبي اضغط «تسجيل الخروج» (Logout) ← حاول ترجع بالـ Back button أو تفتح `/booking`.
- **الـ Input:** ضغطة على زر Logout.
- **الـ Expected Output:** مسح الـ JWT Token، التحويل لصفحة `/login`، وعدم القدرة على فتح الداشبورد بدون دخول جديد.
- **Evidence:** Screenshot لصفحة `/login` بعد الخروج.

### 9) `ARMS-171` — Search employee found
- **الميزة:** البحث عن موظف موجود في لوحة تفويض الصلاحيات (`AdminDelegation`).
- **الخطوات:** سجل دخول كأدمن ← افتح «تفويض الصلاحيات» ← اكتب اسم أو رقم وظيفي لموظف موجود في مربع البحث.
- **الـ Input:** اسم أو `employeeId` لموظف مسجل في MongoDB.
- **الـ Expected Output:** ظهور الموظف في قائمة الاقتراحات وإمكانية اختياره لفتح خيارات التفويض.
- **Evidence:** Screenshot لقائمة الاقتراحات أو اختيار الموظف.

### 10) `ARMS-172` — Search employee not found
- **الميزة:** البحث عن موظف غير موجود في لوحة تفويض الصلاحيات.
- **الخطوات:** في لوحة «تفويض الصلاحيات» ← اكتب رقماً وظيفياً غير مسجل في النظام.
- **الـ Input:** `employeeId = "NO_SUCH_USER_999"`.
- **الـ Expected Output:** عدم ظهور نتائج وعدم إتاحة اختيار موظف أو منح تفويض.
- **Evidence:** Screenshot توضح عدم وجود نتائج.

### 11) `ARMS-173` — Delegate temporary admin without end date
- **الميزة:** التحقق من إجبارية تاريخ البداية والنهاية عند تفويض `temp_admin`.
- **الخطوات:** اختر موظفاً ← اختر دور `temp_admin` ← اترك تاريخ البداية أو النهاية فاضياً ← اضغط حفظ/منح التفويض.
- **الـ Input:** `roleToGrant = "temp_admin"` + `startDate = ""` أو `endDate = ""`.
- **الـ Expected Output:** منع الحفظ وظهور تنبيه: `يرجى تعبئة تاريخ البداية والنهاية للمدير المؤقت`.
- **Evidence:** Screenshot للتنبيه.

### 12) `ARMS-174` — Delegate temporary admin with end date
- **الميزة:** تفويض صلاحية أدمن مؤقت بنجاح بتواريخ صحيحة.
- **الخطوات:** اختر موظفاً ← اختر `temp_admin` ← حدد تاريخ بداية وتاريخ نهاية مستقبلي (`endDate > startDate`) ← اضغط حفظ.
- **الـ Input:** موظف عادي + `temp_admin` + `startDate` اليوم + `endDate` بعد أسبوع.
- **الـ Expected Output:** تحديث دور الموظف إلى `temp_admin` في MongoDB وظهوره في جدول التفويضات النشطة.
- **Evidence:** Screenshot لجدول التفويضات النشطة بعد الإضافة.

### 13) `ARMS-177` — Revoke extra role
- **الميزة:** سحب الصلاحية الإضافية (`temp_admin` أو `secretary`).
- **الخطوات:** من جدول التفويضات النشطة في `AdminDelegation` ← اضغط «سحب الصلاحية» (Revoke) لموظف مفوض.
- **الـ Input:** ضغطة على زر سحب الصلاحية لموظف دوره `temp_admin` أو `secretary`.
- **الـ Expected Output:** حذف التفويض وتحديث دور المستخدم في MongoDB ليرجع `employee` فقط.
- **Evidence:** Screenshot للجدول بعد سحب الصلاحية.

### 14) `ARMS-193` — Reject `temp_admin` delegation when end date <= start date
- **الميزة:** التحقق من منطق التواريخ عند تفويض `temp_admin` (`BVA`).
- **الخطوات:** اختر موظفاً ← اختر `temp_admin` ← أدخل تاريخ نهاية يساوي أو يسبق تاريخ البداية ← اضغط حفظ.
- **الـ Input:** `startDate = 2026-12-20` | `endDate = 2026-12-20` (أو `2026-12-19`).
- **الـ Expected Output:** رفض التفويض وظهور تنبيه: `تاريخ النهاية يجب أن يكون بعد تاريخ البداية`.
- **Evidence:** Screenshot لرسالة الخطأ.

---

## خطوات إنهاء شغلك على Jira (لعمرو):
1. نفّذ الـ 14 Test Case وخد Screenshot لكل واحدة.
2. أنشئ **Test Execution** في Xray للتستات دي وارفع الـ Screenshots وسجل النتيجة (`PASS` / `FAIL`).
3. لو لقيت أي Bug حقيقي، سجلها كـ `Bug` في Jira (مع Steps, Expected vs Actual, Severity, Priority, Screenshot).
4. حوّل حالة الـ 14 Sub-Task بتوعك تحت `ARMS-213` و`ARMS-214` إلى **`Done`**.
