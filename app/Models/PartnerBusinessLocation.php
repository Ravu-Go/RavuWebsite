<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A branch or station of a partner business (the RAVU app's "shop_locations").
 * Each one shares the business's TIN and licence unless it carries its own; a branch with its
 * own licence also has its own licence document (see PartnerDocument::keyForBranch).
 */
class PartnerBusinessLocation extends Model
{
    protected $table = 'shop_locations';

    protected $fillable = [
        'label', 'address', 'area_code', 'phone', 'is_primary',
        'uses_business_tin', 'tin', 'uses_business_licence', 'business_licence_number', 'business_licence_expires_on',
    ];

    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
            'uses_business_tin' => 'boolean',
            'uses_business_licence' => 'boolean',
            'business_licence_expires_on' => 'date:Y-m-d',
        ];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(PartnerBusiness::class, 'shop_id');
    }
}
