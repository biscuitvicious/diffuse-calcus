#include "parser.hpp"

namespace calcus {

Parser::Parser(std::string_view input) : lexer_(input) {}

Result<ExprPtr> Parser::parse() {
    if (auto err = advance()) {
        return Result<ExprPtr>::err(err->message, err->col);
    }
    if (current_.kind == TokenKind::Eof) {
        return Result<ExprPtr>::err("empty expression", current_.col);
    }
    auto expr = parse_expr();
    if (!expr.is_ok()) {
        return expr;
    }
    if (current_.kind != TokenKind::Eof) {
        return Result<ExprPtr>::err("unexpected trailing token", current_.col);
    }
    return expr;
}

std::optional<Diagnostic> Parser::advance() {
    auto next = lexer_.next();
    if (!next.is_ok()) {
        return next.error();
    }
    current_ = std::move(next.value());
    return std::nullopt;
}

Result<ExprPtr> Parser::parse_expr() {
    auto lhs = parse_term();
    if (!lhs.is_ok()) {
        return lhs;
    }
    ExprPtr node = std::move(lhs.value());
    while (current_.kind == TokenKind::Plus ||
           current_.kind == TokenKind::Minus) {
        const TokenKind op = current_.kind;
        const std::size_t col = current_.col;
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        auto rhs = parse_term();
        if (!rhs.is_ok()) {
            return rhs;
        }
        node = std::make_unique<Expr>(
            Expr{col, BinaryExpr{op, std::move(node), std::move(rhs.value())}});
    }
    return Result<ExprPtr>::ok(std::move(node));
}

Result<ExprPtr> Parser::parse_term() {
    auto lhs = parse_unary();
    if (!lhs.is_ok()) {
        return lhs;
    }
    ExprPtr node = std::move(lhs.value());
    while (current_.kind == TokenKind::Star ||
           current_.kind == TokenKind::Slash ||
           current_.kind == TokenKind::Percent) {
        const TokenKind op = current_.kind;
        const std::size_t col = current_.col;
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        auto rhs = parse_unary();
        if (!rhs.is_ok()) {
            return rhs;
        }
        node = std::make_unique<Expr>(
            Expr{col, BinaryExpr{op, std::move(node), std::move(rhs.value())}});
    }
    return Result<ExprPtr>::ok(std::move(node));
}

Result<ExprPtr> Parser::parse_unary() {
    if (current_.kind == TokenKind::Plus || current_.kind == TokenKind::Minus) {
        const TokenKind op = current_.kind;
        const std::size_t col = current_.col;
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        auto operand = parse_unary();
        if (!operand.is_ok()) {
            return operand;
        }
        return Result<ExprPtr>::ok(std::make_unique<Expr>(
            Expr{col, UnaryExpr{op, std::move(operand.value())}}));
    }
    return parse_power();
}

Result<ExprPtr> Parser::parse_power() {
    auto base = parse_primary();
    if (!base.is_ok()) {
        return base;
    }
    if (current_.kind == TokenKind::Caret) {
        const std::size_t col = current_.col;
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        auto exp = parse_unary();
        if (!exp.is_ok()) {
            return exp;
        }
        return Result<ExprPtr>::ok(std::make_unique<Expr>(
            Expr{col, BinaryExpr{TokenKind::Caret, std::move(base.value()),
                                 std::move(exp.value())}}));
    }
    return base;
}

Result<ExprPtr> Parser::parse_primary() {
    if (current_.kind == TokenKind::Number ||
        current_.kind == TokenKind::Imag) {
        const Complex val = (current_.kind == TokenKind::Imag)
                                ? Complex{0.0, current_.number}
                                : Complex{current_.number, 0.0};
        const std::size_t col = current_.col;
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        return Result<ExprPtr>::ok(
            std::make_unique<Expr>(Expr{col, ValueExpr{val}}));
    }
    if (current_.kind == TokenKind::Ident) {
        std::string name = std::move(current_.ident);
        const std::size_t col = current_.col;
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        if (current_.kind == TokenKind::LParen) {
            if (auto err = advance()) {
                return Result<ExprPtr>::err(err->message, err->col);
            }
            std::vector<ExprPtr> args;
            if (current_.kind != TokenKind::RParen) {
                while (true) {
                    auto arg = parse_expr();
                    if (!arg.is_ok()) {
                        return arg;
                    }
                    args.push_back(std::move(arg.value()));
                    if (current_.kind == TokenKind::Comma) {
                        if (auto err = advance()) {
                            return Result<ExprPtr>::err(err->message, err->col);
                        }
                        continue;
                    }
                    break;
                }
            }
            if (current_.kind != TokenKind::RParen) {
                return Result<ExprPtr>::err("expected closing ')'",
                                            current_.col);
            }
            if (auto err = advance()) {
                return Result<ExprPtr>::err(err->message, err->col);
            }
            return Result<ExprPtr>::ok(std::make_unique<Expr>(
                Expr{col, CallExpr{std::move(name), std::move(args)}}));
        }
        return Result<ExprPtr>::ok(
            std::make_unique<Expr>(Expr{col, IdentExpr{std::move(name)}}));
    }
    if (current_.kind == TokenKind::LParen) {
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        auto inner = parse_expr();
        if (!inner.is_ok()) {
            return inner;
        }
        if (current_.kind != TokenKind::RParen) {
            return Result<ExprPtr>::err("expected closing ')'", current_.col);
        }
        if (auto err = advance()) {
            return Result<ExprPtr>::err(err->message, err->col);
        }
        return inner;
    }
    return Result<ExprPtr>::err("expected expression", current_.col);
}

}  // namespace calcus
