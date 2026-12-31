#pragma once

#include <cstddef>
#include <string_view>

#include "calcus.hpp"

namespace calcus {

[[nodiscard]] double snap_zero(double value) noexcept;
[[nodiscard]] Complex normalize_zero(Complex z) noexcept;
[[nodiscard]] Complex snap_complex(Complex z) noexcept;
[[nodiscard]] bool is_finite_complex(Complex z) noexcept;
[[nodiscard]] bool is_real(Complex z) noexcept;
[[nodiscard]] Result<double> require_real(Complex z, std::string_view context,
                                          std::size_t col);

[[nodiscard]] Result<Complex> complex_div(Complex a, Complex b,
                                          std::size_t col);
[[nodiscard]] Result<Complex> complex_sqrt(Complex z, std::size_t col);
[[nodiscard]] Result<Complex> complex_exp(Complex z, std::size_t col);
[[nodiscard]] Result<Complex> complex_ln(Complex z, std::size_t col);
[[nodiscard]] Result<Complex> complex_log10(Complex z, std::size_t col);
[[nodiscard]] Result<Complex> complex_pow(Complex base, Complex exp,
                                          std::size_t col);
[[nodiscard]] Result<Complex> complex_arg(Complex z, bool degrees,
                                          std::size_t col);
[[nodiscard]] Result<Complex> complex_atan2(Complex y, Complex x, bool degrees,
                                            std::size_t col);

[[nodiscard]] Result<Complex> complex_sin(Complex z, bool degrees,
                                          std::size_t col);
[[nodiscard]] Result<Complex> complex_cos(Complex z, bool degrees,
                                          std::size_t col);
[[nodiscard]] Result<Complex> complex_tan(Complex z, bool degrees,
                                          std::size_t col);
[[nodiscard]] Result<Complex> complex_asin(Complex z, bool degrees,
                                           std::size_t col);
[[nodiscard]] Result<Complex> complex_acos(Complex z, bool degrees,
                                           std::size_t col);
[[nodiscard]] Result<Complex> complex_atan(Complex z, bool degrees,
                                           std::size_t col);

[[nodiscard]] Result<Complex> complex_sinh(Complex z, std::size_t col);
[[nodiscard]] Result<Complex> complex_cosh(Complex z, std::size_t col);
[[nodiscard]] Result<Complex> complex_tanh(Complex z, std::size_t col);

}  // namespace calcus
