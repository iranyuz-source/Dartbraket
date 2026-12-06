<?php
declare(strict_types=1);
require __DIR__ . '/lib/common.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

final class ApiError extends RuntimeException {}
function fail(string $msg, int $code = 400): never { throw new ApiError($msg, $code); }

function int_in(mixed $v, int $min, int $max, string $label): int
{
    if (!is_int($v) || $v < $min || $v > $max) fail("$label نامعتبر است");
    return $v;
}
function text(mixed $v, int $max, string $label): string
{
    if (!is_string($v) || !mb_check_encoding($v, 'UTF-8')) fail("$label نامعتبر است");
    $v = trim($v);
    if ($v === '' || mb_strlen($v) > $max) fail("$label خالی یا طولانی است");
    return $v;
}
function league(int $id): array
{
    return query('SELECT * FROM leagues WHERE id = ?', [$id])->fetch() ?: fail('لیگ پیدا نشد', 404);
}
function league_fields(array $in): array
{
    $points = text($in['points'] ?? null, 500, 'جدول امتیاز');
    if (parse_points($points) === null) fail('قالب جدول امتیاز درست نیست');
    $count = int_in($in['stage_count'] ?? null, 1, 12, 'تعداد مراحل');
    return [text($in['name'] ?? null, 100, 'نام لیگ'), $count,
        int_in($in['best_of'] ?? null, 0, $count, 'تعداد بهترین مراحل'), $points, empty($in['is_public']) ? 0 : 1];
}
function player_id(string $name): int
{
    $key = name_key($name);
    $id = query('SELECT id FROM players WHERE name_key = ?', [$key])->fetchColumn();
    if ($id !== false) return (int) $id;
    query('INSERT INTO players (name, name_key) VALUES (?, ?)', [$name, $key]);
    return (int) db()->lastInsertId();
}
function clean_results(mixed $results): array
{
    if (!is_array($results) || count($results) < 4 || count($results) > 32) fail('نتایج مرحله نامعتبر است');
    $n = count($results);
    $out = $ranks = $names = [];
    foreach ($results as $r) {
        if (!is_array($r)) fail('نتایج مرحله نامعتبر است');
        $row = ['name' => text($r['name'] ?? null, 40, 'نام بازیکن')];
        foreach (['rank' => [1, $n], 'seed' => [1, $n], 'played' => [0, 60], 'won' => [0, 60], 'lost' => [0, 60],
                     'lf' => [0, 300], 'la' => [0, 300], 'h180' => [0, 6000], 'best_co' => [0, 170]] as $k => [$a, $b]) {
            $row[$k] = int_in($r[$k] ?? null, $a, $b, $k);
        }
        if ($row['won'] + $row['lost'] !== $row['played']) fail('آمار برد و باخت ناسازگار است');
        $ranks[$row['rank']] = true;
        $names[name_key($row['name'])] = true;
        $out[] = $row;
    }
    if (count($ranks) !== $n || count($names) !== $n) fail('رتبه یا نام تکراری است (برای افراد هم‌نام پسوند بگذارید)');
    return $out;
}

