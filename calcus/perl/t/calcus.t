#!/usr/bin/env perl
use v5.40;
use File::Basename qw(dirname);
use File::Spec;

my $dir = dirname(File::Spec->rel2abs(__FILE__));
require File::Spec->catfile($dir, '..', 'calcus.pl');

my $passed = 0;
my $failed = 0;
my $count  = 0;

sub ok ($cond, $name) {
    $count++;
    if ($cond) {
        $passed++;
        say "ok $count - $name";
    } else {
        $failed++;
        say "not ok $count - $name";
    }
}

sub is ($got, $want, $name) {
    my $match = defined($got) && defined($want) && "$got" eq "$want";
    ok($match, $name);
    say "#   got:  " . (defined($got) ? $got : 'undef') . "\n#   want: $want" unless $match;
}

sub throws_like ($code, $pattern, $name) {
    try {
        $code->();
        ok(false, "$name (did not die)");
    } catch ($err) {
        my $match = $err =~ $pattern;
        ok($match, $name);
        say "#   got error: $err" unless $match;
    }
}

# Canonical formatting edge cases not hit by Stage 1 black-box vectors.
is(Calcus::format_real(-0.0), '0', 'negative zero formats as 0');
is(Calcus::format_real(5e-13), '0', 'below ZERO_SNAP snaps to 0');
is(Calcus::format_real(1e12), '1e12', 'scientific notation omits + sign');
is(Calcus::format_real(2.5e-7), '2.5e-7', 'scientific notation strips leading zeros');
is(Calcus::format_real(3.500, 3), '3.5', 'fixed notation strips trailing zeros');
is(Calcus::format_real(-1e-13, 2), '0', 'tiny negative value snaps to 0');

# Lexer and parser errors.
throws_like(sub { Calcus::tokenize('1e999') }, qr/out of range/, 'overflow literal rejected');
throws_like(sub { Calcus::eval_expression('1 + @') }, qr/unexpected character/, 'bad char rejected');
throws_like(sub { Calcus::eval_expression('1 2') }, qr/unexpected token/, 'trailing number rejected');
throws_like(sub { Calcus::eval_expression('+') }, qr/expected expression/, 'dangling unary plus rejected');

say "1..$count";
exit($failed == 0 ? 0 : 1);
