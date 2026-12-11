<?php

namespace App\Models;

use App\Models\Concerns\BumpsAppVersion;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An in-app notification (the RAVU app's user_notifications table). Title and body are
 * {en, sw}; website notifications have type "website.partner" and data {url}.
 */
class UserNotification extends Model
{
    use BumpsAppVersion;
    protected $table = 'user_notifications';

    protected $guarded = ['id'];

    protected $attributes = ['version' => 1];

    protected function casts(): array
    {
        return ['title' => 'array', 'body' => 'array', 'data' => 'array', 'read_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function markAsRead(): void
    {
        if ($this->read_at === null) {
            $this->forceFill(['read_at' => now()])->save();
        }
    }

    /** {subject, message, url}, the shape the partner portal shows. */
    public function portalData(): array
    {
        return [
            'subject' => $this->title['en'] ?? '',
            'message' => $this->body['en'] ?? '',
            'url' => $this->data['url'] ?? '/partner-dashboard',
        ];
    }
}
