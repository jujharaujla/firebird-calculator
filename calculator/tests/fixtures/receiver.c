/*
 * Original test-only ARM guest for Firebird's CX II USB transport. GPL-3.0.
 * Receives one file into SDRAM and stops. It does not execute or install it.
 * The browser never loads this fixture as its built-in calculator.
 */
#include <stdint.h>

#define USB(off) (*(volatile uint32_t *)(0xb0000000u + (off)))
static volatile uint8_t *const rx = (uint8_t *)0x10018000;
static volatile uint8_t *const tx = (uint8_t *)0x10019000;
static volatile uint8_t *const received = (uint8_t *)0x10800000;

static void stop(void) {
    for (;;) __asm__ volatile("mcr p15, 0, r0, c7, c0, 4");
}
static void send(unsigned service, unsigned seq, unsigned length) {
    tx[0] = 0;
    tx[1] = service;
    tx[2] = 1;
    tx[3] = 254;
    tx[4] = tx[5] = tx[6] = 0;
    tx[7] = length;
    tx[8] = seq >> 8;
    tx[9] = seq;
    tx[10] = tx[11] = 0;
    unsigned sum = 0;
    for (unsigned i=0; i<length; i++) sum += (unsigned)tx[i] << ((i&1) ? 0 : 8);
    while (sum>>16) sum = (sum & 65535) + (sum >> 16);
    tx[10] = (~sum)>>8;
    tx[11] = ~sum;
    USB(0x30c) = (uintptr_t)tx;
    USB(0x308) = (length<<8) | 3;
}
static void reply(unsigned port, int ready) {
    for (int i=12; i<30; i++) tx[i] = 0;
    tx[12] = 0x54;
    tx[13] = 0xfd;
    tx[14] = 0x64;
    tx[15] = 1;
    tx[16] = 0x40;
    tx[17] = port;
    tx[18] = 0x64;
    tx[20] = 1;
    tx[21] = 0x80;
    tx[24] = ready ? 1 : 2;
    tx[26] = 1;
    tx[28] = ready ? 4 : 255;
    send(4,1,28+tx[24]);
}
void calculator_main(void) {
    while (!(USB(0x144)&1)) {}
    USB(0x144) = 1;
    USB(0x180) = 64;
    USB(0x1a0) = 0;
    USB(0x1a8) = 1;
    tx[12] = 0;
    send(2,1,13); // time synchronization
    unsigned total=0, remaining=0, port=0;
    while (1) {
        unsigned length;
        while (!(length=USB(0x1b0))) {}
        if (length>1024) stop();
        USB(0x30c) = (uintptr_t)rx;
        USB(0x308) = (length<<8) | 1;
        if (rx[1]!=4 || length<29) continue;
        const unsigned seq = (rx[8]<<8) | rx[9];
        unsigned offset=28, size=rx[24];
        if (size==255) {
            if (length<33) stop();
            offset=32;
            size=(rx[30]<<8) | rx[31];
        }
        if (size<1 || offset+size>length) stop();
        if (rx[offset]==3) {
            port=rx[21];
            if (port!=0x80 && port!=0x60) stop();
            unsigned n=offset+size-4;
            remaining=((unsigned)rx[n]<<24) | (rx[n+1]<<16) | (rx[n+2]<<8) | rx[n+3];
            if (!remaining || remaining>32u*1024*1024) stop();
            send(0x84,seq,12);
            reply(port,1);
        } else if (rx[offset]==5) {
            if (size-1>remaining) stop();
            for (unsigned i=1; i<size; i++) received[16+total+i-1] = rx[offset+i];
            remaining-=size-1;
            send(0x84,seq,12);
            if (!total && port==0x80) reply(port,0);
            total+=size-1;
            if (!remaining) {
                const char *tag="FirebirdUSB/recv";
                for (int i=0;i<16;i++) received[i]=tag[i];
                reply(port,0);
                stop();
            }
        }
    }
}
