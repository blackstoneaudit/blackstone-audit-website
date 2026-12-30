#!/usr/bin/perl
# Leg.Uz: download the documents listed in assets/js/leg-data.js from Lex.uz, keep only the
# wording of each act, and save it to assets/leg/<id>.html. Editorial commentary and the
# Lex.uz interface are dropped. Run:  perl scripts/leg/texts.pl [--refresh] [cache-folder]
use strict; use warnings; use utf8;
use JSON::PP;
use FindBin qw($Bin);
use File::Temp qw(tempdir);
use POSIX qw(strftime);
binmode STDOUT, ':utf8';

my $refresh = grep { $_ eq '--refresh' } @ARGV;
my ($cache) = grep { $_ ne '--refresh' } @ARGV;
$cache //= tempdir(CLEANUP => 1);
mkdir $cache unless -d $cache;
chdir "$Bin/../.." or die "project root: $!";
mkdir $_ for 'assets/leg', 'assets/leg/img';

sub slurp { open my $h, '<:utf8', $_[0] or return ''; local $/; my $s = <$h>; return $s // ''; }
sub spew  { open my $h, '>:utf8', $_[0] or die "$_[0]: $!"; print $h $_[1]; close $h; }
sub key_of { my ($url) = @_; return $url =~ m{/(docs|acts|mact)/(-?\d+)} ? ($1 eq 'docs' ? $2 : "a$2") : undef; }

my $raw = slurp('assets/js/leg-data.js');
my ($head) = $raw =~ /^(.*?)window\.LEG_DATA = /s or die 'no data';
(my $json = $raw) =~ s/^.*?window\.LEG_DATA = //s; $json =~ s/;\s*$//;
my $data = JSON::PP->new->decode($json);

# ---- which pages to fetch ----
my (%url, %known);
for my $d (@{ $data->{docs} }) {
  for my $lang (qw(ru uz)) {
    my $k = key_of($d->{url}{$lang}) // die "no id in $d->{url}{$lang}";
    $url{$k} //= $d->{url}{$lang}; $d->{id}{$lang} = $k;
    (my $n = $k) =~ s/^a//; $known{$n} = $k;
  }
}
my @need = grep { $refresh || !-s "$cache/$_.html" } sort keys %url;
if (@need) {
  spew("$cache/curl.cfg", join '', map { qq{url = "$url{$_}"\noutput = "$cache/$_.html"\n} } @need);
  system('curl', '-s', '-L', '--parallel', '--parallel-max', '3', '--retry', '2', '--max-time', '240', '-K', "$cache/curl.cfg");
}

# ---- conversion ----
my %VOID = map { $_ => 1 } qw(br img input meta link hr col wbr area base source);
my %KEEP = map { $_ => 1 } qw(p table tbody thead tfoot tr td th caption ul ol li b strong i em u sub sup);
my %images;

# Patterns are compiled once per attribute name: building them on every call was very slow
my %ATTR;
sub attr {
  my ($tag, $name) = @_;
  my $re = $ATTR{$name} //= qr/\s$name\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i;
  return $tag =~ $re ? ($1 // $2 // $3) : '';
}
sub esc { my $s = shift; $s =~ s/&(?![a-zA-Z]+;|#\d+;|#x[0-9a-fA-F]+;)/&amp;/g; $s =~ s/</&lt;/g; $s =~ s/>/&gt;/g; $s =~ s/"/&quot;/g; return $s; }

sub link_for {
  my ($href) = @_;
  return "#b$1" if $href =~ /^javascript:\s*scrollText\('?(-?\d+)/i || $href =~ /^#(-?\d+)$/;
  return undef if $href =~ /^\s*(javascript|data|vbscript):/i || $href eq '' || $href =~ /^#/;
  if ($href =~ m{^(?:https?://(?:www\.)?lex\.uz/*)?/?(?:(?:ru|uz)/)?(docs|acts|mact)/(-?\d+)(\?[^#]*)?(?:#(-?\d+))?}i) {
    my ($kind, $n, $query, $anchor) = ($1, $2, $3, $4);
    # A dated (ONDATE) link means an old wording: that has to stay on Lex.uz
    return { in => 'leg-doc.html?doc=' . $known{$n} . ($anchor ? "#b$anchor" : '') } if $known{$n} && !$query;
    $href = "https://lex.uz/$kind/$n" . ($query // '') . ($anchor ? "#$anchor" : '');
  }
  $href = "https://lex.uz$href" if $href =~ m{^/};
  $href =~ s/ /%20/g;
  return $href =~ m{^https?://}i ? { out => $href } : undef;
}

sub convert {
  my ($html) = @_;
  my $start = index($html, '<div id="divCont"');
  return '' if $start < 0;
  $html = substr($html, $start);
  utf8::encode($html);    # matching on bytes is many times faster on large Cyrillic texts
  $html =~ s/<(script|style)\b.*?<\/\1\s*>//sgi;
  my (@stack, @out);
  my $skipping = 0;
  # Split once, then walk the list: far faster than stepping through a large string
  for my $t ($html =~ /(<!--.*?-->|<![^>]*>|<\/?[a-zA-Z][^\s\/>]*+(?:"[^"]*"|'[^']*'|[^>"']++)*+>|[^<]++|<)/sg) {
    next if $t =~ /^<!/;
    if ($t =~ /^<\/([^\s\/>]+)/) {
      my $name = lc $1;
      next unless grep { $_->[0] eq $name } @stack;
      while (@stack) {
        my $e = pop @stack;
        $skipping-- if $e->[2];
        push @out, $e->[1] unless $skipping || $e->[2];
        last if $e->[0] eq $name;
      }
      last unless @stack;    # the document container is closed
      next;
    }
    if ($t =~ /^<([a-zA-Z][^\s\/>]*)/) {
      my $name = lc $1;
      my $self = $VOID{$name} || $t =~ /\/>$/;
      my ($open, $close, $skip) = ('', '', 0);
      my $class = attr($t, 'class'); my $style = lc attr($t, 'style');
      my $align = $style =~ /text-align\s*:\s*(center|right)/ ? $1 : lc(attr($t, 'align')) =~ /^(center|right)$/ ? lc attr($t, 'align') : '';
      my $al = $align ? qq{ class="$align"} : '';
      if ($class =~ /\b(?:INDEXES_ON_REF|COMMENT\w*|lx_elem2)\b/ || $style =~ /display\s*:\s*none/) { $skip = 1; }
      elsif ($name eq 'br') { $open = '<br>'; }
      elsif ($name eq 'img') {
        my $src = attr($t, 'src');
        if ($src =~ m{/files/([\w.\-]+)}) { $images{$1} = $src; $open = qq{<img data-file="$1" alt="">}; }
      }
      elsif ($name eq 'div') {
        my ($type) = grep { /^[A-Z][A-Z0-9_]+$/ } split /\s+/, $class;
        my $n = attr($t, 'name');
        if ($type)              { ($open, $close) = (qq{<div class="t-$type">}, '</div>'); }
        elsif ($n =~ /^-?\d+$/) { ($open, $close) = (qq{<div id="b$n">}, '</div>'); }
        else                    { ($open, $close) = ("<div$al>", '</div>'); }
      }
      elsif ($name eq 'td' || $name eq 'th') {
        my $span = join '', map { my $v = attr($t, $_); $v =~ /^\d+$/ && $v > 1 ? qq{ $_="$v"} : '' } qw(colspan rowspan);
        ($open, $close) = ("<$name$span$al>", "</$name>");
      }
      elsif ($name eq 'ol' || $name eq 'li') {
        my $num = join '', map { my $v = attr($t, $_); $v =~ /^[0-9aAiI]+$/ ? qq{ $_="$v"} : '' } qw(start type value);
        ($open, $close) = ("<$name$num>", "</$name>");
      }
      elsif ($KEEP{$name})   { ($open, $close) = ($name eq 'p' ? "<p$al>" : "<$name>", "</$name>"); }
      elsif ($name =~ /^h[1-6]$/) { ($open, $close) = ("<p$al><b>", '</b></p>'); }
      elsif ($name eq 'center') { ($open, $close) = ('<div class="center">', '</div>'); }
      elsif ($name eq 'a') {
        my $to = link_for(attr($t, 'href'));
        if (ref $to && $to->{in})  { ($open, $close) = (qq{<a href="} . esc($to->{in}) . '">', '</a>'); }
        elsif (ref $to)            { ($open, $close) = (qq{<a href="} . esc($to->{out}) . '" target="_blank" rel="noopener">', '</a>'); }
        elsif (defined $to)        { ($open, $close) = (qq{<a href="$to">}, '</a>'); }
      }
      elsif ($style =~ /font-weight\s*:\s*(bold|[7-9]00)/) { ($open, $close) = ('<b>', '</b>'); }
      elsif ($style =~ /vertical-align\s*:\s*super/)       { ($open, $close) = ('<sup>', '</sup>'); }
      push @out, $open unless $skipping || $skip;
      unless ($self) { push @stack, [$name, $close, $skip]; $skipping++ if $skip; }
      next;
    }
    next if $skipping;
    $t =~ s/</&lt;/g;
    push @out, $t;
  }
  warn "TRUNCATED: the document ended with elements still open\n" if @stack;
  push @out, map { $_->[1] } grep { !$_->[2] } reverse @stack unless $skipping;
  my $s = join '', @out;
  utf8::decode($s);
  $s =~ s/[ \t\r\n]+/ /g;
  1 while $s =~ s/<(div|b|i|u|strong|em|sup|sub|p)(?: (?:class|id)="[^"]*")?>(?: |&nbsp;|<br>)*<\/\1>//g;
  $s =~ s/(<div class="t-)/\n$1/g;
  $s =~ s/^\s+|\s+$//g;
  return $s;
}

# Which language a text is in: 'ru', 'uz' (either alphabet) or 'en'
sub text_lang {
  my ($s) = @_;
  my $latin = () = $s =~ /[A-Za-z]/g;
  my $cyrillic = () = $s =~ /\p{Cyrillic}/g;
  if ($latin > $cyrillic) {
    my $the = () = $s =~ /\bthe\b/gi;
    return $the * 200 > length($s) ? 'en' : 'uz';
  }
  # Cyrillic Uzbek is told apart by the share of letters that Russian does not have
  my $uzbek = () = $s =~ /[ўқғҳЎҚҒҲ]/g;
  return $uzbek > 0.01 * $cyrillic ? 'uz' : 'ru';
}

# Official subject classifier (OKOZ) assigned to the document by Lex.uz: [code, section, subsection]
sub topics {
  my ($html) = @_;
  my ($block) = $html =~ /<div name="onLBC-?\d+"[^>]*>(.*?)<\/div>\s*<\/div>\s*<\/div>/s or return [];
  my (@out, %seen);
  for my $v ($block =~ /class="iorVal">(.*?)<\/span>/sg) {
    $v =~ s/<[^>]*>//g; $v =~ s/&#(\d+);/chr($1)/ge; $v =~ s/&nbsp;/ /g; $v =~ s/\s+/ /g; $v =~ s/\]\s*$//; $v =~ s/;\s*$//;
    my @p = map { /^\s*(\d\d(?:\.\d\d)+)\s+(.*?)\s*$/ ? [$1, $2] : () } split m{\s/\s}, $v;
    next unless @p;
    my $entry = [ ($p[1] // $p[0])->[0], $p[0][1], $p[1] ? $p[1][1] : '' ];
    push @out, $entry unless $seen{ $entry->[0] }++;
  }
  return \@out;
}

# Some pages hold only the heading and say "the text of the act is given in Uzbek", with a link.
# Follow that link, so the saved copy is the whole act. Uzbek readers get the Latin-script text.
my %plain_len;
sub plain_of { my $id = length($_[0]) . ':' . substr($_[0], -600);
  return $plain_len{$id} //= do { my $t = convert($_[0]); $t =~ s/<[^>]*>//g; length $t }; }
sub get_page { my ($u) = @_; my $k = key_of($u) // return; my $f = "$cache/$k.html";
  system('curl', '-s', '-L', '--retry', '2', '--max-time', '240', '-o', $f, $u) if $refresh || !-s $f;
  return ($k, slurp($f)); }
my %followed;
for my $d (@{ $data->{docs} }) {
  for my $lang (qw(ru uz)) {
    my $k = $d->{id}{$lang}; my $html = slurp("$cache/$k.html");
    next if plain_of($html) >= 1500;
    my $i = index($html, '<div id="divCont"'); next if $i < 0;
    my ($path) = substr($html, $i) =~ /(?:приводится на|приводятся на)\s*<a[^>]*href="(?:https?:\/\/(?:www\.)?lex\.uz)?((?:\/(?:ru|uz))?\/(?:docs|acts)\/-?\d+)/;
    next unless $path;
    my $url = "https://lex.uz$path";
    my ($nk, $page) = get_page($url);
    next unless $nk;
    if ($lang eq 'uz' && $page =~ /openUrl\('([^']+)'\)" title="O'zbekcha"/) {
      my $latin = "https://lex.uz$1";
      my ($lk, $lpage) = get_page($latin);
      ($nk, $page, $url) = ($lk, $lpage, $latin) if $lk && plain_of($lpage) >= 600;
    }
    next unless plain_of($page) >= 600;
    $followed{$k} = $nk;
    $d->{id}{$lang} = $nk; $d->{url}{$lang} = $url; $url{$nk} = $url;
    (my $n = $nk) =~ s/^a//; $known{$n} = $nk;
  }
}
# cross-references to a heading-only page should open the full text
for my $old (keys %followed) { (my $n = $old) =~ s/^a//; $known{$n} = $followed{$old}; }

# Use the version in the reader's own language whenever Lex.uz links one that holds the full text
my %SWITCH = (ru => 'На русском', uz => "O'zbekcha");
for my $d (@{ $data->{docs} }) {
  for my $lang (qw(ru uz)) {
    my $html = slurp("$cache/$d->{id}{$lang}.html");
    (my $plain = convert($html)) =~ s/<[^>]*>/ /g;
    next if length($plain) < 600 || text_lang($plain) eq $lang;
    next unless $html =~ /openUrl\('([^']+)'\)" title="\Q$SWITCH{$lang}\E"/;
    my $url = "https://lex.uz$1";
    next if $url =~ /ONDATE/;    # that would be an old wording
    my ($nk, $page) = get_page($url);
    next unless $nk;
    (my $other = convert($page)) =~ s/<[^>]*>/ /g;
    next if length($other) < 0.6 * length($plain) || text_lang($other) ne $lang;
    $d->{id}{$lang} = $nk; $d->{url}{$lang} = $url; $url{$nk} = $url;
    (my $n = $nk) =~ s/^a//; $known{$n} = $nk;
  }
}

my (%page, %short);
for my $k (sort { $a cmp $b } do { my %u; $u{$_} = 1 for map { values %{ $_->{id} } } @{ $data->{docs} }; keys %u }) {
  my $html = slurp("$cache/$k.html");
  my $text = convert($html);
  (my $plain = $text) =~ s/<[^>]*>//g;
  $page{$k} = { len => length $plain, topics => topics($html), lang => text_lang($plain) };
  if (length($plain) < 400) { $short{$k} = length $plain; }
  if ($text eq '') { warn "NO TEXT: $k $url{$k}\n"; next; }
  spew("assets/leg/$k.html", "$text\n");
}
my %used; $used{$_} = 1 for map { values %{ $_->{id} } } @{ $data->{docs} };
for my $f (glob 'assets/leg/*.html') { my ($k) = $f =~ m{([^/]+)\.html$}; unlink $f unless $used{$k}; }
for my $f (sort keys %images) {
  next if -s "assets/leg/img/$f";
  my $src = $images{$f}; $src = "https://lex.uz$src" unless $src =~ /^http/;
  system('curl', '-s', '-L', '--max-time', '60', '-o', "assets/leg/img/$f", $src);
}

for my $d (@{ $data->{docs} }) {
  for my $lang (qw(ru uz)) {
    my $p = $page{ $d->{id}{$lang} };
    $d->{topics}{$lang} = $p->{topics};
    $d->{short}{$lang} = $p->{len} < 400 ? JSON::PP::true : JSON::PP::false;
  }
}
for my $d (@{ $data->{docs} }) {
  next unless $page{ $d->{id}{ru} }{len};
  $d->{title}{ru} =~ s/ \(на (?:узбекском|английском) языке\)$//;
  my $in = $page{ $d->{id}{ru} }{lang};
  $d->{title}{ru} .= " (на " . ($in eq 'uz' ? 'узбекском' : 'английском') . " языке)" if $in ne 'ru';
}
$data->{checked} = strftime('%d.%m.%Y', localtime);
spew('assets/js/leg-data.js', $head . 'window.LEG_DATA = ' . JSON::PP->new->canonical->indent->indent_length(1)->encode($data) . ";\n");

my $total = 0; $total += -s $_ for glob 'assets/leg/*.html';
printf "pages=%d  written=%.1f MB  images=%d  short=%s\n", scalar(keys %url), $total / 1e6, scalar(keys %images), join(' ', map { "$_:$short{$_}" } sort keys %short);
