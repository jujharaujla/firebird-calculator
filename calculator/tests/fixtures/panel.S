/* Original CX II keypad diagnostic, GPL-3.0. No TI firmware is used.
 * 88 red/green LCD pixels show the key matrix. The blue marker is followed
 * by contact, press, and right-half position for a legacy touchpad.
 * Assemble with arm-none-eabi-gcc -c panel.S -o panel.o
 * Extract with arm-none-eabi-objcopy -O binary -j .text panel.o panel.bin
 */
.syntax unified
.cpu arm926ej-s
.arm
.global _start
_start:
    ldr r0, =0xc0000000
    mov r1, #239
    str r1, [r0,#4]
    ldr r1, =0x013f0001
    str r1, [r0,#8]
    ldr r9, =0x10010000
    str r9, [r0,#16]
    ldr r1, =0x92d
    str r1, [r0,#24]
    ldr r4, =0x900e0000
    ldr r1, =0x0b08
    str r1, [r4,#4]
    ldr r1, =0x08000103
    str r1, [r4]
    ldr r10, =0x90140810
    ldr r6, =0xf800
    ldr r7, =0x07e0
    ldr r8, =0x001f
    ldr r12, =0x90050000
    mov r0, #255
    str r0, [r12,#0x10]
    mov r0, #4
    str r0, [r12,#0x10]
repeat:
    mov r5, r9
    add r11, r4, #16
    mov r1, #4
pair:
    ldr r0, [r11], #4
    cmp r1, #4
    bne normal
    ldr r2, [r10]
    tst r2, #0x100
    orreq r0, r0, #0x200
normal:
    bl row
    lsr r0, r0, #5
    bl row
    subs r1,r1,#1
    bne pair
    strh r8, [r5], #2
    mov r0, #0
    str r0, [r12,#0x38]
    str r0, [r12,#0x10]
    mov r0, #0x100
    str r0, [r12,#0x10]
    str r0, [r12,#0x10]
    str r0, [r12,#0x10]
    ldr r1, [r12,#0x10]
    ldr r2, [r12,#0x10]
    ldr r3, [r12,#0x10]
    cmp r1, #1
    strheq r7, [r5], #2
    strhne r6, [r5], #2
    cmp r2, #100
    strheq r7, [r5], #2
    strhne r6, [r5], #2
    cmp r3, #5
    strhhs r7, [r5]
    strhlo r6, [r5]
    b repeat
row:
    mov r2, #11
cell:
    lsrs r0, r0, #1
    strhcs r7,[r5],#2
    strhcc r6,[r5],#2
    subs r2,r2,#1
    bne cell
    bx lr
