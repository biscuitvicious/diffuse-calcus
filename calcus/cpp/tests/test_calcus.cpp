#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <numbers>
#include <string>

#include "calcus.hpp"
#include "complex_math.hpp"

namespace {

int g_failures = 0;

void expect(bool cond, const char* msg) {
    if (!cond) {
        std::cerr << "FAIL: " << msg << '\n';
        ++g_failures;
    }
}

void expect_fmt(double value, const std::string& expected, int precision = 9) {
    const auto res = calcus::format_real(value, precision);
    if (!res.is_ok() || res.value() != expected) {
        std::cerr << "FAIL: format_real(" << value << ", " << precision
                  << ") expected '" << expected << "' got '"
                  << (res.is_ok() ? res.value() : res.error().message) << "'\n";
        ++g_failures;
    }
}

void expect_cfmt(calcus::Complex value, const std::string& expected,
                 int precision = 9) {
    const auto res = calcus::format_complex(value, precision);
    if (!res.is_ok() || res.value() != expected) {
        std::cerr << "FAIL: format_complex expected '" << expected << "' got '"
                  << (res.is_ok() ? res.value() : res.error().message) << "'\n";
        ++g_failures;
    }
}

void test_format_edges() {
    expect_fmt(-0.0, "0");
    expect_fmt(5e-13, "0");
    expect_fmt(-5e-13, "0");
    expect_fmt(1.0, "1");
    expect_fmt(-1e-10, "-1e-10");
    expect_fmt(-1e-7, "-1e-7");
    expect_fmt(2.5e-7, "2.5e-7");
    expect_fmt(1e12, "1e12");
    expect_fmt(1.25e15, "1.25e15");
    expect_fmt(-0.00001, "-0.00001");
    expect_fmt(-0.0000001, "-1e-7");
    expect_fmt(1.500, "1.5", 3);
    expect_fmt(-0.001, "0", 2);

    expect(!calcus::format_real(1.0, -1).is_ok(),
           "precision below 0 must error");
    expect(!calcus::format_real(1.0, 16).is_ok(),
           "precision above 15 must error");

    expect_cfmt({-0.0, -0.0}, "0");
    expect_cfmt({0.0, 1.0}, "i");
    expect_cfmt({0.0, -1.0}, "-i");
    expect_cfmt({0.0, 2.5}, "2.5i");
    expect_cfmt({1.0, 1.0}, "1 + i");
    expect_cfmt({1.0, -1.0}, "1 - i");
    expect_cfmt({3.0, -4.0}, "3 - 4i");
    expect_cfmt({2.0, 5e-13}, "2");

    const auto nan_res =
        calcus::format_real(std::numeric_limits<double>::quiet_NaN());
    expect(!nan_res.is_ok(), "NaN formatting must error");
    const auto inf_res =
        calcus::format_complex({std::numeric_limits<double>::infinity(), 0.0});
    expect(!inf_res.is_ok(), "Inf complex formatting must error");

    const calcus::EvalOutput sample{"\"a\\b\n\x01\"", {1.0, 2.0}, "1 + 2i"};
    const auto json = calcus::format_json(sample, 9);
    expect(json.is_ok() &&
               json.value() ==
                   "{\"expr\":\"\\\"a\\\\b\\n\\u0001\\\"\",\"real\":1,\"imag\":2,\"formatted\":\"1 + 2i\"}",
           "JSON escapes quotes, backslashes, newline, and control chars");
}

void test_eval_edges() {
    expect(!calcus::evaluate("   \t\r\n").is_ok(),
           "whitespace-only expression must error");
    expect(!calcus::evaluate("1e+").is_ok(),
           "incomplete exponent must error");
    expect(!calcus::evaluate(".").is_ok(), "lone dot must error");
    expect(!calcus::evaluate("1e400").is_ok(), "overflow literal must error");
    expect(!calcus::evaluate("1e308 + 1e308").is_ok(),
           "overflow addition must error");
    expect(!calcus::evaluate("2 @ 3").is_ok(), "unexpected char must error");

    const auto bad_rhs = calcus::evaluate("1 + *");
    expect(!bad_rhs.is_ok() && bad_rhs.error().col == 5,
           "invalid rhs token reports column 5");
    const auto bad_paren = calcus::evaluate("(1 + 2");
    expect(!bad_paren.is_ok() && bad_paren.error().col == 7,
           "missing closing paren reports column 7");
    const auto trailing = calcus::evaluate("1 + 2 )");
    expect(!trailing.is_ok() && trailing.error().col == 7,
           "unexpected trailing ')' reports column 7");
    const auto mod_zero = calcus::evaluate("5 % 0");
    expect(!mod_zero.is_ok() && mod_zero.error().col == 3,
           "modulo by zero reports operator column");
    const auto mod_val = calcus::evaluate("-7.5 % 2");
    expect(mod_val.is_ok() && std::fabs(mod_val.value().real() - (-1.5)) < 1e-12,
           "negative floating-point remainder matches fmod");
    expect(!calcus::evaluate("1e308 / 1e-10").is_ok(),
           "overflow division must error");

    expect(calcus::format_diagnostic(calcus::Diagnostic{"boom", std::nullopt}) ==
               "error: boom",
           "diagnostic without column");
    expect(calcus::format_diagnostic(calcus::Diagnostic{"boom", 4}) ==
               "error[col 4]: boom",
           "diagnostic with column");

    const auto sci = calcus::evaluate("1e2 + 2.5e-1 - .5");
    expect(sci.is_ok() && std::fabs(sci.value().real() - 99.75) < 1e-12,
           "scientific + leading-dot literal evaluation");

    const auto unknown_id = calcus::evaluate("foo + 1");
    expect(!unknown_id.is_ok() && unknown_id.error().col == 1,
           "unknown identifier reports col 1");
    expect(!calcus::evaluate("nope(1)").is_ok(), "unknown function must error");
    expect(!calcus::evaluate("sqrt(1, 2)").is_ok(),
           "arity mismatch must error");
    expect(!calcus::evaluate("min()").is_ok(), "zero args to min must error");

    expect(calcus::evaluate("0^0").value().real() == 1.0, "0^0 == 1");
    expect(!calcus::evaluate("0^-2").is_ok(), "0^-2 must error");
    expect(!calcus::evaluate("0^i").is_ok(), "0^i must error");
    expect(calcus::evaluate("(-2)^3").value().real() == -8.0, "(-2)^3 == -8");
    expect(!calcus::evaluate("ln(0)").is_ok(), "ln(0) must error");
    expect(!calcus::evaluate("log10(0)").is_ok(), "log10(0) must error");
    expect(std::fabs(calcus::evaluate("arg(-1)").value().real() -
                     std::numbers::pi) < 1e-12,
           "arg(-1) == +pi");
    expect(std::fabs(calcus::evaluate("ln(-1)").value().imag() -
                     std::numbers::pi) < 1e-12,
           "ln(-1) == +pi*i");
    expect(calcus::evaluate("round(-2.5)").value().real() == -3.0,
           "round(-2.5) half away from zero");
    expect(!calcus::evaluate("exp(1000)").is_ok(), "exp overflow must error");

    expect(!calcus::evaluate("floor(1+i)").is_ok(),
           "floor rejects non-real input");
    expect(!calcus::evaluate("min(1, 2i)").is_ok(),
           "min rejects non-real input");
    expect(!calcus::evaluate("i % 2").is_ok(),
           "modulo rejects non-real input");
    expect(!calcus::evaluate("3in").is_ok(),
           "3in is not parsed as imaginary literal 3i + n");
}

void test_trig_and_deg_edges() {
    calcus::Options deg;
    deg.degrees = true;

    const auto sin_deg = calcus::evaluate("sin(30)", deg);
    expect(sin_deg.is_ok() && std::fabs(sin_deg.value().real() - 0.5) < 1e-12,
           "sin(30 deg) == 0.5");
    const auto sin_complex_deg = calcus::evaluate("sin(i)", deg);
    expect(sin_complex_deg.is_ok() &&
               std::fabs(sin_complex_deg.value().imag() - std::sinh(1.0)) <
                   1e-12,
           "sin(i) unaffected by --deg");
    const auto tan_pole = calcus::evaluate("tan(90)", deg);
    expect(!tan_pole.is_ok(), "tan(90 deg) must error at pole");
    const auto atan_pole = calcus::evaluate("atan(i)");
    expect(!atan_pole.is_ok(), "atan(i) must error at pole");
    const auto atan_2i = calcus::evaluate("atan(2i)");
    expect(atan_2i.is_ok() &&
               std::fabs(atan_2i.value().real() - std::numbers::pi / 2.0) <
                   1e-12 &&
               std::fabs(atan_2i.value().imag() - 0.5 * std::log(3.0)) < 1e-12,
           "atan(2i) matches principal branch cut");
    expect(!calcus::evaluate("atan2(i, 1)").is_ok(),
           "atan2 rejects complex y");
    expect(!calcus::evaluate("atan2(1, i)").is_ok(),
           "atan2 rejects complex x");
    const auto atan2_deg = calcus::evaluate("atan2(1, 1)", deg);
    expect(atan2_deg.is_ok() &&
               std::fabs(atan2_deg.value().real() - 45.0) < 1e-12,
           "atan2(1, 1) in degrees == 45");
    const auto arg_deg = calcus::evaluate("arg(i)", deg);
    expect(arg_deg.is_ok() && std::fabs(arg_deg.value().real() - 90.0) < 1e-12,
           "arg(i) in degrees == 90");
    expect(calcus::evaluate("sinh(0)").value().real() == 0.0, "sinh(0) == 0");
    expect(calcus::evaluate("cosh(0)").value().real() == 1.0, "cosh(0) == 1");
    expect(calcus::evaluate("tanh(0)").value().real() == 0.0, "tanh(0) == 0");
    expect(!calcus::evaluate("cosh(1000)").is_ok(),
           "cosh overflow must error");
}

}  // namespace

int main() {
    test_format_edges();
    test_eval_edges();
    test_trig_and_deg_edges();
    if (g_failures != 0) {
        return EXIT_FAILURE;
    }
    std::cout << "cpp unit tests: all passed\n";
    return EXIT_SUCCESS;
}
