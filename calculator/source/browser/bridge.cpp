// Firebird web front end, December 2026. GPL-3.0. See ../LICENSE.
#include <emscripten.h>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include "core/emu.h"
#include "core/fieldparser.h"
#include "core/cpu.h"
#include "core/keypad.h"
#include "core/lcd.h"
#include "core/mem.h"
#include "core/usblink_queue.h"

int emu_web_run(double deadline);

static bool running, standalone;
static int transfer_status;
static void transfer_progress(int progress, void *) { transfer_status = progress; }

extern "C" {
void gui_do_stuff(bool) {}
int gui_getchar() { return -1; }
void gui_putchar(char) {}
void gui_debug_vprintf(const char *format, va_list ap) { vfprintf(stderr, format, ap); }
void gui_debug_printf(const char *format, ...) {
    va_list args;
    va_start(args, format);
    gui_debug_vprintf(format, args);
    va_end(args);
}
void gui_status_printf(const char *, ...) {}
void gui_perror(const char *msg) { perror(msg); }
void gui_set_busy(bool) {}
void gui_show_speed(double) {}
void gui_usblink_changed(bool) {}
void gui_debugger_entered_or_left(bool) {}
void gui_debugger_request_input(debug_input_cb) {}
void throttle_timer_on() {}
void throttle_timer_off() {}
void throttle_timer_wait(unsigned int) {}

// Run in a fresh worker, before any CPU has been started. Pass the user's
// original manufacturer data and the unmodified components to Firebird's
// desktop flash builder. The OS package itself is sent later by USB.
EMSCRIPTEN_KEEPALIVE int fb_prepare(int family, int diags) {
    if (running || family < 28 || family > 30) return -1;
    uint8_t header[2048];
    FILE *file = fopen("/manuf", "rb");
    if (!file) return -1;
    size_t bytes = fread(header, 1, sizeof(header), file);
    fclose(file);
    FieldParser fields(header, bytes, true);
    if (!fields.isValid() || fields.id() != 0x5000) return -1;
    auto model = fields.subField(0x5100);
    if (!model.isValid() || model.sizeOfData() != 2) return -1;
    if (model.data()[0] || model.data()[1] != family) return -2;
    const char *parts[] = {"/manuf", "/bootloader", diags ? "/diags" : nullptr, "/installer"};
    uint8_t *image = nullptr;
    size_t size = 0;
    bool ok = flash_create_new(true, parts, family << 4, 0, true, &image, &size);
    if (ok && size == 132 * 1024 * 1024) {
        FILE *out = fopen("/prepared", "wb");
        ok = out && fwrite(image, 1, size, out) == size;
        if (out && fclose(out)) ok = false;
    } else ok = false;
    free(image);
    return ok ? 1 : 0;
}

// Each worker owns one isolated machine. Empty flash selects our own ROM,
// which runs entirely from ROM and SDRAM and never touches a NAND controller.
EMSCRIPTEN_KEEPALIVE int fb_boot(int bundled, int resume) {
    if (running) return 0;
    standalone = bundled;
    path_boot1 = "/boot";
    path_flash = bundled ? "" : "/flash";
    turbo_mode = true;
    do_translate = false;
    running = emu_start(0, 0, resume ? "/session" : nullptr);
    return running ? product : 0;
}

EMSCRIPTEN_KEEPALIVE int fb_run(int ms) {
    if (!running) return -1;
    return emu_web_run(emscripten_get_now() + ms);
}

EMSCRIPTEN_KEEPALIVE uint8_t *fb_mailbox() {
    return running && standalone ? mem_areas[1].ptr : nullptr;
}

// The host posts a request in SDRAM, then wakes our ROM at its WFI boundary.
EMSCRIPTEN_KEEPALIVE int fb_wake() {
    if (!running || !standalone || !(cpu_events & EVENT_WAITING)) return 0;
    cpu_events &= ~EVENT_WAITING;
    arm.reg[15] += 4;
    return 1;
}

EMSCRIPTEN_KEEPALIVE void fb_key(int id, bool down) {
    if (running && id >= 0 && id < KEYPAD_ROWS * KEYPAD_COLS)
        keypad_set_key(id / KEYPAD_COLS, id % KEYPAD_COLS, down);
}
EMSCRIPTEN_KEEPALIVE void fb_touch(float x, float y, bool contact, bool down) {
    if (running) touchpad_set_state(x, y, contact, down);
}

EMSCRIPTEN_KEEPALIVE uint32_t *fb_frame() {
    static uint16_t rgb[320 * 240];
    static uint32_t rgba[320 * 240];
    if (!running) return nullptr;
    lcd_cx_draw_frame(rgb);
    for (unsigned i = 0; i < 320 * 240; ++i) {
        const uint32_t p = rgb[i];
        const uint32_t r = (p >> 11) * 255 / 31;
        const uint32_t g = ((p >> 5) & 63) * 255 / 63;
        const uint32_t b = (p & 31) * 255 / 31;
        rgba[i] = emulate_cx ? 0xff000000u | (b << 16) | (g << 8) | r
                            : 0xff000000u | ((15 - (p & 15)) * 0x111111u);
    }
    return rgba;
}

EMSCRIPTEN_KEEPALIVE int fb_save() {
    if (!running || standalone) return -1;
    for (bool dirty : nand.nand_block_modified)
        if (dirty) return flash_save_changes() ? 1 : -1;
    return 0;
}
EMSCRIPTEN_KEEPALIVE int fb_snapshot() {
    return running && !standalone && !usblink_queue_size() && emu_suspend("/session");
}
EMSCRIPTEN_KEEPALIVE int fb_import(const char *path) {
    if (!running || standalone || usblink_queue_size()) return 0;
    transfer_status = 0;
    usblink_queue_put_file(path, "", transfer_progress, nullptr);
    return 1;
}
EMSCRIPTEN_KEEPALIVE int fb_send_os(const char *path) {
    if (!running || standalone || usblink_queue_size()) return 0;
    transfer_status = 0;
    usblink_queue_send_os(path, transfer_progress, nullptr);
    return 1;
}
EMSCRIPTEN_KEEPALIVE int fb_progress() { return transfer_status; }
EMSCRIPTEN_KEEPALIVE void fb_cancel() { usblink_queue_reset(); }
}
