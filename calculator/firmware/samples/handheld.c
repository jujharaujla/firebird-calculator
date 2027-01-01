/* SPDX-License-Identifier: MIT
 * Build as an ordinary application for an already compatible Ndless
 * environment. This file does not install, update or modify anything.
 */
#include <libndls.h>
#include "games.h"

#ifndef TITLE
#define TITLE BEAM_GROVE
#endif

/* Current bare-metal newlib declares a fallback C finalizer. The SDK
 * startup code already handles its own finalization before exit. */
__attribute__((weak)) void _fini(void) {}

static unsigned button(void) {
    if (isKeyPressed(KEY_NSPIRE_RIGHT)||isKeyPressed(KEY_NSPIRE_6)) return RIGHT;
    if (isKeyPressed(KEY_NSPIRE_DOWN)||isKeyPressed(KEY_NSPIRE_2)) return DOWN;
    if (isKeyPressed(KEY_NSPIRE_LEFT)||isKeyPressed(KEY_NSPIRE_4)) return LEFT;
    if (isKeyPressed(KEY_NSPIRE_UP)||isKeyPressed(KEY_NSPIRE_8)) return UP;
    if (isKeyPressed(KEY_NSPIRE_ENTER)||isKeyPressed(KEY_NSPIRE_5)) return PLAY;
    if (isKeyPressed(KEY_NSPIRE_R)) return RETRY;
    return REFRESH;
}
int main(void) {
    if (!lcd_init(SCR_320x240_565)) return 1;
    game_step(TITLE,START);
    lcd_blit(game_screen,SCR_320x240_565);
    unsigned previous=button();
    while(!isKeyPressed(KEY_NSPIRE_ESC)) {
        unsigned current=button();
        if (current!=REFRESH && previous==REFRESH) {
            game_step(TITLE,current);
            lcd_blit(game_screen,SCR_320x240_565);
        }
        previous=current;
        msleep(25);
    }
    lcd_init(SCR_TYPE_INVALID);
    return 0;
}
