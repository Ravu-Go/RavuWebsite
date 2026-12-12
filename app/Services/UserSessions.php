<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * A user's signed-in browsers, read from the database session store.
 *
 * Session IDs are bearer credentials, so they never leave the server: each row is exposed
 * under an opaque key (an HMAC of the ID). Ending a session deletes its row and rotates the
 * user's remember-me token, otherwise a browser that ticked "remember me" signs itself
 * straight back in on its next request.
 */
class UserSessions
{
    /** @return array<int, array{key: string, device: string, ip_address: ?string, last_active_at: string, current: bool}> */
    public function forUser(User $user, ?string $currentId = null): array
    {
        return $this->active($user)
            ->orderByDesc('last_activity')
            ->get(['id', 'ip_address', 'user_agent', 'last_activity'])
            ->map(fn (object $row) => [
                'key' => $this->key($row->id),
                'device' => $this->device($row->user_agent),
                'ip_address' => $row->ip_address,
                'last_active_at' => date(DATE_ATOM, (int) $row->last_activity),
                'current' => $currentId !== null && hash_equals($row->id, $currentId),
            ])
            ->values()
            ->all();
    }

    /**
     * Signed-in browser count and last activity for each of the given users.
     *
     * @param  array<int, int>  $userIds
     * @return array<int, array{active: int, last_active_at: ?string}>
     */
    public function summaries(array $userIds): array
    {
        if ($userIds === []) {
            return [];
        }

        return DB::table($this->table())
            ->whereIn('user_id', $userIds)
            ->where('last_activity', '>=', $this->cutoff())
            ->groupBy('user_id')
            ->get(['user_id', DB::raw('count(*) as active'), DB::raw('max(last_activity) as last_activity')])
            ->mapWithKeys(fn (object $row) => [(int) $row->user_id => [
                'active' => (int) $row->active,
                'last_active_at' => date(DATE_ATOM, (int) $row->last_activity),
            ]])
            ->all();
    }

    /** End one of the user's sessions by its key. Returns false when the key is not one of theirs. */
    public function end(User $user, string $key): bool
    {
        $id = DB::table($this->table())->where('user_id', $user->getKey())->pluck('id')
            ->first(fn (string $id) => hash_equals($this->key($id), $key));

        if ($id === null) {
            return false;
        }

        DB::table($this->table())->where('user_id', $user->getKey())->where('id', $id)->delete();
        $this->rotateRememberToken($user);

        return true;
    }

    /** End every session of the user except $keepId (the caller's own). Returns how many ended. */
    public function endAll(User $user, ?string $keepId = null): int
    {
        $ended = DB::table($this->table())
            ->where('user_id', $user->getKey())
            ->when($keepId !== null, fn (Builder $query) => $query->where('id', '!=', $keepId))
            ->delete();

        $this->rotateRememberToken($user);

        return $ended;
    }

    private function active(User $user): Builder
    {
        return DB::table($this->table())
            ->where('user_id', $user->getKey())
            ->where('last_activity', '>=', $this->cutoff());
    }

    private function rotateRememberToken(User $user): void
    {
        $user->setRememberToken(Str::random(60));
        $user->saveQuietly();
    }

    private function key(string $id): string
    {
        return substr(hash_hmac('sha256', $id, (string) config('app.key')), 0, 32);
    }

    /** Sessions idle longer than the configured lifetime are expired, even before garbage collection removes them. */
    private function cutoff(): int
    {
        return now()->subMinutes((int) config('session.lifetime', 120))->getTimestamp();
    }

    private function table(): string
    {
        return (string) config('session.table', 'sessions');
    }

    /** A short "Chrome on Windows" style label from a user agent string. */
    private function device(?string $agent): string
    {
        $agent = (string) $agent;
        if ($agent === '') {
            return 'Unknown device';
        }

        $browser = match (true) {
            str_contains($agent, 'Edg/') => 'Edge',
            str_contains($agent, 'OPR/') || str_contains($agent, 'Opera') => 'Opera',
            str_contains($agent, 'SamsungBrowser') => 'Samsung Internet',
            str_contains($agent, 'Firefox/') || str_contains($agent, 'FxiOS') => 'Firefox',
            str_contains($agent, 'Chrome/') || str_contains($agent, 'CriOS') => 'Chrome',
            str_contains($agent, 'Safari/') => 'Safari',
            default => 'Browser',
        };

        $platform = match (true) {
            str_contains($agent, 'iPhone') => 'iPhone',
            str_contains($agent, 'iPad') => 'iPad',
            str_contains($agent, 'Android') => 'Android',
            str_contains($agent, 'Windows') => 'Windows',
            str_contains($agent, 'Mac OS X') || str_contains($agent, 'Macintosh') => 'Mac',
            str_contains($agent, 'CrOS') => 'Chromebook',
            str_contains($agent, 'Linux') => 'Linux',
            default => null,
        };

        return $platform ? "{$browser} on {$platform}" : $browser;
    }
}