try {
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    ini_set('session.use_strict_mode', '1');
    session_name('darts_sid');
    session_set_cookie_params(['httponly' => true, 'secure' => $https, 'samesite' => 'Strict',
        'path' => rtrim(dirname($_SERVER['SCRIPT_NAME'] ?? '/'), '/\\') . '/']);
    session_start();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));

    $action = is_string($_GET['a'] ?? null) ? $_GET['a'] : '';
    $post = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
    $in = [];
    if ($post) {
        if (!hash_equals($_SESSION['csrf'], (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) fail('نشست منقضی شده؛ صفحه را تازه کنید', 403);
        $raw = (string) file_get_contents('php://input', false, null, 0, 400001);
        if (strlen($raw) > 400000) fail('درخواست بیش از حد بزرگ است', 413);
        $in = json_decode($raw === '' ? '{}' : $raw, true, 32);
        if (!is_array($in)) fail('درخواست نامعتبر است');
    }
    $writes = ['setup', 'login', 'logout', 'league_create', 'league_update', 'league_delete', 'stage_save'];
    if (in_array($action, $writes, true) !== $post) fail('متد نامعتبر', 405);
    $hasAdmin = (bool) query('SELECT COUNT(*) FROM admins')->fetchColumn();
    $authed = !empty($_SESSION['admin']);
    if (!in_array($action, ['status', 'setup', 'login'], true) && !$authed) fail('ابتدا وارد شوید', 401);
    $out = ['ok' => true];

    switch ($action) {
        case 'status':
            $out += ['needsSetup' => !$hasAdmin, 'auth' => $authed, 'csrf' => $_SESSION['csrf'], 'defaultPoints' => DEFAULT_POINTS];
            break;

        case 'setup':
            if ($hasAdmin) fail('مدیر قبلاً ساخته شده است', 403);
            $key = (string) (config()['setup_key'] ?? '');
            if (strlen($key) < 20 || !hash_equals($key, (string) ($in['setup_key'] ?? ''))) { sleep(1); fail('کلید راه‌اندازی نادرست است', 403); }
            $pass = (string) ($in['password'] ?? '');
            if (strlen($pass) < 10 || strlen($pass) > 72) fail('رمز باید بین ۱۰ تا ۷۲ بایت باشد');
            // id ثابت = فقط یک مدیر، حتی با دو درخواست هم‌زمان
            query('INSERT INTO admins (id, username, pass_hash) VALUES (1, ?, ?)', [text($in['username'] ?? null, 50, 'نام کاربری'), password_hash($pass, PASSWORD_DEFAULT)]);
            break;

        case 'login':
            $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
            query('DELETE FROM login_attempts WHERE at < ?', [time() - 900]);
            if ((int) query('SELECT COUNT(*) FROM login_attempts WHERE ip = ?', [$ip])->fetchColumn() >= 5) fail('تلاش زیاد؛ ۱۵ دقیقه بعد امتحان کنید', 429);
            $u = query('SELECT * FROM admins WHERE username = ?', [(string) ($in['username'] ?? '')])->fetch();
            if (!$u || !password_verify((string) ($in['password'] ?? ''), $u['pass_hash'])) {
                query('INSERT INTO login_attempts (ip, at) VALUES (?, ?)', [$ip, time()]);
                fail('نام کاربری یا رمز نادرست است', 401);
            }
            session_regenerate_id(true);
            $_SESSION['admin'] = (int) $u['id'];
            $_SESSION['csrf'] = bin2hex(random_bytes(32));
            $out['csrf'] = $_SESSION['csrf'];
            break;

        case 'logout':
            $_SESSION = [];
            session_destroy();
            break;

        case 'leagues':
            $out['leagues'] = query('SELECT * FROM leagues ORDER BY id DESC')->fetchAll();
            foreach ($out['leagues'] as &$l) {
                $l['stages'] = query('SELECT stage_no, title, finalized FROM stages WHERE league_id = ? ORDER BY stage_no', [$l['id']])->fetchAll();
            }
            unset($l);
            break;

        case 'league_create':
            query('INSERT INTO leagues (name, stage_count, best_of, points, is_public) VALUES (?, ?, ?, ?, ?)', league_fields($in));
            break;

        case 'league_update':
            $l = league(int_in($in['id'] ?? null, 1, PHP_INT_MAX, 'لیگ'));
            $f = league_fields($in);
            $max = (int) query('SELECT COALESCE(MAX(stage_no), 0) FROM stages WHERE league_id = ?', [$l['id']])->fetchColumn();
            if ($f[1] < $max) fail('تعداد مراحل کمتر از مراحل ثبت‌شده است');
            query('UPDATE leagues SET name = ?, stage_count = ?, best_of = ?, points = ?, is_public = ? WHERE id = ?', [...$f, $l['id']]);
            break;

        case 'league_delete':
            query('DELETE FROM leagues WHERE id = ?', [int_in($in['id'] ?? null, 1, PHP_INT_MAX, 'لیگ')]);
            break;

        case 'stage':
            $l = league((int) ($_GET['league'] ?? 0));
            $s = query('SELECT version, state FROM stages WHERE league_id = ? AND stage_no = ?', [$l['id'], (int) ($_GET['no'] ?? 0)])->fetch();
            $out += ['version' => $s ? (int) $s['version'] : 0, 'state' => $s ? json_decode($s['state'], true) : null];
            break;

        case 'stage_save':
            $l = league(int_in($in['league'] ?? null, 1, PHP_INT_MAX, 'لیگ'));
            $no = int_in($in['no'] ?? null, 1, (int) $l['stage_count'], 'شماره مرحله');
            $version = int_in($in['version'] ?? null, 0, PHP_INT_MAX, 'نسخه');
            $state = $in['state'] ?? null;
            if (!is_array($state) || ($state['v'] ?? null) !== 1) fail('داده مسابقه نامعتبر است');
            $results = ($in['results'] ?? null) === null ? null : clean_results($in['results']);
            $json = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            if (strlen($json) > 300000) fail('داده بیش از حد بزرگ است', 413);
            $title = mb_substr(is_string($state['title'] ?? null) ? $state['title'] : '', 0, 80);

            db()->beginTransaction();
            $s = query('SELECT id, version FROM stages WHERE league_id = ? AND stage_no = ?', [$l['id'], $no])->fetch();
            if ((int) ($s['version'] ?? 0) !== $version) fail('نسخهٔ سرور جدیدتر است', 409);
            $final = $results === null ? 0 : 1;
            if ($s) {
                // شرط نسخه در UPDATE: جلوگیری از بازنویسی هم‌زمان
                $u = query('UPDATE stages SET title = ?, state = ?, finalized = ?, version = version + 1 WHERE id = ? AND version = ?', [$title, $json, $final, $s['id'], $version]);
                if ($u->rowCount() !== 1) fail('نسخهٔ سرور جدیدتر است', 409);
                $sid = (int) $s['id'];
            } else {
                query('INSERT INTO stages (league_id, stage_no, title, state, finalized, version) VALUES (?, ?, ?, ?, ?, 1)', [$l['id'], $no, $title, $json, $final]);
                $sid = (int) db()->lastInsertId();
            }
            query('DELETE FROM stage_results WHERE stage_id = ?', [$sid]);
            foreach ($results ?? [] as $r) {
                query('INSERT INTO stage_results (stage_id, player_id, final_rank, seed, played, won, lost, lf, la, h180, best_co) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                    [$sid, player_id($r['name']), $r['rank'], $r['seed'], $r['played'], $r['won'], $r['lost'], $r['lf'], $r['la'], $r['h180'], $r['best_co']]);
            }
            db()->commit();
            $out['version'] = $version + 1;
            break;

        case 'ranking':
            $out['ranking'] = league_ranking(league((int) ($_GET['league'] ?? 0)));
            break;

        default:
            fail('درخواست ناشناخته', 404);
    }
    echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    if (isset($e) && class_exists('PDO', false)) {
        try { if (db()->inTransaction()) db()->rollBack(); } catch (Throwable) {}
    }
    $known = $e instanceof ApiError;
    if (!$known) error_log('darts: ' . $e);
    http_response_code($known ? $e->getCode() : 500);
    echo json_encode(['ok' => false, 'error' => $known ? $e->getMessage() : 'خطای سرور؛ error_log را بررسی کنید'], JSON_UNESCAPED_UNICODE);
}
