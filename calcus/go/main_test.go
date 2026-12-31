package main

import (
	"strings"
	"testing"
)

func TestEvaluateErrors(t *testing.T) {
	cases := []string{
		"",
		"   \t\r\n",
		".",
		"1e",
		"1e+",
		"1e-",
		"1e999",
		"1e308 + 1e308",
		"1 +",
		"1 + @",
		"1 2",
		"-",
		"-.",
		"-@",
	}
	for _, expr := range cases {
		if _, err := evaluate(expr); err == nil {
			t.Errorf("evaluate(%q) unexpectedly succeeded", expr)
		}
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

	out, code, errOut = run([]string{"-2.5", "+", "3"})
	if code != 0 || errOut != "" || out != "0.5\n" {
		t.Fatalf("leading negative: got (%q, %d, %q)", out, code, errOut)
	}

	out, code, errOut = run([]string{"--", "-.5 + 1"})
	if code != 0 || errOut != "" || out != "0.5\n" {
		t.Fatalf("dash-dash leading dot: got (%q, %d, %q)", out, code, errOut)
	}

	out, code, errOut = run([]string{"1 + @"})
	if code != 1 || out != "" || errOut == "" {
		t.Fatalf("syntax error: got (%q, %d, %q)", out, code, errOut)
	}
}
