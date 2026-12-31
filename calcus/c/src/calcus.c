#include "calcus.h"

#include <ctype.h>
#include <errno.h>
#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef enum {
    TOK_EOF,
    TOK_NUMBER,
    TOK_PLUS,
    TOK_MINUS,
    TOK_STAR,
    TOK_SLASH,
    TOK_PERCENT,
    TOK_LPAREN,
    TOK_RPAREN
} TokenKind;

typedef struct {
    TokenKind kind;
    double value;
    size_t col;
    size_t len;
} Token;

typedef struct {
    const char *src;
    size_t pos;
    Token current;
    CalcusStatus status;
    CalcusError *err;
} Parser;

static void set_error(Parser *p, CalcusStatus status, size_t col, const char *fmt, ...) {
    va_list args;
    if (p->status != CALCUS_OK) {
        return;
    }
    p->status = status;
    if (p->err == NULL) {
        return;
    }
    p->err->col = col;
    va_start(args, fmt);
    vsnprintf(p->err->message, sizeof(p->err->message), fmt, args);
    va_end(args);
}

static void skip_ws(Parser *p) {
    while (p->src[p->pos] != '\0' && isspace((unsigned char)p->src[p->pos])) {
        p->pos++;
    }
}

static void advance_token(Parser *p) {
    size_t col;
    char ch;

    skip_ws(p);
    col = p->pos + 1;
    ch = p->src[p->pos];
    p->current.col = col;
    p->current.value = 0.0;
    p->current.len = 1;

    switch (ch) {
    case '\0':
        p->current.kind = TOK_EOF;
        p->current.len = 0;
        return;
    case '+':
        p->pos++;
        p->current.kind = TOK_PLUS;
        return;
    case '-':
        p->pos++;
        p->current.kind = TOK_MINUS;
        return;
    case '*':
        p->pos++;
        p->current.kind = TOK_STAR;
        return;
    case '/':
        p->pos++;
        p->current.kind = TOK_SLASH;
        return;
    case '%':
        p->pos++;
        p->current.kind = TOK_PERCENT;
        return;
    case '(':
        p->pos++;
        p->current.kind = TOK_LPAREN;
        return;
    case ')':
        p->pos++;
        p->current.kind = TOK_RPAREN;
        return;
    default:
        break;
    }

    if (isdigit((unsigned char)ch) || ch == '.') {
        const char *start = p->src + p->pos;
        const char *cursor = start;
        int has_digits = 0;
        char *end = NULL;
        double val;

        while (isdigit((unsigned char)*cursor)) {
            has_digits = 1;
            cursor++;
        }
        if (*cursor == '.') {
            cursor++;
            while (isdigit((unsigned char)*cursor)) {
                has_digits = 1;
                cursor++;
            }
        }
        if (!has_digits) {
            set_error(p, CALCUS_ERR_LEX, col, "invalid number literal");
            p->current.kind = TOK_EOF;
            return;
        }
        if (*cursor == 'e' || *cursor == 'E') {
            int exp_digits = 0;
            cursor++;
            if (*cursor == '+' || *cursor == '-') {
                cursor++;
            }
            while (isdigit((unsigned char)*cursor)) {
                exp_digits = 1;
                cursor++;
            }
            if (!exp_digits) {
                set_error(p, CALCUS_ERR_LEX, col, "invalid exponent in number literal");
                p->current.kind = TOK_EOF;
                return;
            }
        }
        errno = 0;
        val = strtod(start, &end);
        if (end != cursor || errno == ERANGE || !isfinite(val)) {
            set_error(p, CALCUS_ERR_LEX, col, "numeric literal out of range");
            p->current.kind = TOK_EOF;
            return;
        }
        p->current.len = (size_t)(cursor - start);
        p->pos = (size_t)(cursor - p->src);
        p->current.kind = TOK_NUMBER;
        p->current.value = val;
        return;
    }

    set_error(p, CALCUS_ERR_LEX, col, "unexpected character '%c'", ch);
    p->current.kind = TOK_EOF;
}

static double parse_expr(Parser *p);

static double parse_primary(Parser *p) {
    if (p->status != CALCUS_OK) {
        return 0.0;
    }
    if (p->current.kind == TOK_NUMBER) {
        double value = p->current.value;
        advance_token(p);
        return value;
    }
    if (p->current.kind == TOK_LPAREN) {
        size_t open_col = p->current.col;
        double value;
        advance_token(p);
        if (p->current.kind == TOK_RPAREN) {
            set_error(p, CALCUS_ERR_PARSE, p->current.col, "empty parentheses");
            return 0.0;
        }
        value = parse_expr(p);
        if (p->status != CALCUS_OK) {
            return 0.0;
        }
        if (p->current.kind != TOK_RPAREN) {
            set_error(p, CALCUS_ERR_PARSE, open_col, "unclosed '('");
            return 0.0;
        }
        advance_token(p);
        return value;
    }
    if (p->current.kind == TOK_EOF) {
        set_error(p, CALCUS_ERR_PARSE, p->current.col, "unexpected end of expression");
    } else {
        set_error(p, CALCUS_ERR_PARSE, p->current.col, "unexpected token");
    }
    return 0.0;
}

static double parse_unary(Parser *p) {
    if (p->status != CALCUS_OK) {
        return 0.0;
    }
    if (p->current.kind == TOK_PLUS) {
        advance_token(p);
        return parse_unary(p);
    }
    if (p->current.kind == TOK_MINUS) {
        advance_token(p);
        return -parse_unary(p);
    }
    return parse_primary(p);
}

