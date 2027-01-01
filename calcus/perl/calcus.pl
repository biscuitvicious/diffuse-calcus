#!/usr/bin/env perl
use v5.40;

=head1 NAME

calcus - command-line arithmetic expression calculator (Stage 1)

=head1 DESCRIPTION

Baseline Stage 1 implementation supporting floating-point literals, unary
C<+>/C<->, left-associative binary C<+>/C<->, ASCII whitespace, and canonical
real formatting.

=cut

package Calcus;

use constant {
    ZERO_SNAP         => 1e-12,
    DEFAULT_PRECISION => 9,
    POS_INF           => 9**9**9,
    NEG_INF           => -(9**9**9),
};

use constant {
    TOK_NUMBER => 'number',
    TOK_PLUS   => 'plus',
    TOK_MINUS  => 'minus',
    TOK_EOF    => 'eof',
};

sub is_finite ($x) {
    return $x == $x && $x != POS_INF && $x != NEG_INF;
}

sub snap_zero ($x) {
    return abs($x) < ZERO_SNAP ? 0.0 : $x + 0.0;
}

sub require_finite ($x) {
    die "non-finite result\n" unless is_finite($x);
    return $x;
}

sub format_real ($raw, $precision = DEFAULT_PRECISION) {
    my $x = snap_zero($raw);
    return '0' if $x == 0.0;

    my $ax = abs($x);
    if ($ax >= 1e-6 && $ax < 1e12) {
        my $s = sprintf("%.${precision}f", $x);
        if (index($s, '.') >= 0) {
            $s =~ s/0+$//;
            $s =~ s/\.$//;
        }
        return '0' if $s eq '-0';
        return $s;
    }

    my $s = sprintf("%.${precision}e", $x);
    my ($mantissa, $exp) = split(/e/i, $s, 2);
    if (index($mantissa, '.') >= 0) {
        $mantissa =~ s/0+$//;
        $mantissa =~ s/\.$//;
    }
    my $sign = substr($exp, 0, 1) eq '-' ? '-' : '';
    my $digits = substr($exp, 1);
    $digits =~ s/^0+//;
    $digits = '0' if $digits eq '';
    return "${mantissa}e${sign}${digits}";
}

sub tokenize ($source) {
    my @tokens;
    pos($source) = 0;
    my $len = length($source);

    while (pos($source) < $len) {
        if ($source =~ /\G[ \t\n\r]+/gc) {
            next;
        }
        if ($source =~ /\G((?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/gc) {
            my $lexeme = $1;
            my $val = 0.0 + $lexeme;
            die "number literal out of range\n" unless is_finite($val);
            push @tokens, { kind => TOK_NUMBER, text => $lexeme, value => $val };
            next;
        }
        if ($source =~ /\G\+/gc) {
            push @tokens, { kind => TOK_PLUS, text => '+', value => 0.0 };
            next;
        }
        if ($source =~ /\G-/gc) {
            push @tokens, { kind => TOK_MINUS, text => '-', value => 0.0 };
            next;
        }
        my $bad = substr($source, pos($source), 1);
        die "unexpected character '$bad'\n";
    }

    push @tokens, { kind => TOK_EOF, text => '', value => 0.0 };
    return \@tokens;
}

sub parse_unary ($tokens, $idx_ref) {
    my $tok = $tokens->[$$idx_ref];
    if ($tok->{kind} eq TOK_PLUS) {
        $$idx_ref++;
        return parse_unary($tokens, $idx_ref);
    }
    if ($tok->{kind} eq TOK_MINUS) {
        $$idx_ref++;
        return -parse_unary($tokens, $idx_ref);
    }
    if ($tok->{kind} eq TOK_NUMBER) {
        $$idx_ref++;
        return $tok->{value};
    }
    if ($tok->{kind} eq TOK_EOF) {
        die "expected expression\n";
    }
    die "unexpected token '$tok->{text}'\n";
}

sub eval_expression ($source) {
    my $tokens = tokenize($source);
    my $idx = 0;
    my $acc = require_finite(parse_unary($tokens, \$idx));

    while (true) {
        my $tok = $tokens->[$idx];
        if ($tok->{kind} eq TOK_PLUS) {
            $idx++;
            $acc = require_finite($acc + parse_unary($tokens, \$idx));
        } elsif ($tok->{kind} eq TOK_MINUS) {
            $idx++;
            $acc = require_finite($acc - parse_unary($tokens, \$idx));
        } else {
            last;
        }
    }

    my $end = $tokens->[$idx];
    die "unexpected token '$end->{text}'\n" unless $end->{kind} eq TOK_EOF;
    return require_finite($acc);
}

sub main (@argv) {
    my @parts;
    my $after_dd = false;

    for my $arg (@argv) {
        if (!$after_dd && $arg eq '--') {
            $after_dd = true;
            next;
        }
        if (!$after_dd && $arg =~ /^-/ && $arg !~ /^-(?:\d|\.)/) {
            print STDERR "error: unknown option '$arg'\n";
            return 2;
        }
        push @parts, $arg;
    }

    if (!@parts) {
        print STDERR "usage: calcus [--] <EXPR>...\n";
        return 2;
    }

    my $expr = join(' ', @parts);
    try {
        my $value = eval_expression($expr);
        say format_real($value);
        return 0;
    } catch ($err) {
        chomp $err;
        print STDERR "error: $err\n";
        return 1;
    }
}

exit main(@ARGV) unless caller;

1;
