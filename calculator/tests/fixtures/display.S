/*
 * Original Firebird hardware smoke test, GPL-3.0. No TI bytes.
 * Sets up the LCD and scans the keypad of a CX / CX II. The panel starts
 * blue and permanently turns green on a press of 1 (row 1, column 7).
 */
.syntax unified
.cpu arm926ej-s
.arm
.global _start
_start:
    ldr r0, =0xc0000000
    mov r1, #239
    str r1, [r0, #4]
    ldr r1, =0x013f0001
    str r1, [r0, #8]
    ldr r1, =0x10010000
    str r1, [r0, #16]
    ldr r1, =0x92d
    str r1, [r0, #24]
#ifdef PROBE_TOUCHPAD
    /* CX II CapTIvate status bytes start with 0, 1. The other controller
       returns relative motion instead, which is zero at rest. */
    ldr r4, =0x90050010
    mov r1, #6
    str r1, [r4]
    mov r1, #0x100
    str r1, [r4]
    str r1, [r4]
    ldr r0, [r4]
    ldr r0, [r4]
    cmp r0, #1
    ldreq r3, =0x07e007e0
    ldrne r3, =0x001f001f
#else
    ldr r4, =0x900e0000
    ldr r1, =0x0b08
    str r1, [r4, #4]
    ldr r1, =0x08000103
    str r1, [r4]
    ldr r3, =0x001f001f
    bl paint
loop:
    ldr r0, [r4, #0x10]
    tst r0, #0x00800000
    beq loop
    ldr r3, =0x07e007e0
#endif
    bl paint
done:
    mcr p15, 0, r0, c7, c0, 4
    b done
paint:
    ldr r2, =0x10010000
    ldr r1, =38400
fill:
    str r3, [r2], #4
    subs r1, r1, #1
    bne fill
    bx lr
