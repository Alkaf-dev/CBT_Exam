<?php

declare(strict_types=1);

$root = __DIR__;
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path = rawurldecode($path);

if (str_starts_with($path, '/cbt-api')) {
    $path = substr($path, strlen('/cbt-api'));
}
$path = $path === '' ? '/' : $path;

$rootReal = realpath($root) ?: $root;
$candidate = realpath($rootReal . $path);

if ($candidate !== false && str_starts_with($candidate, $rootReal . DIRECTORY_SEPARATOR) && is_file($candidate)) {
    $rel = substr($candidate, strlen($rootReal));
    $base = basename($candidate);
    if (!str_starts_with($base, '_')) {
        if (str_ends_with($candidate, '.php')) {
            require $candidate;
            return true;
        }
        return false;
    }
}

http_response_code(404);
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['success' => false, 'message' => 'Not found'], JSON_UNESCAPED_UNICODE);
return true;
