<?php

namespace App\Services\LicenceVerification;

/** Turns a licence file (image or PDF) into text. */
interface LicenceTextReader
{
    /**
     * How far the page must be turned clockwise to stand upright: 0, 90, 180 or 270.
     *
     * @throws LicenceReadFailed
     */
    public function orientation(string $path, string $mime): int;

    /**
     * Read the file at $path, turned $rotation degrees clockwise first. With $redCutoff the
     * page is reduced to black and white on its red channel at that level (0-255): the pink
     * security pattern of the paper licence turns white, black print and blue ink stay black.
     *
     * @throws LicenceReadFailed when the reader itself fails (missing, crashed, timed out)
     */
    public function read(string $path, string $mime, int $rotation = 0, ?int $redCutoff = null): string;
}
