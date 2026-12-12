<?php

namespace App\Services\LicenceVerification;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;

/**
 * Reads a licence with Tesseract OCR on this server (a PDF's first page is rendered with
 * Poppler's pdftoppm first). Small images are enlarged, rotated scans are turned upright with
 * Tesseract's orientation detection, and the paper licence's pink pattern can be filtered
 * out. Files never leave the server.
 */
class TesseractLicenceReader implements LicenceTextReader
{
    /** Images narrower than this are enlarged before reading: Tesseract wants ~300 dpi text. */
    private const MIN_WIDTH = 1800;

    /** Orientation confidence above which the first answer is trusted. */
    private const SURE_ORIENTATION = 5.0;

    public function orientation(string $path, string $mime): int
    {
        if ($mime === 'application/pdf') {
            return 0; // a PDF page is the right way up
        }
        $work = $this->workDir();
        try {
            // Orientation detection (osd) needs no text recognition: about a second. The paper
            // form's pink pattern hides its text from it, so a doubtful answer is asked again
            // with the pattern filtered out, and the surer answer wins.
            $best = [0, 0.0];
            foreach ([null, 140] as $redCutoff) {
                $out = $this->run([config('partner.licence_verification.tesseract'), $this->prepare($path, $mime, 0, $redCutoff, $work), 'stdout', '--psm', '0'], allowFailure: true);
                if (preg_match('/Rotate:\s*(\d+)/', $out, $m) && preg_match('/Orientation confidence:\s*([\d.]+)/', $out, $c) && (float) $c[1] > $best[1]) {
                    $best = [(int) $m[1] % 360, (float) $c[1]];
                }
                if ($best[1] >= self::SURE_ORIENTATION) {
                    break;
                }
            }

            return in_array($best[0], [90, 180, 270], true) ? $best[0] : 0;
        } finally {
            File::deleteDirectory($work);
        }
    }

    public function read(string $path, string $mime, int $rotation = 0, ?int $redCutoff = null): string
    {
        $work = $this->workDir();

        try {
            $image = $mime === 'application/pdf' ? $this->renderPdf($path, $work) : $path;
            $image = $this->prepare($image, $mime === 'application/pdf' ? 'image/png' : $mime, $rotation, $redCutoff, $work);

            // psm 4: one column of text of varying sizes keeps each "label: value" row together.
            return $this->run([config('partner.licence_verification.tesseract'), $image, 'stdout', '--psm', '4', '-l', 'eng']);
        } finally {
            File::deleteDirectory($work);
        }
    }

    private function workDir(): string
    {
        $work = sys_get_temp_dir().'/ravu-licence-ocr-'.Str::lower((string) Str::ulid());
        try {
            File::ensureDirectoryExists($work, 0700);
        } catch (\Throwable $e) {
            throw new LicenceReadFailed('Could not create the temporary OCR directory.', previous: $e);
        }

        return $work;
    }

    private function renderPdf(string $path, string $work): string
    {
        $this->run([config('partner.licence_verification.pdftoppm'), '-r', '300', '-f', '1', '-l', '1', '-png', '-singlefile', $path, $work.'/page']);

        return $work.'/page.png';
    }

    /**
     * Enlarge small images, turn the image, optionally reduce it to black and white on its red
     * channel, and save a PNG for Tesseract (it cannot read WebP everywhere). Colour is kept
     * otherwise: greying would fade the light-blue licence number of the digital licence.
     */
    private function prepare(string $path, string $mime, int $rotation, ?int $redCutoff, string $work): string
    {
        $image = match ($mime) {
            'image/jpeg' => @imagecreatefromjpeg($path),
            'image/png' => @imagecreatefrompng($path),
            'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($path) : false,
            default => false,
        };
        if (! $image) {
            throw new LicenceReadFailed("Could not open the {$mime} image.");
        }
        if (! imageistruecolor($image)) {
            imagepalettetotruecolor($image);
        }

        if (imagesx($image) < self::MIN_WIDTH) {
            // imagecopyresampled works on every GD build (imagescale's bicubic mode does not).
            $height = (int) round(imagesy($image) * self::MIN_WIDTH / imagesx($image));
            $larger = imagecreatetruecolor(self::MIN_WIDTH, $height);
            if (! imagecopyresampled($larger, $image, 0, 0, 0, 0, self::MIN_WIDTH, $height, imagesx($image), imagesy($image))) {
                throw new LicenceReadFailed('Could not enlarge the image.');
            }
            $image = $larger;
        }
        if ($rotation % 360 !== 0) {
            // GD turns counter-clockwise; $rotation is clockwise.
            $image = imagerotate($image, 360 - $rotation, imagecolorallocate($image, 255, 255, 255)) ?: $image;
        }
        if ($redCutoff !== null) {
            // Keep only the red channel, then make each of its (at most 256) levels black or
            // white through the palette: one pass over 256 colours instead of every pixel.
            imagefilter($image, IMG_FILTER_COLORIZE, 0, -255, -255);
            imagetruecolortopalette($image, false, 256);
            for ($i = 0, $n = imagecolorstotal($image); $i < $n; $i++) {
                $level = imagecolorsforindex($image, $i)['red'] < $redCutoff ? 0 : 255;
                imagecolorset($image, $i, $level, $level, $level);
            }
        }

        $out = $work.'/prepared-'.Str::lower(Str::random(6)).'.png';
        if (! imagepng($image, $out)) {
            throw new LicenceReadFailed('Could not prepare the image for reading.');
        }

        return $out;
    }

    /** @param  list<string>  $command */
    private function run(array $command, bool $allowFailure = false): string
    {
        $process = new Process($command, null, ['OMP_THREAD_LIMIT' => '1']);
        $process->setTimeout(config('partner.licence_verification.timeout'));

        try {
            $process->run();
        } catch (\Throwable $e) {
            throw new LicenceReadFailed("{$command[0]} did not finish: {$e->getMessage()}", previous: $e);
        }
        if (! $process->isSuccessful() && ! $allowFailure) {
            throw new LicenceReadFailed("{$command[0]} failed ({$process->getExitCode()}): ".Str::limit(trim($process->getErrorOutput()), 300));
        }

        return $process->getOutput();
    }
}
