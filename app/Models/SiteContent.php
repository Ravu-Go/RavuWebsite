<?php

namespace App\Models;

use App\Models\Concerns\HasJsonAttributes;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * Editable copy for one website page, stored in the RAVU app's content_entries table under
 * the key "website.<page>" (e.g. website.home). The body holds the published version, the
 * unpublished draft, and who changed them when. Status is "published" once a version is live.
 */
class SiteContent extends Model
{
    use HasJsonAttributes;

    public const PREFIX = 'website.';

    protected $table = 'content_entries';

    protected $fillable = ['key', 'title', 'draft', 'published', 'published_at', 'published_by', 'draft_updated_at', 'draft_updated_by'];

    protected $attributes = ['status' => 'draft', 'version' => 1];

    protected static function booted(): void
    {
        static::addGlobalScope('website', fn (Builder $query) => $query->where('key', 'like', self::PREFIX.'%'));
        static::saving(function (self $content) {
            $content->status = $content->published !== null ? 'published' : 'draft';
            $content->updated_by = auth()->id() ?? $content->updated_by;
            $content->created_by ??= auth()->id();
            if (! $content->getAttributeFromArray('title')) {
                $label = (string) (config('site_content.pages.'.$content->page.'.label') ?? Str::headline($content->page));
                $content->title = ['en' => $label, 'sw' => $label];
            }
            if ($content->exists && $content->isDirty('body')) {
                $content->version = (int) $content->version + 1;
            }
        });
    }

    protected function casts(): array
    {
        return ['title' => 'array', 'body' => 'array'];
    }

    protected function jsonAttributes(): array
    {
        return [
            'draft' => ['body', 'draft'],
            'published' => ['body', 'published'],
            'published_at' => ['body', 'published_at'],
            'published_by' => ['body', 'published_by'],
            'draft_updated_at' => ['body', 'draft_updated_at'],
            'draft_updated_by' => ['body', 'draft_updated_by'],
        ];
    }

    protected function jsonAttributeCasts(): array
    {
        return ['published_at' => 'datetime', 'draft_updated_at' => 'datetime', 'published_by' => 'integer', 'draft_updated_by' => 'integer'];
    }

    /** The record for a page key ("home"), or a new unsaved one. */
    public static function forPage(string $page): self
    {
        return static::query()->where('key', self::PREFIX.$page)->first()
            ?? new static(['key' => self::PREFIX.$page]);
    }

    /** "home" from "website.home". */
    public function getPageAttribute(): string
    {
        return Str::after((string) $this->getAttributeFromArray('key'), self::PREFIX);
    }

    public function publisherName(): ?string
    {
        return $this->published_by ? User::query()->whereKey($this->published_by)->value('name') : null;
    }

    public function draftEditorName(): ?string
    {
        return $this->draft_updated_by ? User::query()->whereKey($this->draft_updated_by)->value('name') : null;
    }
}
