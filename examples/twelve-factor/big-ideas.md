# Big ideas — The Twelve-Factor App

1. **Portability (clean contract):** app khai báo tường minh mọi thứ nó cần, không ngầm dựa vào hệ thống bên dưới. *(01, 03, 08)*
2. **Strict separation of config from code:** một codebase, nhiều deploy; mọi khác biệt giữa deploy chỉ nằm trong config (env var). *(02, 04)*
3. **Attached resources:** mọi backing service là tài nguyên gắn, tháo, thay qua config mà không sửa code. *(05, 07, 11)*
4. **Build/release/run separation:** release bất biến, có thể rollback; không sửa code lúc chạy. *(06, 13)*
5. **Stateless, disposable processes:** process không giữ trạng thái, khởi động nhanh, tắt êm, nên scale out bằng cách thêm process. *(07, 09, 10)*
6. **Dev/prod parity:** thu hẹp khoảng cách thời gian, con người, công cụ để làm continuous deployment. *(01, 11)*
7. **Execution environment lo vận hành:** process manager, routing layer và log router đảm nhận daemon, định tuyến và log (log là event stream ra stdout). *(08, 09, 12)*
