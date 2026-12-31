#pragma once

#include <cstddef>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <variant>
#include <vector>

#include "calcus.hpp"
#include "lexer.hpp"

namespace calcus {

struct Expr;
using ExprPtr = std::unique_ptr<Expr>;

struct ValueExpr {
    Complex value{0.0, 0.0};
};

struct IdentExpr {
    std::string name;
};

struct UnaryExpr {
    TokenKind op = TokenKind::Plus;
    ExprPtr operand;
};

struct BinaryExpr {
    TokenKind op = TokenKind::Plus;
    ExprPtr lhs;
    ExprPtr rhs;
};

struct CallExpr {
    std::string callee;
    std::vector<ExprPtr> args;
};

struct Expr {
    std::size_t col = 1;
    std::variant<ValueExpr, IdentExpr, UnaryExpr, BinaryExpr, CallExpr> node;
};

class Parser {
public:
    explicit Parser(std::string_view input);
    [[nodiscard]] Result<ExprPtr> parse();

private:
    std::optional<Diagnostic> advance();
    [[nodiscard]] Result<ExprPtr> parse_expr();
    [[nodiscard]] Result<ExprPtr> parse_term();
    [[nodiscard]] Result<ExprPtr> parse_unary();
    [[nodiscard]] Result<ExprPtr> parse_power();
    [[nodiscard]] Result<ExprPtr> parse_primary();

    Lexer lexer_;
    Token current_;
};

}  // namespace calcus
