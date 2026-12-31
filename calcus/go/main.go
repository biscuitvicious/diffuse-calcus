// calcus is a command-line arithmetic expression calculator (Stage 1).
package main

import (
	"errors"
	"fmt"
	"math"
	"os"
	"strconv"
	"strings"
)

const (
	zeroSnap         = 1e-12
	defaultPrecision = 9
	fixedMin         = 1e-6
	fixedMax         = 1e12
)

// parser holds the input slice and current byte offset for Stage 1 scanning.
type parser struct {
	src string
	pos int
}

func (p *parser) skipWS() {
	for p.pos < len(p.src) {
		switch p.src[p.pos] {
		case ' ', '\t', '\n', '\r':
			p.pos++
		default:
			return
		}
	}
}

func (p *parser) parseNumber() (float64, error) {
	start := p.pos
	hasDigits := false

	for p.pos < len(p.src) && isDigit(p.src[p.pos]) {
		p.pos++
		hasDigits = true
	}
	if p.pos < len(p.src) && p.src[p.pos] == '.' {
		p.pos++
		for p.pos < len(p.src) && isDigit(p.src[p.pos]) {
			p.pos++
			hasDigits = true
		}
	}
	if !hasDigits {
		return 0, fmt.Errorf("expected number at column %d", start+1)
	}
	if p.pos < len(p.src) && (p.src[p.pos] == 'e' || p.src[p.pos] == 'E') {
		p.pos++
		if p.pos < len(p.src) && (p.src[p.pos] == '+' || p.src[p.pos] == '-') {
			p.pos++
		}
		expStart := p.pos
		for p.pos < len(p.src) && isDigit(p.src[p.pos]) {
			p.pos++
		}
		if p.pos == expStart {
			return 0, fmt.Errorf("invalid exponent at column %d", expStart+1)
		}
	}

	val, err := strconv.ParseFloat(p.src[start:p.pos], 64)
	if err != nil {
		if errors.Is(err, strconv.ErrRange) {
			return 0, fmt.Errorf("number out of range")
		}
		return 0, fmt.Errorf("invalid number at column %d", start+1)
	}
	return val, nil
}

func (p *parser) parseUnary() (float64, error) {
	p.skipWS()
	if p.pos >= len(p.src) {
		return 0, fmt.Errorf("unexpected end of expression at column %d", p.pos+1)
	}
	switch p.src[p.pos] {
	case '+':
		p.pos++
		return p.parseUnary()
	case '-':
		p.pos++
		v, err := p.parseUnary()
		if err != nil {
			return 0, err
		}
		return -v, nil
	default:
		if isDigit(p.src[p.pos]) || p.src[p.pos] == '.' {
			return p.parseNumber()
		}
		return 0, fmt.Errorf("unexpected character %q at column %d", p.src[p.pos], p.pos+1)
	}
}

func (p *parser) parseExpr() (float64, error) {
	left, err := p.parseUnary()
	if err != nil {
		return 0, err
	}
	for {
		p.skipWS()
		if p.pos >= len(p.src) {
			return left, nil
		}
		op := p.src[p.pos]
		if op != '+' && op != '-' {
			return left, nil
		}
		p.pos++
		right, err := p.parseUnary()
		if err != nil {
			return 0, err
		}
		if op == '+' {
			left += right
		} else {
			left -= right
		}
	}
}

func evaluate(expr string) (float64, error) {
	p := parser{src: expr}
	val, err := p.parseExpr()
	if err != nil {
		return 0, err
	}
	p.skipWS()
	if p.pos < len(p.src) {
		return 0, fmt.Errorf("unexpected character %q at column %d", p.src[p.pos], p.pos+1)
	}
	if math.IsNaN(val) || math.IsInf(val, 0) {
		return 0, fmt.Errorf("result is not finite")
	}
	return val, nil
}

func snapZero(x float64) float64 {
	if math.Abs(x) < zeroSnap {
		return 0
	}
	return x
}

func trimFraction(s string) string {
	if !strings.ContainsRune(s, '.') {
		return s
	}
	s = strings.TrimRight(s, "0")
	return strings.TrimRight(s, ".")
}

func formatReal(x float64, precision int) string {
	x = snapZero(x)
	if x == 0 {
		return "0"
	}
	absX := math.Abs(x)
	if absX >= fixedMin && absX < fixedMax {
		s := trimFraction(strconv.FormatFloat(x, 'f', precision, 64))
		if s == "-0" {
			return "0"
		}
		return s
	}
	s := strconv.FormatFloat(x, 'e', precision, 64)
	eIdx := strings.IndexByte(s, 'e')
	mant := trimFraction(s[:eIdx])
	exp := s[eIdx+1:]
	sign := ""
	if strings.HasPrefix(exp, "-") {
		sign = "-"
		exp = exp[1:]
	} else {
		exp = strings.TrimPrefix(exp, "+")
	}
	exp = strings.TrimLeft(exp, "0")
	if exp == "" {
		exp = "0"
	}
	return mant + "e" + sign + exp
}

func isDigit(b byte) bool {
	return b >= '0' && b <= '9'
}

func isLeadingNegativeNumber(arg string) bool {
	return len(arg) >= 2 && arg[0] == '-' && (isDigit(arg[1]) || arg[1] == '.')
}

func collectExpr(args []string) (string, error) {
	var parts []string
	afterDashDash := false
	for _, arg := range args {
		if !afterDashDash && arg == "--" {
			afterDashDash = true
			continue
		}
		if !afterDashDash && strings.HasPrefix(arg, "-") && arg != "-" && !isLeadingNegativeNumber(arg) {
			return "", fmt.Errorf("unknown option %q", arg)
		}
		parts = append(parts, arg)
	}
	if len(parts) == 0 {
		return "", fmt.Errorf("missing expression")
	}
	return strings.Join(parts, " "), nil
}

func run(args []string) (string, int, string) {
	expr, err := collectExpr(args)
	if err != nil {
		return "", 2, fmt.Sprintf("error: %s\nusage: calcus [--] <EXPR>...\n", err)
	}
	val, err := evaluate(expr)
	if err != nil {
		return "", 1, fmt.Sprintf("error: %s\n", err)
	}
	return formatReal(val, defaultPrecision) + "\n", 0, ""
}

func main() {
	out, code, errOut := run(os.Args[1:])
	if out != "" {
		_, _ = os.Stdout.WriteString(out)
	}
	if errOut != "" {
		_, _ = os.Stderr.WriteString(errOut)
	}
	os.Exit(code)
}
