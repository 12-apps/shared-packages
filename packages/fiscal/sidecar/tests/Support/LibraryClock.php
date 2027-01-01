<?php

declare(strict_types=1);

namespace Fiscal\Sidecar\Tests\Support {
    /**
     * The clock sped-nfe's traits read. They call an unqualified `date()`, so
     * the function below, in their own namespace, answers in its place.
     *
     * PHP binds such a call the first time it runs: this file must be loaded
     * before the library builds anything, which a `require_once` at the top of a
     * test file does (PHPUnit loads every test file before it runs the first
     * test). Until `set()`, and again after `reset()`, it is the machine's own
     * clock, so no other test sees a day it did not choose.
     */
    final class LibraryClock
    {
        private static ?int $now = null;
        private static int $reads = 0;

        public static function set(string $instant): void
        {
            self::$now = (new \DateTimeImmutable($instant))->getTimestamp();
            self::$reads = 0;
        }

        public static function reset(): void
        {
            self::$now = null;
            self::$reads = 0;
        }

        /** How often the library asked for the date since `set()`. */
        public static function reads(): int
        {
            return self::$reads;
        }

        public static function date(string $format, ?int $timestamp): string
        {
            if (self::$now === null || $timestamp !== null) {
                return \date($format, $timestamp);
            }
            self::$reads++;
            // The service runs in UTC, whatever this machine is set to.
            return \gmdate($format, self::$now);
        }
    }
}

namespace NFePHP\NFe\Traits {
    function date(string $format, ?int $timestamp = null): string
    {
        return \Fiscal\Sidecar\Tests\Support\LibraryClock::date($format, $timestamp);
    }
}
