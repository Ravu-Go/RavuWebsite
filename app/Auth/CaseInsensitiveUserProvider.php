<?php

namespace App\Auth;

use Illuminate\Auth\EloquentUserProvider;
use Illuminate\Contracts\Auth\Authenticatable;

/**
 * Finds sign-in accounts by email regardless of letter case. The RAVU app stores emails as
 * people typed them (e.g. "Jane@Example.com") and Postgres compares text case-sensitively, so
 * a plain lookup missed those accounts for password sign-in and password resets, while Google
 * sign-in (which already compares lower-case) found them.
 */
class CaseInsensitiveUserProvider extends EloquentUserProvider
{
    public function retrieveByCredentials(array $credentials): ?Authenticatable
    {
        $email = $credentials['email'] ?? null;
        if (! is_string($email) || trim($email) === '') {
            return parent::retrieveByCredentials($credentials);
        }

        $email = strtolower(trim($email));
        $query = $this->newModelQuery();
        foreach ($credentials as $key => $value) {
            if ($key === 'email' || str_contains($key, 'password')) {
                continue;
            }
            is_array($value) ? $query->whereIn($key, $value) : $query->where($key, $value);
        }

        // An exact match wins if two rows differ only by case.
        return $query->whereRaw('LOWER(email) = ?', [$email])
            ->orderByRaw('CASE WHEN email = ? THEN 0 ELSE 1 END', [$email])
            ->first();
    }

    public function validateCredentials(Authenticatable $user, array $credentials): bool
    {
        // Accounts made in the app without a password (phone or social sign-in) can't use one here.
        $hash = $user->getAuthPassword();
        if (! is_string($hash) || $hash === '' || ! isset($credentials['password'])) {
            return false;
        }

        try {
            return parent::validateCredentials($user, $credentials);
        } catch (\RuntimeException) {
            // A hash in a format this server can't read: a failed sign-in, never a server error.
            return false;
        }
    }
}
