<?php

use Illuminate\Database\Schema\Builder;

/*
 * "Use the discussion's tag color" used to apply only when no card color was
 * set, so with a color set it did nothing. Now it takes the tag's color over the
 * card color: switch it off where it did nothing, so no card changes on update.
 */
return [
    'up' => function (Builder $schema) {
        $settings = $schema->getConnection()->table('settings');
        $on = (bool) (clone $settings)->where('key', 'ernestdefoe-marquee.backdrop_tag_color')->value('value');
        $color = trim((string) (clone $settings)->where('key', 'ernestdefoe-marquee.backdrop_color')->value('value'));

        if ($on && $color !== '') {
            (clone $settings)->where('key', 'ernestdefoe-marquee.backdrop_tag_color')->update(['value' => '0']);
        }
    },
    'down' => function (Builder $schema) {
        // Nothing to put back: off was what it showed.
    },
];
