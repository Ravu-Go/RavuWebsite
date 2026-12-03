<?php

namespace App\Services\LicenceVerification;

use RuntimeException;

/**
 * The OCR engine could not run (not installed, crashed, timed out). Not the partner's fault:
 * the check stays pending and is tried again; it never counts as a failed attempt.
 */
class LicenceReadFailed extends RuntimeException {}
