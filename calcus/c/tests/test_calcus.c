#include "calcus.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static void test_eval_errors_and_spans(void) {
    double out = 0.0;
    CalcusError err;

    assert(calcus_eval(NULL, &out, &err) == CALCUS_ERR_PARSE);
    assert(calcus_eval("   \t\r\n", &out, &err) == CALCUS_ERR_PARSE);
    assert(err.col == 1);

    assert(calcus_eval(".", &out, &err) == CALCUS_ERR_LEX);
    assert(err.col == 1);

    assert(calcus_eval("1e+", &out, &err) == CALCUS_ERR_LEX);
    assert(calcus_eval("1e9999", &out, &err) == CALCUS_ERR_LEX);
    assert(calcus_eval("1 + @", &out, NULL) == CALCUS_ERR_LEX);

    assert(calcus_eval("1 + * 2", &out, &err) == CALCUS_ERR_PARSE);
    assert(err.col == 5);

    assert(calcus_eval("()", &out, &err) == CALCUS_ERR_PARSE);
    assert(err.col == 2);

    assert(calcus_eval("(1 + 2", &out, &err) == CALCUS_ERR_PARSE);
    assert(err.col == 1);

    assert(calcus_eval("1 2", &out, &err) == CALCUS_ERR_PARSE);
    assert(err.col == 3);

    assert(calcus_eval("1 +", &out, &err) == CALCUS_ERR_PARSE);
    assert(err.col == 4);

    assert(calcus_eval("1 / 0", &out, &err) == CALCUS_ERR_MATH);
    assert(err.col == 3);

    assert(calcus_eval("5 % 0", &out, &err) == CALCUS_ERR_MATH);
    assert(err.col == 3);

    assert(calcus_eval("1e308 * 10", &out, &err) == CALCUS_ERR_MATH);
    assert(calcus_eval("1e308 + 1e308", &out, &err) == CALCUS_ERR_MATH);
}

static void test_precedence_and_grouping(void) {
    double out = 0.0;
    CalcusError err;

    assert(calcus_eval("-(+3 * (2 + 4))", &out, &err) == CALCUS_OK);
    assert(fabs(out - (-18.0)) < 1e-12);

    assert(calcus_eval("7.5 % 2", &out, &err) == CALCUS_OK);
    assert(fabs(out - 1.5) < 1e-12);
}

static void test_format_real(void) {
    char buf[64];

    assert(calcus_format_real(-0.0, 9, buf, sizeof(buf)) == 0);
    assert(strcmp(buf, "0") == 0);

    assert(calcus_format_real(1e12, 9, buf, sizeof(buf)) == 0);
    assert(strcmp(buf, "1e12") == 0);

    assert(calcus_format_real(2.5e-7, 9, buf, sizeof(buf)) == 0);
    assert(strcmp(buf, "2.5e-7") == 0);

    assert(calcus_format_real(-1.25e-8, 9, buf, sizeof(buf)) == 0);
    assert(strcmp(buf, "-1.25e-8") == 0);

    assert(calcus_format_real(1e-6, 2, buf, sizeof(buf)) == 0);
    assert(strcmp(buf, "0") == 0);

    assert(calcus_format_real(3.14159265, -3, buf, sizeof(buf)) == 0);
    assert(strcmp(buf, "3") == 0);

    assert(calcus_format_real(3.14159265, 99, buf, sizeof(buf)) == 0);
    assert(strcmp(buf, "3.14159265") == 0);

    assert(calcus_format_real(NAN, 9, buf, sizeof(buf)) != 0);
    assert(calcus_format_real(INFINITY, 9, buf, sizeof(buf)) != 0);
    assert(calcus_format_real(0.0, 9, buf, 1) != 0);
    assert(calcus_format_real(12345.0, 9, buf, 3) != 0);
    assert(calcus_format_real(1.0, 9, NULL, 16) != 0);
}

int main(void) {
    test_eval_errors_and_spans();
    test_precedence_and_grouping();
    test_format_real();
    puts("c stage 2 unit tests passed");
    return 0;
}
