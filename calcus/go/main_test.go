package main

import (
	"math"
	"strings"
	"testing"
)

func TestEvaluateErrorsAndSpans(t *testing.T) {
	cases := []struct {
		expr string
		want string
	}{
		{"", "error[col 1]:"},
		{"   \t\r\n", "error[col 7]:"},
		{".", "error[col 1]:"},
		{"1e", "error[col 3]:"},
		{"1e+", "error[col 4]:"},
		{"1e-", "error[col 4]:"},
		{"1e999", "error[col 1]:"},
		{"1e308 + 1e308", "error: result is not finite"},
		{"1 +", "error[col 4]:"},
		{"1 + @", "error[col 5]:"},
		{"1 + * 2", "error[col 5]:"},
		{"(1 + 2", "column 1"},
		{"1 + 2)", "error[col 6]:"},
		{"1 2", "error[col 3]:"},
		{"5 / 0", "division by zero"},
		{"5 % 0", "modulo by zero"},
		{"()", "error[col 2]:"},
		{"-(@)", "error[col 3]:"},
	}
	for _, tc := range cases {
		_, err := evaluate(tc.expr)
		if err == nil {
			t.Errorf("evaluate(%q) unexpectedly succeeded", tc.expr)
			continue
		}
		if !strings.Contains(err.Error(), tc.want) {
			t.Errorf("evaluate(%q) err = %q, want substring %q", tc.expr, err.Error(), tc.want)
		}
	}
}

func TestEvaluateModuloAndPrecedence(t *testing.T) {
	val, err := evaluate("-7.5 % 2")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if math.Abs(val-(-1.5)) > 1e-12 {
		t.Fatalf("got %v, want -1.5", val)
	}
}

func TestFormatRealEdgeCases(t *testing.T) {
	cases := []struct {
		x    float64
		prec int
		want string
	}{
		{0, 9, "0"},
		{-1e-13, 9, "0"},
		{1e12, 9, "1e12"},
		{-2.5e-7, 9, "-2.5e-7"},
		{1.23456, 3, "1.235"},
		{-0.0001, 2, "0"},
		{1e20, 0, "1e20"},
	}
	for _, tc := range cases {
		if got := formatReal(tc.x, tc.prec); got != tc.want {
			t.Errorf("formatReal(%v, %d) = %q, want %q", tc.x, tc.prec, got, tc.want)
		}
	}
}

func TestRunRouting(t *testing.T) {
	out, code, errOut := run(nil)
	if code != 2 || out != "" || !strings.Contains(errOut, "missing expression") {
		t.Fatalf("empty args: got (%q, %d, %q)", out, code, errOut)
	}

	out, code, errOut = run([]string{"--bogus", "1"})
	if code != 2 || out != "" || !strings.Contains(errOut, "unknown option") {
		t.Fatalf("unknown option: got (%q, %d, %q)", out, code, errOut)
	}

	out, code, errOut = run([]string{"-2.5", "*", "(3", "+", "1)"})
	if code != 0 || errOut != "" || out != "-10\n" {
		t.Fatalf("leading negative: got (%q, %d, %q)", out, code, errOut)
	}

	out, code, errOut = run([]string{"--", "-.5 + 1"})
	if code != 0 || errOut != "" || out != "0.5\n" {
		t.Fatalf("dash-dash leading dot: got (%q, %d, %q)", out, code, errOut)
	}

	out, code, errOut = run([]string{"1 + * 2"})
	if code != 1 || out != "" || !strings.Contains(errOut, "error[col 5]:") {
		t.Fatalf("syntax error: got (%q, %d, %q)", out, code, errOut)
	}
}
