NODE ?= node
PYTHON ?= python3
SCRIPT := ./calcus.ts

.PHONY: all lint unit acceptance test clean

all: lint

lint:
	$(NODE) --check calcus.ts src/*.ts tests/*.ts

unit:
	$(NODE) --test tests/*.test.ts

acceptance:
	$(PYTHON) ../harness/run_acceptance.py --stage 5 -- $(SCRIPT)

test: lint unit acceptance

clean:
	@:
