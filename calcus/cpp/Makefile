CXX ?= g++
CXXFLAGS ?= -std=c++20 -O2 -Wall -Wextra -Werror -Wpedantic

BUILD_DIR := build
OBJ_DIR := $(BUILD_DIR)/obj
SRC_DIR := src
TEST_DIR := tests

LIB_SRCS := \
	$(SRC_DIR)/complex_math.cpp \
	$(SRC_DIR)/lexer.cpp \
	$(SRC_DIR)/parser.cpp \
	$(SRC_DIR)/eval.cpp \
	$(SRC_DIR)/format.cpp

LIB_OBJS := $(patsubst $(SRC_DIR)/%.cpp,$(OBJ_DIR)/%.o,$(LIB_SRCS))
MAIN_OBJ := $(OBJ_DIR)/main.o
TEST_OBJ := $(OBJ_DIR)/test_calcus.o

BIN := $(BUILD_DIR)/calcus
TEST_BIN := $(BUILD_DIR)/test_calcus

.PHONY: all test unit acceptance clean

all: $(BIN)

$(OBJ_DIR):
	mkdir -p $(OBJ_DIR)

$(OBJ_DIR)/%.o: $(SRC_DIR)/%.cpp $(SRC_DIR)/calcus.hpp $(SRC_DIR)/complex_math.hpp $(SRC_DIR)/lexer.hpp $(SRC_DIR)/parser.hpp | $(OBJ_DIR)
	$(CXX) $(CXXFLAGS) -I$(SRC_DIR) -c -o $@ $<

$(TEST_OBJ): $(TEST_DIR)/test_calcus.cpp $(SRC_DIR)/calcus.hpp $(SRC_DIR)/complex_math.hpp | $(OBJ_DIR)
	$(CXX) $(CXXFLAGS) -I$(SRC_DIR) -c -o $@ $<

$(BIN): $(MAIN_OBJ) $(LIB_OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(MAIN_OBJ) $(LIB_OBJS)

$(TEST_BIN): $(TEST_OBJ) $(LIB_OBJS)
	$(CXX) $(CXXFLAGS) -o $@ $(TEST_OBJ) $(LIB_OBJS)

unit: $(TEST_BIN)
	./$(TEST_BIN)

acceptance: $(BIN)
	python3 ../harness/run_acceptance.py --stage 5 -- ./$(BIN)

test: unit acceptance

clean:
	rm -rf $(BUILD_DIR)
