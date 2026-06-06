# Hướng dẫn upload project lên GitHub

## Cách 1: dùng GitHub CLI hoặc git thường

```bash
cd mini-cpanel-pro-max
git init
git add .
git commit -m "mini cpanel pro max cyberpanel v2"
git branch -M main
git remote add origin https://github.com/USER/REPO.git
git push -u origin main
```

Nếu GitHub yêu cầu đăng nhập, dùng Personal Access Token thay cho password.

## Cách 2: upload thủ công trên web GitHub

1. Vào GitHub, tạo repo mới.
2. Chọn `Add file` → `Upload files`.
3. Kéo toàn bộ thư mục project đã giải nén lên.
4. Commit lên branch `main`.
5. Chạy lệnh cài VPS:

```bash
REPO_URL="https://github.com/USER/REPO.git"; curl -fsSL "https://raw.githubusercontent.com/USER/REPO/main/install.sh" -o /tmp/install-mini-cpanel.sh && sudo bash /tmp/install-mini-cpanel.sh "$REPO_URL"
```
