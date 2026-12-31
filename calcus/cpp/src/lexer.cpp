#include "lexer.hpp"

#include <cmath>
#include <cstdlib>

namespace calcus {
namespace {

[[nodiscard]] bool is_ascii_space(char ch) noexcept {
    return ch == ' ' || ch == '\t' || ch == '\n' || ch == '\r';
}

[[nodiscard]] bool is_ascii_digit(char ch) noexcept {
    return ch >= '0' && ch <= '9';
}

[[nodiscard]] bool is_ident_start(char ch) noexcept {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch == '_';
}

[[nodiscard]] bool is_ident_char(char ch) noexcept {
    return is_ident_start(ch) || is_ascii_digit(ch);
}

}  // namespace

Lexer::Lexer(std::string_view input) : input_(input) {}

Result<Token> Lexer::next() {
    while (pos_ < input_.size() && is_ascii_space(input_[pos_])) {
        ++pos_;
    }
    const std::size_t col = pos_ + 1;
    if (pos_ >= input_.size()) {
        return Result<Token>::ok(Token{TokenKind::Eof, col, 0.0, {}});
    }

    const char ch = input_[pos_];
    switch (ch) {
        case '+':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::Plus, col, 0.0, {}});
        case '-':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::Minus, col, 0.0, {}});
        case '*':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::Star, col, 0.0, {}});
        case '/':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::Slash, col, 0.0, {}});
        case '%':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::Percent, col, 0.0, {}});
        case '^':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::Caret, col, 0.0, {}});
        case ',':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::Comma, col, 0.0, {}});
        case '(':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::LParen, col, 0.0, {}});
        case ')':
            ++pos_;
            return Result<Token>::ok(Token{TokenKind::RParen, col, 0.0, {}});
        default:
            break;
    }

    if (is_ascii_digit(ch) || ch == '.') {
        return scan_number(col);
    }
    if (is_ident_start(ch)) {
        return scan_ident(col);
    }
    return Result<Token>::err(std::string("unexpected character '") + ch + "'",
                              col);
}

Result<Token> Lexer::scan_number(std::size_t col) {
    const std::size_t start = pos_;
    bool saw_digit = false;
    while (pos_ < input_.size() && is_ascii_digit(input_[pos_])) {
        saw_digit = true;
        ++pos_;
    }
    if (pos_ < input_.size() && input_[pos_] == '.') {
        ++pos_;
        while (pos_ < input_.size() && is_ascii_digit(input_[pos_])) {
            saw_digit = true;
            ++pos_;
        }
    }
    if (!saw_digit) {
        return Result<Token>::err("invalid numeric literal", col);
    }
    if (pos_ < input_.size() && (input_[pos_] == 'e' || input_[pos_] == 'E')) {
        const std::size_t exp_col = pos_ + 1;
        ++pos_;
        if (pos_ < input_.size() &&
            (input_[pos_] == '+' || input_[pos_] == '-')) {
            ++pos_;
        }
        bool saw_exp_digit = false;
        while (pos_ < input_.size() && is_ascii_digit(input_[pos_])) {
            saw_exp_digit = true;
            ++pos_;
        }
        if (!saw_exp_digit) {
            return Result<Token>::err("expected exponent digits", exp_col);
        }
    }

    const std::string raw(input_.substr(start, pos_ - start));
    char* end_ptr = nullptr;
    const double value = std::strtod(raw.c_str(), &end_ptr);
    if (end_ptr != raw.c_str() + raw.size() || !std::isfinite(value)) {
        return Result<Token>::err("numeric literal out of range", col);
    }

    if (pos_ < input_.size() && input_[pos_] == 'i' &&
        (pos_ + 1 >= input_.size() || !is_ident_char(input_[pos_ + 1]))) {
        ++pos_;
        return Result<Token>::ok(Token{TokenKind::Imag, col, value, {}});
    }
    return Result<Token>::ok(Token{TokenKind::Number, col, value, {}});
}

Result<Token> Lexer::scan_ident(std::size_t col) {
    const std::size_t start = pos_;
    while (pos_ < input_.size() && is_ident_char(input_[pos_])) {
        ++pos_;
    }
    return Result<Token>::ok(
        Token{TokenKind::Ident, col, 0.0,
              std::string(input_.substr(start, pos_ - start))});
}

}  // namespace calcus
