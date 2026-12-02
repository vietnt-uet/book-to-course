---
name: course-feedback
description: Đọc tiến độ và nhật ký học xuất từ một khóa học (progress.json), cập nhật hồ sơ người học và sinh bài ôn/bài nâng cao. Dùng sau khi người dùng học xong một phần khóa.
---

# course-feedback (trạm 8, xây ở bước 4)

1. Đọc `courses/<slug>/progress.json` (người dùng xuất từ nút "Xuất tiến độ" trên trang khóa học).
2. Tìm khái niệm điểm thấp, câu trả lời sai lặp lại, nhiệm vụ chưa làm, ghi chú suy ngẫm.
3. Cập nhật mục "Lịch sử học" trong `learner/profile.md`.
4. Sinh `lessons/review-<date>.json` ôn đúng khái niệm nền bị hổng, rồi build lại site.
