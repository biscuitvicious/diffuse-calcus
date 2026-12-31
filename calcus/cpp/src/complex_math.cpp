#include "complex_math.hpp"

#include <cmath>
#include <numbers>

namespace calcus {
namespace {

inline constexpr double kDegToRad = std::numbers::pi / 180.0;
inline constexpr double kRadToDeg = 180.0 / std::numbers::pi;

[[nodiscard]] Complex complex_ln_unchecked(Complex z) noexcept {
    const Complex norm = normalize_zero(z);
    return Complex{std::log(std::hypot(norm.real(), norm.imag())),
                   std::atan2(norm.imag(), norm.real())};
}

[[nodiscard]] Result<Complex> checked(Complex value, std::size_t col) {
    if (!is_finite_complex(value)) {
        return Result<Complex>::err("non-finite result", col);
    }
    return Result<Complex>::ok(value);
}

[[nodiscard]] Complex scale_input_if_deg(Complex z, bool degrees) noexcept {
    if (degrees && is_real(z)) {
        return Complex{z.real() * kDegToRad, 0.0};
    }
    return z;
}

[[nodiscard]] Result<Complex> scale_output_if_deg(Complex z, bool degrees,
                                                  std::size_t col) {
    if (!is_finite_complex(z)) {
        return Result<Complex>::err("non-finite result", col);
    }
    if (degrees && is_real(z)) {
        return Result<Complex>::ok(Complex{z.real() * kRadToDeg, 0.0});
    }
    return Result<Complex>::ok(z);
}

}  // namespace

double snap_zero(double value) noexcept {
    return std::fabs(value) < kZeroSnapEps ? 0.0 : value;
}

Complex normalize_zero(Complex z) noexcept {
    const double re = (z.real() == 0.0) ? 0.0 : z.real();
    const double im = (z.imag() == 0.0) ? 0.0 : z.imag();
    return Complex{re, im};
}

Complex snap_complex(Complex z) noexcept {
    return Complex{snap_zero(z.real()), snap_zero(z.imag())};
}

bool is_finite_complex(Complex z) noexcept {
    return std::isfinite(z.real()) && std::isfinite(z.imag());
}

bool is_real(Complex z) noexcept {
    return std::fabs(z.imag()) < kZeroSnapEps;
}

Result<double> require_real(Complex z, std::string_view context,
                            std::size_t col) {
    if (!is_real(z)) {
        return Result<double>::err(
            std::string(context) + " requires real arguments", col);
    }
    return Result<double>::ok(z.real());
}

Result<Complex> complex_div(Complex a, Complex b, std::size_t col) {
    if (b.real() == 0.0 && b.imag() == 0.0) {
        return Result<Complex>::err("division by zero", col);
    }
    return checked(a / b, col);
}

Result<Complex> complex_sqrt(Complex z, std::size_t col) {
    return checked(std::sqrt(normalize_zero(z)), col);
}

Result<Complex> complex_exp(Complex z, std::size_t col) {
    return checked(std::exp(z), col);
}

Result<Complex> complex_ln(Complex z, std::size_t col) {
    if (z.real() == 0.0 && z.imag() == 0.0) {
        return Result<Complex>::err("ln domain error: input is zero", col);
    }
    return checked(complex_ln_unchecked(z), col);
}

Result<Complex> complex_log10(Complex z, std::size_t col) {
    if (z.real() == 0.0 && z.imag() == 0.0) {
        return Result<Complex>::err("log10 domain error: input is zero", col);
    }
    return checked(complex_ln_unchecked(z) / std::numbers::ln10, col);
}

Result<Complex> complex_pow(Complex base, Complex exp, std::size_t col) {
    if (base.real() == 0.0 && base.imag() == 0.0) {
        if (exp.real() == 0.0 && exp.imag() == 0.0) {
            return Result<Complex>::ok(Complex{1.0, 0.0});
        }
        if (exp.real() < 0.0) {
            return Result<Complex>::err(
                "zero cannot be raised to a negative power", col);
        }
        if (exp.real() == 0.0 && exp.imag() != 0.0) {
            return Result<Complex>::err(
                "zero cannot be raised to a purely imaginary power", col);
        }
        return Result<Complex>::ok(Complex{0.0, 0.0});
    }
    if (is_real(base) && is_real(exp)) {
        const double b = base.real();
        const double e = exp.real();
        if (b >= 0.0 || std::floor(e) == e) {
            const double real_val = std::pow(b, e);
            if (!std::isfinite(real_val)) {
                return Result<Complex>::err("non-finite result", col);
            }
            return Result<Complex>::ok(Complex{real_val, 0.0});
        }
    }
    return checked(std::exp(exp * complex_ln_unchecked(base)), col);
}

Result<Complex> complex_arg(Complex z, bool degrees, std::size_t col) {
    const Complex norm = normalize_zero(z);
    const double angle = std::atan2(norm.imag(), norm.real());
    return scale_output_if_deg(Complex{angle, 0.0}, degrees, col);
}

Result<Complex> complex_atan2(Complex y, Complex x, bool degrees,
                              std::size_t col) {
    auto ry = require_real(y, "atan2", col);
    if (!ry.is_ok()) {
        return Result<Complex>::err(ry.error().message, col);
    }
    auto rx = require_real(x, "atan2", col);
    if (!rx.is_ok()) {
        return Result<Complex>::err(rx.error().message, col);
    }
    const double ny = (ry.value() == 0.0) ? 0.0 : ry.value();
    const double nx = (rx.value() == 0.0) ? 0.0 : rx.value();
    return scale_output_if_deg(Complex{std::atan2(ny, nx), 0.0}, degrees, col);
}

Result<Complex> complex_sin(Complex z, bool degrees, std::size_t col) {
    return checked(std::sin(scale_input_if_deg(z, degrees)), col);
}

Result<Complex> complex_cos(Complex z, bool degrees, std::size_t col) {
    return checked(std::cos(scale_input_if_deg(z, degrees)), col);
}

Result<Complex> complex_tan(Complex z, bool degrees, std::size_t col) {
    const Complex arg = scale_input_if_deg(z, degrees);
    const Complex c = std::cos(arg);
    if (std::fabs(c.real()) < kZeroSnapEps &&
        std::fabs(c.imag()) < kZeroSnapEps) {
        return Result<Complex>::err("tan domain error: undefined at pole", col);
    }
    return checked(std::tan(arg), col);
}

Result<Complex> complex_asin(Complex z, bool degrees, std::size_t col) {
    return scale_output_if_deg(std::asin(normalize_zero(z)), degrees, col);
}

Result<Complex> complex_acos(Complex z, bool degrees, std::size_t col) {
    return scale_output_if_deg(std::acos(normalize_zero(z)), degrees, col);
}

// Compute via `-(i/2) * ln((1 + i*z) / (1 - i*z))` so branch cuts on the
// imaginary axis match Python `cmath.atan` (e.g., atan(2i) = +pi/2 + ...i).
Result<Complex> complex_atan(Complex z, bool degrees, std::size_t col) {
    const Complex norm = normalize_zero(z);
    if (is_real(norm)) {
        return scale_output_if_deg(Complex{std::atan(norm.real()), 0.0},
                                   degrees, col);
    }
    if (std::fabs(norm.real()) < kZeroSnapEps &&
        std::fabs(std::fabs(norm.imag()) - 1.0) < kZeroSnapEps) {
        return Result<Complex>::err("atan domain error: pole at +-i", col);
    }
    constexpr Complex kI{0.0, 1.0};
    const Complex num = Complex{1.0, 0.0} + kI * norm;
    const Complex den = Complex{1.0, 0.0} - kI * norm;
    const auto ratio = complex_div(num, den, col);
    if (!ratio.is_ok()) {
        return ratio;
    }
    const Complex res = Complex{0.0, -0.5} * complex_ln_unchecked(ratio.value());
    return scale_output_if_deg(res, degrees, col);
}

Result<Complex> complex_sinh(Complex z, std::size_t col) {
    return checked(std::sinh(z), col);
}

Result<Complex> complex_cosh(Complex z, std::size_t col) {
    return checked(std::cosh(z), col);
}

Result<Complex> complex_tanh(Complex z, std::size_t col) {
    return checked(std::tanh(z), col);
}

}  // namespace calcus
