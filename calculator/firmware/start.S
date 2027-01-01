/* Firebird Calculator. GPL-3.0. ARM926EJ-S reset vector and ROM startup. */
.syntax unified
.cpu arm926ej-s
.arm
.section .vectors, "ax"
.global _start
_start:
    b reset
    .rept 7
    b .
    .endr
reset:
    ldr sp, =0x103fffc0
    ldr r0, =_romdata
    ldr r1, =_data
    ldr r2, =_edata
copy:
    cmp r1, r2
    ldrlo r3, [r0], #4
    strlo r3, [r1], #4
    blo copy
    ldr r2, =_ebss
    mov r3, #0
clear:
    cmp r1, r2
    strlo r3, [r1], #4
    blo clear
    bl calculator_main
    b .