static double parse_term(Parser *p) {
    double lhs = parse_unary(p);
    while (p->status == CALCUS_OK &&
           (p->current.kind == TOK_STAR || p->current.kind == TOK_SLASH ||
            p->current.kind == TOK_PERCENT)) {
        TokenKind op = p->current.kind;
        size_t op_col = p->current.col;
        double rhs;
        advance_token(p);
        rhs = parse_unary(p);
        if (p->status != CALCUS_OK) {
            return 0.0;
        }
        if (op == TOK_STAR) {
            lhs *= rhs;
        } else if (op == TOK_SLASH) {
            if (rhs == 0.0) {
                set_error(p, CALCUS_ERR_MATH, op_col, "division by zero");
                return 0.0;
            }
            lhs /= rhs;
        } else {
            if (rhs == 0.0) {
                set_error(p, CALCUS_ERR_MATH, op_col, "modulo by zero");
                return 0.0;
            }
            lhs = fmod(lhs, rhs);
        }
        if (!isfinite(lhs)) {
            set_error(p, CALCUS_ERR_MATH, op_col, "result is not finite");
            return 0.0;
        }
    }
    return lhs;
}

static double parse_expr(Parser *p) {
    double lhs = parse_term(p);
    while (p->status == CALCUS_OK &&
           (p->current.kind == TOK_PLUS || p->current.kind == TOK_MINUS)) {
        TokenKind op = p->current.kind;
        size_t op_col = p->current.col;
        double rhs;
        advance_token(p);
        rhs = parse_term(p);
        if (p->status != CALCUS_OK) {
            return 0.0;
        }
        lhs = (op == TOK_PLUS) ? (lhs + rhs) : (lhs - rhs);
        if (!isfinite(lhs)) {
            set_error(p, CALCUS_ERR_MATH, op_col, "result is not finite");
            return 0.0;
        }
    }
    return lhs;
}

CalcusStatus calcus_eval(const char *expr, double *out, CalcusError *err) {
    Parser p;
    double value;

    if (err != NULL) {
        err->col = 0;
        err->message[0] = '\0';
    }
    if (expr == NULL || out == NULL) {
        if (err != NULL) {
            snprintf(err->message, sizeof(err->message), "null argument");
        }
        return CALCUS_ERR_PARSE;
    }

    memset(&p, 0, sizeof(p));
    p.src = expr;
    p.status = CALCUS_OK;
    p.err = err;

    advance_token(&p);
    if (p.status != CALCUS_OK) {
        return p.status;
    }
    if (p.current.kind == TOK_EOF) {
        set_error(&p, CALCUS_ERR_PARSE, 1, "empty expression");
        return p.status;
    }

    value = parse_expr(&p);
    if (p.status != CALCUS_OK) {
        return p.status;
    }
    if (p.current.kind != TOK_EOF) {
        set_error(&p, CALCUS_ERR_PARSE, p.current.col, "unexpected trailing token");
        return p.status;
    }
    if (!isfinite(value)) {
        set_error(&p, CALCUS_ERR_MATH, 0, "result is not finite");
        return p.status;
    }
    *out = (fabs(value) < CALCUS_ZERO_EPS) ? 0.0 : value;
    return CALCUS_OK;
}

static void strip_trailing_zeros(char *num) {
    char *dot = strchr(num, '.');
    size_t len;
    if (dot == NULL) {
        return;
    }
    len = strlen(num);
    while (len > 0 && num[len - 1] == '0') {
        num[--len] = '\0';
    }
    if (len > 0 && num[len - 1] == '.') {
        num[--len] = '\0';
    }
}

int calcus_format_real(double value, int precision, char *buf, size_t buf_cap) {
    double mag;
    char tmp[128];

    if (buf == NULL || buf_cap == 0 || !isfinite(value)) {
        return -1;
    }
    if (precision < CALCUS_MIN_PRECISION) {
        precision = CALCUS_MIN_PRECISION;
    } else if (precision > CALCUS_MAX_PRECISION) {
        precision = CALCUS_MAX_PRECISION;
    }

    if (fabs(value) < CALCUS_ZERO_EPS) {
        if (buf_cap < 2) {
            return -1;
        }
        buf[0] = '0';
        buf[1] = '\0';
        return 0;
    }

    mag = fabs(value);
    if (mag >= 1e-6 && mag < 1e12) {
        int n = snprintf(tmp, sizeof(tmp), "%.*f", precision, value);
        if (n < 0 || (size_t)n >= sizeof(tmp)) {
            return -1;
        }
        strip_trailing_zeros(tmp);
        if (strcmp(tmp, "-0") == 0) {
            strcpy(tmp, "0");
        }
    } else {
        char raw[128];
        char *e_ptr;
        char *exp_digits;
        char exp_sign = '\0';
        int n = snprintf(raw, sizeof(raw), "%.*e", precision, value);
        if (n < 0 || (size_t)n >= sizeof(raw)) {
            return -1;
        }
        e_ptr = strchr(raw, 'e');
        if (e_ptr == NULL) {
            return -1;
        }
        *e_ptr = '\0';
        strip_trailing_zeros(raw);
        exp_digits = e_ptr + 1;
        if (*exp_digits == '-') {
            exp_sign = '-';
            exp_digits++;
        } else if (*exp_digits == '+') {
            exp_digits++;
        }
        while (*exp_digits == '0' && exp_digits[1] != '\0') {
            exp_digits++;
        }
        if (exp_sign == '-') {
            n = snprintf(tmp, sizeof(tmp), "%se-%s", raw, exp_digits);
        } else {
            n = snprintf(tmp, sizeof(tmp), "%se%s", raw, exp_digits);
        }
        if (n < 0 || (size_t)n >= sizeof(tmp)) {
            return -1;
        }
    }

    if (strlen(tmp) + 1 > buf_cap) {
        return -1;
    }
    strcpy(buf, tmp);
    return 0;
}
