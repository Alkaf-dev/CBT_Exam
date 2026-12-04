<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('GET');

$user = requireAuth();

ok(['user' => publicUser($user), 'profile' => profileFor($user)], 'OK');
