<?php
declare(strict_types=1);

const DEFAULT_POINTS = '1:100,2:80,3:65,4:55,5-8:40,9-16:25,17-32:10';

function config(): array
{
    static $c;
    if ($c === null) {
        $file = __DIR__ . '/config.php';
        if (!is_file($file)) {
            throw new RuntimeException('config.php ساخته نشده است');
        }
        $c = require $file;
    }
    return $c;
}

function db(): PDO
{
    static $pdo;
    if ($pdo === null) {
        $c = config();
        $pdo = new PDO($c['dsn'], $c['db_user'], $c['db_pass'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false, // prepared statement واقعی
        ]);
    }
    return $pdo;
}

function query(string $sql, array $args = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($args);
    return $st;
}

/** "1:100,5-8:40" را به آرایهٔ [رتبه => امتیاز] تبدیل می‌کند؛ ورودی غلط => null */
function parse_points(string $spec): ?array
{
    $out = [];
    foreach (explode(',', $spec) as $part) {
        if (!preg_match('/^\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*:\s*(\d{1,5})\s*$/D', $part, $m)) {
            return null;
        }
        $from = (int) $m[1];
        $to = ($m[2] ?? '') === '' ? $from : (int) $m[2];
        if ($from < 1 || $to > 32 || $to < $from) {
            return null;
        }
        for ($r = $from; $r <= $to; $r++) {
            if (isset($out[$r])) {
                return null;
            }
            $out[$r] = (int) $m[3];
        }
    }
    return $out;
}

/** یکسان‌سازی نام تا «علي» و «علی» یک بازیکن شوند */
function name_key(string $name): string
{
    $name = strtr($name, ['ي' => 'ی', 'ى' => 'ی', 'ك' => 'ک', "\u{200C}" => ' ']);
    return mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', $name)), 'UTF-8');
}

/**
 * رده‌بندی مجموع مراحل.
 * ترتیب: امتیاز ← برد ← تفاضل لگ ← لگ برده ← بهترین رتبه ← رتبه در آخرین مرحله
 * best_of > 0 یعنی فقط بهترین N مرحلهٔ هر بازیکن در «امتیاز» حساب شود.
 */
function league_ranking(array $league): array
{
    $points = parse_points($league['points']) ?? parse_points(DEFAULT_POINTS);
    $rows = query(
        'SELECT r.*, s.stage_no, p.name FROM stage_results r
         JOIN stages s ON s.id = r.stage_id JOIN players p ON p.id = r.player_id
         WHERE s.league_id = ? ORDER BY s.stage_no',
        [$league['id']]
    )->fetchAll();

    $all = [];
    foreach ($rows as $r) {
        $id = (int) $r['player_id'];
        $all[$id] ??= ['name' => $r['name'], 'stages' => [], 'played' => 0, 'won' => 0, 'lost' => 0,
            'lf' => 0, 'la' => 0, 'h180' => 0, 'best_co' => 0, 'best_rank' => 99, 'last' => []];
        $no = (int) $r['stage_no'];
        $rank = (int) $r['final_rank'];
        $all[$id]['stages'][$no] = ['rank' => $rank, 'points' => $points[$rank] ?? 0];
        foreach (['played', 'won', 'lost', 'lf', 'la', 'h180'] as $k) {
            $all[$id][$k] += (int) $r[$k];
        }
        $all[$id]['best_co'] = max($all[$id]['best_co'], (int) $r['best_co']);
        $all[$id]['best_rank'] = min($all[$id]['best_rank'], $rank);
    }
    $lastNo = $rows ? (int) end($rows)['stage_no'] : 0;
    foreach ($all as &$p) {
        $pts = array_column($p['stages'], 'points');
        rsort($pts);
        $best = (int) $league['best_of'];
        $p['points'] = array_sum($best > 0 ? array_slice($pts, 0, $best) : $pts);
        $p['diff'] = $p['lf'] - $p['la'];
        $p['last_rank'] = $p['stages'][$lastNo]['rank'] ?? 99;
        unset($p['last']);
    }
    unset($p);
    $list = array_values($all);
    $key = static fn(array $p): array => [$p['points'], $p['won'], $p['diff'], $p['lf'], -$p['best_rank'], -$p['last_rank']];
    usort($list, static fn($a, $b) => ($key($b) <=> $key($a)) ?: strcmp($a['name'], $b['name']));
    // تساوی کامل => رتبهٔ مشترک (تصمیم با کمیتهٔ مسابقات)
    foreach ($list as $i => &$p) {
        $p['rank'] = ($i && $key($list[$i - 1]) === $key($p)) ? $list[$i - 1]['rank'] : $i + 1;
    }
    unset($p);
    return $list;
}
