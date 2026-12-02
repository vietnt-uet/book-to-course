# book-to-course

Bộ skill Claude Code biến sách thành khóa học HTML tương tác. Đọc `docs/ARCHITECTURE.md` trước khi sửa pipeline.

- Người học mặc định: Viet, xem `learner/profile.md`. Mọi nội dung sinh ra phải tuân thủ mục "Hướng dẫn cho các agent" trong đó.
- Ngôn ngữ nội dung: tiếng Việt, giữ thuật ngữ kỹ thuật tiếng Anh.
- Bài học là JSON theo `schemas/`, hiển thị bằng `runtime/`; không viết HTML riêng cho từng bài.
- Runtime: JS/CSS thuần, không build step, thư viện ngoài nhúng trong `runtime/vendor/` để chạy offline.
- Script: Python 3, phụ thuộc khai báo trong `requirements.txt`.
- `books/` và `work/` không commit.
