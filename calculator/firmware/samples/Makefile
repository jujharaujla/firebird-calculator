# Optional hardware builds. The Firebird ROM compiles games.c directly.
OUT ?= ../../.build/samples
FLAGS := -std=c11 -Os -ffunction-sections -fdata-sections -Wall -Wextra -Werror
LIBS := -nostdlib -Wl,-nostdlib,--gc-sections,--start-group -lndls -lsyscalls -l:libc.a -lm -l:libgcc.a -Wl,--end-group
all: $(OUT)/BeamGrove.tns $(OUT)/NumberHop.tns
$(OUT)/BeamGrove.elf: TITLE=BEAM_GROVE
$(OUT)/NumberHop.elf: TITLE=NUMBER_HOP
$(OUT)/%.elf: games.c games.h handheld.c Makefile
	mkdir -p $(OUT)
	nspire-gcc $(FLAGS) -DTITLE=$(TITLE) games.c handheld.c $(LIBS) -o $@
$(OUT)/%.tns: $(OUT)/%.elf
	genzehn --input $< --output $@ --name "$*" --author "Firebird Calculator contributors" --version 1
	genzehn --info --input $@
