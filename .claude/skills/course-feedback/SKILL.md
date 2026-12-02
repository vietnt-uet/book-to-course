---
name: course-feedback
description: Đọc tiến độ và ghi chú học xuất từ một khóa học (progress.json), cập nhật hồ sơ người học và bổ sung bài ôn nhắm đúng chỗ hổng. Dùng sau khi người dùng học xong một phần khóa hoặc nói "xem tiến độ của tôi".
---

# course-feedback (trạm 8)

Đầu vào: `$ARGUMENTS` = đường dẫn `progress.json` (người dùng bấm "Xuất tiến độ" trên trang chủ khóa học) và/hoặc slug khóa học.

1. Chạy `python scripts/progress_report.py <progress.json> work/<slug>` và đọc báo cáo.
2. Nói với người dùng, ngắn gọn: tầng nào vững, 3 khái niệm yếu nhất, nhiệm vụ đang dở, và một câu nhận xét về ghi chú suy ngẫm của họ.
3. Cập nhật mục "Lịch sử học" trong `learner/profile.md` (ngày, khóa, tầng đã qua, điểm yếu, điều rút ra từ ghi chú). Nếu thấy mẫu hình mới (ví dụ hay sai ở code-lab, thích tình huống), thêm một quy tắc vào "Hướng dẫn cho các agent".
4. Với mỗi khái niệm yếu (sai ≥ 2 lần): gọi `lesson-builder` thêm vào cuối section phù hợp của module dạy khái niệm đó một nhóm khối "Ôn lại" (visual-explainer khác góc nhìn + quiz mới + một code-lab hoặc debug-challenge mới), không xóa khối cũ. Chạy `validate.py` và `lint_lessons.py`.
5. Build lại (`scripts/build_site.py`) và nhắc người dùng: tiến độ cũ vẫn giữ nguyên trong trình duyệt.
