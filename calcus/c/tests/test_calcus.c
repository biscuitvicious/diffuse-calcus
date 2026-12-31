#include "calcus.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static void test_eval_errors(void) {
    double out = 0.0;
    char err[128];

    assert(calcus_eval(NULL, &out, err, sizeof(err)) != 0);
    assert(calcus_eval("   \t\r\n", &out, err, sizeof(err)) != 0);
    assert(calcus_eval(".", &out, err, sizeof(err)) != 0);
    assert(calcus_eval("1e+", &out, err, sizeof(err)) != 0);
    assert(calcus_eval("1e9999", &out, err, sizeof(err)) != 0);
    assert(calcus_eval("1e308 + 1e308", &out, err, sizeof(err)) != 0);
    assert(calcus_eval("1 2", &out, err, sizeof(err)) != 0);
    assert(calcus_eval("1 + +", &out, err, sizeof(err)) != 0);
    assert(calcus_eval("1 + @", &out, NULL, 0) != 0);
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
    test_eval_errors();
    test_format_real();
    puts("c stage 1 unit tests passed");
    return 0;
}
