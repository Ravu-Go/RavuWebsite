<?php

namespace App\Models\Concerns;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;

/**
 * Website-only fields stored inside a JSON column of a RAVU app table.
 *
 * The website has no tables of its own: it shares the app's database. Fields the app's
 * tables have no column for (a partner's TIN, a document's review status, ...) live in a
 * JSON column the app leaves alone, under a "website" key where the column is shared.
 * They read and write like ordinary attributes ($partner->tin_number = '...').
 *
 * They cannot be used in where() clauses; filter loaded collections instead, or query
 * the JSON path directly (where('copy->website->application->status', ...)).
 */
trait HasJsonAttributes
{
    /**
     * attribute => [json column, dot path inside it].
     *
     * @return array<string, array{0: string, 1: string}>
     */
    abstract protected function jsonAttributes(): array;

    /**
     * attribute => datetime | date | boolean | integer | float | array.
     *
     * @return array<string, string>
     */
    protected function jsonAttributeCasts(): array
    {
        return [];
    }

    public function getAttribute($key)
    {
        $map = $this->jsonAttributes();
        if (is_string($key) && isset($map[$key])) {
            [$column, $path] = $map[$key];

            return $this->castJsonAttribute($key, data_get($this->jsonColumnData($column), $path));
        }

        return parent::getAttribute($key);
    }

    public function setAttribute($key, $value)
    {
        $map = $this->jsonAttributes();
        if (is_string($key) && isset($map[$key])) {
            [$column, $path] = $map[$key];
            $data = $this->jsonColumnData($column);
            data_set($data, $path, $this->serializeJsonAttribute($key, $value));

            return parent::setAttribute($column, $data);
        }

        return parent::setAttribute($key, $value);
    }

    /** Website fields show up in toArray()/only() like real attributes. */
    public function attributesToArray(): array
    {
        $attributes = parent::attributesToArray();
        foreach (array_keys($this->jsonAttributes()) as $key) {
            $value = $this->getAttribute($key);
            $attributes[$key] = $value instanceof CarbonInterface ? $value->toIso8601String() : $value;
        }

        return $attributes;
    }

    /** @return array<string, mixed> */
    protected function jsonColumnData(string $column): array
    {
        $value = parent::getAttribute($column);
        if (is_string($value)) {
            $value = json_decode($value, true);
        }

        return is_array($value) ? $value : [];
    }

    private function castJsonAttribute(string $key, mixed $value): mixed
    {
        if ($value === null) {
            return null;
        }

        return match ($this->jsonAttributeCasts()[$key] ?? null) {
            'datetime' => Carbon::parse($value),
            'date' => Carbon::parse($value)->startOfDay(),
            'boolean' => (bool) $value,
            'integer' => (int) $value,
            'float' => (float) $value,
            'array' => is_array($value) ? $value : [],
            default => $value,
        };
    }

    private function serializeJsonAttribute(string $key, mixed $value): mixed
    {
        if ($value === null || $value === '') {
            return ($this->jsonAttributeCasts()[$key] ?? null) === 'array' ? [] : null;
        }

        return match ($this->jsonAttributeCasts()[$key] ?? null) {
            'datetime' => Carbon::parse($value)->toIso8601String(),
            'date' => Carbon::parse($value)->toDateString(),
            'boolean' => (bool) $value,
            'integer' => (int) $value,
            'float' => (float) $value,
            default => $value instanceof CarbonInterface ? $value->toIso8601String() : $value,
        };
    }
}
