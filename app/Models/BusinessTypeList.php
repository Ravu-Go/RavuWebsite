<?php

namespace App\Models;

use App\Models\Concerns\StoredInSystemSettings;
use App\Support\AppSchema;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The business types partners are offered when they register a business, managed by super admins:
 * the system_settings row "website.partner.business_types".
 *
 * Each type is ['id' => string, 'name' => string, 'name_sw' => ?string, 'hidden' => bool], in the
 * order partners see them. Until an admin first changes the list, it is the RAVU app's catalogue
 * (partner_categories) or, when that is empty, config('partner.default_categories').
 *
 * Partners can still type a type that is not on the list. Those are not suggested to other
 * partners: an admin adds them to the list from the Business types page.
 */
class BusinessTypeList extends Model
{
    use StoredInSystemSettings;

    public const KEY_PREFIX = 'website.partner.business_types';

    public const SINGLETON = true;

    protected $fillable = ['key', 'types'];

    protected function jsonAttributes(): array
    {
        return ['types' => ['value', 'types']];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['types' => 'array'];
    }

    /** @return list<array{id: string, name: string, name_sw: ?string, hidden: bool}> */
    public static function types(): array
    {
        $saved = static::query()->first();

        return $saved ? array_values($saved->types ?? []) : self::startingList();
    }

    /** Whether an admin has changed the list yet. */
    public static function isSaved(): bool
    {
        return static::query()->exists();
    }

    /** @return list<string> The names partners see in the business type dropdown, in order. */
    public static function suggestions(): array
    {
        return collect(self::types())->reject(fn (array $type) => $type['hidden'])->pluck('name')->values()->all();
    }

    /** A typed name in the list's spelling when it matches a listed type, otherwise as typed (tidied). */
    public static function canonical(string $typed): string
    {
        $typed = self::tidy($typed);
        foreach (self::types() as $type) {
            if (self::same($type['name'], $typed)) {
                return $type['name'];
            }
        }

        return $typed;
    }

    /**
     * Change the list under a row lock, so two admins editing at once don't undo each other.
     * The first change saves the starting list.
     *
     * @param  callable(list<array>): list<array>  $change
     */
    public static function change(callable $change): void
    {
        DB::transaction(function () use ($change) {
            $record = static::query()->lockForUpdate()->first()
                ?? static::create(['key' => self::KEY_PREFIX, 'types' => self::startingList()]);
            $record->types = array_values($change(array_values($record->types ?? [])));
            $record->save();
        });
    }

    public static function newType(string $name, ?string $nameSw = null): array
    {
        return ['id' => Str::lower(Str::random(10)), 'name' => self::tidy($name), 'name_sw' => $nameSw ? self::tidy($nameSw) : null, 'hidden' => false];
    }

    public static function same(string $a, string $b): bool
    {
        return mb_strtolower(self::tidy($a)) === mb_strtolower(self::tidy($b));
    }

    public static function tidy(string $name): string
    {
        return trim(preg_replace('/\s+/u', ' ', $name));
    }

    /** @return list<array> The RAVU app's catalogue, or the configured defaults when it is empty. */
    private static function startingList(): array
    {
        $catalogue = collect();
        $table = AppSchema::publicTable('partner_categories');
        try {
            if (AppSchema::hasColumn($table, 'name')) {
                $columns = AppSchema::hasColumn($table, 'name_sw') ? ['name', 'name_sw'] : ['name'];
                $catalogue = DB::table($table)->whereNotNull('name')->get($columns)->map(function ($row) {
                    $translated = json_decode((string) $row->name, true);

                    return is_array($translated)
                        ? [$translated['en'] ?? reset($translated) ?: '', $translated['sw'] ?? ($row->name_sw ?? null)]
                        : [(string) $row->name, $row->name_sw ?? null];
                });
            }
        } catch (\Throwable $exception) {
            // An unreadable catalogue must not leave partners without a list.
            report($exception);
        }

        $names = $catalogue
            ->map(fn (array $pair) => [self::tidy((string) $pair[0]), $pair[1] ? self::tidy((string) $pair[1]) : null])
            ->filter(fn (array $pair) => $pair[0] !== '')
            ->unique(fn (array $pair) => mb_strtolower($pair[0]))
            ->sortBy(fn (array $pair) => mb_strtolower($pair[0]))
            ->values();
        if ($names->isEmpty()) {
            $names = collect(config('partner.default_categories', []))->map(fn ($name) => [$name, null]);
        }

        // Stable ids, so an admin's first change can name a type before the list is saved.
        return $names->map(fn (array $pair) => [
            'id' => 's'.substr(md5(mb_strtolower($pair[0])), 0, 9),
            'name' => $pair[0],
            'name_sw' => $pair[1],
            'hidden' => false,
        ])->all();
    }
}
