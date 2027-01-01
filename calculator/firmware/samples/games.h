/* SPDX-License-Identifier: MIT */
#ifndef FIREBIRD_GAMES_H
#define FIREBIRD_GAMES_H
#include <stdint.h>
enum CalculatorGame { BEAM_GROVE = 1, NUMBER_HOP = 2 };
enum CalculatorKey { REFRESH, RIGHT, DOWN, LEFT, UP, PLAY, UNDO, RETRY, START, TAP = 100 };
extern uint16_t game_screen[240][320];
/* One input, one complete RGB565 frame. No network, file access or OS calls. */
unsigned game_step(unsigned game, unsigned key);
#endif
