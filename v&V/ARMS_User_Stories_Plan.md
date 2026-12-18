# خطة توزيع الـ 6 User Stories والـ Sub-Tasks على Jira (`ARMS`)

> **ملاحظة:** هذه الخطة للمراجعة قبل التنفيذ على `yshehata047.atlassian.net` (`ARMS`).
> - سيتم إنشاء **6 User Stories** (نوعها `Story`).
> - تحت كل User Story سيتم إنشاء **Sub-Tasks** (نوعها `Sub-Task`) تمثل اختبارات **Black-Box (48)** و**JUnit (9)** بإجمالي **57 Sub-Task** (كل حالات الـ Black-Box والـ JUnit في البروجكت موزعة حسب الفيتشر، مع ترك الـ White-Box `ARMS-182..188` كما هي).

---

## ملخص التوزيع

| User Story | الموضوع / المتطلب | عدد Black-Box | عدد JUnit | الإجمالي |
|---|---|---:|---:|---:|
| **US-01** | المصادقة وإدارة حسابات الموظفين (`FR-001`) | 6 | 0 | **6** |
| **US-02** | الصلاحيات وتفويض الأدوار (`FR-002`) | 8 | 0 | **8** |
| **US-03** | طلبات الحجز والقيود الزمنية والتجهيزات (`FR-003`) | 13 | 9 | **22** |
| **US-04** | مراجعة الأدمن والرفض وإعادة التقديم (`FR-004`) | 5 | 0 | **5** |
| **US-05** | إدارة القاعات والسعة والجدولة (`FR-005`) | 6 | 0 | **6** |
| **US-06** | صلاحيات مدير الفرع وسجل النشاط والإشعارات (`FR-006 / FR-007`) | 10 | 0 | **10** |
| **الإجمالي** | | **48** | **9** | **57** |

---

## 1. US-01: Authentication & Admin Employee Management (`FR-001`)
- **Type:** `Story`
- **Summary:** `As an Admin or Employee, I want secure login validation and admin-controlled employee account creation so that only authorized staff can access the system`
- **Sub-Tasks (6 Black-Box):**
  1. `[Black-Box] ARMS-141`: Submit login with both fields empty
  2. `[Black-Box] ARMS-142`: Reject invalid login credentials
  3. `[Black-Box] ARMS-189`: Admin adds new employee successfully
  4. `[Black-Box] ARMS-190`: Reject employee password below 6 characters
  5. `[Black-Box] ARMS-191`: Reject duplicate employee ID when admin adds employee
  6. `[Black-Box] ARMS-192`: Block non-admin from calling users management API

---

## 2. US-02: Role-Based Access Control & Delegation (`FR-002`)
- **Type:** `Story`
- **Summary:** `As an Admin, I want to protect role-based routes and delegate or revoke temporary admin and secretary roles so that system permissions remain secure`
- **Sub-Tasks (8 Black-Box):**
  1. `[Black-Box] ARMS-143`: Redirect employee away from admin route
  2. `[Black-Box] ARMS-151`: Logout authenticated user
  3. `[Black-Box] ARMS-171`: Search employee found
  4. `[Black-Box] ARMS-172`: Search employee not found
  5. `[Black-Box] ARMS-173`: Delegate temporary admin without end date
  6. `[Black-Box] ARMS-174`: Delegate temporary admin with end date
  7. `[Black-Box] ARMS-177`: Revoke extra role
  8. `[Black-Box] ARMS-193`: Reject temp_admin delegation when end date <= start date

---

