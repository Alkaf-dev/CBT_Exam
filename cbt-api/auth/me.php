<?php

declare(strict_types=1);

define('ALLOW_PENDING_PASSWORD_CHANGE', true);
require __DIR__ . '/../_bootstrap.php';

method('GET');

$user = requireAuth();

db()->prepare('UPDATE users SET last_active_at = NOW() WHERE id = ? AND (last_active_at IS NULL OR last_active_at < NOW() - INTERVAL 30 SECOND)')->execute([(int) $user['id']]);

ok(['user' => publicUser($user), 'profile' => profileFor($user)], 'OK');
