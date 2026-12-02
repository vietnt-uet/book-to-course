# book-to-course

Đưa một cuốn sách vào Claude Code, nhận về một khóa học HTML trực quan, có tương tác, may đo theo người học: sơ đồ, code-lab, quiz, tình huống, nhiệm vụ áp dụng, ôn tập ngắt quãng và cổng thành thạo theo kiểu kim tự tháp.

## Dùng thế nào
1. Mở repo này bằng Claude Code.
2. (Lần đầu) `/learner-profile` để tạo hoặc cập nhật `learner/profile.md`.
3. `pip install -r requirements.txt` (một lần), bỏ sách vào `books/` rồi chạy `/book-to-course books/ten-sach.pdf`.
4. Mở `courses/<ten-sach>/index.html` trên trình duyệt.
5. Học xong một phần, bấm "Xuất tiến độ" rồi chạy `/course-feedback courses/<ten-sach>`.

## Xem thử ngay
Tải repo về rồi mở `courses/twelve-factor/index.html` bằng trình duyệt (không cần cài gì). Khóa học 8 buổi về The Twelve-Factor App, dựng hoàn toàn bằng pipeline này.

## Tài liệu
- [Kiến trúc pipeline](docs/ARCHITECTURE.md)
- [Hồ sơ người học](learner/profile.md)

## Tiến độ xây dựng
- [x] Bước 1: kiến trúc, hồ sơ người học, khung skill/agent
- [x] Bước 2: ingest, analyze, synthesize, curriculum + schema ([ví dụ](examples/twelve-factor/))
- [x] Bước 3: runtime tương tác, lesson, review, build site
- [ ] Bước 4: chạy với sách thật, vòng feedback