## 3. US-03: Booking Request Creation, Lead-Time Rules & Desktop Validation (`FR-003`)
- **Type:** `Story`
- **Summary:** `As an Employee or Secretary, I want to create room booking requests with draft saving, lead-time rules, capacity/responsible validation, and equipment selection so that requests meet university policy`
- **Sub-Tasks (13 Black-Box + 9 JUnit = 22):**
  - **Black-Box (13):**
    1. `[Black-Box] ARMS-145`: Check employee 24-hour lead-time boundary
    2. `[Black-Box] ARMS-146`: Check secretary 48-hour rule and room category
    3. `[Black-Box] ARMS-147`: Submit valid employee lecture request
    4. `[Black-Box] ARMS-155`: View approved pending rejected booking counts
    5. `[Black-Box] ARMS-157`: Switch to regular slots when Ramadan mode off
    6. `[Black-Box] ARMS-158`: Switch to Ramadan slots when Ramadan mode on
    7. `[Black-Box] ARMS-159`: Mic quantity below minimum
    8. `[Black-Box] ARMS-160`: Mic quantity at maximum boundary
    9. `[Black-Box] ARMS-161`: Request laptop and video conference equipment
    10. `[Black-Box] ARMS-194`: Save and restore booking draft using Memento
    11. `[Black-Box] ARMS-195`: Validate required capacity in Booking Step 1
    12. `[Black-Box] ARMS-196`: Validate responsible person name, job, and mobile in Step 2
    13. `[Black-Box] ARMS-197`: Require details when Other requirements checkbox is selected
  - **JUnit (9 — `SRD-DESKTOP`):**
    14. `[JUnit] ARMS-204`: `validateStep1_validEmployeeBooking_returnsNull`
    15. `[JUnit] ARMS-205`: `validateStep1_nullCategoryOrDate_returnsError`
    16. `[JUnit] ARMS-206`: `validateStep1_nonNumericCapacity_returnsError`
    17. `[JUnit] ARMS-207`: `validateStep1_endTimeBeforeOrEqualStart_returnsError`
    18. `[JUnit] ARMS-208`: `validateStep1_ramadanMultiAfter1600_returnsError`
    19. `[JUnit] ARMS-209`: `validateStep1_leadTimeBelowRequired_returnsError`
    20. `[JUnit] ARMS-210`: `validateStep2_allFiveIndependentPaths` *(Specification Only)*
    21. `[JUnit] ARMS-211`: `validateStep1_malformedTimeFormat_throwsNumberFormatException`
    22. `[JUnit] ARMS-212`: `ramadanStrategy_isValidTimeRange_enforces1600Limit`

---

## 4. US-04: Admin Request Review, Rejection & Resubmission (`FR-004`)
- **Type:** `Story`
- **Summary:** `As an Admin, I want to review pending requests, route multipurpose bookings to the branch manager, or reject with suggested alternatives so that requesters can resubmit easily`
- **Sub-Tasks (5 Black-Box):**
  1. `[Black-Box] ARMS-149`: Reject request and notify requester with alternative
  2. `[Black-Box] ARMS-156`: Submit admin booking with final-manager status
  3. `[Black-Box] ARMS-162`: Reject without alternative data
  4. `[Black-Box] ARMS-163`: Reject with room date and slot alternatives
  5. `[Black-Box] ARMS-164`: Resubmit rejected booking with prefill

---

## 5. US-05: Room Management, Capacity Validation & Schedules (`FR-005`)
- **Type:** `Story`
- **Summary:** `As an Admin, I want to add rooms with valid capacity (0-150), safely delete rooms with booking migration, and view schedules and statistics so that hall inventory remains accurate`
- **Sub-Tasks (6 Black-Box):**
  1. `[Black-Box] ARMS-178`: Add room valid
  2. `[Black-Box] ARMS-179`: Add room missing required field
  3. `[Black-Box] ARMS-180`: Delete room with active booking requires replacement
  4. `[Black-Box] ARMS-201`: View AdminStatistics charts and GroupSchedule
  5. `[Black-Box] ARMS-202`: Reject adding room with capacity below 0
  6. `[Black-Box] ARMS-203`: Reject adding room with capacity above 150

---

## 6. US-06: Branch Manager Controls, Audit Logs & Notifications (`FR-006` & `FR-007`)
- **Type:** `Story`
- **Summary:** `As a Branch Manager or User, I want final approval/rejection controls, instant booking, Ramadan mode toggle, audit logs, and notification tracking so that operations remain transparent`
- **Sub-Tasks (10 Black-Box):**
  1. `[Black-Box] ARMS-150`: Branch manager gives final approval
  2. `[Black-Box] ARMS-165`: Mark one notification read
  3. `[Black-Box] ARMS-166`: Mark all notifications read
  4. `[Black-Box] ARMS-167`: Display no-notification state
  5. `[Black-Box] ARMS-168`: Toggle branch-manager Ramadan mode on
  6. `[Black-Box] ARMS-169`: Branch manager edit booking equipment
  7. `[Black-Box] ARMS-170`: Cancel branch-manager booking edit
  8. `[Black-Box] ARMS-198`: Branch manager creates instant booking
  9. `[Black-Box] ARMS-199`: Branch manager rejects booking and logs audit entry
  10. `[Black-Box] ARMS-200`: Filter audit logs by category in BranchManagerLogs
