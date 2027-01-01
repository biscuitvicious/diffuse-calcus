NODE ?= node
PYTHON ?= python3
SCRIPT := ./calcus.js

.PHONY: all lint unit acceptance test clean

all: lint

lint:
	$(NODE) --check calcus.js src/*.js tests/*.js

unit:
	$(NODE) --test tests/*.test.js

acceptance:
	$(PYTHON) ../harness/run_acceptance.py --stage 5 -- $(SCRIPT)

test: lint unit acceptance

clean:
	@:
