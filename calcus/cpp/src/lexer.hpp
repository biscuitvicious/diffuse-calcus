#pragma once

#include <cstddef>
#include <string>
#include <string_view>

#include "calcus.hpp"

namespace calcus {

enum class TokenKind {
    Eof,
    Number,
    Imag,
    Ident,
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Caret,
    Comma,
    LParen,
    RParen,
};

struct Token {
    TokenKind kind = TokenKind::Eof;
    std::size_t col = 1;
    double number = 0.0;
    std::string ident;
};

class Lexer {
public:
    explicit Lexer(std::string_view input);
    [[nodiscard]] Result<Token> next();

private:
    [[nodiscard]] Result<Token> scan_number(std::size_t col);
    [[nodiscard]] Result<Token> scan_ident(std::size_t col);

    std::string_view input_;
    std::size_t pos_ = 0;
};

}  // namespace calcus
