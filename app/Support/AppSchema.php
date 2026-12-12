<?php

namespace App\Support;

use Illuminate\Support\Facades\Schema;

/**
 * Existence checks for the RAVU app's tables, resolved the way Eloquent reads them.
 *
 * The website shares the RAVU database: the app's tables live in the `public` schema while this
 * connection's search_path is `website,public`. Postgres resolves ordinary queries across the whole
 * search_path, but Schema::hasTable()/hasColumn() inspect only the first schema on it (`website`),
 * so an unqualified check misses tables that live in `public`. Qualifying with a literal `public.`
 * would in turn break drivers without schemas (SQLite, used in tests).
 *
 * These helpers probe every schema on the search_path for Postgres, and fall back to a plain,
 * unqualified check on every other driver — so a table is reported present exactly when the app can
 * actually query it, in production and in tests alike.
 */
class AppSchema
{
    /** The shared API catalogue must not be shadowed by website tables. */
    public static function publicTable(string $table): string
    {
        return Schema::getConnection()->getDriverName() === 'pgsql' ? 'public.'.$table : $table;
    }

    public static function hasTable(string $table): bool
    {
        foreach (self::candidates($table) as $name) {
            if (Schema::hasTable($name)) {
                return true;
            }
        }

        return false;
    }

    public static function hasColumn(string $table, string $column): bool
    {
        foreach (self::candidates($table) as $name) {
            if (Schema::hasTable($name) && Schema::hasColumn($name, $column)) {
                return true;
            }
        }

        return false;
    }

    /**
     * The names to probe for a table, most-specific first: one schema-qualified name per schema on a
     * Postgres search_path, or just the bare name on drivers without schemas.
     *
     * @return list<string>
     */
    private static function candidates(string $table): array
    {
        if (str_contains($table, '.')) {
            return [$table];
        }

        $connection = Schema::getConnection();

        if ($connection->getDriverName() !== 'pgsql') {
            return [$table];
        }

        $searchPath = $connection->getConfig('search_path') ?? $connection->getConfig('schema') ?? 'public';

        $schemas = is_array($searchPath)
            ? $searchPath
            : preg_split('/[\s,]+/', trim((string) $searchPath), -1, PREG_SPLIT_NO_EMPTY);

        $schemas = array_values(array_filter(array_map(
            static fn ($schema) => trim((string) $schema, " \t\n\r\0\x0B\"'"),
            $schemas ?: []
        )));

        if ($schemas === []) {
            $schemas = ['public'];
        }

        return array_map(static fn (string $schema) => "{$schema}.{$table}", $schemas);
    }
}
