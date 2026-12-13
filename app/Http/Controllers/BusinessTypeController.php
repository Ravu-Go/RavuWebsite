<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\BusinessTypeList;
use App\Models\PartnerBusiness;
use App\Support\AppSchema;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/**
 * Super admins manage the business types partners choose from when they register a business.
 * Partners can still type their own; those show here so an admin can add them to the list.
 */
class BusinessTypeController extends Controller
{
    /** The Business types page: the list with how many businesses use each, and types partners typed. */
    public static function adminView(): array
    {
        $types = BusinessTypeList::types();
        $usage = self::usage();
        $count = fn (string $name) => $usage->first(fn ($n, $used) => BusinessTypeList::same($used, $name)) ?? 0;

        return [
            'saved' => BusinessTypeList::isSaved(),
            'types' => collect($types)->map(fn (array $type) => $type + ['businesses' => $count($type['name'])])->all(),
            // Types partners typed that are not on the list, most used first.
            'typed' => $usage
                ->reject(fn ($n, string $used) => collect($types)->contains(fn (array $type) => BusinessTypeList::same($type['name'], $used)))
                ->map(fn ($n, string $used) => ['name' => $used, 'businesses' => $n])
                ->sortByDesc('businesses')->values()->all(),
        ];
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);
        BusinessTypeList::change(function (array $types) use ($data) {
            $this->guardDuplicate($types, $data['name']);
            $types[] = BusinessTypeList::newType($data['name'], $data['name_sw'] ?? null);

            return $types;
        });
        $name = BusinessTypeList::tidy($data['name']);
        ActivityLog::record('partner', 'business_type_added', ['name' => $name]);

        return back()->with('success', "{$name} added. Partners can choose it now.");
    }

    public function update(Request $request, string $type): RedirectResponse
    {
        $data = $this->validated($request);
        $old = null;
        BusinessTypeList::change(function (array $types) use ($data, $type, &$old) {
            $index = $this->find($types, $type);
            $this->guardDuplicate($types, $data['name'], $type);
            $old = $types[$index]['name'];
            $types[$index]['name'] = BusinessTypeList::tidy($data['name']);
            $types[$index]['name_sw'] = filled($data['name_sw'] ?? null) ? BusinessTypeList::tidy($data['name_sw']) : null;

            return $types;
        });
        $name = BusinessTypeList::tidy($data['name']);

        if ($old === $name) {
            ActivityLog::record('partner', 'business_type_updated', ['name' => $name]);

            return back()->with('success', "{$name} saved.");
        }

        // Businesses that use the type follow the new name. It is RAVU's wording, not a change
        // the partner made, so it does not send them back for review.
        $moved = self::businessesUsing($old)?->update(['business_category' => $name]) ?? 0;
        ActivityLog::record('partner', 'business_type_renamed', ['from' => $old, 'name' => $name, 'businesses' => $moved]);

        return back()->with('success', $moved
            ? "Renamed to {$name}. ".trans_choice('{1} 1 business now shows it.|[2,*] :count businesses now show it.', $moved)
            : "Renamed to {$name}.");
    }

    public function hide(string $type): RedirectResponse
    {
        return $this->setHidden($type, true);
    }

    public function show(string $type): RedirectResponse
    {
        return $this->setHidden($type, false);
    }

    public function move(Request $request, string $type): RedirectResponse
    {
        $direction = $request->validate(['direction' => ['required', 'in:up,down']])['direction'];
        BusinessTypeList::change(function (array $types) use ($type, $direction) {
            $index = $this->find($types, $type);
            $other = $direction === 'up' ? $index - 1 : $index + 1;
            if (isset($types[$other])) {
                [$types[$index], $types[$other]] = [$types[$other], $types[$index]];
            }

            return $types;
        });

        return back();
    }

    public function destroy(string $type): RedirectResponse
    {
        $name = null;
        BusinessTypeList::change(function (array $types) use ($type, &$name) {
            $index = $this->find($types, $type);
            $name = $types[$index]['name'];
            $used = self::businessesUsing($name)?->count() ?? 0;
            if ($used > 0) {
                throw ValidationException::withMessages(['type' => trans_choice(
                    '{1} 1 business uses :name, so it can\'t be deleted. Hide it instead: partners stop seeing it and the business keeps it.|[2,*] :count businesses use :name, so it can\'t be deleted. Hide it instead: partners stop seeing it and the businesses keep it.',
                    $used, ['name' => $name],
                )]);
            }
            array_splice($types, $index, 1);

            return $types;
        });
        ActivityLog::record('partner', 'business_type_deleted', ['name' => $name]);

        return back()->with('success', "{$name} deleted.");
    }

    private function setHidden(string $type, bool $hidden): RedirectResponse
    {
        $name = null;
        BusinessTypeList::change(function (array $types) use ($type, $hidden, &$name) {
            $index = $this->find($types, $type);
            $types[$index]['hidden'] = $hidden;
            $name = $types[$index]['name'];

            return $types;
        });
        ActivityLog::record('partner', $hidden ? 'business_type_hidden' : 'business_type_shown', ['name' => $name]);

        return back()->with('success', $hidden
            ? "{$name} hidden. Partners no longer see it; businesses that use it keep it."
            : "{$name} is back on the list partners see.");
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'name_sw' => ['nullable', 'string', 'max:60'],
        ], [
            'name.required' => 'Enter the business type.',
            'name.max' => 'Keep the business type under 60 characters.',
            'name_sw.max' => 'Keep the Swahili name under 60 characters.',
        ]);
    }

    private function find(array $types, string $id): int
    {
        foreach ($types as $index => $type) {
            if ($type['id'] === $id) {
                return $index;
            }
        }
        throw ValidationException::withMessages(['type' => 'That business category was changed or removed by someone else. The list has been refreshed.']);
    }

    private function guardDuplicate(array $types, string $name, ?string $except = null): void
    {
        foreach ($types as $type) {
            if ($type['id'] !== $except && BusinessTypeList::same($type['name'], $name)) {
                throw ValidationException::withMessages(['name' => $type['hidden']
                    ? "{$type['name']} is already on the list, hidden. Show it instead."
                    : "{$type['name']} is already on the list."]);
            }
        }
    }

    /** Businesses whose type matches the name, ignoring case, or null when the table can't be read. */
    private static function businessesUsing(string $name)
    {
        if (! AppSchema::hasColumn('shops', 'business_category')) {
            return null;
        }

        return PartnerBusiness::query()->whereRaw('LOWER(business_category) = ?', [mb_strtolower($name)]);
    }

    /** @return Collection<string, int> Business counts per type as businesses spell it. */
    private static function usage()
    {
        if (! AppSchema::hasColumn('shops', 'business_category')) {
            return collect();
        }

        return PartnerBusiness::query()
            ->whereNotNull('business_category')
            ->selectRaw('business_category, COUNT(*) AS businesses')
            ->groupBy('business_category')
            ->pluck('businesses', 'business_category')
            // Spellings that differ only in case count as one type.
            ->reduce(function ($carry, $n, $name) {
                $name = BusinessTypeList::tidy((string) $name);
                $key = $carry->keys()->first(fn ($k) => BusinessTypeList::same($k, $name)) ?? $name;

                return $name === '' ? $carry : $carry->put($key, ($carry[$key] ?? 0) + (int) $n);
            }, collect());
    }
}
