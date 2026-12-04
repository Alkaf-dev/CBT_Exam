# CBT API Backend (PHP)

PHP 8.3 backend for frontend `apiRequest()` calls. Base URL default `http://localhost/cbt-api`; frontend override `VITE_API_BASE_URL`.

## Requirements

- PHP >= 8.1 with `pdo_mysql`, `fileinfo`
- MySQL 8 / MariaDB 10.4+
- Database `cbt`, schema + seed `database/cbt.sql`

## Database

```bash
mysql -u root -e "CREATE DATABASE cbt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root cbt < database/cbt.sql
```

## Configuration

Salin `config.example.php` menjadi `config.php` (tidak di-commit) dan isi kredensial database. Environment variable dengan nama yang sama tetap diutamakan.

| Var | Default |
|-----|---------|
| `DB_HOST` | `127.0.0.1` |
| `DB_PORT` | `3306` |
| `DB_NAME` | `cbt` |
| `DB_USER` | `root` |
| `DB_PASS` / `DB_PASSWORD` | (kosong) |
| `DB_SOCKET` | (unset) |
| `CORS_ALLOWED_ORIGINS` | `https://cbt-v2.abudzarproject.com,http://localhost:5173,http://127.0.0.1:5173` |

## Run

```bash
npm run api
```

Serves `http://127.0.0.1:8080/cbt-api`. Frontend `.env`:

```
VITE_API_BASE_URL=http://127.0.0.1:8080/cbt-api
```

## Production (nginx + PHP-FPM)

```nginx
server {
    listen 80;
    root /path/to/cbt-v2;
    index index.html;

    location /cbt-api/ {
        alias /path/to/cbt-v2/cbt-api/;
        try_files $uri $uri/ @cbt-api;
    }

    location @cbt-api {
        rewrite ^/cbt-api/(.*)$ /cbt-api/$1 break;
        include fastcgi_params;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_param SCRIPT_FILENAME /path/to/cbt-v2/cbt-api/$1;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Frontend default `http://localhost/cbt-api` works with this setup. Pass DB_* env vars to PHP-FPM.

## Endpoints

- `POST /auth/login.php` `{identifier, password}` -> session cookie `cbt_session`
- `GET /auth/me.php`
- `POST /auth/logout.php`
- `POST /auth/change_password.php` `{old_password, new_password}`
- `POST /users/upload_avatar.php` (multipart `avatar`)
- `GET|POST|PUT|DELETE /users/manage.php`
- `GET /users/violations.php?user_id=`
- `GET /academic/master.php`
- `GET|POST|PUT|DELETE /exams/manage.php`
- `GET|POST|DELETE /exams/questions.php`
- `POST /exams/upload_image.php` (multipart `image`)
- `POST /sessions/start.php` `{exam_id}`
- `POST /sessions/save_answer.php` `{session_id, question_id, selected_option_ids, answer_text}`
- `POST /sessions/submit.php` `{session_id}`
- `POST /sessions/suspend_and_submit.php` `{session_id, violation_type, description}`
- `GET|PUT /sessions/results.php`
- `GET /sessions/submission_reference.php?exam_id=`

All responses `{success, message, data?}`. Auth uses PHP sessions; CORS with credentials enabled.
