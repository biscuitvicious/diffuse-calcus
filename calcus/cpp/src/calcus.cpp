#include "calcus.hpp"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <string>

namespace calcus {
namespace {

enum class TokenKind {
    Eof,
    Number,
    Plus,
    Minus,
};

struct Token {
    TokenKind kind = TokenKind::Eof;
    double number = 0.0;
};

[[nodiscard]] double snap_zero(double value) noexcept {
    return std::fabs(value) < kZeroSnapEps ? 0.0 : value;
}

[[nodiscard]] bool is_ascii_space(char ch) noexcept {
    return ch == ' ' || ch == '\t' || ch == '\n' || ch == '\r';
}

[[nodiscard]] bool is_ascii_digit(char ch) noexcept {
    return ch >= '0' && ch <= '9';
}

[[nodiscard]] Result<Token> scan_number(std::string_view input,
                                        std::size_t& pos) {
    const std::size_t start = pos;
    bool saw_digit = false;
    while (pos < input.size() && is_ascii_digit(input[pos])) {
        saw_digit = true;
        ++pos;
    }
    if (pos < input.size() && input[pos] == '.') {
        ++pos;
        while (pos < input.size() && is_ascii_digit(input[pos])) {
            saw_digit = true;
            ++pos;
        }
    }
    if (!saw_digit) {
        return Result<Token>::err("invalid numeric literal");
    }
    if (pos < input.size() && (input[pos] == 'e' || input[pos] == 'E')) {
        ++pos;
        if (pos < input.size() && (input[pos] == '+' || input[pos] == '-')) {
            ++pos;
        }
        bool saw_exp_digit = false;
        while (pos < input.size() && is_ascii_digit(input[pos])) {
            saw_exp_digit = true;
            ++pos;
        }
        if (!saw_exp_digit) {
            return Result<Token>::err("expected exponent digits");
        }
    }

    const std::string raw(input.substr(start, pos - start));
    char* end_ptr = nullptr;
    const double value = std::strtod(raw.c_str(), &end_ptr);
    if (end_ptr != raw.c_str() + raw.size() || !std::isfinite(value)) {
        return Result<Token>::err("numeric literal out of range");
    }
    return Result<Token>::ok(Token{TokenKind::Number, value});
}

[[nodiscard]] Result<Token> next_token(std::string_view input,
                                       std::size_t& pos) {
    while (pos < input.size() && is_ascii_space(input[pos])) {
        ++pos;
    }
    if (pos >= input.size()) {
        return Result<Token>::ok(Token{TokenKind::Eof, 0.0});
    }
    const char ch = input[pos];
    if (ch == '+') {
        ++pos;
        return Result<Token>::ok(Token{TokenKind::Plus, 0.0});
    }
    if (ch == '-') {
        ++pos;
        return Result<Token>::ok(Token{TokenKind::Minus, 0.0});
    }
    if (is_ascii_digit(ch) || ch == '.') {
        return scan_number(input, pos);
    }
    return Result<Token>::err(std::string("unexpected character '") + ch + "'");
}

[[nodiscard]] Result<double> parse_signed_number(std::string_view input,
                                                 std::size_t& pos,
                                                 Token& current) {
    double sign = 1.0;
    while (current.kind == TokenKind::Plus || current.kind == TokenKind::Minus) {
        if (current.kind == TokenKind::Minus) {
            sign = -sign;
        }
        auto next = next_token(input, pos);
        if (!next.is_ok()) {
            return Result<double>::err(next.error().message);
        }
        current = next.value();
    }
    if (current.kind != TokenKind::Number) {
        return Result<double>::err("expected number");
    }
    const double value = sign * current.number;
    auto next = next_token(input, pos);
    if (!next.is_ok()) {
        return Result<double>::err(next.error().message);
    }
    current = next.value();
    return Result<double>::ok(value);
}

void strip_fraction_zeros(std::string& out) {
    if (out.find('.') == std::string::npos) {
        return;
    }
    while (!out.empty() && out.back() == '0') {
        out.pop_back();
    }
    if (!out.empty() && out.back() == '.') {
        out.pop_back();
    }
}

}  // namespace

Result<double> evaluate(std::string_view expr) {
    std::size_t pos = 0;
    auto first = next_token(expr, pos);
    if (!first.is_ok()) {
        return Result<double>::err(first.error().message);
    }
    Token current = first.value();
    if (current.kind == TokenKind::Eof) {
        return Result<double>::err("empty expression");
    }

    auto acc_res = parse_signed_number(expr, pos, current);
    if (!acc_res.is_ok()) {
        return acc_res;
    }
    double acc = acc_res.value();

    while (current.kind == TokenKind::Plus || current.kind == TokenKind::Minus) {
        const TokenKind op = current.kind;
        auto next = next_token(expr, pos);
        if (!next.is_ok()) {
            return Result<double>::err(next.error().message);
        }
        current = next.value();
        auto rhs_res = parse_signed_number(expr, pos, current);
        if (!rhs_res.is_ok()) {
            return rhs_res;
        }
        acc = (op == TokenKind::Plus) ? (acc + rhs_res.value())
                                      : (acc - rhs_res.value());
        if (!std::isfinite(acc)) {
            return Result<double>::err("non-finite result");
        }
    }

    if (current.kind != TokenKind::Eof) {
        return Result<double>::err("unexpected trailing token");
    }
    return Result<double>::ok(snap_zero(acc));
}

Result<std::string> format_real(double value, int precision) {
    if (!std::isfinite(value)) {
        return Result<std::string>::err("non-finite result");
    }
    const double snapped = snap_zero(value);
    if (snapped == 0.0) {
        return Result<std::string>::ok("0");
    }

    const double mag = std::fabs(snapped);
    char buf[128];
    if (mag >= kFixedMinAbs && mag < kFixedMaxAbs) {
        std::snprintf(buf, sizeof(buf), "%.*f", precision, snapped);
        std::string out(buf);
        strip_fraction_zeros(out);
        if (out == "-0") {
            return Result<std::string>::ok("0");
        }
        return Result<std::string>::ok(std::move(out));
    }

    std::snprintf(buf, sizeof(buf), "%.*e", precision, snapped);
    const std::string raw(buf);
    const std::size_t exp_pos = raw.find('e');
    std::string mantissa = raw.substr(0, exp_pos);
    strip_fraction_zeros(mantissa);

    std::string_view exp_part = std::string_view(raw).substr(exp_pos + 1);
    bool neg_exp = false;
    if (!exp_part.empty() && exp_part.front() == '-') {
        neg_exp = true;
        exp_part.remove_prefix(1);
    } else if (!exp_part.empty() && exp_part.front() == '+') {
        exp_part.remove_prefix(1);
    }
    while (exp_part.size() > 1 && exp_part.front() == '0') {
        exp_part.remove_prefix(1);
    }

    std::string out = std::move(mantissa);
    out.push_back('e');
    if (neg_exp) {
        out.push_back('-');
    }
    out.append(exp_part);
    return Result<std::string>::ok(std::move(out));
}

}  // namespace calcus
