CC := arm-none-eabi-gcc
OUT := ../.build/firmware
CFLAGS := -std=c11 -mcpu=arm926ej-s -marm -mfloat-abi=soft -Os -ffunction-sections -fdata-sections -Wall -Wextra -Werror
all: ../web/runtime/calculator.bin ../tests/fixtures/receiver.bin ../tests/fixtures/touchpad.bin
../tests/fixtures/touchpad.bin: ../tests/fixtures/display.S Makefile
	mkdir -p $(OUT)
	$(CC) -DPROBE_TOUCHPAD -c $< -o $(OUT)/touchpad.o
	arm-none-eabi-objcopy -O binary -j .text $(OUT)/touchpad.o $@
	chmod 644 $@
../tests/fixtures/receiver.bin: start.S ../tests/fixtures/receiver.c rom.ld Makefile
	mkdir -p $(OUT)
	$(CC) $(CFLAGS) -nostdlib -T rom.ld -Wl,--gc-sections start.S ../tests/fixtures/receiver.c -o $(OUT)/receiver.elf
	arm-none-eabi-objcopy -O binary $(OUT)/receiver.elf $@
	chmod 644 $@
../web/runtime/calculator.bin: start.S calculator.c calculus.h samples/games.c samples/games.h rom.ld Makefile
	mkdir -p $(OUT) ../web/runtime
	$(CC) $(CFLAGS) -nostartfiles -T rom.ld -Wl,--gc-sections,-Map=$(OUT)/calculator.map \
	    start.S calculator.c samples/games.c -o $(OUT)/calculator.elf --specs=nosys.specs -lm
	arm-none-eabi-objcopy -O binary $(OUT)/calculator.elf $@
	chmod 644 $@
	arm-none-eabi-size $(OUT)/calculator.elf
