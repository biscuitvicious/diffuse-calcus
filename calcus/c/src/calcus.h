#ifndef CALCUS_H
#define CALCUS_H

#include <stddef.h>

#define CALCUS_ZERO_EPS 1e-12
#define CALCUS_DEFAULT_PRECISION 9
#define CALCUS_MIN_PRECISION 0
#define CALCUS_MAX_PRECISION 15

/* Evaluate an arithmetic expression into *out.
 * Returns 0 on success, or non-zero on error with a message written to err. */
int calcus_eval(const char *expr, double *out, char *err, size_t err_cap);

/* Format a real value according to the canonical calcus specification.
 * Returns 0 on success, or -1 if the value is non-finite or buf is too small. */
int calcus_format_real(double value, int precision, char *buf, size_t buf_cap);

#endif /* CALCUS_H */
