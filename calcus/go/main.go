// calcus is a command-line arithmetic expression calculator (Stage 2).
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

// CalcError represents a lexical, syntax, or runtime error with an optional
// 1-based byte column span.
type CalcError struct {
	Col int
	Msg string
}

func (e *CalcError) Error() string {
	if e.Col > 0 {
		return fmt.Sprintf("error[col %d]: %s", e.Col, e.Msg)
	}
	return fmt.Sprintf("error: %s", e.Msg)
}

func errAt(col int, format string, args ...any) error {
	return &CalcError{Col: col, Msg: fmt.Sprintf(format, args...)}
}

func errRuntime(format string, args ...any) error {
	return &CalcError{Msg: fmt.Sprintf(format, args...)}
}

type tokenKind int

const (
	tokEOF tokenKind = iota
	tokNumber
	tokPlus
	tokMinus
	tokStar
	tokSlash
	tokPercent
	tokLParen
	tokRParen
)

type token struct {
	kind   tokenKind
	col    int
	number float64
	text   string
}

type lexer struct {
	src string
	pos int
}

func (l *lexer) skipWS() {
	for l.pos < len(l.src) {
		switch l.src[l.pos] {
		case ' ', '\t', '\n', '\r':
			l.pos++
		default:
			return
		}
	}
}

func (l *lexer) next() (token, error) {
	l.skipWS()
	col := l.pos + 1
	if l.pos >= len(l.src) {
		return token{kind: tokEOF, col: col}, nil
	}

	b := l.src[l.pos]
	switch b {
	case '+':
		l.pos++
		return token{kind: tokPlus, col: col, text: "+"}, nil
	case '-':
		l.pos++
		return token{kind: tokMinus, col: col, text: "-"}, nil
	case '*':
		l.pos++
		return token{kind: tokStar, col: col, text: "*"}, nil
	case '/':
		l.pos++
		return token{kind: tokSlash, col: col, text: "/"}, nil
	case '%':
		l.pos++
		return token{kind: tokPercent, col: col, text: "%"}, nil
	case '(':
		l.pos++
		return token{kind: tokLParen, col: col, text: "("}, nil
	case ')':
		l.pos++
		return token{kind: tokRParen, col: col, text: ")"}, nil
	}

	if isDigit(b) || b == '.' {
		return l.scanNumber(col)
	}
	return token{}, errAt(col, "unexpected character %q", b)
}

func (l *lexer) scanNumber(col int) (token, error) {
	start := l.pos
	hasDigits := false

	for l.pos < len(l.src) && isDigit(l.src[l.pos]) {
		l.pos++
		hasDigits = true
	}
	if l.pos < len(l.src) && l.src[l.pos] == '.' {
		l.pos++
		for l.pos < len(l.src) && isDigit(l.src[l.pos]) {
			l.pos++
			hasDigits = true
		}
	}
	if !hasDigits {
		return token{}, errAt(col, "expected digits in number literal")
	}
	if l.pos < len(l.src) && (l.src[l.pos] == 'e' || l.src[l.pos] == 'E') {
		l.pos++
		if l.pos < len(l.src) && (l.src[l.pos] == '+' || l.src[l.pos] == '-') {
			l.pos++
		}
		expStart := l.pos
		for l.pos < len(l.src) && isDigit(l.src[l.pos]) {
			l.pos++
		}
		if l.pos == expStart {
			return token{}, errAt(expStart+1, "invalid exponent in number literal")
		}
	}

	raw := l.src[start:l.pos]
	val, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		if errors.Is(err, strconv.ErrRange) {
			return token{}, errAt(col, "number literal out of range")
		}
		return token{}, errAt(col, "invalid number literal %q", raw)
	}
	return token{kind: tokNumber, col: col, number: val, text: raw}, nil
}

type parser struct {
	lex lexer
	cur token
}

func newParser(src string) (*parser, error) {
	p := &parser{lex: lexer{src: src}}
	if err := p.advance(); err != nil {
		return nil, err
	}
	return p, nil
}

func (p *parser) advance() error {
	tok, err := p.lex.next()
	if err != nil {
		return err
	}
	p.cur = tok
	return nil
}

func (p *parser) parseExpr() (float64, error) {
	left, err := p.parseTerm()
	if err != nil {
		return 0, err
	}
	for p.cur.kind == tokPlus || p.cur.kind == tokMinus {
		op := p.cur.kind
		if err := p.advance(); err != nil {
			return 0, err
		}
		right, err := p.parseTerm()
		if err != nil {
			return 0, err
		}
		if op == tokPlus {
			left += right
		} else {
			left -= right
		}
	}
	return left, nil
}

func (p *parser) parseTerm() (float64, error) {
	left, err := p.parseUnary()
	if err != nil {
		return 0, err
	}
	for p.cur.kind == tokStar || p.cur.kind == tokSlash || p.cur.kind == tokPercent {
		opTok := p.cur
		if err := p.advance(); err != nil {
			return 0, err
		}
		right, err := p.parseUnary()
		if err != nil {
			return 0, err
		}
		switch opTok.kind {
		case tokStar:
			left *= right
		case tokSlash:
			if right == 0 {
				return 0, errAt(opTok.col, "division by zero")
			}
			left /= right
		case tokPercent:
			if right == 0 {
				return 0, errAt(opTok.col, "modulo by zero")
			}
			left = math.Mod(left, right)
		}
	}
	return left, nil
}

func (p *parser) parseUnary() (float64, error) {
	switch p.cur.kind {
	case tokPlus:
		if err := p.advance(); err != nil {
			return 0, err
		}
		return p.parseUnary()
	case tokMinus:
		if err := p.advance(); err != nil {
			return 0, err
		}
		v, err := p.parseUnary()
		if err != nil {
			return 0, err
		}
		return -v, nil
	default:
		return p.parsePrimary()
	}
}

func (p *parser) parsePrimary() (float64, error) {
	tok := p.cur
	switch tok.kind {
	case tokNumber:
		if err := p.advance(); err != nil {
			return 0, err
		}
		return tok.number, nil
	case tokLParen:
		if err := p.advance(); err != nil {
			return 0, err
		}
		val, err := p.parseExpr()
		if err != nil {
			return 0, err
		}
		if p.cur.kind != tokRParen {
			return 0, errAt(p.cur.col, "expected ')' to match '(' at column %d", tok.col)
		}
		if err := p.advance(); err != nil {
			return 0, err
		}
		return val, nil
	case tokEOF:
		return 0, errAt(tok.col, "unexpected end of expression")
	default:
		return 0, errAt(tok.col, "unexpected token %q", tok.text)
	}
}

func evaluate(expr string) (float64, error) {
	p, err := newParser(expr)
	if err != nil {
		return 0, err
	}
	val, err := p.parseExpr()
	if err != nil {
		return 0, err
	}
	if p.cur.kind != tokEOF {
		return 0, errAt(p.cur.col, "unexpected token %q", p.cur.text)
	}
	if math.IsNaN(val) || math.IsInf(val, 0) {
		return 0, errRuntime("result is not finite")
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
		return "", 1, err.Error() + "\n"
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
