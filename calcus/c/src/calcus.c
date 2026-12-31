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
    TOK_MINUS
} TokenKind;

typedef struct {
    TokenKind kind;
    double value;
} Token;

typedef struct {
    const char *src;
    size_t pos;
    Token current;
    char *err;
    size_t err_cap;
    int has_error;
} EvalState;

static void set_error(EvalState *st, const char *fmt, ...) {
    va_list args;
    if (st->has_error) {
        return;
    }
    st->has_error = 1;
    if (st->err == NULL || st->err_cap == 0) {
        return;
    }
    va_start(args, fmt);
    vsnprintf(st->err, st->err_cap, fmt, args);
    va_end(args);
}

static void skip_ws(EvalState *st) {
    while (st->src[st->pos] != '\0' && isspace((unsigned char)st->src[st->pos])) {
        st->pos++;
    }
}

static void next_token(EvalState *st) {
    char ch;
    skip_ws(st);
    ch = st->src[st->pos];
    if (ch == '\0') {
        st->current.kind = TOK_EOF;
        st->current.value = 0.0;
        return;
    }
    if (ch == '+') {
        st->pos++;
        st->current.kind = TOK_PLUS;
        return;
    }
    if (ch == '-') {
        st->pos++;
        st->current.kind = TOK_MINUS;
        return;
    }
    if (isdigit((unsigned char)ch) || ch == '.') {
        const char *start = st->src + st->pos;
        const char *p = start;
        int has_digits = 0;
        char *end = NULL;
        double val;

        while (isdigit((unsigned char)*p)) {
            has_digits = 1;
            p++;
        }
        if (*p == '.') {
            p++;
            while (isdigit((unsigned char)*p)) {
                has_digits = 1;
                p++;
            }
        }
        if (!has_digits) {
            set_error(st, "invalid number literal");
            st->current.kind = TOK_EOF;
            return;
        }
        if (*p == 'e' || *p == 'E') {
            int exp_digits = 0;
            p++;
            if (*p == '+' || *p == '-') {
                p++;
            }
            while (isdigit((unsigned char)*p)) {
                exp_digits = 1;
                p++;
            }
            if (!exp_digits) {
                set_error(st, "invalid exponent in number literal");
                st->current.kind = TOK_EOF;
                return;
            }
        }
        errno = 0;
        val = strtod(start, &end);
        if (end != p || errno == ERANGE || !isfinite(val)) {
            set_error(st, "numeric literal out of range");
            st->current.kind = TOK_EOF;
            return;
        }
        st->pos = (size_t)(p - st->src);
        st->current.kind = TOK_NUMBER;
        st->current.value = val;
        return;
    }
    set_error(st, "unexpected character '%c'", ch);
    st->current.kind = TOK_EOF;
}

static double parse_signed_number(EvalState *st) {
    double sign = 1.0;
    double value;

    while (!st->has_error &&
           (st->current.kind == TOK_PLUS || st->current.kind == TOK_MINUS)) {
        if (st->current.kind == TOK_MINUS) {
            sign = -sign;
        }
        next_token(st);
    }
    if (st->has_error) {
        return 0.0;
    }
    if (st->current.kind != TOK_NUMBER) {
        set_error(st, "expected number");
        return 0.0;
    }
    value = sign * st->current.value;
    next_token(st);
    return value;
}

int calcus_eval(const char *expr, double *out, char *err, size_t err_cap) {
    EvalState st;
    double acc;

    if (expr == NULL || out == NULL) {
        if (err != NULL && err_cap > 0) {
            snprintf(err, err_cap, "null argument");
        }
        return 1;
    }

    memset(&st, 0, sizeof(st));
    st.src = expr;
    st.err = err;
    st.err_cap = err_cap;
    if (err != NULL && err_cap > 0) {
        err[0] = '\0';
    }

    next_token(&st);
    if (st.has_error) {
        return 1;
    }
    if (st.current.kind == TOK_EOF) {
        set_error(&st, "empty expression");
        return 1;
    }

    acc = parse_signed_number(&st);
    while (!st.has_error &&
           (st.current.kind == TOK_PLUS || st.current.kind == TOK_MINUS)) {
        TokenKind op = st.current.kind;
        double rhs;
        next_token(&st);
        rhs = parse_signed_number(&st);
        acc = (op == TOK_PLUS) ? (acc + rhs) : (acc - rhs);
        if (!isfinite(acc)) {
            set_error(&st, "result is not finite");
            return 1;
        }
    }

    if (st.has_error) {
        return 1;
    }
    if (st.current.kind != TOK_EOF) {
        set_error(&st, "unexpected trailing token");
        return 1;
    }
    if (!isfinite(acc)) {
        set_error(&st, "result is not finite");
        return 1;
    }
    *out = (fabs(acc) < CALCUS_ZERO_EPS) ? 0.0 : acc;
    return 0;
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
