ENTRY(_start)
MEMORY {
    ROM (rx) : ORIGIN = 0, LENGTH = 512K
    /* The first 64 KiB of emulated SDRAM is reserved for the host interface. */
    RAM (rwx) : ORIGIN = 0x10010000, LENGTH = 3M
}
SECTIONS {
    .text : { KEEP(*(.vectors)) *(.text*) *(.rodata*) } > ROM
    .ARM.exidx : { *(.ARM.exidx*) } > ROM
    .data : { _data = .; *(.data*) . = ALIGN(4); _edata = .; } > RAM AT> ROM
    _romdata = LOADADDR(.data);
    .bss (NOLOAD) : { *(.bss*) *(COMMON) . = ALIGN(4); _ebss = .; end = .; } > RAM
}
