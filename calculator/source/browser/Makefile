# Build only the Firebird engine. The DOM keypad replaces the Qt window.
CC := emcc
CXX := em++
FLAGS := -O3 -flto -DNDEBUG -DNO_TRANSLATION -DFIREBIRD_BROWSER -I.. -sUSE_ZLIB=1
BUILD := ../../.build/core
OUT := ../../web/runtime
C := armsnippets_loader asmcode casplus des disasm gdbstub interrupt lcd link mem misc mmu schedule serial sha256 usb usblink
CPP := arm_interpreter coproc cpu debug emu flash gif thumb_interpreter usblink_queue keypad cx2 usb_cx2 usblink_cx2 fieldparser
OBJS := $(addprefix $(BUILD)/,$(addsuffix .o,$(C) $(CPP) os-emscripten bridge))
all: $(OUT)/firebird.js

$(BUILD) $(OUT):
	mkdir -p $@

$(BUILD)/%.o: ../core/%.c Makefile | $(BUILD)
	$(CC) $(FLAGS) -std=gnu11 -MMD -c $< -o $@
$(BUILD)/%.o: ../core/%.cpp Makefile | $(BUILD)
	$(CXX) $(FLAGS) -std=c++17 -MMD -c $< -o $@
$(BUILD)/os-emscripten.o: ../core/os/os-emscripten.cpp Makefile | $(BUILD)
	$(CXX) $(FLAGS) -std=c++17 -MMD -c $< -o $@
$(BUILD)/bridge.o: bridge.cpp Makefile | $(BUILD)
	$(CXX) $(FLAGS) -std=c++17 -MMD -c $< -o $@

$(OUT)/firebird.js: $(OBJS) | $(OUT)
	$(CXX) $(FLAGS) $^ -o $@ --no-entry -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=worker,node \
	  -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=1073741824 -sDYNAMIC_EXECUTION=0 -sFORCE_FILESYSTEM=1 \
	  -sEXPORTED_RUNTIME_METHODS=FS,ccall,HEAPU8 -sSTACK_SIZE=1048576 -sSUPPORT_LONGJMP=emscripten
-include $(OBJS:.o=.d)
